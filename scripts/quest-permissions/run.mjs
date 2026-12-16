// Local in-memory Postgres only. Use @electric-sql/pglite 0.6.3.
// Run npm install and npm test from scripts/quest-permissions.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const here = dirname(fileURLToPath(import.meta.url));
const baseMigration = join(here, "../../supabase/migrations/20261213190401_kmove_project_quest.sql");
const v1Migration = join(here, "../../supabase/migrations/20261215010000_kmove_project_quest_v1.sql");
const db = new PGlite("memory://");
const run = async (path) => {
  console.log(">>", path);
  await db.exec(readFileSync(path, "utf8"));
};
try {
  await run(join(here, "fixture.sql"));
  await run(baseMigration);
  await run(join(here, "verify.sql"));
  await run(v1Migration);
  await run(join(here, "../../supabase/migrations/20261217010000_kmove_quest_mission_fix.sql"));
  await run(join(here, "../../supabase/migrations/20261217030000_kmove_quest_settings_scope.sql"));
  await run(join(here, "verify-v1.sql"));
  console.log("Authorization & Quest v1 checks passed.");
} catch (e) {
  console.error(
    [e.message, e.code, e.hint, e.detail, e.position, e.where, e.internalQuery]
      .filter(Boolean)
      .join("\n"),
  );
  process.exitCode = 1;
} finally {
  await db.close();
}
