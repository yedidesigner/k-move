import { TypingNotebook } from "@/quest/app/TypingNotebook";
import { notebookText } from "@/quest/lib/notebook";
import { useImperativeHandle, type Ref, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { BookCheck, CheckCircle2, HelpCircle, PenLine, RotateCcw } from "lucide-react";
import { useQuestV1 } from "@/quest/lib/quest-provider";
import {
  evaluateCopyTyping,
  readingKingAchievementMessage,
  READING_WAIT_PROMPT,
  type BookCategoryKey,
} from "@/quest/lib/engine";
import { getCopyTypingDraft, saveCopyTypingDraft } from "@/quest/lib/session-store";

export type LibraryQuizSpec = {
  question: string;
  options: string[];
  correctIndex: number;
  hint: string;
};

export function buildDefaultLibraryQuiz(params: {
  title: string;
  keySentence: string;
  applicationPrompt?: string;
}): LibraryQuizSpec {
  const shortTitle = params.title.trim();
  const prompt = params.applicationPrompt?.trim();
  return {
    question: prompt
      ? `새 작업 상황에서 「${shortTitle}」 원칙을 가장 올바르게 적용한 선택은? (${prompt})`
      : `새로운 디자인 작업에서 「${shortTitle}」 핵심 개념을 실무에 올바르게 적용한 사례는 무엇인가요?`,
    options: [
      `사용자의 맥락과 판단 근거를 먼저 확인하고 「${shortTitle}」의 기준에 맞춰 구조를 조정한다.`,
      `근거 없이 시각 장식만 반복해 화면의 정보 위계를 흐린다.`,
      `사용자 검증 없이 임의의 규칙을 화면마다 다르게 적용한다.`,
    ],
    correctIndex: 0,
    hint: `「${shortTitle}」의 핵심 원칙이 사용자 이해와 판단 근거로 어떻게 연결되는지 본문을 다시 확인해 보세요.`,
  };
}

export function LibraryMissionPanel({
  contentKind,
  contentKey,
  title,
  categoryKey,
  keySentence,
  observationPrompt,
  quiz,
  active = true,
  onOpenRoom,
  onNextMaterial,
  readerStart,
  onReaderReturn,
}: {
  contentKind: "guide" | "glossary";
  contentKey: string;
  title: string;
  categoryKey: BookCategoryKey;
  keySentence: string;
  observationPrompt?: string;
  quiz?: LibraryQuizSpec | undefined;
  active?: boolean;
  onOpenRoom?: () => void;
  onReaderReturn?: () => void;
  readerStart?: Ref<() => Promise<boolean>>;
  onNextMaterial?: () => void;
}) {
  const quest = useQuestV1();
  const navigate = useNavigate();
  const missionId = `${contentKind}:${contentKey}`;
  const cleanSentence = useMemo(
    () =>
      readerStart
        ? notebookText(keySentence)
        : keySentence.trim().replace(/\s+/g, " ").slice(0, 140),
    [keySentence, readerStart],
  );
  const effectiveQuiz = useMemo(
    () => quiz ?? buildDefaultLibraryQuiz({ title, keySentence: cleanSentence }),
    [quiz, title, cleanSentence],
  );

  const ownedBook = quest?.account.books.find(
    (b) => b.contentKind === contentKind && b.contentKey === contentKey,
  );
  const progressRec = quest?.account.readingProgress[missionId];
  const requiredSeconds =
    contentKind === "guide"
      ? (quest?.settings.resource_read_seconds ?? 60)
      : (quest?.settings.glossary_read_seconds ?? 25);
  const rewardPoints =
    contentKind === "guide"
      ? (quest?.settings.resource_points ?? 30)
      : (quest?.settings.glossary_points ?? 10);

  const [step, setStep] = useState<"idle" | "typing" | "quiz" | "done">(
    ownedBook ? "done" : "idle",
  );
  const [waitHint, setWaitHint] = useState("");
  const [typed, setTyped] = useState(() =>
    quest ? getCopyTypingDraft(quest.sessionScope, missionId) : "",
  );
  const [isComposing, setIsComposing] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [quizFeedback, setQuizFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [delayedNotice, setDelayedNotice] = useState(false);
  const [celebration60, setCelebration60] = useState(false);
  const [rewardBanner, setRewardBanner] = useState("");

  // Hidden active exposure tracker: runs automatically without start button, pauses when tab hidden/blurred.
  const pendingSecRef = useRef(0);
  const syncRef = useRef(quest?.syncReading);
  syncRef.current = quest?.syncReading;

  const tracking =
    active &&
    !!quest &&
    !ownedBook &&
    step === "idle" &&
    (progressRec?.activeSeconds ?? 0) < requiredSeconds;
  useEffect(() => {
    if (!tracking) return;
    let active = true;
    const isWindowVisible = () =>
      typeof document !== "undefined" &&
      document.visibilityState === "visible" &&
      (typeof document.hasFocus !== "function" || document.hasFocus());

    const tick = window.setInterval(() => {
      if (!active || !isWindowVisible()) return;
      pendingSecRef.current += 1;
      if (pendingSecRef.current >= 5) {
        const flush = pendingSecRef.current;
        pendingSecRef.current = 0;
        void syncRef.current?.({ contentKind, contentKey, deltaSeconds: flush });
      }
    }, 1000);

    const flushNow = () => {
      if (pendingSecRef.current > 0) {
        const flush = pendingSecRef.current;
        pendingSecRef.current = 0;
        void syncRef.current?.({ contentKind, contentKey, deltaSeconds: flush });
      }
    };

    const onVisibility = () => {
      if (document.visibilityState !== "visible") flushNow();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", flushNow);
    window.addEventListener("pagehide", flushNow);
    return () => {
      active = false;
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", flushNow);
      window.removeEventListener("pagehide", flushNow);
      flushNow();
    };
  }, [tracking, contentKind, contentKey]);

  const quizStart = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (readerStart && step === "quiz") {
      quizStart.current?.focus({ preventScroll: true });
      quizStart.current?.scrollIntoView({ block: "nearest" });
    }
  }, [readerStart, step]);
  useImperativeHandle(readerStart, () => handleStartTyping);
  if (!quest) return null;

  const typingEval = evaluateCopyTyping(cleanSentence, typed, isComposing);
  const mobileChunks = cleanSentence.split(" ").filter(Boolean);

  async function handleStartTyping() {
    if (!quest) return false;
    if (ownedBook || step !== "idle") return true;
    setWaitHint("");
    let totalSeconds = progressRec?.activeSeconds ?? 0;
    if (pendingSecRef.current > 0) {
      const flush = pendingSecRef.current;
      pendingSecRef.current = 0;
      totalSeconds = await quest.syncReading({ contentKind, contentKey, deltaSeconds: flush });
    }
    if (totalSeconds < requiredSeconds) {
      // Preserve reading scroll position and show calm observation guidance (no timer/countdown).
      setWaitHint(observationPrompt || READING_WAIT_PROMPT);
      return false;
    }
    setStep("typing");
    return true;
  }

  function handleTypingChange(next: string, committed = true) {
    setTyped(next);
    if (quest && committed) saveCopyTypingDraft(quest.sessionScope, missionId, next);
  }

  function appendChunk(chunk: string) {
    const next = typed.trim() ? `${typed.trim()} ${chunk}` : chunk;
    handleTypingChange(next);
  }

  async function handleQuizSubmit() {
    if (!quest || submitting || selectedOption === null) return;
    if (selectedOption !== effectiveQuiz.correctIndex) {
      // Zero penalty: show hint & let student revisit content without redoing reading/typing.
      setQuizFeedback(effectiveQuiz.hint);
      return;
    }
    setSubmitting(true);
    setQuizFeedback("");
    try {
      const res = await quest.completeLibrary({
        contentKind,
        contentKey,
        title,
        categoryKey,
        copiedSentence: cleanSentence,
        quizPassed: true,
      });
      if (res.error) {
        setQuizFeedback(res.error);
        return;
      }
      setStep("done");
      setDelayedNotice(res.delayed);
      if (res.events.includes("study_room_unlocked")) {
        setCelebration60(true);
      }
      if (res.granted) {
        setRewardBanner(`+${res.pointsAwarded}P · 책 1권이 내 책장에 꽂혔어요!`);
      }
      saveCopyTypingDraft(quest.sessionScope, missionId, "");
    } finally {
      setSubmitting(false);
    }
  }

  function showQuiz() {
    setSelectedOption(null);
    setQuizFeedback("");
    setStep("quiz");
  }
  if (readerStart && step === "typing" && !ownedBook) {
    return (
      <TypingNotebook
        title={title}
        target={cleanSentence}
        value={typed}
        onInput={handleTypingChange}
        onQuiz={showQuiz}
      />
    );
  }

  return (
    <section
      aria-label="도서관 자율 학습 미션"
      className="mt-8 border border-border bg-muted/30 p-5 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold">
          <BookCheck className="size-4" aria-hidden />
          <span>
            {contentKind === "guide" ? "학습자료 미션" : "용어집 독립 미션"} · 완료 시{" "}
            {rewardPoints}P + 책 1권
          </span>
        </div>
        {quest.preview && (
          <span className="border border-border bg-background px-2 py-0.5 text-xs text-muted-foreground">
            미리보기 샌드박스 (실제 학생 기록 미반영)
          </span>
        )}
      </div>

      {ownedBook || step === "done" ? (
        <div className="mt-3 space-y-3">
          <p className="flex items-center gap-2 font-medium text-emerald-700" role="status">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden />
            {delayedNotice && !ownedBook
              ? "미션을 완료했어요. 지급 내역을 확인하고 있어요."
              : rewardBanner ||
                "이미 책장에 소장된 자료예요. 복습할 때는 미션 없이 자유롭게 열람할 수 있어요."}
          </p>
          {delayedNotice && !ownedBook && (
            <p
              role="status"
              className="border border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-900"
            >
              학습 완료 · 보상 반영 중 (연결이 복구되면 누락 보상만 1회 자동 반영돼요)
            </p>
          )}
          {celebration60 && (
            <div
              role="status"
              className="space-y-3 border-2 border-indigo-400 bg-indigo-50 p-4 text-indigo-950"
            >
              <p className="font-semibold">
                {readingKingAchievementMessage(quest.account.displayName)}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={
                    onOpenRoom ??
                    (() => void navigate({ to: "/project-quest", search: { view: "room" } }))
                  }
                  className="min-h-10 bg-indigo-900 px-4 text-xs font-semibold text-white"
                >
                  서재 둘러보기
                </button>
                {onNextMaterial && (
                  <button
                    type="button"
                    onClick={onNextMaterial}
                    className="min-h-10 border border-indigo-900 bg-white px-4 text-xs font-semibold text-indigo-900"
                  >
                    다음 자료 보기
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      ) : step === "idle" ? (
        <div className="mt-3 space-y-3">
          <p className="text-xs leading-6 text-muted-foreground">
            자유롭게 읽은 뒤 아래 버튼을 눌러 핵심 문장을 따라 쓰고 적용 퀴즈 1문항을 풀면 책과
            포인트가 지급돼요.
          </p>
          <button
            type="button"
            onClick={() => void handleStartTyping()}
            className="inline-flex min-h-10 items-center gap-2 border border-foreground bg-foreground px-4 text-xs font-semibold text-background"
          >
            <PenLine className="size-4" aria-hidden />
            따라 쓰기
          </button>
          {waitHint && (
            <p
              role="status"
              className="border border-border bg-background px-3 py-2 text-xs leading-6"
            >
              {(progressRec?.activeSeconds ?? 0) >= requiredSeconds
                ? "이제 위의 ‘따라 쓰기’를 눌러 시작할 수 있어요."
                : waitHint}
            </p>
          )}
        </div>
      ) : step === "typing" ? (
        <div className="mt-4 space-y-3">
          <p className="text-xs font-semibold text-muted-foreground">
            1단계 · 핵심 문장 따라 쓰기 (띄어쓰기·영문 대소문자는 유연하게 확인해요)
          </p>
          <blockquote className="border-l-2 border-foreground bg-background px-3 py-2 font-medium leading-6">
            {cleanSentence}
          </blockquote>
          <textarea
            aria-label="핵심 문장 따라 쓰기 입력"
            rows={2}
            value={typed}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={(event) => {
              setIsComposing(false);
              handleTypingChange(event.currentTarget.value);
            }}
            onChange={(event) => handleTypingChange(event.target.value)}
            placeholder="위 핵심 문장을 그대로 따라 적어 보세요."
            className="w-full border border-border bg-background p-3 text-sm"
          />
          {!readerStart && (
            <div className="flex flex-wrap gap-1.5" aria-label="모바일 어절 보조 입력">
              {mobileChunks.slice(0, 8).map((chunk, idx) => (
                <button
                  key={`${chunk}-${idx}`}
                  type="button"
                  onClick={() => appendChunk(chunk)}
                  className="min-h-8 border border-border bg-background px-2 text-xs hover:bg-muted"
                >
                  + {chunk}
                </button>
              ))}
            </div>
          )}
          {typingEval.hasError && (
            <p role="status" className="text-xs text-amber-800">
              문장이 조금 다른 부분이 있어요. 천천히 다시 확인해 보세요.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!typingEval.matched}
              onClick={showQuiz}
              className="min-h-10 bg-foreground px-4 text-xs font-semibold text-background disabled:opacity-40"
            >
              적용 퀴즈 풀기
            </button>
            <button
              type="button"
              onClick={() => handleTypingChange("")}
              className="inline-flex min-h-10 items-center gap-1 border border-border bg-background px-3 text-xs"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              지우기
            </button>
          </div>
        </div>
      ) : (
        <div ref={quizStart} className="mt-4 space-y-3" aria-label="적용 퀴즈 1문항" tabIndex={-1}>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <HelpCircle className="size-4" aria-hidden />
            2단계 · 적용 퀴즈 1문항 (따라 쓴 문장은 잠시 가려집니다)
          </p>
          <p className="font-medium leading-6">{effectiveQuiz.question}</p>
          <div className="space-y-2" role="radiogroup" aria-label="퀴즈 선택지">
            {effectiveQuiz.options.map((opt, idx) => (
              <label
                key={opt}
                className={`flex cursor-pointer items-start gap-2.5 border p-3 text-xs leading-5 ${
                  selectedOption === idx
                    ? "border-foreground bg-background"
                    : "border-border bg-background/60"
                }`}
              >
                <input
                  type="radio"
                  name={`quiz-${missionId}`}
                  checked={selectedOption === idx}
                  onChange={() => setSelectedOption(idx)}
                  className="mt-0.5"
                />
                <span>{opt}</span>
              </label>
            ))}
          </div>
          {quizFeedback && (
            <div
              role="status"
              className="space-y-2 border border-amber-400 bg-amber-50 p-3 text-xs text-amber-950"
            >
              <p>{quizFeedback}</p>
              <button
                type="button"
                onClick={
                  onReaderReturn ??
                  (readerStart
                    ? () => setStep("typing")
                    : () => window.scrollTo?.({ top: 0, behavior: "smooth" }))
                }
                className="underline font-semibold"
              >
                {readerStart && !onReaderReturn
                  ? "따라 쓴 문장 다시 보기"
                  : "관련 부분 다시 보기 (읽기·따라 쓰기 유지)"}
              </button>
            </div>
          )}
          <button
            type="button"
            disabled={selectedOption === null || submitting}
            onClick={() => void handleQuizSubmit()}
            className="min-h-10 bg-foreground px-4 text-xs font-semibold text-background disabled:opacity-40"
          >
            {submitting ? "보상 확인 중…" : "정답 확인하고 보상 받기"}
          </button>
        </div>
      )}
    </section>
  );
}
