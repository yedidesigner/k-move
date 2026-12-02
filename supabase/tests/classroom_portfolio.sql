-- Run as the database owner after the classroom portfolio migration and
-- provisioning the K/T/C test accounts. All fixture writes are rolled back.
-- Only a classroom test account's PIN/status is temporarily changed. No legacy
-- account, legacy password, or existing portfolio version is modified.
BEGIN;
SET LOCAL statement_timeout='45s';
SET LOCAL lock_timeout='3s';
DO $test$
DECLARE
  actor uuid; peer uuid; teacher uuid; legacy uuid; own_class uuid; live_class uuid;
  original_hash text; original_versions text; original_settings text;
  first_version jsonb; second_version jsonb; payload jsonb; result jsonb;
  denied boolean; mode text; command text;
  fixture_project_key text:='classroom-regression-'||gen_random_uuid()::text;
BEGIN
  SELECT a.user_id,m.class_id INTO actor,own_class
    FROM public.kmove_classroom_accounts a
    JOIN public.kmove_class_memberships m ON m.user_id=a.user_id
    JOIN public.kmove_classrooms c ON c.id=m.class_id AND c.is_test AND c.status='active'
    WHERE a.is_test ORDER BY a.user_id,m.class_id LIMIT 1;
  SELECT user_id INTO peer FROM public.kmove_classroom_accounts
    WHERE is_test AND user_id<>actor ORDER BY user_id LIMIT 1;
  SELECT id INTO teacher FROM public.kmove_profiles WHERE role='instructor' ORDER BY id LIMIT 1;
  SELECT e.user_id INTO legacy FROM public.kmove_enrollments e
    JOIN public.kmove_profiles p ON p.id=e.user_id AND p.role='student'
    WHERE e.student_type='regular' AND e.status='active' ORDER BY e.user_id LIMIT 1;
  IF actor IS NULL OR peer IS NULL OR teacher IS NULL OR legacy IS NULL THEN
    RAISE EXCEPTION 'Prerequisite: classroom test students, an active test classroom, and existing instructor/student are required';
  END IF;
  SELECT encrypted_password INTO original_hash FROM auth.users WHERE id=actor;
  SELECT md5(coalesce(jsonb_agg(to_jsonb(v) ORDER BY id)::text,'[]')) INTO original_versions FROM public.kmove_portfolio_versions v;
  SELECT to_jsonb(s)::text INTO original_settings FROM private.kmove_classroom_settings s WHERE singleton;
  IF has_table_privilege('authenticated','public.kmove_portfolios','TRUNCATE')
    OR has_table_privilege('anon','public.kmove_portfolios','TRUNCATE') THEN
    RAISE EXCEPTION 'RLS cannot protect a portfolio table with TRUNCATE granted to clients';
  END IF;

  BEGIN
    UPDATE private.kmove_classroom_settings SET enabled=true WHERE singleton;
    UPDATE public.kmove_classroom_accounts SET enabled=true WHERE user_id=actor;
    UPDATE public.kmove_class_memberships SET status='active' WHERE user_id=actor;
    UPDATE auth.users SET encrypted_password=extensions.crypt('Kmove:8073',extensions.gen_salt('bf',10)) WHERE id=actor;
    payload:=jsonb_build_object('user_id',actor,'project_key',fixture_project_key,'title','Portfolio fixture',
      'stage','planning','url','https://example.invalid/portfolio-fixture','label','First version');

    PERFORM set_config('request.jwt.claim.sub',actor::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    result:=public.kmove_portfolio_students();
    IF jsonb_array_length(result)<>1 OR result->0->>'user_id'<>actor::text
      OR (result->0->>'can_append')::boolean IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'A ready classroom student cannot discover its own portfolio';
    END IF;
    first_version:=public.kmove_append_portfolio_version(payload);
    IF first_version->>'user_id'<>actor::text OR (first_version->>'version')::integer<>1
      OR NOT EXISTS(SELECT 1 FROM public.kmove_portfolio_versions WHERE id=(first_version->>'id')::uuid) THEN
      RAISE EXCEPTION 'A classroom student cannot append and read its own portfolio version';
    END IF;
    IF EXISTS(SELECT 1 FROM public.kmove_portfolio_versions WHERE user_id<>actor) THEN
      RAISE EXCEPTION 'A classroom student can read another portfolio';
    END IF;
    denied:=false;
    BEGIN PERFORM public.kmove_append_portfolio_version(payload||jsonb_build_object('user_id',legacy));
    EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'A test student wrote to a legacy portfolio'; END IF;
    EXECUTE 'RESET ROLE';

    -- Evaluate each server-side guard without changing any legacy account.
    FOREACH mode IN ARRAY ARRAY['global_off','account_off','temporary_pin','completed'] LOOP
      UPDATE private.kmove_classroom_settings SET enabled=(mode<>'global_off') WHERE singleton;
      UPDATE public.kmove_classroom_accounts SET enabled=(mode<>'account_off') WHERE user_id=actor;
      UPDATE auth.users SET encrypted_password=extensions.crypt(
        CASE WHEN mode='temporary_pin' THEN 'Kmove:1234' ELSE 'Kmove:8073' END,
        extensions.gen_salt('bf',10)) WHERE id=actor;
      UPDATE public.kmove_class_memberships SET status=CASE WHEN mode='completed' THEN 'completed' ELSE 'active' END
        WHERE user_id=actor;
      EXECUTE 'SET LOCAL ROLE authenticated';
      denied:=false;
      BEGIN PERFORM public.kmove_append_portfolio_version(payload);
      EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
      IF NOT denied THEN RAISE EXCEPTION 'Classroom append ignored %',mode; END IF;
      IF mode='completed' THEN
        IF NOT EXISTS(SELECT 1 FROM public.kmove_portfolio_versions WHERE id=(first_version->>'id')::uuid) THEN
          RAISE EXCEPTION 'Completed classroom students lost their saved portfolio history';
        END IF;
      ELSIF EXISTS(SELECT 1 FROM public.kmove_portfolio_versions WHERE user_id=actor) THEN
        RAISE EXCEPTION 'Classroom history readiness ignored %',mode;
      END IF;
      EXECUTE 'RESET ROLE';
    END LOOP;
    UPDATE public.kmove_class_memberships SET status='active' WHERE user_id=actor;

    PERFORM set_config('request.jwt.claim.sub',peer::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',peer,'role','authenticated')::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    IF EXISTS(SELECT 1 FROM public.kmove_portfolio_versions WHERE user_id=actor) THEN
      RAISE EXCEPTION 'A peer classroom account can read another portfolio';
    END IF;
    denied:=false;
    BEGIN PERFORM public.kmove_append_portfolio_version(payload);
    EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'A peer account can append another portfolio'; END IF;
    EXECUTE 'RESET ROLE';

    -- An instructor can append a new version for a ready classroom student.
    PERFORM set_config('request.jwt.claim.sub',teacher::text,true);
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',teacher,'role','authenticated')::text,true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    second_version:=public.kmove_append_portfolio_version(payload||jsonb_build_object('label','Instructor version'));
    IF (second_version->>'version')::integer<>2 OR second_version->>'id'=first_version->>'id'
      OR (SELECT count(*) FROM public.kmove_portfolio_versions v WHERE v.user_id=actor AND v.project_key=fixture_project_key) < 2 THEN
      RAISE EXCEPTION 'Instructor append failed to preserve the prior version';
    END IF;
    IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.kmove_portfolio_students()) s
      WHERE s->>'user_id'=legacy::text AND (s->>'managed')::boolean=false AND (s->>'can_append')::boolean) THEN
      RAISE EXCEPTION 'Existing active student portfolio permission changed';
    END IF;
    IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.kmove_classroom_candidates()) s
      WHERE s->>'id'=legacy::text AND (s->>'legacy_enrolled')::boolean) THEN
      RAISE EXCEPTION 'Existing-course candidates are not marked as protected';
    END IF;
    EXECUTE 'RESET ROLE';

    INSERT INTO public.kmove_classrooms(slug,title,kind,is_test,created_by)
      VALUES('portfolio-regression-'||gen_random_uuid()::text,'Fixture live classroom','project',false,teacher)
      RETURNING id INTO live_class;
    EXECUTE 'SET LOCAL ROLE authenticated';
    FOREACH command IN ARRAY ARRAY[
      format('select public.kmove_classroom_set_account(%L::uuid,false,true,%L)',legacy,''),
      format('select public.kmove_classroom_assign(%L::uuid,%L::uuid)',live_class,legacy)
    ] LOOP
      denied:=false;
      BEGIN EXECUTE command; EXCEPTION WHEN check_violation THEN denied:=true; END;
      IF NOT denied THEN RAISE EXCEPTION 'Existing student was moved to the new classroom shell'; END IF;
    END LOOP;
    EXECUTE 'RESET ROLE';
    denied:=false;
    BEGIN INSERT INTO public.kmove_classroom_accounts(user_id,is_test,enabled) VALUES(legacy,false,true);
    EXCEPTION WHEN check_violation THEN denied:=true; END;
    IF NOT denied THEN RAISE EXCEPTION 'A direct insert bypassed legacy account protection'; END IF;

    RAISE EXCEPTION USING ERRCODE='ZT001',MESSAGE='Rollback classroom portfolio fixtures';
  EXCEPTION WHEN SQLSTATE 'ZT001' THEN NULL;
  END;
  EXECUTE 'RESET ROLE';
  IF (SELECT encrypted_password FROM auth.users WHERE id=actor) IS DISTINCT FROM original_hash
    OR (SELECT md5(coalesce(jsonb_agg(to_jsonb(v) ORDER BY id)::text,'[]')) FROM public.kmove_portfolio_versions v) IS DISTINCT FROM original_versions
    OR (SELECT to_jsonb(s)::text FROM private.kmove_classroom_settings s WHERE singleton) IS DISTINCT FROM original_settings THEN
    RAISE EXCEPTION 'Portfolio regression fixtures did not restore the original state';
  END IF;
EXCEPTION WHEN OTHERS THEN EXECUTE 'RESET ROLE'; RAISE;
END;
$test$;
ROLLBACK;
SELECT true AS classroom_portfolio_regression_passed;
