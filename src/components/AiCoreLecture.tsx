import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowRight, Expand, Maximize, X } from "lucide-react";
import lecture from "@/data/ai-core-lecture.json";
import "./ai-core-lecture.css";

const coverPage = { id: "cover", title: lecture.title };
const pages = [
  coverPage,
  { id: "contents", title: "목차" },
  ...lecture.terms,
  { id: "recap", title: "한 번의 요청 따라가기" },
  { id: "compare", title: "대화 맥락 비교" },
  { id: "check", title: "수업 확인 문제" },
];
const contentsScenes = ["model", "rag", "memory", "connector"] as const;
const comparisonScenes = ["cache", "context", "memory", "instructions"] as const;
const practiceScenes = ["hallucination", "context", "skill"] as const;
const artPath = (name: string) => `/ai-core-terms/${name}.webp`;
const number = (n: number) => String(n).padStart(2, "0");
function pageFromHash() {
  if (typeof window === "undefined") return 0;
  const id = window.location.hash.slice(1);
  return Math.max(
    0,
    pages.findIndex((item) => item.id === id),
  );
}

type Illustration = { id: string; name: string; caption: string };
function Plate({
  id,
  name,
  caption,
  enlarge,
}: Illustration & { enlarge: (art: Illustration) => void }) {
  return (
    <figure className="ai-plate">
      <div className="ai-plate-title">
        <h3>{name}</h3>
        <button
          type="button"
          onClick={() => enlarge({ id, name, caption })}
          aria-label={`${name} 그림 확대`}
        >
          <Expand size={15} aria-hidden /> 확대
        </button>
      </div>
      <img src={artPath(id)} width="640" height="320" alt={`${name}. ${caption}`} />
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
export default function AiCoreLecture({
  title = lecture.title,
  embedded = false,
}: {
  title?: string;
  embedded?: boolean;
}) {
  const [page, setPage] = useState(embedded ? 0 : pageFromHash);
  const [zoom, setZoom] = useState<Illustration | null>(null);
  const [full, setFull] = useState(false);
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const shell = useRef<HTMLElement>(null);
  const content = useRef<HTMLElement>(null);
  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    const onFull = () => setFull(shell.current?.matches(":fullscreen") ?? false);
    if (!embedded) window.addEventListener("hashchange", onHash);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("fullscreenchange", onFull);
    };
  }, [embedded]);
  useEffect(() => {
    if (zoom) dialog.current?.showModal();
  }, [zoom]);
  function go(next: number) {
    const target = pages[next];
    if (!target || next === page) return;
    setPage(next);
    if (!embedded) window.history.replaceState(window.history.state, "", `#${target.id}`);
    const node = content.current;
    node?.focus({ preventScroll: true });
    if (node && node.getBoundingClientRect().top < 0) node.scrollIntoView({ block: "start" });
  }
  function key(event: KeyboardEvent<HTMLElement>) {
    if (
      zoom ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      (event.target instanceof HTMLElement &&
        event.target.closest("input, select, textarea, dialog, [contenteditable=true]"))
    )
      return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      go(page + (event.key === "ArrowRight" ? 1 : -1));
    }
  }
  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await shell.current?.requestFullscreen();
      setNotice("");
    } catch {
      setNotice("이 브라우저에서는 전체 화면을 열 수 없습니다.");
    }
  }
  const term = page >= 2 && page < 2 + lecture.terms.length ? lecture.terms[page - 2] : undefined;
  const current = pages[page] ?? coverPage;
  const section = term
    ? lecture.groups[term.group]
    : {
        cover: "AI 개념 강의",
        contents: "강의 목차",
        recap: "종합 정리",
        compare: "개념 비교",
        check: "실습 복습",
      }[current.id as "cover" | "contents" | "recap" | "compare" | "check"];
  return (
    <article ref={shell} onKeyDown={key} className="ai-lecture" aria-label={title}>
      <nav className="ai-player-controls" aria-label="강의 페이지 탐색">
        <label>
          페이지 이동{" "}
          <select value={page} onChange={(event) => go(Number(event.target.value))}>
            {pages.map((item, index) => (
              <option key={item.id} value={index}>
                {number(index + 1)} · {item.title}
              </option>
            ))}
          </select>
        </label>
        <div>
          {typeof document !== "undefined" && document.fullscreenEnabled && (
            <button type="button" aria-pressed={full} onClick={() => void toggleFull()}>
              <Maximize size={16} aria-hidden /> {full ? "전체 화면 종료" : "전체 화면"}
            </button>
          )}
          <button type="button" onClick={() => go(1)} disabled={page === 1}>
            목차
          </button>
        </div>
      </nav>
      {notice && <p role="status">{notice}</p>}
      <section className="ai-sheet" ref={content} tabIndex={-1} aria-label={current.title}>
        <div className="ai-mast">
          <span>
            <i aria-hidden /> K-MOVE / AI KNOWLEDGE
          </span>
          <span>{section}</span>
        </div>
        {current.id === "cover" && (
          <>
            <div className="ai-cover">
              <div>
                <h2>{title}</h2>
                <p>{lecture.subtitle}</p>
              </div>
              <figure className="ai-cover-art">
                <img
                  src={artPath("cover")}
                  width="640"
                  height="320"
                  alt="요청 카드에서 모델을 거쳐 응답 문서가 만들어지는 모형"
                />
                <figcaption>요청 → 모델 → 응답</figcaption>
              </figure>
            </div>
            <p className="ai-cover-summary">15개 용어 · 개념과 디자인 실습</p>
          </>
        )}
        {current.id === "contents" && (
          <>
            <header className="ai-head">
              <h2>15개 핵심 용어</h2>
              <p>용어를 선택하면 해당 강의로 이동합니다.</p>
            </header>
            <div className="ai-contents">
              {lecture.groups.map((name, group) => (
                <section key={name}>
                  <img
                    className="ai-thumbnail"
                    src={artPath(contentsScenes[group]!)}
                    alt=""
                    width="320"
                    height="160"
                  />
                  <h3>{name}</h3>
                  {lecture.terms.map(
                    (item, i) =>
                      item.group === group && (
                        <button key={item.id} type="button" onClick={() => go(i + 2)}>
                          <span>{item.title}</span>
                          <ArrowRight size={15} aria-hidden />
                        </button>
                      ),
                  )}
                </section>
              ))}
            </div>
          </>
        )}
        {term && (
          <div className="ai-term">
            <header className="ai-term-title">
              <h2>{term.title}</h2>
              <p lang="en">{term.en}</p>
            </header>
            <Plate id={term.id} name={term.figure} caption={term.caption} enlarge={setZoom} />
            <dl className="ai-explain">
              {[
                ["개념", term.definition],
                ["활용 사례", term.scene],
                ["디자인 실습", term.practice],
              ].map(([label, body]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{body}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {current.id === "recap" && (
          <>
            <header className="ai-head">
              <h2>{lecture.recapTitle}</h2>
              <p>{lecture.recapBody}</p>
            </header>
            <div className="ai-recap">
              <Plate
                id="recap"
                name="질문·근거에서 답변까지"
                caption="필요한 맥락을 모아 모델에 전달하고, 답의 근거를 확인합니다."
                enlarge={setZoom}
              />
              <dl className="ai-explain">
                {lecture.recapSteps.map(([label, body]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{body}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </>
        )}
        {current.id === "compare" && (
          <>
            <header className="ai-head">
              <h2>대화가 이어질 때의 네 가지 역할</h2>
              <p>같은 대화를 보고도 서로 다른 질문을 던질 수 있습니다.</p>
            </header>
            <div className="ai-table-wrap">
              <table>
                <caption className="sr-only">캐시, 컨텍스트 윈도우, 메모리, 지침 비교</caption>
                <thead>
                  <tr>
                    <th scope="col">용어</th>
                    <th scope="col">어떤 질문에 답할까?</th>
                    <th scope="col">작동 방식</th>
                  </tr>
                </thead>
                <tbody>
                  {lecture.comparison.map(([name, q, answer], i) => (
                    <tr key={name}>
                      <th scope="row">
                        <span className="ai-compare-term">
                          <img
                            className="ai-thumbnail"
                            src={artPath(comparisonScenes[i]!)}
                            alt=""
                            width="160"
                            height="80"
                          />
                          {name}
                        </span>
                      </th>
                      <td>{q}</td>
                      <td>{answer}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {current.id === "check" && (
          <>
            <header className="ai-head">
              <h2>디자인 업무에 적용해 보기</h2>
              <p>먼저 어떤 기능을 쓸지 정하고, 예시 답안과 비교해 보세요.</p>
            </header>
            <div className="ai-checks">
              {lecture.checks.map(([q, answer], i) => (
                <section key={q}>
                  <img
                    className="ai-thumbnail"
                    src={artPath(practiceScenes[i]!)}
                    alt=""
                    width="320"
                    height="160"
                  />
                  <span>{number(i + 1)}</span>
                  <h3>{q}</h3>
                  <details>
                    <summary>예시 답안</summary>
                    <p>{answer}</p>
                  </details>
                </section>
              ))}
            </div>
          </>
        )}
        <footer className="ai-footer">
          <span aria-live="polite" aria-atomic="true">
            {number(page + 1)} / {pages.length}
          </span>
          <div>
            <button type="button" disabled={page === 0} onClick={() => go(page - 1)}>
              <ArrowLeft size={15} aria-hidden /> 이전
            </button>
            <button type="button" disabled={page === pages.length - 1} onClick={() => go(page + 1)}>
              다음 <ArrowRight size={15} aria-hidden />
            </button>
          </div>
        </footer>
      </section>
      <dialog
        className="ai-enlarged"
        ref={dialog}
        onClose={() => setZoom(null)}
        aria-label="그림 확대"
      >
        {zoom && (
          <>
            <div>
              <h3>{zoom.name}</h3>
              <button type="button" onClick={() => dialog.current?.close()}>
                <X size={17} aria-hidden /> 닫기
              </button>
            </div>
            <div className="ai-pan" tabIndex={0} aria-label="그림을 가로로 이동">
              <img src={artPath(zoom.id)} alt={zoom.caption} width="640" height="320" />
            </div>
            <p>{zoom.caption}</p>
          </>
        )}
      </dialog>
    </article>
  );
}
