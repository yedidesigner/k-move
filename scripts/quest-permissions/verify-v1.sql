-- Phase 1 PROJECT QUEST v1 verification suite (8 QA scenarios + security guards).
-- Runs inside a rolled-back transaction in isolated local PGlite/Postgres.
BEGIN;

CREATE FUNCTION public.assert_v1(ok boolean, label text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS NOT TRUE THEN
    RAISE EXCEPTION 'Quest v1 assertion failed: %', label;
  END IF;
END $$;

-- 0. Verify no direct privileges on any new private.kmove_quest_* tables
SET LOCAL ROLE authenticated;
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'private.kmove_quest_accounts',
    'private.kmove_quest_reward_ledger',
    'private.kmove_quest_reading_progress',
    'private.kmove_quest_books',
    'private.kmove_quest_content_meta',
    'private.kmove_quest_inventory',
    'private.kmove_quest_room_layout',
    'private.kmove_quest_class_messages',
    'private.kmove_quest_class_memberships',
    'private.kmove_quest_settings',
    'private.kmove_quest_settings_log'
  ] LOOP
    PERFORM public.assert_v1(
      NOT has_table_privilege(current_user, tbl, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE'),
      'No direct privilege on ' || tbl
    );
  END LOOP;
END $$;

-- QA #1 & #2: Cross-device reading continuation (40s + 20s = 60s) & concurrent duplicate submit = 1 reward
DO $$
DECLARE
  r jsonb;
  m1 jsonb;
  m2 jsonb;
  st jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(1)::text, true);

  -- Mobile reads 40s
  r := public.kmove_quest_sync_reading('guide', 'ux-ui-foundations', 40, 'mobile-1');
  PERFORM public.assert_v1((r->>'activeSeconds')::int = 40, 'QA1: mobile 40s synced');

  -- Cannot complete before 60s
  BEGIN
    PERFORM public.kmove_quest_complete_library_mission('guide', 'ux-ui-foundations', 'UX·UI 기초', 'ux_ui', '핵심 문장', true, true);
    RAISE EXCEPTION 'Expected insufficient reading time';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  -- Simulate mobile session ended 25s ago so laptop continuation adds 20s cleanly
  RESET ROLE;
  UPDATE private.kmove_quest_reading_progress
    SET last_heartbeat_at = clock_timestamp() - interval '25 seconds'
    WHERE owner_id = public.fixture_id(1) AND content_key = 'ux-ui-foundations';
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(1)::text, true);

  r := public.kmove_quest_sync_reading('guide', 'ux-ui-foundations', 20, 'laptop-1');
  PERFORM public.assert_v1((r->>'activeSeconds')::int = 60, 'QA1: laptop +20s reaches 60s');

  -- QA2: Simultaneous duplicate submission from PC & mobile grants exactly once
  m1 := public.kmove_quest_complete_library_mission('guide', 'ux-ui-foundations', 'UX·UI 기초', 'ux_ui', '핵심 문장', true, true);
  m2 := public.kmove_quest_complete_library_mission('guide', 'ux-ui-foundations', 'UX·UI 기초', 'ux_ui', '핵심 문장', true, true);
  PERFORM public.assert_v1((m1->>'granted')::boolean = true AND (m1->>'pointsAwarded')::int = 30, 'QA1/2: first completion grants 30P');
  PERFORM public.assert_v1((m2->>'granted')::boolean = false AND (m2->>'duplicate')::boolean = true, 'QA2: second completion is deduplicated');

  st := public.kmove_quest_state(null);
  PERFORM public.assert_v1((st#>>'{account,pointsBalance}')::int = 30, 'QA1/2: balance is 30P');
  PERFORM public.assert_v1((st#>>'{account,booksCount}')::int = 1, 'QA1/2: books count is 1');
END $$;

-- QA #3: Category-only apply updates cover color immediately, hide switches to substitute cover without losing count
DO $$
DECLARE
  st jsonb;
  book jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(16)::text, true); -- instructor
  PERFORM public.kmove_quest_apply_category('guide', 'ux-ui-foundations', 'design_theory', false);

  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(1)::text, true);
  st := public.kmove_quest_state(null);
  book := st#>'{books,0}';
  PERFORM public.assert_v1(book->>'categoryKey' = 'design_theory', 'QA3: cover color updated via category-only');
  PERFORM public.assert_v1((book->>'substituteCover')::boolean = false, 'QA3: visible before hide');

  -- Hide content
  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(16)::text, true);
  PERFORM public.kmove_quest_apply_category('guide', 'ux-ui-foundations', 'design_theory', true);

  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(1)::text, true);
  st := public.kmove_quest_state(null);
  book := st#>'{books,0}';
  PERFORM public.assert_v1((book->>'substituteCover')::boolean = true, 'QA3: hidden item shows substitute cover');
  PERFORM public.assert_v1((st#>>'{account,booksCount}')::int = 1, 'QA3: owned book count preserved');
END $$;

-- QA #4 & Pet/Owl immutability: 29->30 (no floor space -> paged), 59->60 (study room + kit + owl), 60->61 (study shelf 3 slot 1)
DO $$
DECLARE
  i int;
  res jsonb;
  st jsonb;
  book61 jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(2)::text, true);

  -- Pet adoption requires pledge & is immutable afterwards
  BEGIN
    PERFORM public.kmove_quest_adopt_pet('bob', 'cat', '모찌', false, false);
    RAISE EXCEPTION 'Expected pledge required';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  PERFORM public.kmove_quest_adopt_pet('bob', 'cat', '모찌', true, false);
  BEGIN
    PERFORM public.kmove_quest_adopt_pet('bob', 'dog', '초코', true, false);
    RAISE EXCEPTION 'Expected pet immutable';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  FOR i IN 1..29 LOOP
    PERFORM public.kmove_quest_sync_reading('glossary', 'term-' || i::text, 30, 'dev-1');
    PERFORM public.kmove_quest_complete_library_mission('glossary', 'term-' || i::text, '용어 ' || i::text, 'ux_ui', '문장 ' || i::text, true, false);
  END LOOP;

  -- 30th book with NO free floor space -> auto paged mode
  PERFORM public.kmove_quest_sync_reading('glossary', 'term-30', 30, 'dev-1');
  res := public.kmove_quest_complete_library_mission('glossary', 'term-30', '용어 30', 'ux_ui', '문장 30', true, false);
  PERFORM public.assert_v1((res->>'booksCount')::int = 30, 'QA4: 30th book recorded');
  st := public.kmove_quest_state(null);
  PERFORM public.assert_v1(st#>>'{account,secondShelfMode}' = 'paged', 'QA4: full floor switches 2nd shelf to paged mode');

  FOR i IN 31..59 LOOP
    PERFORM public.kmove_quest_sync_reading('glossary', 'term-' || i::text, 30, 'dev-1');
    PERFORM public.kmove_quest_complete_library_mission('glossary', 'term-' || i::text, '용어 ' || i::text, 'ai_core', '문장 ' || i::text, true, true);
  END LOOP;

  -- 60th book -> study room + reading king kit + owl voucher
  PERFORM public.kmove_quest_sync_reading('glossary', 'term-60', 30, 'dev-1');
  res := public.kmove_quest_complete_library_mission('glossary', 'term-60', '용어 60', 'ai_core', '문장 60', true, true);
  st := public.kmove_quest_state(null);
  PERFORM public.assert_v1(st#>>'{account,studyRoomUnlockedAt}' IS NOT NULL, 'QA4: study room unlocked at 60');
  PERFORM public.assert_v1(st#>>'{account,readingKingKitGrantedAt}' IS NOT NULL, 'QA4: kit granted at 60');
  PERFORM public.assert_v1(st#>>'{account,owlVoucherGrantedAt}' IS NOT NULL, 'QA4: owl voucher granted at 60');

  -- Adopt owl as second pet (first pet '모찌' preserved!)
  st := public.kmove_quest_adopt_owl('부엉이', true);
  PERFORM public.assert_v1(st#>>'{account,petName}' = '모찌', 'Owl adoption preserves first pet');
  PERFORM public.assert_v1(st#>>'{account,owlName}' = '부엉이' AND st#>>'{account,owlRoom}' = 'study_room', 'Owl placed in study_room');

  -- 61st book -> Study Room, Shelf 3, Slot 1
  PERFORM public.kmove_quest_sync_reading('glossary', 'term-61', 30, 'dev-1');
  res := public.kmove_quest_complete_library_mission('glossary', 'term-61', '용어 61', 'vibe_coding', '문장 61', true, true);
  PERFORM public.assert_v1(
    (res->>'roomId') = 'study_room' AND (res->>'shelfNumber')::int = 3 AND (res->>'slotIndex')::int = 1,
    'QA4: 61st book placed in study_room shelf 3 slot 1'
  );
END $$;

-- QA #6: Portfolio progress 20% -> 55% -> 40% -> 55% (only 100P granted once at 55% with deliverable)
DO $$
DECLARE
  r jsonb;
  st jsonb;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(3)::text, true);

  -- Bare progress without deliverable -> 0P
  r := public.kmove_quest_reward_portfolio('portfolio-3', 55, false, false);
  PERFORM public.assert_v1((r->>'pointsAwarded')::int = 0, 'QA6: no reward without deliverable');

  -- 20% with deliverable -> 0P
  r := public.kmove_quest_reward_portfolio('portfolio-3', 20, true, false);
  PERFORM public.assert_v1((r->>'pointsAwarded')::int = 0, 'QA6: 20% yields 0P');

  -- Jump to 55% -> 25% + 50% aggregated = 100P
  r := public.kmove_quest_reward_portfolio('portfolio-3', 55, true, false);
  PERFORM public.assert_v1((r->>'pointsAwarded')::int = 100, 'QA6: jump to 55% awards 100P');

  -- Drop to 40% -> no clawback
  r := public.kmove_quest_reward_portfolio('portfolio-3', 40, true, false);
  PERFORM public.assert_v1((r->>'pointsAwarded')::int = 0, 'QA6: drop to 40% grants 0P');
  st := public.kmove_quest_state(null);
  PERFORM public.assert_v1((st#>>'{account,pointsBalance}')::int = 100, 'QA6: balance still 100P');

  -- Re-rise to 55% -> no duplicate
  r := public.kmove_quest_reward_portfolio('portfolio-3', 55, true, false);
  PERFORM public.assert_v1((r->>'pointsAwarded')::int = 0, 'QA6: re-rise to 55% grants 0P');

  -- Shop purchase & base bookshelf protection
  r := public.kmove_quest_shop_buy('prop_desk_plant', 40);
  PERFORM public.assert_v1((r->>'pointsBalance')::int = 60, 'Shop purchase deducts 40P');
  BEGIN
    PERFORM public.kmove_quest_shop_buy('prop_desk_plant', 40);
    RAISE EXCEPTION 'Expected duplicate purchase blocked';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  -- Removing base_bookshelf must fail
  BEGIN
    PERFORM public.kmove_quest_save_layout('my_room', 1, '[]'::jsonb);
    RAISE EXCEPTION 'Expected base_bookshelf protection';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
END $$;

-- QA #7: Space threshold relaxation (300->200) & tightening (300->500) with grandfathering
DO $$
DECLARE
  cfg jsonb;
  next_cfg jsonb;
  prev jsonb;
  applied jsonb;
  st4 jsonb;
  st5 jsonb;
  st6 jsonb;
BEGIN
  -- Seed accounts 4 (250 books), 5 (350 books, already unlocked space_300), 6 (150 books)
  RESET ROLE;
  INSERT INTO private.kmove_quest_accounts (owner_id, books_count, unlocked_spaces)
  VALUES
    (public.fixture_id(4), 250, '["space_120"]'::jsonb),
    (public.fixture_id(5), 350, '["space_120","space_300"]'::jsonb),
    (public.fixture_id(6), 150, '["space_120"]'::jsonb)
  ON CONFLICT (owner_id) DO UPDATE
    SET books_count = excluded.books_count, unlocked_spaces = excluded.unlocked_spaces;

  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(16)::text, true);

  cfg := (public.kmove_quest_settings_history('global'))->'config';

  -- Relax space_300: 300 -> 200
  next_cfg := jsonb_set(cfg, '{future_spaces,1,threshold}', '200'::jsonb);
  prev := public.kmove_quest_settings_preview('global', next_cfg, 'existing_included');
  PERFORM public.assert_v1((prev->>'relaxedGrantCount')::int >= 1, 'QA7: preview counts 250-book user');

  applied := public.kmove_quest_settings_apply('global', next_cfg, 'existing_included', 1);
  PERFORM public.assert_v1((applied->>'version')::int = 2, 'QA7: settings version incremented');

  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(4)::text, true);
  st4 := public.kmove_quest_state(null);
  PERFORM public.assert_v1((st4#>'{account,unlockedSpaces}') ? 'space_300', 'QA7: 250-book student immediately unlocked space_300');

  -- Tighten space_300: 200 -> 500 with 'new_only'
  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(16)::text, true);
  next_cfg := jsonb_set(next_cfg, '{future_spaces,1,threshold}', '500'::jsonb);
  applied := public.kmove_quest_settings_apply('global', next_cfg, 'new_only', 2);

  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(5)::text, true);
  st5 := public.kmove_quest_state(null);
  PERFORM public.assert_v1((st5#>'{account,unlockedSpaces}') ? 'space_300', 'QA7: 350-book student retains vested space_300');

  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(6)::text, true);
  st6 := public.kmove_quest_state(null);
  PERFORM public.assert_v1((st6#>>'{account,grandfatheredTargets,space_300}')::int = 200, 'QA7: 150-book student keeps prior target under new_only');
END $$;

-- QA #8: Cohort graduation & re-enrollment isolation (books kept, Cohort 1 chat isolated from Cohort 2)
DO $$
DECLARE
  msgs jsonb;
BEGIN
  RESET ROLE;
  INSERT INTO private.kmove_quest_class_memberships (owner_id, class_key, class_kind, status, completed_at)
  VALUES
    (public.fixture_id(1), 'cohort-1', 'cohort', 'completed', now() - interval '120 days'),
    (public.fixture_id(1), 'cohort-2', 'cohort', 'active', null),
    (public.fixture_id(7), 'cohort-1', 'cohort', 'active', null),
    (public.fixture_id(8), 'tutoring-8', 'tutoring', 'active', null)
  ON CONFLICT (owner_id, class_key) DO NOTHING;

  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(7)::text, true);
  PERFORM public.kmove_quest_class_chat_post('cohort-1', '1기 공지');

  -- Student 1 (now in cohort-2, completed cohort-1) cannot read cohort-1 chat, only cohort-2
  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(1)::text, true);
  BEGIN
    PERFORM public.kmove_quest_class_chat_list('cohort-1');
    RAISE EXCEPTION 'Expected cohort-1 chat isolated';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  msgs := public.kmove_quest_class_chat_list('cohort-2');
  PERFORM public.assert_v1(jsonb_array_length(msgs) = 0, 'QA8: cohort-2 chat is clean and isolated');

  -- Tutoring student cannot access group chat
  PERFORM set_config('request.jwt.claim.sub', public.fixture_id(8)::text, true);
  BEGIN
    PERFORM public.kmove_quest_class_chat_list('tutoring-8');
    RAISE EXCEPTION 'Expected tutoring group chat blocked';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

RESET ROLE;
ROLLBACK;
