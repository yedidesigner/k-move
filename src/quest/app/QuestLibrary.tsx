import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronLeft, Search } from "lucide-react";
import { BOOK_CATEGORIES } from "../lib/engine";
import { searchGlossary } from "../lib/glossary-library";
import { libraryProgress, publicationKey, type Catalog, type Kind } from "../lib/resource-library";
import { useQuestV1 } from "../lib/quest-provider";
import { loadPlace, firstPage } from "../lib/reader";
import { arrangeShelves, binding, type Shelf } from "../lib/library-shelves";
import { petAssetSrc } from "../lib/v2-assets";
import { LibraryShelves, ShelfDetail } from "./LibraryShelves";
import shelfCSS from "./library-shelves.css?inline";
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
  const [searching, setSearching] = useState(collection === "guide");
  const [selected, select] = useState("");
  const cabinets = useMemo(() => arrangeShelves(index.items.values()), [index]);
  const locations = useMemo(() => {
    const addresses = new Map<string, { tier: Shelf; number: string }>();
    for (const cabinet of cabinets)
      for (const tier of cabinet.shelves)
        tier.books.forEach((b, i) =>
          addresses.set(b.key, { tier, number: String(i + 1).padStart(2, "0") }),
        );
    return addresses;
  }, [cabinets]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [mode, setMode] = useState("");
  const [cursor, setCursor] = useState(0);
  const account = quest?.account;
  const rows = useMemo(() => (account ? libraryProgress(index, account) : []), [index, account]);
  const item = rows.find((r) => r.key === selected);
  const tier = locations.get(selected)?.tier;
  const id = stack.at(-1) ?? "";
  const view = id || (searching ? "search" : tier ? "zoom" : "wall");
  const positions = useRef(new Map<string, number>());
  // Keep the parent mounted so the selected tab, exercises, input state and quiz survive a detour.
  useLayoutEffect(() => {
    window.scrollTo(0, positions.current.get(view) ?? 0);
  }, [view]);
  if (!quest?.sandbox) return null;
  const owned = rows.filter((r) => r.status === "owned").length;
  const ownedGuides = rows.filter((r) => r.kind === "guide" && r.status === "owned").length;
  const bookFor = (key: string) => quest.account.books.find((b) => publicationKey(b) === key);
  const results =
    searching && !id
      ? searchGlossary(
          collection === "all" ? rows : rows.filter((r) => r.kind === collection),
          query,
          category,
          status,
          mode,
        )
      : [];
  const pages = Math.max(1, Math.ceil(results.length / pageSize));
  const page = Math.min(cursor, pages - 1);
  const counts = { all: rows.length, guide: index.resources.size, glossary: index.terms.size };
  function open(key: string) {
    positions.current.set(view, window.scrollY);
    const parent = stack.indexOf(key);
    if (parent === -1) positions.current.delete(key);
    setStack(parent === -1 ? [...stack, key] : stack.slice(0, parent + 1));
  }
  function back() {
    if (!id) {
      if (searching) return setSearching(false);
      if (tier) return select("");
      return onVillage();
    }
    setStack(stack.slice(0, -1));
  }
  function change(setter: (s: string) => void, value: string) {
    setCursor(0);
    setter(value);
  }
  const backLabel =
    stack.length < 2
      ? searching || !tier
        ? "← 목록"
        : "← 책 고르기"
      : index.items.get(stack.at(-2)!)?.kind === "guide"
        ? "← 읽던 학습자료"
        : "← 읽던 용어";
  return (
    <section className={id ? "ql wrap ql-reading" : "ql wrap"} aria-label="마을 도서관">
      <style>{css + shelfCSS}</style>
      <div className="ql-head">
        <div className="ql-actions">
          {id ? (
            <button onClick={back}>{backLabel}</button>
          ) : (
            <button onClick={back}>
              <ChevronLeft size={18} aria-hidden />
              {searching && tier ? "책 고르기" : searching || tier ? "전체 서가" : "마을로"}
            </button>
          )}
          {stack.length > 1 && (
            <button onClick={() => setStack([])}>
              {tier && !searching ? "책 고르기" : "전체 목록"}
            </button>
          )}
        </div>
        {id ? (
          <div className="qr-title">
            <BookOpen size={17} aria-hidden />
            마을 도서관
          </div>
        ) : (
          <div className="qs-heading">
            <span className="qs-librarian">
              <img src={petAssetSrc("owl")} alt="" />
            </span>
            <div>
              <h1>마을 도서관</h1>
              <p>
                {rows.length}권 중 {owned}권 소장
              </p>
            </div>
          </div>
        )}
        <div className="ql-actions">
          {!id && !searching && (
            <button
              aria-label="도서 검색"
              onClick={() => {
                positions.current.set(view, window.scrollY);
                setSearching(true);
              }}
            >
              <Search size={17} aria-hidden />
              <span>도서 검색</span>
            </button>
          )}
          <button
            aria-label="내 책장"
            onClick={() => onShelf(bookFor(id || selected)?.shelfNumber ?? 1)}
          >
            <BookOpen size={17} aria-hidden /> <span>내 책장</span>
          </button>
        </div>
      </div>
      {error ? (
        <p role="alert">공개 자료를 확인할 수 없습니다. 잠시 후 다시 열어 주세요.</p>
      ) : id ? (
        stack.map((key) => {
          const item = index.items.get(key);
          return (
            <div key={key} hidden={key !== id} data-reader={key} data-cloth={item && binding(item)}>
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
      ) : !searching ? (
        tier && item ? (
          <ShelfDetail
            tier={tier}
            item={item}
            select={select}
            open={open}
            started={loadPlace(quest.sandbox, item.key).last !== firstPage}
          />
        ) : (
          <LibraryShelves
            cabinets={cabinets}
            select={(key) => {
              positions.current.set("wall", window.scrollY);
              positions.current.delete("zoom");
              select(key);
            }}
          />
        )
      ) : (
        <>
          <div className="ql-breakdown">
            <p>
              학습자료 {ownedGuides}/{index.resources.size}권 · 용어집 {owned - ownedGuides}/
              {index.terms.size}권 · {quest.account.pointsBalance.toLocaleString("ko-KR")}P
            </p>
            <progress aria-label="공개 자료 학습률" value={owned} max={rows.length || 1} />
          </div>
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
              const location = locations.get(key);
              return (
                <button
                  key={key}
                  data-guide={guide ? item.guide.id : undefined}
                  data-term={guide ? undefined : item.term.id}
                  onClick={() => open(key)}
                >
                  <i data-cloth={binding(item)} aria-label="서가 위치">
                    {location?.tier.code}
                    <em>{location?.number}</em>
                  </i>
                  <span>
                    {collections[item.kind]} · {BOOK_CATEGORIES[mission.categoryKey].label}
                    {item.mode === "practice" ? " · 실습" : ""}
                  </span>
                  <strong lang={guide ? "ko" : "en"}>
                    {guide ? item.guide.title : item.term.english}
                  </strong>
                  {!guide && <span lang="ko">{item.term.korean}</span>}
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
