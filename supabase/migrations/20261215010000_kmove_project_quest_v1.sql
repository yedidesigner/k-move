-- PROJECT QUEST v1 (Phase 1 verification foundation)
-- Non-destructive migration: adds isolated private.kmove_quest_* tables and
-- authenticated SECURITY DEFINER RPCs without modifying any existing LMS tables.

-- 1. Permanent per-account Quest profile, pet/owl adoption, points, spaces
create table private.kmove_quest_accounts (
  owner_id uuid primary key,
  avatar_style text not null default 'bob' check (avatar_style in ('bob', 'short')),
  onboarding_completed boolean not null default false,
  pet_species text check (
    pet_species is null
    or pet_species in ('cat', 'dog', 'hamster', 'gecko', 'rabbit', 'hedgehog')
  ),
  pet_name text,
  pet_adopted_at timestamptz,
  pet_deferred boolean not null default false,
  owl_voucher_granted_at timestamptz,
  owl_adopted_at timestamptz,
  owl_name text,
  owl_room text not null default 'study_room' check (owl_room in ('study_room', 'my_room')),
  points_balance integer not null default 0 check (points_balance >= 0),
  books_count integer not null default 0 check (books_count >= 0),
  second_shelf_unlocked_at timestamptz,
  second_shelf_mode text not null default 'none' check (second_shelf_mode in ('none', 'placed', 'paged')),
  study_room_unlocked_at timestamptz,
  reading_king_kit_granted_at timestamptz,
  unlocked_spaces jsonb not null default '[]'::jsonb check (jsonb_typeof(unlocked_spaces) = 'array'),
  grandfathered_targets jsonb not null default '{}'::jsonb check (jsonb_typeof(grandfathered_targets) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (pet_adopted_at is null and pet_species is null and pet_name is null)
    or (pet_adopted_at is not null and pet_species is not null and length(btrim(coalesce(pet_name, ''))) between 1 and 20)
  ),
  check (
    (owl_adopted_at is null and owl_name is null)
    or (owl_adopted_at is not null and length(btrim(coalesce(owl_name, ''))) between 1 and 20)
  )
);
alter table private.kmove_quest_accounts enable row level security;
revoke all on private.kmove_quest_accounts from public, anon, authenticated;

-- Enforce permanent pet/owl adoption and grandfathered unlocks at DB trigger level.
create function private.kmove_quest_guard_immutability() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  space_id text;
begin
  if old.pet_adopted_at is not null then
    if new.pet_adopted_at is distinct from old.pet_adopted_at
       or new.pet_species is distinct from old.pet_species
       or new.pet_name is distinct from old.pet_name then
      raise exception 'quest_pet_immutable' using errcode = '42501';
    end if;
  end if;
  if old.owl_adopted_at is not null then
    if new.owl_adopted_at is distinct from old.owl_adopted_at
       or new.owl_name is distinct from old.owl_name then
      raise exception 'quest_owl_immutable' using errcode = '42501';
    end if;
  end if;
  if old.second_shelf_unlocked_at is not null and new.second_shelf_unlocked_at is null then
    raise exception 'quest_vested_immutable' using errcode = '42501';
  end if;
  if old.study_room_unlocked_at is not null and new.study_room_unlocked_at is null then
    raise exception 'quest_vested_immutable' using errcode = '42501';
  end if;
  if old.reading_king_kit_granted_at is not null and new.reading_king_kit_granted_at is null then
    raise exception 'quest_vested_immutable' using errcode = '42501';
  end if;
  for space_id in select jsonb_array_elements_text(old.unlocked_spaces) loop
    if not (new.unlocked_spaces ? space_id) then
      raise exception 'quest_vested_space_immutable' using errcode = '42501';
    end if;
  end loop;
  new.updated_at := now();
  return new;
end $$;
revoke all on function private.kmove_quest_guard_immutability() from public, anon, authenticated;

create trigger trg_kmove_quest_accounts_immutability
before update on private.kmove_quest_accounts
for each row execute function private.kmove_quest_guard_immutability();

-- 2. Idempotent reward & point ledger (prevents duplicate rewards across devices/retries)
create table private.kmove_quest_reward_ledger (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  reward_type text not null check (
    reward_type in (
      'resource_mission',
      'glossary_mission',
      'assignment_first',
      'assignment_bonus',
      'portfolio_milestone',
      'space_unlock',
      'shop_purchase'
    )
  ),
  source_key text not null,
  points_delta integer not null,
  books_delta integer not null default 0,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (owner_id, reward_type, source_key)
);
alter table private.kmove_quest_reward_ledger enable row level security;
revoke all on private.kmove_quest_reward_ledger from public, anon, authenticated;

-- 3. Library active reading tracker (no duplicate time across concurrent devices)
create table private.kmove_quest_reading_progress (
  owner_id uuid not null,
  content_kind text not null check (content_kind in ('guide', 'glossary')),
  content_key text not null,
  active_seconds integer not null default 0 check (active_seconds >= 0),
  last_device_id text not null default '',
  last_heartbeat_at timestamptz,
  copied_sentence text not null default '',
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (owner_id, content_kind, content_key)
);
alter table private.kmove_quest_reading_progress enable row level security;
revoke all on private.kmove_quest_reading_progress from public, anon, authenticated;

-- 4. Permanent owned books (never deleted on hide/graduation)
create table private.kmove_quest_books (
  owner_id uuid not null,
  content_kind text not null check (content_kind in ('guide', 'glossary')),
  content_key text not null,
  book_order integer not null check (book_order >= 1),
  shelf_number integer not null check (shelf_number >= 1),
  slot_index integer not null check (slot_index >= 1),
  room_id text not null check (room_id in ('my_room', 'study_room')),
  title_snapshot text not null,
  category_key text not null default 'unclassified',
  copied_sentence text not null default '',
  acquired_at timestamptz not null default now(),
  primary key (owner_id, content_kind, content_key),
  unique (owner_id, book_order)
);
alter table private.kmove_quest_books enable row level security;
revoke all on private.kmove_quest_books from public, anon, authenticated;

-- 5. Content book-cover category override & visibility (decoupled from unpublished drafts)
create table private.kmove_quest_content_meta (
  content_kind text not null check (content_kind in ('guide', 'glossary')),
  content_key text not null,
  category_key text not null default 'unclassified' check (
    category_key in (
      'design_theory',
      'ux_ui',
      'ai_core',
      'vibe_coding',
      'practice_guide',
      'unclassified'
    )
  ),
  is_hidden boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid not null,
  primary key (content_kind, content_key)
);
alter table private.kmove_quest_content_meta enable row level security;
revoke all on private.kmove_quest_content_meta from public, anon, authenticated;

-- 6. Owned items (1st-phase shop props + reading king kit + portfolio 100% decor)
create table private.kmove_quest_inventory (
  owner_id uuid not null,
  item_id text not null,
  source text not null check (source in ('shop', 'reading_king_kit', 'portfolio_100', 'bookshelf')),
  quantity integer not null default 1 check (quantity >= 1),
  acquired_at timestamptz not null default now(),
  primary key (owner_id, item_id)
);
alter table private.kmove_quest_inventory enable row level security;
revoke all on private.kmove_quest_inventory from public, anon, authenticated;

-- 7. Room placement state (base bookshelf is permanently locked)
create table private.kmove_quest_room_layout (
  owner_id uuid not null,
  room_id text not null check (room_id in ('my_room', 'study_room')),
  revision integer not null default 1 check (revision >= 1),
  placements jsonb not null default '[]'::jsonb check (jsonb_typeof(placements) = 'array'),
  updated_at timestamptz not null default now(),
  primary key (owner_id, room_id)
);
alter table private.kmove_quest_room_layout enable row level security;
revoke all on private.kmove_quest_room_layout from public, anon, authenticated;

