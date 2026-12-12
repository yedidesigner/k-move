import { ArrowLeft, ArrowRight, Download, ExternalLink } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { progressConfig } from "@/hooks/use-practice-progress";
import {
  steps,
  tools,
  preparation,
  finalChecks,
  submissions,
  errorPrompt,
  workbookText,
} from "@/data/week-eight/practice";
import { starterZip } from "@/data/week-eight/starter";
import {
  PracticeWorkbook,
  CheckList,
  CopyablePrompt,
  ToolCard,
  buttonClass,
  primaryClass,
  focusClass,
  type CheckProps,
} from "./PracticeWorkbook";

const config = progressConfig({ id: "s08", preparation, steps, checklist: finalChecks });
const download = {
  url: "data:text/plain;charset=utf-8,%EF%BB%BF" + encodeURIComponent(workbookText),
  fileName: "K_MOVE_08_English_Lab.txt",
};
const prose = "break-keep text-sm leading-7 text-neutral-600";
type Step = (typeof steps)[number];

export default function WeekEightResources() {
  const { user, isStudentPreview } = useAuth();
  const userId = isStudentPreview ? null : (user?.id ?? null);
  return <WeekEightWorkbook key={userId ?? "session"} userId={userId} />;
}

export function WeekEightWorkbook({ userId }: { userId: string | null }) {
  return (
    <PracticeWorkbook
      week={8}
      userId={userId}
      config={config}
      steps={steps}
      download={download}
      intro="영어를 공부하다 멈춘 순간을 떠올려 보세요. 오늘은 그 불편을 줄이는 앱을 만들고, 동료가 휴대폰에서 사용하는 모습을 관찰합니다."
      renderPreparation={(props) => <Preparation {...props} />}
      renderStep={(step) => <StepMaterials step={step} />}
      help={(step) => <Help step={step} />}
      renderSubmission={(props) => <Submission {...props} />}
    />
  );
}

function StarterDownload() {
  function save() {
    const url = URL.createObjectURL(new Blob([starterZip()], { type: "application/zip" }));
    const el = document.createElement("a");
    el.href = url;
    el.download = "K_MOVE_08_English_Lab.zip";
    el.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return (
    <button type="button" className={buttonClass} onClick={save}>
      <Download size={15} aria-hidden="true" />앱 시작 파일 ZIP
    </button>
  );
}

function Preparation({ checks, setCheck, onStart }: CheckProps & { onStart: () => void }) {
  return (
    <div className="space-y-7">
      <section className="border-l-2 border-black bg-neutral-50 px-4 py-4">
        <h3 className="font-bold text-sm">오늘 만들 결과물</h3>
        <dl className="my-3 space-y-2 break-keep text-sm leading-6">
          <div className="flex gap-3">
            <dt className="w-14 shrink-0 font-semibold">OPIc</dt>
            <dd>질문 선택 → 참고 표현 → 말하기·메모 → 다시 보기</dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-14 shrink-0 font-semibold">TOEIC</dt>
            <dd>Part 5 풀이 → 채점·해설 → 오답 재도전</dd>
          </div>
        </dl>
        <p className="text-xs leading-6 text-neutral-600">
          개인 스타일을 적용한 반응형 웹앱 한 개를 배포합니다. 회원가입, 장기 기록, 음성 자동 채점은
          후속 개인 프로젝트에서 다룹니다.
        </p>
      </section>
      <section>
        <h3 className="text-base font-bold">실습 준비 확인</h3>
        <p className={prose + " mt-2"}>
          사전 과제는 없습니다. 7회차 결과물이 없어도 STEP 5에 준비된 파일로 시작할 수 있어요. 한
          교시에 한 단계씩 진행합니다.
        </p>
        <CheckList items={preparation} prefix="prep" checks={checks} setCheck={setCheck} />
      </section>
      <section>
        <h3 className="text-base font-bold">단계별로 사용할 도구</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {[tools.muse, tools.git, tools.supa, tools.vercel].map((tool) => (
            <ToolCard key={tool.title} {...tool} label={tool.title + " 열기"} />
          ))}
        </div>
      </section>
      <div className="flex flex-wrap gap-3 items-center border-t border-neutral-200 pt-5">
        <button type="button" className={primaryClass} onClick={onStart}>
          STEP 1 시작하기 <ArrowRight size={16} aria-hidden="true" />
        </button>
        <StarterDownload />
      </div>
    </div>
  );
}

function StepMaterials({ step }: { step: Step }) {
  return (
    <>
      <aside className="border-l-2 border-black bg-neutral-50 p-4">
        <h3 className="font-bold text-sm">
          {step.number === 6
            ? "읽기 권한의 범위"
            : step.number === 7
              ? "연결 상태 확인"
              : "실습 예시"}
        </h3>
        <p className={prose + " mt-1"}>{step.example}</p>
      </aside>
      <div className="space-y-4">
        {step.links.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {step.number === 5 && <StarterDownload />}
            {step.links.map((key) => (
              <a
                key={key}
                href={tools[key].url}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass}
              >
                {tools[key].title} 열기 <ExternalLink size={14} aria-hidden="true" />
              </a>
            ))}
          </div>
        )}
        {step.number === 7 ? (
          <section className="space-y-3">
            <h3 className="text-base font-bold">환경 변수 두 개를 각각 등록하세요</h3>
            {step.prompt.split("\n").map((name, i) => (
              <div key={name} className="border border-neutral-200 p-4">
                <p className="text-sm font-semibold">
                  값 · {i === 0 ? "Project URL" : "Publishable key"}
                </p>
                <input
                  type="text"
                  readOnly
                  value={name}
                  aria-label={`환경 변수 ${i + 1} 이름`}
                  onFocus={(e) => e.currentTarget.select()}
                  onClick={(e) => e.currentTarget.select()}
                  className={
                    "my-2 w-full min-h-11 bg-neutral-50 px-2 font-mono text-sm " + focusClass
                  }
                />
                <p className="text-xs text-neutral-600">
                  위 이름을 선택해 복사하고 값은 Vercel에만 입력하세요.
                </p>
              </div>
            ))}
          </section>
        ) : (
          <CopyablePrompt
            title={`STEP ${step.number} ${step.kind}`}
            kind={step.kind}
            prompt={step.prompt}
            target={step.target}
          />
        )}
      </div>
    </>
  );
}

