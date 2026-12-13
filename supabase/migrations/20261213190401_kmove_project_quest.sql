-- Only active K-MOVE students and instructors see the board. No grant on the
-- underlying store, no enrollments/profile changes, and no roster copy.
create table private.kmove_project_quest (
  owner_id uuid primary key,
  revision integer not null check (revision > 0),
  plan_size integer not null default 5 check (plan_size in (5,7)),
  projects jsonb not null check (jsonb_typeof(projects) = 'array'),
  changed_at timestamptz not null default now(),
  changed_by uuid not null
);
alter table private.kmove_project_quest enable row level security;
revoke all on private.kmove_project_quest from public, anon, authenticated;

create function private.kmove_quest_members()
returns table (account uuid, sid uuid, student_name text)
language sql stable security invoker set search_path = '' as $$
  select e.user_id, e.student_id, trim(e.name)
  from public.kmove_enrollments e
  join public.kmove_profiles p on p.id=e.user_id and p.role='student'
  where e.student_type='regular' and e.status='active'
    and not exists (select 1 from public.kmove_test_enrollments t where t.user_id=e.user_id)
    and not exists (select 1 from public.kmove_classroom_accounts a
       where a.user_id=e.user_id and (a.is_test is true or a.enabled is not true))
$$;
revoke all on function private.kmove_quest_members() from public, anon, authenticated;

create function private.kmove_quest_default(sid uuid) returns jsonb
language sql immutable security invoker set search_path='' as $$
  select jsonb_build_array(jsonb_build_object(
    'id','portfolio-'||sid::text, 'portfolio',true, 'title','개인 포트폴리오',
    'start','2026-10-01','due','2027-02-28','history','[]'::jsonb))
$$;
revoke all on function private.kmove_quest_default(uuid) from public, anon, authenticated;

-- Return the class-visible history without project notes or work links.
create function private.kmove_quest_progress(tasks jsonb) returns jsonb
language sql immutable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_set(t.task,'{history}',(
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',h.log->'id','time',h.log->'time','progress',h.log->'progress',
      'status',h.log->'status','byTeacher',h.log->'byTeacher','note','','link',''
    ) order by h.ord),'[]'::jsonb)
    from jsonb_array_elements(t.task->'history') with ordinality as h(log,ord)
  )) order by t.ord),'[]'::jsonb)
  from jsonb_array_elements(tasks) with ordinality as t(task,ord)
$$;
revoke all on function private.kmove_quest_progress(jsonb) from public,anon,authenticated;

create function private.kmove_quest_board() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  teacher boolean := coalesce(private.is_kmove_instructor(),false);
  players jsonb;
begin
  if actor is null or (not teacher and private.kmove_classroom_needs_pin()) or (not teacher and not exists (
    select 1 from private.kmove_quest_members() where account=actor
  )) then
    raise exception 'quest_forbidden' using errcode='42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'key',m.sid,'mine',m.account=actor,'name',m.student_name,
    'revision',coalesce(b.revision,0),'planSize',coalesce(b.plan_size,5),
    'projects',case when b.projects is null then private.kmove_quest_default(m.sid)
      when teacher or m.account=actor then b.projects
      else private.kmove_quest_progress(b.projects) end
  ) order by m.student_name collate "C",m.sid),'[]'::jsonb)
  into players
  from private.kmove_quest_members() m
  left join private.kmove_project_quest b on b.owner_id=m.account;
  return jsonb_build_object('teacher',teacher,'players',players);
end $$;

