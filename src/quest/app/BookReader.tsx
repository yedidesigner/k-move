import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { Bookmark, ChevronLeft, ChevronRight, List, Type, X, BookCheck } from "lucide-react";
import {
  loadPlace,
  savePlace,
  paginate,
  locatePage,
  printPages,
  type Columns,
  type ReadingPlace,
} from "../lib/reader";
import { measureColumns } from "./measureBook";
import { prepareTurn } from "./paperTurn";
import type { Leaf } from "./BookPages";
import css from "./book-reader.css?inline";

const interactive =
  "input,select,textarea,button,a,summary,dialog,[contenteditable],[role=slider],[role=tab],[draggable=true]";
export function BookReader({
  pages,
  publication,
  sandbox,
  active,
  heading,
  guide,
  owned,
  mission,
  hint,
}: {
  pages: Leaf[];
  publication: string;
  sandbox: string | undefined;
  active: boolean;
  heading: string;
  guide: boolean;
  owned: boolean;
  mission: () => void;
  hint: string;
}) {
  const [place, setPlace] = useState(() => loadPlace(sandbox, publication));
  const [large, setLarge] = useState(false);
  const [narrow, setNarrow] = useState(() => matchMedia("(max-width:899px)").matches);
  const [columns, setColumns] = useState<Columns>({});
  const [transient, setTransient] = useState(false);
  const single = narrow || large;
  const printed = printPages(pages, columns);
  const spreads = paginate(printed, single);
  const target = locatePage(printed, place.last, place.lastOffset);
  const index = spreads.findIndex((s) => s.includes(target));
  const shown = spreads[index]!;
  const current = shown[0]!;
  const last = index === spreads.length - 1;
  const wide = printed[current]?.wide;
  const marked = pages.some((p) => p.id === place.bookmark)
    ? locatePage(printed, place.bookmark, place.bookmarkOffset)
    : -1;
  const toc = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLDivElement>(null);
  const flip = useRef<ReturnType<typeof prepareTurn>>(undefined);
  const press = useRef<{ x: number; y: number; side: number; id: number; started: boolean } | null>(
    null,
  );
  const pending = useRef(false);
  const didDrag = useRef(false);
  const signature = pages.map((p) => p.id).join(",");
  useLayoutEffect(() => {
    const media = matchMedia("(max-width:899px)");
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useLayoutEffect(() => {
    if (!active) {
      stage.current?.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach((d) => d.close());
      toc.current?.close();
      return;
    }
    const el = stage.current!;
    const flows = Array.from(el.querySelectorAll<HTMLElement>(".qr-content"));
    let disposed = false,
      raf = 0;
    const measure = () => {
      if (disposed || !el.clientWidth) return;
      const next = Object.fromEntries(flows.map((f) => [f.dataset["leaf"]!, measureColumns(f)]));
      setColumns((prev) => (JSON.stringify(next) === JSON.stringify(prev) ? prev : next));
    };
    const queue = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    const resize = new ResizeObserver(queue);
    resize.observe(el);
    flows.forEach((f) => resize.observe(f));
    const mutation = new MutationObserver(queue);
    flows.forEach((f) =>
      mutation.observe(f, {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["open", "style"],
      }),
    );
    el.addEventListener("load", queue, true);
    void document.fonts.ready.then(queue);
    measure();
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      resize.disconnect();
      mutation.disconnect();
      el.removeEventListener("load", queue, true);
    };
  }, [active, signature, single, large]);
  useLayoutEffect(() => {
    if (!pending.current) return;
    pending.current = false;
    flip.current?.run(1);
    flip.current = undefined;
    const el = stage.current!;
    const top = el.getBoundingClientRect().top;
    if (top < 0 || top > innerHeight * 0.45) window.scrollBy(0, top - 18);
  }, [place]);
  function remember(next: ReadingPlace) {
    setPlace(next);
    setTransient(!savePlace(sandbox, publication, next));
  }
  function jump(i: number) {
    const page = printed[i];
    if (!page) return;
    toc.current?.close();
    if (!shown.includes(i)) {
      flip.current ??= prepareTurn(stage.current!, film.current!, i > current);
      pending.current = true;
    }
    remember({ ...place, last: page.id, lastOffset: page.offset });
  }
  function turn(side: number) {
    const dest = spreads[index + side]?.[0];
    if (dest !== undefined) jump(dest);
    else if (side === 1 && last) {
      flip.current?.run(0);
      flip.current = undefined;
      mission();
    }
  }
  useEffect(() => {
    if (!active) return;
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        toc.current?.open ||
        e.altKey ||
        e.shiftKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.isComposing
      )
        return;
      const node = e.composedPath()[0];
      if (!(node instanceof Element)) return;
      if (node.closest(interactive) && !node.closest(".qr-arrow,.qr-corner,.qr-ribbon")) return;
      if (
        node !== document.body &&
        node !== document.documentElement &&
        !node.closest(".qr-reader")
      )
        return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        if (!e.repeat) turn(e.key === "ArrowRight" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function down(e: PointerEvent<HTMLDivElement>) {
    didDrag.current = false;
    if (!e.isPrimary || e.button !== 0 || !(e.target instanceof Element)) {
      press.current = null;
      return;
    }
    const corner = e.target.closest<HTMLElement>(".qr-corner");
    if (
      !corner &&
      (e.pointerType === "mouse" ||
        (e.target.closest(interactive) && !e.target.closest(".qr-magnify")))
    )
      return;
    press.current = {
      x: e.clientX,
      y: e.clientY,
      side: Number(corner?.dataset["side"] || 0),
      id: e.pointerId,
      started: false,
    };
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const dx = p.x - e.clientX,
      dy = Math.abs(p.y - e.clientY);
    if (!p.started) {
      if (dy > 12 && dy > Math.abs(dx)) {
        press.current = null;
        return;
      }
      if (Math.abs(dx) < 8 || Math.abs(dx) < dy * 1.6) return;
      p.side ||= Math.sign(dx);
      if (p.side !== Math.sign(dx) || (!index && p.side === -1)) return;
      p.started = true;
      didDrag.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      if (!(last && p.side === 1))
        flip.current = prepareTurn(stage.current!, film.current!, p.side > 0);
    }
    flip.current?.lift((dx * p.side) / (stage.current!.clientWidth * (single ? 1 : 0.84)));
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    if (!p.started) return;
    const dx = (p.x - e.clientX) * p.side;
    if (e.type !== "pointercancel" && dx >= 42 && dx > 1.5 * Math.abs(p.y - e.clientY))
      turn(p.side);
    else {
      flip.current?.run(0);
      flip.current = undefined;
    }
  }
  const sideButton = (side: number, corner = false) => {
    if (side < 0 && !index && corner) return null;
    const forward = side === 1;
    const name = forward ? (last ? (owned ? "복습 마치기" : "독서 완료") : "다음 쪽") : "이전 쪽";
    return (
      <button
        type="button"
        data-side={side}
        className={(corner ? "qr-corner" : "qr-arrow") + (forward ? " qr-next" : " qr-prev")}
        aria-label={(corner ? "모서리로 " : "") + name}
        aria-disabled={!forward && !index}
        disabled={!forward && !index}
        tabIndex={corner ? -1 : 0}
        title={name}
        onClick={(e) => {
          if (!corner || !didDrag.current || e.detail === 0) turn(side);
          didDrag.current = false;
        }}
      >
        {!corner && (forward ? last ? <BookCheck /> : <ChevronRight /> : <ChevronLeft />)}
      </button>
    );
  };
  return (
    <div className={"qr-reader" + (large ? " qr-large" : "") + (single ? " qr-one" : "")}>
      <style>{css}</style>
      <div className="qr-desk">
        <div
          className="ql-lesson qr-volume"
          role="group"
          aria-label={heading}
          tabIndex={0}
          style={
            {
              "--left-stack": 1 + Math.round((6 * current) / printed.length) + "px",
              "--right-stack":
                1 + Math.round(6 * (1 - (current + shown.length) / printed.length)) + "px",
            } as CSSProperties
          }
        >
          <div
            className={"qr-stage" + (single ? " qr-solo" : "") + (wide ? " qr-wide" : "")}
            ref={stage}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={release}
            onPointerCancel={release}
          >
            {shown.map((i, k) => {
              const p = printed[i]!,
                selected = marked === i;
              return (
                <section
                  key={k}
                  data-sheet={i + 1}
                  className={
                    "qr-paper " + (single || wide ? "qr-single" : k ? "qr-right" : "qr-left")
                  }
                  aria-label={i + 1 + "쪽 " + p.label}
                >
                  <div className="qr-running">
                    <span>{i === 0 ? p.label : heading}</span>
                    <button
                      className="qr-ribbon"
                      aria-label={i + 1 + "쪽 책갈피 " + (selected ? "빼기" : "꽂기")}
                      aria-pressed={selected}
                      title={selected ? "책갈피 빼기" : "이 쪽에 책갈피 꽂기"}
                      onClick={() =>
                        remember({
                          last: p.id,
                          lastOffset: p.offset,
                          bookmark: selected ? "" : p.id,
                          bookmarkOffset: selected ? 0 : p.offset,
                        })
                      }
                    >
                      <Bookmark size={17} fill={selected ? "currentColor" : "none"} aria-hidden />
                    </button>
                  </div>
                  <div className="qr-folio" aria-hidden>
                    {i + 1}
                  </div>
                </section>
              );
            })}
            {!single && !wide && shown.length === 1 && (
              <div className="qr-paper qr-right qr-endpaper" aria-hidden>
                <span>{last ? "끝" : "다음 장"}</span>
              </div>
            )}
            <div className="qr-track">
              {pages.map((p) => {
                const start = printed.findIndex((a) => a.id === p.id);
                const visible = shown.some((i) => printed[i]!.id === p.id);
                return (
                  <section
                    key={p.id}
                    data-leaf={p.id}
                    data-wide={p.wide ? "true" : undefined}
                    className={"qr-content" + (guide && !p.wide ? " study-shared study-guide" : "")}
                    style={{ "--offset": visible ? start - current : 0 } as CSSProperties}
                    inert={!visible}
                    aria-label={p.label}
                    onFocusCapture={(e) => {
                      if (!visible || e.target.closest("dialog")) return;
                      const rect = e.target.getBoundingClientRect(),
                        box = stage.current!.getBoundingClientRect();
                      if (rect.x < box.left - 1 || rect.x >= box.right) {
                        const stride = box.width / (single || p.wide ? 1 : 2);
                        jump(current + Math.floor((rect.x - box.left) / stride));
                      }
                    }}
                  >
                    {p.body}
                  </section>
                );
              })}
            </div>
            {sideButton(-1, true)}
            {sideButton(1, true)}
          </div>
          <div className="qr-film" ref={film} inert aria-hidden />
        </div>
        {sideButton(-1)}
        {sideButton(1)}
      </div>
      <div className="qr-tools">
        <div className="qr-options">
          <button
            type="button"
            aria-label="책 목차"
            title="책 목차"
            aria-haspopup="dialog"
            onClick={() => toc.current?.showModal()}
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
        <span className="qr-count" aria-live="polite" aria-atomic="true">
          {current + 1}
          {shown.length === 2 ? "–" + (current + 2) : ""} / {printed.length}쪽
        </span>
        {last ? (
          <button className="qr-finish" onClick={() => turn(1)}>
            <BookCheck size={17} />
            {owned ? "복습 완료" : "다 읽었어요"}
          </button>
        ) : (
          <span className="qr-section">{printed[current]?.label}</span>
        )}
      </div>
      {hint && last && (
        <p className="qr-hint" role="status">
          {hint}
        </p>
      )}
      {transient && (
        <p role="status">책을 닫으면 이 환경에서는 읽던 위치와 책갈피가 저장되지 않아요.</p>
      )}
      <dialog className="qr-toc" ref={toc} aria-label="목차">
        <div>
          <h3>목차</h3>
          <button aria-label="목차 닫기" onClick={() => toc.current?.close()}>
            <X size={19} />
          </button>
        </div>
        {marked >= 0 && (
          <button className="qr-return" onClick={() => jump(marked)}>
            <Bookmark size={17} aria-hidden />
            책갈피로 이동 · {marked + 1}쪽
          </button>
        )}
        {printed.map((p, i) => (
          <button
            key={p.id + "-" + p.column}
            data-jump={p.column === 0 ? p.id : p.id + "-" + p.column + "-continued"}
            aria-current={shown.includes(i) ? "page" : undefined}
            onClick={() => jump(i)}
          >
            <b>{String(i + 1).padStart(2, "0")}</b>
            {i === 0 ? "첫 페이지" : p.label}
            {p.column > 0 ? " · " + (p.column + 1) : ""}
          </button>
        ))}
      </dialog>
    </div>
  );
}
