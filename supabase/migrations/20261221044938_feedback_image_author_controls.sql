-- Keep the submission lock and test-course scope. Only object_path is mutable.
-- The new file must already be in the uploader's own storage, for the same student/week.
alter policy "Reviewers cannot replace original test images" on public.kmove_test_feedback_images
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));
alter policy "Only test students can remove originals" on public.kmove_test_feedback_images
  using (created_by = (select auth.uid()));

revoke update on public.kmove_feedback_images from authenticated;
grant update (object_path) on public.kmove_feedback_images to authenticated;
create policy "Authors replace their own feedback images" on public.kmove_feedback_images
  for update to authenticated
  using (
    created_by = (select auth.uid())
    and not private.kmove_storage_is_submitted('kmove-feedback-screenshots', object_path)
  )
  with check (
    created_by = (select auth.uid())
    and split_part(object_path, '/', 1) = student_id::text
    and split_part(object_path, '/', 2) = lpad(week::text, 2, '0')
    and object_path ~ '^[a-f0-9-]+/(0[1-9]|1[0-9]|2[0-4])/[a-f0-9-]+[.](jpg|png|webp)$'
    and exists (
      select 1 from storage.objects o
      where o.bucket_id = 'kmove-feedback-screenshots'
        and o.name = kmove_feedback_images.object_path
        and o.owner_id = (select auth.uid())::text
    )
  );
create policy "Only image authors can remove their uploads" on public.kmove_feedback_images
  as restrictive for delete to authenticated using (created_by = (select auth.uid()));

-- File cleanup runs after the metadata change, never before.
create policy "Protect feedback images still in use" on storage.objects
  as restrictive for delete to authenticated
  using (
    bucket_id <> 'kmove-feedback-screenshots' or (
      owner_id = (select auth.uid())::text
      and not exists (select 1 from public.kmove_feedback_images i where i.object_path = objects.name)
    )
  );

revoke update on public.kmove_test_feedback_images from authenticated;
grant update (object_path) on public.kmove_test_feedback_images to authenticated;
create policy "Authors replace their own feedback images" on public.kmove_test_feedback_images
  for update to authenticated
  using (
    created_by = (select auth.uid())
    and not private.kmove_test_storage_is_submitted('kmove-test-feedback-screenshots', object_path)
  )
  with check (
    created_by = (select auth.uid())
    and split_part(object_path, '/', 1) = student_id::text
    and split_part(object_path, '/', 2) = lpad(week::text, 2, '0')
    and object_path ~ '^[a-f0-9-]+/(0[1-9]|1[0-9]|2[0-4])/[a-f0-9-]+[.](jpg|png|webp)$'
    and exists (
      select 1 from storage.objects o
      where o.bucket_id = 'kmove-test-feedback-screenshots'
        and o.name = kmove_test_feedback_images.object_path
        and o.owner_id = (select auth.uid())::text
    )
  );

-- File cleanup runs after the metadata change, never before.
create policy "Protect test feedback images still in use" on storage.objects
  as restrictive for delete to authenticated
  using (
    bucket_id <> 'kmove-test-feedback-screenshots' or (
      owner_id = (select auth.uid())::text
      and not exists (select 1 from public.kmove_test_feedback_images i where i.object_path = objects.name)
    )
  );
