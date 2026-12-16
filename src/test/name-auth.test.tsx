import { createHash, webcrypto } from "node:crypto";
import type { ReactNode } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "@/lib/auth";

const db = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  setSession: vi.fn(),
  updateUser: vi.fn(),
  invoke: vi.fn(),
  rpc: vi.fn(),
  unsubscribe: vi.fn(),
  profile: vi.fn(),
  listener: null as null | ((_event: string, session: { user: { id: string; email: string; app_metadata?: Record<string, unknown> } } | null) => void),
}));
vi.mock("@/lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    auth: {
      getSession: db.getSession,
      signInWithPassword: db.signInWithPassword,
      setSession: db.setSession,
      updateUser: db.updateUser,
      onAuthStateChange: (listener: NonNullable<typeof db.listener>) => { db.listener = listener; return { data: { subscription: { unsubscribe: db.unsubscribe } } }; },
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: db.profile }) }) }),
    functions: { invoke: db.invoke },
    rpc: db.rpc,
  }),
}));

const account = { id: "test-account", email: "existing@login.kmove.local" };
const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  db.listener = null;
  db.profile.mockReset().mockResolvedValue({ data: { role: "student" }, error: null });
  db.getSession.mockReset().mockResolvedValue({ data: { session: { user: account } }, error: null });
  db.signInWithPassword.mockReset().mockResolvedValue({ data: { user: account }, error: null });
  db.updateUser.mockReset().mockResolvedValue({ data: { user: account }, error: null });
  db.setSession.mockReset().mockResolvedValue({ data: { user: account }, error: null });
  db.invoke.mockReset().mockResolvedValue({ data: { access_token: "test-access", refresh_token: "test-refresh" }, error: null });
  db.rpc.mockReset().mockResolvedValue({ data: false, error: null });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function authenticatedState() {
  const { result } = renderHook(useAuth, { wrapper });
  await waitFor(() => expect(result.current.status).toBe("student"));
  return result;
}

describe("Name login compatibility and password verification", () => {
  it.each(["강예지", "tomset", "홍길동", "홍길순"])("preserves existing credential mapping for %s", async name => {
    const result = await authenticatedState();
    await act(async () => { await result.current.signIn(name, "2479"); });
    const hash = createHash("sha256").update(name).digest("hex");
    expect(db.signInWithPassword).toHaveBeenCalledWith({ email: `${hash}@login.kmove.local`, password: "Kmove:2479" });
    expect("signUp" in result.current).toBe(false);
  });

  it("preserves login normalization without restricting legacy Latin names", async () => {
    const result = await authenticatedState();
    await act(async () => { await result.current.signIn(" ＴＯＭＳＥＴ ", "2479"); });
    const hash = createHash("sha256").update("tomset").digest("hex");
    expect(db.signInWithPassword).toHaveBeenCalledWith({ email: `${hash}@login.kmove.local`, password: "Kmove:2479" });
  });

  it("verifies the current password before updating the authenticated user's password", async () => {
    const result = await authenticatedState();
    await act(async () => { await result.current.changePassword("1111", "2479"); });
    expect(db.signInWithPassword).toHaveBeenCalledWith({ email: account.email, password: "Kmove:1111" });
    expect(db.updateUser).toHaveBeenCalledWith({ password: "Kmove:2479" });
    expect(db.signInWithPassword.mock.invocationCallOrder[0]).toBeLessThan(db.updateUser.mock.invocationCallOrder[0]!);
  });

  it("does not update a password after failed current-password verification", async () => {
    const result = await authenticatedState();
    db.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials" } });
    await expect(result.current.changePassword("1111", "2479")).rejects.toThrow("auth/current-password-incorrect");
    expect(db.updateUser).not.toHaveBeenCalled();
  });

  it("keeps a service outage distinct from incorrect credentials", async () => {
    const result = await authenticatedState();
    const outage = new Error("Network unavailable");
    db.signInWithPassword.mockResolvedValue({ error: outage });
    await expect(result.current.changePassword("1111", "2479")).rejects.toBe(outage);
    expect(db.updateUser).not.toHaveBeenCalled();
  });

  it("rejects invalid or unchanged passwords before any API request", async () => {
    const result = await authenticatedState();
    await expect(result.current.changePassword("1111", "1111")).rejects.toThrow("auth/password-unchanged");
    await expect(result.current.changePassword("1111", "12")).rejects.toThrow("auth/invalid-pin");
    await expect(result.current.changePassword("1111", "1234")).rejects.toThrow("auth/reserved-temporary-pin");
    expect(db.signInWithPassword).not.toHaveBeenCalled();
    expect(db.updateUser).not.toHaveBeenCalled();
  });

  it("propagates update failures without claiming completion", async () => {
    const result = await authenticatedState();
    const failure = new Error("Unable to update password");
    db.updateUser.mockResolvedValue({ error: failure });
    await expect(result.current.changePassword("1111", "2479")).rejects.toBe(failure);
  });

  it("does not change passwords for a signed-out session", async () => {
    db.getSession.mockResolvedValue({ data: { session: null }, error: null });
    const { result } = renderHook(useAuth, { wrapper });
    await waitFor(() => expect(result.current.status).toBe("signedOut"));
    await expect(result.current.changePassword("1111", "2479")).rejects.toThrow("auth/not-signed-in");
    expect(db.signInWithPassword).not.toHaveBeenCalled();
    expect(db.updateUser).not.toHaveBeenCalled();
  });
});

