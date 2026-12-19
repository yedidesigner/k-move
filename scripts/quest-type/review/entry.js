import original from "./edition43.css?raw";
import fifth from "../style.css?raw";
import sixth from "./lessons.css?raw";
import chrome from "./compare.css?raw";
import * as old from "./edition43.js";
import { reading, spacing, poster, observe, button, lessonNotes } from "../plates.js";
import { usageSpread, reviewTerms } from "./usage.js";
import usageStyle from "./usage.css?raw";
import { lesson, letters } from "./lessons.js";
import { chapters, terms, link } from "../content.js";
import { beforeTurn, bindCorners, clearPaper, resetPaperStyle } from "../corners.js";
import { activities, activityDone, readingHint, showCue, clearCue } from "../guidance.js";
import { showGuides } from "../guides.js";

// p is the source chapter, not the position in this three-spread reader.
// One volatile selection per topic lets reviewers compare exactly the same specimen.
const topics = [
  { id: "type", p: 1, refs: ["pret", "variable"] },
  { id: "spacing", p: 6, refs: ["spacing"] },
  { id: "hierarchy", p: 0, refs: ["krds", "us", "wcag"] },
];
const versions = __USAGE__ ? ["4.3", "6"] : ["4.3", "5", "6"];
const initial = { face: 0, space: 4, choice: null, ratio: 1.5 };
const s = { ...initial, activities: [], p: 1 };
let index = 0,
  edition;
const $ = (selector, root = document) => root.querySelector(selector);
const dialog = $("dialog");
const sheet = document.createElement("style");
sheet.id = "a06Style";
document.head.append(sheet);
const app = $("#app");
const ready = () => activityDone(s, s.p);

function modal(title, body) {
  dialog.setAttribute("aria-labelledby", "dtitle");
  dialog.innerHTML = `<div class="row"><h2 id="dtitle">${title}</h2>${button("close", "닫기")}</div>${body}`;
  $("#close").onclick = () => dialog.close();
  dialog.showModal();
  dialog.scrollTop = 0;
}
function glossary() {
  const [, title, ids] = chapters[s.p];
  modal(
    title + " · 용어집",
    ids
      .map((id) => {
        const t = (__USAGE__ ? reviewTerms : terms)[id];
        return `<div class="termDetail"><h3>${t.en}　${t.reading} · ${t.ko}</h3><p>${t.meaning}</p><p>${t.use}</p></div>`;
      })
      .join(""),
  );
}

function sources() {
  const credit = [
    "Bloom Study는 Pretendard의 일부 글자로 만든 수업용 정적 폰트 세 벌입니다. 굵기와 파일의 관계를 비교해 보세요.",
    "자동 커닝을 끈 AVA에 간격 차이를 직접 적용한 표본입니다. 숫자는 이 화면에서 기본 간격에 더하거나 뺀 값입니다.",
    "두 초대장은 수업용으로 제작했습니다. 공식 가이드에서는 제목과 본문의 위계를 각 서비스가 어떻게 정하는지 살펴보세요.",
  ][index];
  modal(
    "이 장의 참고 자료",
    `<div class="sourceInfo"><p>${credit}</p>${topics[index].refs.map(link).join("")}<small>자료 링크는 인터넷에 연결된 새 탭에서 열립니다.</small></div>`,
  );
}

function spread(t) {
  const p = t.p,
    n = p * 2 + 1;
  if (__USAGE__) return usageSpread(t, edition);
  if (edition === "6") return lesson(t);
  if (edition === "5") {
    const [left, right] = reading(t);
    return `<section class="lesson" data-num="${n}">${left}</section><section class="explanation" aria-label="핵심 해설" data-num="${n + 1}">${right}</section>`;
  }
  const [left, right, ko] = old.reading(t);
  return `<section data-num="${n}"><div class="k">0${p + 1}　 /　 ${ko}</div>${left}</section><section data-num="${n + 1}"><div class="k">글자를 읽는 눈　 /　 개념</div>${right}</section>`;
}

