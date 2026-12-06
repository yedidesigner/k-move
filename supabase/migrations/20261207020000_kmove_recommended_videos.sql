create table public.kmove_videos (
  video_id text primary key check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null check (length(title) between 1 and 300),
  channel_name text not null check (length(channel_name) between 1 and 200),
  category text check (category in ('AI', '멘탈', '디자인')),
  imported_at timestamptz not null default now(),
  published_at timestamptz,
  check (published_at is null or category is not null)
);
alter table public.kmove_videos enable row level security;
revoke all on public.kmove_videos from public, anon, authenticated;
grant select on public.kmove_videos to authenticated;
grant update (category, published_at) on public.kmove_videos to authenticated;
create policy videos_instructor_read on public.kmove_videos for select to authenticated
using ((select private.is_kmove_instructor()));
create policy videos_instructor_review on public.kmove_videos for update to authenticated
using ((select private.is_kmove_instructor())) with check ((select private.is_kmove_instructor()));
create policy videos_students_read on public.kmove_videos for select to authenticated
using (published_at is not null and (case when (select private.kmove_is_classroom_account())
  then (select private.kmove_classroom_student_ready())
  else (select private.is_kmove_practice_member()) end));
create index kmove_videos_published_idx on public.kmove_videos (published_at desc) where published_at is not null;

create table private.kmove_video_source (
  singleton boolean primary key default true check (singleton),
  key_hash bytea not null,
  synced_at timestamptz
);
revoke all on private.kmove_video_source from public, anon, authenticated;

create function public.kmove_video_connection() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.is_kmove_instructor() then raise insufficient_privilege; end if;
  return (select jsonb_build_object('synced_at', synced_at) from private.kmove_video_source);
end $$;

create function public.kmove_video_pair() returns text
language plpgsql security definer set search_path='' as $$
declare token text := encode(extensions.gen_random_bytes(32),'hex');
begin
  if not private.is_kmove_instructor() then raise insufficient_privilege; end if;
  insert into private.kmove_video_source(singleton,key_hash) values(true,sha256(convert_to(token,'UTF8')))
  on conflict(singleton) do update set key_hash=excluded.key_hash,synced_at=null;
  return token;
end $$;

-- The scoped sender can enqueue videos, never read, categorize or publish them.
create function public.kmove_video_import(p_key text,p_videos jsonb,p_finished boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if length(p_key) is distinct from 64 or not exists (
    select 1 from private.kmove_video_source where key_hash=sha256(convert_to(p_key,'UTF8')) for share
  ) then raise insufficient_privilege; end if;
  if jsonb_typeof(p_videos) is distinct from 'array' or jsonb_array_length(p_videos)>50 then
    raise exception 'invalid batch';
  end if;
  insert into public.kmove_videos(video_id,title,channel_name)
    select video_id,title,channel_name from jsonb_to_recordset(p_videos) as v(video_id text,title text,channel_name text)
    on conflict(video_id) do nothing;
  if p_finished then update private.kmove_video_source set synced_at=now() where singleton; end if;
end $$;
revoke all on function public.kmove_video_connection(), public.kmove_video_pair(), public.kmove_video_import(text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.kmove_video_connection(), public.kmove_video_pair() to authenticated;
grant execute on function public.kmove_video_import(text,jsonb,boolean) to anon;