-- 8. Class-isolated chat/notices for Quest (strict cohort isolation, no tutoring group chat)
create table private.kmove_quest_class_messages (
  id uuid primary key default gen_random_uuid(),
  class_key text not null,
  author_id uuid not null,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table private.kmove_quest_class_messages enable row level security;
revoke all on private.kmove_quest_class_messages from public, anon, authenticated;

-- 9. Class enrollment records for graduation / cohort re-enrollment access checks
-- Mirrors or augments LMS enrollment lifecycle without touching public.kmove_enrollments.
create table private.kmove_quest_class_memberships (
  owner_id uuid not null,
  class_key text not null,
  class_kind text not null default 'project' check (class_kind in ('project', 'cohort', 'tutoring')),
  status text not null default 'active' check (status in ('active', 'completed')),
  joined_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (owner_id, class_key)
);
alter table private.kmove_quest_class_memberships enable row level security;
revoke all on private.kmove_quest_class_memberships from public, anon, authenticated;

-- 10. GAME SETTINGS configuration & immutable audit log
create table private.kmove_quest_settings (
  scope_key text primary key,
  version integer not null default 1 check (version >= 1),
  config jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table private.kmove_quest_settings enable row level security;
revoke all on private.kmove_quest_settings from public, anon, authenticated;

create table private.kmove_quest_settings_log (
  id uuid primary key default gen_random_uuid(),
  scope_key text not null,
  version integer not null,
  previous_config jsonb not null,
  next_config jsonb not null,
  raise_policy text not null check (raise_policy in ('existing_included', 'new_only')),
  impact_summary jsonb not null,
  changed_by uuid not null,
  changed_at timestamptz not null default now()
);
alter table private.kmove_quest_settings_log enable row level security;
revoke all on private.kmove_quest_settings_log from public, anon, authenticated;

-- Default GAME SETTINGS helper
create function private.kmove_quest_default_settings() returns jsonb
language sql immutable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'resource_read_seconds', 60,
    'glossary_read_seconds', 25,
    'resource_points', 30,
    'glossary_points', 10,
    'assignment_points', 50,
    'assignment_first_bonus_enabled', false,
    'assignment_first_bonus_points', 100,
    'portfolio_milestones', jsonb_build_array(
      jsonb_build_object('percent', 25, 'points', 50, 'limited_decor', false, 'require_teacher_confirm', false),
      jsonb_build_object('percent', 50, 'points', 50, 'limited_decor', false, 'require_teacher_confirm', false),
      jsonb_build_object('percent', 75, 'points', 50, 'limited_decor', false, 'require_teacher_confirm', false),
      jsonb_build_object('percent', 100, 'points', 100, 'limited_decor', true, 'require_teacher_confirm', false)
    ),
    'bookshelf_cols', 6,
    'bookshelf_rows', 5,
    'graduation_grace_days', 90,
    'future_spaces', jsonb_build_array(
      jsonb_build_object('id', 'space_120', 'label', '확장 공간 1 (120권)', 'enabled', true, 'threshold', 120),
      jsonb_build_object('id', 'space_300', 'label', '확장 공간 2 (300권)', 'enabled', true, 'threshold', 300),
      jsonb_build_object('id', 'space_600', 'label', '확장 공간 3 (600권)', 'enabled', true, 'threshold', 600)
    )
  )
$$;
revoke all on function private.kmove_quest_default_settings() from public, anon, authenticated;

insert into private.kmove_quest_settings (scope_key, version, config)
values ('global', 1, private.kmove_quest_default_settings())
on conflict (scope_key) do nothing;

-- Helper: check if caller is an eligible Quest student (active or completed) or instructor
create function private.kmove_quest_actor_allowed(p_allow_completed boolean default true) returns boolean
language sql stable security invoker set search_path = '' as $$
  select auth.uid() is not null and (
    coalesce(private.is_kmove_instructor(), false)
    or (
      not coalesce(private.kmove_classroom_needs_pin(), false)
      and exists (
        select 1
        from public.kmove_enrollments e
        join public.kmove_profiles p on p.id = e.user_id and p.role = 'student'
        where e.user_id = auth.uid()
          and e.student_type = 'regular'
          and (e.status = 'active' or (p_allow_completed and e.status = 'completed'))
          and not exists (select 1 from public.kmove_test_enrollments t where t.user_id = e.user_id)
          and not exists (
            select 1 from public.kmove_classroom_accounts a
            where a.user_id = e.user_id and (a.is_test is true or a.enabled is not true)
          )
      )
    )
  )
$$;
revoke all on function private.kmove_quest_actor_allowed(boolean) from public, anon, authenticated;

-- Helper: ensure account & default room layout exist
create function private.kmove_quest_ensure_account(p_owner uuid) returns void
language plpgsql volatile security invoker set search_path = '' as $$
begin
  insert into private.kmove_quest_accounts (owner_id)
  values (p_owner)
  on conflict (owner_id) do nothing;

  insert into private.kmove_quest_room_layout (owner_id, room_id, placements)
  values (
    p_owner,
    'my_room',
    jsonb_build_array(
      jsonb_build_object(
        'id', 'base_bookshelf',
        'itemId', 'base_bookshelf',
        'x', 0,
        'y', 0,
        'w', 2,
        'h', 1,
        'locked', true
      )
    )
  )
  on conflict (owner_id, room_id) do nothing;
end $$;
revoke all on function private.kmove_quest_ensure_account(uuid) from public, anon, authenticated;

-- Helper: evaluate book milestones (30 / 60 / future spaces)
create function private.kmove_quest_sync_book_milestones(p_owner uuid, p_floor_has_space boolean default true)
returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
declare
  acct private.kmove_quest_accounts%rowtype;
  cfg jsonb;
  shelf_cap integer;
  second_mode text;
  unlocked jsonb;
  space_rec jsonb;
  space_id text;
  threshold integer;
  effective_threshold integer;
  events jsonb := '[]'::jsonb;
  inserted_count integer;
begin
  select * into acct from private.kmove_quest_accounts where owner_id = p_owner for update;
  if not found then
    return events;
  end if;
  select config into cfg from private.kmove_quest_settings where scope_key = 'global';
  cfg := coalesce(cfg, private.kmove_quest_default_settings());
  shelf_cap := greatest(1, coalesce((cfg->>'bookshelf_cols')::int, 6) * coalesce((cfg->>'bookshelf_rows')::int, 5));

  -- 30 books: unlock 2nd bookshelf (placed if floor has free space, else auto paged mode)
  if acct.books_count >= shelf_cap and acct.second_shelf_unlocked_at is null then
    second_mode := case when p_floor_has_space then 'placed' else 'paged' end;
    update private.kmove_quest_accounts
      set second_shelf_unlocked_at = now(),
          second_shelf_mode = second_mode
      where owner_id = p_owner;
    insert into private.kmove_quest_inventory (owner_id, item_id, source)
      values (p_owner, 'second_bookshelf', 'bookshelf')
      on conflict (owner_id, item_id) do nothing;
    events := events || jsonb_build_array(jsonb_build_object(
      'kind', 'second_shelf_unlocked',
      'mode', second_mode
    ));
  end if;

  -- 60 books: unlock 3rd bookshelf + study room + reading king kit (3 items) + owl voucher
  if acct.books_count >= (shelf_cap * 2) and acct.study_room_unlocked_at is null then
    update private.kmove_quest_accounts
      set study_room_unlocked_at = now(),
          reading_king_kit_granted_at = now(),
          owl_voucher_granted_at = now()
      where owner_id = p_owner;

    insert into private.kmove_quest_inventory (owner_id, item_id, source)
      values
        (p_owner, 'third_bookshelf', 'bookshelf'),
        (p_owner, 'kit_reading_note', 'reading_king_kit'),
        (p_owner, 'kit_premium_desk', 'reading_king_kit'),
        (p_owner, 'kit_toggle_lamp', 'reading_king_kit')
      on conflict (owner_id, item_id) do nothing;

    insert into private.kmove_quest_room_layout (owner_id, room_id, placements)
      values (
        p_owner,
        'study_room',
        jsonb_build_array(
          jsonb_build_object('id', 'third_bookshelf', 'itemId', 'third_bookshelf', 'x', 0, 'y', 0, 'w', 2, 'h', 1, 'locked', true),
          jsonb_build_object('id', 'kit_premium_desk', 'itemId', 'kit_premium_desk', 'x', 2, 'y', 2, 'w', 3, 'h', 2, 'locked', false),
          jsonb_build_object('id', 'kit_reading_note', 'itemId', 'kit_reading_note', 'x', 3, 'y', 2, 'w', 1, 'h', 1, 'locked', false),
          jsonb_build_object('id', 'kit_toggle_lamp', 'itemId', 'kit_toggle_lamp', 'x', 4, 'y', 2, 'w', 1, 'h', 1, 'locked', false, 'state', 'on')
        )
      )
      on conflict (owner_id, room_id) do nothing;

    events := events || jsonb_build_array(jsonb_build_object(
      'kind', 'study_room_unlocked',
      'owl_voucher', true,
      'kit_items', jsonb_build_array('kit_reading_note', 'kit_premium_desk', 'kit_toggle_lamp')
    ));
  end if;

  -- Future spaces (120 / 300 / 600) with grandfathered targets and 1-time idempotent grant
  select * into acct from private.kmove_quest_accounts where owner_id = p_owner;
  unlocked := acct.unlocked_spaces;
  for space_rec in select value from jsonb_array_elements(coalesce(cfg->'future_spaces', '[]'::jsonb)) loop
    if coalesce((space_rec->>'enabled')::boolean, false) then
      space_id := space_rec->>'id';
      threshold := coalesce((space_rec->>'threshold')::int, 999999);
      effective_threshold := case
        when acct.grandfathered_targets ? space_id
          then least(threshold, (acct.grandfathered_targets->>space_id)::int)
        else threshold
      end;
      if acct.books_count >= effective_threshold and not (unlocked ? space_id) then
        insert into private.kmove_quest_reward_ledger (owner_id, reward_type, source_key, points_delta, meta)
        values (p_owner, 'space_unlock', space_id, 0, jsonb_build_object('threshold', effective_threshold))
        on conflict (owner_id, reward_type, source_key) do nothing;
        get diagnostics inserted_count = row_count;
        if inserted_count > 0 then
          unlocked := unlocked || jsonb_build_array(space_id);
          events := events || jsonb_build_array(jsonb_build_object('kind', 'future_space_unlocked', 'space_id', space_id));
        end if;
      end if;
    end if;
  end loop;

  if unlocked is distinct from acct.unlocked_spaces then
    update private.kmove_quest_accounts set unlocked_spaces = unlocked where owner_id = p_owner;
  end if;

  return events;
end $$;
revoke all on function private.kmove_quest_sync_book_milestones(uuid, boolean) from public, anon, authenticated;

-- RPC 1: Load personal Quest state (account, books with cover policy, inventory, layouts, settings)
create function private.kmove_quest_state(p_class_key text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  teacher boolean := coalesce(private.is_kmove_instructor(), false);
  acct private.kmove_quest_accounts%rowtype;
  cfg jsonb;
  grace_days integer;
  has_active_enrollment boolean;
  graduated_at timestamptz;
  access_expired boolean := false;
  books jsonb;
  items jsonb;
  layouts jsonb;
  progress jsonb;
  ledger jsonb;
begin
  if not private.kmove_quest_actor_allowed(true) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;

  perform private.kmove_quest_ensure_account(actor);
  select * into acct from private.kmove_quest_accounts where owner_id = actor;
  select config into cfg from private.kmove_quest_settings where scope_key = 'global';
  cfg := coalesce(cfg, private.kmove_quest_default_settings());
  grace_days := coalesce((cfg->>'graduation_grace_days')::int, 90);

  select exists(
    select 1 from public.kmove_enrollments e where e.user_id = actor and e.status = 'active'
  ) or exists(
    select 1 from private.kmove_quest_class_memberships m where m.owner_id = actor and m.status = 'active'
  ) into has_active_enrollment;

  select max(m.completed_at) into graduated_at
  from private.kmove_quest_class_memberships m
  where m.owner_id = actor and m.status = 'completed';

  if not teacher and not has_active_enrollment and graduated_at is not null
     and now() > graduated_at + make_interval(days => grace_days) then
    access_expired := true;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'contentKind', b.content_kind,
    'contentKey', b.content_key,
    'bookOrder', b.book_order,
    'shelfNumber', b.shelf_number,
    'slotIndex', b.slot_index,
    'roomId', b.room_id,
    'title', b.title_snapshot,
    'categoryKey', coalesce(m.category_key, b.category_key, 'unclassified'),
    'copiedSentence', b.copied_sentence,
    'acquiredAt', b.acquired_at,
    'substituteCover', (coalesce(m.is_hidden, false) or access_expired)
  ) order by b.book_order), '[]'::jsonb)
  into books
  from private.kmove_quest_books b
  left join private.kmove_quest_content_meta m
    on m.content_kind = b.content_kind and m.content_key = b.content_key
  where b.owner_id = actor;

  select coalesce(jsonb_agg(jsonb_build_object(
    'itemId', i.item_id, 'source', i.source, 'quantity', i.quantity, 'acquiredAt', i.acquired_at
  ) order by i.acquired_at), '[]'::jsonb)
  into items
  from private.kmove_quest_inventory i where i.owner_id = actor;

  select coalesce(jsonb_object_agg(l.room_id, jsonb_build_object(
    'revision', l.revision, 'placements', l.placements
  )), '{}'::jsonb)
  into layouts
  from private.kmove_quest_room_layout l where l.owner_id = actor;

  select coalesce(jsonb_agg(jsonb_build_object(
    'contentKind', r.content_kind,
    'contentKey', r.content_key,
    'activeSeconds', r.active_seconds,
    'copiedSentence', r.copied_sentence,
    'completedAt', r.completed_at
  )), '[]'::jsonb)
  into progress
  from private.kmove_quest_reading_progress r where r.owner_id = actor;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', rl.id,
    'rewardType', rl.reward_type,
    'sourceKey', rl.source_key,
    'pointsDelta', rl.points_delta,
    'booksDelta', rl.books_delta,
    'createdAt', rl.created_at
  ) order by rl.created_at desc), '[]'::jsonb)
  into ledger
  from (
    select * from private.kmove_quest_reward_ledger
    where owner_id = actor
    order by created_at desc
    limit 50
  ) rl;

  return jsonb_build_object(
    'teacher', teacher,
    'classKey', p_class_key,
    'account', jsonb_build_object(
      'avatarStyle', acct.avatar_style,
      'onboardingCompleted', acct.onboarding_completed,
      'petSpecies', acct.pet_species,
      'petName', acct.pet_name,
      'petAdoptedAt', acct.pet_adopted_at,
      'petDeferred', acct.pet_deferred,
      'owlVoucherGrantedAt', acct.owl_voucher_granted_at,
      'owlAdoptedAt', acct.owl_adopted_at,
      'owlName', acct.owl_name,
      'owlRoom', acct.owl_room,
      'pointsBalance', acct.points_balance,
      'booksCount', acct.books_count,
      'secondShelfUnlockedAt', acct.second_shelf_unlocked_at,
      'secondShelfMode', acct.second_shelf_mode,
      'studyRoomUnlockedAt', acct.study_room_unlocked_at,
      'readingKingKitGrantedAt', acct.reading_king_kit_granted_at,
      'unlockedSpaces', acct.unlocked_spaces,
      'grandfatheredTargets', acct.grandfathered_targets
    ),
    'books', books,
    'inventory', items,
    'layouts', layouts,
    'readingProgress', progress,
    'ledger', ledger,
    'settings', cfg
  );
