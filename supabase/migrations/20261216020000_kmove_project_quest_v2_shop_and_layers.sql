-- Non-destructive extension to Project Quest for v2.0 Phase 1 SHOP (6 items) and 4-layer room layouts.
-- Preserves all existing LMS tables, v1 legacy prop IDs, and locked bookshelf immutability guarantees.

create or replace function private.kmove_quest_shop_buy(
  p_item_id text,
  p_price integer
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  acct private.kmove_quest_accounts%rowtype;
  allowed_items text[] := array[
    -- v2.0 Phase 1 SHOP (6 items)
    'shop-mug', 'shop-plant', 'shop-nightstand', 'shop-pet-cushion', 'shop-sofa', 'shop-desktop',
    -- v1 legacy prop IDs preserved for backward compatibility
    'prop_desk_plant', 'prop_desk_lamp', 'prop_alarm_clock', 'prop_wood_mug', 'prop_mini_poster'
  ];
begin
  if not private.kmove_quest_actor_allowed(true) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if not (p_item_id = any(allowed_items)) or p_price < 0 then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;

  perform private.kmove_quest_ensure_account(actor);
  select * into acct from private.kmove_quest_accounts where owner_id = actor for update;

  if exists(
    select 1 from private.kmove_quest_inventory
    where owner_id = actor and item_id = p_item_id
  ) then
    raise exception 'quest_already_owned' using errcode = '23505';
  end if;

  if acct.points_balance < p_price then
    raise exception 'quest_insufficient_points' using errcode = '22023';
  end if;

  update private.kmove_quest_accounts
    set points_balance = points_balance - p_price
    where owner_id = actor;

  insert into private.kmove_quest_inventory (owner_id, item_id, source)
    values (actor, p_item_id, 'shop');

  insert into private.kmove_quest_reward_ledger (owner_id, reward_type, source_key, points_delta)
    values (actor, 'shop_purchase', p_item_id, -p_price)
    on conflict (owner_id, reward_type, source_key) do nothing;

  return private.kmove_quest_state(null);
end $$;

create or replace function private.kmove_quest_save_layout(
  p_room_id text,
  p_revision integer,
  p_placements jsonb
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  cur_rev integer;
  required_shelf text;
  has_shelf boolean := false;
  rec jsonb;
  layer_val integer;
begin
  if not private.kmove_quest_actor_allowed(true) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if p_room_id not in ('my_room', 'study_room') or jsonb_typeof(p_placements) <> 'array' then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;

  required_shelf := case when p_room_id = 'my_room' then 'base_bookshelf' else 'third_bookshelf' end;
  for rec in select value from jsonb_array_elements(p_placements) loop
    layer_val := coalesce((rec->>'layer')::int, 2);
    if (rec->>'itemId' = required_shelf or rec->>'itemId' = 'bookshelf-5tier') and layer_val = 2 then
      has_shelf := true;
    end if;
    if layer_val in (1, 2) then
      if coalesce((rec->>'x')::int, -1) < 0
         or coalesce((rec->>'y')::int, -1) < 0
         or coalesce((rec->>'x')::int, 0) + coalesce((rec->>'w')::int, 0) > 8
         or coalesce((rec->>'y')::int, 0) + coalesce((rec->>'h')::int, 0) > 8 then
        raise exception 'quest_out_of_bounds' using errcode = '22023';
      end if;
    end if;
  end loop;
  if not has_shelf then
    raise exception 'quest_bookshelf_required' using errcode = '42501';
  end if;

  select revision into cur_rev
  from private.kmove_quest_room_layout
  where owner_id = actor and room_id = p_room_id
  for update;

  if cur_rev is not null and cur_rev <> p_revision then
    raise exception 'quest_conflict' using errcode = '40001';
  end if;

  insert into private.kmove_quest_room_layout (owner_id, room_id, revision, placements)
    values (actor, p_room_id, coalesce(cur_rev, 0) + 1, p_placements)
    on conflict (owner_id, room_id) do update
      set revision = private.kmove_quest_room_layout.revision + 1,
          placements = excluded.placements,
          updated_at = now();

  return private.kmove_quest_state(null);
end $$;

notify pgrst, 'reload schema';
