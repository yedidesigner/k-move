import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  RotateCw,
  Search,
  X,
} from "lucide-react";
import { GLOSSARY_SOURCE_URL, type GlossaryEntry, type GlossaryFilter } from "@/data/glossary";
import { VISUAL_LESSONS } from "./glossary/VisualGlossaryLesson";
import { getGlossaryPractice, hasGlossaryPractice } from "@/data/glossary-practice";
import { getGlossaryLearning, getLearningMode, LEARNING_LABELS } from "@/data/glossary-learning";
import { usePublishedContent } from "@/lib/published-content";
import { PageTitle } from "@/components/lms";
import { hasManagedExample, ManagedTermExample } from "./glossary/ManagedTermExample";
import type { ManagedTerm } from "@/lib/content-model";
import "./glossary.css";
import { getGlossaryDepth } from "@/data/glossary-depth";
import { GlossaryNavigationContext } from "./glossary/navigation-context";
import { TOPICS } from "@/data/design-sources";
import { LibraryMissionPanel } from "./quest/LibraryMissionPanel";
import { inferBookCategory } from "@/quest/lib/engine";

const GlossaryLearningLesson = lazy(() =>
  import("./glossary/GlossaryLearningLesson").then((module) => ({
    default: module.GlossaryLearningLesson,
  })),
);

const PAGE_SIZE = 12;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

