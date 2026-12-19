// The two proof layouts share the *same* mounted exercises. Swapping the setting
// should never answer a question, rebuild a slider or change a reader record.
import { chapters } from "../content.js";
let current = true;
const prompts = [
  "어느 초대장에서 날짜가 먼저 보이나요?",
  "굵기마다 파일이 다를까요?",
  "크기는 그대로 두고 제목을 강조하려면?",
  "획으로 둘러싸인 곳은 몇 개일까요?",
  "굵기를 바꾸면 파일도 달라질까요?",
  "두 글자의 획 끝은 어떻게 다른가요?",
  "간격을 바꾸면 어느 틈이 달라질까요?",
  "줄 높이를 바꾸면 줄바꿈도 달라질까요?",
];

function make(tag, cls, copy) {
  const el = document.createElement(tag);
  el.className = cls;
  if (copy) el.textContent = copy;
  return el;
}
// Use the chapter name already in the index. Preserve the pronunciation,
// Korean meaning and in-text example for every vocabulary record.
function printedFaces(book, p) {
  const left = book.querySelector(".visualPage"),
    right = book.querySelector(".textPage"),
    kicker = left.querySelector(".k"),
    topic = right.querySelector(".k"),
    action = p === 0 ? left.querySelector(".action") : null,
    instruction = action?.textContent,
    question = left.querySelector("h1"),
    title = right.querySelector(".subject") || right.querySelector(".usageTerm h2"),
    originals = [kicker.textContent, topic.textContent, question.textContent],
    name = make("span", "translation", chapters[p][1]);
  name.lang = "ko";
  const english = title.querySelector('[lang="en"]');
  const meter = p === 0 ? right.querySelector(".reasoning .meter") : null;
  return function apply(use72) {
    left.classList.toggle("page72", use72);
    right.classList.toggle("page72", use72);
    kicker.textContent = use72 ? `0${p + 1}　/　관찰과 비교` : originals[0];
    topic.textContent = use72 ? "개념과 쓰임" : originals[1];
    question.textContent = use72 ? prompts[p] : originals[2];
    if (action)
      action.textContent = use72
        ? "먼저 눈에 띈 쪽을 눌러 보세요. 어느 쪽을 골라도 좋아요."
        : instruction;
    if (use72) {
      if (english) english.after(name);
      else {
        title.lang = "en";
        title.append(name);
      }
      if (meter) left.querySelector(".tryPosters").append(meter);
    } else {
      name.remove();
      if (meter) right.querySelector("#reveal").before(meter);
    }
  };
}
// Peek is an inert print inside the shadow tree. It never owns live navigation.
export function preparePeek(paper, p) {
  if (current) printedFaces(paper, p)(true);
}
function arrow(button, forward, enabled) {
  const copy = forward ? "다음 장" : "이전 장";
  button.classList.toggle("sideTurn", enabled);
  button.classList.toggle("primary", !enabled && forward);
  if (enabled) {
    button.setAttribute("aria-label", copy);
    button.title = copy + " (" + (forward ? "→" : "←") + ")";
    button.setAttribute("aria-keyshortcuts", forward ? "ArrowRight" : "ArrowLeft");
    button.innerHTML = `<svg viewBox="0 0 24 40" width="22" height="34" aria-hidden="true"><path d="M4 3 21 20 4 37" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  } else {
    for (const key of ["aria-label", "title", "aria-keyshortcuts"]) button.removeAttribute(key);
    button.textContent = forward ? "다음 장 →" : "← 이전";
  }
}

export function install(app, p, clearPaper) {
  const book = app.querySelector(".book"),
    brand = app.querySelector(".brand"),
    header = app.querySelector("header"),
    footer = app.querySelector("footer"),
    prev = footer.querySelector("#prev"),
    next = footer.querySelector("#next"),
    progress = footer.querySelector(".progress"),
    step = progress.querySelector("#step"),
    count = progress.querySelector("small"),
    setPrint = printedFaces(book, p),
    last = p === 7;
  const versions = make("div", "editionChoice");
  versions.setAttribute("role", "group");
  versions.setAttribute("aria-label", "같은 장에서 판본 비교");
  versions.innerHTML =
    '<button type="button" id="proof71">7.1판</button><button type="button" id="proof72">7.2판</button>';
  brand.after(versions);
  const frame = make("div", "readingFrame");
  const tally = make("span", "folioTally", `0${p + 1} / 08`);
  tally.setAttribute("aria-label", `전체 8장 중 ${p + 1}장`);
  const journal = app.querySelector("#notice");
  function arrange(use72) {
    current = use72;
    clearPaper();
    setPrint(use72);
    header.classList.toggle("header72", use72);
    journal.classList.toggle("notice72", use72);
    for (const option of versions.children)
      option.setAttribute("aria-pressed", String((option.id === "proof72") === use72));
    arrow(prev, false, use72);
    if (!last) arrow(next, true, use72);
    else {
      next.classList.toggle("finishReading", use72);
      next.textContent = use72 ? "책 덮고 학습 미션 시작하기" : "책 덮기 →";
    }
    if (use72) {
      // Move, do not copy, existing controls. Both the arrows and the fold keep
      // calling the same gated paths, including the outstanding activity cue.
      versions.after(progress);
      progress.append(tally);
      count.hidden = true;
      book.querySelector(".visualPage .k").append(step);
      book.before(frame);
      frame.append(prev, book);
      if (last) book.querySelector(".textPage").append(next);
      else frame.append(next);
      footer.remove();
    } else {
      tally.remove();
      count.hidden = false;
      count.append(step);
      if (frame.isConnected) frame.replaceWith(book);
      book.after(footer);
      footer.append(prev, progress, next);
    }
  }
  for (const item of versions.children)
    item.onclick = () => {
      const to72 = item.id === "proof72";
      if (current === to72) return;
      arrange(to72);
      item.focus({ preventScroll: true });
    };
  arrange(current);
}

// The reader never hijacks native text, range, dialog or mission keystrokes.
export function navigate(e) {
  if (
    !current ||
    !["ArrowLeft", "ArrowRight"].includes(e.key) ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.shiftKey ||
    e.isComposing ||
    e.defaultPrevented ||
    document.querySelector("dialog[open]") ||
    e.target?.closest?.('input,textarea,select,[contenteditable],[role="slider"]') ||
    !window.getSelection()?.isCollapsed
  )
    return;
  const frame = document.querySelector(".readingFrame");
  if (!frame) return;
  const target = frame.querySelector(e.key === "ArrowLeft" ? "#prev" : "#next");
  if (!target || target.disabled) return;
  e.preventDefault();
  if (!e.repeat) target.click();
}
