-- Private, immutable builds of instructor-owned applications.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('kmove-english-projects','kmove-english-projects',false,25165824,array['application/gzip']);
create policy english_student_artifacts on storage.objects for select to authenticated
using (bucket_id='kmove-english-projects' and (select public.kmove_can_study_english()));

create table private.kmove_project_states (
  user_id uuid not null references auth.users(id) on delete cascade,
  app text not null check(app in ('arcade','mew','giu')),
  state jsonb not null, revision integer not null,
  primary key(user_id,app)
);
create table private.kmove_project_events (
  user_id uuid not null, app text not null, event_id text not null,
  primary key(user_id,app,event_id),
  foreign key(user_id,app) references private.kmove_project_states(user_id,app) on delete cascade
);
revoke all on private.kmove_project_states,private.kmove_project_events from public,anon,authenticated;
create function public.kmove_read_project(p_app text,p_owner uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r private.kmove_project_states;
begin
 if p_owner is distinct from auth.uid() or not public.kmove_can_study_english() then raise insufficient_privilege; end if;
 select * into r from private.kmove_project_states where user_id=auth.uid() and app=p_app;
 return jsonb_build_object('state',r.state,'revision',coalesce(r.revision,0));
end $$;
create function public.kmove_save_project(p_app text,p_state jsonb,p_revision integer,p_event text,p_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r private.kmove_project_states;
begin
 if p_owner is distinct from auth.uid() or not public.kmove_can_study_english() then raise insufficient_privilege; end if;
 if p_app is null or p_app not in ('arcade','mew','giu') or jsonb_typeof(p_state) is distinct from 'object'
    or octet_length(p_state::text)>4000000 or p_revision is null or p_revision<0 or char_length(p_event)>100
 then raise exception 'invalid learning state'; end if;
 insert into private.kmove_project_states values(auth.uid(),p_app,'{}',0) on conflict do nothing;
 select * into strict r from private.kmove_project_states where user_id=auth.uid() and app=p_app for update;
 if p_event is not null and exists(select 1 from private.kmove_project_events where user_id=auth.uid() and app=p_app and event_id=p_event)
 then return jsonb_build_object('state',r.state,'revision',r.revision); end if;
 if r.revision<>p_revision then return jsonb_build_object('state',r.state,'revision',r.revision,'conflict',true); end if;
 update private.kmove_project_states set state=p_state,revision=revision+1 where user_id=auth.uid() and app=p_app returning * into r;
 if p_event is not null then insert into private.kmove_project_events values(auth.uid(),p_app,p_event); end if;
 return jsonb_build_object('state',r.state,'revision',r.revision);
end $$;
revoke all on function public.kmove_read_project(text,uuid),public.kmove_save_project(text,jsonb,integer,text,uuid) from public,anon;
grant execute on function public.kmove_read_project(text,uuid),public.kmove_save_project(text,jsonb,integer,text,uuid) to authenticated;
