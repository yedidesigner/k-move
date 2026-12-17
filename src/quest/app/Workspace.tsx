import { useEffect, useState, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { Spinner } from "@/components/lms";
import Quest from "./quest";
import { loadBoard, NoQuestAccess, type Board } from "../lib/api";
import css from "./globals.css?inline";
import fonts from "./fonts.css?inline";

export default function Workspace({
  preview,
  sandbox,
  instructor,
  initialTab = 1,
  onTabChange,
  onExitToClass,
  demoHome,
}: {
  preview: boolean;
  sandbox?: string | undefined;
  instructor: boolean;
  initialTab?: number;
  onTabChange?: (n: number) => void;
  onExitToClass?: (() => void) | undefined;
  demoHome?: string | undefined;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [shadow, setShadow] = useState<ShadowRoot | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  function denied() {
    setBoard(null);
    setError("이 페이지는 K-MOVE 정규 수강생과 강사만 이용할 수 있습니다.");
  }
  useLayoutEffect(() => {
    const node = host.current;
    if (node) setShadow(node.shadowRoot ?? node.attachShadow({ mode: "open" }));
  }, []);
  useEffect(() => {
    let disposed = false;
    setError("");
    void loadBoard(sandbox)
      .then((b) => {
        if (disposed) return;
        if (b.teacher !== (instructor || preview)) return denied();
        setBoard(b);
      })
      .catch((e) => {
        if (disposed) return;
        if (e instanceof NoQuestAccess) denied();
        else setError("프로젝트 일정을 불러오지 못했습니다. 다시 시도해 주세요.");
      });
    return () => {
      disposed = true;
    };
  }, [attempt, instructor, preview, sandbox]);
  return (
    <>
      <style>{fonts}</style>
      {error ? (
        <main className="grid justify-items-center gap-5 p-12" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setAttempt((a) => a + 1)}>
            다시 시도
          </button>
          <Link to="/" className="underline">
            LMS 홈
          </Link>
        </main>
      ) : !board ? (
        <Spinner label="프로젝트를 불러오는 중" />
      ) : null}
      <div ref={host} />
      {shadow &&
        board &&
        createPortal(
          <>
            <style>{css}</style>
            <div className="quest-screen">
              <Quest
                demoHome={demoHome}
                initial={board.players}
                initialTab={initialTab}
                onTabChange={onTabChange}
                onExitToClass={onExitToClass}
                sandbox={sandbox}
                preview={preview}
                instructor={instructor}
                denied={denied}
              />
            </div>
          </>,
          shadow,
        )}
    </>
  );
}
