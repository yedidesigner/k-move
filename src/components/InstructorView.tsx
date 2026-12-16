import { useState, type ReactNode } from "react";
import { useNavigate, useLocation } from "@tanstack/react-router";
import {
  useAuth,
  StudentPreviewProvider,
  instructorViewKey,
  type StudentPreviewTrack,
} from "@/lib/auth";
import { questPreviewOnly } from "@/quest/lib/development-access";
import { requestEditorExit } from "@/lib/editor-exit-guard";

type View = { view: "instructor" } | { view: "student"; track: StudentPreviewTrack };

function isTrack(value: unknown): value is StudentPreviewTrack {
  return value === "K" || value === "T" || value === "C";
}

function savedView(session: string): View | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(instructorViewKey) ?? "null");
    if (saved?.session !== session) return null;
    if (saved.view === "instructor") return { view: "instructor" };
    if (saved.view === "student")
      return { view: "student", track: isTrack(saved.track) ? saved.track : "K" };
    return null;
  } catch {
    return null;
  }
}

export function InstructorView({ session, children }: { session: string; children: ReactNode }) {
  const [view, setView] = useState<View | null>(() => savedView(session));
  const [logoutError, setLogoutError] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const path = location.pathname.replace(/\/+$/, "");
  const { signOut } = useAuth();
  function select(next: View | null) {
    try {
      if (next) sessionStorage.setItem(instructorViewKey, JSON.stringify({ session, ...next }));
      else sessionStorage.removeItem(instructorViewKey);
    } catch {
      // The current tab can still switch views when browser storage is unavailable.
    }
    setView(next);
  }
  async function switchView() {
    if (!(await requestEditorExit())) return;
    select(null);
    await navigate({ to: "/", replace: true });
  }
  async function changeTrack(track: string) {
    if (!isTrack(track) || view?.view !== "student" || view.track === track) return;
    if (await requestEditorExit()) select({ view: "student", track });
  }
  if (!view) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-6 py-12">
        <p className="text-sm font-semibold">K-MOVE LMS · 강예지</p>
        <h1 className="mb-7 mt-3 text-3xl font-bold tracking-tight">어떤 화면으로 들어갈까요?</h1>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => select({ view: "instructor" })}
            className="border border-foreground bg-foreground p-5 text-left text-background"
          >
            <strong className="block">강사용</strong>
            <span className="mt-2 block text-sm">{questPreviewOnly ? "연습용 명단으로 강사 기능 테스트" : "수업 운영과 학생 관리"}</span>
          </button>
          <button
            type="button"
            onClick={() => select({ view: "student", track: "K" })}
            className="border border-foreground p-5 text-left hover:bg-muted"
          >
            <strong className="block">학생용</strong>
            <span className="mt-2 block text-sm">{questPreviewOnly ? "수강생 K 체험 · 이 탭에만 저장" : "학생에게 보이는 수업과 메뉴 미리보기"}</span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            setLogoutError(false);
            void signOut().catch(() => setLogoutError(true));
          }}
          className="mt-4 min-h-11 self-start text-sm underline"
        >
          로그아웃
        </button>
        {logoutError && (
          <p role="alert" className="text-sm text-destructive">
            로그아웃하지 못했습니다. 다시 시도해 주세요.
          </p>
        )}
      </main>
    );
  }
  return (
    <div className={view.view === "student" ? "flex min-h-dvh flex-col" : undefined}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-border bg-background px-4 py-1 text-sm sm:flex">
        <strong>{view.view === "student" ? "학생용 미리보기" : "강사용"}</strong>
        {view.view === "student" && (
          <div className="col-span-2 row-start-2 flex flex-wrap items-center gap-x-3 gap-y-1 pb-1 sm:pb-0">
            <label className="flex min-w-0 items-center gap-2">
              <span className="text-xs text-muted-foreground">수강생 테마</span>
              <select
                value={view.track}
                onChange={(event) => void changeTrack(event.target.value)}
                className="min-h-11 max-w-full border border-border bg-background px-2 font-semibold"
              >
                <option value="K">수강생 K · K-MOVE</option>
                <option value="T">수강생 T · TUTORING</option>
                <option value="C">수강생 C · COHORT (테스트 교실)</option>
              </select>
            </label>
            <span className="text-xs text-muted-foreground">
              {questPreviewOnly ? (view.track === "K" ? "Quest 체험" : "Quest 이용 불가") : view.track === "K" && path === "/feed"
                ? "좋아요와 댓글은 강사 이름으로 등록됩니다"
                : "읽기 전용"}
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={() => void switchView()}
          className="col-start-2 row-start-1 ml-auto min-h-11 px-2 underline"
        >
          화면 전환
        </button>
      </div>
      {view.view === "student" ? (
        <StudentPreviewProvider key={view.track} track={view.track}>
          {children}
        </StudentPreviewProvider>
      ) : (
        children
      )}
    </div>
  );
}
