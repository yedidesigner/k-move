type RpcError = { code?: string };
type Enrollment = {
  found: boolean;
  user_id?: string;
  login_ready?: boolean;
  temporary_password?: boolean;
  provisioned?: boolean;
};
type UserResult = { data: { user: { id: string } | null }; error: unknown };
type ClientOptions = {
  auth: { persistSession: boolean; autoRefreshToken: boolean };
  global?: { headers: { Authorization: string } };
};
type InviteClient = {
  auth: {
    getUser(jwt: string): PromiseLike<UserResult>;
    admin: {
      createUser(attributes: {
        email: string;
        password: string;
        email_confirm: boolean;
        user_metadata: { username: string };
        app_metadata: { kmove_external_type: string; kmove_invited_by: string };
      }): PromiseLike<UserResult>;
    };
  };
  getProfile(userId: string): PromiseLike<{ data: { role: string } | null; error: unknown }>;
  rpc(
    name: "kmove_ensure_private_invitation",
    args: { p_name: string; p_email: string },
  ): PromiseLike<{ data: Enrollment | null; error: RpcError | null }>;
};
type Dependencies = {
  createClient(url: string, key: string, options: ClientOptions): InviteClient;
  getEnv(name: string): string | undefined;
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (status: number, body: object) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const enrollmentError = (error: RpcError) =>
  error.code === "23514" || error.code === "42501"
    ? reply(409, {
        error: "기존 계정과 등록 정보가 일치하지 않습니다. 이름과 이메일을 확인해 주세요.",
      })
    : reply(500, { error: "수강 정보를 확인하지 못했습니다. 다시 시도해 주세요." });

export function createInviteStudentHandler({ createClient, getEnv }: Dependencies) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return reply(405, { error: "허용되지 않은 요청입니다." });
    try {
      const auth = req.headers.get("Authorization") ?? "";
      if (!auth.startsWith("Bearer ") || !auth.slice(7).trim()) {
        return reply(401, { error: "로그인이 필요합니다." });
      }
      const url = getEnv("SUPABASE_URL");
      const serviceKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");
      const anonKey = getEnv("SUPABASE_ANON_KEY");
      if (!url || !serviceKey || !anonKey)
        return reply(500, { error: "학생 등록 서버 설정을 확인해 주세요." });
      const opts = { auth: { persistSession: false, autoRefreshToken: false } };
      const admin = createClient(url, serviceKey, opts);
      const { data: caller, error: authError } = await admin.auth.getUser(auth.slice(7));
      if (authError || !caller.user) return reply(401, { error: "로그인을 다시 확인해 주세요." });
      const { data: profile, error: profileError } = await admin.getProfile(caller.user.id);
      if (profileError || profile?.role !== "instructor") {
        return reply(403, { error: "강사만 학생을 등록할 수 있습니다." });
      }

      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return reply(400, { error: "이름과 실제 이메일을 확인해 주세요." });
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return reply(400, { error: "이름과 실제 이메일을 확인해 주세요." });
      }
      const input = body as Record<string, unknown>;
      const name = typeof input["name"] === "string" ? input["name"].normalize("NFKC").trim() : "";
      const email = typeof input["email"] === "string" ? input["email"].trim().toLowerCase() : "";
      const studentType = input["student_type"];
      if (
        name.length < 2 ||
        name.length > 30 ||
        ["강예지", "tomset", "홍길동", "홍길순"].includes(name) ||
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.endsWith("@login.kmove.local") ||
        (studentType !== undefined && studentType !== "guest" && studentType !== "private")
      ) {
        return reply(400, { error: "이름과 실제 이메일을 확인해 주세요." });
      }

      // The verified caller's JWT preserves the RPC's instructor checks. The
      // RPC also owns normalized name checks and atomic no-password provisioning.
      const instructor = createClient(url, anonKey, {
        ...opts,
        global: { headers: { Authorization: auth } },
      });
      const ensureEnrollment = () =>
        instructor.rpc("kmove_ensure_private_invitation", { p_name: name, p_email: email });
      let { data: enrollment, error: enrollError } = await ensureEnrollment();
      if (enrollError) return enrollmentError(enrollError);
      if (!enrollment || typeof enrollment.found !== "boolean") {
        return reply(500, { error: "수강 정보를 확인하지 못했습니다. 다시 시도해 주세요." });
      }
      let alreadyRegistered = enrollment.found;
      if (!enrollment.found) {
        const { data: created, error: createError } = await admin.auth.admin.createUser({
          email,
          password: "Kmove:1234",
          email_confirm: true,
          user_metadata: { username: name },
          app_metadata: { kmove_external_type: "private", kmove_invited_by: caller.user.id },
        });
        const createdId = !createError ? created.user?.id : undefined;
        // A simultaneous invite can win Auth's unique-email constraint. Retry
        // the same guarded RPC, never an unconditional password update.
        alreadyRegistered = !createdId;
        ({ data: enrollment, error: enrollError } = await ensureEnrollment());
        if (enrollError) return enrollmentError(enrollError);
        if (
          !enrollment?.found ||
          !enrollment.user_id ||
          (createdId && enrollment.user_id !== createdId)
        ) {
          return reply(createdId ? 500 : 409, {
            error: createdId
              ? "계정은 생성되었습니다. 동일한 이름과 이메일로 다시 등록하면 수강 등록을 이어서 처리합니다."
              : "계정을 등록하지 못했습니다. 이름과 이메일을 확인한 후 다시 시도해 주세요.",
          });
        }
      }
      if (!enrollment.user_id || typeof enrollment.temporary_password !== "boolean") {
        return reply(500, { error: "로그인 준비 상태를 확인하지 못했습니다. 다시 시도해 주세요." });
      }
      if (enrollment.login_ready !== true) {
        return reply(409, {
          error: "현재 등록 상태에서는 로그인할 수 없습니다. 학생의 수강 상태를 확인해 주세요.",
        });
      }
      return reply(200, {
        created: true,
        login_ready: true,
        temporary_password: enrollment.temporary_password,
        already_registered: alreadyRegistered,
        email_sent: false,
      });
    } catch {
      return reply(500, {
        error: "학생 등록에 실패했습니다. 입력 내용과 서버 설정을 확인해 주세요.",
      });
    }
  };
}
