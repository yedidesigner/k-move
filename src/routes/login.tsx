import { createFileRoute, Link } from "@tanstack/react-router";
import { FormEvent, useState } from "react";
import { SITE_NAME, COURSE_NAME, SESSIONS } from "@/data/schedule";
import { AuthRedirect } from "@/components/AuthRedirect";
import { useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { isStudentPin, normalizePinInput, TEMPORARY_STUDENT_PIN } from "@/lib/student-pin";
import { Spinner, StatusBadge } from "@/components/lms";
import { ThemeSelect } from "@/components/ThemeSelect";
import { isDesignEdition, useTheme } from "@/lib/theme";
import "@/components/v3-shell.css";

export const Route = createFileRoute("/login")({
  ssr: false,
  head: () => ({
    meta: [
      { title: `로그인 | ${SITE_NAME}` },
      { name: "description", content: "등록된 이름과 숫자 4자리 비밀번호로 K-Move LMS에 로그인합니다." },
      { property: "og:title", content: `로그인 | ${SITE_NAME}` },
      {
        property: "og:description",
        content: "등록된 이름과 숫자 4자리 비밀번호로 K-Move LMS에 로그인합니다.",
      },
    ],
  }),
  component: Login,
});

const firstSession = SESSIONS.at(0);
const lastSession = SESSIONS.at(-1);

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
  const { status, signIn, needsPinSetup } = useAuth();
  const edition = isDesignEdition(useTheme());
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [externalEmail, setExternalEmail] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [initialAccess, setInitialAccess] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNotice, setEmailNotice] = useState("");
  const [emailError, setEmailError] = useState("");

  if (status === "student" || status === "instructor") return <AuthRedirect to={needsPinSetup ? "/password" : "/"} />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(loginId, password);
    } catch (err) {
      const code = errorCode(err);
      if (code === "auth/temporary-pin-verification-required") {
        setInitialAccess(true);
        setRecovery(true);
        setPassword("");
        setEmailNotice("");
        setEmailError("");
      } else {
        setError(ERROR_MESSAGES[code] ?? "처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function requestExternalLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (emailBusy) return;
    setEmailBusy(true); setEmailNotice(""); setEmailError("");
    try {
      const { error: failure } = await getSupabase().auth.signInWithOtp({
        email: externalEmail.trim().toLowerCase(),
        options: { shouldCreateUser: false, emailRedirectTo: new URL("/login", window.location.origin).href },
      });
      if (failure) {
        setEmailError("로그인 링크를 요청하지 못했습니다. 초대받은 이메일인지 확인하고 잠시 후 다시 시도해 주세요.");
      } else {
        setEmailNotice("등록된 이메일이라면 로그인 링크를 받을 수 있습니다. 받은 편지함과 스팸함을 확인해 주세요. 접속 후 비밀번호를 설정하거나 변경할 수 있습니다.");
      }
    } catch {
      setEmailError("네트워크 연결을 확인해 주세요.");
    } finally { setEmailBusy(false); }
  }


  return (
    <div className={`lms-login-stage flex min-h-screen items-center justify-center bg-background px-4 py-10${edition ? " v3-signin" : ""}`}>
      {edition && (
        <>
          <header className="v3-entry-bar">
            <p className="v3-wordmark">K-MOVE <span>DESIGN LMS</span></p>
            <ThemeSelect />
          </header>
          <section className="v3-course-cover" aria-labelledby="course-heading">
            <div className="v3-course-title">
              <p>{SITE_NAME}</p>
              <h1 id="course-heading" data-v3-glass-text>{COURSE_NAME}</h1>
            </div>
            <div className="v3-course-image">
              <img src="/images/studio-glass-v3.jpg" alt="" fetchPriority="high" />
              {firstSession && lastSession && <p className="v3-course-period">
                <span>{SESSIONS.length}회 과정</span>
                <span>
                  <time dateTime={firstSession.date}>{firstSession.date.replaceAll("-", ".")}</time>
                  {" – "}
                  <time dateTime={lastSession.date}>{lastSession.date.replaceAll("-", ".")}</time>
                </span>
              </p>}
            </div>
          </section>
        </>
      )}
      <div className="lms-login-card w-full max-w-md border-y border-foreground bg-card px-5 py-8 sm:px-8">
        {!edition && (
          <>
            <p className="mb-6 text-3xl font-bold tracking-tight">
              K-MOVE
              <span className="ml-3 text-xs font-medium tracking-[0.16em] text-muted-foreground">
                LMS
              </span>
            </p>
            <h1 className="text-xl font-bold leading-snug text-foreground break-keep">{SITE_NAME}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{COURSE_NAME}</p>
          </>
        )}

        <div className="v3-signin-heading mt-7 border-b border-border pb-4">
          <h2 className="text-base font-semibold">{recovery ? (initialAccess ? "최초 로그인" : "처음 로그인 · 비밀번호 재설정") : "로그인"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{recovery ? (initialAccess ? "임시번호를 확인했습니다. 본인 이메일 인증 후 새 비밀번호를 설정하세요." : "등록된 이메일로 인증 링크를 요청하세요.") : "본명과 숫자 4자리 비밀번호로 로그인"}</p>
        </div>

        <div className="mt-6">
          {status === "loading" ? (
            <Spinner />
          ) : status === "notConfigured" ? (
            <div className="space-y-3">
              <StatusBadge tone="warning">설정 필요</StatusBadge>
              <p className="text-sm text-muted-foreground">Supabase 연결 설정이 필요합니다.</p>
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
                placeholder="초대받은 이메일" />
              <button type="submit" disabled={emailBusy || !externalEmail.trim()}
                className="min-h-12 w-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">
                {emailBusy ? "요청 중…" : "이메일 인증 링크 받기"}
              </button>
              {emailNotice && <p role="status" className="text-sm">{emailNotice}</p>}
              {emailError && <p role="alert" className="text-sm">{emailError}</p>}
              <p className="text-xs leading-relaxed text-muted-foreground">TUTORING 학생은 이메일 인증 후 비밀번호를 설정할 수 있습니다. 기존 K-MOVE 학생은 비밀번호를 잊은 경우 강사에게 문의해 주세요.</p>
              <button type="button" className="min-h-10 text-xs underline underline-offset-4" disabled={emailBusy}
                onClick={() => { setRecovery(false); setInitialAccess(false); setEmailNotice(""); setEmailError(""); }}>로그인으로 돌아가기</button>
            </form>
          ) : (
            <form className="v3-credentials space-y-4" onSubmit={submit}>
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
              <p className="text-xs leading-relaxed text-muted-foreground">
                신규 TUTORING 학생 임시 비밀번호: <strong>{TEMPORARY_STUDENT_PIN}</strong><br />
                최초 접속 시 이메일 본인 확인 후 새 비밀번호를 설정해 주세요.
              </p>
              <button type="button" disabled={busy} onClick={() => { setRecovery(true); setInitialAccess(false); setError(null); }}
                className="min-h-9 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
                처음 로그인 · 비밀번호 재설정
              </button>
            </form>
          )}
        </div>
        {!edition && <div className="mt-6 border-t border-border pt-4">
          <ThemeSelect />
        </div>}
      </div>
    </div>
  );
}
