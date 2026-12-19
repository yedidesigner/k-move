import { questPreviewOnly } from "@/quest/lib/development-access";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { FormEvent, useState } from "react";
import { AuthRedirect, englishDestination } from "@/components/AuthRedirect";
import { useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { isStudentPin, normalizePinInput, TEMPORARY_STUDENT_PIN } from "@/lib/student-pin";
import {
  isPreviewDemoAllowed,
  PREVIEW_DEMO_ACCOUNTS,
  type PreviewDemoPersona,
} from "@/lib/preview-demo";
import { Spinner, StatusBadge } from "@/components/lms";

const LOGIN_BRAND = "YEJI'S DESIGN CLASS";

export const Route = createFileRoute("/login")({
  ssr: false,
  validateSearch: (search): { english?: string } => {
    const english = englishDestination(search["english"]);
    return english ? { english } : {};
  },
  head: () => ({
    meta: [
      { title: `로그인 | ${LOGIN_BRAND}` },
      { name: "description", content: "등록된 이름과 숫자 4자리 비밀번호로 로그인합니다." },
      { property: "og:title", content: `로그인 | ${LOGIN_BRAND}` },
      {
        property: "og:description",
        content: "등록된 이름과 숫자 4자리 비밀번호로 로그인합니다.",
      },
    ],
  }),
  component: Login,
});

const ERROR_MESSAGES: Record<string, string> = {
  "auth/invalid-credential": "이름 또는 비밀번호가 올바르지 않습니다.",
  "auth/user-not-found": "이름 또는 비밀번호가 올바르지 않습니다.",
  "auth/wrong-password": "이름 또는 비밀번호가 올바르지 않습니다.",
  "auth/too-many-requests": "시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.",
  "auth/network-request-failed": "네트워크 연결을 확인해 주세요.",
  "auth/invalid-login-id": "로그인 이름은 2~30자로 입력해 주세요.",
  "auth/invalid-pin": "비밀번호는 숫자 4자리로 입력해 주세요.",
  invalid_credentials: "이름 또는 비밀번호가 올바르지 않습니다.",
  over_request_rate_limit: "시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.",
};

function errorCode(error: unknown) {
  if (error instanceof Error && error.message.startsWith("auth/")) return error.message;
  return (error as { code?: string })?.code ?? "unknown";
}

function Login() {
  const { english } = Route.useSearch();
  const { status, signIn, needsPinSetup, enterPreviewDemo } = useAuth();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [externalEmail, setExternalEmail] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNotice, setEmailNotice] = useState("");
  const [emailError, setEmailError] = useState("");
  const [demoPickerOpen, setDemoPickerOpen] = useState(false);

  if (questPreviewOnly && (status === "student" || status === "instructor"))
    return <Navigate to="/project-quest" search={{ view: "village" }} replace />;
  if (status === "student" || status === "instructor") return <AuthRedirect to={needsPinSetup ? "/password" : "/"} english={english} />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(loginId, password);
    } catch (err) {
      const code = errorCode(err);
      setError(ERROR_MESSAGES[code] ?? "처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function requestExternalLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (emailBusy) return;
    setEmailBusy(true); setEmailNotice(""); setEmailError("");
    try {
      const { error: failure } = await getSupabase().auth.resetPasswordForEmail(
        externalEmail.trim().toLowerCase(),
        { redirectTo: new URL("/login", window.location.origin).href },
      );
      if (failure) {
        setEmailError("비밀번호 재설정 링크를 요청하지 못했습니다. 등록된 이메일인지 확인하고 잠시 후 다시 시도해 주세요.");
      } else {
        setEmailNotice("등록된 이메일이라면 비밀번호 재설정 링크를 받을 수 있습니다. 받은 편지함과 스팸함을 확인해 주세요.");
      }
    } catch {
      setEmailError("네트워크 연결을 확인해 주세요.");
    } finally { setEmailBusy(false); }
  }


  return (
    <div className="lms-login-stage flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="lms-login-card w-full max-w-md border-y border-foreground bg-card px-5 py-8 sm:px-8">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-foreground">{LOGIN_BRAND}</h1>

        <div className="mt-7 border-b border-border pb-4">
          <h2 className="text-base font-semibold">{questPreviewOnly ? "Quest v2 테스트 로그인" : recovery ? "비밀번호 재설정" : "로그인"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{recovery ? "비밀번호를 잊으셨다면 등록된 이메일로 재설정 링크를 받으세요." : "본명과 숫자 4자리 비밀번호로 로그인"}</p>
        </div>

        <div className="mt-6">
          {status === "loading" ? (
            <Spinner />
          ) : status === "notConfigured" ? (
            <div className="space-y-4">
              <StatusBadge tone="warning">설정 필요</StatusBadge>
              <p className="text-sm text-muted-foreground">
                Supabase 연결 환경변수(`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`)가
                설정되지 않은 프리뷰 환경입니다.
              </p>
              {isPreviewDemoAllowed() && (
                <div className="space-y-3 border border-foreground bg-muted/40 p-4">
                  {!demoPickerOpen ? (
                    <button
                      type="button"
                      onClick={() => setDemoPickerOpen(true)}
                      className="flex min-h-12 w-full items-center justify-center bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                    >
                      프리뷰 전용 체험 모드 시작
                    </button>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold text-foreground">
                        체험할 테스트 계정을 선택하세요 (브라우저 로컬 저장소 사용 · 운영 DB 미연결)
                      </p>
                      {(
                        ["kmove_student", "multi_student", "instructor"] as PreviewDemoPersona[]
                      ).map((key) => {
                        const acct = PREVIEW_DEMO_ACCOUNTS[key];
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => enterPreviewDemo(key)}
                            className="w-full border border-border bg-card p-3 text-left transition-colors hover:border-foreground hover:bg-muted"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-sm">{acct.badge}</strong>
                              <span className="text-xs text-muted-foreground">{acct.name}</span>
                            </div>
                            <p className="mt-1 text-xs leading-5 text-muted-foreground">
                              {acct.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              <Link to="/setup" className="inline-block text-xs text-muted-foreground underline">
                운영자 설정 안내
              </Link>
            </div>
          ) : recovery ? (
            <form className="space-y-4" onSubmit={requestExternalLink}>
              <label htmlFor="recovery-email" className="block text-sm font-medium">이메일</label>
              <input id="recovery-email" type="email" autoComplete="email" maxLength={254} required
                value={externalEmail} onChange={e => setExternalEmail(e.target.value)}
                className="min-h-12 w-full border border-input bg-card px-3 text-base" disabled={emailBusy}
                placeholder="등록된 이메일" />
              <button type="submit" disabled={emailBusy || !externalEmail.trim()}
                className="min-h-12 w-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">
                {emailBusy ? "요청 중…" : "비밀번호 재설정 링크 받기"}
              </button>
              {emailNotice && <p role="status" className="text-sm">{emailNotice}</p>}
              {emailError && <p role="alert" className="text-sm">{emailError}</p>}
              <p className="text-xs leading-relaxed text-muted-foreground">TUTORING 학생의 비밀번호 찾기용입니다. 처음 로그인할 때는 본명과 임시 비밀번호 1234를 입력하세요. 기존 K-MOVE 학생은 비밀번호를 잊은 경우 강사에게 문의해 주세요.</p>
              <button type="button" className="min-h-10 text-xs underline underline-offset-4" disabled={emailBusy}
                onClick={() => { setRecovery(false); setEmailNotice(""); setEmailError(""); }}>로그인으로 돌아가기</button>
            </form>
          ) : (
            <form className="space-y-4" onSubmit={submit}>
              <div>
                <label
                  htmlFor="login-id"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  로그인 이름
                </label>
                <input
                  id="login-id"
                  value={loginId}
                  onChange={(event) => setLoginId(event.target.value)}
                  minLength={2}
                  maxLength={30}
                  autoComplete="username"
                  disabled={busy}
                  required
                  className="min-h-12 w-full border border-input bg-card px-3 text-base outline-none focus:ring-2 focus:ring-ring"
                  placeholder="이름"
                />
              </div>
              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-sm font-medium text-foreground"
                >
                  비밀번호
                </label>
                <input
                  id="password"
                  type="password"
                  minLength={4}
                  maxLength={4}
                  inputMode="numeric"
                  pattern="[0-9]{4}"
                  value={password}
                  onChange={(event) => setPassword(normalizePinInput(event.target.value))}
                  autoComplete="current-password"
                  disabled={busy}
                  required
                  className="min-h-12 w-full border border-input bg-card px-3 text-base outline-none focus:ring-2 focus:ring-ring"
                  placeholder="숫자 4자리"
                />
              </div>
              <button
                disabled={busy || !isStudentPin(password) || !loginId.trim()}
                className="flex min-h-12 w-full items-center justify-center bg-primary px-4 text-base font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
              >
                {busy ? "로그인 중…" : "로그인"}
              </button>
              {(error || status === "error") && (
                <p
                  role="alert"
                  className="border-l-2 border-foreground bg-muted px-3 py-2 text-sm text-foreground"
                >
                  {error ?? "로그인 상태를 확인하지 못했습니다. 다시 시도해 주세요."}
                </p>
              )}
              {questPreviewOnly ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  강예지 또는 수강생K 계정으로 로그인하세요. 테스트 기록은 운영 LMS에 반영되지 않습니다.
                </p>
              ) : <>
              <p className="text-xs leading-relaxed text-muted-foreground">
                임시 비밀번호: <strong>{TEMPORARY_STUDENT_PIN}</strong><br />
                본명과 임시 비밀번호로 로그인한 뒤, 새 비밀번호를 설정해 주세요.
              </p>
              <button type="button" disabled={busy} onClick={() => { setRecovery(true); setError(null); }}
                className="min-h-9 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
                비밀번호를 잊으셨나요?
              </button>
              </>}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