end $$;

-- RPC 2: Initial onboarding / Pet adoption (permanent, immutable after confirmation)
create function private.kmove_quest_adopt_pet(
  p_avatar_style text,
  p_species text,
  p_name text,
  p_pledged boolean,
  p_defer boolean default false
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  acct private.kmove_quest_accounts%rowtype;
  clean_name text := btrim(coalesce(p_name, ''));
begin
  if not private.kmove_quest_actor_allowed(true) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if p_avatar_style not in ('bob', 'short') then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;

  perform private.kmove_quest_ensure_account(actor);
  select * into acct from private.kmove_quest_accounts where owner_id = actor for update;

  if p_defer then
    if acct.pet_adopted_at is not null then
      raise exception 'quest_pet_immutable' using errcode = '42501';
    end if;
    update private.kmove_quest_accounts
      set avatar_style = p_avatar_style,
          onboarding_completed = true,
          pet_deferred = true
      where owner_id = actor;
  else
    if acct.pet_adopted_at is not null then
      raise exception 'quest_pet_immutable' using errcode = '42501';
    end if;
    if p_pledged is not true then
      raise exception 'quest_pledge_required' using errcode = '22023';
    end if;
    if p_species not in ('cat', 'dog', 'hamster', 'gecko', 'rabbit', 'hedgehog')
       or length(clean_name) not between 1 and 20 then
      raise exception 'quest_invalid' using errcode = '22023';
    end if;
    update private.kmove_quest_accounts
      set avatar_style = p_avatar_style,
          onboarding_completed = true,
          pet_deferred = false,
          pet_species = p_species,
          pet_name = clean_name,
          pet_adopted_at = now()
      where owner_id = actor;
  end if;

  return private.kmove_quest_state(null);
end $$;

-- RPC 3: Adopt Reading King Owl as a second pet (never replaces first pet, defaults to study_room)
create function private.kmove_quest_adopt_owl(p_name text, p_pledged boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  acct private.kmove_quest_accounts%rowtype;
  clean_name text := btrim(coalesce(p_name, ''));
begin
  if not private.kmove_quest_actor_allowed(true) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if p_pledged is not true or length(clean_name) not between 1 and 20 then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;

  perform private.kmove_quest_ensure_account(actor);
  select * into acct from private.kmove_quest_accounts where owner_id = actor for update;

  if acct.owl_voucher_granted_at is null then
    raise exception 'quest_owl_locked' using errcode = '42501';
  end if;
  if acct.owl_adopted_at is not null then
    raise exception 'quest_owl_immutable' using errcode = '42501';
  end if;

  update private.kmove_quest_accounts
    set owl_adopted_at = now(),
        owl_name = clean_name,
        owl_room = 'study_room'
    where owner_id = actor;

  return private.kmove_quest_state(null);
end $$;

-- RPC 4: Sync library reading exposure time (prevents concurrent multi-device double-counting)
create function private.kmove_quest_sync_reading(
  p_content_kind text,
  p_content_key text,
  p_delta_seconds integer,
  p_device_id text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  rec private.kmove_quest_reading_progress%rowtype;
  clamped integer := greatest(0, least(coalesce(p_delta_seconds, 0), 60));
  elapsed integer;
  effective integer := clamped;
  device text := left(btrim(coalesce(p_device_id, 'default')), 80);
begin
  if not private.kmove_quest_actor_allowed(true) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if p_content_kind not in ('guide', 'glossary') or length(btrim(coalesce(p_content_key, ''))) not between 1 and 120 then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;

  perform private.kmove_quest_ensure_account(actor);
  insert into private.kmove_quest_reading_progress (owner_id, content_kind, content_key)
    values (actor, p_content_kind, p_content_key)
    on conflict (owner_id, content_kind, content_key) do nothing;

  select * into rec
    from private.kmove_quest_reading_progress
    where owner_id = actor and content_kind = p_content_kind and content_key = p_content_key
    for update;

  -- If another device just reported within the delta window, clamp to real wall-clock gap
  -- so two devices open simultaneously cannot double-accumulate reading seconds.
  if rec.last_heartbeat_at is not null and rec.last_device_id <> '' and rec.last_device_id <> device then
    elapsed := greatest(0, floor(extract(epoch from (clock_timestamp() - rec.last_heartbeat_at)))::integer);
    effective := least(clamped, elapsed);
  end if;

  update private.kmove_quest_reading_progress
    set active_seconds = active_seconds + effective,
        last_device_id = device,
        last_heartbeat_at = clock_timestamp(),
        updated_at = now()
    where owner_id = actor and content_kind = p_content_kind and content_key = p_content_key
    returning * into rec;

  return jsonb_build_object(
    'contentKind', rec.content_kind,
    'contentKey', rec.content_key,
    'activeSeconds', rec.active_seconds,
    'completed', rec.completed_at is not null
  );
end $$;

-- RPC 5: Complete Library Mission (idempotent: 1 reward + 1 book per account/source forever)
create function private.kmove_quest_complete_library_mission(
  p_content_kind text,
  p_content_key text,
  p_title text,
  p_category_key text,
  p_copied_sentence text,
  p_quiz_passed boolean,
  p_floor_has_space boolean default true
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  cfg jsonb;
  required_seconds integer;
  reward_points integer;
  reward_type text;
  rec private.kmove_quest_reading_progress%rowtype;
  acct private.kmove_quest_accounts%rowtype;
  inserted_count integer;
  next_order integer;
  shelf_cap integer;
  shelf_no integer;
  slot_no integer;
  target_room text;
  meta_category text;
  milestone_events jsonb := '[]'::jsonb;
begin
  if not private.kmove_quest_actor_allowed(true) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if p_content_kind not in ('guide', 'glossary')
     or length(btrim(coalesce(p_content_key, ''))) not between 1 and 120
     or length(btrim(coalesce(p_title, ''))) not between 1 and 160 then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;
  if p_quiz_passed is not true then
    raise exception 'quest_quiz_required' using errcode = '22023';
  end if;

  perform private.kmove_quest_ensure_account(actor);
  select config into cfg from private.kmove_quest_settings where scope_key = 'global';
  cfg := coalesce(cfg, private.kmove_quest_default_settings());

  if p_content_kind = 'guide' then
    required_seconds := coalesce((cfg->>'resource_read_seconds')::int, 60);
    reward_points := coalesce((cfg->>'resource_points')::int, 30);
    reward_type := 'resource_mission';
  else
    required_seconds := coalesce((cfg->>'glossary_read_seconds')::int, 25);
    reward_points := coalesce((cfg->>'glossary_points')::int, 10);
    reward_type := 'glossary_mission';
  end if;

  select * into rec
    from private.kmove_quest_reading_progress
    where owner_id = actor and content_kind = p_content_kind and content_key = p_content_key
    for update;

  if not found or rec.active_seconds < required_seconds then
    raise exception 'quest_reading_time_insufficient' using errcode = '22023';
  end if;

  -- Serialize per account so book_order and points_balance are strictly atomic
  select * into acct from private.kmove_quest_accounts where owner_id = actor for update;

  insert into private.kmove_quest_reward_ledger (owner_id, reward_type, source_key, points_delta, books_delta, meta)
    values (
      actor,
      reward_type,
      p_content_kind || ':' || p_content_key,
      reward_points,
      1,
      jsonb_build_object('title', btrim(p_title))
    )
    on conflict (owner_id, reward_type, source_key) do nothing;
  get diagnostics inserted_count = row_count;

  if inserted_count = 0 then
    return jsonb_build_object(
      'granted', false,
      'duplicate', true,
      'pointsAwarded', 0,
      'booksCount', acct.books_count,
      'pointsBalance', acct.points_balance,
      'events', '[]'::jsonb
    );
  end if;

  shelf_cap := greatest(1, coalesce((cfg->>'bookshelf_cols')::int, 6) * coalesce((cfg->>'bookshelf_rows')::int, 5));
  next_order := acct.books_count + 1;
  shelf_no := ((next_order - 1) / shelf_cap) + 1;
  slot_no := ((next_order - 1) % shelf_cap) + 1;
  target_room := case when shelf_no >= 3 then 'study_room' else 'my_room' end;

  select category_key into meta_category
    from private.kmove_quest_content_meta
    where content_kind = p_content_kind and content_key = p_content_key;

  insert into private.kmove_quest_books (
    owner_id, content_kind, content_key, book_order, shelf_number, slot_index,
    room_id, title_snapshot, category_key, copied_sentence
  ) values (
    actor,
    p_content_kind,
    p_content_key,
    next_order,
    shelf_no,
    slot_no,
    target_room,
    btrim(p_title),
    coalesce(meta_category, nullif(btrim(coalesce(p_category_key, '')), ''), 'unclassified'),
    left(btrim(coalesce(p_copied_sentence, '')), 500)
  );

  update private.kmove_quest_reading_progress
    set copied_sentence = left(btrim(coalesce(p_copied_sentence, '')), 500),
        completed_at = coalesce(completed_at, now()),
        updated_at = now()
    where owner_id = actor and content_kind = p_content_kind and content_key = p_content_key;

  update private.kmove_quest_accounts
    set points_balance = points_balance + reward_points,
        books_count = next_order
    where owner_id = actor;

  milestone_events := private.kmove_quest_sync_book_milestones(actor, p_floor_has_space);

  select * into acct from private.kmove_quest_accounts where owner_id = actor;
  return jsonb_build_object(
    'granted', true,
    'duplicate', false,
    'pointsAwarded', reward_points,
    'bookOrder', next_order,
    'shelfNumber', shelf_no,
    'slotIndex', slot_no,
    'roomId', target_room,
    'booksCount', acct.books_count,
    'pointsBalance', acct.points_balance,
    'events', milestone_events
  );
end $$;

-- RPC 6: Assignment first valid submission reward (50P, idempotent; optional bonus toggle)
create function private.kmove_quest_reward_assignment(
  p_assignment_id text,
  p_has_valid_deliverable boolean
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  cfg jsonb;
  pts integer;
  bonus_enabled boolean;
  bonus_pts integer;
  inserted_count integer;
  bonus_inserted integer := 0;
  total_awarded integer := 0;
  acct private.kmove_quest_accounts%rowtype;
begin
  if not private.kmove_quest_actor_allowed(false) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_assignment_id, ''))) not between 1 and 120 then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;
  if p_has_valid_deliverable is not true then
    return jsonb_build_object('granted', false, 'pointsAwarded', 0, 'reason', 'deliverable_required');
  end if;

  perform private.kmove_quest_ensure_account(actor);
  select config into cfg from private.kmove_quest_settings where scope_key = 'global';
  cfg := coalesce(cfg, private.kmove_quest_default_settings());
  pts := greatest(0, coalesce((cfg->>'assignment_points')::int, 50));
  bonus_enabled := coalesce((cfg->>'assignment_first_bonus_enabled')::boolean, false);
  bonus_pts := greatest(0, coalesce((cfg->>'assignment_first_bonus_points')::int, 100));

  select * into acct from private.kmove_quest_accounts where owner_id = actor for update;

  insert into private.kmove_quest_reward_ledger (owner_id, reward_type, source_key, points_delta)
    values (actor, 'assignment_first', p_assignment_id, pts)
    on conflict (owner_id, reward_type, source_key) do nothing;
  get diagnostics inserted_count = row_count;
  if inserted_count > 0 then
    total_awarded := total_awarded + pts;
  end if;

  if inserted_count > 0 and bonus_enabled then
    insert into private.kmove_quest_reward_ledger (owner_id, reward_type, source_key, points_delta)
      values (actor, 'assignment_bonus', 'first_ever_assignment', bonus_pts)
      on conflict (owner_id, reward_type, source_key) do nothing;
    get diagnostics bonus_inserted = row_count;
    if bonus_inserted > 0 then
      total_awarded := total_awarded + bonus_pts;
    end if;
  end if;

  if total_awarded > 0 then
    update private.kmove_quest_accounts
      set points_balance = points_balance + total_awarded
      where owner_id = actor
      returning * into acct;
  end if;

  return jsonb_build_object(
    'granted', total_awarded > 0,
    'pointsAwarded', total_awarded,
    'pointsBalance', acct.points_balance
  );
end $$;

-- RPC 7: Portfolio milestone reward (25/50/75/100%, deliverable required, jump aggregation, no clawback/duplicate)
create function private.kmove_quest_reward_portfolio(
  p_project_key text,
  p_progress integer,
  p_has_deliverable boolean,
  p_teacher_confirmed boolean default false
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  cfg jsonb;
  m jsonb;
  m_pct integer;
  m_pts integer;
  m_decor boolean;
  m_needs_confirm boolean;
  inserted_count integer;
  total_awarded integer := 0;
  granted_milestones jsonb := '[]'::jsonb;
  acct private.kmove_quest_accounts%rowtype;
begin
  if not private.kmove_quest_actor_allowed(true) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_project_key, ''))) not between 1 and 120
     or p_progress is null or p_progress < 0 or p_progress > 100 then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;
  -- Bare progress slider manipulation without a real deliverable (file/link) never grants points.
  if p_has_deliverable is not true then
    return jsonb_build_object('granted', false, 'pointsAwarded', 0, 'milestones', '[]'::jsonb, 'reason', 'deliverable_required');
  end if;

  perform private.kmove_quest_ensure_account(actor);
  select config into cfg from private.kmove_quest_settings where scope_key = 'global';
  cfg := coalesce(cfg, private.kmove_quest_default_settings());
  select * into acct from private.kmove_quest_accounts where owner_id = actor for update;

  for m in select value from jsonb_array_elements(coalesce(cfg->'portfolio_milestones', '[]'::jsonb)) loop
    m_pct := coalesce((m->>'percent')::int, 0);
    m_pts := greatest(0, coalesce((m->>'points')::int, 0));
    m_decor := coalesce((m->>'limited_decor')::boolean, false);
    m_needs_confirm := coalesce((m->>'require_teacher_confirm')::boolean, false);
    if p_progress >= m_pct and (not m_needs_confirm or p_teacher_confirmed) then
      insert into private.kmove_quest_reward_ledger (owner_id, reward_type, source_key, points_delta, meta)
        values (
          actor,
          'portfolio_milestone',
          p_project_key || ':' || m_pct::text,
          m_pts,
          jsonb_build_object('percent', m_pct, 'limited_decor', m_decor)
        )
        on conflict (owner_id, reward_type, source_key) do nothing;
      get diagnostics inserted_count = row_count;
      if inserted_count > 0 then
        total_awarded := total_awarded + m_pts;
        granted_milestones := granted_milestones || jsonb_build_array(m_pct);
        if m_decor then
          insert into private.kmove_quest_inventory (owner_id, item_id, source)
            values (actor, 'portfolio_100_trophy', 'portfolio_100')
            on conflict (owner_id, item_id) do nothing;
        end if;
      end if;
    end if;
  end loop;

  if total_awarded > 0 then
    update private.kmove_quest_accounts
      set points_balance = points_balance + total_awarded
      where owner_id = actor
      returning * into acct;
  end if;

  return jsonb_build_object(
    'granted', total_awarded > 0,
    'pointsAwarded', total_awarded,
    'milestones', granted_milestones,
    'pointsBalance', acct.points_balance
  );
