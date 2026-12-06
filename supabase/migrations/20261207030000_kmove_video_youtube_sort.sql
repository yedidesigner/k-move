alter table public.kmove_videos
  add column youtube_published_at timestamptz,
  add column youtube_view_count bigint check (youtube_view_count >= 0);

create or replace function public.kmove_video_import(p_key text,p_videos jsonb,p_finished boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if length(p_key) is distinct from 64 or not exists (
    select 1 from private.kmove_video_source where key_hash=sha256(convert_to(p_key,'UTF8')) for share
  ) then raise insufficient_privilege; end if;
  if jsonb_typeof(p_videos) is distinct from 'array' or jsonb_array_length(p_videos)>50 then
    raise exception 'invalid batch';
  end if;
  insert into public.kmove_videos as existing
    (video_id, title, channel_name, youtube_published_at, youtube_view_count)
  select distinct on (v.video_id) v.video_id, v.title, v.channel_name, v.youtube_published_at, v.youtube_view_count
  from jsonb_to_recordset(p_videos) as v(video_id text, title text, channel_name text,
    youtube_published_at timestamptz, youtube_view_count bigint)
  order by v.video_id
  on conflict (video_id) do update set
    youtube_published_at = coalesce(excluded.youtube_published_at, existing.youtube_published_at),
    youtube_view_count = coalesce(excluded.youtube_view_count, existing.youtube_view_count)
  where (excluded.youtube_published_at is not null and excluded.youtube_published_at is distinct from existing.youtube_published_at)
     or (excluded.youtube_view_count is not null and excluded.youtube_view_count is distinct from existing.youtube_view_count);
  if p_finished then update private.kmove_video_source set synced_at=now() where singleton; end if;
end $$;