const px = (n) => (n > 0 ? "+" : "") + n + "px";
function valueLabel(id, text, page) {
  $("#" + id + "Val", page).textContent = text;
  $("#" + id, page).setAttribute("aria-valuetext", text);
}
function setRatio(container) {
  const item = $(".large .when", container);
  if (item && (edition === "6" || __USAGE__)) item.style.fontSize = 8.5 * s.ratio + "cqw";
}
function updateSpecimen(page, p) {
  if (p === 1) {
    const { weight, file } = __STUDY__[s.face];
    $("#face", page).style.fontWeight = weight;
    $("#file", page).textContent = "폰트 파일　" + file;
    __STUDY__.forEach((_, i) => $("#font" + i, page).setAttribute("aria-pressed", s.face === i));
  } else if (p === 6) {
    const draw = edition === "4.3" ? old.spacing : edition === "5" ? spacing : letters;
    const v = s.space;
    for (const i of [0, 1]) {
      $("#av" + (i + 1), page).innerHTML = draw(i === 0, v);
      const g = $("#gap" + i, page);
      if (g)
        g.innerHTML =
          edition === "6"
            ? `<span>A–V　${px(v)}</span><span>V–A　${px(i ? v : 0)}</span>`
            : "V–A 간격 변화　" + px(i ? v : 0);
    }
    if (edition === "4.3")
      $("#delta", page).textContent = `V–A 간격 변화　 위 0px　 /　아래 ${v}px`;
    valueLabel("space", v + "px", page);
  } else {
    const i = s.choice,
      feedback = $("#feedback", page);
    page
      .querySelectorAll("[data-opt]")
      .forEach((el) => el.setAttribute("aria-pressed", i === +el.dataset.opt));
    if (edition === "6" || __USAGE__) {
      setRatio(page);
      valueLabel("ratio", s.ratio.toFixed(1) + "배", page);
      feedback.textContent =
        i === null
          ? s.ratio === 1
            ? "지금은 두 날짜의 크기가 같아요. B의 날짜를 키워 차이를 살펴보세요."
            : "날짜를 먼저 찾은 초대장을 눌러 보세요. 어느 쪽을 골라도 좋아요."
          : `${"AB"[i]}를 골랐어요. ${s.ratio === 1 ? "지금은 두 날짜의 크기가 같아요. 차이를 다시 만들어 보세요." : "B에서 날짜 크기만 바꿨어요. 처음에 본 정보와 찾으려던 정보가 같았나요?"}`;
    } else {
      if (edition === "5") {
        $("#definition", page).hidden = i !== null;
        $("#posters", page).classList.toggle("compared", i !== null);
      }
      feedback.hidden = i === null;
      feedback.textContent = (edition === "5" ? observe : old.observe)[i] || "";
      $("#reveal", page).hidden = i === null;
    }
  }
}
function makePage(i) {
  const p = topics[i].p;
  const book = document.createElement("main");
  book.tabIndex = -1;
  book.className = "book";
  book.dataset.page = p;
  book.setAttribute("aria-label", chapters[p][1] + " · " + edition + "판");
  book.innerHTML = spread({ ...s, p });
  updateSpecimen(book, p);
  return book;
}

function mark() {
  clearCue();
  if (!ready()) s.activities.push(activities[s.p][0]);
  statusLine();
}
function statusLine() {
  $("#step").textContent = ready() ? "활동 완료" : activities[s.p][1];
}
function choose(i) {
  mark();
  s.choice = i;
  updateSpecimen($("main"), 0);
}
function enlarge() {
  let item = s.choice ?? 0;
  modal(
    "초대장 확대",
    `<div class="presets">${button("showA", "A 보기")}${button("showB", "B 보기")}</div><div class="magnify"></div>${button("choose", "이 초대장 선택", "primary choice")}`,
  );
  function show(i) {
    item = i;
    $(".magnify").innerHTML = poster(i);
    setRatio($(".magnify"));
    for (const n of [0, 1]) $("#show" + "AB"[n]).setAttribute("aria-pressed", n === i);
  }
  show(item);
  $("#showA").onclick = () => show(0);
  $("#showB").onclick = () => show(1);
  $("#choose").onclick = () => {
    dialog.close();
    choose(item);
  };
}
function bindLesson(book) {
  const bind = (id, action) => {
    const el = $("#" + id, book);
    if (el) el.onclick = action;
  };
  bind("notes", () => modal(chapters[s.p][1], lessonNotes(s.p)));
  bind("example", () => showGuides(modal));
  bind("enlarge", enlarge);
  book.querySelectorAll("[data-opt]").forEach((el) => (el.onclick = () => choose(+el.dataset.opt)));
  __STUDY__.forEach((_, i) =>
    bind("font" + i, () => {
      if (s.face !== i) mark();
      s.face = i;
      updateSpecimen(book, s.p);
    }),
  );
  book.querySelectorAll('input[type="range"]').forEach((el) => {
    const id = el.id;
    el.oninput = () => {
      if (s[id] === +el.value) return;
      if (id === "space") mark();
      s[id] = +el.value;
      updateSpecimen(book, s.p);
    };
    for (const [suffix, dir] of [
      ["Less", -1],
      ["More", 1],
    ])
      bind(id + suffix, () => {
        el.stepUp(dir);
        el.oninput();
      });
  });
}

