// Local in-memory Postgres only. Use @electric-sql/pglite 0.6.3.
// Run npm install and npm test from scripts/quest-permissions.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const here = dirname(fileURLToPath(import.meta.url));
const name = "20261213190401_kmove_project_quest.sql";
const path = join(here, "../../supabase/migrations", name);
const db = new PGlite("memory://");
const run = async (path) => {
  console.log(">>", path);
  await db.exec(readFileSync(path, "utf8"));
};
try {
  await run(join(here, "fixture.sql"));
  await run(path);
  await run(join(here, "verify.sql"));
  console.log("Authorization checks passed.");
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