create function private.kmove_quest_save(p_student uuid, p_revision integer, p_change jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  teacher boolean := coalesce(private.is_kmove_instructor(),false);
  target_account uuid;
  action text := p_change->>'kind';
  project_key text := p_change->>'project';
  title text := btrim(p_change->>'title');
  from_day text := p_change->>'start';
  to_day text := p_change->>'due';
  memo text := btrim(coalesce(p_change->>'note',''));
  url text := btrim(coalesce(p_change->>'link',''));
  progress integer;
  feedback boolean;
  label text;
  slot integer;
  n integer;
  version integer;
  tasks jsonb;
  item jsonb;
  pos integer;
  entry jsonb;
begin
  select account into target_account from private.kmove_quest_members() where sid=p_student;
  if actor is null or target_account is null or (not teacher and (actor<>target_account or private.kmove_classroom_needs_pin())) then
    raise exception 'quest_forbidden' using errcode='42501';
  end if;
  if action is null or action not in ('new','edit','log','rename') or
     p_revision is null or p_revision<0 or octet_length(p_change::text)>30000 then
    raise exception 'quest_invalid' using errcode='22023';
  end if;
  if action='rename' and not teacher then
    raise exception 'quest_forbidden' using errcode='42501';
  end if;

  select revision, plan_size, projects into version,n,tasks
    from private.kmove_project_quest where owner_id=target_account for update;
  if not found then
    version:=0;
    n:=5;
    tasks:=private.kmove_quest_default(p_student);
  end if;
  if version<>p_revision then raise exception 'quest_conflict' using errcode='40001'; end if;

  if action='rename' then
    -- The plan size is a teacher preference. Student names always come from LMS.
    if (p_change->>'planSize') is null or (p_change->>'planSize') not in ('5','7') then
       raise exception 'quest_invalid' using errcode='22023';
    end if;
    if n<>(p_change->>'planSize')::int then
      n:=(p_change->>'planSize')::int;
      select jsonb_agg(t.obj-'slot' order by t.ord) into tasks
        from jsonb_array_elements(tasks) with ordinality t(obj,ord);
    end if;
  else
    if action in ('edit','log') then
      select t.obj,t.ord::int-1 into item,pos
        from jsonb_array_elements(tasks) with ordinality t(obj,ord)
        where t.obj->>'id'=project_key;
      if not found then raise exception 'quest_project_missing' using errcode='22023'; end if;
    else
      if p_change ? 'slot' then
        if coalesce(p_change->>'slot','') !~ '^[1-7]$' then raise exception 'quest_slot' using errcode='22023'; end if;
        slot:=(p_change->>'slot')::int;
        if slot>n or exists(select 1 from jsonb_array_elements(tasks) t where t->>'slot'=slot::text)
        then raise exception 'quest_slot' using errcode='22023'; end if;
      end if;
      item:=jsonb_strip_nulls(jsonb_build_object('id',gen_random_uuid(),'history','[]'::jsonb,'slot',slot));
    end if;
    if action in ('new','edit') then
      if coalesce(length(title),0) not between 1 and 50 or
         coalesce(from_day,'') !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' or
         coalesce(to_day,'') !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' or
         from_day::date>to_day::date then
         raise exception 'quest_dates' using errcode='22023';
      end if;
      item:=item||jsonb_build_object('title',title,'start',from_day,'due',to_day);
    end if;
    if action in ('log','new') then
      if coalesce(p_change->>'progress','0') !~ '^(100|[1-9]?[0-9])$'
       or coalesce(p_change->>'review','false') not in ('true','false')
       or length(memo)>1200 or length(url)>1800 or (url<>'' and url !~* '^https?://[^[:space:]]+$') then
        raise exception 'quest_invalid' using errcode='22023';
      end if;
      progress:=coalesce((p_change->>'progress')::integer,0);
      feedback:=coalesce((p_change->>'review')::boolean,false);
      if memo='' and (action='log' or progress>0 or feedback or url<>'') then
        raise exception 'quest_note' using errcode='22023';
      end if;
      if memo<>'' then
        label:=case when progress=100 then '완료' when feedback then '피드백 요청' when progress=0 then '시작 전' else '진행 중' end;
        entry:=jsonb_build_object('id',gen_random_uuid(),'time',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          'progress',progress,'status',label,'note',memo,'link',url,'byTeacher',teacher);
        item:=jsonb_set(item,'{history}',jsonb_build_array(entry)||(item->'history'));
      end if;
    end if;
    if action='edit' then tasks:=jsonb_set(tasks,array[pos::text],item);
    else
      if action='log' then tasks:=tasks-pos; end if;
      tasks:=jsonb_build_array(item)||tasks;
    end if;
  end if;

  insert into private.kmove_project_quest as board(owner_id,revision,plan_size,projects,changed_by)
    values(target_account,version+1,n,tasks,actor)
    on conflict (owner_id) do update set revision=excluded.revision,plan_size=excluded.plan_size,
      projects=excluded.projects,changed_by=excluded.changed_by,changed_at=now()
    where board.revision=p_revision;
  if not found then raise exception 'quest_conflict' using errcode='40001'; end if;
  return private.kmove_quest_board();
end $$;

-- Private privileged helpers are reachable only through the authenticated role.
revoke all on function private.kmove_quest_board() from public,anon,authenticated;
revoke all on function private.kmove_quest_save(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function private.kmove_quest_board() to authenticated;
grant execute on function private.kmove_quest_save(uuid,integer,jsonb) to authenticated;
create function public.kmove_quest_board() returns jsonb
language sql stable security invoker set search_path='' as $$
  select private.kmove_quest_board()
$$;
create function public.kmove_quest_save(p_student uuid,p_revision integer,p_change jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $$
  select private.kmove_quest_save(p_student,p_revision,p_change)
$$;
revoke all on function public.kmove_quest_board() from public,anon,authenticated;
revoke all on function public.kmove_quest_save(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.kmove_quest_board() to authenticated;
grant execute on function public.kmove_quest_save(uuid,integer,jsonb) to authenticated;
notify pgrst, 'reload schema';
