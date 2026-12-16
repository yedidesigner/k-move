-- RPC 5: Complete Library Mission (idempotent: 1 reward + 1 book per account/source forever)
create or replace function private.kmove_quest_complete_library_mission(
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
  mission_reward_type text;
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
    mission_reward_type := 'resource_mission';
  else
    required_seconds := coalesce((cfg->>'glossary_read_seconds')::int, 25);
    reward_points := coalesce((cfg->>'glossary_points')::int, 10);
    mission_reward_type := 'glossary_mission';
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
      mission_reward_type,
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