describe("Instructor-registered tutoring login", () => {
  const tutoringAccount = { id: "tutoring-student", email: "student@example.com", app_metadata: { kmove_external_type: "private" } };

  it("authenticates a real name and 1234 directly and requires PIN setup in the same session", async () => {
    db.getSession.mockResolvedValue({ data: { session: null }, error: null });
    db.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials" } });
    db.rpc.mockResolvedValue({ data: true, error: null });
    db.setSession.mockImplementation(async () => {
      db.listener!("SIGNED_IN", { user: tutoringAccount });
      return { data: { user: tutoringAccount }, error: null };
    });
    const { result } = renderHook(useAuth, { wrapper });
    await waitFor(() => expect(result.current.status).toBe("signedOut"));

    await act(async () => { await result.current.signIn(" 홍길동 ", "1234"); });

    expect(db.invoke).toHaveBeenCalledWith("kmove-tutoring-login", { body: { name: "홍길동", pin: "1234" } });
    expect(db.setSession).toHaveBeenCalledWith({ access_token: "test-access", refresh_token: "test-refresh" });
    await waitFor(() => expect(result.current.status).toBe("student"));
    expect(result.current.user?.id).toBe(tutoringAccount.id);
    expect(result.current.needsPinSetup).toBe(true);
    expect(db.rpc).toHaveBeenCalledWith("kmove_tutoring_needs_pin");
  });

  it("keeps rate limits from triggering another authentication attempt", async () => {
    const result = await authenticatedState();
    const failure = { code: "over_request_rate_limit" };
    db.signInWithPassword.mockResolvedValue({ error: failure });
    await expect(result.current.signIn("홍길동", "1234")).rejects.toBe(failure);
    expect(db.invoke).not.toHaveBeenCalled();
    expect(db.setSession).not.toHaveBeenCalled();
  });

  it("rejects an invalid tutoring PIN without installing a session", async () => {
    const result = await authenticatedState();
    db.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials" } });
    db.invoke.mockResolvedValue({ data: null, error: { context: { status: 401 } } });
    await expect(result.current.signIn("홍길동", "1234")).rejects.toThrow("auth/invalid-credential");
    expect(db.setSession).not.toHaveBeenCalled();
  });

  it.each([
    { data: null, error: new Error("lookup failed") },
    { data: null, error: null },
    { data: "false", error: null },
  ])("fails closed if setup status cannot be verified: %j", async lookup => {
    db.getSession.mockResolvedValue({ data: { session: { user: tutoringAccount } }, error: null });
    db.rpc.mockResolvedValue(lookup);
    const { result } = renderHook(useAuth, { wrapper });
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.errorDetail).toContain("비밀번호 설정 상태를 확인하지 못했습니다");
  });

  it("clears the first-login requirement after USER_UPDATED without another login", async () => {
    db.getSession.mockResolvedValue({ data: { session: { user: tutoringAccount } }, error: null });
    db.rpc.mockResolvedValue({ data: true, error: null });
    const result = await authenticatedState();
    expect(result.current.needsPinSetup).toBe(true);
    db.rpc.mockResolvedValue({ data: false, error: null });

    act(() => db.listener!("USER_UPDATED", { user: tutoringAccount }));

    await waitFor(() => expect(result.current.needsPinSetup).toBe(false));
    expect(result.current.status).toBe("student");
    expect(result.current.user?.id).toBe(tutoringAccount.id);
    expect(db.signInWithPassword).not.toHaveBeenCalled();
  });

  it("routes an established-PIN recovery session to setup until USER_UPDATED", async () => {
    db.getSession.mockResolvedValue({ data: { session: { user: tutoringAccount } }, error: null });
    const result = await authenticatedState();
    expect(result.current.needsPinSetup).toBe(false);

    act(() => db.listener!("PASSWORD_RECOVERY", { user: tutoringAccount }));

    expect(result.current.needsPinSetup).toBe(true);
    expect(result.current.isPasswordRecovery).toBe(true);
    await waitFor(() => expect(db.rpc).toHaveBeenCalledTimes(2));
    expect(result.current.needsPinSetup).toBe(true);
    act(() => db.listener!("TOKEN_REFRESHED", { user: tutoringAccount }));
    await waitFor(() => expect(db.rpc).toHaveBeenCalledTimes(3));
    expect(result.current.isPasswordRecovery).toBe(true);
    expect(result.current.needsPinSetup).toBe(true);

    act(() => db.listener!("USER_UPDATED", { user: tutoringAccount }));

    await waitFor(() => expect(result.current.needsPinSetup).toBe(false));
    expect(result.current.isPasswordRecovery).toBe(false);
    expect(result.current.status).toBe("student");
    expect(result.current.user?.id).toBe(tutoringAccount.id);
    expect(db.signInWithPassword).not.toHaveBeenCalled();
  });

  it("does not carry a recovery requirement into another student's session", async () => {
    db.getSession.mockResolvedValue({ data: { session: { user: tutoringAccount } }, error: null });
    const result = await authenticatedState();
    act(() => db.listener!("PASSWORD_RECOVERY", { user: tutoringAccount }));
    expect(result.current.needsPinSetup).toBe(true);

    act(() => db.listener!("SIGNED_IN", { user: account }));

    await waitFor(() => expect(result.current.status).toBe("student"));
    expect(result.current.user?.id).toBe(account.id);
    expect(result.current.needsPinSetup).toBe(false);
    expect(result.current.isPasswordRecovery).toBe(false);
  });
});

