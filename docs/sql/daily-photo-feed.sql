-- Each private Storage object is one post. Its caption is uploaded with the
-- image, so an interrupted publish cannot produce a post without a photo.
begin;

create function private.is_kmove_daily_feed_member()
returns boolean language sql stable security invoker set search_path = '' as $$
  select auth.uid() is not null and (
    private.is_kmove_instructor() or exists (
      select 1 from public.kmove_enrollments e
      where e.user_id = (select auth.uid()) and e.student_type = 'regular'
        and e.status in ('active', 'completed')
    )
  );
$$;
revoke all on function private.is_kmove_daily_feed_member() from public, anon;
grant execute on function private.is_kmove_daily_feed_member() to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kmove-daily-photos', 'kmove-daily-photos', false, 5242880, array['image/jpeg']);

create policy "Class members view daily photos" on storage.objects for select to authenticated
using (bucket_id = 'kmove-daily-photos' and (select private.is_kmove_daily_feed_member()));

create policy "Class members upload their daily photos" on storage.objects for insert to authenticated
with check (bucket_id = 'kmove-daily-photos' and (select private.is_kmove_daily_feed_member())
  and owner_id = (select auth.uid())::text and split_part(name, '/', 1) = owner_id
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]jpg$'
  and char_length(coalesce(user_metadata->>'caption', '')) <= 1000);

create policy "Authors and instructors remove daily photos" on storage.objects for delete to authenticated
using (bucket_id = 'kmove-daily-photos' and (select private.is_kmove_daily_feed_member())
  and (owner_id = (select auth.uid())::text or (select private.is_kmove_instructor())));

create type public.kmove_daily_photo as (
  id uuid, path text, author_id text, author_name text, caption text, created_at timestamptz
);

-- The class can see the author of a shared photo. Profile and roster tables
-- remain private. Accept only a page cursor and project names for these photos.
create function private.kmove_daily_photo_page(before_time timestamptz, before_id uuid)
returns setof public.kmove_daily_photo language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.is_kmove_daily_feed_member() then
    raise exception 'K-MOVE 반 전용 피드입니다.' using errcode = '42501';
  end if;
  return query
    select o.id, o.name, o.owner_id,
      coalesce(nullif(e.name, ''), nullif(p.username, ''), 'K-MOVE 멤버'),
      left(coalesce(o.user_metadata->>'caption', ''), 1000), o.created_at
    from storage.objects o
    left join public.kmove_profiles p on p.id::text = o.owner_id
    left join public.kmove_enrollments e on e.user_id = p.id
    where o.bucket_id = 'kmove-daily-photos'
      and o.archived_at is null and not coalesce(o.is_delete_marker, false)
      and (before_time is null or (o.created_at, o.id) < (before_time, before_id))
    order by o.created_at desc, o.id desc limit 13;
end;
$$;
create function public.kmove_daily_photo_page(before_time timestamptz default null, before_id uuid default null)
returns setof public.kmove_daily_photo language sql stable security invoker set search_path = '' as $$
  select * from private.kmove_daily_photo_page(before_time, before_id);
$$;
revoke all on function private.kmove_daily_photo_page(timestamptz, uuid),
  public.kmove_daily_photo_page(timestamptz, uuid) from public, anon;
grant execute on function private.kmove_daily_photo_page(timestamptz, uuid),
  public.kmove_daily_photo_page(timestamptz, uuid) to authenticated;
commit;