end $$;

-- RPC 8: Phase 1 Shop purchase (room props only, prevents double click & insufficient balance)
create function private.kmove_quest_shop_buy(p_item_id text, p_price integer) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  acct private.kmove_quest_accounts%rowtype;
  inserted_count integer;
  allowed_items text[] := array[
    'prop_desk_plant',
    'prop_desk_lamp',
    'prop_alarm_clock',
    'prop_wood_mug',
    'prop_mini_poster'
  ];
begin
  if not private.kmove_quest_actor_allowed(true) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if not (p_item_id = any(allowed_items)) or p_price is null or p_price <= 0 or p_price > 10000 then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;

  perform private.kmove_quest_ensure_account(actor);
  select * into acct from private.kmove_quest_accounts where owner_id = actor for update;

  if exists (select 1 from private.kmove_quest_inventory where owner_id = actor and item_id = p_item_id) then
    raise exception 'quest_already_owned' using errcode = '22023';
  end if;
  if acct.points_balance < p_price then
    raise exception 'quest_insufficient_points' using errcode = '22023';
  end if;

  insert into private.kmove_quest_reward_ledger (owner_id, reward_type, source_key, points_delta)
    values (actor, 'shop_purchase', p_item_id, -p_price)
    on conflict (owner_id, reward_type, source_key) do nothing;
  get diagnostics inserted_count = row_count;
  if inserted_count = 0 then
    raise exception 'quest_already_owned' using errcode = '22023';
  end if;

  insert into private.kmove_quest_inventory (owner_id, item_id, source)
    values (actor, p_item_id, 'shop');

  update private.kmove_quest_accounts
    set points_balance = points_balance - p_price
    where owner_id = actor
    returning * into acct;

  return jsonb_build_object(
    'purchased', true,
    'itemId', p_item_id,
    'pointsBalance', acct.points_balance
  );
