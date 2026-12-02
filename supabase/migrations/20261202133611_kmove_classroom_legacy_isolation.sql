-- Isolate the classroom pilot from the existing K-MOVE community.
-- Depends on 20261202133235_kmove_classroom_foundation.sql.
-- This migration changes permissions only. It does not alter accounts,
-- enrollments, passwords, student work, or any existing learning record.
-- Test identity is independent of the classroom rollout's enabled flags.

create or replace function private.kmove_is_test_account()
returns boolean
language sql stable security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.kmove_classroom_accounts a
    where a.user_id = (select auth.uid()) and a.is_test
  );
$function$;

create or replace function private.kmove_is_classroom_account()
returns boolean
language sql stable security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.kmove_classroom_accounts a
    where a.user_id = (select auth.uid())
  );
$function$;

revoke all on function private.kmove_is_test_account(),
  private.kmove_is_classroom_account() from public, anon, authenticated;
grant execute on function private.kmove_is_test_account(),
  private.kmove_is_classroom_account() to authenticated;

-- These existing helpers also guard SECURITY DEFINER RPCs and storage
-- policies. A restrictive table policy alone would not cover those RPCs.
CREATE OR REPLACE FUNCTION private.is_kmove_daily_feed_member()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select not (select private.kmove_is_test_account()) and (
    auth.uid() is not null and (
    private.is_kmove_instructor() or exists (
      select 1 from public.kmove_enrollments e
      where e.user_id = (select auth.uid()) and e.student_type = 'regular'
        and e.status in ('active', 'completed')
    )
  )
  );
$function$
;

CREATE OR REPLACE FUNCTION private.is_kmove_practice_member()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select not (select private.kmove_is_test_account()) and (
    auth.uid() is not null and (
    (select private.is_kmove_instructor())
    or (
      exists (select 1 from public.kmove_profiles p
        where p.id = (select auth.uid()) and p.role = 'student')
      and exists (select 1 from public.kmove_enrollments e
        where e.user_id = (select auth.uid()) and e.status in ('active', 'completed'))
    )
  )
  );
$function$
;

CREATE OR REPLACE FUNCTION public.kmove_can_study_english()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select not (select private.kmove_is_test_account()) and (
    exists(select 1 from public.kmove_enrollments where user_id=(select auth.uid()) and status='active' and student_type='regular')
      or exists(select 1 from public.kmove_profiles where id=(select auth.uid()) and role='instructor')
  );
$function$
;

-- Existing own-user RLS remains authoritative for profiles, portfolios,
-- promises, individual feedback, student notes, submissions, and Drive links.
-- In particular, no profile role or instructor permission is granted here.

-- New classroom students must not inherit the old K-MOVE sessions or notices
-- merely because they have a profile. Shared reference material remains usable.
-- This gate applies even when a classroom account is currently disabled.
create policy "Classroom accounts use their own curriculum"
on public.kmove_content_publications
as restrictive for select to authenticated
using (
  not (select private.kmove_is_classroom_account())
  or kind in ('glossary', 'guide', 'path')
  or (
    (select private.is_kmove_instructor())
    and not (select private.kmove_is_test_account())
  )
);

-- No test account may access legacy work/media buckets. New classroom upload
-- buckets are deliberately outside this list and require their own RLS.
-- The lecture/material policies otherwise use a broad active-enrollment check;
-- new classroom accounts must not inherit that old curriculum either.
create policy "Classroom test accounts cannot use legacy storage"
on storage.objects
as restrictive for all to authenticated
using (
  bucket_id not in (
    'kmove-daily-photos', 'kmove-practice-files', 'kmove-english-projects',
    'kmove-feedback-files', 'kmove-feedback-screenshots',
    'kmove-lecture-pages', 'kmove-course-materials'
  )
  or (
    not (select private.kmove_is_test_account())
    and (
      bucket_id not in ('kmove-lecture-pages', 'kmove-course-materials')
      or not (select private.kmove_is_classroom_account())
      or (select private.is_kmove_instructor())
    )
  )
)
with check (
  bucket_id not in (
    'kmove-daily-photos', 'kmove-practice-files', 'kmove-english-projects',
    'kmove-feedback-files', 'kmove-feedback-screenshots',
    'kmove-lecture-pages', 'kmove-course-materials'
  )
  or (
    not (select private.kmove_is_test_account())
    and (
      bucket_id not in ('kmove-lecture-pages', 'kmove-course-materials')
      or not (select private.kmove_is_classroom_account())
      or (select private.is_kmove_instructor())
    )
  )
);

