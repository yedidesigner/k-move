import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
} from "lucide-react";
import { usePracticeProgress, type progressConfig } from "@/hooks/use-practice-progress";

export const focusClass =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black";
export const buttonClass = `inline-flex min-h-11 items-center justify-center gap-2 border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-black hover:bg-neutral-100 ${focusClass}`;
export const primaryClass = `inline-flex min-h-12 items-center justify-center gap-2 border border-black bg-black px-5 py-3 text-sm font-semibold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:border-neutral-200 disabled:bg-neutral-200 disabled:text-neutral-500 ${focusClass}`;

type WorkbookDownload = { url: string; fileName: string; label?: string };

type Step = {
  number: number;
  shortTitle: string;
  title: string;
  goal: string;
  checks: string[];
  actions: string[];
};
export type CheckProps = {
  checks: Record<string, boolean>;
  setCheck: (id: string, checked: boolean) => void;
};

export function PracticeWorkbook<T extends Step>({
  week,
  workbookTitle = "K-MOVE English Lab",
  reviewOnly = false,
  userId,
  config,
  steps,
  download,
  intro,
  renderPreparation,
  renderStepAction,
  renderStep,
  renderSubmission,
  help,
}: {
  week: number;
  workbookTitle?: string;
  reviewOnly?: boolean;
  userId: string | null;
  config: ReturnType<typeof progressConfig>;
  steps: T[];
  download: WorkbookDownload | ((stage: number) => WorkbookDownload);
  intro: string;
  renderPreparation: (props: CheckProps & { onStart: () => void }) => ReactNode;
  renderStepAction?: (step: T) => ReactNode;
  renderStep: (step: T) => ReactNode;
  renderSubmission: (props: CheckProps & { onBack: () => void }) => ReactNode;
  help: (step: T) => ReactNode;
}) {
  const { id, last } = config;
  const count = steps.length;
  const finalLabel = reviewOnly ? "복습 점검" : "점검·제출";
  const stages = [
    { number: 0, label: "실습 준비", detail: "도구와 진행 방법" },
    ...steps.map((step) => ({
      number: step.number,
      label: step.shortTitle,
      detail: step.title,
    })),
    { number: last, label: finalLabel, detail: "결과물 정리하기" },
  ];
  const { activeStep, checks, setActiveStep, setCheck, storageState } = usePracticeProgress(
    userId,
    config,
  );
  const file = typeof download === "function" ? download(activeStep) : download;
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);
  const moveFocus = useRef(false);
  const initializedHash = useRef(false);
  const completed = steps
    .filter((step) => step.checks.every((_, index) => checks[`step-${step.number}-${index}`]))
    .map((step) => step.number);
  const step = steps.find((item) => item.number === activeStep);
  const currentStage = stages.find((item) => item.number === activeStep)!;

  function navigate(number: number) {
    if (number === activeStep) return;
    moveFocus.current = true;
    setActiveStep(number);
  }

  // Keep links to the original STEP anchors useful without adding routing state.
  useEffect(() => {
    if (initializedHash.current) return;
    initializedHash.current = true;
    const hash = window.location.hash;
    const linked = steps.find((item) => hash === `#${id}-step-${item.number}`);
    if (linked) setActiveStep(linked.number);
    else if (hash === `#${id}-submission`) setActiveStep(last);
    else if (hash === `#${id}-preparation`) setActiveStep(0);
  }, [id, last, steps, setActiveStep]);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView?.({ block: "start", behavior: "auto" });
    // Replace only our old lesson anchor, preserving unrelated URL state.
    if (window.location.hash.startsWith(`#${id}-`)) {
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
    }
  }, [activeStep, id]);

  return (
    <section
      id={`${id}-practice`}
      aria-label={`${week}회차 단계별 실습 워크북`}
      className="mt-5 [overflow-wrap:anywhere]"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-b border-neutral-200 pb-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-sm font-bold">{workbookTitle}</p>
            <p className="text-xs text-neutral-500" aria-live="polite">
              {completed.length} / {count}단계 완료
            </p>
          </div>
          <progress
            aria-label="완료한 실습 단계"
            max={count}
            value={completed.length}
            className="mt-2 block h-1.5 w-full max-w-64 overflow-hidden bg-neutral-100 accent-black [&::-webkit-progress-bar]:bg-neutral-100 [&::-webkit-progress-value]:bg-black [&::-moz-progress-bar]:bg-black"
          />
        </div>
        <a
          href={file.url}
          download={file.fileName}
          className={`inline-flex min-h-11 items-center gap-2 text-xs font-medium text-neutral-600 underline-offset-4 hover:text-black hover:underline ${focusClass}`}
        >
          <Download size={15} aria-hidden="true" /> {file.label ?? "전체 프롬프트 TXT"}
        </a>
      </div>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[166px_minmax(0,1fr)] xl:gap-7">
        <aside className="min-w-0 xl:sticky xl:top-6 xl:self-start">
          <nav aria-label={`${week}회차 실습 단계`} className="lms-step-navigation hidden xl:block">
            <p className="mb-3 text-xs font-semibold text-neutral-500">단계별 실습</p>
            <ol className="space-y-1">
              {stages.map((stage) => {
                const isActive = activeStep === stage.number;
                const isDone = completed.includes(stage.number);
                return (
                  <li key={stage.number}>
                    <button
                      type="button"
                      onClick={() => navigate(stage.number)}
                      aria-current={isActive ? "step" : undefined}
                      className={`flex min-h-16 w-full items-start gap-3 border-l-2 px-3 py-3 text-left ${isActive ? "border-black bg-neutral-100" : "border-transparent hover:bg-neutral-50"} ${focusClass}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex size-6 shrink-0 items-center justify-center border text-xs font-semibold ${isActive || isDone ? "border-black bg-black text-white" : "border-neutral-300 bg-white text-neutral-500"}`}
                      >
                        {isDone ? (
                          <Check size={14} />
                        ) : stage.number === 0 ? (
                          "·"
                        ) : stage.number === last ? (
                          "✓"
                        ) : (
                          stage.number
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{stage.label}</span>
                        <span className="mt-0.5 block text-xs text-neutral-500">
                          {isActive
                            ? "현재 단계"
                            : isDone
                              ? "확인 완료"
                              : stage.number === 0 || stage.number === last
                                ? stage.detail
                                : `STEP ${stage.number}`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
          <div className="lms-step-navigation flex items-center gap-3 border border-neutral-300 bg-white p-3 xl:hidden">
            <label
              htmlFor={`${id}-stage-select`}
              className="shrink-0 text-xs font-semibold text-neutral-600 max-[420px]:sr-only"
            >
              단계 이동
            </label>
            <select
              id={`${id}-stage-select`}
              value={activeStep}
              onChange={(event) => navigate(Number(event.target.value))}
              className={`min-h-11 w-full min-w-0 bg-white px-2 text-base font-semibold ${focusClass}`}
            >
              {stages.map((stage) => (
                <option key={stage.number} value={stage.number}>
                  {stage.number > 0 && stage.number < last ? `STEP ${stage.number} · ` : ""}
                  {stage.label}
                  {completed.includes(stage.number) ? " · 완료" : ""}
                </option>
              ))}
            </select>
          </div>
          <p className="mt-3 text-xs leading-5 text-neutral-500">
            단계는 자유롭게 다시 열 수 있어요.
          </p>
          <p
            className="mt-2 text-xs leading-5 text-neutral-500"
            role={storageState === "unavailable" ? "status" : undefined}
          >
            {storageState === "saved"
              ? "실습 위치와 체크는 내 계정의 현재 브라우저에 저장됩니다."
              : storageState === "unavailable"
                ? "브라우저에 저장하지 못했습니다. 창을 닫기 전에 진행 위치를 메모해 주세요."
                : "현재 화면에서 실습 위치와 체크를 확인할 수 있습니다."}
          </p>
        </aside>

        <article
          ref={panel}
          id={
            activeStep === 0
              ? `${id}-preparation`
              : activeStep === last
                ? `${id}-submission`
                : `${id}-step-${activeStep}`
          }
          aria-labelledby={`${id}-stage-heading`}
          className="min-w-0 scroll-mt-6 border border-neutral-200 bg-white"
        >
          <header className="border-b border-neutral-200 px-5 py-5 sm:px-7 sm:py-6">
            <p className="text-xs font-semibold tracking-wide text-neutral-500">
              {activeStep === 0
                ? "시작하기 전에"
                : activeStep === last
                  ? "마무리"
                  : `STEP ${activeStep} OF ${count}`}
            </p>
            <h2
              ref={heading}
              id={`${id}-stage-heading`}
              tabIndex={-1}
              className="mt-2 break-keep text-xl font-bold leading-snug outline-none sm:text-2xl"
            >
              {step?.title ?? currentStage.label}
            </h2>
            {step && renderStepAction?.(step)}
            <p className="mt-3 break-keep text-sm leading-7 text-neutral-600">
              {step?.goal ??
                (activeStep === 0
                  ? intro
                  : reviewOnly
                    ? "복습한 내용을 체크하세요. 필요한 단계로 돌아가 시안과 연결 상태를 다시 확인할 수 있습니다."
                    : `직접 확인한 결과와 남은 문제를 정리하고, 과제&피드백의 ${week}회차에 결과물을 등록하세요.`)}
            </p>
          </header>
          <div className="px-5 py-6 sm:px-7">
            {activeStep === 0 ? (
              renderPreparation({ checks, setCheck, onStart: () => navigate(1) })
            ) : step ? (
              <PracticeStep
                key={step.number}
                step={step}
                id={id}
                count={count}
                finalLabel={finalLabel}
                checks={checks}
                setCheck={setCheck}
                onNavigate={navigate}
                help={help(step)}
              >
                {renderStep(step)}
              </PracticeStep>
            ) : (
              renderSubmission({ checks, setCheck, onBack: () => navigate(count) })
            )}
          </div>
        </article>
      </div>
    </section>
  );
}

export function ToolCard({
  title,
  detail,
  url,
  label,
}: {
  title: string;
  detail: string;
  url: string;
  label: string;
}) {
  return (
    <div className="min-w-0 border border-neutral-200 p-4">
      <p className="text-sm font-bold">{title}</p>
      <p className="mt-1 text-xs leading-6 text-neutral-500">{detail}</p>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={`${buttonClass} mt-3 w-full`}
        aria-label={`${label} (새 탭)`}
      >
        {label}
        <ExternalLink size={14} aria-hidden="true" />
      </a>
    </div>
  );
}

function PracticeStep({
  step,
  checks,
  setCheck,
  onNavigate,
  count,
  finalLabel,
  id,
  children,
  help,
}: CheckProps & {
  step: Step;
  onNavigate: (step: number) => void;
  count: number;
  finalLabel: string;
  id: string;
  children: ReactNode;
  help: ReactNode;
}) {
  const ready = step.checks.every((_, index) => checks[`step-${step.number}-${index}`]);
  const nextLabel = step.number === count ? finalLabel : `STEP ${step.number + 1}`;
  return (
    <div className="space-y-7">
      <section aria-label="이번 단계 진행 방법">
        <h3 className="text-base font-bold">지금 할 일</h3>
        <ol className="mt-3 space-y-2">
          {step.actions.map((action, index) => (
            <li key={action} className="flex gap-3 text-sm leading-7 text-neutral-600">
              <span className="shrink-0 font-semibold text-black">{index + 1}.</span>
              <span className="break-keep">{action}</span>
            </li>
          ))}
        </ol>
      </section>

      {children}
      <section
        aria-labelledby={`${id}-checks-${step.number}`}
        className="border-t border-neutral-200 pt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={`${id}-checks-${step.number}`} className="text-base font-bold">
            결과를 직접 확인하세요
          </h3>
          <span className="text-xs text-neutral-500">
            {step.checks.filter((_, index) => checks[`step-${step.number}-${index}`]).length} /{" "}
            {step.checks.length} 확인
          </span>
        </div>
        <CheckList
          items={step.checks}
          prefix={`step-${step.number}`}
          checks={checks}
          setCheck={setCheck}
        />
        <p className="mt-2 text-xs leading-6 text-neutral-500">
          체크는 내 실습 확인용입니다. 과제 제출이나 강사 평가로 처리되지 않습니다.
        </p>
      </section>

      {help}

      <footer className="border-t border-neutral-200 pt-5">
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button type="button" onClick={() => onNavigate(step.number - 1)} className={buttonClass}>
            <ArrowLeft size={15} aria-hidden="true" />
            {step.number === 1 ? "실습 준비" : `STEP ${step.number - 1}`}
          </button>
          <button
            type="button"
            disabled={!ready}
            onClick={() => onNavigate(step.number + 1)}
            className={primaryClass}
          >
            {ready ? `확인 완료 · ${nextLabel}로` : "완료 기준을 체크해 주세요"}
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
        {!ready && (
          <div className="mt-3 text-right">
            <button
              type="button"
              onClick={() => onNavigate(step.number + 1)}
              className={`min-h-11 text-xs text-neutral-600 underline underline-offset-4 ${focusClass}`}
            >
              {nextLabel} 먼저 살펴보기
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}

export function CheckList({
  items,
  prefix,
  checks,
  setCheck,
}: CheckProps & { items: string[]; prefix: string }) {
  return (
    <ul className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200">
      {items.map((item, index) => {
        const id = `${prefix}-${index}`;
        return (
          <li key={id}>
            <label
              className={`flex min-h-12 cursor-pointer items-start gap-3 px-2 py-3 ${checks[id] ? "bg-neutral-50" : "hover:bg-neutral-50"}`}
            >
              <input
                type="checkbox"
                checked={!!checks[id]}
                onChange={(event) => setCheck(id, event.target.checked)}
                className={`mt-1 size-5 shrink-0 accent-black ${focusClass}`}
              />
              <span className="min-w-0 break-keep text-sm leading-7">{item}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

export function CopyablePrompt({
  title,
  prompt,
  target,
  kind = "프롬프트",
}: {
  title: string;
  prompt: string;
  target: string;
  kind?: string;
}) {
  const id = useId();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [selectAfterOpen, setSelectAfterOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!expanded || !selectAfterOpen || !textarea.current) return;
    textarea.current.focus();
    textarea.current.select();
    textarea.current.setSelectionRange(0, prompt.length);
    setSelectAfterOpen(false);
  }, [expanded, selectAfterOpen, prompt]);

  function selectPrompt() {
    setExpanded(true);
    setSelectAfterOpen(true);
    setNotice(
      "전체 내용을 선택했습니다. Ctrl+C 또는 ⌘C로 복사하세요. 모바일에서는 선택된 글을 길게 눌러 복사할 수 있습니다.",
    );
  }

  async function copyPrompt() {
    setCopying(true);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setNotice(
        `전체 ${kind}${kind === "양식" || kind === "SQL" ? "을" : "를"} 복사했습니다. ${target}에 붙여넣으세요.`,
      );
    } catch {
      setCopied(false);
      setExpanded(true);
      setSelectAfterOpen(true);
      setNotice(
        "자동 복사가 제한되어 전문을 열고 전체 내용을 선택했습니다. Ctrl+C 또는 ⌘C로 복사하세요. 모바일에서는 선택된 글을 길게 눌러 복사할 수 있습니다.",
      );
    } finally {
      setCopying(false);
    }
  }

  return (
    <section aria-label={title} className="border border-neutral-300 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold">{title}</h3>
          <p className="mt-1 text-xs leading-6 text-neutral-500">
            복사 버튼을 누르면 전체 내용이 복사됩니다.
          </p>
        </div>
        <button
          type="button"
          disabled={copying}
          onClick={() => void copyPrompt()}
          aria-label={`${title} 전체 복사`}
          className={`${primaryClass} w-full sm:w-auto`}
        >
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {copying ? "복사 중…" : copied ? "복사 완료 · 다시 복사" : `${kind} 복사`}
        </button>
      </div>
      <p
        id={`${id}-notice`}
        role="status"
        aria-live="polite"
        className="mt-3 text-xs leading-6 text-neutral-600"
      >
        {notice || `복사한 뒤 ${target}에 붙여넣으세요.`}
      </p>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={`${id}-full`}
        onClick={() => setExpanded((value) => !value)}
        className={`mt-2 inline-flex min-h-11 items-center gap-2 text-xs font-medium text-neutral-600 ${focusClass}`}
      >
        {kind} {expanded ? "전문 접기" : "전문 보기"}
        <ChevronDown size={14} aria-hidden="true" className={expanded ? "rotate-180" : ""} />
      </button>
      {expanded && (
        <div id={`${id}-full`} className="mt-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={`${id}-prompt`} className="text-xs font-semibold">
              {title} 전문
            </label>
            <button type="button" onClick={selectPrompt} className={buttonClass}>
              전체 선택
            </button>
          </div>
          <textarea
            ref={textarea}
            id={`${id}-prompt`}
            readOnly
            value={prompt}
            rows={10}
            wrap="soft"
            spellCheck={false}
            aria-describedby={`${id}-notice`}
            className={`block w-full resize-y rounded-none border border-neutral-300 bg-neutral-50 p-3 font-sans text-base leading-7 text-neutral-800 ${focusClass}`}
          />
        </div>
      )}
    </section>
  );
}
