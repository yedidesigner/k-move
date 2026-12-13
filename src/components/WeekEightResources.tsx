import { WeekEightMaterials } from "./WeekEightMaterials";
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
  buttonClass,
  primaryClass,
  focusClass,
  type CheckProps,
} from "./PracticeWorkbook";

const config = progressConfig({ id: "s08", preparation, steps, checklist: finalChecks });
const interviewSheetUrl =
  "https://docs.google.com/spreadsheets/d/1PqQ0vtPjCs3gBwHrLTUz5IcfAKQ6LcvFy_6FsjRmDXc/edit";
const interview = steps[0]!;
const interviewDownload = {
  label: "1교시 인터뷰 양식 TXT",
  fileName: "K_MOVE_08_Interview.txt",
  url:
    "data:text/plain;charset=utf-8,%EF%BB%BF" +
    encodeURIComponent([interview.prompt, "확인할 내용", ...interview.checks].join("\n")),
};
const download = {
  url: "data:text/plain;charset=utf-8,%EF%BB%BF" + encodeURIComponent(workbookText),
  fileName: "K_MOVE_08_English_Lab.txt",
};
const prose = "break-keep text-sm leading-7 text-neutral-600";
type Step = (typeof steps)[number];

export default function WeekEightResources() {
  const { user, isStudentPreview } = useAuth();
  const userId = isStudentPreview ? null : (user?.id ?? null);
  return (
    <>
      <WeekEightMaterials key={`materials-${user?.id ?? "preview"}`} />
      <WeekEightWorkbook key={userId ?? "session"} userId={userId} />
    </>
  );
}

export function WeekEightWorkbook({ userId }: { userId: string | null }) {
  return (
    <PracticeWorkbook
      week={8}
      userId={userId}
      config={config}
      steps={steps}
      download={(stage) => (stage <= 1 ? interviewDownload : download)}
      intro="최근에 영어 공부를 도와준 기능과 공부하다가 막힌 순간을 떠올려 보세요. 1교시에는 서로의 경험을 읽고 영어학습 앱 아이디어를 함께 다듬습니다."
      renderPreparation={(props) => <Preparation {...props} />}
      renderStepAction={(step) => step.number === 1 && <InterviewAction />}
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

function InterviewLink({ summary = false }: { summary?: boolean }) {
  return (
    <a
      href={interviewSheetUrl + (summary ? "#gid=657448671" : "#gid=1278338727")}
      target="_blank"
      rel="noopener noreferrer"
      className={summary ? buttonClass : primaryClass}
    >
      {summary ? "익명 집계 열기" : "공동 시트 열기"} <ExternalLink size={15} aria-hidden="true" />
    </a>
  );
}

function InterviewAction() {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <InterviewLink />
      <p className="min-w-0 break-keep text-xs leading-5 text-neutral-600 sm:flex-1">
        로그인이나 권한 요청 화면이 나오면 수업용으로 초대받은 Google 계정을 선택하세요.
      </p>
    </div>
  );
}

function InterviewSheet() {
  return (
    <section className="border-l-2 border-black bg-neutral-50 p-4">
      <h3 className="font-bold text-sm">1교시 · 영어 학습 인터뷰</h3>
      <p className={prose + " mt-1"}>
        ‘함께 쓰기’ 탭에서 가나다순으로 내 이름을 찾으세요. 강사와 수강생 15명이 함께 읽고 수정하는
        시트입니다.
      </p>
      <InterviewAction />
    </section>
  );
}

function Preparation({ checks, setCheck, onStart }: CheckProps & { onStart: () => void }) {
  return (
    <div className="space-y-7">
      <InterviewSheet />
      <section>
        <h3 className="text-base font-bold">인터뷰 준비</h3>
        <p className={prose + " mt-2"}>
          사전 과제는 없습니다. 바로 시트에 작성하거나 상단의 ‘1교시 인터뷰 양식 TXT’로 먼저 초안을
          써 보세요.
        </p>
        <CheckList items={preparation} prefix="prep" checks={checks} setCheck={setCheck} />
      </section>
      <div className="flex flex-wrap gap-3 items-center border-t border-neutral-200 pt-5">
        <button type="button" className={primaryClass} onClick={onStart}>
          STEP 1 시작하기 <ArrowRight size={16} aria-hidden="true" />
        </button>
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
            {step.number === 2 && <InterviewLink summary />}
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
