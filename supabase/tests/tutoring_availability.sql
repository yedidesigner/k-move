-- Run on a disposable local database as its owner, after the availability migration.
-- Fixtures: one instructor, one active legacy private student with a changed PIN,
-- and the ready 수강생K/T/C classroom accounts. No Auth users are modified.
-- With psql use -v ON_ERROR_STOP=1. All configuration changes roll back.
BEGIN;
SET LOCAL statement_timeout = '30s';
SET LOCAL TIME ZONE 'America/Los_Angeles';

DO $test$
DECLARE
  teacher uuid;
  legacy uuid;
  managed_t uuid;
  actor record;
  settings jsonb;
  saved jsonb;
  invalid jsonb;
  slots jsonb;
  item jsonb;
  next_monday date := date_trunc('week', now() AT TIME ZONE 'Asia/Seoul')::date + 7;
  monday date := DATE '2030-01-07';
BEGIN
  SELECT id INTO STRICT teacher FROM public.kmove_profiles WHERE role='instructor' ORDER BY id LIMIT 1;
  SELECT e.user_id INTO STRICT legacy FROM public.kmove_enrollments e
    JOIN public.kmove_profiles p ON p.id=e.user_id AND p.role='student'
    WHERE e.student_type='private' AND e.status='active'
      AND NOT EXISTS (SELECT 1 FROM public.kmove_classroom_accounts a WHERE a.user_id=e.user_id)
    ORDER BY e.user_id LIMIT 1;
  SELECT p.id INTO STRICT managed_t FROM public.kmove_profiles p
    JOIN public.kmove_classroom_accounts a ON a.user_id=p.id AND a.is_test
    WHERE p.username='수강생T';

  IF EXISTS (SELECT 1 FROM (VALUES ('anon'), ('authenticated')) r(name),
                 unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE']) op
             WHERE has_table_privilege(r.name, 'private.kmove_tutoring_settings', op)) THEN
    RAISE EXCEPTION 'A client database role can bypass the settings RPC';
  END IF;

  -- Each test name must be present exactly once. Resolve trusted UUIDs as owner,
  -- then call the very same public RPCs PostgREST exposes, under the caller's role.
  FOR actor IN
    SELECT x.id, x.expected FROM (VALUES (legacy, 'student'), (teacher, 'instructor')) x(id,expected)
    UNION ALL
    SELECT (SELECT p.id FROM public.kmove_profiles p
            JOIN public.kmove_classroom_accounts a ON a.user_id=p.id AND a.is_test
            WHERE p.username=x.name), x.expected
    FROM (VALUES ('수강생T','student'), ('수강생K','ineligible'), ('수강생C','ineligible')) x(name,expected)
  LOOP
    IF actor.id IS NULL THEN RAISE EXCEPTION 'Required local student fixture missing'; END IF;
    PERFORM set_config('request.jwt.claim.sub', actor.id::text, true);
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub',actor.id,'role','authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    IF public.kmove_tutoring_role() IS DISTINCT FROM actor.expected THEN
      RAISE EXCEPTION 'Incorrect eligibility for fixture %, expected %', actor.id, actor.expected;
    END IF;
    IF actor.expected <> 'instructor' THEN
      BEGIN
        PERFORM public.kmove_tutoring_get_settings();
        RAISE EXCEPTION 'Student read instructor settings';
      EXCEPTION WHEN insufficient_privilege THEN NULL; END;
      BEGIN
        PERFORM public.kmove_tutoring_save_settings('{}'::jsonb, 1);
        RAISE EXCEPTION 'Student wrote instructor settings';
      EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    END IF;
    RESET ROLE;
  END LOOP;

  -- Disabled managed identities must remain ineligible.
  UPDATE public.kmove_classroom_accounts SET enabled=false WHERE user_id=managed_t;
  PERFORM set_config('request.jwt.claim.sub',managed_t::text,true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub',managed_t,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  IF public.kmove_tutoring_role() IS DISTINCT FROM 'ineligible' THEN RAISE EXCEPTION 'Disabled account admitted'; END IF;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{}',true);
  SET LOCAL ROLE anon;
  IF public.kmove_tutoring_week(next_monday) IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'A fresh migration published slots without instructor input';
  END IF;
  BEGIN
    PERFORM public.kmove_tutoring_get_settings();
    RAISE EXCEPTION 'Anonymous caller read settings';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.kmove_tutoring_save_settings('{}'::jsonb,1);
    RAISE EXCEPTION 'Anonymous caller wrote settings';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub',teacher::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',teacher,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  settings := public.kmove_tutoring_get_settings();
  IF settings->'windows' IS DISTINCT FROM '[]'::jsonb OR settings->'holidays' IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'Expected fresh configuration';
  END IF;
  -- Monday 09:00–13:00, split into adjacent windows. A Sunday window ends at midnight.
  settings := settings || jsonb_build_object('windows', jsonb_build_array(
    jsonb_build_object('weekday',1,'start_minute',540,'end_minute',660),
    jsonb_build_object('weekday',1,'start_minute',660,'end_minute',780),
    jsonb_build_object('weekday',0,'start_minute',1260,'end_minute',1440)),
    'notice_hours',0,'horizon_days',28,'step_minutes',30);
  saved := public.kmove_tutoring_save_settings(settings, (settings->>'revision')::int);
  IF (saved->>'revision')::int IS DISTINCT FROM (settings->>'revision')::int + 1
     OR public.kmove_tutoring_get_settings() IS DISTINCT FROM saved THEN RAISE EXCEPTION 'Save/read or revision mismatch'; END IF;

  BEGIN
    PERFORM public.kmove_tutoring_save_settings(settings, (settings->>'revision')::int);
    RAISE EXCEPTION 'Stale save succeeded';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  FOR invalid IN SELECT value FROM jsonb_array_elements('[
    {"step_minutes":0},
    {"horizon_days":0},
    {"windows":[{"weekday":7,"start_minute":540,"end_minute":720}]},
    {"windows":[{"weekday":1,"start_minute":600,"end_minute":500}]},
    {"windows":[{"weekday":1,"start_minute":540,"end_minute":720},{"weekday":1,"start_minute":600,"end_minute":900}]},
    {"holidays":["2030-02-30"]}
  ]'::jsonb)
  LOOP
    BEGIN
      PERFORM public.kmove_tutoring_save_settings(saved || invalid, (saved->>'revision')::int);
      RAISE EXCEPTION 'Invalid configuration accepted: %', invalid;
    EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  END LOOP;
  IF public.kmove_tutoring_get_settings() IS DISTINCT FROM saved THEN RAISE EXCEPTION 'Invalid/stale save was not atomic'; END IF;
  RESET ROLE;

  -- A non-Korean session time zone must not change weekdays or cutoff times.
  slots := private.kmove_tutoring_week_at(monday, '2030-01-06 22:00+09');
  IF jsonb_array_length(slots) IS DISTINCT FROM 4 OR
     (slots->0->>'start_at')::timestamptz IS DISTINCT FROM timestamptz '2030-01-07 09:00+09' OR
     (slots->2->>'start_at')::timestamptz IS DISTINCT FROM timestamptz '2030-01-07 10:00+09' OR
     (slots->3->>'end_at')::timestamptz IS DISTINCT FROM timestamptz '2030-01-14 00:00+09' THEN
    RAISE EXCEPTION 'Incorrect KST week boundaries, 30-minute grid or adjacent-window traversal: %', slots;
  END IF;

  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{}',true);
  SET LOCAL ROLE anon;
  slots := public.kmove_tutoring_week(next_monday);
  IF jsonb_array_length(slots) IS DISTINCT FROM 4 THEN RAISE EXCEPTION 'Unexpected anonymous public schedule: %',slots; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(slots) LOOP
    IF NOT item ?& ARRAY['start_at','end_at'] OR item - ARRAY['start_at','end_at'] <> '{}'::jsonb OR
       (item->>'end_at')::timestamptz - (item->>'start_at')::timestamptz IS DISTINCT FROM interval '180 minutes' THEN
      RAISE EXCEPTION 'Incorrect duration or private attributes in public slot';
    END IF;
  END LOOP;
  BEGIN
    PERFORM private.kmove_tutoring_week_at(next_monday,now());
    RAISE EXCEPTION 'Anonymous caller supplied schedule evaluation time';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;

  PERFORM set_config('request.jwt.claim.sub',teacher::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',teacher,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  saved := public.kmove_tutoring_save_settings(saved || jsonb_build_object('holidays',jsonb_build_array(monday)), (saved->>'revision')::int);
  RESET ROLE;
  slots := private.kmove_tutoring_week_at(monday,'2030-01-06 22:00+09');
  IF jsonb_array_length(slots) IS DISTINCT FROM 1 OR (slots->0->>'start_at')::timestamptz IS DISTINCT FROM timestamptz '2030-01-13 21:00+09' THEN
    RAISE EXCEPTION 'Holiday did not remove expected starts';
  END IF;

  -- Day 7 may use day 8's continuous coverage; its midnight boundary is exclusive.
  SET LOCAL ROLE authenticated;
  saved := public.kmove_tutoring_save_settings(saved || '{
    "holidays":[], "windows":[{"weekday":0,"start_minute":1380,"end_minute":1440},
                              {"weekday":1,"start_minute":0,"end_minute":120}]
  }'::jsonb, (saved->>'revision')::int);
  RESET ROLE;
  slots := private.kmove_tutoring_week_at(monday,'2030-01-06 22:00+09');
  IF jsonb_array_length(slots) IS DISTINCT FROM 1 OR
      (slots->0->>'start_at')::timestamptz IS DISTINCT FROM timestamptz '2030-01-13 23:00+09' OR
      (slots->0->>'end_at')::timestamptz IS DISTINCT FROM timestamptz '2030-01-14 02:00+09' THEN
    RAISE EXCEPTION 'Lost the available 180-minute slot at the end of the week: %', slots;
  END IF;
  SET LOCAL ROLE authenticated;
  saved := public.kmove_tutoring_save_settings(saved || jsonb_build_object('holidays',jsonb_build_array(monday+7)), (saved->>'revision')::int);
  RESET ROLE;
  IF private.kmove_tutoring_week_at(monday,'2030-01-06 22:00+09') IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'Slot crosses into a KST holiday';
  END IF;

  -- Notice and horizon apply to start times, inclusive at the exact instant.
  SET LOCAL ROLE authenticated;
  saved := public.kmove_tutoring_save_settings(saved || '{
    "windows":[{"weekday":1,"start_minute":540,"end_minute":780}],
    "holidays":[], "notice_hours":24, "horizon_days":1
  }'::jsonb, (saved->>'revision')::int);
  RESET ROLE;
  slots := private.kmove_tutoring_week_at(monday,'2030-01-06 09:30+09');
  IF jsonb_array_length(slots) IS DISTINCT FROM 1 OR
     (slots->0->>'start_at')::timestamptz IS DISTINCT FROM timestamptz '2030-01-07 09:30+09' THEN
    RAISE EXCEPTION 'Notice and horizon equality is incorrect: %', slots;
  END IF;

  SET LOCAL ROLE authenticated;
  saved := public.kmove_tutoring_save_settings(saved || '{"holidays":[],"windows":[]}'::jsonb, (saved->>'revision')::int);
  RESET ROLE;
  IF private.kmove_tutoring_week_at(monday, '2030-01-06 22:00+09') IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'Deleting available hours did not close schedule';
  END IF;
END;
$test$;
ROLLBACK;
