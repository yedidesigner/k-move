import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, ChevronDown, ExternalLink } from "lucide-react";
import { sevenProgress } from "@/hooks/use-week-seven-progress";
import {
  PracticeWorkbook,
  CopyablePrompt,
  CheckList,
  ToolCard,
  type CheckProps,
  focusClass,
  buttonClass,
  primaryClass,
} from "./PracticeWorkbook";
export { CopyablePrompt } from "./PracticeWorkbook";
import { useAuth } from "@/lib/auth";
import {
  WEEK_SEVEN_CHECKLIST,
  WEEK_SEVEN_ERROR_PROMPT,
  WEEK_SEVEN_PREPARATION,
  WEEK_SEVEN_PROMPT_DOWNLOAD,
  WEEK_SEVEN_START_RULES,
  WEEK_SEVEN_STEPS,
  WEEK_SEVEN_SUBMISSIONS,
  type WeekSevenPracticeStep,
} from "@/data/week-seven-practice";
export function WeekSevenResources({ sessionId }: { sessionId: string }) {
  const { user, isStudentPreview } = useAuth();
  const userId = isStudentPreview ? null : (user?.id ?? null);
  if (sessionId !== "S07") return null;
  return <WeekSevenWorkbook key={userId ?? "session"} userId={userId} />;
}

/** Student-facing workbook view; the session route retains the existing auth boundary. */
export function WeekSevenWorkbook({ userId }: { userId: string | null }) {
  return (
    <PracticeWorkbook
      week={7}
      userId={userId}
      config={sevenProgress}
      steps={WEEK_SEVEN_STEPS}
      download={WEEK_SEVEN_PROMPT_DOWNLOAD}
      intro="OPIc·TOEIC 학습 웹앱을 만듭니다. 한 단계씩 실행하고 결과를 확인한 뒤 다음으로 넘어가세요."
      renderPreparation={(props) => <Preparation {...props} />}
      renderStep={(step) => <SevenPrompt step={step} />}
      renderSubmission={(props) => <Submission {...props} />}
      help={() => <Troubleshooting />}
    />
  );
}
function Preparation({ checks, setCheck, onStart }: CheckProps & { onStart: () => void }) {
  return (
    <div className="space-y-7">
      <div className="border-l-2 border-black bg-neutral-50 px-4 py-4">
        <p className="text-sm font-bold">오늘 만들 결과물</p>
        <p className="mt-2 break-keep text-sm leading-7 text-neutral-600">
          강의 선택 → 말하기·문제 풀이 → 기록 확인 → 복습으로 이어지는 웹앱
        </p>
        <p className="mt-2 text-xs leading-6 text-neutral-500">
          강의 8개 · OPIc 질문 3개 · TOEIC 문항 6개가 프롬프트에 준비되어 있어요.
        </p>
      </div>
      <section aria-labelledby="s07-ready-heading">
        <h3 id="s07-ready-heading" className="text-base font-bold">
          준비물을 확인하세요
        </h3>
        <CheckList
          items={WEEK_SEVEN_PREPARATION}
          prefix="prep"
          checks={checks}
          setCheck={setCheck}
        />
      </section>
      <section aria-labelledby="s07-tools-heading">
        <h3 id="s07-tools-heading" className="text-base font-bold">
          두 도구를 열어두세요
        </h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <ToolCard
            title="Gemini"
            detail="STEP 1 · 기획안 작성"
            url="https://gemini.google.com/"
            label="Gemini 열기"
          />
          <ToolCard
            title="Google AI Studio"
            detail="STEP 2~5 · 웹앱 제작·수정"
            url="https://aistudio.google.com/apps"
            label="AI Studio 열기"
          />
        </div>
      </section>
      <section aria-labelledby="s07-rules-heading">
        <h3 id="s07-rules-heading" className="text-base font-bold">
          이 순서만 기억하세요
        </h3>
        <ol className="mt-3 space-y-3">
          {WEEK_SEVEN_START_RULES.map((rule, index) => (
            <li key={rule} className="flex gap-3 text-sm leading-7 text-neutral-600">
              <span className="shrink-0 font-semibold text-black">{index + 1}.</span>
              <span className="break-keep">{rule}</span>
            </li>
          ))}
        </ol>
        <details className="mt-4 border-t border-neutral-200 pt-3">
          <summary className={`cursor-pointer py-2 text-sm font-medium ${focusClass}`}>
            Gemini 또는 AI Studio 하나만 사용한다면?
          </summary>
          <p className="mt-2 text-sm leading-7 text-neutral-600">
            Gemini만 사용한다면 STEP 2부터 Canvas 앱 제작 환경에서 이어가세요. AI Studio만
            사용한다면 STEP 1의 기획 조건과 STEP 2를 함께 첫 입력으로 사용하세요.
          </p>
        </details>
      </section>
      <div className="border-t border-neutral-200 pt-5">
        <button type="button" onClick={onStart} className={`${primaryClass} w-full sm:w-auto`}>
          STEP 1 시작하기 <ArrowRight size={16} aria-hidden="true" />
        </button>
        <p className="mt-3 text-xs leading-6 text-neutral-500">
          첫 버전의 개인 기록과 추가 자료는 현재 브라우저에 저장합니다. 공용 목록 연동은 이후 확장
          단계입니다.
        </p>
      </div>
    </div>
  );
}

