-- Membership is evaluated for the signed-in user. Practice photos stay in test storage.
create function private.kmove_has_shared_class(tutoring_only boolean) returns boolean
language sql stable security definer set search_path='' as $$
  select private.kmove_classroom_student_ready() and exists (
    select 1 from public.kmove_class_memberships m
    join public.kmove_classrooms c on c.id=m.class_id
    where m.user_id=auth.uid() and c.is_test=private.kmove_is_test_account()
      and (not tutoring_only or (c.kind='tutoring' and c.status='active' and m.status='active'))
  )
$$;
revoke all on function private.kmove_has_shared_class(boolean) from public,anon;
grant execute on function private.kmove_has_shared_class(boolean) to authenticated;

create or replace function private.is_kmove_daily_feed_member() returns boolean
language sql stable security invoker set search_path='' as $$
  select not private.kmove_is_test_account() and (
    private.is_kmove_instructor() or case when private.kmove_is_classroom_account()
      then private.kmove_has_shared_class(false)
      else exists(select 1 from public.kmove_enrollments where user_id=auth.uid()
        and status in ('active','completed')) end)
$$;

create or replace function private.is_kmove_test_daily_feed_member() returns boolean
language sql stable security invoker set search_path='' as $$
  select private.kmove_is_test_account() and private.kmove_has_shared_class(false)
$$;

create function public.kmove_can_use_daily_feed() returns boolean
language sql stable security invoker set search_path='' as $$
  select private.is_kmove_daily_feed_member() or private.is_kmove_test_daily_feed_member()
$$;
revoke all on function public.kmove_can_use_daily_feed() from public,anon;
grant execute on function public.kmove_can_use_daily_feed() to authenticated;

create or replace function public.kmove_can_study_english() returns boolean
language sql stable security definer set search_path='' as $$
  select case when private.kmove_is_test_account() then
    private.is_kmove_test_practice_member() and exists (
      select 1 from public.kmove_test_enrollments where user_id=auth.uid()
      and student_type in ('regular','private') and status='active')
    else private.is_kmove_instructor() or private.kmove_has_shared_class(true)
      or ((not private.kmove_is_classroom_account() or private.kmove_classroom_student_ready())
        and exists(select 1 from public.kmove_enrollments where user_id=auth.uid()
          and status='active' and student_type in ('regular','private'))) end
$$;

-- Replace the practice-course prerequisite exclusively on test photo policies.
do $$
declare t text; p record;
begin
  foreach t in array array['kmove_test_photo_posts','kmove_test_photo_comments','kmove_test_photo_likes'] loop
    execute format('alter policy "Enabled course test students" on public.%I using ((select private.is_kmove_test_daily_feed_member())) with check ((select private.is_kmove_test_daily_feed_member()))',t);
  end loop;
  for p in select * from pg_policies where schemaname='storage' and tablename='objects'
    and policyname in ('Test Author stages album images','Test Authors and instructors remove daily photos',
      'Test Class members upload their daily photos','Test Class members view daily photos') loop
    execute format('alter policy %I on storage.objects %s %s',p.policyname,
      case when p.qual is null then '' else 'using ('||replace(p.qual,'private.is_kmove_test_practice_member()', 'private.is_kmove_test_daily_feed_member()')||')' end,
      case when p.with_check is null then '' else 'with check ('||replace(p.with_check,'private.is_kmove_test_practice_member()', 'private.is_kmove_test_daily_feed_member()')||')' end);
  end loop;
end $$;
