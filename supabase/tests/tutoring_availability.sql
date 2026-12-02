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
  week jsonb;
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
    {"holidays":["2030-02-30"]},
    {"exceptions":null},
    {"exceptions":[{"date":"2030-02-30","kind":"open","start_minute":0,"end_minute":180}]},
    {"exceptions":[{"date":"2030-01-01","kind":"public-note","start_minute":0,"end_minute":180}]},
    {"exceptions":[{"date":"2030-01-01","kind":"open","start_minute":180,"end_minute":180}]},
    {"exceptions":[{"date":"2030-01-01","kind":"open","start_minute":0,"end_minute":180,"title":"private"}]},
    {"exceptions":[{"date":"2030-01-01","kind":"closed","start_minute":0,"end_minute":180},
                   {"date":"2030-01-01","kind":"closed","start_minute":120,"end_minute":240}]}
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
  week := public.kmove_tutoring_calendar_week(next_monday);
  IF NOT week ?& ARRAY['first_week','last_week','slots'] OR
     week - ARRAY['first_week','last_week','slots'] <> '{}'::jsonb OR week->'slots' IS DISTINCT FROM slots THEN
    RAISE EXCEPTION 'Unexpected public calendar fields or slots: %', week;
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(slots) LOOP
    IF NOT item ?& ARRAY['start_at','end_at'] OR item - ARRAY['start_at','end_at'] <> '{}'::jsonb OR
       (item->>'end_at')::timestamptz - (item->>'start_at')::timestamptz IS DISTINCT FROM interval '180 minutes' THEN
      RAISE EXCEPTION 'Incorrect duration or private attributes in public slot';
    END IF;
  END LOOP;
  BEGIN
    PERFORM private.kmove_tutoring_calendar_week_at(next_monday,now());
    RAISE EXCEPTION 'Anonymous caller supplied calendar evaluation time';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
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

DO $exceptions$
DECLARE
  teacher uuid;
  saved jsonb;
  legacy_save jsonb;
  calendar jsonb;
  target_week date;
  starts timestamptz[];
  clock_at timestamptz := '2029-12-30 22:00+09'; -- Sunday; local SQL session uses Los Angeles.
