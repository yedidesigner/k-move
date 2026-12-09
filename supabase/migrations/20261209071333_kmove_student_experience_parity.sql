-- Existing students keep their course, enrollment, submissions and classroom permissions.
-- K and T exercise the same student UI, constraints, RPCs and policies against
-- separate records. C uses the normal cohort classroom. No production student
-- rows, files, email addresses or third-party sharing grants are copied.
set local search_path = '';
set local check_function_bodies = off;

create function private.kmove_test_course_type() returns text
language sql stable security definer set search_path='' as $$
  select case c.slug when 'test-k-project' then 'regular' when 'test-t-tutoring' then 'private' end
  from public.kmove_classroom_accounts a
  join public.kmove_class_memberships m on m.user_id=a.user_id
  join public.kmove_classrooms c on c.id=m.class_id and c.is_test
  where a.user_id=auth.uid() and a.is_test and private.kmove_classroom_student_ready()
    and ((c.slug='test-k-project' and c.kind='project') or (c.slug='test-t-tutoring' and c.kind='tutoring'))
  order by (c.slug='test-k-project') desc limit 1
$$;
revoke all on function private.kmove_test_course_type() from public,anon,authenticated;
grant execute on function private.kmove_test_course_type() to authenticated;

create function private.is_kmove_test_practice_member() returns boolean
language sql stable security invoker set search_path='' as $$
  select private.kmove_test_course_type() is not null
$$;
create function private.is_kmove_test_daily_feed_member() returns boolean
language sql stable security invoker set search_path='' as $$
  select coalesce(private.kmove_test_course_type()='regular',false)
$$;
revoke all on function private.is_kmove_test_practice_member(),private.is_kmove_test_daily_feed_member() from public,anon,authenticated;
grant execute on function private.is_kmove_test_practice_member(),private.is_kmove_test_daily_feed_member() to authenticated;

-- The manifest includes only student-facing operations and their dependencies.
-- Do not mirror auth/profile tables, instructor RPCs, jobs, notifications,
-- sheet synchronization or triggers that send data outside the database.
create temporary table parity_tables (name text primary key) on commit drop;
insert into parity_tables select 'kmove_'||suffix from unnest(array[
  'feedback_students','enrollments','feedback_images','feedback_pins','feedback_attachments',
  'feedback_attachment_comments','feedback_reads','assignments','assignment_targets',
  'submission_drafts','submissions','submission_assets','review_publications','operation_log',
  'practice_messages','practice_polls','practice_ballots',
  'photo_posts','photo_likes','photo_comments','student_drive_folders'
]) t(suffix);

create temporary table parity_rpc (name text primary key) on commit drop;
insert into parity_rpc select 'kmove_'||suffix from unnest(array[
  'save_submission_draft','submit_assignment','mark_feedback_read',
  'practice_cast_vote','practice_change_vote','practice_cast_vote_with_reason','practice_change_vote_with_reason',
  'practice_has_voted','practice_my_vote','practice_my_vote_reason','practice_poll_complete',
  'practice_self_candidate_index','practice_published_winners','practice_winner_letters'
]) t(suffix);

create temporary table parity_names (source text primary key, dest text not null) on commit drop;
insert into parity_names select name,replace(name,'kmove_','kmove_test_') from parity_tables;
insert into parity_names values
 ('kmove_practice_poll_deadlines','kmove_test_practice_poll_deadlines'),
 ('kmove_storage_is_submitted','kmove_test_storage_is_submitted'),
 ('kmove_validate_assets','kmove_test_validate_assets'),
 ('kmove_practice_close_due_polls','kmove_test_practice_close_due_polls'),
 ('kmove_guard_regular_ballot','kmove_test_guard_regular_ballot'),
 ('guard_kmove_practice_message','guard_kmove_test_practice_message'),
 ('check_kmove_photo_album','check_kmove_test_photo_album'),
 ('set_photo_comment_author','set_test_photo_comment_author'),
 ('is_kmove_daily_feed_member','is_kmove_test_daily_feed_member'),
 ('is_kmove_practice_member','is_kmove_test_practice_member');
insert into parity_names select name,replace(name,'kmove_','kmove_test_') from parity_rpc;
insert into parity_names select 'kmove-'||suffix,'kmove-test-'||suffix from unnest(array[
 'daily-photos','practice-files','feedback-files','feedback-screenshots'
]) t(suffix);