end $$;

-- RPC 9: Save room layout (protects base bookshelf from deletion/covering & bounds check)
create function private.kmove_quest_save_layout(
  p_room_id text,
  p_revision integer,
  p_placements jsonb
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  rec private.kmove_quest_room_layout%rowtype;
  elem jsonb;
  has_base_shelf boolean := false;
  ex integer;
  ey integer;
  ew integer;
  eh integer;
  other jsonb;
  ox integer;
  oy integer;
  ow integer;
  oh integer;
  i integer := 0;
  j integer;
  len integer;
begin
  if not private.kmove_quest_actor_allowed(true) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if p_room_id not in ('my_room', 'study_room') or jsonb_typeof(p_placements) <> 'array' then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;

  perform private.kmove_quest_ensure_account(actor);
  select * into rec
    from private.kmove_quest_room_layout
    where owner_id = actor and room_id = p_room_id
    for update;
  if not found then
    raise exception 'quest_room_locked' using errcode = '42501';
  end if;
  if rec.revision <> p_revision then
    raise exception 'quest_conflict' using errcode = '40001';
  end if;

  len := jsonb_array_length(p_placements);
  for i in 0..(len - 1) loop
    elem := p_placements->i;
    ex := (elem->>'x')::int;
    ey := (elem->>'y')::int;
    ew := greatest(1, coalesce((elem->>'w')::int, 1));
    eh := greatest(1, coalesce((elem->>'h')::int, 1));
    if ex < 0 or ey < 0 or ex + ew > 8 or ey + eh > 8 then
      raise exception 'quest_placement_out_of_bounds' using errcode = '22023';
    end if;
    if p_room_id = 'my_room' and (elem->>'itemId') = 'base_bookshelf' then
      has_base_shelf := true;
    end if;
    if p_room_id = 'study_room' and (elem->>'itemId') = 'third_bookshelf' then
      has_base_shelf := true;
    end if;
    -- Overlap check against all other placed items (prevents covering base bookshelf)
    for j in (i + 1)..(len - 1) loop
      other := p_placements->j;
      ox := (other->>'x')::int;
      oy := (other->>'y')::int;
      ow := greatest(1, coalesce((other->>'w')::int, 1));
      oh := greatest(1, coalesce((other->>'h')::int, 1));
      if ex < ox + ow and ex + ew > ox and ey < oy + oh and ey + eh > oy then
        raise exception 'quest_placement_overlap' using errcode = '22023';
      end if;
    end loop;
  end loop;

  if not has_base_shelf then
    raise exception 'quest_bookshelf_required' using errcode = '22023';
  end if;

  update private.kmove_quest_room_layout
    set revision = revision + 1,
        placements = p_placements,
        updated_at = now()
    where owner_id = actor and room_id = p_room_id
    returning * into rec;

  return jsonb_build_object(
    'roomId', rec.room_id,
    'revision', rec.revision,
    'placements', rec.placements
  );
end $$;

-- RPC 10: Instructor [분류만 적용] & visibility toggle (never publishes unpublished drafts)
create function private.kmove_quest_apply_category(
  p_content_kind text,
  p_content_key text,
  p_category_key text,
  p_is_hidden boolean default null
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  result private.kmove_quest_content_meta%rowtype;
begin
  if not coalesce(private.is_kmove_instructor(), false) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if p_content_kind not in ('guide', 'glossary')
     or length(btrim(coalesce(p_content_key, ''))) not between 1 and 120
     or p_category_key not in ('design_theory', 'ux_ui', 'ai_core', 'vibe_coding', 'practice_guide', 'unclassified') then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;

  insert into private.kmove_quest_content_meta (content_kind, content_key, category_key, is_hidden, updated_by)
    values (p_content_kind, p_content_key, p_category_key, coalesce(p_is_hidden, false), actor)
    on conflict (content_kind, content_key) do update
      set category_key = excluded.category_key,
          is_hidden = coalesce(p_is_hidden, private.kmove_quest_content_meta.is_hidden),
          updated_at = now(),
          updated_by = actor
    returning * into result;

  return jsonb_build_object(
    'contentKind', result.content_kind,
    'contentKey', result.content_key,
    'categoryKey', result.category_key,
    'isHidden', result.is_hidden,
    'updatedAt', result.updated_at
  );
end $$;

-- RPC 11: Class-isolated chat messages (prevents Cohort 1 -> Cohort 2 leakage & blocks TUTORING group chat)
create function private.kmove_quest_class_chat_list(p_class_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  teacher boolean := coalesce(private.is_kmove_instructor(), false);
  membership private.kmove_quest_class_memberships%rowtype;
  msgs jsonb;
begin
  if actor is null then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if not teacher then
    select * into membership
      from private.kmove_quest_class_memberships
      where owner_id = actor and class_key = p_class_key and status = 'active';
    if not found or membership.class_kind = 'tutoring' then
      raise exception 'quest_forbidden' using errcode = '42501';
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id, 'classKey', m.class_key, 'authorId', m.author_id,
    'body', m.body, 'createdAt', m.created_at
  ) order by m.created_at asc), '[]'::jsonb)
  into msgs
  from private.kmove_quest_class_messages m
  where m.class_key = p_class_key;

  return msgs;
