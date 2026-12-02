// Invoked by the native PostgreSQL harness with exclusively disposable data.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { refreshGoogle, seal, tickGoogle } from "../src/server/tutor-google.ts";

export async function testTutorGoogle({
  db,
  call,
  actor,
  ids,
  teacher,
  student,
  command,
  connect,
}) {
  await db.query(
    await readFile(
      new URL("../supabase/migrations/20261205120000_tutor_google.sql", import.meta.url),
      "utf8",
    ),
  );
  await db.query(
    await readFile(
      new URL(
        "../supabase/migrations/20261206120000_tutor_google_test_boundary.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  // Exercise the actual Cron SQL in a disposable DB with local extension stand-ins.
  // Capture the submitted HTTP request without any network access.
  await db.query(`
    create schema vault; create table vault.decrypted_secrets(name text,decrypted_secret text);
    insert into vault.decrypted_secrets values('tutor_worker_endpoint','https://fixture.invalid/tick'),('tutor_worker_secret','fixture');
    create schema cron; create table cron.scheduled(command text);
    create function cron.schedule(text,text,text) returns void language sql as 'insert into cron.scheduled values($3)';
    create schema net; create table net.sent(id bigint generated always as identity, payload jsonb);
    create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int) returns bigint
      language sql as 'insert into net.sent(payload) values($2) returning id';
  `);
  await db.query(
    await readFile(new URL("../docs/sql/tutor-google-worker.sql", import.meta.url), "utf8"),
  );
  await db.query((await db.query("select command from cron.scheduled")).rows[0].command);
  assert.equal(
    (
      await db.query(`select 1 from private.tutor_worker_runs r join net.sent n on n.id=r.request_id
      where n.payload->>'X-Tutor-Run-Id'=r.run_id::text and r.cron_pid=pg_backend_pid()`)
    ).rowCount,
    1,
  );
  const svc = await connect();
  await svc.query("set role service_role");
  const service = (op, arg = {}) => call(svc, "public.kmove_google_service($1,$2)", [op, arg]);
  assert.equal(await service("test_identity"), null);
  const marker = randomUUID();
  await db.query("insert into private.tutor_test_identity(instance_id) values($1)", [marker]);
  assert.equal(await service("test_identity"), marker);
  const dashboard = (c) => call(c, "public.kmove_tutor_dashboard()");
  const admin = () => call(teacher, "public.kmove_tutor_google_admin()");
  const anon = await connect();
  await anon.query("set role anon");
  await assert.rejects(call(anon, "public.kmove_google_service('context')"), { code: "42501" });
  await assert.rejects(call(student, "public.kmove_tutor_google_admin()"), { code: "42501" });

  const newActor = async (name) => {
    ids[name] = randomUUID();
    await db.query("insert into public.kmove_profiles values ($1,'student',$2)", [ids[name], name]);
    await db.query("insert into public.kmove_enrollments values ($1,'private','active')", [
      ids[name],
    ]);
    return actor(name);
  };
  const one = await newActor("Google development student"),
    two = await newActor("Another development student");
  const email = "verified@mock.school",
    target = "test-only-calendar",
    env = {
      TUTOR_GOOGLE_CLIENT_ID: "fixture",
      TUTOR_GOOGLE_CLIENT_SECRET: "fixture",
      TUTOR_GOOGLE_TOKEN_KEY: Buffer.alloc(32, 9).toString("base64"),
      TUTOR_GOOGLE_TEST_INSTRUCTOR_SUB: "mock",
      TUTOR_GOOGLE_TEST_SOURCE_IDS: "primary",
      TUTOR_GOOGLE_TEST_EMAILS: email + ",other@mock.school",
      TUTOR_GOOGLE_TEST_CALENDAR_ID: target,
    };
  await db.query("update private.tutor_sandbox set enabled=true");
  assert.equal((await dashboard(student)).mode, "fixture");
  const fixtureWeek = (
    await db.query("select date_trunc('week',now() at time zone 'Asia/Seoul')::date::text w")
  ).rows[0].w;
  assert.deepEqual(
    (await call(anon, "public.kmove_tutoring_calendar_week($1)", [fixtureWeek])).slots,
    [],
  );
  await db.query("update private.tutor_sandbox set enabled=false");
  const register = (id, address) =>
    call(teacher, "public.kmove_tutor_google_student($1,true,$2,true)", [id, address]);
  await assert.rejects(register(ids["수강생T"], email));
  await assert.rejects(register(ids["Google development student"], "internal@login.kmove.local"));
  await register(ids["Google development student"], email);
  await register(ids["Another development student"], email);
  await assert.rejects(db.query("update private.tutor_sandbox set enabled=true"));
  await command(teacher, "baseline", {
    student: ids["Google development student"],
    total: 24,
    cycle: 4,
  });
  const events = new Map();
  const writes = [];
  let blocks = [],
    failToken = false,
    failBusy = false,
    drop = "",
    fail = "",
    partial = false;
  let exactFailure = false,
    exactOnly = false;
  const mock = async (url, init = {}) => {
    const u = new URL(url);
    const method = init.method ?? "GET";
    const body = typeof init.body === "string" ? JSON.parse(init.body) : {};
    if (u.hostname === "oauth2.googleapis.com")
      return Response.json(failToken ? { error: "invalid_grant" } : { access_token: "fake" }, {
        status: failToken ? 400 : 200,
      });
    assert.equal(u.hostname, "www.googleapis.com");
    if (u.pathname.endsWith("/freeBusy")) {
      const narrow = Date.parse(body.timeMax) - Date.parse(body.timeMin) < 86400000;
      if (failBusy || (exactFailure && narrow)) return Response.json({}, { status: 403 });
      assert.deepEqual(body.items, [{ id: "primary" }]);
      return Response.json({
        calendars: {
          primary: partial
            ? { errors: [{ reason: "notFound" }], busy: [] }
            : {
                busy: (exactOnly && !narrow ? [] : blocks).filter(
                  (b) =>
                    Date.parse(b.start) < Date.parse(body.timeMax) &&
                    Date.parse(b.end) > Date.parse(body.timeMin),
                ),
              },
        },
      });
    }
    if (u.pathname.endsWith("/calendars/" + target)) return Response.json({ id: target });
    assert(u.pathname.includes("/calendars/" + target + "/events"));
    const id = body.id ?? u.pathname.split("/").pop();
    const old = events.get(id);
    assert(u.searchParams.get("fields").includes("summary"));
    assert(u.searchParams.get("fields").includes("attendees(email,responseStatus)"));
    if (method === "GET") return old ? Response.json(old) : Response.json({}, { status: 404 });
    assert.equal(u.searchParams.get("sendUpdates"), "all");
    writes.push(method);
    if (fail === method) return Response.json({}, { status: 503 });
    if (method === "POST") {
      if (old) return Response.json({}, { status: 409 });
      assert.deepEqual(body.attendees, [{ email }]);
      assert.equal(body.guestsCanInviteOthers, false);
      assert.equal(body.guestsCanModify, false);
      assert.equal(body.visibility, "private");
    } else if (!old || init.headers["If-Match"] !== old.etag)
      return Response.json({}, { status: 412 });
    if (method === "DELETE") events.delete(id);
    else
      events.set(id, {
        ...old,
        ...body,
        id,
        etag: randomUUID(),
        status: "confirmed",
        attendees: [{ email, responseStatus: old?.attendees[0].responseStatus ?? "needsAction" }],
      });
    if (drop === method) {
      drop = "";
      throw Error("mock response lost after write");
    }
    return method === "DELETE"
      ? new Response(null, { status: 204 })
      : Response.json(events.get(id));
  };
  const secret = await seal(env, "fixture-refresh");
  assert(!secret.includes("fixture-refresh"));
  await service("connect", {
    generation: 0,
    subject: "mock",
    owner: ids.teacher,
    calendar: target,
    secret,
  });
  const t = (
    await db.query(
      "select (((now() at time zone 'Asia/Seoul')::date+4)+time '12:00') at time zone 'Asia/Seoul' as t",
    )
  ).rows[0].t.getTime();
  const at = (n) => new Date(t + n * 3600000).toISOString();
  await db.query(
    "update private.kmove_tutoring_settings set windows=$1,holidays='{}',exceptions='[]',max_future=4,buffer_minutes=30",
    [
      JSON.stringify(
        Array.from({ length: 7 }, (_, weekday) => ({ weekday, start_minute: 0, end_minute: 1440 })),
      ),
    ],
  );
  const week = (
    await db.query(
      "select date_trunc('week',$1::timestamptz at time zone 'Asia/Seoul')::date::text as w",
      [at(0)],
    )
  ).rows[0].w;
  const pub = () => call(anon, "public.kmove_tutoring_calendar_week($1)", [week]);
  const has = async (n) =>
    (await pub()).slots.some((s) => Date.parse(s.start_at) === Date.parse(at(n)));
  await refreshGoogle(env, service, mock);
  assert.equal(await has(0), false);
  await assert.rejects(command(one, "create", { time: at(0) }));
  await db.query("update private.tutor_google set booking_enabled=true");
  const check = () => refreshGoogle(env, service, mock);
  const tick = () => tickGoogle(env, service, mock);
  const ready = () =>
    db.query(
      "update private.tutor_calendar_jobs set due_at=now() where status in ('failed','running')",
    );
  const rows = async () => (await dashboard(one)).bookings;
  const row = async (id) => (await rows()).find((b) => b.id === id);
  const create = async (n, key = randomUUID()) => command(one, "create", { time: at(n), key });
  const mutate = async (id, action, n) =>
    command(one, action, {
      id,
      rev: (await row(id)).revision,
      ...(n === undefined ? {} : { time: at(n) }),
    });
  await db.query(
    "insert into private.tutor_bookings(student,test_scope,student_name,start_at,end_at,total,cycle) values ($1,true,'fixture',$2,$3,1,1)",
    [ids["수강생T"], at(0), at(3)],
  );
  assert(await has(0));
  const publicData = await pub();
  assert.deepEqual(Object.keys(publicData).sort(), [
    "first_week",
    "last_week",
    "slots",
    "valid_until",
  ]);
  assert(publicData.slots.every((s) => Object.keys(s).sort().join() === "end_at,start_at"));
  blocks = [{ start: at(3.25), end: at(4) }];
  await check();
  assert(!(await has(0)));
  await assert.rejects(create(0));
  blocks = [];
  await check();
  const key = randomUUID(),
    id = await create(0, key);
  assert.equal(await create(0, key), id);
  assert.equal((await row(id)).pending, "create");
  assert(!(await has(0)));
  await assert.rejects(command(two, "cancel", { id, rev: 1 }));
  assert.deepEqual((await dashboard(two)).bookings, []);
  // Holds are durable across failure, response loss and worker restarts.
  await tickGoogle({ ...env, TUTOR_GOOGLE_TEST_EMAILS: "" }, service, mock);
  assert.equal(writes.length, 0);
  assert.equal((await row(id)).pending, "create");
  await ready();
  exactFailure = true;
  await tick();
  assert(!(await has(-5)));
  exactFailure = false;
  await ready();
  fail = "POST";
  await tick();
  assert.equal((await row(id)).sync, "failed");
  assert(!(await has(0)));
  fail = "";
  drop = "POST";
  await ready();
  await tick();
  assert.equal(events.size, 1);
  assert.equal((await row(id)).pending, "create");
  const provider = events.get(id.replaceAll("-", ""));
  async function blockedWrite(issue, modify, restore) {
    const count = writes.length;
    await modify();
    await ready();
    await tick();
    assert.equal(writes.length, count);
    assert((await admin()).failures.some((f) => f.issue === issue));
    assert(
      (
        await db.query(
          "select 1 from private.tutor_calendar_jobs where error_kind=$1 and due_at='infinity'",
          [issue],
        )
      ).rowCount,
    );
    await restore();
  }
  const attendeeChange = (event) =>
    blockedWrite(
      "attendees_changed",
      () => event.attendees.push({ email: "other@mock.school" }),
      () => event.attendees.pop(),
    );
  const titleChange = (event) => {
    const title = event.summary;
    return blockedWrite(
      "external_change",
      () => {
        event.summary = "external edit";
      },
      () => {
        event.summary = title;
      },
    );
  };
  await attendeeChange(provider);
  await titleChange(provider);
  const meta = provider.extendedProperties.private;
  // Policy can change after Google applies the write and before the DB acknowledgement.
  await ready();
  const heldForEmail = await tickGoogle(
    env,
    async (op, arg) => {
      if (op === "finish" && arg.result === "ok")
        await register(ids["Google development student"], "other@mock.school");
      return service(op, arg);
    },
    mock,
  );
  assert.equal(heldForEmail.jobs[0].result, "held");
  assert.equal((await row(id)).pending, "create");
  await register(ids["Google development student"], email);
  const initialRevision = meta.lmsRevision;
  await blockedWrite(
    "version_ahead",
    () => {
      meta.lmsRevision = String(Number(initialRevision) + 5);
    },
    () => {
      meta.lmsRevision = initialRevision;
    },
  );
  await ready();
  await tick();
  assert.equal((await row(id)).sync, "confirmed");
  assert.equal(events.size, 1);
  const eid = id.replaceAll("-", "");
  assert.equal(events.get(eid).summary, "Google development student / 25회차 (1/4)");
  assert.equal(
    Date.parse(events.get(eid).end.dateTime) - Date.parse(events.get(eid).start.dateTime),
    10800000,
  );
  events.get(eid).attendees = [{ email, responseStatus: "declined" }];
  await db.query("update private.tutor_bookings set rsvp_checked=null where id=$1", [id]);
  await tick();
  assert.equal((await row(id)).invitation, "declined");
  assert.equal((await row(id)).sync, "confirmed");
  await mutate(id, "move", 5);
  await assert.rejects(command(two, "create", { time: at(5) }));
  await assert.rejects(command(two, "create", { time: at(0) }));
  assert(!(await has(0)) && !(await has(5)));
  assert.equal(Date.parse((await row(id)).start_at), t);
  await attendeeChange(provider);
  await titleChange(provider);
  const gid = ids["Google development student"];
  await blockedWrite(
    "recipient_changed",
    () => register(gid, "other@mock.school"),
    () => register(gid, email),
  );
  await blockedWrite(
    "permission_revoked",
    () => call(teacher, "public.kmove_tutor_google_student($1,false,null,false)", [gid]),
    () => register(gid, email),
  );
  // Freeze between the final availability read and provider write. No acknowledgement releases either hold.
  await ready();
  let guards = 0;
  const before = writes.length;
  const paused = await tickGoogle(
    env,
    async (op, arg) => {
      if (op === "write_guard" && ++guards === 2)
        await db.query("update private.tutor_google set booking_enabled=false");
      return service(op, arg);
    },
    mock,
  );
  assert.equal(guards, 2);
  assert.equal(paused.jobs[0].acknowledged, false);
  assert.equal(writes.length, before);
  assert.equal((await row(id)).pending, "move");
  await db.query("update private.tutor_google set booking_enabled=true");
  await ready();
  fail = "PATCH";
  await tick();
  assert.equal(Date.parse((await row(id)).start_at), t);
  fail = "";
  drop = "PATCH";
  await ready();
  await tick();
  await ready();
  await tick();
  assert.equal(Date.parse((await row(id)).start_at), Date.parse(at(5)));
  assert(await has(0));
  // Earlier insertion renumbers the original event; jobs cannot overtake a leased mutation.
  await check();
  const earlier = await create(0);
  const held = await service("claim");
  assert(held);
  await db.query(
    "update private.tutor_calendar_jobs set due_at=now()-interval '1 day' where request_id=$1",
    [held.request_id],
  );
  const reclaimed = await service("claim");
  assert.equal(held.request_id, reclaimed.request_id);
  assert.equal(
    await service("finish", {
      id: held.request_id,
      lease: held.lease,
      generation: held.generation,
      result: "ok",
    }),
    false,
  );
  events.get(eid).attendees.push({ email: "other@mock.school" });
  await ready();
  await tick();
  assert(
    (await admin()).failures.some(
      (f) => f.operation === "retitle" && f.issue === "attendees_changed",
    ),
  );
  assert.equal(events.get(eid).summary, "Google development student / 25회차 (1/4)");
  events.get(eid).attendees.pop();
  await ready();
  await tick();
  assert.equal(events.get(eid).summary, "Google development student / 26회차 (2/4)");
  await mutate(earlier, "cancel");
  assert(!(await has(0)));
  await attendeeChange(events.get(earlier.replaceAll("-", "")));
  fail = "DELETE";
  await tick();
  assert(!(await has(0)));
  fail = "";
  drop = "DELETE";
  await ready();
  await tick();
  await ready();
  await tick();
  assert.equal((await row(earlier)).state, "cancelled");
  assert(await has(0));
  assert.equal(events.get(eid).summary, "Google development student / 25회차 (1/4)");
  // A definite external conflict rolls a move back to its original confirmed interval.
  await mutate(id, "move", 0);
  exactOnly = true;
  blocks = [{ start: at(1), end: at(2) }];
  await tick();
  assert(!(await has(0)));
  assert(await has(-5));
  exactOnly = false;
  assert.equal((await row(id)).pending, null);
  assert.equal((await row(id)).sync, "failed");
  assert.equal(Date.parse((await row(id)).start_at), Date.parse(at(5)));
  blocks = [];
  await check();
  await assert.rejects(
    command(one, "create", { student: ids["Another development student"], time: at(24) }),
  );
  const delegated = await command(teacher, "create", {
    student: ids["Another development student"],
    time: at(24),
  });
  await tick();
  assert.equal(
    (await db.query("select actor from private.tutor_google_audit where booking=$1", [delegated]))
      .rows[0].actor,
    ids.teacher,
  );
  // The live command serializes independent connections before either worker is invoked.
  await check();
  await one.query("begin");
  const winner = await command(one, "create", { time: at(72) });
  const competitor = command(two, "create", { time: at(72) }).then(
    () => null,
    (e) => e,
  );
  let waited = false;
  for (let i = 0; i < 80 && !waited; i++) {
    waited = await call(db, "$1::int=any(pg_blocking_pids($2))", [one.processID, two.processID]);
    if (!waited) await new Promise((r) => setTimeout(r, 10));
  }
  assert(waited);
  await one.query("commit");
  assert.match((await competitor).message, /예약 불가/);
  assert.equal((await row(winner)).pending, "create");
  failBusy = true;
  await assert.rejects(check());
  assert(!(await has(0)));
  await assert.rejects(create(0));
  failBusy = false;
  partial = true;
  await assert.rejects(check());
  partial = false;
  failToken = true;
  await assert.rejects(check());
  assert.equal((await admin()).issue, "reconnect");
  failToken = false;
  await check();
  await db.query("update private.tutor_google set checked_at=now()-interval '3 minutes'");
  assert(!(await has(0)));
  await assert.rejects(create(0));
  await check();
  await service("disconnect", {
    generation: (await service("context")).generation,
    owner: ids.teacher,
  });
  assert(!(await has(0)));
  await assert.rejects(check());
  console.log(
    "PASS Google mock + PostgreSQL: public privacy, roles, production gate, test isolation, buffer, leases, idempotency, lost responses, move/cancel holds, reconciliation, titles, proxy audit, stale/revoked/partial failures.",
  );
}