function reset() {
  const key = activities[s.p][0];
  s.activities = s.activities.filter((v) => v !== key);
  const keys = [["face"], ["space"], ["choice", "ratio"]][index];
  for (const k of keys) s[k] = initial[k];
  draw(index, edition, "#reset");
}
function next() {
  if (!ready()) {
    if ((edition === "6" || __USAGE__) && !s.p && s.ratio === 1)
      return showCue(
        "#posters",
        "날짜 크기가 같아요. 어느 쪽이든 하나 골라 보세요. 정답은 없어요.",
      );
    return showCue(...readingHint(s));
  }
  if (index === topics.length - 1) return draw(0, edition, "main");
  draw(index + 1, edition, "main", true);
}
function previous() {
  if (index > 0) draw(index - 1, edition, "main", true);
}
function toolbar() {
  return `<nav class="switchboard" aria-label="세 장 판본 비교">
    <div class="identity"><img src="OWL_IMAGE" alt="">타이포그래피</div>
    <div role="group" class="topics" aria-label="장 선택">${topics.map(({ p }, i) => `<button id="topic${i}" aria-pressed="${i === index}" data-topic="${i}"><span>0${i + 1}</span> ${chapters[p][1]}</button>`).join("")}</div>
    <div role="group" class="editions" aria-label="판본 비교">${versions.map((v) => `<button id="ed${v.replace(".", "")}" data-ed="${v}" aria-pressed="${v === edition}">${v}판${__USAGE__ ? `<span class="layoutLabel"> · ${v === "6" ? "한 면" : "양면"}</span>` : ""}</button>`).join("")}</div>
  </nav>`;
}
function draw(i, v, focus = null, animate = false, fromURL = false) {
  clearCue();
  if (dialog.open) dialog.close();
  dialog.replaceChildren();
  const turn = animate ? beforeTurn($("main"), i > index) : null;
  if (!animate) clearPaper();
  if (v !== edition) {
    resetPaperStyle();
    edition = v;
    sheet.textContent =
      (edition === "4.3" ? original : fifth + (edition === "6" ? sixth : "")).replace(
        "url(BLOOM_IMAGE)",
        "var(--reviewPhoto)",
      ) +
      chrome +
      (__USAGE__ ? usageStyle : "");
  }
  index = i;
  s.p = topics[i].p;
  const first = !i,
    last = i === topics.length - 1;
  const hash = "#" + topics[i].id + "-" + v;
  if (!fromURL && location.hash !== hash) {
    try {
      history.pushState(null, "", hash);
    } catch {
      // Some file viewers disallow the History API. The book still works in memory.
    }
  }
  document.title = chapters[s.p][1] + " · " + v + "판 · A06 판본 비교";
  app.dataset.edition = v;
  app.innerHTML =
    toolbar() +
    `<nav class="pageTools" aria-label="독서 도구">
    ${button("prev", "← 이전", "", first)}
    <div class="tools">${button("terms", "용어집")}${button("sources", "참고 자료")}${button("reset", "이 장 초기화")}</div>
    ${button("next", last ? "첫 장으로 ↺" : "다음 장 →", "primary")}
  </nav>
  <div class="trialInfo">${__USAGE__ ? "개발용 쓰임 비교" : "개발용 판본 비교"}　·　${i + 1} / 3　·　<span id="step" role="status"></span>　·　기록 저장 및 보상 없음</div>`;
  const book = makePage(i);
  $(".pageTools").before(book);
  statusLine();
  bindLesson(book);
  bindCorners(book, {
    first,
    last,
    ready,
    peek: (forward) => makePage(index + (forward ? 1 : -1)),
    previous,
    next,
  });
  if (last) {
    const corner = $(".qr-next");
    corner.setAttribute("aria-label", (corner.title = "오른쪽 아래 모서리로 첫 장 돌아가기"));
  }
  $("#next").onclick = next;
  $("#prev").onclick = previous;
  $("#terms").onclick = glossary;
  $("#sources").onclick = sources;
  $("#reset").onclick = reset;
  app
    .querySelectorAll("[data-topic]")
    .forEach((el) => (el.onclick = () => draw(+el.dataset.topic, edition, "#" + el.id)));
  app
    .querySelectorAll("[data-ed]")
    .forEach((el) => (el.onclick = () => draw(index, el.dataset.ed, "#" + el.id)));
  turn?.finish(book);
  if (focus) $(focus).focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function route() {
  const i = topics.findIndex((t) => versions.some((v) => location.hash === "#" + t.id + "-" + v));
  draw(i < 0 ? 0 : i, i < 0 ? "6" : location.hash.split("-")[1], null, false, true);
}
window.addEventListener("hashchange", route);
document.addEventListener("keydown", (e) => {
  if (
    e.defaultPrevented ||
    dialog.open ||
    e.altKey ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.target.matches("input") ||
    e.repeat
  )
    return;
  if (e.key === "ArrowRight") {
    e.preventDefault();
    next();
  }
  if (e.key === "ArrowLeft") {
    e.preventDefault();
    previous();
  }
});
route();
