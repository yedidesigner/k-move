import { useState, type FormEvent } from "react";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { TEMPORARY_STUDENT_PIN } from "@/lib/student-pin";

export type StudentGroup = "regular" | "private";
// Legacy guest records are displayed as private students even during rollout.
export const studentGroup = (type?: string): StudentGroup =>
  type === "guest" || type === "private" ? "private" : "regular";
export const studentTypeLabel = (type?: string) =>
  studentGroup(type) === "private" ? "TUTORING" : "K-MOVE";

const input = "min-h-11 w-full border border-neutral-300 bg-white px-3 py-2 text-sm";
const action = "min-h-11 border border-neutral-950 bg-neutral-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-50";

export function ExternalStudentInvite({ onCreated }: { onCreated: () => void }) {
  const { status } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loginInstructions, setLoginInstructions] = useState("");
  const [copied, setCopied] = useState(false);
  if (status !== "instructor") return null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setNotice(""); setError(""); setLoginInstructions(""); setCopied(false);
    try {
      const registeredName = name.trim().normalize("NFKC");
      const { data, error: failure } = await getSupabase().functions.invoke("kmove-invite-student", {
        body: { name: registeredName, email: email.trim().toLowerCase(), student_type: "private" },
      });
      if (failure) {
        let message = "학생을 등록하지 못했습니다. 이름과 이메일을 확인하고 다시 시도해 주세요.";
        try {
          const detail = await failure.context?.json();
          if (typeof detail?.error === "string") message = detail.error;
        } catch { /* use generic message */ }
        throw new Error(message);
      }
      if (data?.created !== true || data.login_ready !== true || typeof data.temporary_password !== "boolean") {
        throw new Error("학생의 로그인 준비 상태를 확인하지 못했습니다. 다시 등록해 주세요.");
      }
      const loginHelp = data.temporary_password
        ? `본명과 임시 비밀번호 ${TEMPORARY_STUDENT_PIN}로 바로 로그인할 수 있습니다. 첫 로그인 후 새 비밀번호를 설정합니다.`
        : "학생이 설정한 기존 비밀번호로 바로 로그인할 수 있습니다. 기존 비밀번호를 유지했습니다.";
      setNotice((data.already_registered
        ? "이미 등록된 학생입니다. 기존 계정과 학습 기록을 유지했습니다. "
        : "TUTORING 학생 등록을 완료했습니다. ") + loginHelp);
      setLoginInstructions([
        "TUTORING 로그인 안내",
        `로그인: ${new URL("/login", window.location.origin).href}`,
        `이름: ${registeredName}`,
        data.temporary_password
          ? `임시 비밀번호: ${TEMPORARY_STUDENT_PIN}\n첫 로그인 후 새 숫자 4자리 비밀번호를 설정해 주세요.`
          : "비밀번호: 본인이 설정한 기존 숫자 4자리 비밀번호",
      ].join("\n"));
      setName(""); setEmail(""); onCreated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "학생 등록에 실패했습니다.");
    } finally { setBusy(false); }
  }
  return <section className="border border-neutral-200 bg-white p-4 sm:p-5" aria-labelledby="external-invite-title">
    <h2 id="external-invite-title" className="text-base font-semibold">TUTORING 학생 등록</h2>
    <p className="mt-1 text-xs leading-5 text-neutral-600">학생의 본명과 이메일을 등록하면 바로 로그인할 수 있습니다. 신규 학생은 본명과 임시 비밀번호 {TEMPORARY_STUDENT_PIN}로 로그인한 뒤 새 비밀번호를 설정합니다. 같은 이름과 이메일로 다시 등록해도 기존 계정·학습 기록·설정한 비밀번호는 유지됩니다.</p>
    <form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end" onSubmit={submit}>
      <label className="block text-xs font-medium">학생 이름
        <input className={input + " mt-1"} value={name} onChange={e => setName(e.target.value)} required minLength={2} maxLength={30} disabled={busy} placeholder="본명" />
      </label>
      <label className="block text-xs font-medium">이메일
        <input className={input + " mt-1"} type="email" value={email} onChange={e => setEmail(e.target.value)} required maxLength={254} disabled={busy} placeholder="student@example.com" />
      </label>
      <button type="submit" className={action + " lg:min-w-44"} disabled={busy || !name.trim() || !email.trim()}>{busy ? "등록 중…" : "학생 등록"}</button>
    </form>
    <p className="mt-3 text-xs text-neutral-500">투표 권한 없음 · 공식 정원 제외 · 개인 Google Drive 폴더는 별도로 연결해야 합니다.</p>
    {notice && <p className="mt-3 border border-neutral-200 p-3 text-sm" role="status">{notice}</p>}
    {loginInstructions && <div className="mt-3 space-y-3 border border-neutral-300 p-3">
      <p className="whitespace-pre-line break-words text-xs leading-5 text-neutral-600">{loginInstructions}</p>
      <button type="button" className={action} onClick={async () => {
        try { await navigator.clipboard.writeText(loginInstructions); setCopied(true); }
        catch { setError("클립보드 복사에 실패했습니다."); }
      }}>{copied ? "복사 완료" : "로그인 안내 복사"}</button>
      <button type="button" className="ml-2 min-h-11 border border-neutral-300 px-3 text-sm"
        onClick={() => { setLoginInstructions(""); setCopied(false); }}>안내 닫기</button>
    </div>}
    {error && <p className="mt-3 border border-neutral-400 p-3 text-sm" role="alert">{error}</p>}
  </section>;
}

