import { seedLocalDatabase } from "./tutoring-db-fixture.mjs";
// Run with Node.js and npm. Only the disposable test runtime uses PGlite.
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("../", import.meta.url);
const readSql = (path) => readFile(new URL(path, root), "utf8");
const migrationDir = "supabase/migrations/";
const scratch = await mkdtemp(join(tmpdir(), "kmove-tutoring-postgres-"));

let db;
try {
  execFileSync(
    "npm",
    [
      "install",
      "--prefix",
      scratch,
      "--cache",
      join(scratch, "cache"),
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--no-package-lock",
      "--no-save",
      "@electric-sql/pglite@0.6.1",
    ],
    { cwd: scratch, stdio: "inherit" },
  );
  const requireLocal = createRequire(join(scratch, "local-test.cjs"));
  const { PGlite } = requireLocal("@electric-sql/pglite");
  const { pgcrypto } = requireLocal("@electric-sql/pglite/contrib/pgcrypto");
  db = new PGlite({ extensions: { pgcrypto } });
  await seedLocalDatabase(db);
  await db.exec(await readSql(migrationDir + "20261202140000_kmove_tutoring_availability.sql"));
  await db.exec(
    await readSql(migrationDir + "20261203120000_kmove_tutoring_calendar_exceptions.sql"),
  );
  const contract = await readSql("supabase/tests/tutoring_availability.sql");
  await db.exec(contract);
  await db.exec(contract); // Reusing the instance checks that the fixture transaction rolled back.
  await db.exec(`
    DO $fixture$
    DECLARE actor text; uid uuid;
    BEGIN
      FOREACH actor IN ARRAY ARRAY['inactive','regular','legacy','수강생T'] LOOP
        SELECT id INTO STRICT uid FROM public.kmove_profiles WHERE username=actor;
        IF actor IN ('legacy','수강생T') THEN
          UPDATE auth.users SET encrypted_password=NULL WHERE id=uid;
        END IF;
        PERFORM set_config('request.jwt.claim.sub',uid::text,true);
        SET LOCAL ROLE authenticated;
        IF public.kmove_tutoring_role() IS DISTINCT FROM 'ineligible' THEN
          RAISE EXCEPTION 'Unexpected eligibility for fixture %', actor;
        END IF;
        RESET ROLE;
      END LOOP;
    END;
    $fixture$;
  `);
  console.log("Tutoring availability SQL passed twice, including rollback and eligibility checks.");
} finally {
  try {
    await db?.close();
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
