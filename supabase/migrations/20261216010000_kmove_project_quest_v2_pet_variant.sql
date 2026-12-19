-- Non-destructive extension to Project Quest v1 for v2 pet variant & growth level storage.
-- Existing LMS tables and adopted pet immutability guarantees remain intact.

alter table private.kmove_quest_accounts
  add column if not exists pet_variant text check (
    pet_variant is null
    or pet_variant in (
      'cat-calico', 'cat-tabby', 'cat-ginger',
      'dog-white', 'dog-golden',
      'hamster', 'gecko', 'rabbit', 'hedgehog'
    )
  ),
  add column if not exists pet_level integer not null default 1 check (pet_level in (1, 2, 3));

-- Extend immutability trigger so pet_variant cannot be altered after adoption.
create or replace function private.kmove_quest_guard_immutability() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  space_id text;
begin
  if old.pet_adopted_at is not null then
    if new.pet_adopted_at is distinct from old.pet_adopted_at
       or new.pet_species is distinct from old.pet_species
       or new.pet_variant is distinct from old.pet_variant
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

-- Expose petVariant and petLevel in kmove_quest_state payload.
create or replace function private.kmove_quest_state(p_class_key text default null) returns jsonb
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
      'petVariant', acct.pet_variant,
      'petLevel', acct.pet_level,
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

-- Drop legacy 5-arg overload before creating backward-compatible 6-arg adopt_pet RPC.
drop function if exists public.kmove_quest_adopt_pet(text, text, text, boolean, boolean);
drop function if exists private.kmove_quest_adopt_pet(text, text, text, boolean, boolean);

create or replace function private.kmove_quest_adopt_pet(
  p_avatar_style text,
  p_species text,
  p_name text,
  p_pledged boolean,
  p_defer boolean default false,
  p_variant text default null
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  acct private.kmove_quest_accounts%rowtype;
  clean_name text := btrim(coalesce(p_name, ''));
  resolved_variant text;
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
    resolved_variant := coalesce(
      nullif(btrim(coalesce(p_variant, '')), ''),
      case
        when p_species = 'cat' then 'cat-ginger'
        when p_species = 'dog' then 'dog-golden'
        else p_species
      end
    );
    if (p_species = 'cat' and resolved_variant not in ('cat-calico', 'cat-tabby', 'cat-ginger'))
       or (p_species = 'dog' and resolved_variant not in ('dog-white', 'dog-golden'))
       or (p_species not in ('cat', 'dog') and resolved_variant <> p_species) then
      raise exception 'quest_invalid' using errcode = '22023';
    end if;
    update private.kmove_quest_accounts
      set avatar_style = p_avatar_style,
          onboarding_completed = true,
          pet_deferred = false,
          pet_species = p_species,
          pet_variant = resolved_variant,
          pet_level = 1,
          pet_name = clean_name,
          pet_adopted_at = now()
      where owner_id = actor;
  end if;

  return private.kmove_quest_state(null);
end $$;

create or replace function public.kmove_quest_adopt_pet(
  p_avatar_style text, p_species text, p_name text, p_pledged boolean,
  p_defer boolean default false, p_variant text default null
) returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.kmove_quest_adopt_pet(p_avatar_style, p_species, p_name, p_pledged, p_defer, p_variant)
$$;

revoke all on function private.kmove_quest_adopt_pet(text, text, text, boolean, boolean, text) from public, anon, authenticated;
revoke all on function public.kmove_quest_adopt_pet(text, text, text, boolean, boolean, text) from public, anon, authenticated;
grant execute on function private.kmove_quest_adopt_pet(text, text, text, boolean, boolean, text) to authenticated;
grant execute on function public.kmove_quest_adopt_pet(text, text, text, boolean, boolean, text) to authenticated;

notify pgrst, 'reload schema';