describe("Auth role request isolation", () => {
  it("ignores an old instructor role response after a student signs in", async () => {
    let resolveInstructor!: (value: unknown) => void;
    db.profile.mockReturnValueOnce(new Promise(resolve => { resolveInstructor = resolve; }));
    const { result } = renderHook(useAuth, { wrapper });
    await waitFor(() => expect(db.profile).toHaveBeenCalledTimes(1));
    expect(result.current.status).toBe("loading");
    act(() => db.listener!("SIGNED_IN", { user: { id: "new-student", email: "student@login.kmove.local" } }));
    await waitFor(() => expect(result.current.status).toBe("student"));
    await act(async () => resolveInstructor({ data: { role: "instructor" }, error: null }));
    expect(result.current.user?.id).toBe("new-student");
    expect(result.current.status).toBe("student");
  });

  it("does not restore a role after logout while a profile query is pending", async () => {
    let finish!: (value: unknown) => void;
    db.profile.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const { result } = renderHook(useAuth, { wrapper });
    await waitFor(() => expect(db.profile).toHaveBeenCalledTimes(1));
    act(() => db.listener!("SIGNED_OUT", null));
    expect(result.current.status).toBe("signedOut");
    expect(result.current.user).toBeNull();
    await act(async () => finish({ data: { role: "instructor" }, error: null }));
    expect(result.current.status).toBe("signedOut");
    expect(result.current.user).toBeNull();
  });

  it("ignores initial session hydration that finishes after a newer login", async () => {
    let hydrate!: (value: unknown) => void;
    db.getSession.mockReturnValueOnce(new Promise(resolve => { hydrate = resolve; }));
    const { result } = renderHook(useAuth, { wrapper });
    act(() => db.listener!("SIGNED_IN", { user: { id: "new-student", email: "student@login.kmove.local" } }));
    await waitFor(() => expect(result.current.status).toBe("student"));
    await act(async () => hydrate({ data: { session: { user: account } }, error: null }));
    expect(result.current.user?.id).toBe("new-student");
    expect(db.profile).toHaveBeenCalledTimes(1);
  });

  it("keeps the verified same-account view mounted during refresh or password verification", async () => {
    const result = await authenticatedState();
    let finish!: (value: unknown) => void;
    db.profile.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    act(() => db.listener!("SIGNED_IN", { user: account }));
    expect(result.current.status).toBe("student");
    await waitFor(() => expect(db.profile).toHaveBeenCalledTimes(2));
    expect(result.current.status).toBe("student");
    await act(async () => finish({ data: { role: "student" }, error: null }));
  });

  it("does not grant a default student role when profile verification fails", async () => {
    db.profile.mockResolvedValueOnce({ data: null, error: new Error("connection failed") });
    const { result } = renderHook(useAuth, { wrapper });
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.errorDetail).toBe("connection failed");
  });
});

