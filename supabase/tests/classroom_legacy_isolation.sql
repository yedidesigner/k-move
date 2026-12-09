-- Read-only regression checks after both classroom migrations and provisioning
-- the real K/T/C test accounts. Run as the database owner.
-- Uses only test UUIDs and row counts; no names, passwords, tokens, or student
-- work are returned. No production row is inserted, updated, or deleted.
BEGIN READ ONLY;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '3s';

DO $test$
declare
  test_ids uuid[];
  actor uuid;
  legacy_actor uuid;
  instructor_actor uuid;
  table_name text;
  key_name text;
  total bigint;
  course_ready boolean;
  english_ready boolean;
  expected_messages bigint;
  expected_photos bigint;
  expected_publications bigint;
  command text;
  denied boolean;
  missing_id uuid := '00000000-0000-4000-8000-000000000099';
begin
  select array_agg(a.user_id order by a.user_id) into test_ids
    from public.kmove_classroom_accounts a where a.is_test;
  if coalesce(cardinality(test_ids),0)<3 then
    raise exception 'Prerequisite: provision the three separate K/T/C test accounts first';
  end if;
  if exists(select 1 from public.kmove_classroom_accounts a
    join public.kmove_profiles p on p.id=a.user_id
    where a.is_test and p.role<>'student') then
    raise exception 'A classroom test account must never have the instructor role';
  end if;
  if has_function_privilege('anon','private.kmove_is_test_account()','EXECUTE')
    or has_function_privilege('anon','private.kmove_is_classroom_account()','EXECUTE') then
    raise exception 'Anonymous callers must not execute classroom identity helpers';
  end if;

  select e.user_id into legacy_actor from public.kmove_enrollments e
    join public.kmove_profiles p on p.id=e.user_id
    where e.student_type='regular' and e.status='active' and p.role='student'
      and not exists(select 1 from public.kmove_classroom_accounts a where a.user_id=e.user_id)
    order by e.user_id limit 1;
  select p.id into instructor_actor from public.kmove_profiles p
    where p.role='instructor'
      and not exists(select 1 from public.kmove_classroom_accounts a where a.user_id=p.id and a.is_test)
    order by p.id limit 1;
  if legacy_actor is null or instructor_actor is null then
    raise exception 'Prerequisite: existing regular student and instructor are required';
  end if;
  select count(*) into expected_messages from public.kmove_practice_messages;
  select count(*) into expected_photos from public.kmove_photo_posts;
  select count(*) into expected_publications from public.kmove_content_publications;

  foreach actor in array test_ids loop
    perform set_config('request.jwt.claim.sub',actor::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated')::text,true);
    execute 'SET LOCAL ROLE authenticated';
    if current_user <> 'authenticated' then raise exception 'RLS must be checked as authenticated'; end if;
    course_ready := private.is_kmove_test_practice_member();
    english_ready := private.is_kmove_test_daily_feed_member() and exists(select 1 from public.kmove_test_enrollments where user_id=actor and status='active');
    if private.kmove_is_test_account() is distinct from true
      or private.kmove_is_classroom_account() is distinct from true
      or private.is_kmove_instructor() is distinct from false
      or private.is_kmove_daily_feed_member() is distinct from false
      or private.is_kmove_practice_member() is distinct from false
      or public.kmove_can_study_english() is distinct from english_ready then
      raise exception 'Test isolation is not independent of classroom enrollment and rollout state';
    end if;
    if (select count(*) from public.kmove_profiles where id=actor and role='student')<>1 then
      raise exception 'The test student must still be able to load its own profile';
    end if;

    -- Empty results are required even when the client omits all UI filters.
    foreach table_name in array array[
      'kmove_photo_posts','kmove_photo_comments','kmove_photo_likes',
      'kmove_practice_messages','kmove_practice_polls',
      'kmove_student_notes','kmove_review_drafts','kmove_content_drafts','kmove_operation_log'
    ] loop
      execute format('select count(*) from public.%I',table_name) into total;
      if total<>0 then raise exception 'Test account can read legacy shared/private table %',table_name; end if;
    end loop;
    foreach table_name in array array[
      'kmove_profiles','kmove_portfolios','kmove_portfolio_versions','kmove_promises',
      'kmove_enrollments','kmove_assignment_targets','kmove_submissions',
      'kmove_submission_drafts','kmove_feedback_reads','kmove_student_drive_folders',
      'kmove_feedback_students','kmove_english_progress'
    ] loop
      key_name := case when table_name='kmove_profiles' then 'id' else 'user_id' end;
      execute format('select count(*) from public.%I where %I is distinct from $1',table_name,key_name)
        into total using actor;
      if total<>0 then raise exception 'Test account can read another user in %',table_name; end if;
    end loop;
    if not english_ready and exists(select 1 from public.kmove_english_lessons) then raise exception 'English curriculum outside eligible track'; end if;
    if not course_ready and exists(select 1 from public.kmove_content_publications where kind not in ('glossary','guide','path')) then
      raise exception 'A classroom account inherited legacy sessions or announcements';
    end if;
    if exists(select 1 from public.kmove_assignments a where not exists(
      select 1 from public.kmove_assignment_targets t where t.assignment_id=a.id and t.user_id=actor
    )) then raise exception 'An unassigned legacy assignment is visible'; end if;
    if exists(select 1 from public.kmove_feedback_images i where not exists(
      select 1 from public.kmove_feedback_students s where s.id=i.student_id and s.user_id=actor
    )) or exists(select 1 from public.kmove_feedback_attachments a where not exists(
      select 1 from public.kmove_feedback_students s where s.id=a.student_id and s.user_id=actor
    )) then raise exception 'Another student feedback attachment is visible'; end if;
    if exists(select 1 from public.kmove_feedback_pins p where not exists(
      select 1 from public.kmove_feedback_images i where i.id=p.image_id
    )) or exists(select 1 from public.kmove_feedback_attachment_comments c where not exists(
      select 1 from public.kmove_feedback_attachments a where a.id=c.attachment_id
    )) then raise exception 'Comments on inaccessible feedback assets are visible'; end if;
    if exists(select 1 from public.kmove_review_publications p where not exists(
      select 1 from public.kmove_submissions s where s.id=p.submission_id and s.user_id=actor
    )) or exists(select 1 from public.kmove_submission_assets a where not exists(
      select 1 from public.kmove_submissions s where s.id=a.submission_id and s.user_id=actor
    )) then raise exception 'Another student submission or review is visible'; end if;
    if exists(select 1 from storage.objects where bucket_id in (
      'kmove-daily-photos','kmove-practice-files','kmove-feedback-files','kmove-feedback-screenshots'
    ) or (bucket_id='kmove-english-projects' and not english_ready)
      or (bucket_id in ('kmove-lecture-pages','kmove-course-materials') and not course_ready)) then raise exception 'Legacy storage is visible to a test account'; end if;

    -- Direct RPC calls must also fail; hiding screens or filtering rows is not sufficient.
    -- The transaction is READ ONLY, so an accidentally accepted write cannot persist.
    foreach command in array array[
      'select * from public.kmove_daily_photo_page(null,null)',
      format('select public.kmove_practice_has_voted(%L::uuid)',missing_id),
      format('select public.kmove_practice_poll_complete(%L::uuid)',missing_id),
      'select * from public.kmove_practice_published_winners(1::smallint)',
      format('select public.kmove_practice_winner_letters(%L::uuid)',missing_id),
      format('select public.kmove_practice_cast_vote(%L::uuid,1)',missing_id),
      format('select public.kmove_practice_change_vote(%L::uuid,1,2)',missing_id),
      format('select public.kmove_practice_cast_vote_with_reason(%L::uuid,1,%L)',missing_id,'격리 확인'),
      format('select public.kmove_practice_change_vote_with_reason(%L::uuid,1,2,%L)',missing_id,'격리 확인'),
      format('select public.kmove_practice_my_vote(%L::uuid)',missing_id),
      format('select public.kmove_practice_my_vote_reason(%L::uuid)',missing_id),
      format('select public.kmove_practice_self_candidate_index(%L::uuid)',missing_id),
      format('select public.kmove_read_project(%L,%L::uuid)','arcade',legacy_actor)
    ] loop
      denied := false;
      begin
        execute command;
      exception when insufficient_privilege then
        denied := true;
      end;
      if not denied then raise exception 'Legacy RPC accepted a classroom test account: %',split_part(command,'(',1); end if;
    end loop;
    execute 'RESET ROLE';
  end loop;

  -- Existing students keep their original membership and community visibility.
  perform set_config('request.jwt.claim.sub',legacy_actor::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',legacy_actor,'role','authenticated')::text,true);
  execute 'SET LOCAL ROLE authenticated';
  if private.kmove_is_test_account() or private.kmove_is_classroom_account()
    or not private.is_kmove_daily_feed_member() or not private.is_kmove_practice_member()
    or not public.kmove_can_study_english() then raise exception 'Existing student membership changed'; end if;
  if (select count(*) from public.kmove_practice_messages)<>expected_messages
    or (select count(*) from public.kmove_photo_posts)<>expected_photos then
    raise exception 'Existing student community access changed';
  end if;
  execute 'RESET ROLE';

  perform set_config('request.jwt.claim.sub',instructor_actor::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',instructor_actor,'role','authenticated')::text,true);
  execute 'SET LOCAL ROLE authenticated';
  if not private.is_kmove_instructor() or private.kmove_is_test_account()
    or not private.is_kmove_daily_feed_member() or not private.is_kmove_practice_member()
    or not public.kmove_can_study_english() then raise exception 'Instructor permissions changed'; end if;
  if (select count(*) from public.kmove_content_publications)<>expected_publications then
    raise exception 'Instructor content access changed';
  end if;
  execute 'RESET ROLE';
exception when others then
  execute 'RESET ROLE';
  raise;
end;
$test$;

ROLLBACK;
SELECT true AS classroom_legacy_isolation_passed;
