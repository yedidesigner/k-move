-- Run as the database owner after kmove_tutoring_direct_temporary_pin.
-- With psql, use: psql -v ON_ERROR_STOP=1 -f supabase/tests/tutoring_direct_pin.sql
-- Every fixture change is rolled back. No credentials or tokens are returned.
BEGIN;
SET LOCAL statement_timeout = '15s';
SET LOCAL lock_timeout = '3s';

DO $test$
declare
  fixture record;
  first_result jsonb;
  second_result jsonb;
  saved_hash text;
  saved_auth text;
  saved_sessions text;
  before_records jsonb := '{}'::jsonb;
  table_name text;
  key_name text;
  fingerprint text;
  denied boolean;
  collision_suffix text := substr(replace(gen_random_uuid()::text,'-',''),1,12);
  collision_email text;
begin
  select e.user_id,e.student_id,e.name,u.email,i.id as instructor_id
  into fixture
  from public.kmove_enrollments e
  join auth.users u on u.id=e.user_id
  join public.kmove_profiles i
    on i.id::text=u.raw_app_meta_data->>'kmove_invited_by' and i.role='instructor'
  where e.student_type='private' and e.status='active'
    and case when nullif(u.encrypted_password,'') is null then false
      else extensions.crypt('Kmove:1234',u.encrypted_password)=u.encrypted_password end
  order by e.user_id
  limit 1
  for update of u,e;
  if fixture.user_id is null then
    raise exception 'Test prerequisite: an active instructor-registered student with temporary PIN is required';
  end if;

  -- Check preserved account links and complete learning rows, not only counts.
  foreach table_name in array array[
    'kmove_profiles','kmove_feedback_students','kmove_enrollments',
    'kmove_student_notes','kmove_submissions','kmove_portfolios'
  ] loop
    key_name := case when table_name='kmove_profiles' then 'id' else 'user_id' end;
    execute format(
      'select md5(coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text)::text,''[]'')) from public.%I t where %I=$1',
      table_name,key_name
    ) into fingerprint using fixture.user_id;
    before_records := before_records||jsonb_build_object(table_name,fingerprint);
  end loop;
  select encrypted_password,md5(to_jsonb(u)::text) into saved_hash,saved_auth
    from auth.users u where id=fixture.user_id;
  select md5(coalesce(jsonb_agg(to_jsonb(s) order by id)::text,'[]')) into saved_sessions
    from auth.sessions s where user_id=fixture.user_id;

  if has_function_privilege('anon','private.kmove_initialize_tutoring_pin(uuid)','EXECUTE')
    or has_function_privilege('authenticated','private.kmove_initialize_tutoring_pin(uuid)','EXECUTE')
    or has_function_privilege('service_role','private.kmove_initialize_tutoring_pin(uuid)','EXECUTE') then
    raise exception 'Internal initialization helper must be owner-only';
  end if;
  if has_function_privilege('anon','public.kmove_ensure_private_invitation(text,text)','EXECUTE') then
    raise exception 'Anonymous callers must not have invitation RPC execution privilege';
  end if;

  -- Roll this subtransaction back before checking the original records again.
  begin
    perform set_config('request.jwt.claim.sub',fixture.user_id::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',fixture.user_id,'role','authenticated')::text,true);
    if public.kmove_tutoring_needs_pin() is distinct from true then
      raise exception 'Temporary PIN must require initial PIN setup';
    end if;
    denied := false;
    begin
      perform public.kmove_ensure_private_invitation(fixture.name,fixture.email);
    exception when insufficient_privilege then
      denied := true;
    end;
    if not denied then raise exception 'A student must not provision tutoring accounts'; end if;

    perform set_config('request.jwt.claim.sub',fixture.instructor_id::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',fixture.instructor_id,'role','authenticated')::text,true);
    first_result := public.kmove_ensure_private_invitation(fixture.name,fixture.email);
    second_result := public.kmove_ensure_private_invitation(fixture.name,fixture.email);
    if first_result->>'user_id' is distinct from fixture.user_id::text
      or second_result->>'user_id' is distinct from fixture.user_id::text
      or first_result->>'login_ready' is distinct from 'true'
      or second_result->>'login_ready' is distinct from 'true'
      or first_result->>'temporary_password' is distinct from 'true'
      or second_result->>'temporary_password' is distinct from 'true'
      or first_result->>'provisioned' is distinct from 'false'
      or second_result->>'provisioned' is distinct from 'false'
      or second_result->>'can_deliver_initial_link' is distinct from 'false'
      or second_result->>'can_deliver_manual_link' is distinct from 'false' then
      raise exception 'Repeated registration must return the existing ready temporary-PIN account';
    end if;
    if (select count(*) from auth.users where lower(email)=lower(fixture.email))<>1
      or (select count(*) from public.kmove_profiles where id=fixture.user_id)<>1
      or (select count(*) from public.kmove_feedback_students where user_id=fixture.user_id)<>1
      or (select count(*) from public.kmove_enrollments
          where user_id=fixture.user_id and student_id=fixture.student_id)<>1
      or (select encrypted_password from auth.users where id=fixture.user_id) is distinct from saved_hash
      or (select md5(to_jsonb(u)::text) from auth.users u where id=fixture.user_id) is distinct from saved_auth
      or (select md5(coalesce(jsonb_agg(to_jsonb(s) order by id)::text,'[]'))
          from auth.sessions s where user_id=fixture.user_id) is distinct from saved_sessions then
      raise exception 'Repeated registration changed account links, PIN, or existing sessions';
    end if;
    foreach table_name in array array[
      'kmove_profiles','kmove_feedback_students','kmove_enrollments',
      'kmove_student_notes','kmove_submissions','kmove_portfolios'
    ] loop
      key_name := case when table_name='kmove_profiles' then 'id' else 'user_id' end;
      execute format(
        'select md5(coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text)::text,''[]'')) from public.%I t where %I=$1',
        table_name,key_name
      ) into fingerprint using fixture.user_id;
      if fingerprint is distinct from before_records->>table_name then
        raise exception 'Repeated registration changed preserved records in %',table_name;
      end if;
    end loop;

    -- A chosen PIN is never reset by registration, including concurrent retries.
    update auth.users set encrypted_password=extensions.crypt('Kmove:8073',extensions.gen_salt('bf',10))
      where id=fixture.user_id;
    select encrypted_password into saved_hash from auth.users where id=fixture.user_id;
    first_result := public.kmove_ensure_private_invitation(fixture.name,fixture.email);
    if first_result->>'login_ready' is distinct from 'true'
      or first_result->>'temporary_password' is distinct from 'false'
      or first_result->>'provisioned' is distinct from 'false'
      or (select encrypted_password from auth.users where id=fixture.user_id) is distinct from saved_hash then
      raise exception 'An established personal PIN was changed or misreported on retry';
    end if;
    perform set_config('request.jwt.claim.sub',fixture.user_id::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',fixture.user_id,'role','authenticated')::text,true);
    if public.kmove_tutoring_needs_pin() is distinct from false then
      raise exception 'An established personal PIN must clear initial setup';
    end if;

    -- Completed students must not be reactivated or given a new PIN implicitly.
    update public.kmove_enrollments set status='completed' where user_id=fixture.user_id;
    update auth.users set encrypted_password='',email_confirmed_at=null where id=fixture.user_id;
    select md5(to_jsonb(u)::text) into fingerprint from auth.users u where id=fixture.user_id;
    perform set_config('request.jwt.claim.sub',fixture.instructor_id::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',fixture.instructor_id,'role','authenticated')::text,true);
    if private.kmove_initialize_tutoring_pin(fixture.user_id) is distinct from false then
      raise exception 'Completed student was provisioned by the internal helper';
    end if;
    first_result := public.kmove_ensure_private_invitation(fixture.name,fixture.email);
    if first_result->>'login_ready' is distinct from 'false'
      or first_result->>'provisioned' is distinct from 'false'
      or (select status from public.kmove_enrollments where user_id=fixture.user_id) is distinct from 'completed'
      or (select md5(to_jsonb(u)::text) from auth.users u where id=fixture.user_id) is distinct from fingerprint
      or (select md5(coalesce(jsonb_agg(to_jsonb(s) order by id)::text,'[]'))
          from auth.sessions s where user_id=fixture.user_id) is distinct from saved_sessions then
      raise exception 'Completed registration changed Auth state, sessions, or enrollment status';
    end if;

    -- Existing active accounts lacking a PIN are initialized on the same IDs.
    update public.kmove_enrollments set status='active' where user_id=fixture.user_id;
    perform set_config('request.jwt.claim.sub',fixture.user_id::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',fixture.user_id,'role','authenticated')::text,true);
    if public.kmove_tutoring_needs_pin() is distinct from true then
      raise exception 'An empty PIN must require setup';
    end if;
    perform set_config('request.jwt.claim.sub',fixture.instructor_id::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',fixture.instructor_id,'role','authenticated')::text,true);
    first_result := public.kmove_ensure_private_invitation(fixture.name,fixture.email);
    if first_result->>'user_id' is distinct from fixture.user_id::text
      or first_result->>'login_ready' is distinct from 'true'
      or first_result->>'temporary_password' is distinct from 'true'
      or first_result->>'provisioned' is distinct from 'true'
      or (select email_confirmed_at from auth.users where id=fixture.user_id) is null
      or exists(select 1 from auth.sessions where user_id=fixture.user_id)
      or exists(select 1 from auth.refresh_tokens where user_id=fixture.user_id::text)
      or exists(select 1 from auth.one_time_tokens where user_id=fixture.user_id) then
      raise exception 'Active no-PIN registration did not initialize login and clear obsolete Auth state';
    end if;
    select encrypted_password into saved_hash from auth.users where id=fixture.user_id;
    if private.kmove_initialize_tutoring_pin(fixture.user_id) is distinct from false
      or (select encrypted_password from auth.users where id=fixture.user_id) is distinct from saved_hash then
      raise exception 'Initialization must be conditional and idempotent';
    end if;
    perform set_config('request.jwt.claim.sub',fixture.user_id::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',fixture.user_id,'role','authenticated')::text,true);
    if public.kmove_tutoring_needs_pin() is distinct from true then
      raise exception 'Newly initialized temporary PIN must require setup';
    end if;

    -- NULL roster ownership must still block a normalized duplicate name.
    perform set_config('request.jwt.claim.sub',fixture.instructor_id::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',fixture.instructor_id,'role','authenticated')::text,true);
    collision_email := 'pin-regression-'||collision_suffix||'@example.invalid';
    insert into public.kmove_feedback_students(name,user_id)
      values(' ＴＵＴＯＲ'||upper(collision_suffix)||' ',null);
    denied := false;
    begin
      perform public.kmove_ensure_private_invitation('tutor'||collision_suffix,collision_email);
    exception when check_violation then
      denied := true;
    end;
    if not denied then raise exception 'Unlinked normalized duplicate roster name passed registration preflight'; end if;
    if exists(select 1 from auth.users where lower(email)=collision_email) then
      raise exception 'Duplicate-name preflight unexpectedly created an Auth account';
    end if;

    raise exception using errcode='ZT001',message='Rollback regression fixtures';
  exception when sqlstate 'ZT001' then
    null;
  end;

  -- The deliberately rolled-back fixture leaves every protected row identical.
  foreach table_name in array array[
    'kmove_profiles','kmove_feedback_students','kmove_enrollments',
    'kmove_student_notes','kmove_submissions','kmove_portfolios'
  ] loop
    key_name := case when table_name='kmove_profiles' then 'id' else 'user_id' end;
    execute format(
      'select md5(coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text)::text,''[]'')) from public.%I t where %I=$1',
      table_name,key_name
    ) into fingerprint using fixture.user_id;
    if fingerprint is distinct from before_records->>table_name then
      raise exception 'Regression fixtures changed preserved records in %',table_name;
    end if;
  end loop;
  if (select md5(to_jsonb(u)::text) from auth.users u where id=fixture.user_id) is distinct from saved_auth
    or (select md5(coalesce(jsonb_agg(to_jsonb(s) order by id)::text,'[]'))
        from auth.sessions s where user_id=fixture.user_id) is distinct from saved_sessions
    or exists(select 1 from public.kmove_feedback_students
        where name=' ＴＵＴＯＲ'||upper(collision_suffix)||' ') then
    raise exception 'Regression fixtures did not restore original Auth or roster state';
  end if;
end
$test$;

ROLLBACK;
SELECT true AS tutoring_direct_pin_regression_passed;