BEGIN
  SELECT id INTO STRICT teacher FROM public.kmove_profiles WHERE role='instructor' ORDER BY id LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub', teacher::text, true);
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub',teacher,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  saved := public.kmove_tutoring_get_settings();
  saved := public.kmove_tutoring_save_settings(saved || '{
    "step_minutes":30,"horizon_days":8,"notice_hours":0,
    "windows":[{"weekday":1,"start_minute":540,"end_minute":720}],
    "holidays":["2030-01-01"],
    "exceptions":[
      {"date":"2029-12-30","kind":"open","start_minute":1380,"end_minute":1440},
      {"date":"2029-12-31","kind":"open","start_minute":0,"end_minute":120},
      {"date":"2029-12-31","kind":"open","start_minute":690,"end_minute":960},
      {"date":"2029-12-31","kind":"closed","start_minute":750,"end_minute":780},
      {"date":"2030-01-01","kind":"open","start_minute":1200,"end_minute":1380},
      {"date":"2030-01-02","kind":"open","start_minute":540,"end_minute":720},
      {"date":"2030-01-02","kind":"open","start_minute":1380,"end_minute":1440},
      {"date":"2030-01-03","kind":"open","start_minute":0,"end_minute":120},
      {"date":"2030-01-03","kind":"closed","start_minute":119,"end_minute":120},
      {"date":"2030-01-07","kind":"open","start_minute":1320,"end_minute":1440},
      {"date":"2030-01-08","kind":"open","start_minute":0,"end_minute":60}
    ]}'::jsonb, (saved->>'revision')::int);

  -- Phase-one clients do not send exceptions when saving a changed setting.
  legacy_save := public.kmove_tutoring_save_settings(
    (saved - 'exceptions') || '{"max_future":6}'::jsonb, (saved->>'revision')::int);
  IF legacy_save->'exceptions' IS DISTINCT FROM saved->'exceptions' OR
     (legacy_save->>'max_future')::int IS DISTINCT FROM 6 THEN
    RAISE EXCEPTION 'Legacy setting editor lost saved date exceptions';
  END IF;
  RESET ROLE;

  -- The public viewport overlaps Sunday night. Regular Monday and added hours are
  -- combined before removing lunch; on Tuesday the full-day closure wins.
  -- Wednesday opens once. Its overnight candidate loses one minute on Thursday.
  calendar := private.kmove_tutoring_calendar_week_at('2029-12-31',clock_at);
  SELECT array_agg((slot->>'start_at')::timestamptz ORDER BY (slot->>'start_at')::timestamptz)
    INTO starts FROM jsonb_array_elements(calendar->'slots') slot;
  IF starts IS DISTINCT FROM ARRAY[
      timestamptz '2029-12-30 23:00+09', timestamptz '2029-12-31 09:00+09',
      timestamptz '2029-12-31 09:30+09', timestamptz '2029-12-31 13:00+09',
      timestamptz '2030-01-02 09:00+09'] THEN
    RAISE EXCEPTION 'Incorrect partial/full closure precedence, date-only hours or overnight carry: %', starts;
  END IF;
  IF EXISTS (SELECT FROM jsonb_array_elements(calendar->'slots') slot
    WHERE NOT slot ?& ARRAY['start_at','end_at'] OR slot - ARRAY['start_at','end_at'] <> '{}'::jsonb
      OR (slot->>'end_at')::timestamptz - (slot->>'start_at')::timestamptz IS DISTINCT FROM interval '180 minutes') THEN
    RAISE EXCEPTION 'A calendar slot exposes extra data or has the wrong duration';
  END IF;

  -- The current Monday and final bookable Monday span a month/year boundary.
  -- Enforce the same bounds even if a caller bypasses the navigation buttons.
  calendar := private.kmove_tutoring_calendar_week_at(NULL,clock_at);
  IF calendar->>'first_week' IS DISTINCT FROM '2029-12-24' OR calendar->>'last_week' IS DISTINCT FROM '2030-01-07'
     OR calendar IS DISTINCT FROM private.kmove_tutoring_calendar_week_at('2029-12-24',clock_at) THEN
    RAISE EXCEPTION 'Default week, first week or last week is incorrect: %', calendar;
  END IF;
  FOREACH target_week IN ARRAY ARRAY[date '2029-12-17', date '2029-12-30', date '2030-01-14'] LOOP
    calendar := private.kmove_tutoring_calendar_week_at(target_week, clock_at);
    IF calendar IS DISTINCT FROM '{"first_week":"2029-12-24","last_week":"2030-01-07","slots":[]}'::jsonb THEN
      RAISE EXCEPTION 'Unexpected response for out-of-range or unaligned week %: %',target_week,calendar;
    END IF;
  END LOOP;
  calendar := private.kmove_tutoring_calendar_week_at('2030-01-07',clock_at);
  IF jsonb_array_length(calendar->'slots') IS DISTINCT FROM 2 OR
     (calendar#>>'{slots,1,start_at}')::timestamptz IS DISTINCT FROM timestamptz '2030-01-07 22:00+09' THEN
    RAISE EXCEPTION 'Exact horizon boundary or one-off hours were calculated incorrectly: %',calendar;
  END IF;
  calendar := private.kmove_tutoring_calendar_week_at('2030-01-07',clock_at - interval '1 second');
  IF jsonb_array_length(calendar->'slots') IS DISTINCT FROM 1 OR
     (calendar#>>'{slots,0,start_at}')::timestamptz IS DISTINCT FROM timestamptz '2030-01-07 09:00+09' THEN
    RAISE EXCEPTION 'Calendar showed a slot past the horizon or repeated an expired exception: %',calendar;
  END IF;
END;
$exceptions$;
ROLLBACK;
