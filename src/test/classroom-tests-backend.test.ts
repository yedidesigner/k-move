import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  createClassroomTestsHandler,
  TEST_ACCOUNT_NAMES,
  type TestProvisioningClient,
} from "../../supabase/functions/kmove-classroom-tests/handler";

const staffId = "10000000-0000-4000-8000-000000000001";
const ids = TEST_ACCOUNT_NAMES.map((_, index) => `20000000-0000-4000-8000-00000000000${index + 1}`);
const setupToken = "c".repeat(64);
const email = (name: string) =>
  `${createHash("sha256").update(name.normalize("NFKC").toLocaleLowerCase("ko-KR")).digest("hex")}@login.kmove.local`;
type Row = {
  found: true;
  user_id: string;
  email: string;
  login_ready: boolean;
  temporary_password: boolean;
};

function fixture(missing = false) {
  const rows = new Map<string, Row>();
  if (!missing)
    TEST_ACCOUNT_NAMES.forEach((name, i) =>
      rows.set(name, {
        found: true,
        user_id: ids[i]!,
        email: email(name),
        login_ready: true,
        temporary_password: false,
      }),
    );
  const getUser = vi
    .fn<TestProvisioningClient["getUser"]>()
    .mockResolvedValue({ data: { user: { id: staffId } }, error: null });
  const getProfile = vi
    .fn<TestProvisioningClient["getProfile"]>()
    .mockResolvedValue({ data: { role: "instructor" }, error: null });
  const createUser = vi.fn<TestProvisioningClient["createUser"]>(async (input) => {
    const name = input.user_metadata.username;
    const index = TEST_ACCOUNT_NAMES.findIndex((entry) => entry === name);
    const id = ids[index]!;
    rows.set(name, {
      found: true,
      user_id: id,
      email: email(name),
      login_ready: true,
      temporary_password: true,
    });
    return { data: { user: { id } }, error: null };
  });
  const updateUserById = vi.fn<TestProvisioningClient["updateUserById"]>(async (id) => {
    for (const row of rows.values()) if (row.user_id === id) row.temporary_password = true;
    return { data: { user: { id } }, error: null };
  });
  let consumed = false;
  const authorization = { allowedAction: "prepare" };
  const rpc = vi.fn<TestProvisioningClient["rpc"]>(async (name, args) => {
    if (name === "kmove_classroom_consume_setup") {
      if (args["p_token"] !== setupToken || consumed) return { data: null, error: null };
      consumed = true;
      return {
        data: { instructor_id: staffId, allowed_action: authorization.allowedAction },
        error: null,
      };
    }
    const row = rows.get(String(args["p_name"]));
    return { data: row ? { ...row } : { found: false }, error: null };
  });
  const createAdmin = vi
    .fn()
    .mockReturnValue({ getUser, getProfile, createUser, updateUserById, rpc });
  const env: Record<string, string> = {
    SUPABASE_URL: "https://project.example.test",
    SUPABASE_SERVICE_ROLE_KEY: "fake-service-key",
  };
  const handler = createClassroomTestsHandler({
    createAdmin,
    getEnv: (name) => env[name],
    sha256: async (value) => createHash("sha256").update(value).digest("hex"),
  });
  return {
    handler,
    rows,
    getUser,
    getProfile,
    createUser,
    updateUserById,
    rpc,
    createAdmin,
    authorization,
  };
}
function request(body: unknown = { action: "prepare" }, authenticated = true) {
  return new Request("https://project.example.test/functions/v1/kmove-classroom-tests", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authenticated ? { Authorization: "Bearer staff-jwt" } : {}),
    },
    body: JSON.stringify(body),
  });
}

