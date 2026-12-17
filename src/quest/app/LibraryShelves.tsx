import { useLayoutEffect, useRef } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Feather,
  PenTool,
  ScanSearch,
  MousePointer2,
} from "lucide-react";
import { bookCoverAssetSrc } from "../lib/v2-assets";
import { BOOK_COVER_INK } from "../lib/engine";
import { type arrangeShelves, binding, type Shelf } from "../lib/library-shelves";
import type { LibraryItem, libraryProgress } from "../lib/resource-library";

type Cabinets = ReturnType<typeof arrangeShelves>;
type Progress = ReturnType<typeof libraryProgress>[number];
const pad = (i: number) => String(i + 1).padStart(2, "0");
const spineTitle = (item: LibraryItem) =>
  item.kind === "guide"
    ? item.guide.title.split(":")[0] || item.guide.title
    : item.term.korean || item.term.english;

// The source title can already include its abbreviation. Keep the original mission and award intact.
function displayTitle(item: LibraryItem) {
  if (
    item.kind === "glossary" &&
    item.term.korean &&
    item.term.english.trim().endsWith("(" + item.term.korean.trim() + ")")
  )
    return item.term.english;
  return item.mission.title;
}

export function LibraryShelves({
  cabinets,
  select,
}: {
  cabinets: Cabinets;
  select: (key: string) => void;
}) {
  if (!cabinets.some((c) => c.total)) return <p role="status">아직 공개된 책이 없어요.</p>;
  return (
    <>
      <div className="qs-wall">
        {cabinets.map((c) => (
          <section key={c.id} className="qs-case" aria-label={c.name}>
            <h2>
              <b>{c.id}</b>
              <span className="qs-full">{c.name}</span>
              <span className="qs-short">{c.short}</span>
              <small>{c.total}권</small>
            </h2>
            {c.shelves.map((s) => (
              <button
                key={s.code}
                data-tier={s.code}
                className="qs-tier"
                aria-label={s.code + " " + s.label + " " + s.books.length + "권 확대"}
                onClick={(e) => {
                  // A pointer can land on a specific volume. Keyboard activation opens the first.
                  const key =
                    e.target instanceof Element
                      ? e.target.closest<HTMLElement>("[data-spine]")?.dataset["spine"]
                      : undefined;
                  select(key || s.books[0]!.key);
                }}
              >
                <span aria-hidden className="qs-set">
                  {s.books.map((item) => (
                    <span key={item.key} data-spine={item.key} data-cloth={binding(item)} />
                  ))}
                </span>
                <span className="qs-rail">
                  <b>{s.code}</b>
                  <span>{s.label}</span>
                </span>
              </button>
            ))}
            {!c.total && <p>정리 중</p>}
          </section>
        ))}
      </div>
      <p className="qs-hint">읽고 싶은 책이 있는 칸을 선택해 보세요.</p>
    </>
  );
}

export function ShelfDetail({
  tier,
  item,
  started,
  select,
  open,
}: {
  tier: Shelf;
  item: Progress;
  started: boolean;
  select: (key: string) => void;
  open: (key: string) => void;
}) {
  const current = tier.books.findIndex((b) => b.key === item.key);
  const strip = useRef<HTMLDivElement>(null);
  const Icon = tier.code[0] === "A" ? PenTool : tier.code[0] === "B" ? MousePointer2 : ScanSearch;
  useLayoutEffect(() => {
    const track = strip.current;
    const book = track?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!track || !book) return;
    const left = book.getBoundingClientRect().left - track.getBoundingClientRect().left;
    if (left < 0 || left + book.offsetWidth > track.clientWidth)
      track.scrollLeft += left - (track.clientWidth - book.offsetWidth) / 2;
  }, [item.key]);
  return (
    <div className="qs-detail">
      <h2>
        <b>{tier.code}</b> {tier.label} <small>{tier.books.length}권</small>
      </h2>
      <div className="qs-track" ref={strip} aria-label={tier.label + " 책 고르기"} role="group">
        {tier.books.map((b, i) => (
          <button
            key={b.key}
            data-volume={b.key}
            data-cloth={binding(b)}
            title={displayTitle(b)}
            aria-label={displayTitle(b)}
            aria-pressed={item.key === b.key}
            onClick={() => select(b.key)}
            onKeyDown={(event) => {
              const next =
                event.key === "ArrowRight" ? i + 1 : event.key === "ArrowLeft" ? i - 1 : -1;
              if (!tier.books[next]) return;
              event.preventDefault();
              select(tier.books[next].key);
              (strip.current?.children[next] as HTMLElement)?.focus({ preventScroll: true });
            }}
          >
            <span>{spineTitle(b)}</span>
            <b>{pad(i)}</b>
          </button>
        ))}
      </div>
      <div className="qs-choice">
        <button
          className="qs-step"
          aria-label="이전 책"
          disabled={!current}
          onClick={() => select(tier.books[current - 1]!.key)}
        >
          <ChevronLeft />
        </button>
        <button
          className="qs-cover"
          style={{
            backgroundImage: "url(" + bookCoverAssetSrc() + ")",
            maskImage: "url(" + bookCoverAssetSrc() + ")",
            color: BOOK_COVER_INK,
          }}
          aria-label={displayTitle(item) + " 펼치기"}
          data-cloth={binding(item)}
          onClick={() => open(item.key)}
        >
          <span>
            {tier.code} · {pad(current)}
          </span>
          <strong>{spineTitle(item)}</strong>
          <Icon aria-hidden size={28} strokeWidth={1.65} />
        </button>
        <div className="qs-info" aria-live="polite">
          <p>
            <Feather size={15} aria-hidden />
            {item.kind === "guide" ? "학습자료" : "용어집"} ·{" "}
            {{ new: "미학습", reading: "학습 중", owned: "소장 중" }[item.status]}
          </p>
          <h3>{displayTitle(item)}</h3>
          <button className="qs-read" onClick={() => open(item.key)}>
            <BookOpen size={18} aria-hidden />
            {started
              ? "이어서 읽기"
              : item.status === "new"
                ? "펼쳐 읽기"
                : item.status === "owned"
                  ? "다시 읽기"
                  : "이어서 읽기"}
          </button>
        </div>
        <button
          className="qs-step"
          aria-label="다음 책"
          disabled={current === tier.books.length - 1}
          onClick={() => select(tier.books[current + 1]!.key)}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}
