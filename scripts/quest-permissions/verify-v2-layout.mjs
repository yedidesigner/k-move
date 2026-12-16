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

  await db.exec("SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub',public.fixture_id(1)::text,false);");
  const read = async () => {
    const result = await db.query("SELECT public.kmove_quest_state(null) AS state");
    return result.rows[0].state.layouts.my_room;
  };
  const save = (revision, items) => db.query(
    "SELECT public.kmove_quest_save_layout('my_room',$1,$2::jsonb)",
    [revision, JSON.stringify(items)],
  );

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
} finally {
  await db.close();
}
