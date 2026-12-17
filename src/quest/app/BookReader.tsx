import { useEffect, useRef, useState, useLayoutEffect } from "react";
import { Bookmark, ChevronLeft, ChevronRight, List, Type, X, Feather } from "lucide-react";
import { findSpread, loadPlace, paginate, savePlace, type ReadingPlace } from "../lib/reader";
import type { Leaf } from "./BookPages";
import css from "./book-reader.css?inline";

const interactive =
  "input, select, textarea, button, a, summary, [contenteditable], [role=slider], [role=tab], [role=application], [draggable=true], .vux-viewport, .gl-lesson figure, .gl-lesson [tabindex], .qr-wide .qr-content";
function useNarrowScreen() {
  const [narrow, set] = useState(() => window.matchMedia("(max-width: 899px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 899px)");
    const update = () => set(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return narrow;
}

export function BookReader({
  pages,
  publication,
  sandbox,
  active,
  heading,
  guide,
  owned,
  mission,
}: {
  pages: Leaf[];
  publication: string;
  sandbox: string | undefined;
  active: boolean;
  heading: string;
  guide: boolean;
  owned: boolean;
  mission: () => void;
}) {
  const [place, setPlace] = useState(() => loadPlace(sandbox, publication));
  const [large, setLarge] = useState(false);
  const narrow = useNarrowScreen();
  const spreads = paginate(pages, narrow || large);
  const index = findSpread(pages, spreads, place.last);
  const shown = spreads[index]!;
  const current = shown[0]!;
  const pair = shown.length === 2;
  const marked = pages.findIndex((p) => p.id === place.bookmark);
  const [visited, setVisited] = useState(() => new Set(shown.map((i) => pages[i]!.id)));
  const [transient, setTransient] = useState(false);
  const [direction, setDirection] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const volume = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const pending = useRef(false);

  // Previously opened demos stay mounted so practice input survives a related-book detour.
  useLayoutEffect(() => {
    const visible = shown.map((i) => pages[i]!.id);
    if (visible.some((id) => !visited.has(id)))
      setVisited((prev) => new Set([...prev, ...visible]));
    if (pending.current && active) {
      pending.current = false;
      const top = volume.current?.getBoundingClientRect().top ?? 0;
      if (top < 0 || top > window.innerHeight / 2) window.scrollBy(0, top - 16);
    }
  }, [active, shown, pages, visited]);

  function remember(next: ReadingPlace) {
    setPlace(next);
    setTransient(!savePlace(sandbox, publication, next));
  }
  function jump(i: number) {
    const p = pages[i];
    if (!p) return;
    dialog.current?.close();
    pending.current = true;
    setDirection(i > current ? "forward" : "back");
    remember({ ...place, last: p.id });
  }
  function turn(delta: number) {
    const target = spreads[index + delta]?.[0];
    if (target !== undefined) jump(target);
  }

  useEffect(() => {
    if (!active) return;
    function arrow(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        dialog.current?.open ||
        e.altKey ||
        e.shiftKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.isComposing
      )
        return;
      const el = e.composedPath()[0];
      if (!(el instanceof Element)) return;
      if (el.closest(interactive) && !el.closest(".qr-pager")) return;
      if (el !== document.body && el !== document.documentElement && !el.closest(".qr-reader"))
        return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        turn(e.key === "ArrowRight" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", arrow);
    return () => window.removeEventListener("keydown", arrow);
  });
  const first = pages[current]!;
  return (
    <div className={"qr-reader" + (large ? " qr-large" : "")}>
      <style>{css}</style>
      <div
        ref={volume}
        className={
          "ql-lesson qr-volume" + (pair ? " qr-pair" : "") + (first.wide ? " qr-wide" : "")
        }
        data-turn={direction}
        role="group"
        aria-label={heading}
        tabIndex={0}
        onTouchStart={(e) => {
          drag.current = null;
          const p = e.touches[0];
          if (
            p &&
            e.touches.length === 1 &&
            e.target instanceof Element &&
            !e.target.closest(interactive)
          )
            drag.current = { x: p.clientX, y: p.clientY };
        }}
        onTouchCancel={() => {
          drag.current = null;
        }}
        onTouchEnd={(e) => {
          const start = drag.current;
          drag.current = null;
          const end = e.changedTouches[0];
          if (!start || !end || e.touches.length || window.getSelection()?.toString()) return;
          const dx = end.clientX - start.x,
            dy = end.clientY - start.y;
          if (Math.abs(dx) > 56 && Math.abs(dx) > 2 * Math.abs(dy)) turn(dx < 0 ? 1 : -1);
        }}
      >
        {pages.map((p, i) => {
          const visible = shown.includes(i);
          if (!visible && !visited.has(p.id)) return null;
          const selected = i === marked;
          return (
            <section
              className={
                "qr-paper " + (pair ? (i === current ? "qr-left" : "qr-right") : "qr-single")
              }
              key={p.id}
              data-leaf={p.id}
              hidden={!visible}
              aria-label={i + 1 + "쪽 " + p.label}
            >
              <div className="qr-running">
                <span>{i === 0 ? p.label : heading}</span>
                <button
                  type="button"
                  className="qr-ribbon"
                  aria-label={i + 1 + "쪽 책갈피 " + (selected ? "빼기" : "꽂기")}
                  aria-pressed={selected}
                  title={selected ? "책갈피 빼기" : "이 쪽에 책갈피 꽂기"}
                  onClick={() => remember({ ...place, last: p.id, bookmark: selected ? "" : p.id })}
                >
                  <Bookmark size={17} fill={selected ? "currentColor" : "none"} aria-hidden />
                </button>
              </div>
              <div
                className={guide && !p.wide ? "qr-content study-shared study-guide" : "qr-content"}
              >
                {p.body}
              </div>
              <div className="qr-folio" aria-hidden>
                {i + 1}
              </div>
            </section>
          );
        })}
      </div>
      <div className="qr-tools">
        <div className="qr-options">
          <button
            type="button"
            aria-label="책 목차"
            title="책 목차"
            aria-haspopup="dialog"
            onClick={() => dialog.current?.showModal()}
          >
            <List size={18} aria-hidden />
            <span>목차</span>
          </button>
          <button
            type="button"
            aria-label="큰 글씨"
            title="큰 글씨"
            aria-pressed={large}
            onClick={() => setLarge(!large)}
          >
            <Type size={17} aria-hidden />
            <span>큰 글씨</span>
          </button>
        </div>
        <div className="qr-pager">
          <button type="button" aria-label="이전 쪽" disabled={!index} onClick={() => turn(-1)}>
            <ChevronLeft aria-hidden />
          </button>
          <span aria-live="polite" aria-atomic="true">
            {current + 1}
            {pair ? "–" + (current + 2) : ""} / {pages.length}쪽
          </span>
          <button
            type="button"
            aria-label="다음 쪽"
            disabled={index === spreads.length - 1}
            onClick={() => turn(1)}
          >
            <ChevronRight aria-hidden />
          </button>
        </div>
        <button type="button" className="qr-mission-link" onClick={mission}>
          <Feather aria-hidden size={16} />
          {owned ? "복습 기록" : "학습 미션"}
        </button>
      </div>
      {transient && (
        <p role="status">이 환경에서는 책을 닫으면 읽던 위치와 책갈피가 저장되지 않아요.</p>
      )}
      <dialog className="qr-toc" ref={dialog} aria-label="목차">
        <div>
          <h3>목차</h3>
          <button aria-label="목차 닫기" onClick={() => dialog.current?.close()}>
            <X size={19} aria-hidden />
          </button>
        </div>
        {marked >= 0 && (
          <button className="qr-return" onClick={() => jump(marked)}>
            <Bookmark size={17} aria-hidden />
            책갈피로 이동 · {marked + 1}쪽
          </button>
        )}
        {pages.map((p, i) => (
          <button
            key={p.id}
            data-jump={p.id}
            aria-current={shown.includes(i) ? "page" : undefined}
            onClick={() => jump(i)}
          >
            <b>{String(i + 1).padStart(2, "0")}</b>
            {i === 0 ? "첫 페이지" : p.label}
          </button>
        ))}
      </dialog>
    </div>
  );
}