create function pg_temp.parity_sql(source_sql text) returns text language plpgsql as $$
declare entry record;
begin
  for entry in select source,dest from pg_temp.parity_names order by length(source) desc loop
    source_sql:=regexp_replace(source_sql,'\m'||entry.source||'\M',entry.dest,'g');
  end loop;
  return source_sql;
end $$;

-- Copy structure and foreign keys, never the contents of the live tables.
do $$
declare t record; constraint_row record;
begin
  for t in select * from pg_temp.parity_tables loop
    execute format('create table public.%I (like public.%I including all)',pg_temp.parity_sql(t.name),t.name);
    execute format('revoke all on public.%I from public,anon,authenticated',pg_temp.parity_sql(t.name));
    execute format('alter table public.%I enable row level security',pg_temp.parity_sql(t.name));
  end loop;
  for constraint_row in
    select c.relname,pg_get_constraintdef(k.oid) as definition
    from pg_constraint k join pg_class c on c.oid=k.conrelid
    where k.contype='f' and c.relnamespace='public'::regnamespace and c.relname in (select name from pg_temp.parity_tables)
  loop
    execute format('alter table public.%I add %s',pg_temp.parity_sql(constraint_row.relname),pg_temp.parity_sql(constraint_row.definition));
  end loop;
end $$;

create table private.kmove_test_practice_poll_deadlines (like private.kmove_practice_poll_deadlines including all);
revoke all on private.kmove_test_practice_poll_deadlines from public,anon,authenticated;
alter table private.kmove_test_practice_poll_deadlines enable row level security;

-- Private copies of the established business functions keep signatures, retry
-- semantics and validation. Only the explicitly guarded RPC entry points below
-- are callable by students. Function bodies must never reference a live
-- mutable table in the manifest after rewriting.
do $$
declare f record; body text; target text; entry record;
begin
  for f in
    select p.oid,p.proname,n.nspname,pg_get_function_identity_arguments(p.oid) args
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where (n.nspname='public' and p.proname in (select name from pg_temp.parity_rpc))
       or (n.nspname='private' and p.proname in (
          'kmove_save_submission_draft','kmove_submit_assignment','kmove_mark_feedback_read',
          'kmove_validate_assets','kmove_storage_is_submitted','guard_kmove_practice_message',
          'check_kmove_photo_album','set_photo_comment_author','kmove_guard_regular_ballot','kmove_practice_close_due_polls'))
  loop
    body:=pg_temp.parity_sql(pg_get_functiondef(f.oid));
    -- The production ballot endpoints deliberately reject test identities.
    -- The identical ballot rules below run exclusively on isolated ballots.
    body:=replace(body,'if private.kmove_is_test_account() then','if not private.is_kmove_test_practice_member() then');
    for entry in select name,pg_temp.parity_sql(name) mapped from pg_temp.parity_rpc loop
      body:=regexp_replace(body,'\mpublic\.'||entry.mapped||'\M','private.'||replace(entry.mapped,'kmove_test_','kmove_test_api_'),'g');
    end loop;
    target:=case when f.nspname='public' then replace(f.proname,'kmove_','kmove_test_api_') else pg_temp.parity_sql(f.proname) end;
    execute body;
    execute format('revoke all on function private.%I(%s) from public,anon,authenticated',target,f.args);
  end loop;
end $$;

grant execute on function private.kmove_test_storage_is_submitted(text,text) to authenticated;

