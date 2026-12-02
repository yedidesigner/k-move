export const TEST_ACCOUNT_NAMES = ["수강생K", "수강생T", "수강생C"] as const;
type TestName = (typeof TEST_ACCOUNT_NAMES)[number];
type Action = "prepare" | "reset";
type ApiError = { code?: string; message?: string };
type UserResult = { data: { user: { id: string } | null }; error: ApiError | null };
type CreateInput = {
  email: string;
  password: string;
  email_confirm: true;
  user_metadata: { username: string };
  app_metadata: {
    kmove_classroom_managed: true;
    kmove_classroom_test: true;
    kmove_invited_by: string;
  };
};
export interface TestProvisioningClient {
  getUser(jwt: string): Promise<UserResult>;
  getProfile(id: string): Promise<{ data: { role: string } | null; error: ApiError | null }>;
  createUser(input: CreateInput): Promise<UserResult>;
  updateUserById(id: string, input: { password: string }): Promise<UserResult>;
  rpc(
    name: string,
    input: Record<string, unknown>,
  ): Promise<{ data: unknown; error: ApiError | null }>;
}
interface Dependencies {
  createAdmin(url: string, serviceKey: string): TestProvisioningClient;
  getEnv(name: string): string | undefined;
  sha256(value: string): Promise<string>;
}
type Target =
  | { found: false }
  | {
      found: true;
      user_id: string;
      email: string;
      login_ready: boolean;
      temporary_password: boolean;
    };
type AccountResult = {
  name: TestName;
  user_id: string;
  created: boolean;
  temporary_password: boolean;
};
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
};
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
class OperationError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
function response(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers });
}