-- These legacy ballot RPCs check enrollment directly rather than calling
-- is_kmove_practice_member(). Keep their existing bodies and add an early gate
-- so even an accidental legacy enrollment cannot turn a test into a voter.
CREATE OR REPLACE FUNCTION public.kmove_practice_cast_vote(p_poll uuid, p_option integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_status text;
  v_count integer;
  v_session smallint;
  v_deadline timestamptz;
  v_options text[];
  v_name text;
  v_added integer;
begin
  if private.kmove_is_test_account() then
    raise exception '테스트 수업에서는 기존 K-MOVE 투표를 이용할 수 없습니다.' using errcode = '42501';
  end if;
  select btrim(e.name) into v_name
  from public.kmove_profiles p join public.kmove_enrollments e on e.user_id=p.id
  where p.id=auth.uid() and p.role='student'
    and e.status in ('active','completed') and e.student_type='regular' limit 1;
  if v_name is null or v_name in ('','홍길동','홍길순') then
    raise exception '등록된 실제 수강생만 투표할 수 있습니다.' using errcode='42501';
  end if;
  select p.status,array_length(p.options,1),p.session_number,p.options
    into v_status,v_count,v_session,v_options
  from public.kmove_practice_polls p where p.id=p_poll for share;
  if v_status is null then
    raise exception '투표를 찾을 수 없습니다.' using errcode='23514';
  end if;
  select closes_at into v_deadline from private.kmove_practice_poll_deadlines
    where session_number=v_session;
  if v_status <> 'open' or v_deadline is null or clock_timestamp() >= v_deadline then
    raise exception '수업 시간이 종료되어 투표가 마감되었습니다.' using errcode='23514';
  end if;
  if not (v_name = any(v_options)) then
    raise exception '이 투표의 후보 명단에 포함된 수강생만 참여할 수 있습니다.' using errcode='42501';
  end if;
  if p_option is null or p_option not between 1 and v_count then
    raise exception '후보 한 명만 선택해 주세요.' using errcode='23514';
  end if;
  if v_options[p_option] = v_name then
    raise exception '자신을 사랑하는 당신! 칭찬합니다! 하지만 투표는 다른 친구에게 해주세요❤️' using errcode='23514';
  end if;
  insert into public.kmove_practice_ballots (poll_id,voter_id,option_index)
    values (p_poll,auth.uid(),p_option)
    on conflict (poll_id,voter_id) do nothing;
  get diagnostics v_added = row_count;
  return v_added=1;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.kmove_practice_change_vote(p_poll uuid, p_option integer, p_previous integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_status text;
  v_count integer;
  v_session smallint;
  v_deadline timestamptz;
  v_options text[];
  v_name text;
  v_updated integer;
begin
  if private.kmove_is_test_account() then
    raise exception '테스트 수업에서는 기존 K-MOVE 투표를 이용할 수 없습니다.' using errcode = '42501';
  end if;
  select btrim(e.name) into v_name
  from public.kmove_profiles p join public.kmove_enrollments e on e.user_id=p.id
  where p.id=auth.uid() and p.role='student'
    and e.status in ('active','completed') and e.student_type='regular' limit 1;
  if v_name is null or v_name in ('','홍길동','홍길순') then
    raise exception '등록된 실제 수강생만 투표를 변경할 수 있습니다.' using errcode='42501';
  end if;
  select p.status,array_length(p.options,1),p.session_number,p.options
    into v_status,v_count,v_session,v_options
  from public.kmove_practice_polls p where p.id=p_poll for share;
  if v_status is null then
    raise exception '투표를 찾을 수 없습니다.' using errcode='23514';
  end if;
  select closes_at into v_deadline from private.kmove_practice_poll_deadlines
    where session_number=v_session;
  if v_status <> 'open' or v_deadline is null or clock_timestamp() >= v_deadline then
    raise exception '수업 시간이 종료되어 투표를 변경할 수 없습니다.' using errcode='23514';
  end if;
  if not (v_name = any(v_options)) then
    raise exception '이 투표의 후보 명단에 포함된 수강생만 참여할 수 있습니다.' using errcode='42501';
  end if;
  if p_option is null or p_previous is null
    or p_option not between 1 and v_count
    or p_previous not between 1 and v_count then
    raise exception '투표할 수강생 한 명을 선택해 주세요.' using errcode='23514';
  end if;
  if p_option = p_previous then
    raise exception '기존과 다른 수강생을 선택해 주세요.' using errcode='23514';
  end if;
  if v_options[p_option] = v_name then
    raise exception '자신을 사랑하는 당신! 칭찬합니다! 하지만 투표는 다른 친구에게 해주세요❤️' using errcode='23514';
  end if;
  update public.kmove_practice_ballots b
    set option_index=p_option
  where b.poll_id=p_poll and b.voter_id=auth.uid()
    and b.option_index=p_previous;
  get diagnostics v_updated=row_count;
  if v_updated<>1 then
    if not exists(select 1 from public.kmove_practice_ballots b
      where b.poll_id=p_poll and b.voter_id=auth.uid()) then
      raise exception '먼저 한 명에게 투표한 뒤 변경해 주세요.' using errcode='23514';
    end if;
    raise exception '다른 화면에서 선택이 변경되었습니다. 새로고침한 뒤 다시 시도해 주세요.'
      using errcode='23514';
  end if;
  return true;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.kmove_practice_my_vote(p_poll uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_option integer;
begin
  if private.kmove_is_test_account() then
    raise exception '테스트 수업에서는 기존 K-MOVE 투표를 이용할 수 없습니다.' using errcode = '42501';
  end if;
  if auth.uid() is null or not exists (
    select 1 from public.kmove_profiles p
    join public.kmove_enrollments e on e.user_id = p.id
    where p.id = auth.uid() and p.role = 'student'
      and e.status in ('active', 'completed')
  ) then
    raise exception '등록된 수강생만 자신의 투표를 확인할 수 있습니다.' using errcode = '42501';
  end if;

  if p_poll is null or not exists (
    select 1 from public.kmove_practice_polls where id = p_poll
  ) then
    raise exception '투표를 찾을 수 없습니다.' using errcode = '23514';
  end if;

  select b.option_index into v_option
  from public.kmove_practice_ballots b
  where b.poll_id = p_poll and b.voter_id = auth.uid();

  return v_option;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.kmove_practice_my_vote_reason(p_poll uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare saved_reason text;
begin
  if private.kmove_is_test_account() then
    raise exception '테스트 수업에서는 기존 K-MOVE 투표를 이용할 수 없습니다.' using errcode = '42501';
  end if;
  if auth.uid() is null or not exists (
    select 1 from public.kmove_profiles p
    join public.kmove_enrollments e on e.user_id=p.id
    where p.id=auth.uid() and p.role='student'
      and e.status in ('active','completed')
  ) then
    raise exception '등록된 수강생만 선정 이유를 확인할 수 있습니다.' using errcode='42501';
  end if;
  if p_poll is null or not exists (
    select 1 from public.kmove_practice_polls where id=p_poll
  ) then
    raise exception '투표를 찾을 수 없습니다.' using errcode='23514';
  end if;
  select b.selection_reason into saved_reason from public.kmove_practice_ballots b
  where b.poll_id=p_poll and b.voter_id=auth.uid();
  return saved_reason;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.kmove_practice_self_candidate_index(p_poll uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_student_name text;
  v_options text[];
begin
  if private.kmove_is_test_account() then
    raise exception '테스트 수업에서는 기존 K-MOVE 투표를 이용할 수 없습니다.' using errcode = '42501';
  end if;
  if exists(select 1 from public.kmove_enrollments e where e.user_id=auth.uid() and e.student_type in ('guest','private')) then return null; end if;
  if auth.uid() is null or not exists (
    select 1 from public.kmove_profiles p
      join public.kmove_enrollments e on e.user_id = p.id
    where p.id = auth.uid() and p.role = 'student' and e.status in ('active','completed') and e.student_type='regular'
  ) then
    raise exception '등록된 수강생만 확인할 수 있습니다.' using errcode = '42501';
  end if;
  select btrim(e.name) into v_student_name
  from public.kmove_enrollments e where e.user_id = auth.uid()
    and e.status in ('active','completed') and e.student_type='regular' limit 1;
  select options into v_options
    from public.kmove_practice_polls where id=p_poll;
  if v_options is null then
    raise exception '투표를 찾을 수 없습니다.' using errcode='23514';
  end if;
  if v_student_name in ('홍길동','홍길순') then return null; end if;
  return array_position(v_options, v_student_name);
end;
$function$
;