it("retains active regular LMS enrollment while withholding development Quest", async () => {
  db.profile.mockResolvedValueOnce({
    data: { role: "student", kmove_enrollments: [{ student_type: "regular", status: "active" }] },
    error: null,
  });
  const result = await authenticatedState();
  expect(result.current.hasCourseEnrollment).toBe(true);
  expect(result.current.canUseQuest).toBe(false);
  expect(result.current.canChooseView).toBe(false);
});

it.each([
  ["수강생K", true, true, "regular", "active", true],
  ["수강생K", false, true, "regular", "active", false],
  ["수강생K", true, false, "regular", "active", false],
  ["수강생K", true, true, "regular", "inactive", false],
  ["수강생T", true, true, "private", "active", false],
  ["수강생C", true, true, "regular", "active", false],
] as const)("gates Quest for %s with test=%s enabled=%s type=%s state=%s", async (username, is_test, enabled, student_type, status, expected) => {
  db.profile.mockResolvedValueOnce({ data: {
    username, role: "student", kmove_classroom_accounts: [{ is_test, enabled }],
    kmove_enrollments: [{ student_type, status }],
  }, error: null }).mockResolvedValueOnce({ data: { student_type, status }, error: null });
  const result = await authenticatedState();
  expect(result.current.canUseQuest).toBe(expected);
  expect(result.current.canChooseView).toBe(false);
});

it("admits the verified instructor and resets Quest on a real student login", async () => {
  db.profile.mockResolvedValueOnce({ data: { username: "강예지", role: "instructor" }, error: null });
  const { result } = renderHook(useAuth, { wrapper });
  await waitFor(() => expect(result.current.canChooseView).toBe(true));
  expect(result.current.canUseQuest).toBe(true);
  act(() => db.listener!("SIGNED_IN", { user: { id: "student", email: "learner@example.test" } }));
  await waitFor(() => expect(result.current.status).toBe("student"));
  expect(result.current.canUseQuest).toBe(false);
});