function GlossaryCard({
  entry,
  onLearn,
}: {
  entry: ManagedTerm;
  onLearn: (entry: GlossaryEntry, trigger: HTMLButtonElement) => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const descriptionId = useId();
  const [description, note] = entry.description.split("[실무 참고]");
  const lessonId = entry.lessonId;
  const lesson = lessonId ? VISUAL_LESSONS[lessonId] : null;
  const english = entry.managed ? entry.english : (lesson?.english ?? entry.english);
  const hasPractice = hasGlossaryPractice(entry);
  const learning = getGlossaryLearning(entry.id);

  return (
    <div
      className="glossary-card-shell"
      data-interactive={hasPractice}
      data-learning-mode={learning?.mode}
    >
      <button
        type="button"
        className="glossary-card"
        aria-label={`${english} — ${flipped ? "용어로 돌아가기" : "설명 보기"}`}
        aria-pressed={flipped}
        aria-describedby={flipped ? descriptionId : undefined}
        data-flipped={flipped}
        onClick={() => setFlipped((value) => !value)}
      >
        <span className="glossary-card-inner">
          <span className="glossary-card-face glossary-card-front" aria-hidden={flipped}>
            {learning && (
              <span className="glossary-interactive-badge">{LEARNING_LABELS[learning.mode]}</span>
            )}
            <span className="glossary-card-term">
              <span lang="en">{english}</span>
              <span lang="ko" className="glossary-card-pronunciation">
                [{entry.pronunciation}] / {entry.korean}
              </span>
            </span>
            <span className="glossary-card-action">
              <span>뒤집어 설명 보기</span>
              <RotateCw className="size-4" aria-hidden />
            </span>
          </span>
          <span className="glossary-card-face glossary-card-back" aria-hidden={!flipped}>
            <span id={descriptionId} className="glossary-card-explanation" lang="ko">
              <span className="glossary-card-back-term" lang="en">
                {english}
              </span>
              <span className="glossary-card-meaning">{entry.korean}</span>
              <span className="glossary-card-definition">{description}</span>
              <span className="glossary-card-example">
                <span className="glossary-card-example-label">예시</span>
                {entry.example}
              </span>
              {note && (
                <span className="mt-3 block border-t border-current/25 pt-3 text-xs leading-[1.8] opacity-75">
                  <span className="mr-1 font-semibold">실무 참고</span>
                  {note.trim()}
                </span>
              )}
            </span>
            <span className="glossary-card-action">
              <span>용어로 돌아가기</span>
              <RotateCcw className="size-4" aria-hidden />
            </span>
          </span>
        </span>
      </button>
      {(learning || hasManagedExample(entry)) && (
        <button
          type="button"
          className="glossary-learn-button"
          aria-label={`${english} ${hasPractice ? "예시와 직접 해보기" : "시각 예시 보기"}`}
          onClick={(event) => onLearn(entry, event.currentTarget)}
        >
          <span>{hasPractice ? "예시 · 직접 해보기" : "시각 예시 보기"}</span>
          <ArrowUpRight className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

export function Glossary({ initialQuery = "" }: { initialQuery?: string } = {}) {
  const { glossary: entries } = usePublishedContent();
  const availableLetters = new Set(entries.map((entry) => entry.letter));
  const learningFilters = [
    { value: "all", label: "전체", count: entries.length },
    ...Object.entries(LEARNING_LABELS).map(([value, label]) => ({
      value,
      label,
      count: entries.filter((entry) => (getLearningMode(entry) ?? "example") === value).length,
    })),
  ];
  const [query, setQuery] = useState(initialQuery);
  const [letter, setLetter] = useState("ALL");
  const [filter, setFilter] = useState<GlossaryFilter>("all");
  const [topic, setTopic] = useState("all");
  const [page, setPage] = useState(1);
  const [resetKey, setResetKey] = useState(0);
  const [activeEntry, setActiveEntry] = useState<ManagedTerm | null>(null);
  const lessonTriggerRef = useRef<HTMLElement | null>(null);
  const lessonDialogRef = useRef<HTMLDivElement>(null);
  const lessonCloseRef = useRef<HTMLButtonElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const words = query.trim().normalize("NFKC").toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const results = entries.filter(
    (entry) =>
      (letter === "ALL" || entry.letter === letter) &&
      (filter === "all" || (getLearningMode(entry) ?? "example") === filter) &&
      (topic === "all" || (entry.topic || getGlossaryDepth(entry.id)?.topic) === topic) &&
      words.every((word) =>
        [
          entry.english,
          entry.korean,
          entry.pronunciation,
          entry.description,
          entry.example,
          ...(entry.aliases ?? []),
        ]
          .join(" ")
          .normalize("NFKC")
          .toLocaleLowerCase()
          .includes(word),
      ),
  );
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const start = (page - 1) * PAGE_SIZE;
  const visibleEntries = results.slice(start, start + PAGE_SIZE);
  const activePractice = activeEntry ? getGlossaryPractice(activeEntry.id) : undefined;
  const activeLearning = activeEntry ? getGlossaryLearning(activeEntry.id) : undefined;
  useEffect(() => {
    setPage((previous) => Math.min(previous, pageCount));
  }, [pageCount]);
  useEffect(() => {
    setActiveEntry((previous) =>
      previous ? (entries.find((entry) => entry.id === previous.id) ?? null) : null,
    );
  }, [entries]);

  function openLesson(entry: GlossaryEntry, trigger: HTMLButtonElement) {
    lessonTriggerRef.current = trigger;
    setActiveEntry(entry);
  }

  function openRelatedTerm(termId: string, trigger: HTMLAnchorElement) {
    const entry = entries.find((item) => item.id === termId);
    if (!entry || activeEntry?.id === termId) return;
    if (!activeEntry) lessonTriggerRef.current = trigger;
    setActiveEntry(entry);
    if (activeEntry) {
      lessonCloseRef.current?.focus({ preventScroll: true });
      if (lessonDialogRef.current) lessonDialogRef.current.scrollTop = 0;
    }
  }

  function changePage(next: number) {
    setPage(next);
    resultsRef.current?.focus({ preventScroll: true });
    resultsRef.current?.scrollIntoView({ block: "start" });
  }

  function clearFilters() {
    setQuery("");
    setLetter("ALL");
    setFilter("all");
    setTopic("all");
    setPage(1);
    inputRef.current?.focus();
  }

  return (
    <GlossaryNavigationContext.Provider value={openRelatedTerm}>
      <section aria-labelledby="glossary-title">
        <header className="mb-7 border-b border-foreground pb-6">
          <div className="flex items-baseline justify-between gap-4">
            <PageTitle
              titleId="glossary-title"
              title="GLOSSARY"
              description="디자인·AI·UX/UI 실무에서 사용하는 핵심 용어를 정의, 예시, 실습과 함께 찾아봅니다."
            />
            <span className="shrink-0 text-xs tracking-[0.1em] text-muted-foreground">
              <strong className="mr-1.5 text-xl font-medium tracking-tight text-foreground">
                {entries.length}
              </strong>{" "}
              TERMS
            </span>
          </div>
        </header>

        <div className="mb-5 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <label htmlFor="glossary-search" className="sr-only">
              용어 검색
            </label>
            <Search
              className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              ref={inputRef}
              id="glossary-search"
              type="search"
              autoComplete="off"
              placeholder="영어 · 한국어로 검색"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              className="glossary-search min-h-12 w-full border border-border bg-card py-3 pl-11 pr-12 text-sm placeholder:text-muted-foreground"
            />
            {query && (
              <button
                type="button"
                aria-label="검색어 지우기"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                  inputRef.current?.focus();
                }}
                className="absolute right-1 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setResetKey((value) => value + 1)}
            className="inline-flex min-h-12 items-center justify-center gap-2 border border-border bg-card px-4 text-xs font-medium transition-colors hover:bg-muted"
          >
            <RotateCcw className="size-3.5" aria-hidden /> 카드 초기화
          </button>
        </div>

        <div className="glossary-topic-select">
          <label htmlFor="glossary-topic">학습 주제</label>
          <select
            id="glossary-topic"
            value={topic}
            onChange={(event) => {
              setTopic(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">전체 주제</option>
            {TOPICS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <details className="glossary-advanced-filters">
          <summary>
            상세 필터{" "}
            <span>{filter !== "all" || letter !== "ALL" ? "적용 중" : "학습 유형 · 알파벳"}</span>
          </summary>
          <div role="group" aria-label="학습 유형 필터" className="glossary-type-filters">
            {learningFilters.map(({ value, label, count }) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => {
                  setFilter(value as GlossaryFilter);
                  setPage(1);
                }}
              >
                {label} <span>{count}</span>
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="알파벳 필터"
            className="flex gap-1.5 overflow-x-auto border-b border-border pb-5 sm:flex-wrap sm:overflow-visible"
          >
            {["ALL", ...ALPHABET].map((item) => (
              <button
                key={item}
                type="button"
                aria-label={item === "ALL" ? "전체 알파벳" : `${item}로 시작하는 용어`}
                aria-pressed={letter === item}
                disabled={item !== "ALL" && !availableLetters.has(item)}
                onClick={() => {
                  setLetter(item);
                  setPage(1);
                }}
                className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center border px-2.5 text-xs font-medium transition-colors disabled:cursor-default disabled:opacity-25 ${letter === item ? "border-primary bg-primary text-primary-foreground" : "border-transparent hover:enabled:border-border hover:enabled:bg-card"}`}
              >
                {item === "ALL" ? "전체" : item}
              </button>
            ))}
          </div>
        </details>

        <div ref={resultsRef} tabIndex={-1} aria-label="용어 검색 결과" className="scroll-mt-6">
          <div className="flex min-h-16 items-center justify-between gap-3 text-xs text-muted-foreground">
            <p role="status" aria-live="polite">
              {filter === "all"
                ? "전체 용어"
                : learningFilters.find((item) => item.value === filter)?.label}
              {letter !== "ALL" && ` · ${letter}`}{" "}
              <span className="ml-1 font-semibold text-foreground">{results.length}개</span>
              {query.trim() && <span> · 검색 결과</span>}
            </p>
            <span>A–Z</span>
          </div>

          {results.length > 0 ? (
            <ul
              key={`${query}-${letter}-${filter}-${page}-${resetKey}`}
              aria-label="용어 카드"
              className="glossary-card-grid"
            >
              {visibleEntries.map((entry) => (
                <li key={entry.id} className="min-w-0">
                  <GlossaryCard entry={entry} onLearn={openLesson} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="border border-border bg-card px-5 py-14 text-center">
              <p className="font-semibold">일치하는 용어가 없습니다.</p>
              <p className="mt-2 text-sm text-muted-foreground">
                다른 검색어를 입력하거나 학습 유형과 알파벳 필터를 변경해 보세요.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-5 min-h-11 border border-foreground px-5 text-sm font-medium hover:bg-muted"
              >
                전체 용어 보기
              </button>
            </div>
          )}
        </div>

        {results.length > 0 && (
          <nav
            aria-label="용어집 페이지"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5 text-xs"
          >
            <p className="tabular-nums text-muted-foreground">
              {start + 1}–{Math.min(start + PAGE_SIZE, results.length)} / {results.length}
            </p>
            <div className="flex items-center gap-4">
              <button
                type="button"
                aria-label="이전 페이지"
                disabled={page === 1}
                onClick={() => changePage(page - 1)}
                className="flex min-h-11 items-center gap-1.5 border border-border bg-card px-3 hover:enabled:bg-muted disabled:opacity-30"
              >
                <ChevronLeft className="size-4" aria-hidden /> 이전
              </button>
              <span aria-label={`${pageCount}페이지 중 ${page}페이지`} className="tabular-nums">
                {page} / {pageCount}
              </span>
              <button
                type="button"
                aria-label="다음 페이지"
                disabled={page === pageCount}
                onClick={() => changePage(page + 1)}
                className="flex min-h-11 items-center gap-1.5 border border-border bg-card px-3 hover:enabled:bg-muted disabled:opacity-30"
              >
                다음 <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
          </nav>
        )}

        <footer className="glossary-editorial-footer">
          <details>
            <summary>출처·제작 정보</summary>
            <p>
              디자이너가 개념을 이해하고 작업에 적용할 수 있도록 문헌을 대조해 정리했습니다. 개별
              설명의 출처는 각 학습 화면 하단에서 확인할 수 있습니다.
            </p>
            <a href={GLOSSARY_SOURCE_URL} target="_blank" rel="noopener noreferrer">
              초기 용어 목록 <span className="sr-only">(새 탭)</span>
            </a>
          </details>
        </footer>
        <Dialog.Root
          open={activeEntry !== null}
          onOpenChange={(open) => {
            if (!open) setActiveEntry(null);
          }}
        >
          <Dialog.Portal>
            <Dialog.Overlay className="glossary-lesson-overlay" />
            <Dialog.Content
              className="glossary-lesson-dialog"
              ref={lessonDialogRef}
              onEscapeKeyDown={(event) => {
                if (
                  event.target instanceof Element &&
                  event.target.closest(
                    '.vux-cta[data-panel-open="true"], .vux-studio[data-menu-open="true"]',
                  )
                )
                  event.preventDefault();
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                lessonTriggerRef.current?.focus();
              }}
            >
              <div className="glossary-lesson-toolbar">
                <span>
                  K-MOVE <span className="glossary-lesson-toolbar-divider">/</span> VISUAL GLOSSARY
                </span>
                <Dialog.Close
                  ref={lessonCloseRef}
                  className="glossary-lesson-close"
                  aria-label="학습 화면 닫기"
                >
                  <X size={20} aria-hidden />
                  <span>닫기</span>
                </Dialog.Close>
              </div>
              <Dialog.Title className="sr-only">
                {activeEntry
                  ? activeEntry.managed
                    ? activeEntry.english
                    : activeEntry.lessonId
                      ? VISUAL_LESSONS[activeEntry.lessonId].english
                      : activeEntry.english
                  : "용어"}{" "}
                학습
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                용어에 맞는 시각 예시와 관찰 포인트를 보고 이해하는 학습 화면입니다. 조작이 도움이
                되는 용어에는 실습이 함께 제공됩니다.
              </Dialog.Description>
              {activeEntry && <ManagedTermExample term={activeEntry} />}
              {activeEntry && activeLearning ? (
                <Suspense
                  fallback={
                    <p className="p-8" role="status">
                      학습 예시를 불러오고 있습니다.
                    </p>
                  }
                >
                  <GlossaryLearningLesson
                    key={activeEntry.id}
                    entry={activeEntry}
                    learning={activeLearning}
                    practice={activePractice}
                  />
                </Suspense>
              ) : null}
              {activeEntry && (
                <div className="px-6 pb-8">
                  <LibraryMissionPanel
                    key={`glossary:${activeEntry.id}`}
                    contentKind="glossary"
                    contentKey={activeEntry.id}
                    title={`${activeEntry.english} (${activeEntry.korean})`}
                    categoryKey={inferBookCategory(
                      activeEntry.topic || (activeEntry.id.startsWith("vibe-") ? "vibe_coding" : getGlossaryDepth(activeEntry.id)?.topic),
                    )}
                    keySentence={`${activeEntry.korean}: ${activeEntry.description.split("[실무 참고]")[0]?.trim() || activeEntry.example}`}
                  />
                </div>
              )}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </section>
    </GlossaryNavigationContext.Provider>
  );
}
