import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Eraser, PencilLine, Undo2 } from "lucide-react";
import { notebookProgress, prepareNotebook } from "../lib/notebook";
import { petAssetSrc } from "../lib/v2-assets";
import css from "./typing-notebook.css?inline";

type Props = {
  title: string;
  target: string;
  value: string;
  onInput: (value: string, committed: boolean) => void;
  onQuiz: () => void;
};

// Both the actual reader and the offline testing desk use this same input surface.
export function TypingNotebook({ title, target, value, onInput, onQuiz }: Props) {
  const model = useMemo(() => prepareNotebook(target), [target]);
  const [composing, setComposing] = useState(false);
  const [erased, setErased] = useState("");
  const ime = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const paper = useRef<HTMLElement>(null);
  const work = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLElement>(null);
  const hintId = useId();
  const state = notebookProgress(model, value, composing);
  const { before, current, after, extra, hasError, matched, pct } = state;
  // Scroll by whole ruled lines, including when the on-screen keyboard changes height.
  function follow() {
    const marker = cursor.current,
      original = marker?.parentElement;
    if (!marker || !original || !original.clientHeight) return;
    const bounds = original.getBoundingClientRect(),
      at = marker.getBoundingClientRect();
    const line = parseFloat(getComputedStyle(original).lineHeight);
    if (!marker.textContent) {
      original.scrollTop = original.scrollHeight;
      return;
    }
    if (at.top < bounds.top || at.bottom > bounds.bottom) {
      const row = Math.floor((original.scrollTop + at.top - bounds.top) / line);
      original.scrollTop = Math.max(0, row - 1) * line;
    }
  }
  useLayoutEffect(follow, [before, matched]);
  useLayoutEffect(() => {
    const original = cursor.current!.parentElement!,
      field = input.current!;
    const resize = new ResizeObserver(() => {
      follow();
      if (field.selectionStart === field.value.length) field.scrollTop = field.scrollHeight;
    });
    resize.observe(original);
    resize.observe(field);
    return () => resize.disconnect();
  }, []);
  useEffect(() => {
    const field = input.current!,
      sheet = paper.current!,
      zone = work.current!;
    const viewport = window.visualViewport;
    let frame = 0;
    const align = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const focused = field.matches(":focus");
        const height = viewport?.height ?? innerHeight;
        const small = focused && height < 535;
        sheet.toggleAttribute("data-compact", small);
        follow();
        if (!focused || !zone.getClientRects().length) return;
        const box = zone.getBoundingClientRect(),
          top = (viewport?.offsetTop ?? 0) + 10;
        const bottom = top + height - 20;
        const aim = box.height > height - 20 ? field.getBoundingClientRect() : box;
        if (aim.bottom > bottom || aim.top < top)
          window.scrollBy({
            top: aim.bottom > bottom ? aim.bottom - bottom : aim.top - top,
            behavior: "instant",
          });
      });
    };
    const sources = [viewport, window];
    sources.forEach((source) => source?.addEventListener("resize", align));
    field.addEventListener("focus", align);
    field.addEventListener("blur", align);
    return () => {
      cancelAnimationFrame(frame);
      sources.forEach((source) => source?.removeEventListener("resize", align));
      field.removeEventListener("focus", align);
      field.removeEventListener("blur", align);
    };
  }, []);
  function edit(next: string, committed: boolean) {
    setErased("");
    onInput(next, committed);
  }
  function restoreOrErase() {
    if (ime.current) return;
    const next = value ? "" : erased;
    setErased(value);
    onInput(next, true);
    input.current?.focus();
  }
  function insertDot() {
    const field = input.current;
    if (!field || ime.current) return;
    const position = field.selectionStart;
    edit(value.slice(0, position) + "·" + value.slice(field.selectionEnd), true);
    field.focus();
    requestAnimationFrame(() => field.setSelectionRange(position + 1, position + 1));
  }
  const tip = matched
    ? "모두 맞았어요. 이제 퀴즈를 풀어 보세요."
    : extra
      ? "끝에 더 입력한 글자를 지워 주세요."
      : hasError
        ? "밑줄 친 ‘" + current + "’부터 확인해 보세요."
        : composing
          ? current
            ? "한글을 조합하고 있어요."
            : "띄어쓰기 키로 마지막 글자를 확정해 주세요."
          : !value && erased
            ? "지운 내용을 되돌릴 수 있어요."
            : "띄어쓰기와 영문 대소문자는 자유로워요.";
  return (
    <section
      ref={paper}
      className="qn"
      aria-label="핵심 문장 따라쓰기"
      data-result={matched ? "done" : hasError ? "error" : "writing"}
    >
      <style>{css}</style>
      <header className="qn-head">
        <div className="qn-owl" aria-hidden>
          <img src={petAssetSrc("owl")} alt="" />
        </div>
        <div className="qn-title">
          <h2>따라쓰기 노트</h2>
          <div title={title}>{title}</div>
        </div>
        <div className="qn-ribbon" aria-hidden>
          <PencilLine />
        </div>
      </header>
      <div className="qn-progress">
        <strong>
          {state.sentence} / {state.sentences} 문장
        </strong>
        <progress value={pct} max={100} aria-label="따라쓰기 진행률" />
        <b>{pct}%</b>
      </div>
      <div className="qn-work" ref={work}>
        <div className="qn-caption">핵심 문장</div>
        <blockquote aria-label={target}>
          <span className="qn-written">{before}</span>
          <mark ref={cursor}>{current}</mark>
          {after}
        </blockquote>
        <div className="qn-row">
          <label className="qn-caption" htmlFor={hintId + "-field"}>
            직접 써 보기
          </label>
          <div className="qn-actions">
            {current === "·" && !composing && !hasError && (
              <button type="button" onClick={insertDot}>
                가운뎃점 입력
              </button>
            )}
            <button
              type="button"
              disabled={composing || (!value && !erased)}
              onClick={restoreOrErase}
            >
              {!value && erased ? (
                <>
                  <Undo2 aria-hidden />
                  되돌리기
                </>
              ) : (
                <>
                  <Eraser aria-hidden />
                  지우기
                </>
              )}
            </button>
          </div>
        </div>
        <textarea
          id={hintId + "-field"}
          ref={input}
          rows={3}
          value={value}
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          autoComplete="off"
          aria-label="핵심 문장 따라 쓰기 입력"
          aria-invalid={hasError}
          aria-describedby={hintId}
          placeholder="위 문장을 따라 써 보세요."
          onCompositionStart={() => {
            ime.current = true;
            setComposing(true);
          }}
          onCompositionEnd={(event) => {
            ime.current = false;
            setComposing(false);
            edit(event.currentTarget.value, true);
          }}
          onChange={(event) =>
            edit(
              event.currentTarget.value,
              !ime.current && !(event.nativeEvent as InputEvent).isComposing,
            )
          }
        />
      </div>
      <footer>
        <div role="status" id={hintId} aria-atomic="true">
          {matched && <Check aria-hidden />}
          {tip}
        </div>
        <button
          type="button"
          className="qn-quiz"
          disabled={!matched}
          onClick={() => {
            if (!ime.current && matched) onQuiz();
          }}
        >
          적용 퀴즈 풀기
          <ArrowRight aria-hidden />
        </button>
      </footer>
    </section>
  );
}
