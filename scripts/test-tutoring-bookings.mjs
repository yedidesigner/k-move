// Starts a fresh native PostgreSQL instance on a private Unix socket. No
// DATABASE_URL, existing cluster, external accounts, or provider API is used.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { seedLocalDatabase } from "./tutoring-db-fixture.mjs";

const dir = await mkdtemp(join(tmpdir(), "tutor-pg-"));
const deps = process.env.TUTOR_TEST_PACKAGES || dir;
const clients = [];
let stop;
try {
  if (deps === dir) {
    execFileSync(
      "npm",
      [
        "install",
        "--prefix",
        dir,
        "--cache",
        join(dir, "cache"),
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "@embedded-postgres/linux-x64@17.12.0-beta.19",
        "pg@8.16.3",
      ],
      { stdio: "inherit" },
    );
    execFileSync("node", ["scripts/hydrate-symlinks.js"], {
      cwd: join(dir, "node_modules/@embedded-postgres/linux-x64"),
    });
  }
  const bin = join(deps, "node_modules/@embedded-postgres/linux-x64/native/bin");
  const { Client } = createRequire(join(deps, "client.cjs"))("pg");
  const data = join(dir, "data");
  execFileSync(join(bin, "initdb"), [
    "-D",
    data,
    "-U",
    "postgres",
    "--no-locale",
    "-E",
    "UTF8",
    "-A",
    "trust",
  ]);
  execFileSync(join(bin, "pg_ctl"), [
    "-D",
    data,
    "-l",
    join(dir, "log"),
    "-o",
    `-k ${dir} -c listen_addresses='' -c unix_socket_permissions=0700`,
    "-w",
    "start",
  ]);
  stop = () => execFileSync(join(bin, "pg_ctl"), ["-D", data, "-m", "immediate", "-w", "stop"]);
  async function connect() {
    const c = new Client({ host: dir, user: "postgres", database: "postgres", port: 5432 });
    await c.connect();
    clients.push(c);
    return c;
  }
  const db = await connect();
  await seedLocalDatabase({ exec: (sql) => db.query(sql) });
  for (const file of [
    "20261202140000_kmove_tutoring_availability.sql",
    "20261203120000_kmove_tutoring_calendar_exceptions.sql",
    "20261204120000_kmove_tutoring_bookings.sql",
  ]) {
    await db.query(
      await readFile(new URL("../supabase/migrations/" + file, import.meta.url), "utf8"),
    );
  }
  const ids = Object.fromEntries(
    (await db.query("select username,id from public.kmove_profiles")).rows.map((p) => [
      p.username,
      p.id,
    ]),
  );
  async function actor(name) {
    const c = await connect();
    await c.query("select set_config('request.jwt.claim.sub',$1,false)", [ids[name]]);
    await c.query("set role authenticated");
    return c;
  }
  const student = await actor("수강생T"),
    legacy = await actor("legacy"),
    teacher = await actor("teacher"),
    other = await actor("수강생K");
  const call = async (client, sql, params = []) =>
    (await client.query("select " + sql + " as result", params)).rows[0].result;
  const dashboard = (c) => call(c, "public.kmove_tutor_dashboard()");
  const command = (c, action, values = {}) =>
    call(c, "public.kmove_tutor_command($1,$2,$3,$4,$5,$6,$7,$8,$9)", [
      action,
      values.key ?? randomUUID(),
      values.id,
      values.time,
      values.rev,
      values.student,
      values.total,
      values.cycle,
      values.consume,
    ]);
  assert.equal((await dashboard(student)).enabled, false);
  await assert.rejects(command(student, "create"), { code: "42501" });
  await db.query(
    "insert into private.tutor_accounts(student,test_scope) values ($1,true),($2,false)",
    [ids["수강생T"], ids.legacy],
  );
  await db.query("update private.tutor_sandbox set enabled=true");
  const reg = await actor("regular");
  for (const denied of [reg, await actor("수강생K"), await actor("수강생C")]) {
    await assert.rejects(dashboard(denied), { code: "42501" });
    await assert.rejects(call(denied, "public.kmove_tutor_choices(current_date)"), {
      code: "42501",
    });
    for (const action of ["create", "move", "cancel"])
      await assert.rejects(command(denied, action), { code: "42501" });
  }
  // Ordinary classroom scopes use the same membership checks as test classrooms.
  await db.query(
    "insert into public.kmove_classroom_accounts(user_id,enabled,is_test) values ($1,true,false)",
    [ids.regular],
  );
  for (const kind of ["project", "cohort", "tutoring"]) {
    const room = (
      await db.query(
        "insert into public.kmove_classrooms(slug,title,kind,is_test,created_by) values ($1,$2,$2,false,$3) returning id",
        ["ordinary-" + kind, kind, ids.teacher],
      )
    ).rows[0].id;
    await db.query("insert into public.kmove_class_memberships(class_id,user_id) values ($1,$2)", [
      room,
      ids.regular,
    ]);
    if (kind !== "tutoring") {
      await assert.rejects(dashboard(reg), { code: "42501" });
      await assert.rejects(command(reg, "create"), { code: "42501" });
    } else {
      assert.equal(await call(reg, "public.kmove_tutoring_role()"), "student");
      assert.equal((await dashboard(reg)).enabled, false); // eligible, but outside the developer roster
      await assert.rejects(command(reg, "create"), { code: "42501" });
      await db.query("update public.kmove_classrooms set status='archived' where id=$1", [room]);
      await assert.rejects(dashboard(reg), { code: "42501" });
    }
  }
  // The same previously denied project student gains access only through
  // an active additional tutoring membership, not a fixture username.
  await db.query(
    "insert into public.kmove_class_memberships(class_id,user_id) select id,$1 from public.kmove_classrooms where kind='tutoring'",
    [ids["수강생K"]],
  );
  await db.query("insert into private.tutor_accounts(student,test_scope) values ($1,true)", [
    ids["수강생K"],
  ]);
  assert.equal((await dashboard(other)).enabled, true);
  await assert.rejects(student.query("select * from private.tutor_bookings"), { code: "42501" });
  const anon = await connect();
  await anon.query("set role anon");
  await assert.rejects(dashboard(anon), { code: "42501" });
  const tomorrow = (await db.query("select ((now() at time zone 'Asia/Seoul')::date+3)::text d"))
    .rows[0].d;
  const at = (day, hour) =>
    new Date(
      Date.parse(tomorrow + "T00:00:00+09:00") + 86400000 * day + 3600000 * hour,
    ).toISOString();
  const windows = Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    start_minute: 1,
    end_minute: 1440,
  }));
  await db.query("update private.kmove_tutoring_settings set windows=$1", [
    JSON.stringify(windows),
  ]);
  const choices = () => call(student, "public.kmove_tutor_choices($1)", [tomorrow]);
  assert.deepEqual(await choices(), []);
  await assert.rejects(command(student, "create", { time: at(0, 10) }), /일정 조회/);
  await db.query("update private.tutor_sandbox set fixture_calendar_ready=true");
  const offered = (await choices()).map((r) => Date.parse(r.start_at));
  assert(offered.includes(Date.parse(at(0, 7))));
  assert(!offered.includes(Date.parse(at(0, 7)) + 60000));
  assert(!offered.includes(Date.parse(at(0, 23))));
  await assert.rejects(command(student, "create", { time: at(0, 23) }));
  const settings = await call(teacher, "public.kmove_tutoring_get_settings()");
  const { revision, ...updated } = settings;
  updated.allow_overnight = true;
  updated.windows = windows.map((w) => ({ ...w, start_minute: 0 }));
  await call(teacher, "public.kmove_tutoring_save_settings($1,$2)", [updated, revision]);
  assert((await choices()).some((x) => Date.parse(x.start_at) === Date.parse(at(0, 23))));
  await command(teacher, "baseline", { student: ids["수강생T"], total: 24, cycle: 4 });
  const key = randomUUID();
  await student.query("begin");
  const first = await command(student, "create", { time: at(0, 10), key });
  const waiting = command(other, "create", { time: at(0, 10) }).then(
    () => null,
    (e) => e,
  );
  async function waitForContention(holder, waiter) {
    let blocked = false;
    for (let i = 0; i < 60 && !blocked; i++) {
      blocked = await call(db, "$1::int=any(pg_blocking_pids($2))", [
        holder.processID,
        waiter.processID,
      ]);
      if (!blocked) await delay(20);
    }
    assert(blocked, "second independent backend must contend on first transaction");
  }
  await waitForContention(student, other);
  await student.query("commit");
  assert.match((await waiting).message, /겹칩니다/);
  assert.equal(first, await command(student, "create", { time: at(0, 10), key }));
  await assert.rejects(command(student, "create", { time: at(0, 13) }));
  await assert.rejects(command(other, "move", { id: first, rev: 1, time: at(2, 10) }), {
    code: "42501",
  });
  assert.equal((await dashboard(other)).bookings.length, 0);
  const insideNotice = await call(db, "date_trunc('hour',now()) + interval '12 hours'");
  await assert.rejects(command(student, "create", { time: insideNotice }), /예약 기한/);
  await assert.rejects(command(student, "create", { time: at(-3, 0) }));
  await assert.rejects(command(student, "create", { time: at(40, 10) }));
  await db.query("update private.kmove_tutoring_settings set change_notice_hours=1000");
  await assert.rejects(command(student, "cancel", { id: first, rev: 1 }), /변경·취소/);
  await db.query("update private.kmove_tutoring_settings set change_notice_hours=24");
  await assert.rejects(command(student, "create", { time: at(1, 13), key }), /다른 요청/);
  const second = await command(student, "create", { time: at(0, 13.5) });
  const secondTab = await actor("legacy");
  const click = { time: at(0, 10), key: randomUUID() };
  await legacy.query("begin");
  const legacyId = await command(legacy, "create", click);
  const repeated = command(secondTab, "create", click);
  await waitForContention(legacy, secondTab);
  await legacy.query("commit");
  assert.equal(await repeated, legacyId);
  assert.equal((await dashboard(legacy)).bookings.length, 1);
  await assert.rejects(command(legacy, "cancel", { id: first, rev: 1 }), { code: "42501" });
  await assert.rejects(call(legacy, "public.kmove_tutor_choices($1,$2)", [tomorrow, first]), {
    code: "42501",
  });
  const rows = async () => (await dashboard(student)).bookings;
  const find = async (id) => (await rows()).find((b) => b.id === id);
  assert.equal((await find(first)).total, 25);
  assert.equal((await find(second)).cycle, 2);
  const move = async (id, time) =>
    command(student, "move", { id, time, rev: (await find(id)).revision });
  await assert.rejects(move(first, at(0, 13.5)));
  assert.equal(Date.parse((await find(first)).start_at), Date.parse(at(0, 10)));
  assert.equal(await move(first, at(1, 10)), first);
  assert.equal((await find(second)).total, 25);
  const third = await command(student, "create", { time: at(2, 10) });
  await command(student, "create", { time: at(3, 10) });
  await assert.rejects(command(student, "create", { time: at(4, 10) }), /한도/);
  await command(student, "cancel", { id: third, rev: (await find(third)).revision });
  assert.equal((await find(third)).state, "cancelled");
  await command(teacher, "baseline", { student: ids["수강생T"], total: 40, cycle: 2 });
  assert.equal((await find(second)).total, 41);
  assert.equal((await find(second)).cycle, 3);
  await db.query("update private.kmove_tutoring_settings set holidays=array[$1::date]", [tomorrow]);
  assert((await dashboard(teacher)).bookings.find((b) => b.id === second).conflict);
  await db.query(
    "update private.tutor_bookings set start_at=start_at-interval '15 days',end_at=end_at-interval '15 days' where id=any($1::uuid[])",
    [[first, second]],
  );
  const settle = async (id, action, consume) =>
    command(teacher, action, { id, rev: (await find(id)).revision, consume });
  await assert.rejects(settle(first, "completed", true), /시간순/);
  await settle(second, "makeup", false);
  assert.equal((await find(first)).total, 41);
  await settle(first, "no_show", true);
  assert.equal((await find(first)).cycle, 3);
  assert.equal((await find(second)).consumed, false);
  assert.equal((await dashboard(student)).accounts[0].last_total, 41);
  await assert.rejects(settle(first, "completed", false));
  await assert.rejects(
    command(student, "cancel", { id: first, rev: (await find(first)).revision }),
  );
  const pub = await call(
    anon,
    "public.kmove_tutoring_calendar_week(date_trunc('week',$1::date)::date)",
    [tomorrow],
  );
  assert.deepEqual(Object.keys(pub).sort(), ["first_week", "last_week", "slots"]);
  assert(pub.slots.every((s) => Object.keys(s).sort().join() === "end_at,start_at"));
  const pastSnapshot = await find(first);
  for (let i = 0; i < 5; i++) {
    const id = await command(legacy, "create", { time: at(4 + i, 14) });
    const list = (await dashboard(legacy)).bookings;
    const row = list.find((b) => b.id === id);
    // The earlier outstanding legacy booking counts ahead of these lessons.
    assert.equal(row.total, 2 + i);
    assert.equal(row.cycle, 1 + ((1 + i) % 4));
    if (i === 0) {
      const earliest = list[0];
      await db.query(
        "update private.tutor_bookings set start_at=start_at-interval '20 days',end_at=end_at-interval '20 days' where id=$1",
        [earliest.id],
      );
      await command(teacher, "completed", {
        id: earliest.id,
        rev: earliest.revision,
        consume: true,
      });
    }
    await db.query(
      "update private.tutor_bookings set start_at=start_at-interval '20 days',end_at=end_at-interval '20 days' where id=$1",
      [id],
    );
    await command(teacher, "completed", { id, rev: row.revision, consume: true });
  }
  assert.deepEqual(await find(first), pastSnapshot);
  const remaining = (await rows()).find((b) => b.state === "scheduled");
  await db.query(
    "update private.tutor_bookings set start_at=start_at-interval '8 days',end_at=end_at-interval '8 days' where id=$1",
    [remaining.id],
  );
  await settle(remaining.id, "completed", false);
  assert.equal((await dashboard(student)).accounts[0].last_total, 41);
  await db.query("update private.tutor_sandbox set enabled=false");
  await assert.rejects(command(teacher, "baseline", { student: ids.legacy, total: 0, cycle: 4 }), {
    code: "42501",
  });
  console.log(
    "PASS native PostgreSQL: separate competing backends, eligibility, scoped access, candidate policy, settings conflicts, idempotency, quota, move, cancellation and immutable settlement.",
  );
  const { testTutorGoogle } = await import("./test-tutor-google.mjs");
  await testTutorGoogle({ db, call, actor, ids, teacher, student, command, connect });
} finally {
  await Promise.allSettled(clients.map((c) => c.end()));
  stop?.();
  await rm(dir, { recursive: true, force: true });
}
