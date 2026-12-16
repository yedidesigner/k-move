// Run independently of verify-v1.sql against a new in-memory database and synthetic students.
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const db = new PGlite("memory://");
const run = (file) => db.exec(readFileSync(new URL(file, import.meta.url), "utf8"));
try {
  await run("fixture.sql");
  await run("../../supabase/migrations/20261213190401_kmove_project_quest.sql");
  await run("../../supabase/migrations/20261215010000_kmove_project_quest_v1.sql");
  await run("../../supabase/migrations/20261216010000_kmove_project_quest_v2_pet_variant.sql");
  await run("../../supabase/migrations/20261216020000_kmove_project_quest_v2_shop_and_layers.sql");
  await run("../../supabase/migrations/20261217010000_kmove_quest_mission_fix.sql");
  await run("../../supabase/migrations/20261217020000_kmove_quest_room_guards.sql");

  await run("../../supabase/migrations/20261217030000_kmove_quest_settings_scope.sql");
  await db.exec(
    "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub',public.fixture_id(16)::text,false);",
  );
  const history = async (key) =>
    (await db.query("SELECT public.kmove_quest_settings_history($1) AS settings", [key])).rows[0]
      .settings;
  const before = await history("global");
  const apply = (key, config) =>
    db.query("SELECT public.kmove_quest_settings_apply($1,$2::jsonb,'new_only',1)", [
      key,
      JSON.stringify(config),
    ]);
  await assert.rejects(apply("kmove-default", before.config), /quest_class_scope_not_supported/);
  await assert.rejects(
    apply("global", { ...before.config, bookshelf_rows: 0 }),
    /quest_invalid_settings_value/,
  );
  assert.deepEqual(await history("global"), before);
  assert.equal((await history("kmove-default")).history.length, 0);
  await apply("global", before.config);
  await assert.rejects(apply("global", before.config), /quest_conflict/);
  assert.equal((await history("global")).version, 2);
  console.log("Scope, config, rollback and stale settings checks passed.");

  await db.exec(
    "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub',public.fixture_id(1)::text,false);",
  );
  const read = async () => {
    const result = await db.query("SELECT public.kmove_quest_state(null) AS state");
    return result.rows[0].state.layouts.my_room;
  };
  const save = (revision, items) =>
    db.query("SELECT public.kmove_quest_save_layout('my_room',$1,$2::jsonb)", [
      revision,
      JSON.stringify(items),
    ]);

  const seed = await read();
  const shelf = { ...seed.placements[0], layer: 2, x: 2 };
  await save(seed.revision, [
    shelf,
    { id: "bed-basic", itemId: "bed-basic", x: 5, y: 0, w: 2, h: 3, layer: 2 },
    { id: "desk-basic-set", itemId: "desk-basic-set", x: 0, y: 4, w: 2, h: 1, layer: 2 },
  ]);
  const room = await read();
  assert.equal(room.placements.length, 3);
  await save(room.revision, [shelf]);
  assert.deepEqual((await read()).placements, [shelf]);
  await assert.rejects(save(room.revision, [shelf]), /quest_conflict/);
  await assert.rejects(save(room.revision + 1, []), /quest_bookshelf_required/);
  assert.deepEqual((await read()).placements, [shelf]);
  await db.exec("SELECT set_config('request.jwt.claim.sub',public.fixture_id(2)::text,false)");
  assert.deepEqual((await read()).placements, seed.placements);
  console.log("Quest v2 layout persistence, revision, required shelf and owner isolation passed.");
  const state = async () =>
    (await db.query("select public.kmove_quest_state(null) as state")).rows[0].state;
  const selectUser = (id) =>
    db.query("select set_config('request.jwt.claim.sub',public.fixture_id($1)::text,false)", [id]);
  const buy = (item, price) => db.query("select public.kmove_quest_shop_buy($1,$2)", [item, price]);
  const grant = () =>
    db.query("select public.kmove_quest_reward_assignment('task-1',true) as reward");
  for (let i = 1; i <= 15; i++) {
    await selectUser(i);
    assert.equal((await state()).account.pointsBalance, 0);
    assert.equal((await grant()).rows[0].reward.pointsAwarded, 50);
    assert.equal((await grant()).rows[0].reward.pointsAwarded, 0);
    assert.equal((await state()).account.pointsBalance, 50);
    assert.equal((await read()).revision, i === 1 ? 3 : 1);
  }
  for (const id of [17, 18, 19, 20, 21, 22, 23, 24]) {
    await selectUser(id);
    await assert.rejects(grant(), /quest_forbidden/);
  }
  await selectUser(2);
  for (const bad of [0, null, 1, 31]) await assert.rejects(buy("shop-mug", bad), /quest_invalid/);
  await assert.rejects(buy("shop-sofa", 250), /quest_insufficient_points/);
  await buy("shop-mug", 30);
  await assert.rejects(buy("shop-mug", 30), /quest_already_owned/);
  const afterBuy = await state();
  assert.equal(afterBuy.account.pointsBalance, 20);
  assert.equal(afterBuy.inventory.filter((i) => i.itemId === "shop-mug").length, 1);
  const desk = { id: "desk", itemId: "desk-basic-set", x: 4, y: 0, w: 2, h: 1, layer: 2 };
  const mug = {
    id: "mug",
    itemId: "shop-mug",
    layer: 3,
    x: 4,
    y: 0,
    w: 1,
    h: 1,
    hostPlacementId: "desk",
    slotId: "left-s",
  };
  await assert.rejects(
    db.query("select public.kmove_quest_save_layout('study_room',1,'[]')"),
    /quest_room_locked/,
  );
  for (const [obj, problem] of [
    [{ ...desk, x: 3 }, /quest_overlap/],
    [{ ...desk, x: 7 }, /quest_out_of_bounds/],
    [{ ...desk, id: shelf.id }, /quest_duplicate_placement/],
    [{ ...desk, rotation: 90 }, /quest_footprint/],
    [{ ...desk, w: 0 }, /quest_out_of_bounds/],
    [{ ...desk, itemId: "shop-sofa" }, /quest_not_owned/],
    [mug, /quest_slot/],
    [{ ...mug, layer: 2 }, /quest_footprint/],
  ])
    await assert.rejects(save(1, [shelf, obj]), problem);
  await assert.rejects(save(1, [shelf, desk, { ...mug, slotId: "center-l" }]), /quest_slot/);
  await assert.rejects(save(null, [shelf]), /quest_conflict/);
  assert.deepEqual(await read(), seed);
  await save(1, [shelf, desk, mug]);
  assert.deepEqual((await read()).placements, [shelf, desk, mug]);
  await selectUser(3);
  assert.deepEqual(await read(), seed);
  assert.equal(
    (await state()).inventory.some((i) => i.itemId === "shop-mug"),
    false,
  );
  console.log("15 students, ineligible accounts, purchase integrity, slots and rollback passed.");
} finally {
  await db.close();
}
