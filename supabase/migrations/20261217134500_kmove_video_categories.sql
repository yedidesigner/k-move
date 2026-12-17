-- Keep the original three category values as stable keys. No video rows need rewriting.
create table public.kmove_video_categories (
  id text primary key default gen_random_uuid()::text,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 40),
  parent_id text,
  position integer not null default 0,
  is_root boolean generated always as (parent_id is null) stored,
  parent_must_be_root boolean generated always as (true) stored,
  unique (id, is_root),
  foreign key (parent_id, parent_must_be_root)
    references public.kmove_video_categories(id, is_root) on delete restrict
);
create unique index kmove_video_category_names on public.kmove_video_categories
  (coalesce(parent_id, ''), lower(name));
create index kmove_video_category_order on public.kmove_video_categories(parent_id, position);
insert into public.kmove_video_categories(id, name, parent_id, position) values
  ('AI','AI',null,1), ('디자인','디자인',null,2), ('멘탈','마인드셋',null,3),
  ('career','커리어',null,4), ('tech','기술',null,5),
  ('ai-general','AI 일반','AI',1), ('chatgpt','ChatGPT (OpenAI)','AI',2),
  ('claude','Claude (Anthropic)','AI',3), ('gemini','Gemini (Google)','AI',4),
  ('ai-media','이미지·영상 생성','AI',5), ('ai-other','기타 AI','AI',6),
  ('portfolio','취업·포트폴리오','career',1), ('abroad','해외 취업','career',2),
  ('vibe','바이브 코딩','tech',1), ('dev','개발·자동화','tech',2);

alter table public.kmove_videos
  drop constraint kmove_videos_category_check,
  add constraint kmove_video_primary_category foreign key (category)
    references public.kmove_video_categories(id) on delete restrict,
  add column instructor_note text not null default '' check (char_length(instructor_note) <= 300),
  add column pinned boolean not null default false,
  add column review_version integer not null default 0;
create index kmove_videos_primary_category_idx on public.kmove_videos(category);
grant update (instructor_note, pinned, review_version) on public.kmove_videos to authenticated;
grant select (instructor_note, pinned, review_version) on public.kmove_videos to authenticated;

create table public.kmove_video_extra_categories (
  video_id text references public.kmove_videos(video_id) on delete cascade,
  category_id text references public.kmove_video_categories(id) on delete restrict,
  primary key (video_id, category_id)
);
create index kmove_extra_category_idx on public.kmove_video_extra_categories(category_id);

alter table public.kmove_video_categories enable row level security;
alter table public.kmove_video_extra_categories enable row level security;
revoke all on public.kmove_video_categories, public.kmove_video_extra_categories from public, anon, authenticated;
grant select, delete, insert(name,parent_id,position), update(name,parent_id,position)
  on public.kmove_video_categories to authenticated;
grant select, insert, delete on public.kmove_video_extra_categories to authenticated;
create policy category_management on public.kmove_video_categories for all to authenticated
  using ((select private.is_kmove_instructor())) with check ((select private.is_kmove_instructor()));
create policy category_read on public.kmove_video_categories for select to authenticated using (
  case when (select private.kmove_is_classroom_account()) then (select private.kmove_classroom_student_ready())
       else (select private.is_kmove_practice_member()) end
);
create policy extra_management on public.kmove_video_extra_categories for all to authenticated
  using ((select private.is_kmove_instructor())) with check ((select private.is_kmove_instructor()));
create policy extra_read on public.kmove_video_extra_categories for select to authenticated
  using (exists (select from public.kmove_videos v where v.video_id = kmove_video_extra_categories.video_id));

-- A single transaction for a sibling reorder, including ties after concurrent additions.
create function public.kmove_order_video_categories(p_ids text[])
returns void language plpgsql security invoker set search_path = '' as $$
declare parent_key text;
begin
  if private.is_kmove_instructor() is not true then raise insufficient_privilege; end if;
  select parent_id into strict parent_key from public.kmove_video_categories where id=p_ids[1];
  if (select array_agg(id order by id) from public.kmove_video_categories where parent_id is not distinct from parent_key)
    is distinct from (select array_agg(x order by x) from unnest(p_ids) x)
  then raise exception 'stale_categories'; end if;
  update public.kmove_video_categories c set position = t.n
    from unnest(p_ids) with ordinality as t(id,n) where c.id=t.id;
end $$;

-- A stale selection aborts the entire batch. Importer updates do not change review_version.
create function public.kmove_review_videos(
  p_videos jsonb, p_categories text[], p_publish boolean, p_note text default null, p_pinned boolean default null
) returns void language plpgsql security invoker set search_path = '' as $$
declare changed integer;
begin
  if private.is_kmove_instructor() is not true then raise insufficient_privilege; end if;
  if jsonb_array_length(p_videos) is null or jsonb_array_length(p_videos) not between 1 and 24
     or p_publish is null or (p_publish and coalesce(cardinality(p_categories),0)=0)
     or cardinality(p_categories) is distinct from (select count(distinct x) from unnest(p_categories) x)
  then raise exception 'invalid_selection'; end if;
  update public.kmove_videos v set category = p_categories[1],
    published_at = case when p_publish then coalesce(v.published_at, now()) end,
    instructor_note = coalesce(p_note,v.instructor_note),
    pinned = coalesce(p_pinned,v.pinned), review_version = v.review_version+1
  from jsonb_to_recordset(p_videos) as t(id text, version integer)
  where v.video_id=t.id and v.review_version=t.version;
  get diagnostics changed = row_count;
  if changed <> jsonb_array_length(p_videos) then raise exception 'stale_review'; end if;
  delete from public.kmove_video_extra_categories e using jsonb_to_recordset(p_videos) as t(id text)
    where e.video_id=t.id;
  insert into public.kmove_video_extra_categories(video_id, category_id)
    select t.id, c.id from jsonb_to_recordset(p_videos) as t(id text)
      cross join unnest(p_categories[2:]) as c(id);
end $$;
revoke all on function public.kmove_order_video_categories(text[]),
  public.kmove_review_videos(jsonb,text[],boolean,text,boolean) from public,anon,authenticated;
grant execute on function public.kmove_order_video_categories(text[]),
  public.kmove_review_videos(jsonb,text[],boolean,text,boolean) to authenticated;

-- Personal flags are opt-in, scoped to the signed-in user and published videos.
create table public.kmove_video_marks (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  video_id text not null references public.kmove_videos(video_id) on delete cascade,
  saved boolean not null default false,
  watched boolean not null default false,
  primary key (user_id,video_id)
);
create index kmove_video_marks_video_idx on public.kmove_video_marks(video_id);
alter table public.kmove_video_marks enable row level security;
revoke all on public.kmove_video_marks from public, anon, authenticated;
grant select,insert,update(saved,watched,video_id) on public.kmove_video_marks to authenticated;
create policy own_marks on public.kmove_video_marks for all to authenticated
  using (user_id=(select auth.uid()) and exists (
    select from public.kmove_videos v where v.video_id=kmove_video_marks.video_id and v.published_at is not null
  ))
  with check (user_id=(select auth.uid()) and exists (
    select from public.kmove_videos v where v.video_id=kmove_video_marks.video_id and v.published_at is not null
  ));
notify pgrst, 'reload schema';