describe("bounded classroom test provisioning", () => {
  it("creates only the three fixed internal accounts with no legacy enrollment marker", async () => {
    const f = fixture(true);
    const response = await f.handler(request());
    expect(response.status).toBe(200);
    expect(f.createUser).toHaveBeenCalledTimes(3);
    TEST_ACCOUNT_NAMES.forEach((name, index) =>
      expect(f.createUser).toHaveBeenNthCalledWith(index + 1, {
        email: email(name),
        password: "Kmove:1234",
        email_confirm: true,
        user_metadata: { username: name },
        app_metadata: {
          kmove_classroom_managed: true,
          kmove_classroom_test: true,
          kmove_invited_by: staffId,
        },
      }),
    );
    expect(f.updateUserById).not.toHaveBeenCalled();
    expect(await response.json()).toEqual({
      action: "prepare",
      email_sent: false,
      accounts: TEST_ACCOUNT_NAMES.map((name, i) => ({
        name,
        user_id: ids[i],
        created: true,
        temporary_password: true,
      })),
    });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(f.getUser).toHaveBeenCalledWith("staff-jwt");
    expect(f.getProfile).toHaveBeenCalledWith(staffId);
  });

  it.each([false, true])("prepare preserves an existing PIN (temporary=%s)", async (temporary) => {
    const f = fixture();
    for (const row of f.rows.values()) row.temporary_password = temporary;
    const response = await f.handler(request());
    expect(response.status).toBe(200);
    expect(f.createUser).not.toHaveBeenCalled();
    expect(f.updateUserById).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      accounts: TEST_ACCOUNT_NAMES.map((name) => ({
        name,
        created: false,
        temporary_password: temporary,
      })),
    });
  });

  it("uses a setup credential once and never returns the credential", async () => {
    const f = fixture();
    const first = await f.handler(request({ action: "prepare", setup_token: setupToken }, false));
    expect(first.status).toBe(200);
    const text = await first.text();
    expect(text).not.toContain(setupToken);
    expect(text).not.toContain("fake-service-key");
    expect(text).not.toContain("@login.kmove.local");
    expect(f.getUser).not.toHaveBeenCalled();
    const replay = await f.handler(request({ action: "prepare", setup_token: setupToken }, false));
    expect(replay.status).toBe(401);
    expect(f.createUser).not.toHaveBeenCalled();
    expect(f.updateUserById).not.toHaveBeenCalled();
  });

  it("does not let a prepare setup credential authorize a reset", async () => {
    const f = fixture();
    const response = await f.handler(request({ action: "reset", setup_token: setupToken }, false));
    expect(response.status).toBe(401);
    expect(f.createUser).not.toHaveBeenCalled();
    expect(f.updateUserById).not.toHaveBeenCalled();
    expect(
      (await f.handler(request({ action: "prepare", setup_token: setupToken }, false))).status,
    ).toBe(401);
  });

  it("rejects an invalid setup credential before all account lookups", async () => {
    const f = fixture(true);
    const response = await f.handler(
      request({ action: "prepare", setup_token: "d".repeat(64) }, false),
    );
    expect(response.status).toBe(401);
    expect(f.rpc).toHaveBeenCalledTimes(1);
    expect(f.getProfile).not.toHaveBeenCalled();
    expect(f.createUser).not.toHaveBeenCalled();
  });

  it("requires authentication before creating an Admin client", async () => {
    const f = fixture();
    expect((await f.handler(request(undefined, false))).status).toBe(401);
    expect(f.createAdmin).not.toHaveBeenCalled();
  });

  it("rejects an invalid JWT and a non-instructor profile", async () => {
    const f = fixture();
    f.getUser.mockResolvedValueOnce({ data: { user: null }, error: { message: "invalid" } });
    expect((await f.handler(request())).status).toBe(401);
    expect(f.getProfile).not.toHaveBeenCalled();
    f.getProfile.mockResolvedValue({ data: { role: "student" }, error: null });
    expect((await f.handler(request())).status).toBe(401);
    expect(f.rpc).not.toHaveBeenCalled();
    expect(f.createUser).not.toHaveBeenCalled();
    expect(f.updateUserById).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { action: "delete" },
    { action: ["prepare"] },
    { action: "prepare", user_id: ids[0] },
    { action: "prepare", names: ["실제학생"] },
  ])("rejects caller-controlled scope %j", async (body) => {
    const f = fixture();
    expect((await f.handler(request(body))).status).toBe(400);
    expect(f.createAdmin).not.toHaveBeenCalled();
  });

  it("finishes all collision preflight checks before any write", async () => {
    const f = fixture(true);
    const normal = f.rpc.getMockImplementation()!;
    f.rpc.mockImplementation(async (name, args) => {
      if (args["p_name"] === "수강생C") return { data: null, error: { code: "23514" } };
      return normal(name, args);
    });
    expect((await f.handler(request())).status).toBe(409);
    expect(f.createUser).not.toHaveBeenCalled();
    expect(f.updateUserById).not.toHaveBeenCalled();
  });

  it("recovers a concurrent create without replacing the other creator's PIN", async () => {
    const f = fixture(true);
    f.createUser.mockImplementation(async (input) => {
      const name = input.user_metadata.username;
      const id = ids[TEST_ACCOUNT_NAMES.findIndex((entry) => entry === name)]!;
      f.rows.set(name, {
        found: true,
        user_id: id,
        email: email(name),
        login_ready: true,
        temporary_password: false,
      });
      return { data: { user: null }, error: { code: "email_exists" } };
    });
    const response = await f.handler(request());
    expect(response.status).toBe(200);
    expect(f.updateUserById).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      accounts: TEST_ACCOUNT_NAMES.map((name) => ({
        name,
        created: false,
        temporary_password: false,
      })),
    });
  });

  it("rejects an RPC account whose internal email does not match the fixed name", async () => {
    const f = fixture();
    f.rows.get("수강생K")!.email = "unrelated@example.test";
    expect((await f.handler(request())).status).toBe(500);
    expect(f.createUser).not.toHaveBeenCalled();
    expect(f.updateUserById).not.toHaveBeenCalled();
  });

  it("reset changes only all three verified test IDs, with no account creation", async () => {
    const f = fixture();
    const response = await f.handler(request({ action: "reset" }));
    expect(response.status).toBe(200);
    expect(f.createUser).not.toHaveBeenCalled();
    expect(f.updateUserById).toHaveBeenCalledTimes(3);
    ids.forEach((id, i) =>
      expect(f.updateUserById).toHaveBeenNthCalledWith(i + 1, id, { password: "Kmove:1234" }),
    );
    expect(await response.json()).toMatchObject({
      action: "reset",
      accounts: TEST_ACCOUNT_NAMES.map((name) => ({ name, temporary_password: true })),
    });
  });

  it("reset is rejected before changes if one of the three accounts is missing", async () => {
    const f = fixture();
    f.rows.delete("수강생C");
    expect((await f.handler(request({ action: "reset" }))).status).toBe(409);
    expect(f.createUser).not.toHaveBeenCalled();
    expect(f.updateUserById).not.toHaveBeenCalled();
  });

  it("prepare does not silently repair or reset an existing unusable account", async () => {
    const f = fixture();
    f.rows.get("수강생T")!.login_ready = false;
    expect((await f.handler(request())).status).toBe(409);
    expect(f.createUser).not.toHaveBeenCalled();
    expect(f.updateUserById).not.toHaveBeenCalled();
  });
});
