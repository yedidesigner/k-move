import { webcrypto } from "node:crypto";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { serveTutorGoogle } from "../server/tutor-google";
beforeEach(() => vi.stubGlobal("crypto", webcrypto));
afterEach(() => vi.unstubAllGlobals());
const origin = "https://lms.example",
  path = "/api/tutoring/google/";
const env = {
  VITE_SUPABASE_URL: "https://db.example",
  VITE_SUPABASE_PUBLISHABLE_KEY: "fixture-public",
  TUTOR_SUPABASE_SERVICE_ROLE_KEY: "fixture-service",
  TUTOR_GOOGLE_CLIENT_ID: "client",
  TUTOR_GOOGLE_CLIENT_SECRET: "fixture-client-secret",
  TUTOR_GOOGLE_REDIRECT_URI: origin + path + "callback",
  TUTOR_GOOGLE_TOKEN_KEY: Buffer.alloc(32, 4).toString("base64"),
  TUTOR_GOOGLE_WORKER_SECRET: "fixture-cron",
};
function fixture(role = "instructor") {
  const states = new Map<string, Record<string, string>>();
  let context = {
    owner_id: null,
    subject: null,
    secret: null,
    calendar_id: null,
    sources: ["primary"],
    generation: 0,
    horizon: 28,
    buffer: 30,
    booking_enabled: false,
  } as Record<string, unknown>;
  const teacher = "12345678-1234-4000-8000-123456789012";
  const seen: string[] = [];
  const mock: typeof fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    seen.push(url.hostname + url.pathname);
    if (url.hostname === "db.example") {
      const p = url.pathname.split("/").pop();
      if (p === "user") return Response.json({ id: teacher });
      if (p === "kmove_tutoring_role") return Response.json(role);
      if (p === "kmove_tutor_dashboard") return Response.json({ can_book: false });
      expect(p).toBe("kmove_google_service");
      expect(new Headers(init.headers).get("Authorization")).toBe("Bearer fixture-service");
      const { op, arg } = JSON.parse(String(init.body));
      if (op === "context") return Response.json(context);
      if (op === "oauth_start") {
        states.set(arg.state, { owner_id: arg.owner, verifier: arg.verifier });
        return Response.json(true);
      }
      if (op === "oauth_consume") {
        const o = states.get(arg.state);
        states.delete(arg.state);
        return o ? Response.json(o) : Response.json({}, { status: 403 });
      }
      if (op === "connect") {
        context = {
          ...context,
          secret: arg.secret,
          owner_id: arg.owner,
          subject: arg.subject,
          calendar_id: arg.calendar,
          generation: 1,
        };
        return Response.json(true);
      }
      if (op === "disconnect") {
        context["secret"] = null;
        return Response.json(true);
      }
    }
    if (url.hostname === "oauth2.googleapis.com" && url.pathname === "/token") {
      const body = init.body as URLSearchParams;
      expect(body.get("code_verifier")).toHaveLength(43);
      expect(body.get("redirect_uri")).toBe(env.TUTOR_GOOGLE_REDIRECT_URI);
      return Response.json({
        access_token: "test-access",
        refresh_token: "test-refresh",
        scope:
          "openid https://www.googleapis.com/auth/calendar.app.created https://www.googleapis.com/auth/calendar.events.freebusy",
      });
    }
    if (url.hostname === "openidconnect.googleapis.com")
      return Response.json({ sub: "mock-account" });
    if (url.pathname === "/calendar/v3/calendars") {
      expect(init.method).toBe("POST");
      return Response.json({ id: "dedicated" });
    }
    if (url.pathname === "/revoke") {
      expect((init.body as URLSearchParams).get("token")).toBe("test-refresh");
      return new Response(null, { status: 200 });
    }
    throw Error("Unexpected test call");
  };
  const req = (op: string, o: RequestInit = {}) =>
    serveTutorGoogle(
      new Request(origin + path + op, {
        method: "POST",
        headers: { origin, Authorization: "Bearer test-session" },
        ...o,
      }),
      env,
      mock,
    );
  return { req, seen, states, context: () => context };
}
describe("instructor Calendar consent", () => {
  it("uses one-time browser-bound state, PKCE, narrow scopes and encrypted refresh tokens", async () => {
    const f = fixture();
    const start = (await f.req("start"))!;
    expect(start.status).toBe(200);
    const dest = new URL((await start.json()).url);
    expect(dest.searchParams.get("code_challenge_method")).toBe("S256");
    expect(dest.searchParams.get("scope")?.split(" ")).toHaveLength(3);
    const cookie = start.headers.get("set-cookie")!;
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    const callback = "callback?code=test&state=" + dest.searchParams.get("state");
    expect((await f.req(callback, { method: "GET", headers: {} }))?.status).toBe(400);
    const opts = { method: "GET", headers: { cookie: cookie.split(";")[0]! } };
    const success = (await f.req(callback, opts))!;
    expect(success.status).toBe(303);
    expect(success.headers.get("location")).toBe(origin + "/tutoring");
    expect(f.context()["secret"]).not.toContain("test-refresh");
    expect(String(f.context()["secret"]).split(".")).toHaveLength(2);
    expect((await f.req(callback, opts))?.status).toBe(403);
    expect((await f.req("disconnect"))?.status).toBe(200);
    expect(f.context()["secret"]).toBeNull();
  });
  it("rejects students, cross-origin mutations and unauthenticated worker runs before contacting Google", async () => {
    const f = fixture("student");
    for (const op of ["start", "disconnect", "retry", "sources", "refresh", "tick"])
      expect((await f.req(op))?.status).toBe(403);
    expect(
      (
        await f.req("start", {
          headers: { origin: "https://other.example", Authorization: "Bearer test-session" },
        })
      )?.status,
    ).toBe(403);
    expect(f.seen.every((s) => s.startsWith("db.example/"))).toBe(true);
  });
});