export function createClassroomTestsHandler(deps: Dependencies) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return response(405, { error: "POST 요청만 가능합니다." });
    const accounts: AccountResult[] = [];
    try {
      const raw = await request.text();
      if (raw.length > 8192) return response(413, { error: "요청이 너무 큽니다." });
      let input: unknown;
      try {
        input = JSON.parse(raw);
      } catch {
        return response(400, { error: "요청 형식을 확인해 주세요." });
      }
      if (
        !object(input) ||
        typeof input["action"] !== "string" ||
        !["prepare", "reset"].includes(input["action"]) ||
        Object.keys(input).some((key) => !["action", "setup_token"].includes(key)) ||
        (input["setup_token"] !== undefined &&
          (typeof input["setup_token"] !== "string" ||
            !/^[0-9a-f]{64}$/.test(input["setup_token"])))
      ) {
        return response(400, { error: "테스트 계정 작업을 확인해 주세요." });
      }
      const action = input["action"] as Action;
      const setupToken = input["setup_token"];
      const bearer = request.headers.get("Authorization")?.match(/^Bearer ([^\s,]+)$/i)?.[1];
      if (!setupToken && !bearer) return response(401, { error: "강사 인증이 필요합니다." });
      const url = deps.getEnv("SUPABASE_URL");
      const key = deps.getEnv("SUPABASE_SERVICE_ROLE_KEY");
      if (!url || !key) return response(503, { error: "계정 준비 기능을 사용할 수 없습니다." });
      const admin = deps.createAdmin(url, key);
      let instructorId: string | null = null;
      if (typeof setupToken === "string") {
        const { data, error } = await admin.rpc("kmove_classroom_consume_setup", {
          p_token: setupToken,
        });
        if (
          !error &&
          object(data) &&
          data["allowed_action"] === action &&
          typeof data["instructor_id"] === "string" &&
          uuid.test(data["instructor_id"])
        )
          instructorId = data["instructor_id"];
      } else if (bearer) {
        const { data, error } = await admin.getUser(bearer);
        if (!error && data.user && uuid.test(data.user.id)) instructorId = data.user.id;
      }
      if (!instructorId) return response(401, { error: "강사 인증을 확인해 주세요." });
      const profile = await admin.getProfile(instructorId);
      if (profile.error || profile.data?.role !== "instructor")
        return response(401, { error: "강사 인증을 확인해 주세요." });

      const emails = new Map<TestName, string>();
      for (const name of TEST_ACCOUNT_NAMES) {
        const hash = await deps.sha256(name.normalize("NFKC").toLocaleLowerCase("ko-KR"));
        if (!/^[0-9a-f]{64}$/.test(hash))
          throw new OperationError(500, "계정 식별자를 준비하지 못했습니다.");
        emails.set(name, `${hash}@login.kmove.local`);
      }
      async function target(name: TestName): Promise<Target> {
        const { data, error } = await admin.rpc("kmove_classroom_test_target", { p_name: name });
        if (error)
          throw new OperationError(
            ["23514", "42501"].includes(error.code ?? "") ? 409 : 500,
            "테스트 계정 연결을 확인해 주세요.",
          );
        if (!object(data) || typeof data["found"] !== "boolean")
          throw new OperationError(500, "테스트 계정 상태를 확인하지 못했습니다.");
        if (!data["found"]) return { found: false };
        if (
          typeof data["user_id"] !== "string" ||
          !uuid.test(data["user_id"]) ||
          data["email"] !== emails.get(name) ||
          typeof data["login_ready"] !== "boolean" ||
          typeof data["temporary_password"] !== "boolean"
        )
          throw new OperationError(500, "테스트 계정 상태를 확인하지 못했습니다.");
        return {
          found: true,
          user_id: data["user_id"],
          email: data["email"] as string,
          login_ready: data["login_ready"],
          temporary_password: data["temporary_password"],
        };
      }
      // Complete all collision/ownership checks before any Auth write.
      const initial = await Promise.all(TEST_ACCOUNT_NAMES.map(target));
      if (action === "reset" && initial.some((row) => !row.found))
        throw new OperationError(409, "먼저 세 테스트 계정을 준비해 주세요.");
      if (action === "prepare" && initial.some((row) => row.found && !row.login_ready))
        throw new OperationError(409, "기존 테스트 계정은 초기화 작업으로 복구해 주세요.");
      for (const [index, name] of TEST_ACCOUNT_NAMES.entries()) {
        let current = initial[index]!;
        let created = false;
        if (!current.found) {
          const creation = await admin.createUser({
            email: emails.get(name)!,
            password: "Kmove:1234",
            email_confirm: true,
            user_metadata: { username: name },
            app_metadata: {
              kmove_classroom_managed: true,
              kmove_classroom_test: true,
              kmove_invited_by: instructorId,
            },
          });
          // A concurrent creator or an uncertain network response is recovered
          // only by the same strict database lookup, never by a password update.
          current = await target(name);
          if (!current.found)
            throw new OperationError(409, "테스트 계정을 생성하지 못했습니다. 다시 준비해 주세요.");
          if (!creation.error && creation.data.user) {
            if (creation.data.user.id !== current.user_id)
              throw new OperationError(500, "생성된 계정 연결을 확인해 주세요.");
            created = true;
          }
        }
        if (action === "reset") {
          const checked = await target(name);
          if (!checked.found || checked.user_id !== current.user_id)
            throw new OperationError(409, "테스트 계정 연결이 변경되었습니다.");
          const changed = await admin.updateUserById(checked.user_id, { password: "Kmove:1234" });
          if (changed.error || changed.data.user?.id !== checked.user_id)
            throw new OperationError(500, "테스트 비밀번호를 초기화하지 못했습니다.");
          current = await target(name);
          if (!current.found || current.user_id !== checked.user_id || !current.temporary_password)
            throw new OperationError(409, "초기화된 계정 상태를 다시 확인해 주세요.");
        }
        if (!current.login_ready)
          throw new OperationError(409, "테스트 계정 로그인을 준비하지 못했습니다.");
        accounts.push({
          name,
          user_id: current.user_id,
          created,
          temporary_password: current.temporary_password,
        });
      }
      return response(200, { action, accounts, email_sent: false });
    } catch (error) {
      return response(error instanceof OperationError ? error.status : 500, {
        error:
          error instanceof OperationError ? error.message : "테스트 계정을 준비하지 못했습니다.",
        ...(accounts.length ? { accounts } : {}),
      });
    }
  };
}
