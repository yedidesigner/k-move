import { describe, expect, it, vi } from "vitest";
import { createInviteStudentHandler } from "../../supabase/functions/kmove-invite-student/handler";

function fixture() {
  const ready = {
    found: true,
    user_id: "student-id",
    login_ready: true,
    temporary_password: true,
    provisioned: false,
  };
  const getUser = vi
    .fn()
    .mockResolvedValue({ data: { user: { id: "instructor-id" } }, error: null });
  const getProfile = vi.fn().mockResolvedValue({ data: { role: "instructor" }, error: null });
  const createUser = vi
    .fn()
    .mockResolvedValue({ data: { user: { id: "student-id" } }, error: null });
  const updateUserById = vi.fn();
  const signInWithOtp = vi.fn();
  const generateLink = vi.fn();
  const rpc = vi.fn().mockResolvedValue({ data: ready, error: null });
  const client = {
    auth: { getUser, admin: { createUser, updateUserById, generateLink }, signInWithOtp },
    getProfile,
    rpc,
  };
  const createClient = vi.fn().mockReturnValue(client);
  const environment: Record<string, string> = {
    SUPABASE_URL: "https://project.example.test",
    SUPABASE_SERVICE_ROLE_KEY: "test-service-key",
    SUPABASE_ANON_KEY: "test-public-key",
  };
  const handler = createInviteStudentHandler({ createClient, getEnv: (name) => environment[name] });
  return {
    handler,
    ready,
    getUser,
    getProfile,
    createUser,
    updateUserById,
    signInWithOtp,
    generateLink,
    rpc,
    createClient,
  };
}

function request(
  body: unknown = { name: "테스트학생", email: "student@example.test" },
  authorized = true,
) {
  return new Request("https://project.example.test/functions/v1/kmove-invite-student", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authorized ? { Authorization: "Bearer instructor-jwt" } : {}),
    },
    body: JSON.stringify(body),
  });
}

function expectNoMailOrPasswordReset(f: ReturnType<typeof fixture>) {
  expect(f.signInWithOtp).not.toHaveBeenCalled();
  expect(f.generateLink).not.toHaveBeenCalled();
  expect(f.updateUserById).not.toHaveBeenCalled();
}

