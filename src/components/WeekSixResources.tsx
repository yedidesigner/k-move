import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, CheckCheck, ChevronLeft, ChevronRight, FileSpreadsheet } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { CopyablePrompt } from "@/components/WeekSevenResources";
import {
  WEEK_SIX_ROUTES,
  WEEK_SIX_STEPS,
  getWeekSixPrompt,
  type WeekSixRouteId,
} from "@/data/week-six-practice";
import {
  BriefExample,
  ComparisonExample,
  MarketExample,
  ObservationExample,
  SourceLink,
  SubmissionChecks,
} from "./WeekSixExamples";
import "./week-six-workbook.css";

type Progress = {
  stage: number;
  route: WeekSixRouteId | null;
  done: number[];
  industry: string;
  sourceTab: string;
  task: string;
};

const initial: Progress = {
  stage: 0,
  route: null,
  done: [],
  industry: "",
  sourceTab: "",
  task: "",
};
const validStep = (step: unknown): step is number =>
  typeof step === "number" && Number.isInteger(step) && step >= 0 && step < WEEK_SIX_STEPS.length;

function restore(key: string | null): Progress {
  if (!key || typeof window === "undefined") return initial;
  try {
    const data = JSON.parse(window.localStorage.getItem(key) ?? "null");
    if (data?.v !== 1) return initial;
    return {
      stage: validStep(data.stage) ? data.stage : 0,
      route: WEEK_SIX_ROUTES.find((item) => item.id === data.route)?.id ?? null,
      done: Array.isArray(data.done) ? [...new Set<number>(data.done.filter(validStep))] : [],
      industry: typeof data.industry === "string" ? data.industry : "",
      sourceTab: typeof data.sourceTab === "string" ? data.sourceTab : "",
      task: typeof data.task === "string" ? data.task : "",
    };
  } catch {
    return initial;
  }
}

const milestones = [
  { count: "10곳 이상", label: "미국 브랜드 조사", detail: "설립 출처와 화면 관찰", stage: 1 },
  { count: "3곳", label: "리디자인 후보 비교", detail: "캡처와 선정 점수표", stage: 3 },
  { count: "1곳", label: "최종 브랜드 선정", detail: "한 장의 기획 브리프", stage: 4 },
] as const;