function SevenPrompt({ step }: { step: WeekSevenPracticeStep }) {
  const target =
    step.number === 1
      ? "Gemini의 새 대화"
      : step.number === 2
        ? "AI Studio의 새 Web app"
        : "STEP 2에서 만든 AI Studio 프로젝트";
  const toolUrl =
    step.number === 1 ? "https://gemini.google.com/" : "https://aistudio.google.com/apps";
  const toolLabel =
    step.number === 1
      ? "Gemini 열기"
      : step.number === 2
        ? "AI Studio 열기"
        : "AI Studio 앱 목록 열기";
  return (
    <>
      <div className="space-y-4">
        <CopyablePrompt
          title={`STEP ${step.number} 프롬프트`}
          prompt={step.prompt}
          target={target}
        />
        <div className="border border-neutral-200 bg-neutral-50 px-4 py-4 sm:px-5">
          <p className="text-xs font-semibold text-neutral-500">복사한 뒤 입력할 곳</p>
          <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="break-keep text-sm font-bold">{target}</p>
              <p className="mt-1 break-keep text-sm leading-7 text-neutral-600">
                {step.number === 1
                  ? "새 대화에 프롬프트를 붙여넣고, 나온 기획안을 저장하세요."
                  : step.number === 2
                    ? "STEP 1에서 받은 기획안도 함께 붙여넣으세요."
                    : "앱 목록에서 기존 프로젝트를 선택하세요. 새 프로젝트를 만들지 않고 같은 대화에서 이어갑니다."}
              </p>
            </div>
            <a
              href={toolUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${buttonClass} w-full sm:w-auto`}
              aria-label={`${toolLabel} (새 탭)`}
            >
              {toolLabel}
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      <aside className="border-l-2 border-neutral-300 pl-4">
        <h3 className="text-sm font-semibold">AI가 만드는 동안 할 일</h3>
        <p className="mt-1 break-keep text-sm leading-7 text-neutral-600">{step.waiting}</p>
      </aside>
    </>
  );
}
function Submission({ checks, setCheck, onBack }: CheckProps & { onBack: () => void }) {
  return (
    <div className="space-y-7">
      <section aria-labelledby="s07-final-checks">
        <h3 id="s07-final-checks" className="text-base font-bold">
          마지막 사용 점검
        </h3>
        <p className="mt-2 text-sm leading-7 text-neutral-600">
          확인한 항목만 체크하세요. 확인하지 못한 기능은 이유와 함께 제출 자료에 적습니다.
        </p>
        <CheckList
          items={WEEK_SEVEN_CHECKLIST}
          prefix="final"
          checks={checks}
          setCheck={setCheck}
        />
      </section>
      <section aria-labelledby="s07-deliverables">
        <h3 id="s07-deliverables" className="text-base font-bold">
          제출할 자료 5가지
        </h3>
        <ol className="mt-3 space-y-3">
          {WEEK_SEVEN_SUBMISSIONS.map((item, index) => (
            <li key={item} className="flex gap-3 text-sm leading-7">
              <span className="shrink-0 font-semibold">{index + 1}.</span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm leading-7 text-neutral-600">
          공통 기능을 완성한 뒤 각자의 색상·정보 위계·강의 카드·모바일 탐색 방식을 발전시키세요.
          어떤 학습상의 불편을 발견했고 어떻게 바꿨는지 설명합니다.
        </p>
      </section>
      <section aria-labelledby="s07-upload-heading" className="border border-black p-5">
        <h3 id="s07-upload-heading" className="text-base font-bold">
          결과물은 여기에서 등록하세요
        </h3>
        <ol className="mt-3 list-inside list-decimal space-y-2 text-sm leading-7 text-neutral-600">
          <li>아래 버튼으로 과제&amp;피드백을 엽니다.</li>
          <li>
            상단 회차에서 <strong className="text-black">7회차</strong>를 선택합니다.
          </li>
          <li>‘과제와 피드백 자료 업로드’에 결과물을 등록합니다.</li>
        </ol>
        <Link to="/feedback" className={`${primaryClass} mt-4 w-full sm:w-auto`}>
          과제&amp;피드백 열기 <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <p className="mt-3 text-xs leading-6 text-neutral-500">
          이 화면에서 체크하는 것만으로 자료가 제출되지는 않습니다.
        </p>
      </section>
      <button type="button" onClick={onBack} className={buttonClass}>
        <ArrowLeft size={15} aria-hidden="true" />
        STEP 5 다시 보기
      </button>
    </div>
  );
}

function Troubleshooting() {
  return (
    <details className="group border border-neutral-200 px-4 sm:px-5">
      <summary
        className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden ${focusClass}`}
      >
        진행이 막혔나요?
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="shrink-0 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="space-y-4 border-t border-neutral-200 py-5">
        <p className="text-sm leading-7 text-neutral-600">
          문제가 생긴 화면, 재현 순서, 오류 메시지를 기록하세요. 현재 프로젝트의 같은 대화에서 아래
          프롬프트로 수정을 요청합니다.
        </p>
        <p className="border-l-2 border-neutral-300 pl-3 text-sm leading-7 text-neutral-600">
          <strong className="text-black">마이크 문제</strong>는 권한과 장치 연결부터 확인하세요.
          미리보기에서 제한되면 독립된 HTTPS 실행 화면에서도 확인합니다. 직접 확인하지 못한 항목은
          ‘확인 필요’로 남깁니다.
        </p>
        <CopyablePrompt
          title="오류 수정 프롬프트"
          prompt={WEEK_SEVEN_ERROR_PROMPT}
          target="현재 프로젝트의 같은 대화"
        />
      </div>
    </details>
  );
}
