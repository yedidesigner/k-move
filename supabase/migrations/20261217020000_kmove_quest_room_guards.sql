-- Validate V2 prices, ownership and room shape in the same transaction as each write.
create or replace function private.kmove_quest_shop_buy(
  p_item_id text,
  p_price integer
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  acct private.kmove_quest_accounts%rowtype;
  expected_price integer := case p_item_id
    when 'shop-mug' then 30 when 'shop-plant' then 80 when 'shop-nightstand' then 120
    when 'shop-pet-cushion' then 150 when 'shop-sofa' then 250 when 'shop-desktop' then 400
    when 'prop_desk_plant' then 40 when 'prop_desk_lamp' then 60 when 'prop_alarm_clock' then 50
    when 'prop_wood_mug' then 30 when 'prop_mini_poster' then 45
  end;
begin
  if not private.kmove_quest_actor_allowed(true) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if expected_price is null or p_price is distinct from expected_price then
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
  prev jsonb;
  obj jsonb;
  item text;
  host text;
  slot text;
  layer_no integer;
  angle integer;
  w integer;
  h integer;
  xx integer;
  yy integer;
  occupied integer[] := '{}';
  cell integer;
  shelves constant text[] := array['base_bookshelf','bookshelf-5tier','second_bookshelf','third_bookshelf'];
begin
  if not private.kmove_quest_actor_allowed(true) then
    raise exception 'quest_forbidden' using errcode = '42501';
  end if;
  if p_room_id is null or p_room_id not in ('my_room','study_room')
     or jsonb_typeof(p_placements) is distinct from 'array' then
    raise exception 'quest_invalid' using errcode = '22023';
  end if;
  perform private.kmove_quest_ensure_account(actor);
  select revision, placements into cur_rev, prev from private.kmove_quest_room_layout
    where owner_id = actor and room_id = p_room_id for update;
  if not found or (p_room_id = 'study_room' and not exists (
    select 1 from private.kmove_quest_accounts where owner_id = actor and study_room_unlocked_at is not null
  )) then
    raise exception 'quest_room_locked' using errcode = '42501';
  end if;
  if p_revision is distinct from cur_rev then
    raise exception 'quest_conflict' using errcode = '40001';
  end if;
  if not exists (
    select from jsonb_array_elements(p_placements) n
    where n->>'itemId' in ('bookshelf-5tier', case when p_room_id = 'my_room' then 'base_bookshelf' else 'third_bookshelf' end)
  ) or exists (
    select from jsonb_array_elements(prev) old_item
    where old_item->>'itemId' = any(shelves) and not exists (
      select from jsonb_array_elements(p_placements) n
      where n->>'id' = old_item->>'id' and n->>'itemId' = old_item->>'itemId'
    )
  ) then
    raise exception 'quest_bookshelf_required' using errcode = '42501';
  end if;
  if exists (select from jsonb_array_elements(p_placements) n group by n->>'id' having count(*) > 1)
    or exists (select from jsonb_array_elements(p_placements) n group by n->>'itemId' having count(*) > 1)
    or exists (select from jsonb_array_elements(p_placements) n where n->>'layer' = '3'
       group by n->>'hostPlacementId', n->>'slotId' having count(*) > 1) then
    raise exception 'quest_duplicate_placement' using errcode = '22023';
  end if;
  for obj in select value from jsonb_array_elements(p_placements) loop
    item := obj->>'itemId';
    if nullif(btrim(obj->>'id'),'') is null or item is null or
       exists (select from unnest(array['x','y','w','h','rotation','layer']) k
        where (k in ('x','y','w','h') or obj ? k) and jsonb_typeof(obj->k) is distinct from 'number') then
      raise exception 'quest_invalid' using errcode = '22023';
    end if;
    if not (p_room_id = 'my_room' and item in ('base_bookshelf','bed-basic','desk-basic-set'))
      and not exists (select from private.kmove_quest_inventory where owner_id = actor and item_id = item)
      and not exists (select from jsonb_array_elements(prev) n where n->>'itemId' = item) then
      raise exception 'quest_not_owned' using errcode = '42501';
    end if;
    layer_no := coalesce((obj->>'layer')::int,2);
    angle := coalesce((obj->>'rotation')::int,0);
    w := (obj->>'w')::int;
    h := (obj->>'h')::int;
    xx := (obj->>'x')::int;
    yy := (obj->>'y')::int;
    if angle not in (0,90,180,270) or layer_no not in (1,2,3) or
       xx < 0 or yy < 0 or w < 1 or h < 1 or xx+w > 8 or yy+h > 8 then
      raise exception 'quest_out_of_bounds' using errcode = '22023';
    end if;
    if layer_no = 3 then
      select n->>'itemId' into host from jsonb_array_elements(p_placements) n
        where n->>'id' = obj->>'hostPlacementId' and coalesce(n->>'layer','2') = '2';
      slot := obj->>'slotId';
      if host is null or slot is null or w<>1 or h<>1 or not (
        (host in ('desk-basic-set','kit_premium_desk','kit-desk-premium-set') and
          ((slot='center-l' and item='shop-desktop') or (slot in ('left-s','right-s') and item<>'shop-desktop')))
        or (host='shop-nightstand' and slot='top-s' and item<>'shop-desktop')
      ) or item not in ('shop-desktop','shop-mug','kit_reading_note','kit_toggle_lamp','prop_desk_lamp','prop_alarm_clock','prop_wood_mug') then
        raise exception 'quest_slot' using errcode = '22023';
      end if;
      continue;
    end if;
    if layer_no <> 2 or item in ('shop-desktop','shop-mug','kit_reading_note','kit_toggle_lamp')
       or (case when angle in (90,270) then array[h,w] else array[w,h] end) <>
          (case when item = any(shelves) or item in ('desk-basic-set','shop-sofa','kit_premium_desk') then array[2,1]
                when item='bed-basic' then array[2,3] else array[1,1] end) then
      raise exception 'quest_footprint' using errcode = '22023';
    end if;
    for i in xx..xx+w-1 loop
      for j in yy..yy+h-1 loop
        cell := i+8*j;
        if cell = any(occupied) then raise exception 'quest_overlap' using errcode = '22023'; end if;
        occupied := array_append(occupied,cell);
      end loop;
    end loop;
  end loop;
  update private.kmove_quest_room_layout set placements=p_placements, revision=cur_rev+1, updated_at=now()
    where owner_id=actor and room_id=p_room_id;
  return private.kmove_quest_state(null);
end $$;