function Preparation({
  progress,
  update,
}: {
  progress: Progress;
  update: (patch: Partial<Progress>) => void;
}) {
  const chosen = WEEK_SIX_ROUTES.find((route) => route.id === progress.route);
  const prompt =
    chosen && getWeekSixPrompt(chosen.id, progress.industry, progress.sourceTab, progress.task);
  return (
    <section className="s06-preparation">
      <fieldset>
        <legend>내 조사 상태에서 시작하기</legend>
        <div className="s06-choices">
          {WEEK_SIX_ROUTES.map((route) => (
            <label className="s06-choice" key={route.id}>
              <input
                name="s06-route"
                type="radio"
                checked={route.id === progress.route}
                value={route.id}
                onChange={() => update({ route: route.id })}
              />
              <span>
                <strong>{route.label}</strong>
                <span>{route.description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {chosen && prompt && (
        <div className="s06-track">
          <fieldset>
            <legend>내 프롬프트에 넣을 조사 조건</legend>
            <div className="s06-fields">
              {(
                [
                  ["industry", "조사 산업군", "예) 스페셜티 커피 원두"],
                  ["sourceTab", "기존 탭 이름", "예) 원두 브랜드 메모 또는 없음"],
                  [
                    "task",
                    "방문자가 하려는 행동",
                    "예) 목록에서 맛이 다른 원두 두 종을 고르고 각각의 향미를 설명한다",
                  ],
                ] as const
              ).map(([key, label, placeholder]) => (
                <label key={key}>
                  {label}
                  <input
                    type="text"
                    value={progress[key]}
                    maxLength={180}
                    autoComplete="off"
                    placeholder={placeholder}
                    onChange={(e) => update({ [key]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          </fieldset>
          <CopyablePrompt
            key={prompt}
            title={chosen.label + " · 맞춤 프롬프트"}
            prompt={prompt}
            target="개인 Google Sheets의 Gemini 패널 또는 Gemini 채팅"
          />
        </div>
      )}
      <div className="s06-links">
        <SourceLink href="https://sheets.google.com/">Google Sheets 열기</SourceLink>
        <SourceLink href="https://gemini.google.com/">Gemini 열기</SourceLink>
      </div>
      <details className="s06-details">
        <summary>Sheets에 Gemini가 없거나 기존 자료를 계속 쓰는 경우</summary>
        <p>
          Gemini 채팅에 기존 조사표를 붙여넣고 맞춤 프롬프트를 실행한 뒤, 필요한 항목을 내 시트에
          옮기세요. 직접 작성할 때는 2·4·5교시의 ‘시트 양식 복사’를 사용할 수 있습니다. 내 관찰과
          최종 결정은 원문 화면을 확인하고 직접 적습니다.
        </p>
      </details>
    </section>
  );
}

export function WeekSixResources() {
  const { user, isStudentPreview } = useAuth();
  const userId = isStudentPreview ? null : (user?.id ?? null);
  return <WeekSixWorkbook key={userId ?? "preview"} userId={userId} />;
}

export function WeekSixWorkbook({ userId }: { userId: string | null }) {
  const storageKey = userId ? `kmove:s06-workbook:v1:${userId}` : null;
  const [progress, setProgress] = useState(() => restore(storageKey));
  const [storageError, setStorageError] = useState(false);
  const changed = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const { stage, done } = progress;
  const step = WEEK_SIX_STEPS[stage]!;
  const last = stage === WEEK_SIX_STEPS.length - 1;

  useEffect(() => {
    if (!changed.current || !storageKey) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ ...progress, v: 1 }));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [progress, storageKey]);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView?.({ block: "start" });
  }, [stage]);

  function update(patch: Partial<Progress>) {
    changed.current = true;
    setProgress((previous) => ({ ...previous, ...patch }));
  }
  function go(index: number) {
    if (index === stage || !validStep(index)) return;
    moveFocus.current = true;
    update({ stage: index });
  }

  return (
    <section aria-label="6회차 단계별 실습 워크북" className="s06-book">
      <div className="s06-overview">
        <div className="s06-overview-intro">
          <h2>오늘 만들 결과물</h2>
          <p>
            미국 브랜드 한 곳의 웹사이트를 왜, 어디까지 바꿀지 결정합니다. 조사 근거와 선정 이유를
            개인 Google Sheets 한 파일에 담으세요.
          </p>
        </div>
        <nav className="s06-milestones" aria-label="결과물별 교시 바로가기">
          {milestones.map((m) => (
            <button
              type="button"
              key={m.stage}
              onClick={() => go(m.stage)}
              aria-label={m.label + " · " + (m.stage + 1) + "교시로 이동"}
            >
              <span className="s06-number">{m.count}</span>
              <span className="s06-milestone-text">
                <strong>{m.label}</strong>
                <small>{m.detail}</small>
              </span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          ))}
        </nav>
      </div>
      <div className="s06-layout">
        <aside className="s06-aside">
          <div className="s06-progress">
            <span>내 진행률</span>
            <strong aria-live="polite">
              {done.length} / {WEEK_SIX_STEPS.length} 완료
            </strong>
            <progress
              aria-label="완료한 실습 단계"
              value={done.length}
              max={WEEK_SIX_STEPS.length}
            />
          </div>
          <nav aria-label="6회차 실습 단계" className="s06-nav">
            <ol>
              {WEEK_SIX_STEPS.map((item, i) => (
                <li key={item.shortTitle}>
                  <button
                    type="button"
                    onClick={() => go(i)}
                    aria-current={i === stage ? "step" : undefined}
                  >
                    <span className="s06-nav-num" aria-hidden="true">
                      {done.includes(i) ? <Check size={14} /> : i + 1}
                    </span>
                    <span>
                      {item.shortTitle}
                      {done.includes(i) && <span className="sr-only"> 완료</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <label className="s06-mobile-nav">
            교시 이동
            <select value={stage} onChange={(e) => go(Number(e.target.value))}>
              {WEEK_SIX_STEPS.map((item, i) => (
                <option key={item.shortTitle} value={i}>
                  {i + 1}교시 · {item.shortTitle}
                  {done.includes(i) ? " · 완료" : ""}
                </option>
              ))}
            </select>
          </label>
          <p className="s06-save-note" role={storageError ? "status" : undefined}>
            {storageError
              ? "현재 브라우저에서 진행률을 저장할 수 없습니다."
              : userId
                ? "진도와 입력값은 이 계정의 현재 브라우저에 저장됩니다."
                : "미리보기의 진행률은 이 화면에서만 유지됩니다."}
          </p>
        </aside>
        <article aria-labelledby="s06-heading" className="s06-lesson">
          <header className="s06-lesson-header">
            <p className="s06-lesson-meta">
              {stage + 1}교시 <span>· 50분</span>
            </p>
            <h2 tabIndex={-1} ref={heading} id="s06-heading">
              {step.title}
            </h2>
            <p className="s06-goal">{step.goal}</p>
            <div className="s06-output">
              <FileSpreadsheet size={18} aria-hidden="true" />
              <div>
                <span>작성 위치 · {step.location}</span>
                <strong>결과물 · {step.output}</strong>
              </div>
            </div>
          </header>
          <div className="s06-body-pad" key={stage}>
            {stage === 0 && <Preparation progress={progress} update={update} />}
            <section aria-label="이번 교시의 실습 순서">
              <h3>실습 순서</h3>
              <ol className="s06-plan">
                {step.activities.map((activity, i) => (
                  <li key={activity.title}>
                    <div className="s06-action-index" aria-hidden="true">
                      {i + 1}
                    </div>
                    <div>
                      <div className="s06-action-title">
                        <h4>{activity.title}</h4>
                        <span>{activity.minutes}분</span>
                      </div>
                      <p>{activity.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
            {stage === 0 && (
              <details className="s06-details">
                <summary>뷰티·예약 업종의 사용자 과업 예시</summary>
                <dl className="s06-definitions">
                  <div>
                    <dt>뷰티</dt>
                    <dd>
                      향에 민감한 구매자가 보습제 목록에서 무향 제품을 고르고, 상품 설명에서 선택
                      근거를 한 가지 찾는다.
                    </dd>
                  </div>
                  <div>
                    <dt>예약</dt>
                    <dd>
                      첫 방문자가 예약 화면에서 같은 날짜의 시간대 두 개를 비교하고, 취소 가능
                      기한을 확인한 뒤 하나를 고른다.
                    </dd>
                  </div>
                </dl>
              </details>
            )}
            {stage === 1 && (
              <>
                <MarketExample />
                <button className="s06-text-button" type="button" onClick={() => go(0)}>
                  1교시 맞춤 프롬프트 다시 보기
                </button>
              </>
            )}
            {stage === 2 && <ObservationExample />}
            {stage === 3 && <ComparisonExample />}
            {stage === 4 && <BriefExample />}
            {last && (
              <>
                <SubmissionChecks />
                <section className="s06-submit">
                  <h3>개인 시트 링크 제출</h3>
                  <p>
                    ‘과제와 피드백 자료 업로드’에서 <strong>링크 추가</strong>를 누르고 URL에 시트
                    주소를 붙인 뒤 <strong>링크 등록</strong>을 선택하세요. 제목은 ‘이름 · 최종
                    브랜드’로 쓰면 강사가 찾기 쉽습니다. 이미 제출했다면 같은 파일에서 보완하세요.
                  </p>
                  <Link to="/feedback" search={{ week: 6 }} className="s06-button s06-primary">
                    6회차 과제&amp;피드백 열기
                  </Link>
                </section>
              </>
            )}
            <section className="s06-check">
              <h3>
                <CheckCheck size={19} aria-hidden="true" />
                완료 기준
              </h3>
              <p>{step.check}</p>
              <label>
                <input
                  type="checkbox"
                  checked={done.includes(stage)}
                  onChange={() =>
                    update({
                      done: done.includes(stage)
                        ? done.filter((v) => v !== stage)
                        : [...done, stage],
                    })
                  }
                />
                {last
                  ? "6회차에 개인 시트 링크를 제출했습니다"
                  : "내 결과물이 이 기준을 충족합니다"}
              </label>
            </section>
          </div>
          <nav className="s06-pager" aria-label="이전 및 다음 교시">
            {stage > 0 && (
              <button type="button" className="s06-button" onClick={() => go(stage - 1)}>
                <ChevronLeft size={15} aria-hidden="true" />
                이전 교시
              </button>
            )}
            {!last && (
              <button
                type="button"
                className="s06-button s06-primary"
                onClick={() => go(stage + 1)}
              >
                {stage + 2}교시 · {WEEK_SIX_STEPS[stage + 1]!.shortTitle}
                <ChevronRight size={15} aria-hidden="true" />
              </button>
            )}
          </nav>
        </article>
      </div>
    </section>
  );
}