-- A private guarded entry point is necessary because the original student
-- operations include atomic SECURITY DEFINER submission and ballot functions.
-- Direct REST calls from a live student or disabled test account must also fail.
do $$
declare f record; forwarded text; stmt text; entry text; api text; exposed text;
begin
  for f in
    select p.*,pg_get_function_arguments(p.oid) args,pg_get_function_identity_arguments(p.oid) identity_args,
      pg_get_function_result(p.oid) result
    from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in (select name from pg_temp.parity_rpc)
  loop
    select coalesce(string_agg('$'||i,',' order by i),'') into forwarded from generate_series(1,f.pronargs) i;
    entry:=replace(f.proname,'kmove_','kmove_test_entry_');
    api:=replace(f.proname,'kmove_','kmove_test_api_');
    exposed:=pg_temp.parity_sql(f.proname);
    stmt:=format('begin
      if not private.is_kmove_test_practice_member() then raise insufficient_privilege; end if;
      %s private.%I(%s); end',case when f.proretset then 'return query select * from' else 'return' end,api,forwarded);
    execute format('create function private.%I(%s) returns %s language plpgsql security definer set search_path=%L as %L',entry,f.args,f.result,'',stmt);
    execute format('create function public.%I(%s) returns %s language sql security invoker set search_path=%L as %L',exposed,f.args,f.result,'',format('select * from private.%I(%s)',entry,forwarded));
    execute format('revoke all on function private.%I(%s),public.%I(%s) from public,anon,authenticated',entry,f.identity_args,exposed,f.identity_args);
    execute format('grant execute on function private.%I(%s),public.%I(%s) to authenticated',entry,f.identity_args,exposed,f.identity_args);
  end loop;
end $$;

-- Mirror only privileges already granted to authenticated students. Preserve
-- column grants (for example a student cannot choose the author of a photo).
do $$
declare t record; g record; pol record; tr record; target text;
begin
  for t in select * from pg_temp.parity_tables loop
    target:=pg_temp.parity_sql(t.name);
    for g in select privilege_type from information_schema.table_privileges
      where table_schema='public' and table_name=t.name and grantee='authenticated'
        and privilege_type in ('SELECT','INSERT','UPDATE','DELETE')
    loop execute format('grant %s on public.%I to authenticated',g.privilege_type,target); end loop;
    for g in select distinct cp.privilege_type,cp.column_name from information_schema.column_privileges cp
      where cp.table_schema='public' and cp.table_name=t.name and cp.grantee='authenticated'
        and cp.privilege_type in ('SELECT','INSERT','UPDATE')
        and not has_table_privilege('authenticated',format('public.%I',t.name),cp.privilege_type)
    loop execute format('grant %s (%I) on public.%I to authenticated',g.privilege_type,g.column_name,target); end loop;
    for pol in select * from pg_policies where schemaname='public' and tablename=t.name and roles && array['authenticated','public']::name[]
    loop
      execute format('create policy %I on public.%I as %s for %s to authenticated %s %s',
        pol.policyname,target,pol.permissive,pol.cmd,
        case when pol.qual is not null then 'using ('||pg_temp.parity_sql(pol.qual)||')' else '' end,
        case when pol.with_check is not null then 'with check ('||pg_temp.parity_sql(pol.with_check)||')' else '' end);
    end loop;
    execute format('create policy "Enabled course test students" on public.%I as restrictive for all to authenticated
      using ((select private.is_kmove_test_practice_member())) with check ((select private.is_kmove_test_practice_member()))',target);
  end loop;
  for tr in select pg_get_triggerdef(trg.oid) definition from pg_trigger trg join pg_proc f on f.oid=trg.tgfoid
    where not trg.tgisinternal and trg.tgrelid in (select format('public.%I',name)::regclass from pg_temp.parity_tables)
      and f.proname in ('check_kmove_photo_album','set_photo_comment_author','guard_kmove_practice_message','kmove_guard_regular_ballot')
  loop execute pg_temp.parity_sql(tr.definition); end loop;
end $$;

-- Private test uploads have separate buckets with the same limits, path and
-- published-file rules. Storage policies are attached to storage.objects.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  select pg_temp.parity_sql(id),pg_temp.parity_sql(name),false,file_size_limit,allowed_mime_types
  from storage.buckets where id in ('kmove-daily-photos','kmove-practice-files','kmove-feedback-files','kmove-feedback-screenshots');

do $$
declare pol record; pred text; check_pred text;
begin
  for pol in select * from pg_policies where schemaname='storage' and tablename='objects'
    and (permissive='PERMISSIVE' and concat(qual,with_check) ~ '''kmove-(daily-photos|practice-files|feedback-files|feedback-screenshots)'''
      or policyname in ('Keep published album images','Keep submitted feedback storage','Keep submitted feedback storage content'))
  loop
    pred:=pg_temp.parity_sql(pol.qual); check_pred:=pg_temp.parity_sql(pol.with_check);
    if pol.permissive='PERMISSIVE' then
      if pred is not null then pred:='(select private.is_kmove_test_practice_member()) and ('||pred||')'; end if;
      if check_pred is not null then check_pred:='(select private.is_kmove_test_practice_member()) and ('||check_pred||')'; end if;
    end if;
    execute format('create policy %I on storage.objects as %s for %s to authenticated %s %s',
      'Test '||pol.policyname,pol.permissive,pol.cmd,
      case when pred is not null then 'using ('||pred||')' else '' end,
      case when check_pred is not null then 'with check ('||check_pred||')' else '' end);
  end loop;
end $$;

alter publication supabase_realtime add table public.kmove_test_practice_messages;

-- Read the same released curriculum and applications. Individual English
-- progress is already keyed to auth.uid(). Live classroom-managed students
-- continue to see only their assigned classroom curriculum.
alter policy "Classroom accounts use their own curriculum" on public.kmove_content_publications
using (not (select private.kmove_is_classroom_account()) or kind in ('glossary','guide','path')
  or (select private.is_kmove_test_practice_member())
  or ((select private.is_kmove_instructor()) and not (select private.kmove_is_test_account())));

create or replace function public.kmove_can_study_english() returns boolean
language sql stable security definer set search_path='' as $$
  select case when private.kmove_is_test_account() then
    private.is_kmove_test_daily_feed_member() and exists (
      select 1 from public.kmove_test_enrollments where user_id=auth.uid() and student_type='regular' and status='active')
  else exists(select 1 from public.kmove_enrollments where user_id=auth.uid() and status='active' and student_type='regular')
    or private.is_kmove_instructor() end
$$;

-- Preserve the existing insert/update check verbatim. Only teacher-released
-- assets get new SELECT policies; student uploads stay in separate buckets.
do $$
declare pol record;
begin
  select * into strict pol from pg_policies where schemaname='storage' and tablename='objects'
    and policyname='Classroom test accounts cannot use legacy storage';
  execute format('alter policy %I on storage.objects using ((%s) or (bucket_id in
    (''kmove-english-projects'',''kmove-course-materials'',''kmove-lecture-pages'')
    and (select private.is_kmove_test_practice_member()))) with check (%s)',pol.policyname,pol.qual,pol.with_check);
  for pol in select * from pg_policies where schemaname='storage' and tablename='objects' and cmd='SELECT'
    and permissive='PERMISSIVE' and qual ~ '''kmove-(lecture-pages|course-materials)''' and qual like '%kmove_enrollments%'
  loop
    execute format('create policy %I on storage.objects for select to authenticated using (
      (select private.is_kmove_test_practice_member()) and (%s))','Test '||pol.policyname,pg_temp.parity_sql(pol.qual));
  end loop;
end $$;

-- Provision only practice data, using the trusted classroom membership and
-- profile, never a browser-supplied name or a real student's enrollment.
insert into public.kmove_test_feedback_students (user_id,name)
  select distinct a.user_id,p.username from public.kmove_classroom_accounts a
  join public.kmove_profiles p on p.id=a.user_id and p.role='student'
  join public.kmove_class_memberships m on m.user_id=a.user_id
  join public.kmove_classrooms c on c.id=m.class_id and c.is_test
  where a.is_test and c.slug in ('test-k-project','test-t-tutoring');
insert into public.kmove_test_enrollments(user_id,student_id,name,student_type,status)
  select s.user_id,s.id,s.name,case c.kind when 'project' then 'regular' else 'private' end,m.status
  from public.kmove_test_feedback_students s join public.kmove_class_memberships m on m.user_id=s.user_id
  join public.kmove_classrooms c on c.id=m.class_id and c.is_test and c.slug in ('test-k-project','test-t-tutoring');

do $fixtures$
declare assignment_id uuid; review_assignment uuid; teacher uuid; closed_poll uuid;
begin
  insert into public.kmove_test_assignments(session_number,title,description,status)
    values (1,'디자인 시안 제출 연습','작업 이미지를 첨부하고 수정한 내용을 적어 제출하세요.','published')
    returning id into assignment_id;
  insert into public.kmove_test_assignment_targets(assignment_id,user_id)
    select assignment_id,user_id from public.kmove_test_enrollments;
  select id into teacher from public.kmove_profiles where role='instructor' order by id limit 1;
  if teacher is not null then
    insert into public.kmove_test_assignments(session_number,title,description,status,allow_resubmit)
      values (2,'피드백 확인 연습','받은 피드백을 확인하고 수정본을 제출할 수 있습니다.','published',true)
      returning id into review_assignment;
    insert into public.kmove_test_assignment_targets(assignment_id,user_id)
      select review_assignment,user_id from public.kmove_test_enrollments;
    with example as (
      insert into public.kmove_test_submissions(assignment_id,user_id,student_id,version,note,late)
      select review_assignment,user_id,student_id,1,'첫 번째 시안의 글자 크기와 간격을 조정했습니다.',false
      from public.kmove_test_enrollments returning id
    )
    insert into public.kmove_test_review_publications
      (submission_id,strengths,improvements,next_steps,decision,pins,asset_comments,version,published_by)
      select id,'제목과 본문의 위계가 잘 보입니다.','본문의 줄 간격을 비교해 보세요.',
        '두 시안을 나란히 놓고 읽기 편한 쪽을 선택해 주세요.','changes_requested','[]','{}',1,teacher from example;

    insert into private.kmove_test_practice_poll_deadlines(session_number,closes_at)
      select session_number,closes_at from private.kmove_practice_poll_deadlines where session_number between 3 and 24;
    insert into public.kmove_test_practice_polls(session_number,question,options,status,closed_at,winner_published,created_by)
      select d.session_number,'지난 시안 투표 결과 연습',array[e.name,'연습 참가자 A','연습 참가자 B'],'closed',d.closes_at,true,teacher
      from public.kmove_test_enrollments e cross join lateral(select session_number,closes_at
        from private.kmove_test_practice_poll_deadlines where closes_at<=now() order by closes_at desc limit 1)d
      where e.student_type='regular' returning id into closed_poll;
    if closed_poll is not null then
      insert into public.kmove_test_practice_ballots(poll_id,voter_id,option_index,selection_reason)
        select closed_poll,user_id,2,'시안의 순서를 따라 읽기 편했습니다.' from public.kmove_test_enrollments where student_type='regular';
    end if;
    insert into public.kmove_test_practice_polls(session_number,question,options,created_by)
      select d.session_number,'시안 발표 투표 연습',array[e.name,'연습 참가자 A','연습 참가자 B'],teacher
      from public.kmove_test_enrollments e cross join lateral (select session_number from private.kmove_test_practice_poll_deadlines
        where closes_at>now() order by closes_at limit 1) d where e.student_type='regular';
  end if;
end $fixtures$;

-- Track enrollment changes made through normal classroom management. A removed
-- membership immediately loses access through kmove_test_course_type(), while
-- the student's existing sandbox history remains available if re-enrolled.
create function private.kmove_sync_test_course_member() returns trigger
language plpgsql security definer set search_path='' as $$
declare course_type text; student_record public.kmove_test_feedback_students;
begin
  select case c.kind when 'project' then 'regular' else 'private' end into course_type
  from public.kmove_classrooms c join public.kmove_classroom_accounts a on a.user_id=new.user_id and a.is_test
  where c.id=new.class_id and c.is_test and ((c.kind='project' and c.slug='test-k-project')
    or (c.kind='tutoring' and c.slug='test-t-tutoring'));
  if course_type is null then return new; end if;
  insert into public.kmove_test_feedback_students(user_id,name)
    select id,username from public.kmove_profiles where id=new.user_id and role='student'
    on conflict (user_id) do update set name=excluded.name returning * into student_record;
  if student_record.id is not null then
    insert into public.kmove_test_enrollments(user_id,student_id,name,student_type,status)
      values(new.user_id,student_record.id,student_record.name,course_type,new.status)
      on conflict(user_id) do update set status=excluded.status,name=excluded.name,student_type=excluded.student_type;
    insert into public.kmove_test_assignment_targets(assignment_id,user_id)
      select id,new.user_id from public.kmove_test_assignments where title in ('디자인 시안 제출 연습','피드백 확인 연습')
      on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function private.kmove_sync_test_course_member() from public,anon,authenticated;
create trigger kmove_sync_test_course_member after insert or update of status on public.kmove_class_memberships
for each row execute function private.kmove_sync_test_course_member();
