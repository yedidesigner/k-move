// Server entry only. Calendar event reads target deterministic IDs on the LMS-owned calendar.
import { z } from "zod";
import { tutorDbRef } from "./tutor-db-boundary.ts";

const api = "https://www.googleapis.com/calendar/v3";
const authUrl = "https://oauth2.googleapis.com/token";
const scopes = [
  "openid",
  "https://www.googleapis.com/auth/calendar.events.freebusy",
  "https://www.googleapis.com/auth/calendar.app.created",
];
const ctxSchema = z.object({
  generation: z.number(),
  secret: z.string().nullable(),
  subject: z.string().nullable(),
  calendar_id: z.string().nullable(),
  owner_id: z.string().nullable(),
  sources: z.array(z.string()),
  horizon: z.number(),
  buffer: z.number(),
  booking_enabled: z.boolean(),
});
type Context = z.infer<typeof ctxSchema>;
const jobSchema = z.object({
  prior_revision: z.number().nullable(),
  prior_title: z.string().nullable(),
  prior_start: z.string(),
  request_id: z.string(),
  lease: z.string(),
  operation: z.enum(["create", "move", "cancel", "retitle"]),
  revision: z.number(),
  booking_id: z.string(),
  attempts: z.number(),
  proposed_start: z.string(),
  expected_title: z.string(),
  event: z.string(),
  calendar: z.string(),
  email: z.string(),
  state: z.string(),
  buffer: z.number(),
  generation: z.number(),
});
type Job = z.infer<typeof jobSchema>;
const eventSchema = z.object({
  id: z.string(),
  etag: z.string().optional(),
  status: z.string().optional(),
  start: z.object({ dateTime: z.string().optional() }).optional(),
  end: z.object({ dateTime: z.string().optional() }).optional(),
  summary: z.string().optional(),
  extendedProperties: z.object({ private: z.record(z.string(), z.string()).optional() }).optional(),
  attendeesOmitted: z.boolean().optional(),
  attendees: z
    .array(z.object({ email: z.string().optional(), responseStatus: z.string().optional() }))
    .optional(),
});
const fields =
  "id,etag,status,summary,start(dateTime),end(dateTime),extendedProperties/private,attendeesOmitted,attendees(email,responseStatus)";
type Service = (op: string, arg?: Record<string, unknown>) => Promise<unknown>;
type Env = Record<string, string | undefined>;
class Problem extends Error {
  readonly kind: string;
  readonly status: number;
  constructor(kind: string, status = 503) {
    super(kind);
    this.kind = kind;
    this.status = status;
  }
}
const b64 = (a: Uint8Array) =>
  btoa(String.fromCharCode(...a))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const bytes = (s: string) =>
  Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
