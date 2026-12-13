create table public.kmove_session_slides (
  session_key text not null check (session_key ~ '^S[0-9]{2}$'),
  page_number smallint not null check (page_number > 0),
  webp_base64 text not null check (length(webp_base64) between 100 and 600000 and left(webp_base64,4)='UklG'),
  primary key (session_key,page_number)
);
alter table public.kmove_session_slides enable row level security;
revoke all on public.kmove_session_slides from anon, authenticated, public;
grant select on public.kmove_session_slides to authenticated;
create policy "Read slides of visible published sessions" on public.kmove_session_slides
for select to authenticated using (
  (select not p.hidden from public.kmove_content_publications p
   where p.kind='session' and p.content_key=session_key
     and p.cancelled_at is null and p.published_at<=now()
   order by p.version desc,p.published_at desc limit 1) is true
);
