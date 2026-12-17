import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Library, Search } from "lucide-react";
import { BOOK_CATEGORIES } from "../lib/engine";
import { searchGlossary } from "../lib/glossary-library";
import { libraryProgress, publicationKey, type Catalog, type Kind } from "../lib/resource-library";
import { useQuestV1 } from "../lib/quest-provider";
import css from "./library.css?inline";

const LibraryLesson = lazy(() => import("./LibraryLesson"));
const pageSize = 18;
const labels = { new: "미학습", reading: "학습 중", owned: "소장 · 복습" };
const collections = { all: "전체", guide: "학습자료", glossary: "용어집" };
type Collection = Kind | "all";
export function QuestLibrary({
  index,
  initialId,
  onVillage,
  onShelf,
  error,
}: {
  index: Catalog;
  initialId: string;
  onVillage: () => void;
  onShelf: (page: number) => void;
  error: string | null;
}) {
  const quest = useQuestV1();
  const [stack, setStack] = useState<string[]>(() => (initialId ? [initialId] : []));
  const [collection, setCollection] = useState<Collection>(() =>
    new URLSearchParams(window.location.search).has("resources") ? "guide" : "all",
  );
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [mode, setMode] = useState("");
  const [cursor, setCursor] = useState(0);
  const account = quest?.account;
  const rows = useMemo(() => (account ? libraryProgress(index, account) : []), [index, account]);
  const id = stack.at(-1) ?? "";
  const positions = useRef(new Map<string, number>());
  // Keep the parent mounted so the selected tab, exercises, input state and quiz survive a detour.
  useLayoutEffect(() => {
    window.scrollTo(0, positions.current.get(id) ?? 0);
  }, [id]);
  if (!quest?.sandbox) return null;
  const owned = rows.filter((r) => r.status === "owned").length;
  const ownedGuides = rows.filter((r) => r.kind === "guide" && r.status === "owned").length;
  const bookFor = (key: string) => quest.account.books.find((b) => publicationKey(b) === key);
  const results = searchGlossary(
    collection === "all" ? rows : rows.filter((r) => r.kind === collection),
    query,
    category,
    status,
    mode,
  );
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const page = Math.min(cursor, pages - 1);
  const counts = { all: rows.length, guide: index.resources.size, glossary: index.terms.size };
  function open(key: string) {
    positions.current.set(id, window.scrollY);
    const parent = stack.indexOf(key);
    if (parent === -1) positions.current.delete(key);
    setStack(parent === -1 ? [...stack, key] : stack.slice(0, parent + 1));
  }
  function back() {
    if (!id) return onVillage();
    setStack(stack.slice(0, -1));
  }
  function change(setter: (s: string) => void, value: string) {
    setCursor(0);
    setter(value);
  }
  const backLabel =
    stack.length < 2
      ? "← 목록"
      : index.items.get(stack.at(-2)!)?.kind === "guide"
        ? "← 읽던 학습자료"
        : "← 읽던 용어";
  return (
    <section className="ql wrap" aria-label="마을 도서관">
      <style>{css}</style>
      <div className="ql-head">
        <div>
          <h1>
            <Library aria-hidden /> 마을 도서관
          </h1>
          <p>
            공개 자료 {rows.length}개 중 {owned}개 소장 ·{" "}
            {quest.account.pointsBalance.toLocaleString("ko-KR")}P
          </p>
          <p className="ql-breakdown">
            학습자료 {ownedGuides}/{index.resources.size}권 · 용어집 {owned - ownedGuides}/
            {index.terms.size}권
          </p>
          <progress aria-label="공개 자료 학습률" value={owned} max={rows.length || 1} />
        </div>
        <div className="ql-actions">
          <button onClick={back}>{id ? backLabel : "← 마을로"}</button>
          {stack.length > 1 && <button onClick={() => setStack([])}>전체 목록</button>}
          <button onClick={() => onShelf(bookFor(id)?.shelfNumber ?? 1)}>
            <BookOpen size={16} aria-hidden /> 내 책장
          </button>
        </div>
      </div>
      {error ? (
        <p role="alert">공개 자료를 확인할 수 없습니다. 잠시 후 다시 열어 주세요.</p>
      ) : id ? (
        stack.map((key) => {
          const item = index.items.get(key);
          return (
            <div key={key} hidden={key !== id} data-reader={key}>
              {item ? (
                <Suspense fallback={<p role="status">수업을 여는 중…</p>}>
                  <LibraryLesson
                    active={key === id}
                    entry={item}
                    catalog={index}
                    open={open}
                    onShelf={() => onShelf(bookFor(key)?.shelfNumber ?? 1)}
                  />
                </Suspense>
              ) : (
                <p role="status">지금은 비공개인 자료예요. 소장 기록은 유지됩니다.</p>
              )}
            </div>
          );
        })
      ) : (
        <>
          <div className="ql-actions ql-collections" aria-label="자료 구분">
            {(Object.keys(collections) as Collection[]).map((k) => (
              <button
                type="button"
                key={k}
                aria-pressed={collection === k}
                onClick={() => {
                  setCollection(k);
                  setCursor(0);
                  setMode("");
                }}
              >
                {collections[k]} {counts[k]}
              </button>
            ))}
          </div>
          <div className="ql-tools">
            <label>
              <Search size={18} aria-hidden />
              <input
                type="search"
                aria-label="학습자료 및 용어 검색"
                placeholder="제목, 용어, 설명 검색"
                value={query}
                onChange={(e) => change(setQuery, e.target.value)}
              />
            </label>
            <select
              aria-label="분류"
              value={category}
              onChange={(e) => change(setCategory, e.target.value)}
            >
              <option value="">전체 분류</option>
              {Object.entries(BOOK_CATEGORIES).map(([key, cat]) => (
                <option key={key} value={key}>
                  {cat.label}
                </option>
              ))}
            </select>
            <select
              aria-label="학습 상태"
              value={status}
              onChange={(e) => change(setStatus, e.target.value)}
            >
              <option value="">전체 상태</option>
              {Object.entries(labels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            {collection !== "guide" && (
              <select
                aria-label="자료 유형"
                value={mode}
                onChange={(e) => change(setMode, e.target.value)}
              >
                <option value="">전체 유형</option>
                <option value="practice">용어 예시 + 실습</option>
                <option value="example">용어 예시</option>
                {collection === "all" && <option value="guide">학습자료</option>}
              </select>
            )}
          </div>
          <div className="ql-total">
            <span role="status">검색 결과 {results.length}개</span>
            <button
              onClick={() => {
                setCategory("");
                setMode("");
                setQuery("");
                setStatus("");
                setCursor(0);
              }}
            >
              필터 초기화
            </button>
          </div>
          <div className="ql-results">
            {results.slice(page * pageSize, (page + 1) * pageSize).map((item) => {
              const { key, mission, status } = item;
              const guide = item.kind === "guide";
              return (
                <button
                  key={key}
                  data-guide={guide ? item.guide.id : undefined}
                  data-term={guide ? undefined : item.term.id}
                  onClick={() => open(key)}
                >
                  <span>
                    <i style={{ backgroundColor: BOOK_CATEGORIES[mission.categoryKey].color }} />
                    {collections[item.kind]} · {BOOK_CATEGORIES[mission.categoryKey].label}
                    {item.mode === "practice" ? " · 실습" : ""}
                  </span>
                  <strong lang={guide ? "ko" : "en"}>
                    {guide ? item.guide.title : item.term.english}
                  </strong>
                  <span>
                    {guide
                      ? item.guide.summary
                      : (item.term.pronunciation ? "[" + item.term.pronunciation + "] " : "") +
                        item.term.korean}
                  </span>
                  <b>
                    {labels[status]}
                    {status !== "owned" &&
                      " · " +
                        (guide ? quest.settings.resource_points : quest.settings.glossary_points) +
                        "P"}{" "}
                    →
                  </b>
                </button>
              );
            })}
          </div>
          {!results.length && <p>검색어를 줄이거나 필터를 초기화해 보세요.</p>}
          {pages > 1 && (
            <div className="ql-actions ql-pages">
              <button
                disabled={!page}
                onClick={() => {
                  setCursor(page - 1);
                  window.scrollTo(0, 0);
                }}
              >
                이전
              </button>
              {page + 1} / {pages}
              <button
                disabled={page + 1 === pages}
                onClick={() => {
                  setCursor(page + 1);
                  window.scrollTo(0, 0);
                }}
              >
                다음
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
