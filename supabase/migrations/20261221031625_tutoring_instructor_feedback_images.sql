-- Allow instructor image uploads for the isolated tutoring test account only.
-- Existing ownership checks, submission protections and DELETE restrictions stay in place.
alter policy "Enabled course test students" on public.kmove_test_feedback_images
  with check (
    (select private.is_kmove_test_practice_member()) or (
      student_id = (select private.kmove_tutoring_feedback_test_id())
      and created_by = (select auth.uid())
      and split_part(object_path, '/', 2) = lpad(week::text, 2, '0')
      and object_path ~ '^[a-f0-9-]+/(0[1-9]|1[0-9]|2[0-4])/[a-f0-9-]+[.](jpg|png|webp)$'
    )
  );
create policy "Reviewers cannot replace original test images" on public.kmove_test_feedback_images
  as restrictive for update to authenticated
  using ((select private.is_kmove_test_practice_member()))
  with check ((select private.is_kmove_test_practice_member()));

create policy "Instructor uploads test T feedback images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'kmove-test-feedback-screenshots'
    and owner_id = (select auth.uid())::text
    and split_part(name, '/', 1) = (select private.kmove_tutoring_feedback_test_id())::text
    and name ~ '^[a-f0-9-]+/(0[1-9]|1[0-9]|2[0-4])/[a-f0-9-]+[.](jpg|png|webp)$'
  );

-- The upload client cleans up its own object if the metadata insert fails.
create policy "Instructor cleans up unregistered test T uploads" on storage.objects
  for delete to authenticated using (
    bucket_id = 'kmove-test-feedback-screenshots'
    and owner_id = (select auth.uid())::text
    and split_part(name, '/', 1) = (select private.kmove_tutoring_feedback_test_id())::text
    and not exists (
      select 1 from public.kmove_test_feedback_images i where i.object_path = objects.name
    )
  );
