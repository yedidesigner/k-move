import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth";
import {
  downloadProject,
  projectBridge,
  titles,
  type Project,
} from "@/lib/english-projects/bridge";
import { arcadeSync, type SyncIssue } from "@/lib/english-projects/arcade-sync";

export function StudentEnglishProject({ app }: { app: Project }) {
  const { user, isStudentPreview, studentPreviewTrack } = useAuth();
  const frame = useRef<HTMLIFrameElement>(null);
  const sync = useRef<ReturnType<typeof arcadeSync> | null>(null);
  const [issue, setIssue] = useState<SyncIssue>(null);
  const [status, setStatus] = useState("학습 화면을 불러오는 중…");
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState(false);
  const id = isStudentPreview ? `preview-${studentPreviewTrack?.toLowerCase() ?? "k"}` : user?.id;
  const name = isStudentPreview
    ? `수강생 ${studentPreviewTrack ?? "K"}`
    : String(user?.user_metadata?.["username"] ?? "수강생");
  useEffect(() => {
    if (!id) return;
    let current = true;
    const previousTitle = document.title;
    document.title = titles[app];
    setStatus("학습 화면을 불러오는 중…");
    setError(false);
    setIssue(null);
    const bridge = projectBridge(app, id, name, isStudentPreview);
    async function launch() {
      const [html, snapshot] = await Promise.all([downloadProject(app), bridge.read()]);
      const win = frame.current?.contentWindow;
      if (!current || !win) return;
      const doc = win.document;
      doc.open();
      const binding = { ...bridge };
      if (app === "arcade") {
        const journal = arcadeSync(bridge, snapshot, setIssue);
        sync.current = journal;
        binding.local = journal.store;
      }
      Object.assign(win, { kmoveStudent: binding });
      // The arcade reads its theme from the document before React mounts.
      const useDark =
        app === "arcade" && binding.local.getItem("grammar-arcade-lab.theme.v1") === "dark";
      doc.write(useDark ? html.replace('data-theme="light"', 'data-theme="dark"') : html);
      doc.close();
      setStatus("");
    }
    launch().catch(() => {
      if (current) {
        setError(true);
        setStatus("학습 화면을 열 수 없습니다. 로그인·수강 상태와 인터넷 연결을 확인해 주세요.");
      }
    });
    return () => {
      current = false;
      sync.current?.stop();
      sync.current = null;
      document.title = previousTitle;
    };
  }, [app, id, name, isStudentPreview, retry]);
  return (
    <main
      className={
        isStudentPreview ? "relative min-h-0 flex-1 bg-white" : "fixed inset-0 z-50 bg-white"
      }
    >
      {status && (
        <div
          role="status"
          className="absolute inset-0 z-10 grid place-content-center gap-3 bg-white p-6 text-center"
        >
          <p>{status}</p>
          {error && (
            <button className="underline" onClick={() => setRetry((n) => n + 1)}>
              다시 열기
            </button>
          )}
        </div>
      )}
      {issue && (
        <div
          role="alert"
          className="absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-center gap-4 bg-white p-3 text-sm shadow"
        >
          {issue === "offline"
            ? "이 기기에 기록이 남아 있습니다. 연결 후 다시 저장하세요."
            : "두 기기에서 같은 기록이 변경되었습니다. 사용할 기록을 선택하세요."}
          <button className="underline" onClick={() => sync.current?.retry(issue === "conflict")}>
            {issue === "conflict" ? "이 기기 기록 저장" : "다시 저장"}
          </button>
          {issue === "conflict" && (
            <button
              className="underline"
              onClick={() => {
                sync.current?.discard();
                setRetry((n) => n + 1);
              }}
            >
              서버 기록 사용
            </button>
          )}
        </div>
      )}
      <iframe
        ref={frame}
        title={titles[app]}
        allow="microphone; autoplay; fullscreen"
        className="absolute inset-0 block h-full w-full border-0"
      />
    </main>
  );
}
