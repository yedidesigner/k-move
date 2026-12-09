-- Functional role checks. Run as the owner after migrations with the K/T/C test
-- accounts provisioned. Test PIN state, uploads and actions are rolled back.
begin isolation level repeatable read;
set local statement_timeout='45s';
set local lock_timeout='3s';

do $parity$
declare
  target record; learner uuid; track text; actor_ids uuid[];
  assignment uuid; attachment uuid; student uuid; publication uuid; draft jsonb; submission jsonb;
  post uuid:=gen_random_uuid(); msg uuid; file_id uuid; file_path text; poll uuid;
  reaction uuid:=gen_random_uuid(); revision integer; normal_photos bigint; normal_messages bigint;
  class_posts bigint; sample_post uuid; live_count bigint; grant_problem text; project_class uuid;
begin
  select array_agg(a.user_id) into actor_ids from public.kmove_classroom_accounts a where a.is_test;
  if cardinality(actor_ids) is distinct from 3 then raise exception 'Expected the three prepared test accounts'; end if;
  select count(*) into normal_photos from public.kmove_photo_posts;
  select count(*) into normal_messages from public.kmove_practice_messages;
  select count(*) into class_posts from public.kmove_class_posts;
  select count(*) into live_count from public.kmove_submissions;
  if exists(select 1 from public.kmove_enrollments where user_id=any(actor_ids)) then
    raise exception 'Test accounts must not appear on the live course roster'; end if;
  select p.proname into grant_problem from pg_proc p where p.pronamespace='private'::regnamespace
    and p.proname like 'kmove_test_api_%' and has_function_privilege('authenticated',p.oid,'execute') limit 1;
  if grant_problem is not null then raise exception 'Internal implementation has a direct student grant'; end if;

  update private.kmove_classroom_settings set enabled=true where singleton;
  update public.kmove_classroom_accounts set enabled=true where user_id=any(actor_ids);
  update auth.users set encrypted_password=extensions.crypt(gen_random_uuid()::text,extensions.gen_salt('bf',6))
    where id=any(actor_ids);
  -- Independent test assignment and future ballot make this check repeatable
  -- even after the sample assignment is submitted or the sample poll closes.
  insert into public.kmove_test_assignments(session_number,title,status,allow_resubmit)
    values(1,'권한 검증용 과제','published',true) returning id into assignment;
  insert into public.kmove_test_assignment_targets(assignment_id,user_id) select assignment,user_id from public.kmove_test_enrollments;
  update private.kmove_test_practice_poll_deadlines set closes_at=now()+interval '1 day' where session_number=24;
  insert into public.kmove_test_practice_polls(session_number,question,options,created_by)
    select 24,'연습 시안 선택',array[e.name,'연습 A','연습 B'],p.id from public.kmove_test_enrollments e
      cross join lateral(select id from public.kmove_profiles where role='instructor' order by id limit 1)p
    where e.student_type='regular' returning id into poll;

  for target in select m.user_id,c.id,c.kind from public.kmove_class_memberships m
    join public.kmove_classrooms c on c.id=m.class_id and c.is_test
    where c.slug in ('test-k-project','test-t-tutoring','test-c-cohort-1') order by c.kind desc
  loop
    learner:=target.user_id; track:=target.kind;
    perform set_config('request.jwt.claim.sub',learner::text,true);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',learner,'role','authenticated')::text,true);
    execute 'set local role authenticated';
    if (private.kmove_test_course_type() is distinct from (case track when 'project' then 'regular' when 'tutoring' then 'private' end))
      or (public.kmove_can_study_english() is distinct from (track='project'))
      or (private.is_kmove_test_daily_feed_member() is distinct from (track='project')) then
      raise exception 'Incorrect membership for %',track;
    end if;
    if exists(select 1 from public.kmove_photo_posts) or exists(select 1 from public.kmove_practice_messages)
      or exists(select 1 from public.kmove_submissions) then raise exception 'Live student records were visible'; end if;

    if track in ('project','tutoring') then
      if exists(select 1 from public.kmove_test_practice_polls where winner_published)
        and not exists(select 1 from public.kmove_test_practice_polls p
          cross join lateral public.kmove_test_practice_published_winners(p.session_number) w
          where p.winner_published and w.poll_id=p.id and array_length(w.winners,1)>0) then
        raise exception 'Published practice result is missing'; end if;
      select student_id into strict student from public.kmove_test_enrollments where user_id=learner;
      insert into public.kmove_test_feedback_attachments(student_id,week,kind,title,url,created_by)
        values(student,1,'link','연습 시안','https://example.invalid/design',learner) returning id into attachment;
      draft:=public.kmove_test_save_submission_draft(assignment,jsonb_build_object(
        'note','시안 변경점','image_ids','[]'::jsonb,'attachment_ids',jsonb_build_array(attachment)),0);
      submission:=public.kmove_test_submit_assignment(assignment,(draft->>'version')::integer);
      if (submission->>'user_id')::uuid is distinct from learner or
        not exists(select 1 from public.kmove_test_submission_assets where attachment_id=attachment) then
        raise exception 'Student could not submit its own work'; end if;
      select id into strict publication from public.kmove_test_review_publications limit 1;
      perform public.kmove_test_mark_feedback_read(publication);
      if not exists(select 1 from public.kmove_test_feedback_reads where publication_id=publication and user_id=learner)
        then raise exception 'Student could not read its feedback'; end if;
      msg:=gen_random_uuid(); file_id:=gen_random_uuid(); file_path:=learner||'/1/'||msg||'/'||file_id||'.txt';
      insert into storage.objects(bucket_id,name,owner_id,metadata)
        values('kmove-test-practice-files',file_path,learner::text,'{"size":4,"mimetype":"text/plain"}');
      insert into public.kmove_test_practice_messages(id,session_number,author_id,body,attachments)
        values(msg,1,learner,'연습 공유',jsonb_build_array(jsonb_build_object('id',file_id,'path',file_path,
          'name','예시.txt','size',4,'mime','text/plain','kind','file')));
      update public.kmove_test_practice_messages set body='수정한 메시지' where id=msg;
      if not exists(select 1 from public.kmove_test_practice_messages where id=msg and body='수정한 메시지') then
        raise exception 'Chat write/read failed'; end if;
    else
      if exists(select 1 from public.kmove_test_practice_messages) or exists(select 1 from public.kmove_test_assignments)
        then raise exception 'Cohort inherited legacy course records'; end if;
      insert into public.kmove_class_posts(class_id,kind,body,author_id)
        values(target.id,'homework','코호트 연습',learner) returning id into sample_post;
      if not exists(select 1 from public.kmove_class_posts where id=sample_post) then raise exception 'Cohort homework failed'; end if;
    end if;

    if track='project' then
      file_path:=learner||'/'||post||'/'||gen_random_uuid()||'.jpg';
      insert into storage.objects(bucket_id,name,owner_id) values('kmove-test-daily-photos',file_path,learner::text);
      insert into public.kmove_test_photo_posts(id,paths,caption) values(post,array[file_path],'테스트 앨범');
      update public.kmove_test_photo_posts set caption='수정한 앨범' where id=post;
      insert into public.kmove_test_photo_likes(post_id) values(post);
      insert into public.kmove_test_photo_comments(id,post_id,body) values(reaction,post,'테스트 댓글');
      if not exists(select 1 from public.kmove_test_photo_posts where id=post and caption='수정한 앨범' and version=2)
        or not exists(select 1 from public.kmove_test_photo_likes where post_id=post and user_id=learner)
        or not exists(select 1 from public.kmove_test_photo_comments where id=reaction and user_id=learner) then
        raise exception 'Photo, like or comment failed'; end if;
      if public.kmove_test_practice_self_candidate_index(poll)<>1 or not public.kmove_test_practice_cast_vote_with_reason(poll,2,'읽기 편합니다.')
        or public.kmove_test_practice_my_vote(poll)<>2 then raise exception 'Casting a vote failed'; end if;
      if not public.kmove_test_practice_change_vote_with_reason(poll,3,2,'수정한 선택입니다.')
        or public.kmove_test_practice_my_vote(poll)<>3 then raise exception 'Changing a vote failed'; end if;
      revision:=(public.kmove_read_project('arcade',learner)->>'revision')::integer;
      if (public.kmove_save_project('arcade','{"step":1}',revision,gen_random_uuid()::text,learner)->>'revision')::integer<>revision+1
        then raise exception 'English progress failed'; end if;
    else
      if exists(select 1 from public.kmove_test_photo_posts) or exists(select 1 from public.kmove_test_photo_comments)
        then raise exception 'Member-only daily feed visible to another track'; end if;
    end if;
    execute 'reset role';
  end loop;

  select user_id into strict learner from public.kmove_test_enrollments where student_type='regular';
  perform set_config('request.jwt.claim.sub',learner::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',learner,'role','authenticated')::text,true);
  execute 'set local role authenticated';
  delete from public.kmove_test_photo_comments where id=reaction;
  delete from public.kmove_test_photo_likes where post_id=post and user_id=learner;
  delete from public.kmove_test_photo_posts where id=post;
  if exists(select 1 from public.kmove_test_photo_posts where id=post) then raise exception 'Photo deletion failed'; end if;
  execute 'reset role';

  select m.class_id into strict project_class from public.kmove_class_memberships m join public.kmove_classrooms c on c.id=m.class_id
    where m.user_id=learner and c.slug='test-k-project';
  update public.kmove_class_memberships m set status='completed' where m.user_id=learner and m.class_id=project_class;
  execute 'set local role authenticated';
  if public.kmove_can_study_english() or not private.is_kmove_test_daily_feed_member()
    then raise exception 'Completed student eligibility does not match the real course'; end if;
  execute 'reset role';
  update public.kmove_classroom_accounts set enabled=false where user_id=learner;
  execute 'set local role authenticated';
  if private.is_kmove_test_practice_member() or exists(select 1 from public.kmove_test_submissions)
    then raise exception 'Disabled test account retained access'; end if;
  execute 'reset role';

  if (select count(*) from public.kmove_submissions)<>live_count or (select count(*) from public.kmove_photo_posts)<>normal_photos
    or (select count(*) from public.kmove_practice_messages)<>normal_messages or (select count(*) from public.kmove_class_posts)<>class_posts+1
    then raise exception 'An action changed a live class'; end if;
end $parity$;
rollback;
select true as student_feature_parity_passed;
