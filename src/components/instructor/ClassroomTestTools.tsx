import { useState } from "react";
import { useClassroom } from "@/lib/classroom-context";
import { getSupabase } from "@/lib/supabase";

type TestAccount = { name: string; user_id: string; created: boolean; temporary_password: boolean };
const names = ["수강생K", "수강생T", "수강생C"] as const;
const kinds = ["K-MOVE / 프로젝트", "TUTORING / 개인 수업", "COHORT / 기수 수업"];
const button = "min-h-11 border border-border px-4 text-sm disabled:opacity-40";

export function ClassroomTestTools() {
  const { reload } = useClassroom();
  const [accounts, setAccounts] = useState<TestAccount[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function run(action: "prepare" | "reset") {
    if (busy) return;
    if (
      action === "reset" &&
      !window.confirm(
        "수강생K·수강생T·수강생C의 비밀번호를 모두 1234로 초기화할까요? 다음 로그인에서 새 비밀번호를 설정합니다. 수업과 과제 기록은 유지됩니다.",
      )
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data, error: failure } = await getSupabase().functions.invoke(
        "kmove-classroom-tests",
        { body: { action } },
      );
      if (failure) {
        let detail: { error?: string; accounts?: TestAccount[] } | undefined;
        try {
          detail = await failure.context?.json();
        } catch {
          /* Keep the retry message when the response is unavailable. */
        }
        if (Array.isArray(detail?.accounts)) setAccounts(detail.accounts);
        throw new Error(
          detail?.error ?? "테스트 계정 상태를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
        );
      }
      if (!Array.isArray(data?.accounts) || data.accounts.length !== 3)
        throw new Error("세 계정의 준비 상태를 다시 확인해 주세요.");
      setAccounts(data.accounts);
      setNotice(
        action === "reset"
          ? "세 테스트 계정의 비밀번호를 1234로 초기화했습니다."
          : "세 테스트 계정을 확인했습니다. 이미 설정한 비밀번호는 유지됩니다.",
      );
      await reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "테스트 계정을 준비하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="border border-border bg-card p-5">
      <summary className="cursor-pointer text-sm font-semibold">
        학생 테스트 계정 · K / T / C
      </summary>
      <div className="mt-4 space-y-4">
        <p className="text-sm leading-6 text-muted-foreground">
          실제 학생과 분리된 세 계정으로 초대 후 첫 로그인, 수업 확인, 과제 제출을 시험합니다. 위
          운영 구분에서 ‘테스트 교실’을 선택하면 각 수업을 관리할 수 있습니다.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="py-2 pr-3">로그인 이름</th>
                <th className="py-2 pr-3">수업 유형</th>
                <th className="py-2">비밀번호 상태</th>
              </tr>
            </thead>
            <tbody>
              {names.map((name, index) => {
                const account = accounts.find((item) => item.name === name);
                return (
                  <tr key={name} className="border-b border-border">
                    <td className="py-3 pr-3 font-semibold">{name}</td>
                    <td className="py-3 pr-3">{kinds[index]}</td>
                    <td className="py-3">
                      {account
                        ? account.temporary_password
                          ? "1234 · 최초 설정 필요"
                          : "개인이 설정한 비밀번호"
                        : "확인·준비 버튼으로 확인"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-sm leading-6">
          처음에는 이름과 <strong>1234</strong>로 로그인한 뒤 다른 숫자 4자리를 설정합니다. 강사
          화면은 현재 창에 두고, 별도 브라우저 프로필에서 학생 계정으로 로그인해 주세요.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`${button} bg-foreground text-background`}
            disabled={busy}
            onClick={() => void run("prepare")}
          >
            {busy ? "처리 중…" : "테스트 계정 확인·준비"}
          </button>
          <button
            type="button"
            className={button}
            disabled={busy}
            onClick={() => void run("reset")}
          >
            테스트 비밀번호 초기화
          </button>
        </div>
        {notice && (
          <p role="status" className="text-sm">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
