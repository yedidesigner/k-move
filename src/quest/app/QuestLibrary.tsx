import { lazy, Suspense, useMemo, useState } from "react";
import { BookOpen, Library, Search } from "lucide-react";
import { BOOK_CATEGORIES } from "../lib/engine";
import { glossaryProgress, searchGlossary, type LibraryIndex } from "../lib/glossary-library";
import { useQuestV1 } from "../lib/quest-provider";
import css from "./library.css?inline";

const LibraryLesson = lazy(() => import("./LibraryLesson"));
const pageSize = 18;
const labels = { new: "미학습", reading: "학습 중", owned: "소장 · 복습" };
export function QuestLibrary({
  index,
  initialId,
  onVillage,
  onShelf,
  error,
}: {
  index: LibraryIndex;
  initialId: string;
  onVillage: () => void;
  onShelf: (page: number) => void;
  error: string | null;
}) {
  const quest = useQuestV1();
  const [id, setId] = useState(initialId);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [mode, setMode] = useState("");
  const [cursor, setCursor] = useState(0);
  const account = quest?.account;
  const rows = useMemo(() => (account ? glossaryProgress(index, account) : []), [index, account]);
  if (!quest?.sandbox) return null;
  const owned = rows.filter((r) => r.status === "owned").length;
  const current = index.get(id);
  const book = quest.account.books.find((b) => b.contentKind === "glossary" && b.contentKey === id);
  const results = searchGlossary(rows, query, category, status, mode);
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const page = Math.min(cursor, pages - 1);
  function show(key: string) {
    setId(key);
    window.scrollTo(0, 0);
  }
  function change(setter: (value: string) => void, value: string) {
    setCursor(0);
    setter(value);
  }
  return (
    <section className="ql wrap" aria-label="마을 도서관">
      <style>{css}</style>
      <div className="ql-head">
        <div>
          <h1>
            <Library aria-hidden /> 마을 도서관
          </h1>
          <p>
            공개 용어 {index.size}개 중 {owned}개 소장 ·{" "}
            {quest.account.pointsBalance.toLocaleString("ko-KR")}P
          </p>
          <progress aria-label="공개 용어 학습률" value={owned} max={index.size || 1} />
        </div>
        <div className="ql-actions">
          <button onClick={() => (id ? show("") : onVillage())}>
            {id ? "← 용어 목록" : "← 마을로"}
          </button>
          <button onClick={() => onShelf(book?.shelfNumber ?? 1)}>
            <BookOpen size={16} aria-hidden /> 내 책장
          </button>
        </div>
      </div>
      {error ? (
        <p role="alert">공개 자료를 확인할 수 없습니다. 잠시 후 다시 열어 주세요.</p>
      ) : id ? (
        current ? (
          <Suspense fallback={<p role="status">수업을 여는 중…</p>}>
            <LibraryLesson
              key={id}
              id={id}
              index={index}
              open={show}
              onShelf={() => onShelf(book?.shelfNumber ?? 1)}
            />
          </Suspense>
        ) : (
          <p role="status">지금은 비공개인 용어예요. 소장 기록은 유지됩니다.</p>
        )
      ) : (
        <>
          <div className="ql-tools">
            <label>
              <Search size={18} aria-hidden />
              <input
                type="search"
                aria-label="용어 검색"
                placeholder="영어, 한국어, 발음 또는 설명 검색"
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
            <select
              aria-label="자료 유형"
              value={mode}
              onChange={(e) => change(setMode, e.target.value)}
            >
              <option value="">전체 유형</option>
              <option value="practice">예시 + 실습</option>
              <option value="example">예시 보기</option>
            </select>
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
            {results
              .slice(page * pageSize, (page + 1) * pageSize)
              .map(({ term, mission, status, mode }) => (
                <button key={term.id} data-term={term.id} onClick={() => show(term.id)}>
                  <span>
                    <i style={{ backgroundColor: BOOK_CATEGORIES[mission.categoryKey].color }} />
                    {BOOK_CATEGORIES[mission.categoryKey].label}{" "}
                    {mode === "practice" ? " · 실습" : ""}
                  </span>
                  <strong lang="en">{term.english}</strong>
                  <span>
                    {term.pronunciation && "[" + term.pronunciation + "] "}
                    {term.korean}
                  </span>
                  <b>{labels[status as keyof typeof labels]} →</b>
                </button>
              ))}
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
