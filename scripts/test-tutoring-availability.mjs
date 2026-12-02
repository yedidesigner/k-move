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

// These legacy SQL files also contain unrelated migrations and backfills. Load
// their actual classroom schema and eligibility helpers without running those.
function section(sql, start, end) {
  const from = sql.indexOf(start);
  const to = sql.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`Missing SQL fixture boundary: ${start} … ${end}`);
  return sql.slice(from, to);
}

async function seedLocalDatabase(db) {
  await db.exec(`
    CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE SCHEMA private;
    CREATE SCHEMA extensions;
    CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, encrypted_password text);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE SQL STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    GRANT USAGE ON SCHEMA private TO authenticated;
    CREATE TABLE public.kmove_profiles(id uuid PRIMARY KEY, role text, username text);
    CREATE TABLE public.kmove_enrollments(user_id uuid PRIMARY KEY, student_type text, status text);
  `);
  const base = await readSql("docs/supabase-setup.sql");
  const foundation = await readSql(migrationDir + "20261202133235_kmove_classroom_foundation.sql");
  const pin = await readSql(
    migrationDir + "20261130081234_kmove_tutoring_direct_temporary_pin.sql",
  );
  await db.exec(
    section(
      foundation,
      "CREATE TABLE public.kmove_classroom_accounts",
      "CREATE TABLE public.kmove_class_lessons",
    ),
  );
  await db.exec(
    section(
      base,
      "create or replace function private.is_kmove_instructor",
      "create or replace function private.handle_kmove_user",
    ),
  );
  await db.exec(
    section(
      foundation,
      "CREATE FUNCTION private.kmove_classroom_needs_pin",
      "CREATE FUNCTION private.kmove_classroom_same_scope",
    ),
  );
  await db.exec(
    section(
      pin,
      "CREATE OR REPLACE FUNCTION private.kmove_tutoring_needs_pin",
      "-- Existing invited students",
    ),
  );
  await db.exec(`
    INSERT INTO public.kmove_profiles(id, role, username)
      SELECT gen_random_uuid(), role, username FROM (VALUES
        ('instructor','teacher'), ('student','수강생K'), ('student','수강생T'),
        ('student','수강생C'), ('student','legacy'), ('student','inactive'), ('student','regular')
      ) p(role,username);
    INSERT INTO auth.users
      SELECT id, extensions.crypt('fixture-only',extensions.gen_salt('bf',4)) FROM public.kmove_profiles;
    INSERT INTO public.kmove_enrollments
      SELECT id, CASE WHEN username='regular' THEN 'regular' ELSE 'private' END,
                 CASE WHEN username='inactive' THEN 'completed' ELSE 'active' END
      FROM public.kmove_profiles WHERE username IN ('legacy','inactive','regular');
    INSERT INTO public.kmove_classroom_accounts(user_id,enabled)
      SELECT id, true FROM public.kmove_profiles WHERE username LIKE '수강생%';
    UPDATE private.kmove_classroom_settings SET enabled=true;
    INSERT INTO public.kmove_classrooms(slug,title,kind,created_by)
      SELECT kind, kind, kind, id FROM public.kmove_profiles
      CROSS JOIN unnest(array['project','tutoring','cohort']) kind WHERE role='instructor';
    INSERT INTO public.kmove_class_memberships(class_id,user_id)
      SELECT c.id,p.id FROM public.kmove_classrooms c JOIN public.kmove_profiles p
        ON p.username=CASE c.kind WHEN 'project' THEN '수강생K' WHEN 'cohort' THEN '수강생C' ELSE '수강생T' END;
  `);
}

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
