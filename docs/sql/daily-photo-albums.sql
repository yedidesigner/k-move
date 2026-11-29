create table public.kmove_photo_posts (
 id uuid primary key, author_id uuid not null default auth.uid(), author_name text not null default '',
 paths text[] not null check(cardinality(paths) between 1 and 10), caption text not null default '' check(length(caption)<=1000),
 created_at timestamptz not null default now(), version integer not null default 1
);
create index kmove_photo_posts_recent on public.kmove_photo_posts(created_at desc,id desc);
alter table public.kmove_photo_posts enable row level security;
revoke all on public.kmove_photo_posts from public, anon, authenticated;
grant select,delete,insert(id,paths,caption),update(paths,caption) on public.kmove_photo_posts to authenticated;
create policy "Class reads albums" on public.kmove_photo_posts for select to authenticated using ((select private.is_kmove_daily_feed_member()));
create policy "Author publishes albums" on public.kmove_photo_posts for insert to authenticated with check (author_id=(select auth.uid()) and (select private.is_kmove_daily_feed_member()));
create policy "Author edits albums" on public.kmove_photo_posts for update to authenticated using (author_id=(select auth.uid()) and (select private.is_kmove_daily_feed_member())) with check(author_id=(select auth.uid()));
create policy "Author or instructor removes albums" on public.kmove_photo_posts for delete to authenticated using ((select private.is_kmove_daily_feed_member()) and (author_id=(select auth.uid()) or (select private.is_kmove_instructor())));
lock table storage.objects in share row exclusive mode;
insert into public.kmove_photo_posts(id,author_id,author_name,paths,caption,created_at)
select o.id,o.owner_id::uuid,coalesce(e.name,p.username,'K-MOVE 멤버'),array[o.name],left(coalesce(o.user_metadata->>'caption',''),1000),o.created_at from storage.objects o left join public.kmove_profiles p on p.id::text=o.owner_id left join public.kmove_enrollments e on e.user_id=p.id where o.bucket_id='kmove-daily-photos' and o.archived_at is null and not coalesce(o.is_delete_marker,false);

create function private.check_kmove_photo_album() returns trigger language plpgsql security invoker set search_path='' as $$
declare path text;
begin
 if tg_op='INSERT' and new.paths=array[new.author_id::text||'/'||split_part(new.paths[1],'/',2)] and exists(select 1 from storage.objects o where o.id=new.id and o.name=new.paths[1] and o.bucket_id='kmove-daily-photos' and o.owner_id=new.author_id::text) then return new; end if;
 if tg_op='UPDATE' then new.version:=old.version+1;
 else select coalesce(e.name,p.username) into strict new.author_name from public.kmove_profiles p left join public.kmove_enrollments e on e.user_id=p.id where p.id=auth.uid(); end if;
 foreach path in array new.paths loop
 if path is null or not (path like new.author_id::text||'/'||new.id::text||'/%' or (tg_op='UPDATE' and path=any(old.paths)))
 or not exists(select 1 from storage.objects o where o.bucket_id='kmove-daily-photos' and o.name=path and o.owner_id=new.author_id::text)
 then raise exception '사진을 확인해 주세요.'; end if;
 end loop;
 return new;
end $$;
create trigger validate_album before insert or update on public.kmove_photo_posts for each row execute function private.check_kmove_photo_album();
create policy "Author stages album images" on storage.objects for insert to authenticated with check(bucket_id='kmove-daily-photos' and (select private.is_kmove_daily_feed_member()) and owner_id=(select auth.uid())::text and split_part(name,'/',1)=owner_id and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}[.]jpg$');
alter policy "Class members view daily photos" on storage.objects using(bucket_id='kmove-daily-photos' and (select private.is_kmove_daily_feed_member()) and (owner_id=(select auth.uid())::text or (select private.is_kmove_instructor()) or exists(select 1 from public.kmove_photo_posts p where storage.objects.name=any(p.paths))));
create or replace function private.kmove_daily_photo_page(before_time timestamptz, before_id uuid)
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
      and array_length(string_to_array(o.name,'/'),1)=2 and o.archived_at is null and not coalesce(o.is_delete_marker, false)
      and (before_time is null or (o.created_at, o.id) < (before_time, before_id))
    order by o.created_at desc, o.id desc limit 13;
end;
$$;

-- Keep posts from an already-open single-photo client during the rollout.
create function private.sync_legacy_daily_photo() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
   if old.bucket_id='kmove-daily-photos' and array_length(string_to_array(old.name,'/'),1)=2 then
     delete from public.kmove_photo_posts where id=old.id and paths=array[old.name];
   end if;
 elsif new.bucket_id='kmove-daily-photos' and array_length(string_to_array(new.name,'/'),1)=2 and new.owner_id is not null then
   insert into public.kmove_photo_posts(id,author_id,author_name,paths,caption,created_at)
   select new.id,p.id,coalesce(e.name,p.username),array[new.name],left(coalesce(new.user_metadata->>'caption',''),1000),new.created_at from public.kmove_profiles p left join public.kmove_enrollments e on e.user_id=p.id where p.id::text=new.owner_id on conflict do nothing;
 end if;
 return null;
end $$;
revoke all on function private.sync_legacy_daily_photo() from public,anon,authenticated;
create trigger sync_daily_photo_legacy after insert or delete on storage.objects for each row execute function private.sync_legacy_daily_photo();
create policy "Keep published album images" on storage.objects as restrictive for delete to authenticated using (
bucket_id <> 'kmove-daily-photos' or not exists(select 1 from public.kmove_photo_posts p where storage.objects.name=any(p.paths)
and (p.version>1 or cardinality(p.paths)>1 or array_length(string_to_array(storage.objects.name,'/'),1)>2)));