end $$;

create function private.kmove_quest_class_chat_post(p_class_key text, p_body text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  teacher boolean := coalesce(private.is_kmove_instructor(), false);
  membership private.kmove_quest_class_memberships%rowtype;
  inserted private.kmove_quest_class_messages%rowtype;
begin
  if actor is null then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if not teacher then
    select * into membership
      from private.kmove_quest_class_memberships
      where owner_id = actor and class_key = p_class_key and status = 'active';
    if not found or membership.class_kind = 'tutoring' then
      raise exception 'quest_forbidden' using errcode = '42501';
    end if;
  end if;

  insert into private.kmove_quest_class_messages (class_key, author_id, body)
    values (p_class_key, actor, btrim(p_body))
    returning * into inserted;

  return jsonb_build_object(
    'id', inserted.id,
    'classKey', inserted.class_key,
    'authorId', inserted.author_id,
    'body', inserted.body,
    'createdAt', inserted.created_at
  );
end $$;

-- RPC 12: GAME SETTINGS dry-run preview (zero writes) & apply (grandfathering + auto retroactive grant)
create function private.kmove_quest_settings_preview(
  p_scope_key text,
  p_next_config jsonb,
  p_raise_policy text default 'existing_included'
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cur_cfg jsonb;
  next_cols integer;
  next_rows integer;
  cur_cap integer;
  next_cap integer;
  relaxed_grants integer := 0;
  grandfathered_kept integer := 0;
  raised_affected integer := 0;
  space_next jsonb;
  space_cur jsonb;
  sid text;
  cur_thr integer;
  next_thr integer;
  cnt integer;
begin
  if not coalesce(private.is_kmove_instructor(), false) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if p_raise_policy not in ('existing_included', 'new_only') then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;

  select config into cur_cfg from private.kmove_quest_settings where scope_key = coalesce(p_scope_key, 'global');
  cur_cfg := coalesce(cur_cfg, private.kmove_quest_default_settings());
  cur_cap := coalesce((cur_cfg->>'bookshelf_cols')::int, 6) * coalesce((cur_cfg->>'bookshelf_rows')::int, 5);
  next_cols := coalesce((p_next_config->>'bookshelf_cols')::int, 6);
  next_rows := coalesce((p_next_config->>'bookshelf_rows')::int, 5);
  next_cap := next_cols * next_rows;

  for space_next in select value from jsonb_array_elements(coalesce(p_next_config->'future_spaces', '[]'::jsonb)) loop
    sid := space_next->>'id';
    next_thr := coalesce((space_next->>'threshold')::int, 0);
    select value into space_cur
      from jsonb_array_elements(coalesce(cur_cfg->'future_spaces', '[]'::jsonb))
      where value->>'id' = sid;
    cur_thr := coalesce((space_cur->>'threshold')::int, next_thr);

    if coalesce((space_next->>'enabled')::boolean, false) and next_thr < cur_thr then
      select count(*) into cnt
        from private.kmove_quest_accounts a
        where a.books_count >= next_thr and not (a.unlocked_spaces ? sid);
      relaxed_grants := relaxed_grants + cnt;
    elsif next_thr > cur_thr then
      select count(*) into cnt
        from private.kmove_quest_accounts a
        where a.unlocked_spaces ? sid;
      grandfathered_kept := grandfathered_kept + cnt;

      select count(*) into cnt
        from private.kmove_quest_accounts a
        where not (a.unlocked_spaces ? sid);
      raised_affected := raised_affected + cnt;
    end if;
  end loop;

  return jsonb_build_object(
    'currentConfig', cur_cfg,
    'nextConfig', p_next_config,
    'capacityWarning', (next_cap <> cur_cap),
    'currentCapacity', cur_cap,
    'nextCapacity', next_cap,
    'relaxedGrantCount', relaxed_grants,
    'grandfatheredKeptCount', grandfathered_kept,
    'raisedUnmetCount', raised_affected,
    'raisePolicy', p_raise_policy
  );
end $$;

create function private.kmove_quest_settings_apply(
  p_scope_key text,
  p_next_config jsonb,
  p_raise_policy text,
  p_expected_version integer
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  scope text := coalesce(nullif(btrim(p_scope_key), ''), 'global');
  cur_row private.kmove_quest_settings%rowtype;
  preview jsonb;
  space_next jsonb;
  space_cur jsonb;
  sid text;
  cur_thr integer;
  next_thr integer;
  acct_rec record;
  granted_now integer := 0;
begin
  if not coalesce(private.is_kmove_instructor(), false) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if p_raise_policy not in ('existing_included', 'new_only') then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;

  select * into cur_row from private.kmove_quest_settings where scope_key = scope for update;
  if not found then
    insert into private.kmove_quest_settings (scope_key, version, config, updated_by)
      values (scope, 1, private.kmove_quest_default_settings(), actor)
      returning * into cur_row;
  end if;
  if cur_row.version <> p_expected_version then
    raise exception 'quest_conflict' using errcode = '40001';
  end if;

  preview := private.kmove_quest_settings_preview(scope, p_next_config, p_raise_policy);

  -- Apply tightening grandfathering for 'new_only' before updating settings
  for space_next in select value from jsonb_array_elements(coalesce(p_next_config->'future_spaces', '[]'::jsonb)) loop
    sid := space_next->>'id';
    next_thr := coalesce((space_next->>'threshold')::int, 0);
    select value into space_cur
      from jsonb_array_elements(coalesce(cur_row.config->'future_spaces', '[]'::jsonb))
      where value->>'id' = sid;
    cur_thr := coalesce((space_cur->>'threshold')::int, next_thr);

    if next_thr > cur_thr and p_raise_policy = 'new_only' then
      -- Preserve previous threshold for existing unmet students
      update private.kmove_quest_accounts a
        set grandfathered_targets = jsonb_set(
          a.grandfathered_targets,
          array[sid],
          to_jsonb(
            case
              when a.grandfathered_targets ? sid then least((a.grandfathered_targets->>sid)::int, cur_thr)
              else cur_thr
            end
          )
        )
        where not (a.unlocked_spaces ? sid);
    elsif next_thr > cur_thr and p_raise_policy = 'existing_included' then
      -- Clear any lower override for unmet students so they adopt the raised target (already unlocked stay vested!)
      update private.kmove_quest_accounts a
        set grandfathered_targets = a.grandfathered_targets - sid
        where not (a.unlocked_spaces ? sid);
    end if;
  end loop;

  update private.kmove_quest_settings
    set version = version + 1,
        config = p_next_config,
        updated_at = now(),
        updated_by = actor
    where scope_key = scope
    returning * into cur_row;

  -- On relaxation, immediately unlock once for every newly eligible account
  for acct_rec in select owner_id from private.kmove_quest_accounts loop
    granted_now := granted_now + jsonb_array_length(private.kmove_quest_sync_book_milestones(acct_rec.owner_id, true));
  end loop;

  insert into private.kmove_quest_settings_log (
    scope_key, version, previous_config, next_config, raise_policy, impact_summary, changed_by
  ) values (
    scope,
    cur_row.version,
    preview->'currentConfig',
    p_next_config,
    p_raise_policy,
    preview || jsonb_build_object('appliedImmediateGrants', granted_now),
    actor
  );

  return jsonb_build_object(
    'version', cur_row.version,
    'config', cur_row.config,
    'impact', preview || jsonb_build_object('appliedImmediateGrants', granted_now)
  );
end $$;

create function private.kmove_quest_settings_history(p_scope_key text default 'global') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  rows jsonb;
  cur_row private.kmove_quest_settings%rowtype;
begin
  if not coalesce(private.is_kmove_instructor(), false) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;

  select * into cur_row from private.kmove_quest_settings where scope_key = coalesce(p_scope_key, 'global');
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id,
    'version', l.version,
    'raisePolicy', l.raise_policy,
    'impact', l.impact_summary,
    'previousConfig', l.previous_config,
    'nextConfig', l.next_config,
    'changedAt', l.changed_at
  ) order by l.changed_at desc), '[]'::jsonb)
  into rows
  from (
    select * from private.kmove_quest_settings_log
    where scope_key = coalesce(p_scope_key, 'global')
    order by changed_at desc
    limit 20
  ) l;

  return jsonb_build_object(
    'version', coalesce(cur_row.version, 1),
    'config', coalesce(cur_row.config, private.kmove_quest_default_settings()),
    'history', rows
  );