function Help({ step }: { step: Step }) {
  return (
    <details className="border border-neutral-200 px-4 sm:px-5">
      <summary className={"cursor-pointer text-sm font-semibold py-4 " + focusClass}>
        진행이 막혔나요?
      </summary>
      <div className="space-y-4 border-t border-neutral-200 py-5">
        <p className={prose}>{step.help}</p>
        {step.number >= 4 && (
          <CopyablePrompt title="오류 수정 프롬프트" prompt={errorPrompt} target="기존 Muse 대화" />
        )}
      </div>
    </details>
  );
}

function Submission({ checks, setCheck, onBack }: CheckProps & { onBack: () => void }) {
  return (
    <div className="space-y-7">
      <section>
        <h3 className="text-base font-bold">마지막 사용 점검</h3>
        <p className={prose + " mt-2"}>
          직접 확인한 항목만 체크하고 나머지는 이유와 함께 기록하세요.
        </p>
        <CheckList items={finalChecks} prefix="final" checks={checks} setCheck={setCheck} />
      </section>
      <section>
        <h3 className="text-base font-bold">제출할 자료 5가지</h3>
        <ol className="mt-3 space-y-3">
          {submissions.map((item, i) => (
            <li key={item} className="flex gap-3 text-sm leading-7">
              <span className="font-semibold">{i + 1}.</span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="border border-black p-5">
        <h3 className="text-base font-bold">8회차 과제 등록</h3>
        <p className={prose + " mt-2"}>
          선택한 회차가 8회차인지 확인하고 ‘과제와 피드백 자료 업로드’에 등록하세요. 인터뷰 원문과
          계정 정보, 키 값은 가려 주세요.
        </p>
        <Link
          to="/feedback"
          search={{ week: 8 }}
          className={primaryClass + " mt-4 w-full sm:w-auto"}
        >
          8회차 과제&amp;피드백 열기 <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <p className="mt-3 text-xs leading-6 text-neutral-500">
          체크리스트는 개인 점검용입니다. 자료는 직접 등록해야 합니다.
        </p>
      </section>
      <button type="button" onClick={onBack} className={buttonClass}>
        <ArrowLeft size={15} aria-hidden="true" /> STEP 8 다시 보기
      </button>
    </div>
  );
}
