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
  STITCH_URL,
  WEEK_SEVEN_STEPS,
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
      workbookTitle="감성커피 · Stitch 실습 복습"
      reviewOnly
      userId={userId}
      config={sevenProgress}
      steps={WEEK_SEVEN_STEPS}
      download={WEEK_SEVEN_PROMPT_DOWNLOAD}
      intro="감성커피 웹사이트에서 두 방문자가 원하는 정보를 찾도록 홈·메뉴·창업문의 화면을 설계하고 연결해 봅니다."
      renderPreparation={(props) => <Preparation {...props} />}
      renderStep={(step) => <SevenPrompt step={step} />}
      renderSubmission={(props) => <Review {...props} />}
      help={() => <Troubleshooting />}
    />
  );
}
function Preparation({ checks, setCheck, onStart }: CheckProps & { onStart: () => void }) {
  return (
    <div className="space-y-7">
      <section aria-labelledby="s07-paths">
        <h3 id="s07-paths" className="text-base font-bold">
          두 사람은 어디로 가야 할까요?
        </h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="border-l-2 border-black bg-neutral-50 p-4">
            <p className="text-xs font-semibold text-neutral-500">고객</p>
            <p className="mt-2 break-keep text-sm font-bold">“시그니처 음료는 뭐가 있지?”</p>
            <p className="mt-2 break-keep text-sm leading-6 text-neutral-600">
              홈 → 전체 메뉴 보기 → 음료 비교
            </p>
          </div>
          <div className="border-l-2 border-black bg-neutral-50 p-4">
            <p className="text-xs font-semibold text-neutral-500">예비 점주</p>
            <p className="mt-2 break-keep text-sm font-bold">“매장을 열려면 얼마나 들까?”</p>
            <p className="mt-2 break-keep text-sm leading-6 text-neutral-600">
              홈 → 창업문의 → 비용 확인 → 상담 양식
            </p>
          </div>
        </div>
      </section>
      <ToolCard
        title="Google Stitch"
        detail="수업 예제를 바탕으로 복습용 프롬프트를 다시 구성했습니다. 홈부터 시작해 같은 프로젝트에서 이어 가세요."
        url={STITCH_URL}
        label="Stitch 열기"
      />
      <section aria-labelledby="s07-ready-heading">
        <h3 id="s07-ready-heading" className="text-base font-bold">
          실습 전 확인
        </h3>
        <CheckList
          items={WEEK_SEVEN_PREPARATION}
          prefix="prep"
          checks={checks}
          setCheck={setCheck}
        />
      </section>
      <div>
        <button type="button" onClick={onStart} className={`${primaryClass} w-full sm:w-auto`}>
          STEP 1 시작하기 <ArrowRight size={16} aria-hidden="true" />
        </button>
        <p className="mt-3 break-keep text-xs leading-6 text-neutral-500">
          시안이 이미 있다면 STEP 4에서 메뉴 연결부터 확인해도 좋습니다.
        </p>
      </div>
    </div>
  );
}

function SevenPrompt({ step }: { step: WeekSevenPracticeStep }) {
  return (
    <>
      <div className="space-y-3">
        <CopyablePrompt
          title={`STEP ${step.number} 프롬프트`}
          prompt={step.prompt}
          target={step.number === 1 ? "Stitch 프로젝트의 입력창" : "같은 Stitch 프로젝트의 입력창"}
        />
        <a
          href={STITCH_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`${buttonClass} w-full sm:w-auto`}
          aria-label="Stitch 열기 (새 탭)"
        >
          Stitch 열기 <ExternalLink size={14} aria-hidden="true" />
        </a>
      </div>
      <aside className="border-l-2 border-neutral-300 pl-4">
        <h3 className="text-sm font-semibold">
          {step.number === 4 ? "미리보기에서 눌러 볼 경로" : "시안 비교 포인트"}
        </h3>
        <p className="mt-1 break-keep text-sm leading-7 text-neutral-600">{step.review}</p>
      </aside>
    </>
  );
}

function Review({ checks, setCheck, onBack }: CheckProps & { onBack: () => void }) {
  return (
    <div className="space-y-7">
      <section aria-labelledby="s07-final-checks">
        <h3 id="s07-final-checks" className="text-base font-bold">
          내 시안을 설명해 보세요
        </h3>
        <CheckList
          items={WEEK_SEVEN_CHECKLIST}
          prefix="final"
          checks={checks}
          setCheck={setCheck}
        />
      </section>
      <section aria-labelledby="s07-feedback" className="border border-neutral-300 p-5">
        <h3 id="s07-feedback" className="text-base font-bold">
          피드백이 필요할 때
        </h3>
        <p className="mt-2 break-keep text-sm leading-7 text-neutral-600">
          7회차에 수정 전후 화면과 질문을 함께 올릴 수 있습니다. 예를 들어 “모바일에서 ‘메뉴’와
          ‘창업문의’ 중 어느 쪽이 먼저 보이나요?”처럼 확인할 행동을 구체적으로 적어 보세요.
        </p>
        <Link
          to="/feedback"
          search={{ week: 7 }}
          className={`${primaryClass} mt-4 w-full sm:w-auto`}
        >
          7회차 과제&amp;피드백 열기 <ArrowRight size={16} aria-hidden="true" />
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
        메뉴를 눌러도 이동하지 않나요?
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="shrink-0 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="space-y-4 border-t border-neutral-200 py-5">
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-7 text-neutral-600">
          <li>
            편집 캔버스에서는 클릭한 요소가 선택될 수 있습니다. 미리보기(▶)에서 홈을 열고 ‘메뉴’를
            눌러 보세요.
          </li>
          <li>
            메뉴 화면이 열리지 않으면 버튼의 클릭 영역과 연결 대상을 확인하세요. 이전 시안이나 현재
            화면에 연결되지 않았는지 살펴봅니다.
          </li>
          <li>
            상단 ‘메뉴’와 본문 ‘전체 메뉴 보기’는 각각 연결해야 합니다. 모바일의 펼침 메뉴도 따로
            확인하세요.
          </li>
        </ol>
        <p className="text-sm leading-7 text-neutral-600">
          아래 문장의 대괄호를 내 상황으로 바꿔 주세요. 수정 후에는 같은 버튼을 다시 눌러
          확인합니다.
        </p>
        <CopyablePrompt
          title="화면 연결 수정 프롬프트"
          prompt={WEEK_SEVEN_ERROR_PROMPT}
          target="같은 Stitch 프로젝트의 입력창"
        />
      </div>
    </details>
  );
}