end $$;

-- Public invoker wrappers (authenticated-only execution, zero direct table privileges)
revoke all on function private.kmove_quest_state(text) from public, anon, authenticated;
revoke all on function private.kmove_quest_adopt_pet(text, text, text, boolean, boolean) from public, anon, authenticated;
revoke all on function private.kmove_quest_adopt_owl(text, boolean) from public, anon, authenticated;
revoke all on function private.kmove_quest_sync_reading(text, text, integer, text) from public, anon, authenticated;
revoke all on function private.kmove_quest_complete_library_mission(text, text, text, text, text, boolean, boolean) from public, anon, authenticated;
revoke all on function private.kmove_quest_reward_assignment(text, boolean) from public, anon, authenticated;
revoke all on function private.kmove_quest_reward_portfolio(text, integer, boolean, boolean) from public, anon, authenticated;
revoke all on function private.kmove_quest_shop_buy(text, integer) from public, anon, authenticated;
revoke all on function private.kmove_quest_save_layout(text, integer, jsonb) from public, anon, authenticated;
revoke all on function private.kmove_quest_apply_category(text, text, text, boolean) from public, anon, authenticated;
revoke all on function private.kmove_quest_class_chat_list(text) from public, anon, authenticated;
revoke all on function private.kmove_quest_class_chat_post(text, text) from public, anon, authenticated;
revoke all on function private.kmove_quest_settings_preview(text, jsonb, text) from public, anon, authenticated;
revoke all on function private.kmove_quest_settings_apply(text, jsonb, text, integer) from public, anon, authenticated;
revoke all on function private.kmove_quest_settings_history(text) from public, anon, authenticated;