const rand = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const iso = (n: number) => new Date(n).toISOString();
function required(env: Env, k: string) {
  const v = env[k];
  if (!v) throw new Problem("not_configured");
  return v;
}
function live(env: Env) {
  return env["VERCEL_ENV"] === "production" && env["TUTOR_GOOGLE_DELIVERY"] === "live";
}
function testSources(env: Env) {
  return required(env, "TUTOR_GOOGLE_TEST_SOURCE_IDS")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
function checkSources(env: Env, sources: string[]) {
  if (live(env)) return;
  const target = required(env, "TUTOR_GOOGLE_TEST_CALENDAR_ID");
  const allowed = testSources(env);
  if (!sources.length || sources.some((id) => id === target || !allowed.includes(id)))
    throw new Problem("test_sources", 403);
}
function checkConnection(env: Env, subject: string | null, calendar: string | null) {
  if (
    !live(env) &&
    (subject !== required(env, "TUTOR_GOOGLE_TEST_INSTRUCTOR_SUB") ||
      calendar !== required(env, "TUTOR_GOOGLE_TEST_CALENDAR_ID"))
  )
    throw new Problem("test_connection", 403);
}
type ProviderEvent = z.infer<typeof eventSchema>;
function checkAttendee(e: ProviderEvent, email: string) {
  if (
    e.attendeesOmitted ||
    e.attendees?.length !== 1 ||
    e.attendees[0]?.email?.toLowerCase() !== email.toLowerCase()
  )
    throw new Problem("attendees_changed");
}
function matches(e: ProviderEvent, title: string | null, start: string) {
  return (
    title !== null &&
    e.summary === title &&
    Date.parse(e.start?.dateTime ?? "") === Date.parse(start) &&
    Date.parse(e.end?.dateTime ?? "") === Date.parse(start) + 10800000
  );
}
async function writeGuard(service: Service, j: Job) {
  const allowed = await service("write_guard", {
    id: j.request_id,
    lease: j.lease,
    generation: j.generation,
    calendar: j.calendar,
  });
  if (allowed !== "ok")
    throw new Problem(
      allowed === "permission_revoked" || allowed === "recipient_changed"
        ? allowed
        : "gate_or_lease_changed",
    );
}
async function cipherKey(env: Env) {
  const key = bytes(required(env, "TUTOR_GOOGLE_TOKEN_KEY"));
  if (key.length !== 32) throw new Problem("token_key");
  return crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function seal(env: Env, value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return (
    b64(iv) +
    "." +
    b64(
      new Uint8Array(
        await crypto.subtle.encrypt(
          { name: "AES-GCM", iv },
          await cipherKey(env),
          new TextEncoder().encode(value),
        ),
      ),
    )
  );
}
async function unseal(env: Env, value: string) {
  const [iv, data] = value.split(".");
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes(iv!) },
      await cipherKey(env),
      bytes(data!),
    ),
  );
}
function headers(token: string) {
  return { Authorization: "Bearer " + token, "Content-Type": "application/json" };
}
type Fetch = typeof fetch;
async function request(fetcher: Fetch, url: string, init: RequestInit = {}) {
  return fetcher(url, { ...init, redirect: "error", signal: AbortSignal.timeout(8000) });
}
async function json(response: Response) {
  if (!response.ok)
    throw new Problem(
      response.status === 401 || response.status === 403 ? "authorization" : "provider_error",
    );
  return response.json() as Promise<unknown>;
}
async function tokens(env: Env, fetcher: Fetch, grant: Record<string, string>) {
  const response = await request(fetcher, authUrl, {
    method: "POST",
    body: new URLSearchParams({
      ...grant,
      client_id: required(env, "TUTOR_GOOGLE_CLIENT_ID"),
      client_secret: required(env, "TUTOR_GOOGLE_CLIENT_SECRET"),
    }),
  });
  if (!response.ok)
    throw new Problem(
      response.status === 400 || response.status === 401 ? "reconnect" : "provider_error",
    );
  return z
    .object({
      access_token: z.string(),
      refresh_token: z.string().optional(),
      scope: z.string().optional(),
    })
    .parse(await response.json());
}
async function access(env: Env, fetcher: Fetch, g: Context) {
  if (!g.secret) throw new Problem("disconnected");
  checkConnection(env, g.subject, g.calendar_id);
  return (
    await tokens(env, fetcher, {
      grant_type: "refresh_token",
      refresh_token: await unseal(env, g.secret),
    })
  ).access_token;
}
const dateTime = z.string().datetime({ offset: true });
async function busy(fetcher: Fetch, token: string, ids: string[], from: string, to: string) {
  if (!ids.length || ids.length > 50) throw new Problem("sources");
  const raw = await json(
    await request(fetcher, api + "/freeBusy", {
      method: "POST",
      headers: headers(token),
      body: JSON.stringify({ timeMin: from, timeMax: to, items: ids.map((id) => ({ id })) }),
    }),
  );
  const data = z
    .object({
      calendars: z.record(
        z.string(),
        z.object({
          errors: z.array(z.unknown()).optional(),
          busy: z.array(z.object({ start: dateTime, end: dateTime })),
        }),
      ),
    })
    .parse(raw);
  return ids.flatMap((id) => {
    const extra = Object.keys(data.calendars).filter((k) => !ids.includes(k));
    const c =
      data.calendars[id] ??
      (id === "primary" && extra.length === 1 ? data.calendars[extra[0]!] : undefined);
    if (!c || c.errors?.length || c.busy.some((x) => Date.parse(x.start) >= Date.parse(x.end)))
      throw new Problem("source_unavailable");
    return c.busy;
  });
}
const kind = (e: unknown) => (e instanceof Problem ? e.kind : "unavailable");
export async function refreshGoogle(env: Env, service: Service, fetcher: Fetch = fetch) {
  const g = ctxSchema.parse(await service("context"));
  return refreshContext(env, service, fetcher, g);
}
async function refreshContext(env: Env, service: Service, fetcher: Fetch, g: Context) {
  const started = Date.now(),
    from = iso(started - 2 * 86400000),
    to = iso(started + (g.horizon + 3) * 86400000);
  const base = { generation: g.generation, started: iso(started), from, to };
  try {
    checkSources(env, g.sources);
    const token = await access(env, fetcher, g);
    const intervals = await busy(fetcher, token, g.sources, from, to);
    if (!(await service("snapshot", { ...base, busy: intervals })))
      throw new Problem("configuration_changed");
    return { g, token };
  } catch (e) {
    await service("snapshot", { ...base, error: kind(e), busy: [] });
    throw e;
  }
}
async function applyJob(
  fetcher: Fetch,
  g: Context,
  token: string,
  j: Job,
  snapshotReady: boolean,
  service: Service,
) {
  const coll = api + "/calendars/" + encodeURIComponent(j.calendar) + "/events";
  const item = coll + "/" + j.event;
  const read = await request(fetcher, item + "?fields=" + encodeURIComponent(fields), {
    headers: headers(token),
  });
  const missing = read.status === 404 || read.status === 410;
  const event = missing ? null : eventSchema.parse(await json(read));
  const absent = !event || event.status === "cancelled";
  if (event?.status === "cancelled" && event.attendees?.length) checkAttendee(event, j.email);
  if (event?.status === "cancelled" && j.operation === "create")
    throw new Problem("event_identity");
  if (j.state === "cancelled" && j.operation === "retitle") return { result: "ok" };
  if (absent && j.operation === "cancel") {
    if (read.status === 404) {
      const cal = z
        .object({ id: z.string() })
        .parse(
          await json(
            await request(
              fetcher,
              api + "/calendars/" + encodeURIComponent(j.calendar) + "?fields=id",
              { headers: headers(token) },
            ),
          ),
        );
      if (cal.id !== j.calendar) throw new Problem("calendar_unavailable");
    }
    return { result: "ok" };
  }
  const meta = event?.extendedProperties?.private;
  if (!absent && (event?.id !== j.event || meta?.["lmsBooking"] !== j.booking_id))
    throw new Problem("event_identity");
  const invitation = event?.attendees?.[0]?.responseStatus ?? "needsAction";
  if (event && !absent) {
    checkAttendee(event, j.email);
    const revision = meta?.["lmsRevision"];
    if (!revision || !/^[1-9][0-9]*$/.test(revision)) throw new Problem("event_identity");
    if (Number(revision) > j.revision) throw new Problem("version_ahead");
    if (revision === String(j.revision)) {
      if (j.operation === "cancel" || !matches(event, j.expected_title, j.proposed_start))
        throw new Problem("external_change");
      return { result: "ok", invitation };
    }
    if (revision !== String(j.prior_revision) || !matches(event, j.prior_title, j.prior_start))
      throw new Problem("external_change");
  }
  if (!absent && !event?.etag) throw new Problem("etag_missing");
  if (absent && j.operation !== "create") throw new Problem("event_missing");
  if (j.operation === "create" && !absent) throw new Problem("event_identity");
  if (j.operation === "create" || j.operation === "move") {
    if (!snapshotReady) throw new Problem("source_unavailable");
    const t = Date.parse(j.proposed_start),
      margin = j.buffer * 60000;
    const observed = { generation: g.generation, started: iso(Date.now()) };
    let intervals;
    try {
      intervals = await busy(
        fetcher,
        token,
        g.sources,
        iso(t - margin),
        iso(t + 10800000 + margin),
      );
    } catch (e) {
      await service("snapshot", { ...observed, busy: [], error: kind(e) });
      throw e;
    }
    if (intervals.length) {
      await service("observed_busy", { ...observed, busy: intervals });
      // After a timed-out write a missing event may still be in flight. Keep the hold for reconciliation.
      if (j.attempts > 1) throw new Problem("busy_uncertain");
      return { result: "conflict" };
    }
  }
  const h: Record<string, string> = headers(token);
  if (event?.etag) h["If-Match"] = event.etag;
  const patch: Record<string, unknown> = {
    summary: j.expected_title,
    extendedProperties: { private: { lmsBooking: j.booking_id, lmsRevision: String(j.revision) } },
  };
  if (j.operation === "create" || j.operation === "move") {
    patch["start"] = { dateTime: iso(Date.parse(j.proposed_start)) };
    patch["end"] = { dateTime: iso(Date.parse(j.proposed_start) + 10800000) };
  }
  if (j.operation === "create")
    Object.assign(patch, {
      id: j.event,
      visibility: "private",
      guestsCanModify: false,
      guestsCanInviteOthers: false,
      guestsCanSeeOtherGuests: false,
      attendees: [{ email: j.email }],
    });
  const query = "?sendUpdates=all&fields=" + encodeURIComponent(fields);
  await writeGuard(service, j);
  const response = await request(fetcher, (j.operation === "create" ? coll : item) + query, {
    method: j.operation === "create" ? "POST" : j.operation === "cancel" ? "DELETE" : "PATCH",
    headers: h,
    ...(j.operation === "cancel" ? {} : { body: JSON.stringify(patch) }),
  });
  if (!response.ok)
    throw new Problem(
      response.status === 412 || response.status === 409
        ? "reconcile"
        : response.status === 403
          ? "authorization"
          : "provider_error",
    );
  if (j.operation === "cancel") return { result: "ok" };
  const saved = eventSchema.parse(await response.json());
  checkAttendee(saved, j.email);
  if (
    !matches(saved, j.expected_title, j.proposed_start) ||
    saved.extendedProperties?.private?.["lmsBooking"] !== j.booking_id ||
    saved.id !== j.event ||
    saved.status === "cancelled" ||
    saved.extendedProperties?.private?.["lmsRevision"] !== String(j.revision)
  )
    throw new Problem("reconcile");
  return { result: "ok", invitation: saved.attendees?.[0]?.responseStatus ?? invitation };
}
function checkDelivery(env: Env, calendar: string, email: string) {
  if (live(env)) return;
  const allowed = (env["TUTOR_GOOGLE_TEST_EMAILS"] ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (calendar !== env["TUTOR_GOOGLE_TEST_CALENDAR_ID"] || !allowed.includes(email.toLowerCase()))
    throw new Problem("test_recipient");
}
export async function tickGoogle(env: Env, service: Service, fetcher: Fetch = fetch, run?: string) {
  // Reconciliation of an already-applied write and cancellation do not need FreeBusy.
  // A source failure still closes the public projection. Each new write checks its exact interval.
  const g = ctxSchema.parse(await service("context"));
  const jobs: { id: string; result: string; acknowledged: boolean }[] = [];
  if (!g.secret || !g.booking_enabled)
    return { state: g.secret ? "gate_closed" : "disconnected", jobs };
  let snapshotReady = true;
  let token: string;
  try {
    ({ token } = await refreshContext(env, service, fetcher, g));
  } catch {
    snapshotReady = false;
    token = await access(env, fetcher, g);
  }
  const deadline = Date.now() + 35000;
  for (let i = 0; i < 12 && Date.now() < deadline; i++) {
    const row = await service("claim");
    if (!row) break;
    const j = jobSchema.parse(row);
    if (j.generation !== g.generation) break;
    let result;
    try {
      checkConnection(env, g.subject, j.calendar);
      checkSources(env, g.sources);
      checkDelivery(env, j.calendar, j.email);
      await writeGuard(service, j);
      result = await applyJob(fetcher, g, token, j, snapshotReady, service);
    } catch (e) {
      result = { result: "retry", error: kind(e) };
    }
    const ack = await service("finish", {
      ...result,
      id: j.request_id,
      lease: j.lease,
      generation: j.generation,
    });
    const outcome = {
      id: j.request_id,
      result: ack === "held" ? "held" : result.result,
      acknowledged: ack === true,
    };
    jobs.push(outcome);
    if (run) console.info("tutor_worker_job", JSON.stringify({ run, ...outcome }));
  }
  if (Date.now() < deadline && g.booking_enabled) {
    const row = await service("rsvp_due");
    if (row) {
      const r = z
        .object({
          id: z.string(),
          event: z.string(),
          start: dateTime,
          email: z.string(),
          prior_title: z.string().nullable(),
          prior_revision: z.number().nullable(),
          calendar: z.string(),
          revision: z.number(),
          generation: z.number(),
        })
        .parse(row);
      if (r.generation === g.generation) {
        checkConnection(env, g.subject, r.calendar);
        checkDelivery(env, r.calendar, r.email);
        const resp = await request(
          fetcher,
          api +
            "/calendars/" +
            encodeURIComponent(r.calendar) +
            "/events/" +
            r.event +
            "?fields=" +
            encodeURIComponent(fields),
          { headers: headers(token) },
        );
        if (resp.ok) {
          const e = eventSchema.parse(await resp.json());
          let issue: string | undefined;
          try {
            checkAttendee(e, r.email);
            if (
              e.id !== r.event ||
              e.extendedProperties?.private?.["lmsBooking"] !== r.id ||
              e.extendedProperties?.private?.["lmsRevision"] !== String(r.prior_revision) ||
              e.status === "cancelled" ||
              !matches(e, r.prior_title, r.start)
            )
              throw new Problem("external_change");
          } catch (error) {
            issue = kind(error);
          }
          await service("rsvp_save", {
            id: r.id,
            revision: r.revision,
            generation: r.generation,
            ...(issue
              ? { error: issue }
              : { invitation: e.attendees?.[0]?.responseStatus ?? "needsAction" }),
          });
        } else if (resp.status === 404 || resp.status === 410) {
          await service("rsvp_save", { ...r, error: "event_missing" });
        }
      }
    }
  }
  return { state: snapshotReady ? "ready" : "source_unavailable", jobs };
}
function rpcFactory(env: Env, fetcher: Fetch) {
  const url = required(env, "VITE_SUPABASE_URL"),
    pub = required(env, "VITE_SUPABASE_PUBLISHABLE_KEY");
  const ref = tutorDbRef(env, live(env));
  if (!ref) throw new Problem("database_boundary");
  const call = async (name: string, args: unknown, bearer?: string) => {
    const key = bearer ? pub : required(env, "TUTOR_SUPABASE_SERVICE_ROLE_KEY");
    const resp = await request(fetcher, url + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: { ...headers(bearer ?? key), apikey: key },
      body: JSON.stringify(args),
    });
    if (!resp.ok)
      throw new Problem(
        resp.status === 401 || resp.status === 403 ? "forbidden" : "database",
        resp.status === 401 || resp.status === 403 ? 403 : 409,
      );
    return resp.json() as Promise<unknown>;
  };
  let checked = false;
  return async (name: string, args: unknown, bearer?: string) => {
    if (!checked && !live(env)) {
      const id = required(env, "TUTOR_TEST_DB_ID");
      if (
        !z.string().uuid().safeParse(id).success ||
        (await call("kmove_google_service", { op: "test_identity", arg: {} })) !== id
      )
        throw new Problem("database_boundary");
      checked = true;
    }
    if (name === "preflight") return { project_ref: ref, isolated_test_db: checked };
    return call(name, args, bearer);
  };
}
const prefix = "/api/tutoring/google/";
const cookie = "__Host-kmove-gcal";
const cookieEnd = "; Path=/; Secure; HttpOnly; SameSite=Lax";
export async function serveTutorGoogle(req: Request, env: Env, fetcher: Fetch = fetch) {
  const url = new URL(req.url);
  if (!url.pathname.startsWith(prefix)) return null;
  const op = url.pathname.slice(prefix.length);
  const response = (data: unknown, status = 200, extra: Record<string, string> = {}) =>
    Response.json(data, {
      status,
      headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", ...extra },
    });
  try {
    const rpc = rpcFactory(env, fetcher);
    const service: Service = (op, arg = {}) => rpc("kmove_google_service", { op, arg });
    if (op === "preview-db" && env["VERCEL_ENV"] === "preview" && req.method === "GET") {
      await rpc("preflight", {});
      return response({ ref: tutorDbRef(env) });
    }
    if (op === "tick" || op === "preflight") {
      if (
        req.method !== "POST" ||
        req.headers.get("authorization") !== "Bearer " + required(env, "TUTOR_GOOGLE_WORKER_SECRET")
      )
        throw new Problem("forbidden", 403);
      if (op === "preflight") return response(await rpc("preflight", {}));
      const run = req.headers.get("x-tutor-run-id") ?? crypto.randomUUID();
      if (!z.string().uuid().safeParse(run).success) throw new Problem("invalid_run_id", 400);
      try {
        const report = { run, ...(await tickGoogle(env, service, fetcher, run)) };
        console.info("tutor_worker", JSON.stringify(report));
        return response(report);
      } catch (error) {
        console.error("tutor_worker", JSON.stringify({ run, error: kind(error) }));
        return response({ run, error: kind(error) }, 503);
      }
    }
    const callback = required(env, "TUTOR_GOOGLE_REDIRECT_URI");
    if (op === "callback" && req.method === "GET") {
      const state = url.searchParams.get("state"),
        code = url.searchParams.get("code");
      if (
        !code ||
        !state ||
        !req.headers
          .get("cookie")
          ?.split(/;\s*/)
          .includes(cookie + "=" + state)
      )
        throw new Problem("oauth_state", 400);
      const o = z
        .object({ owner_id: z.string(), verifier: z.string() })
        .parse(await service("oauth_consume", { state }));
      const g = ctxSchema.parse(await service("context"));
      const t = await tokens(env, fetcher, {
        grant_type: "authorization_code",
        code,
        redirect_uri: callback,
        code_verifier: await unseal(env, o.verifier),
      });
      if (!t.refresh_token || !scopes.every((s) => t.scope?.split(" ").includes(s)))
        throw new Problem("consent", 400);
      const identity = z.object({ sub: z.string() }).parse(
        await json(
          await request(fetcher, "https://openidconnect.googleapis.com/v1/userinfo", {
            headers: headers(t.access_token),
          }),
        ),
      );
      if ((g.subject && identity.sub !== g.subject) || (g.owner_id && g.owner_id !== o.owner_id))
        throw new Problem("original_account", 403);
      const target = live(env) ? g.calendar_id : required(env, "TUTOR_GOOGLE_TEST_CALENDAR_ID");
      checkConnection(env, identity.sub, g.calendar_id ?? target);
      const sources = !live(env) ? (g.subject ? g.sources : testSources(env)) : undefined;
      if (sources) checkSources(env, sources);
      const cal = target
        ? await request(fetcher, api + "/calendars/" + encodeURIComponent(target) + "?fields=id", {
            headers: headers(t.access_token),
          })
        : await request(fetcher, api + "/calendars?fields=id", {
            method: "POST",
            headers: headers(t.access_token),
            body: JSON.stringify({ summary: "TUTORING 수업 예약", timeZone: "Asia/Seoul" }),
          });
      const { id } = z.object({ id: z.string() }).parse(await json(cal));
      if (target && id !== target) throw new Problem("calendar_unavailable");
      await service("connect", {
        ...(sources ? { sources } : {}),
        generation: g.generation,
        owner: o.owner_id,
        subject: identity.sub,
        secret: await seal(env, t.refresh_token),
        calendar: id,
      });
      return new Response(null, {
        status: 303,
        headers: {
          Location: new URL("/tutoring", callback).href,
          "Referrer-Policy": "no-referrer",
          "Cache-Control": "no-store",
          "Set-Cookie": cookie + "=; Max-Age=0" + cookieEnd,
        },
      });
    }
    if (req.method !== "POST" || req.headers.get("origin") !== url.origin)
      throw new Problem("forbidden", 403);
    const bearer = req.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (!bearer) throw new Problem("forbidden", 403);
    const role = await rpc("kmove_tutoring_role", {}, bearer);
    if (role !== "instructor" && !(op === "refresh" && role === "student"))
      throw new Problem("forbidden", 403);
    if (op === "refresh") {
      if (role === "student") {
        const permissions = z
          .object({ can_book: z.boolean().optional() })
          .parse(await rpc("kmove_tutor_dashboard", {}, bearer));
        if (!permissions.can_book) throw new Problem("forbidden", 403);
      }
      await refreshGoogle(env, service, fetcher);
      return response({ ok: true });
    }
    const auth = await request(fetcher, required(env, "VITE_SUPABASE_URL") + "/auth/v1/user", {
      headers: { ...headers(bearer), apikey: required(env, "VITE_SUPABASE_PUBLISHABLE_KEY") },
    });
    const { id: owner } = z.object({ id: z.string().uuid() }).parse(await json(auth));
    const g = ctxSchema.parse(await service("context"));
    if (g.owner_id && g.owner_id !== owner) throw new Problem("original_account", 403);
    if (op === "start") {
      if (!live(env)) {
        required(env, "TUTOR_GOOGLE_TEST_INSTRUCTOR_SUB");
        checkSources(env, testSources(env));
      }
      if (new URL(callback).origin !== url.origin) throw new Problem("redirect_configuration");
      const verifier = rand(),
        state = rand(),
        challenge = b64(
          new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
        );
      await service("oauth_start", { owner, state, verifier: await seal(env, verifier) });
      const dest = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      dest.search = new URLSearchParams({
        scope: scopes.join(" "),
        response_type: "code",
        client_id: required(env, "TUTOR_GOOGLE_CLIENT_ID"),
        redirect_uri: callback,
        access_type: "offline",
        prompt: "consent",
        state,
        code_challenge: challenge,
        code_challenge_method: "S256",
      }).toString();
      return response({ url: dest.href }, 200, {
        "Set-Cookie": cookie + "=" + state + "; Max-Age=600" + cookieEnd,
      });
    }
    if (op === "sources") {
      const { sources } = z
        .object({ sources: z.array(z.string().trim().min(1).max(320)).min(1).max(50) })
        .parse(await req.json());
      checkSources(env, sources);
      if (sources.includes(g.calendar_id ?? "") || new Set(sources).size !== sources.length)
        throw new Problem("sources", 400);
      await busy(
        fetcher,
        await access(env, fetcher, g),
        sources,
        iso(Date.now()),
        iso(Date.now() + 3600000),
      );
      await service("sources", { generation: g.generation, owner, sources });
      await refreshGoogle(env, service, fetcher);
      return response({ ok: true });
    }
    if (op === "disconnect") {
      if (g.secret) checkConnection(env, g.subject, g.calendar_id);
      await service("disconnect", { generation: g.generation, owner });
      if (g.secret) {
        const revoked = await request(fetcher, "https://oauth2.googleapis.com/revoke", {
          method: "POST",
          body: new URLSearchParams({ token: await unseal(env, g.secret) }),
        });
        if (!revoked.ok && revoked.status !== 400) throw new Problem("revocation_failed");
      }
      return response({ ok: true });
    }
    if (op === "retry") {
      const { id } = z.object({ id: z.string().uuid() }).parse(await req.json());
      await service("retry", { id });
      await tickGoogle(env, service, fetcher);
      return response({ ok: true });
    }
    return response({ error: "not_found" }, 404);
  } catch (e) {
    return response({ error: kind(e) }, e instanceof Problem ? e.status : 503);
  }
}