describe("TUTORING instructor registration", () => {
  it("creates a confirmed temporary-PIN account without an Origin header or email link", async () => {
    const f = fixture();
    f.rpc.mockResolvedValueOnce({ data: { found: false }, error: null });
    const response = await f.handler(
      request({ name: "  Ａｌｉｃｅ  ", email: "  STUDENT@EXAMPLE.TEST  ", student_type: "guest" }),
    );

    expect(response.status).toBe(200);
    expect(f.createUser).toHaveBeenCalledExactlyOnceWith({
      email: "student@example.test",
      password: "Kmove:1234",
      email_confirm: true,
      user_metadata: { username: "Alice" },
      app_metadata: { kmove_external_type: "private", kmove_invited_by: "instructor-id" },
    });
    expect(f.rpc).toHaveBeenCalledTimes(2);
    expect(f.rpc).toHaveBeenNthCalledWith(1, "kmove_ensure_private_invitation", {
      p_name: "Alice",
      p_email: "student@example.test",
    });
    expect(await response.json()).toEqual({
      created: true,
      login_ready: true,
      temporary_password: true,
      already_registered: false,
      email_sent: false,
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expectNoMailOrPasswordReset(f);
  });

  it.each([true, false])(
    "preserves an existing account with temporary_password=%s on repeat registration",
    async (temporaryPassword) => {
      const f = fixture();
      f.rpc.mockResolvedValue({
        data: { ...f.ready, temporary_password: temporaryPassword },
        error: null,
      });
      const response = await f.handler(request());

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        created: true,
        login_ready: true,
        temporary_password: temporaryPassword,
        already_registered: true,
        email_sent: false,
      });
      expect(f.createUser).not.toHaveBeenCalled();
      expect(f.rpc).toHaveBeenCalledTimes(1);
      expect(f.getUser).toHaveBeenCalledExactlyOnceWith("instructor-jwt");
      expect(f.getProfile).toHaveBeenCalledExactlyOnceWith("instructor-id");
      expect(f.createClient).toHaveBeenNthCalledWith(
        2,
        "https://project.example.test",
        "test-public-key",
        {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: "Bearer instructor-jwt" } },
        },
      );
      expectNoMailOrPasswordReset(f);
    },
  );

  it("recovers a simultaneous duplicate-email creation using the guarded RPC", async () => {
    const f = fixture();
    f.rpc.mockResolvedValueOnce({ data: { found: false }, error: null });
    f.createUser.mockResolvedValue({ data: { user: null }, error: { code: "email_exists" } });
    const response = await f.handler(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ login_ready: true, already_registered: true });
    expect(f.rpc).toHaveBeenCalledTimes(2);
    expect(f.createUser).toHaveBeenCalledTimes(1);
    expectNoMailOrPasswordReset(f);
  });

  it("does not report a failed account creation as a ready student", async () => {
    const f = fixture();
    f.rpc.mockResolvedValue({ data: { found: false }, error: null });
    f.createUser.mockResolvedValue({ data: { user: null }, error: { code: "email_exists" } });
    const response = await f.handler(request());

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: expect.any(String) });
    expect(f.rpc).toHaveBeenCalledTimes(2);
    expectNoMailOrPasswordReset(f);
  });

  it("fails closed when enrollment does not belong to the newly created Auth ID", async () => {
    const f = fixture();
    f.rpc.mockResolvedValueOnce({ data: { found: false }, error: null });
    f.createUser.mockResolvedValue({ data: { user: { id: "different-created-id" } }, error: null });
    const response = await f.handler(request());

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: expect.any(String) });
    expectNoMailOrPasswordReset(f);
  });

  it("rejects inactive enrollment without creating or resetting an account", async () => {
    const f = fixture();
    f.rpc.mockResolvedValue({ data: { ...f.ready, login_ready: false }, error: null });
    const response = await f.handler(request());

    expect(response.status).toBe(409);
    expect(f.createUser).not.toHaveBeenCalled();
    expectNoMailOrPasswordReset(f);
  });

  it.each(["23514", "42501", "XX000"])(
    "never creates an account after RPC rejection %s",
    async (code) => {
      const f = fixture();
      f.rpc.mockResolvedValue({ data: null, error: { code } });
      const response = await f.handler(request());

      expect(response.status).toBe(code === "XX000" ? 500 : 409);
      expect(f.createUser).not.toHaveBeenCalled();
      expectNoMailOrPasswordReset(f);
    },
  );

  it("fails closed on a missing enrollment response instead of creating a duplicate", async () => {
    const f = fixture();
    f.rpc.mockResolvedValue({ data: null, error: null });
    const response = await f.handler(request());

    expect(response.status).toBe(500);
    expect(f.createUser).not.toHaveBeenCalled();
    expectNoMailOrPasswordReset(f);
  });

  it("requires a caller JWT before initializing privileged clients", async () => {
    const f = fixture();
    const response = await f.handler(request(undefined, false));

    expect(response.status).toBe(401);
    expect(f.createClient).not.toHaveBeenCalled();
    expect(f.rpc).not.toHaveBeenCalled();
    expect(f.createUser).not.toHaveBeenCalled();
  });

  it("rejects an invalid caller JWT before checking role or provisioning", async () => {
    const f = fixture();
    f.getUser.mockResolvedValue({ data: { user: null }, error: { message: "invalid JWT" } });
    const response = await f.handler(request());

    expect(response.status).toBe(401);
    expect(f.getProfile).not.toHaveBeenCalled();
    expect(f.rpc).not.toHaveBeenCalled();
    expect(f.createUser).not.toHaveBeenCalled();
  });

  it("rejects a student caller before the enrollment RPC or Auth creation", async () => {
    const f = fixture();
    f.getProfile.mockResolvedValue({ data: { role: "student" }, error: null });
    const response = await f.handler(request());

    expect(response.status).toBe(403);
    expect(f.rpc).not.toHaveBeenCalled();
    expect(f.createUser).not.toHaveBeenCalled();
    expectNoMailOrPasswordReset(f);
  });

  it.each([
    null,
    { name: "테스트학생", email: "student@login.kmove.local" },
    { name: "테스트학생", email: "student@example.test", student_type: "regular" },
  ])("rejects unsupported registration input before provisioning: %j", async (body) => {
    const f = fixture();
    const response = await f.handler(request(body));

    expect(response.status).toBe(400);
    expect(f.rpc).not.toHaveBeenCalled();
    expect(f.createUser).not.toHaveBeenCalled();
    expectNoMailOrPasswordReset(f);
  });
});