grant execute on function private.kmove_quest_state(text) to authenticated;
grant execute on function private.kmove_quest_adopt_pet(text, text, text, boolean, boolean) to authenticated;
grant execute on function private.kmove_quest_adopt_owl(text, boolean) to authenticated;
grant execute on function private.kmove_quest_sync_reading(text, text, integer, text) to authenticated;
grant execute on function private.kmove_quest_complete_library_mission(text, text, text, text, text, boolean, boolean) to authenticated;
grant execute on function private.kmove_quest_reward_assignment(text, boolean) to authenticated;
grant execute on function private.kmove_quest_reward_portfolio(text, integer, boolean, boolean) to authenticated;
grant execute on function private.kmove_quest_shop_buy(text, integer) to authenticated;
grant execute on function private.kmove_quest_save_layout(text, integer, jsonb) to authenticated;
grant execute on function private.kmove_quest_apply_category(text, text, text, boolean) to authenticated;
grant execute on function private.kmove_quest_class_chat_list(text) to authenticated;
grant execute on function private.kmove_quest_class_chat_post(text, text) to authenticated;
grant execute on function private.kmove_quest_settings_preview(text, jsonb, text) to authenticated;
grant execute on function private.kmove_quest_settings_apply(text, jsonb, text, integer) to authenticated;
grant execute on function private.kmove_quest_settings_history(text) to authenticated;

create function public.kmove_quest_state(p_class_key text default null) returns jsonb
language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_state(p_class_key)
$$;
create function public.kmove_quest_adopt_pet(
  p_avatar_style text, p_species text, p_name text, p_pledged boolean, p_defer boolean default false
) returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_adopt_pet(p_avatar_style, p_species, p_name, p_pledged, p_defer)
$$;
create function public.kmove_quest_adopt_owl(p_name text, p_pledged boolean) returns jsonb
language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_adopt_owl(p_name, p_pledged)
$$;
create function public.kmove_quest_sync_reading(
  p_content_kind text, p_content_key text, p_delta_seconds integer, p_device_id text
) returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_sync_reading(p_content_kind, p_content_key, p_delta_seconds, p_device_id)
$$;
create function public.kmove_quest_complete_library_mission(
  p_content_kind text, p_content_key text, p_title text, p_category_key text,
  p_copied_sentence text, p_quiz_passed boolean, p_floor_has_space boolean default true
) returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_complete_library_mission(
    p_content_kind, p_content_key, p_title, p_category_key, p_copied_sentence, p_quiz_passed, p_floor_has_space
  )
$$;
create function public.kmove_quest_reward_assignment(p_assignment_id text, p_has_valid_deliverable boolean) returns jsonb
language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_reward_assignment(p_assignment_id, p_has_valid_deliverable)
$$;
create function public.kmove_quest_reward_portfolio(
  p_project_key text, p_progress integer, p_has_deliverable boolean, p_teacher_confirmed boolean default false
) returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_reward_portfolio(p_project_key, p_progress, p_has_deliverable, p_teacher_confirmed)
$$;
create function public.kmove_quest_shop_buy(p_item_id text, p_price integer) returns jsonb
language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_shop_buy(p_item_id, p_price)
$$;
create function public.kmove_quest_save_layout(p_room_id text, p_revision integer, p_placements jsonb) returns jsonb
language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_save_layout(p_room_id, p_revision, p_placements)
$$;
create function public.kmove_quest_apply_category(
  p_content_kind text, p_content_key text, p_category_key text, p_is_hidden boolean default null
) returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_apply_category(p_content_kind, p_content_key, p_category_key, p_is_hidden)
$$;
create function public.kmove_quest_class_chat_list(p_class_key text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.kmove_quest_class_chat_list(p_class_key)
$$;
create function public.kmove_quest_class_chat_post(p_class_key text, p_body text) returns jsonb
language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_class_chat_post(p_class_key, p_body)
$$;
create function public.kmove_quest_settings_preview(p_scope_key text, p_next_config jsonb, p_raise_policy text default 'existing_included') returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.kmove_quest_settings_preview(p_scope_key, p_next_config, p_raise_policy)
$$;
create function public.kmove_quest_settings_apply(p_scope_key text, p_next_config jsonb, p_raise_policy text, p_expected_version integer) returns jsonb
language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_settings_apply(p_scope_key, p_next_config, p_raise_policy, p_expected_version)
$$;
create function public.kmove_quest_settings_history(p_scope_key text default 'global') returns jsonb
language sql stable security invoker set search_path = '' as $$
  select private.kmove_quest_settings_history(p_scope_key)
$$;

revoke all on function public.kmove_quest_state(text) from public, anon, authenticated;
revoke all on function public.kmove_quest_adopt_pet(text, text, text, boolean, boolean) from public, anon, authenticated;
revoke all on function public.kmove_quest_adopt_owl(text, boolean) from public, anon, authenticated;
revoke all on function public.kmove_quest_sync_reading(text, text, integer, text) from public, anon, authenticated;
revoke all on function public.kmove_quest_complete_library_mission(text, text, text, text, text, boolean, boolean) from public, anon, authenticated;
revoke all on function public.kmove_quest_reward_assignment(text, boolean) from public, anon, authenticated;
revoke all on function public.kmove_quest_reward_portfolio(text, integer, boolean, boolean) from public, anon, authenticated;
revoke all on function public.kmove_quest_shop_buy(text, integer) from public, anon, authenticated;
revoke all on function public.kmove_quest_save_layout(text, integer, jsonb) from public, anon, authenticated;
revoke all on function public.kmove_quest_apply_category(text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.kmove_quest_class_chat_list(text) from public, anon, authenticated;
revoke all on function public.kmove_quest_class_chat_post(text, text) from public, anon, authenticated;
revoke all on function public.kmove_quest_settings_preview(text, jsonb, text) from public, anon, authenticated;
revoke all on function public.kmove_quest_settings_apply(text, jsonb, text, integer) from public, anon, authenticated;
revoke all on function public.kmove_quest_settings_history(text) from public, anon, authenticated;

grant execute on function public.kmove_quest_state(text) to authenticated;
grant execute on function public.kmove_quest_adopt_pet(text, text, text, boolean, boolean) to authenticated;
grant execute on function public.kmove_quest_adopt_owl(text, boolean) to authenticated;
grant execute on function public.kmove_quest_sync_reading(text, text, integer, text) to authenticated;
grant execute on function public.kmove_quest_complete_library_mission(text, text, text, text, text, boolean, boolean) to authenticated;
grant execute on function public.kmove_quest_reward_assignment(text, boolean) to authenticated;
grant execute on function public.kmove_quest_reward_portfolio(text, integer, boolean, boolean) to authenticated;
grant execute on function public.kmove_quest_shop_buy(text, integer) to authenticated;
grant execute on function public.kmove_quest_save_layout(text, integer, jsonb) to authenticated;
grant execute on function public.kmove_quest_apply_category(text, text, text, boolean) to authenticated;
grant execute on function public.kmove_quest_class_chat_list(text) to authenticated;
grant execute on function public.kmove_quest_class_chat_post(text, text) to authenticated;
grant execute on function public.kmove_quest_settings_preview(text, jsonb, text) to authenticated;
grant execute on function public.kmove_quest_settings_apply(text, jsonb, text, integer) to authenticated;
grant execute on function public.kmove_quest_settings_history(text) to authenticated;

notify pgrst, 'reload schema';
