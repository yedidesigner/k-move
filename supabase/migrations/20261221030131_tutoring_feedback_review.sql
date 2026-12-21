-- Only the designated tutoring sandbox can be reviewed alongside real tutoring students.
create function private.kmove_tutoring_feedback_test_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select e.student_id
  from public.kmove_test_enrollments e
  join public.kmove_test_feedback_students s on s.id = e.student_id and s.user_id = e.user_id
  join public.kmove_classroom_accounts a on a.user_id = e.user_id and a.is_test and a.enabled
  join public.kmove_class_memberships m on m.user_id = a.user_id and m.status = 'active'
  join public.kmove_classrooms c on c.id = m.class_id and c.is_test and c.status = 'active'
  where private.is_kmove_instructor() and e.student_type = 'private' and e.status = 'active'
    and c.slug = 'test-t-tutoring' and c.kind = 'tutoring' and s.name = '수강생T'
$$;
revoke all on function private.kmove_tutoring_feedback_test_id() from public, anon;
grant execute on function private.kmove_tutoring_feedback_test_id() to authenticated;

-- Retain the existing permissive ownership checks. Teachers may only read originals.
alter policy "Enabled course test students" on public.kmove_test_feedback_students
  using ((select private.is_kmove_test_practice_member())
    or id = (select private.kmove_tutoring_feedback_test_id()))
  with check ((select private.is_kmove_test_practice_member()));
create policy "Only test students can remove originals" on public.kmove_test_feedback_students
  as restrictive for delete to authenticated using ((select private.is_kmove_test_practice_member()));

alter policy "Enabled course test students" on public.kmove_test_feedback_images
  using ((select private.is_kmove_test_practice_member())
    or student_id = (select private.kmove_tutoring_feedback_test_id()))
  with check ((select private.is_kmove_test_practice_member()));
create policy "Only test students can remove originals" on public.kmove_test_feedback_images
  as restrictive for delete to authenticated using ((select private.is_kmove_test_practice_member()));

alter policy "Enabled course test students" on public.kmove_test_feedback_attachments
  using ((select private.is_kmove_test_practice_member())
    or student_id = (select private.kmove_tutoring_feedback_test_id()))
  with check ((select private.is_kmove_test_practice_member()));
create policy "Only test students can remove originals" on public.kmove_test_feedback_attachments
  as restrictive for delete to authenticated using ((select private.is_kmove_test_practice_member()));

-- Teacher edits are restricted to comments and pins attached to this test student's work.
alter policy "Enabled course test students" on public.kmove_test_feedback_pins
  using ((select private.is_kmove_test_practice_member()) or exists (
    select 1 from public.kmove_test_feedback_images asset
    where asset.id = image_id and asset.student_id = (select private.kmove_tutoring_feedback_test_id())
  ))
  with check ((select private.is_kmove_test_practice_member()) or exists (
    select 1 from public.kmove_test_feedback_images asset
    where asset.id = image_id and asset.student_id = (select private.kmove_tutoring_feedback_test_id())
  ));

alter policy "Enabled course test students" on public.kmove_test_feedback_attachment_comments
  using ((select private.is_kmove_test_practice_member()) or exists (
    select 1 from public.kmove_test_feedback_attachments asset
    where asset.id = attachment_id and asset.student_id = (select private.kmove_tutoring_feedback_test_id())
  ))
  with check ((select private.is_kmove_test_practice_member()) or exists (
    select 1 from public.kmove_test_feedback_attachments asset
    where asset.id = attachment_id and asset.student_id = (select private.kmove_tutoring_feedback_test_id())
  ));

create policy "Tutoring instructor reads test T feedback assets" on storage.objects
  for select to authenticated using (
    bucket_id in ('kmove-test-feedback-screenshots', 'kmove-test-feedback-files')
    and split_part(name, '/', 1) = (select private.kmove_tutoring_feedback_test_id())::text
  );
