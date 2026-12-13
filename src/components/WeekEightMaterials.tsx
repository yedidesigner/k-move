import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, ChevronDown, Presentation, X } from "lucide-react";
import { buttonClass, focusClass } from "./PracticeWorkbook";
import { WeekEightSlides } from "./WeekEightSlides";
import { ConceptPage } from "./WeekEightConceptPages";

const conceptTitles = [
  "한눈에 이해하기",
  "GitHub — 깃허브",
  "Supabase — 슈퍼베이스",
  "Vercel — 버셀",
  "네 가지 서비스의 연결 구조",
  "실제 사용 상황으로 이해하기",
  "세 가지 서비스를 반드시 모두 사용해야 할까?",
  "이것만 기억하세요",
];

const guideHash = "#week-eight-concepts";
const slidesHash = "#week-eight-slides";
const number = (page: number) => String(page + 1).padStart(2, "0");

export function WeekEightMaterials() {
  const [guide, setGuide] = useState(false);
  const [slides, setSlides] = useState(false);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    function followLink() {
      const hash = window.location.hash;
      if (hash === guideHash) setGuide(true);
      if (hash === slidesHash) {
        setSlides(true);
        root.current?.scrollIntoView?.({ block: "start" });
      }
    }
    followLink();
    window.addEventListener("hashchange", followLink);
    return () => window.removeEventListener("hashchange", followLink);
  }, []);

  function clearLink(hash: string) {
    if (window.location.hash === hash) {
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
    }
  }

  return (
    <section
      ref={root}
      className="mt-4 scroll-mt-16 print:hidden"
      aria-labelledby="s08-materials-heading"
    >
      <div className="flex flex-wrap items-center gap-3 border-y border-neutral-200 py-3">
        <h2 id="s08-materials-heading" className="mr-auto text-base font-bold">
          수업 자료 <span className="ml-1 text-xs font-normal text-neutral-600">열람 전용</span>
        </h2>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <button
            type="button"
            className={buttonClass + " grow"}
            aria-haspopup="dialog"
            onClick={() => setGuide(true)}
          >
            <BookOpen size={16} aria-hidden="true" /> 바이브 코딩 개념 01–08
          </button>
          <button
            type="button"
            className={buttonClass + " grow"}
            aria-expanded={slides}
            onClick={() => {
              if (slides) clearLink(slidesHash);
              setSlides(!slides);
            }}
          >
            <Presentation size={16} aria-hidden="true" /> 그림 자료 4장
            <ChevronDown size={15} aria-hidden="true" className={slides ? "rotate-180" : ""} />
          </button>
        </div>
      </div>
      {guide && (
        <ConceptViewer
          onClose={() => {
            setGuide(false);
            clearLink(guideHash);
          }}
        />
      )}
      {slides && <WeekEightSlides />}
    </section>
  );
}

function ConceptViewer({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const last = conceptTitles.length - 1;
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (content.current) content.current.scrollTop = 0;
  }, [page]);

  function turn(delta: number) {
    const next = page + delta;
    if (next < 0 || next > last) return;
    // Keep arrow keys working when the focused edge control becomes disabled.
    if (next === 0 || next === last) content.current?.focus({ preventScroll: true });
    setPage(next);
  }

  return (
    <dialog
      ref={dialog}
      id="week-eight-concepts"
      aria-label="8회차 바이브 코딩 개념 수업 자료"
      onClose={onClose}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-white p-0 text-neutral-950 open:flex open:flex-col print:hidden"
      onKeyDown={(e) => {
        if (e.target instanceof HTMLSelectElement || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        turn(e.key === "ArrowRight" ? 1 : -1);
      }}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-neutral-200 px-4 py-2 sm:px-8">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-xs font-semibold text-neutral-500">8회차 수업 자료</span>
          <h2 className="font-bold">바이브 코딩 개념</h2>
        </div>
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          className={"flex min-h-11 shrink-0 items-center gap-1 px-2 text-sm " + focusClass}
        >
          닫기 <X size={18} aria-hidden="true" />
        </button>
      </header>
      <div className="mx-auto flex min-h-0 w-full max-w-[1540px] flex-1 flex-col lg:flex-row">
        <nav
          aria-label="개념 수업 목차"
          className="hidden w-64 shrink-0 overflow-y-auto overscroll-contain border-r border-neutral-200 px-5 py-9 lg:block xl:w-72"
        >
          <p className="mb-3 px-3 text-xs font-semibold tracking-wide text-neutral-500">목차</p>
          {conceptTitles.map((title, i) => (
            <button
              type="button"
              key={title}
              onClick={() => setPage(i)}
              aria-current={i === page ? "page" : undefined}
              className={
                "flex min-h-12 w-full items-baseline gap-3 break-keep px-3 py-3 text-left text-sm leading-relaxed " +
                (i === page
                  ? "bg-neutral-950 font-semibold text-white "
                  : "text-neutral-700 hover:bg-neutral-100 ") +
                focusClass
              }
            >
              <span className="shrink-0 text-xs tabular-nums">{number(i)}</span>
              {title}
            </button>
          ))}
        </nav>
        <div className="border-b border-neutral-200 px-4 py-1 lg:hidden">
          <select
            aria-label="개념 수업 목차"
            value={page}
            onChange={(e) => setPage(Number(e.target.value))}
            className={
              "block min-h-11 w-full min-w-0 truncate bg-white text-sm font-semibold " + focusClass
            }
          >
            {conceptTitles.map((title, i) => (
              <option key={title} value={i}>
                {number(i)} · {i === 6 ? "프로젝트별 도구 선택" : title}
              </option>
            ))}
          </select>
        </div>
        <div
          ref={content}
          tabIndex={0}
          role="region"
          aria-label="현재 슬라이드"
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overscroll-contain outline-offset-[-2px]"
        >
          <article
            aria-labelledby="s08-concept-title"
            className="m-auto w-full max-w-[1140px] shrink-0 space-y-5 break-keep px-5 py-6 [overflow-wrap:anywhere] sm:px-10 sm:py-10 xl:space-y-7 xl:px-16"
          >
            <h3
              id="s08-concept-title"
              aria-live="polite"
              aria-atomic="true"
              className="flex items-baseline gap-3 text-2xl font-bold leading-tight tracking-tight sm:gap-5 sm:text-3xl xl:text-4xl"
            >
              <span className="shrink-0 text-neutral-500 tabular-nums">{number(page)}</span>
              {conceptTitles[page]}
            </h3>
            <ConceptPage index={page} />
          </article>
        </div>
      </div>
      <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-neutral-200 px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-8">
        <button
          type="button"
          className={buttonClass + " disabled:opacity-40"}
          disabled={page === 0}
          onClick={() => turn(-1)}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          이전
        </button>
        <span className="text-sm font-semibold tabular-nums">
          {number(page)} / {number(last)}
        </span>
        <button
          type="button"
          className={buttonClass + " disabled:opacity-40"}
          disabled={page === last}
          onClick={() => turn(1)}
        >
          다음
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </footer>
    </dialog>
  );
}
