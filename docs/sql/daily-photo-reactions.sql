create table public.kmove_photo_likes (
 post_id uuid not null references public.kmove_photo_posts(id) on delete cascade,
 user_id uuid not null default auth.uid() references public.kmove_profiles(id) on delete cascade,
 primary key(post_id,user_id)
);
create table public.kmove_photo_comments (
 id uuid primary key default gen_random_uuid(), post_id uuid not null references public.kmove_photo_posts(id) on delete cascade,
 user_id uuid not null default auth.uid() references public.kmove_profiles(id) on delete cascade,
 author_name text not null, body text not null check(length(btrim(body)) between 1 and 1000),
 created_at timestamptz not null default now()
);
create index kmove_photo_comment_order on public.kmove_photo_comments(post_id,created_at,id);
create function private.set_photo_comment_author() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 select coalesce(e.name,p.username) into strict new.author_name from public.kmove_profiles p left join public.kmove_enrollments e on e.user_id=p.id where p.id=auth.uid();
 new.body:=btrim(new.body);return new;
end $$;
create trigger photo_comment_author before insert on public.kmove_photo_comments for each row execute function private.set_photo_comment_author();
alter table public.kmove_photo_likes enable row level security;
alter table public.kmove_photo_comments enable row level security;
revoke all on public.kmove_photo_likes,public.kmove_photo_comments from public,anon,authenticated;
grant select,insert(post_id),delete on public.kmove_photo_likes to authenticated;
grant select,insert(id,post_id,body),delete on public.kmove_photo_comments to authenticated;
create policy class_read_likes on public.kmove_photo_likes for select to authenticated using((select private.is_kmove_daily_feed_member()));
create policy class_read_comments on public.kmove_photo_comments for select to authenticated using((select private.is_kmove_daily_feed_member()));
create policy own_like on public.kmove_photo_likes for insert to authenticated with check(user_id=(select auth.uid()) and (select private.is_kmove_daily_feed_member()));
create policy unlike on public.kmove_photo_likes for delete to authenticated using(user_id=(select auth.uid()) and (select private.is_kmove_daily_feed_member()));
create policy write_comment on public.kmove_photo_comments for insert to authenticated with check(user_id=(select auth.uid()) and (select private.is_kmove_daily_feed_member()));
create policy remove_comment on public.kmove_photo_comments for delete to authenticated using((select private.is_kmove_daily_feed_member()) and (user_id=(select auth.uid()) or (select private.is_kmove_instructor())));
