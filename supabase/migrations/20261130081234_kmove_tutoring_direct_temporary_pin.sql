-- TUTORING registration issues the shared first-login PIN without an email loop.
-- Auth IDs, roster links, enrollments, and learning records are never replaced.
-- This owner-only helper runs under the existing instructor SECURITY DEFINER RPC.
-- The conditional initialization uses the current Supabase Auth bcrypt schema
-- because the Admin update API has no compare-and-set password precondition.
-- Keep this compatibility dependency covered by an actual Auth sign-in check.
CREATE OR REPLACE FUNCTION private.kmove_initialize_tutoring_pin(p_user_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  u auth.users;
begin
  select * into u from auth.users where id=p_user_id for update;
  if u.id is null or nullif(u.encrypted_password,'') is not null then
    return false;
  end if;
  if not exists (
    select 1 from public.kmove_enrollments e
    join public.kmove_profiles p on p.id=e.user_id and p.role='student'
    join public.kmove_feedback_students s on s.id=e.student_id and s.user_id=e.user_id
    where e.user_id=u.id and e.student_type='private' and e.status='active'
      and p.username=e.name and s.name=e.name
      and u.raw_app_meta_data->>'kmove_external_type' in ('private','guest')
      and exists (select 1 from public.kmove_profiles i
        where i.id::text=u.raw_app_meta_data->>'kmove_invited_by' and i.role='instructor')
      and exists (select 1 from auth.identities identity
        where identity.user_id=u.id and identity.provider='email'
          and lower(identity.identity_data->>'email')=lower(u.email))
  ) then
    return false;
  end if;

  update auth.users set
    encrypted_password=extensions.crypt('Kmove:1234',extensions.gen_salt('bf',10)),
    email_confirmed_at=coalesce(email_confirmed_at,now()),
    raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)||'{"email_verified":true}'::jsonb,
    confirmation_token='',confirmation_sent_at=null,
    recovery_token='',recovery_sent_at=null,
    email_change='',email_change_token_new='',email_change_token_current='',
    email_change_sent_at=null,email_change_confirm_status=0,
    reauthentication_token='',reauthentication_sent_at=null,
    updated_at=now()
  where id=u.id;
  update auth.identities set
    identity_data=identity_data||'{"email_verified":true}'::jsonb,
    updated_at=now()
  where user_id=u.id and provider='email'
    and lower(identity_data->>'email')=lower(u.email);

  -- Match Auth's password-change behavior only on first provisioning. A repeated
  -- registration never invalidates a student's established PIN or session.
  delete from auth.one_time_tokens where user_id=u.id;
  delete from auth.sessions where user_id=u.id;
  delete from auth.refresh_tokens where user_id=u.id::text;
  return true;
end
$function$;

REVOKE ALL ON FUNCTION private.kmove_initialize_tutoring_pin(uuid)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.kmove_ensure_private_invitation(p_name text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u auth.users;
  s public.kmove_feedback_students;
  e public.kmove_enrollments;
  n text := normalize(btrim(p_name),NFKC);
  m text := lower(btrim(p_email));
  initialized boolean := false;
begin
  perform private.kmove_assert_instructor();
  if n is null or char_length(n) not between 2 and 30
    or lower(n) in ('강예지','tomset','홍길동','홍길순')
    or m is null or char_length(m)>254 or m !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or m like '%@login.kmove.local' then
    raise exception '이름과 실제 이메일을 확인해 주세요.' using errcode='23514';
  end if;
  select * into u from auth.users where lower(email)=m for update;

  -- Login resolves normalized names, so refuse an ambiguous name before Auth
  -- creation and again when a partially-created registration is completed.
  if exists (select 1 from public.kmove_profiles p
      where lower(normalize(btrim(p.username),NFKC))=lower(n)
        and (u.id is null or p.id is distinct from u.id))
    or exists (select 1 from public.kmove_feedback_students f
      where lower(normalize(btrim(f.name),NFKC))=lower(n)
        and (u.id is null or f.user_id is distinct from u.id)) then
    raise exception '동일한 이름의 학생이 이미 있습니다. 기존 등록 이메일을 확인해 주세요.' using errcode='23514';
  end if;
  if u.id is null then return jsonb_build_object('found',false); end if;
  if coalesce(u.raw_app_meta_data->>'kmove_external_type','') not in ('private','guest')
    or not exists (select 1 from public.kmove_profiles p
      where p.id::text=u.raw_app_meta_data->>'kmove_invited_by' and p.role='instructor')
    or not exists (select 1 from public.kmove_profiles p
      where p.id=u.id and p.role='student' and p.username=n) then
    raise exception '기존 계정과 등록 정보가 일치하지 않습니다. 이름과 이메일을 확인해 주세요.' using errcode='23514';
  end if;
  select * into e from public.kmove_enrollments where user_id=u.id;
  if e.user_id is not null and (e.student_type<>'private' or e.name<>n) then
    raise exception '기존 수강 정보가 일치하지 않습니다.' using errcode='42501';
  end if;
  select * into s from public.kmove_feedback_students where user_id=u.id;
  if s.id is not null and s.name<>n then
    raise exception '기존 학생 정보가 일치하지 않습니다.' using errcode='23514';
  end if;
  if e.user_id is not null and (s.id is null or e.student_id<>s.id) then
    raise exception '기존 수강 연결이 일치하지 않습니다.' using errcode='23514';
  end if;
  if s.id is null then
    insert into public.kmove_feedback_students(name,user_id) values(n,u.id) returning * into s;
  end if;
  if e.user_id is null then
    insert into public.kmove_enrollments(user_id,student_id,name,student_type)
      values(u.id,s.id,n,'private') returning * into e;
    insert into public.kmove_operation_log(actor_id,action,target_id,details)
      values(auth.uid(),'enrollment.invited',u.id::text,jsonb_build_object('student_type','private'));
  end if;

  initialized := private.kmove_initialize_tutoring_pin(u.id);
  select * into u from auth.users where id=u.id;
  return jsonb_build_object('found',true,'user_id',u.id,
    'login_ready',e.status='active' and u.email_confirmed_at is not null and nullif(u.encrypted_password,'') is not null,
    'temporary_password',case when nullif(u.encrypted_password,'') is null then false
      else extensions.crypt('Kmove:1234',u.encrypted_password)=u.encrypted_password end,
    'provisioned',initialized,
    -- Older deployed clients must never initiate another activation-email loop.
    'can_deliver_initial_link',false,'can_deliver_manual_link',false);
end
$function$;

CREATE OR REPLACE FUNCTION private.kmove_tutoring_needs_pin()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from auth.users u
    join public.kmove_enrollments e on e.user_id=u.id
    where u.id=auth.uid() and e.student_type='private'
      and case when nullif(u.encrypted_password,'') is null then true
        else extensions.crypt('Kmove:1234',u.encrypted_password)=u.encrypted_password end
  );
$function$;

-- Existing invited students without a PIN use the same guarded initialization.
-- Do not reset students who have already chosen their own PIN.
DO $backfill$
declare
  student record;
begin
  for student in
    select e.user_id from public.kmove_enrollments e
    join auth.users u on u.id=e.user_id
    where e.student_type='private' and e.status='active'
      and nullif(u.encrypted_password,'') is null
  loop
    perform private.kmove_initialize_tutoring_pin(student.user_id);
  end loop;
end
$backfill$;
