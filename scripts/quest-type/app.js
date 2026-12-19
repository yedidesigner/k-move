import {
  pattern,
  caption,
  prompt,
  poster,
  observe,
  pick,
  specimen,
  face,
  lesson,
  spacing,
  proof,
  passage,
  brief,
} from "./plates.js";
import {
  createInitialAccountState,
  defaultGameSettings,
  recordReadingExposure,
  completeLibraryMission,
} from "../../src/quest/lib/engine";
import { prepareNotebook, notebookProgress } from "../../src/quest/lib/notebook";
import { titles, quiz, copy, sources } from "./content.js";
const mission = __MISSION__,
  cfg = defaultGameSettings(),
  key = "guide:" + mission.contentKey,
  required = cfg.resource_read_seconds;
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)],
  app = $("#app"),
  dialog = $("dialog");
let volatile = false,
  account = 0,
  model,
  composing = false;
const storage = () => "quest:isolated:15:a06:v2:" + account;
const fresh = () => ({
  p: 0,
  mark: null,
  choice: null,
  weight: 450,
  glyph: null,
  space: 0,
  leading: 135,
  line: 0,
  text: "",
  width: 100,
  lh: 120,
  track: 0,
  lab: false,
  visited: [0],
  q: 0,
  miss: 0,
  answers: [],
  engine: createInitialAccountState("type-test-" + account, "가상 독자"),
});
function read() {
  try {
    return JSON.parse(localStorage.getItem(storage())) || fresh();
  } catch {
    volatile = true;
    return fresh();
  }
}
let s = read();
function save() {
  try {
    localStorage.setItem(storage(), JSON.stringify(s));
  } catch {
    volatile = true;
    if ($("#notice")) $("#notice").textContent = "저장 공간이 없어 이 창에서만 진행됩니다.";
  }
}
const seconds = () => s.engine.readingProgress[key]?.activeSeconds || 0;

const button = (id, label, cl = "", lock = false) =>
  '<button id="' +
  id +
  '" class="' +
  cl +
  '" ' +
  (lock ? "disabled" : "") +
  ">" +
  label +
  "</button>";
const opts = (items, active = -1, cls = "choice") =>
  items
    .map(
      (v, i) =>
        '<button class="' +
        cls +
        '" data-opt="' +
        i +
        '" aria-pressed="' +
        (active === i) +
        '">' +
        v +
        "</button>",
    )
    .join("");
const range = (id, text, a, b, v, step = 1) =>
  "<label>" +
  text +
  '<output id="' +
  id +
  'Val"></output><input type="range" id="' +
  id +
  '" min="' +
  a +
  '" max="' +
  b +
  '" step="' +
  step +
  '" value="' +
  v +
  '"></label>';
const feedback = (v = "", bad = false) =>
  '<div id="feedback" aria-live="polite" class="feedback ' +
  (bad ? "bad" : "") +
  '" ' +
  (v ? "" : "hidden") +
  ">" +
  v +
  "</div>";
function tell(t, bad = false) {
  const el = $("#feedback");
  el.textContent = t;
  el.hidden = false;
  el.className = "feedback " + (bad ? "bad" : "");
}
const ref =
  "<details><summary>참고 자료</summary><ul>" +
  sources.map((x) => "<li>" + x + "</li>").join("") +
  "</ul></details>";
function pages() {
  switch (s.p) {
    case 0:
      return [
        prompt("전시 날짜를 찾아보세요", "날짜가 먼저 눈에 들어온 초대장을 눌러 보세요.") +
          `<div class="pair posters">${opts([poster(0), poster(1)], s.choice, "plate")}</div>` +
          `<div class="underPoster">${button("enlarge", "확대 비교")}<small>정답은 없어요. 먼저 읽은 정보를 떠올려 보세요.</small></div>` +
          feedback(observe[s.choice]),
        lesson(
          "글자를 읽는 눈",
          `<p>전시를 처음 알리는 포스터라면 제목을, 이미 예약한 사람에게 보낼 초대장이라면 일정을 먼저 보여 주고 싶을 거예요.</p>
 <h3>무엇이 먼저 읽히나요?</h3><p>제목과 날짜처럼 역할이 다른 정보에 눈에 띄는 정도의 차이를 두는 것을 <strong>시각적 위계</strong>라고 합니다.</p>
 <p id="reveal" ${s.choice === null ? "hidden" : ""}>두 장에서 바뀐 것은 날짜 크기뿐입니다. B의 글자 크기는 A의 <strong>1.5배</strong>입니다. 위치와 색, 굵기를 고정해 크기의 영향만 비교했어요.</p>`,
          "실제 사례　/　GOV.UK",
          '<div class="scaleDemo"><b>48</b> 큰 제목 <b>19</b> 본문</div>영국 정부 디자인 시스템에서 큰 화면의 최상위 제목은 48px, 본문은 19px에 해당합니다.',
        ),
      ];
    case 1:
      return [
        prompt("숫자 8의 안쪽을 보세요", "굵기를 바꾸면서 위아래 두 공간을 비교해 보세요.") +
          `<div class="typeBoard"><div class="sampleLabel">PRETENDARD VARIABLE</div><div id="sample">봄 Aa <span>8</span></div><div id="weightLine">성수 전시실　Studio 08</div></div>` +
          range("weight", "굵기 · wght", 100, 900, s.weight, 25) +
          '<div class="presets">' +
          [300, 450, 700, 900]
            .map((v) => `<button data-weight="${v}" style="font-weight:${v}">${v}</button>`)
            .join("") +
          "</div><small>큰 8에서 찾은 변화가 작은 08에서도 보이나요?</small>",
        lesson(
          "서체 하나, 여러 굵기",
          `<p><strong>서체</strong>는 글자의 생김새를 결정하는 디자인입니다. 획의 끝, 곡선과 비례가 여러 글자에 걸쳐 반복되죠.</p><p><strong>폰트</strong>는 그 디자인을 쓸 수 있도록 구현한 것입니다. 디지털 폰트 파일에는 글자 모양과 간격 정보 등이 들어 있습니다.</p><h3>한 파일로 어떻게 바꿀까요?</h3><p>이 페이지의 가변 폰트에는 굵기 축이 있습니다. 값을 높이면 획이 두꺼워지고 8 안쪽의 빈 곳인 <strong>속공간</strong>은 좁아집니다.</p>`,
          "작은 화면에서 확인하기",
          "예매 번호 08과 88을 같은 크기로 놓고 구분해 보세요. 제목에서 잘 보이는 굵기도 작은 숫자에서는 다시 확인해야 합니다.",
        ),
      ];
    case 2:
      return [
        prompt("세로획 끝에 발이 있나요?", "양끝이 옆으로 뻗은 글자를 누르세요.") +
          `<div id="glyphs" class="pair ${s.glyph === null ? "" : "marked"}">${opts([face(0), face(1)], s.glyph, "plate")}</div>` +
          feedback(s.glyph === null ? "" : pick(s.glyph), s.glyph === 0) +
          `<div class="presets letters">${["H", "I"].map((c) => `<button data-letter="${c}" aria-pressed="${c === "H"}">${c} 비교</button>`).join("")}<button id="zoom" aria-pressed="false">획 끝 확대</button></div><small id="fontNames" ${s.glyph === 1 ? "" : "hidden"}>A　Pretendard Bold　 /　B　DejaVu Serif Bold</small>`,
        lesson(
          "획 끝이 남기는 단서",
          `<p>대문자 H의 두 기둥을 따라가 보세요. 기둥의 끝에 덧붙은 짧은 획을 <strong>세리프</strong>라고 합니다. 두 기둥을 잇는 가운데 가로획은 세리프가 아닙니다.</p>
 <h3>다른 글자에 적용해 보기</h3><p>표본을 I로 바꿔 보세요. 가로획이 가운데에 없으니 끝 모양에만 집중할 수 있어요. 실제 서체를 분류할 때는 I 한 글자만으로 판단하기 어렵습니다.</p>`,
          "확인할 점",
          "세리프가 두꺼운 판처럼 보이는 종류를 슬랩 세리프라고 해요. 세리프가 없는 계열은 산세리프입니다. 두 표본은 실제 서체의 대문자 높이를 맞춘 것으로 글자 폭과 획 굵기도 다릅니다.",
        ),
      ];
    case 3:
      return [
        prompt("V 오른쪽도 달라졌나요?", "간격을 움직여 두 번째 틈이 변하는 줄을 찾아보세요.") +
          `<div class="pairsBoard"><div><b>01　첫 번째 틈</b><div class="av" id="kern">A<span>V</span>A</div></div><div><b>02　두 틈 모두</b><div class="av" id="tracking">A<span>V</span>A</div></div></div>` +
          range("space", "기본 간격에서 변화", -9, 9, s.space) +
          '<div class="readout" id="meter"></div><small>자동 커닝을 끄고 간격 차이를 재현한 표본입니다.</small>',
        lesson(
          "한 쌍인가요, 한 줄인가요?",
          `<p>A와 V가 만나면 사선 사이로 빈 곳이 생깁니다. 글자의 바깥 경계만 재면 이 공간이 눈에 얼마나 넓어 보이는지 놓치기 쉽습니다.</p>
 <h3>01　커닝 <small>Kerning</small></h3><p>특정 글자 쌍의 간격을 조절합니다. 첫 A와 V를 붙여도 그다음 V와 A 사이의 간격은 유지됩니다.</p>
 <h3>02　자간 <small>Tracking</small></h3><p>선택한 범위의 간격을 일괄 조절합니다. 같은 값만큼 더해도 글자의 모양에 따라 틈은 다르게 보일 수 있어요.</p>`,
          "편집 순서",
          "제목 전체의 밀도를 먼저 맞추고, 유독 넓거나 좁아 보이는 글자 쌍을 마지막에 다듬어 보세요.",
        ),
      ];
    case 4:
      return [
        prompt("둘째 줄의 첫 단어를 보세요", "줄 높이를 바꿔도 첫 단어가 그대로인지 확인하세요.") +
          `<div class="sheetMeta"><b>16 px　/　본문</b>${button("grid", "줄 경계 숨기기")}</div><div id="lines" class="gridlines">${passage}</div>` +
          range("leading", "줄 높이", 110, 210, s.leading, 5) +
          '<div class="readout" id="dimension"></div><small>가로선은 각 줄 상자의 아래 경계입니다.</small><p id="timer" class="note"></p>',
        lesson(
          "한 줄에서 다음 줄로",
          `<p>글줄이 길면 다음 줄의 시작점을 찾기 위해 시선이 더 멀리 돌아갑니다. 줄이 너무 붙으면 앞뒤 줄이 섞여 보이고, 너무 떨어지면 한 문단이 낱줄처럼 보이기도 해요.</p>
 <h3>줄 높이는 빈칸의 크기일까요?</h3><p>웹의 <strong>line-height</strong>는 한 줄이 차지하는 높이를 정합니다. 이 표본에서 16px에 1.5를 곱하면 24px입니다. 여기에는 글자도 들어갑니다.</p>
 <p>이처럼 글꼴과 크기가 일정하면 이웃한 두 줄의 기준선 간격도 줄 높이와 같습니다.</p>`,
          "실제 사례　/　IBM Carbon",
          "같은 14px 글자라도 짧은 설명용 body-compact-01은 줄 높이 18px, 긴 본문용 body-01은 20px입니다. 문장의 길이와 쓰임에 따라 값을 달리합니다.",
        ) + ref,
      ];
    case 5:
      return [
        prompt(
          "어디를 조절할까요?",
          s.line ? "AV 한 쌍만 좁힌 결과를 비교하세요." : "제목 전체를 넓힌 결과를 비교하세요.",
        ) +
          `<div class="pairsBoard"><div><b>조정 전</b>${spacing(false)}</div><div><b>조정 후　·　${s.line ? "첫 두 글자" : "세 글자 전체"}</b>${spacing(s.line, s.line ? -7 : 6)}</div></div>` +
          "<small>바꾼 범위를 기억하며 문장을 따라 써 보세요.</small>",
        `<h2>따라쓰기　${s.line + 1} / 2</h2><div class="line" id="prompt"></div><label>직접 쓰기<input type="text" autocomplete="off" spellcheck="false" maxlength="95" id="typing" placeholder="이곳에 입력하세요"></label>${feedback()}${caption("입력 안내", "띄어쓰기는 자유롭습니다. 마침표까지 입력하세요. 타자 속도는 채점하지 않습니다.")}`,
      ];
    case 6:
      return [
        prompt("전시실 입장 안내", "편집한 문단과 원본의 마지막 줄을 비교해 보세요.") +
          `<div class="paper"><b>STUDIO 03　/　관람 안내</b><div class="sample" id="lab">${brief}</div><small>성수 전시실　·　10.18 — 11.02</small></div>${button("original", "원본 비교")}<p id="lineCount" class="note" aria-live="polite"></p>`,
        `<h2>안내문을 편집해 보세요</h2><p>본문 폭은 원래의 <strong>80%</strong>, 자간은 <strong>0px</strong>, 줄 높이는 <strong>26px</strong>로 맞춰 보세요.</p>${range("width", "본문 폭", 65, 100, s.width, 5)}${range("track", "자간", -1, 2, s.track, 0.25)}${range("lh", "줄 높이", 110, 210, s.lh, 2.5)}<div class="row">${button("check", "시안 확인", "primary")}</div>${feedback(s.lab ? "조건에 맞게 편집했어요. 원본과 줄 수를 비교하세요." : "")}<p class="note">글자 크기는 16px입니다. 위 수치는 이번 과제의 조건이며 다른 문단에서는 알맞은 값을 새로 찾아야 합니다.</p>`,
      ];
    case 7: {
      const q = quiz[s.q];
      return [
        prompt("디자이너의 선택", "전시팀의 수정 요청　" + (s.q + 1) + " / 3") +
          proof(s.q) +
          "<h3>" +
          q[0] +
          "</h3>",
        "<h2>어떻게 답할까요?</h2>" +
          opts(q[1], s.answers[s.q]) +
          feedback(q[3][s.answers[s.q]], s.answers[s.q] !== q[2]),
      ];
    }
    case 8:
      return [
        `<div class="cover"><small>A06　 /　 TYPOGRAPHY</small><i>Aa</i>${pattern}글자를 읽는 눈</div><p class="note">` +
          mission.title +
          "</p>" +
          ref,
        '<h1>책장에 꽂았어요</h1><p>획 끝을 구분하고 글자 쌍에서 문단까지 조절해 봤습니다. 내 포트폴리오에서 제목 하나를 골라 간격을 조정하기 전에 먼저 문제의 범위를 짚어 보세요.</p><div class="block"><strong>소장 ' +
          s.engine.booksCount +
          "권　·　누적 " +
          s.engine.pointsBalance +
          "P</strong><p>독서 " +
          seconds() +
          "초　·　응용 3문제 해결<br>다시 시도한 횟수 " +
          s.miss +
          "회</p><small>복습할 때는 같은 보상이 중복되지 않습니다.</small></div>" +
          button("again", "처음부터 복습"),
      ];
  }
}
function missing() {
  if (s.choice === null) return "두 장의 초대장";
  if (!s.visited.includes(1)) return titles[1];
  if (s.glyph !== 1) return titles[2];
  if (!s.visited.includes(3)) return titles[3];
  return "";
}
function allowed() {
  return [
    s.choice !== null,
    true,
    s.glyph === 1,
    true,
    seconds() >= required && !missing(),
    notebookProgress(prepareNotebook(copy[s.line]), s.text, composing).matched,
    s.lab,
    s.answers[s.q] === quiz[s.q][2],
    false,
  ][s.p];
}
function sync() {
  if ($("#next")) $("#next").disabled = !allowed();
  if ($("#timer"))
    $("#timer").textContent = missing()
      ? "목차에서 ‘" + missing() + "’ 장을 열어 활동을 마쳐 주세요."
      : seconds() < required
        ? "독서 미션까지 " +
          (required - seconds()) +
          "초 남았어요. 앞 장을 다시 읽어도 시간이 쌓여요."
        : "독서 시간을 채웠습니다. 따라쓰기로 넘어가세요.";
  if ($("#clock"))
    $("#clock").textContent = "독서 " + Math.min(seconds(), required) + " / " + required + "초";
}
function go(p) {
  const back = p < s.p;
  s.p = p;
  if (!s.visited.includes(p)) s.visited.push(p);
  save();
  render(back ? "prev" : "next");
  window.scrollTo(0, 0);
  $("main")?.focus({ preventScroll: true });
}
function finish() {
  if (
    !s.lab ||
    !quiz.every((q, i) => s.answers[i] === q[2]) ||
    missing() ||
    s.line !== 1 ||
    !notebookProgress(prepareNotebook(copy[1]), s.text, false).matched
  )
    return;
  const r = completeLibraryMission(s.engine, cfg, {
    ...mission,
    copiedSentence: copy.join(" "),
    quizPassed: true,
    nowIso: new Date().toISOString(),
  });
  if (!r.granted && !r.duplicate) return tell(r.error, true);
  s.engine = r.state;
  go(8);
}
function next() {
  if (!allowed()) return;
  if (s.p === 5 && s.line === 0) {
    s.line = 1;
    s.text = "";
    go(5);
    $("#typing").focus();
    return;
  }
  if (s.p === 7) {
    if (s.q === 2) return finish();
    s.q++;
    return go(7);
  }
  go(s.p + 1);
}
function bind(id, fn) {
  if ($("#" + id)) $("#" + id).onclick = fn;
}
function slide(id, action) {
  const input = $("#" + id);
  if (!input) return;
  const apply = () => {
    $("#" + id + "Val").textContent = action(s[id]);
  };
  input.oninput = () => {
    s[id] = +input.value;
    if (s.p === 6) {
      s.lab = false;
      $("#feedback").hidden = true;
      sync();
    }
    apply();
    save();
  };
  apply();
}
function type() {
  const v = notebookProgress(model, s.text, composing);
  $("#prompt").innerHTML = "<span>" + v.before + "</span><mark>" + v.current + "</mark>" + v.after;
  tell(
    v.matched
      ? "잘 썼어요. 다음으로 넘어가세요."
      : v.hasError
        ? v.extra
          ? "마지막에 더 입력한 글자를 지워 주세요."
          : "표시된 글자부터 다시 확인해 보세요."
        : "입력한 글자 " + v.correct + " / " + v.total,
    v.hasError,
  );
  sync();
  if (!composing) save();
}
function menu() {
  dialog.innerHTML =
    '<div class="row"><h2>나의 독서 기록</h2>' +
    button("close", "닫기") +
    "</div><p>가상 독자 " +
    (account + 1) +
    "　·　" +
    s.engine.booksCount +
    "권　·　" +
    s.engine.pointsBalance +
    "P</p><p>현재 브라우저에만 저장됩니다. 독자를 바꾸면 다른 가상 기록으로 전환됩니다.</p>" +
    button("swap", "가상 독자 " + (account ? 1 : 2) + "로 전환") +
    "<h3>목차</h3>" +
    titles
      .map((t, i) =>
        button(
          "j" + i,
          i + 1 + "　" + t + (s.mark === i ? "　◆" : ""),
          "choice",
          i > Math.max(4, s.p),
        ),
      )
      .join("") +
    ref;
  dialog.showModal();
  bind("close", () => dialog.close());
  bind("swap", () => {
    dialog.close();
    account = 1 - account;
    s = read();
    go(s.p);
  });
  titles.forEach((_, i) =>
    bind("j" + i, () => {
      dialog.close();
      go(i);
    }),
  );
}
let stopMeasure;
function render(anim = "") {
  stopMeasure?.();
  composing = false;
  const p = s.p,
    parts = pages(),
    label =
      p === 4
        ? "따라쓰기"
        : p === 5
          ? s.line
            ? "편집 실습"
            : "다음 문장"
          : p === 6
            ? "적용 퀴즈"
            : p === 7
              ? s.q === 2
                ? "내 책장에 담기"
                : "다음 의뢰"
              : "다음 장";
  app.innerHTML =
    '<header><div class="brand"><img alt="" src="OWL_IMAGE"><b>마을 도서관</b></div><div class="row">' +
    button("bookmark", s.mark === p ? "◆ 책갈피 해제" : "◇ 책갈피") +
    button("menu", "목차 · 기록") +
    '</div></header><div class="meta"><strong>A06　타이포그래피</strong><div class="bar">' +
    titles.map((_, i) => '<i class="' + (i <= p ? "on" : "") + '"></i>').join("") +
    '</div><span id="clock"></span></div><main>' +
    parts
      .map(
        (x, i) =>
          '<section data-num="' +
          (p * 2 + i + 1) +
          '" class="' +
          ((anim === "prev" ? !i : i) ? anim : "") +
          '"><div class="k">' +
          (i
            ? [
                "Observation",
                "Variable font",
                "Letterform",
                "Spacing",
                "Line height",
                "Notebook",
                "Type lab",
                "Decision",
                "Collection",
              ][p]
            : "0" + (p + 1) + "　/　" + titles[p]) +
          "</div>" +
          x +
          "</section>",
      )
      .join("") +
    "</main><footer>" +
    button("prev", "← 이전", "", !p) +
    "<small>" +
    (p + 1) +
    " / 9</small>" +
    (p === 8 ? "" : button("next", label + " →", "primary")) +
    '</footer><div class="note" id="notice">' +
    (volatile
      ? "저장 불가 · 현재 창에서만 진행"
      : "개발 체험　·　가상 독자 " + (account + 1) + "　·　이 브라우저에만 저장") +
    "</div>";
  $("main").dataset.page = p;
  $("main").tabIndex = -1;
  bind("enlarge", () => {
    let i = s.choice ?? 0;
    dialog.innerHTML = `<div class="row"><b>초대장 확대 비교</b>${button("close", "닫기")}</div><div class="magnify"></div><div class="presets">${button("showA", "A 보기")}${button("showB", "B 보기")}</div>${button("choose", "이 초대장 선택", "choice primary")}`;
    const display = (n) => {
      i = n;
      const el = $(".magnify");
      el.innerHTML = poster(i);
      el.dataset.which = i;
      $("#showA").setAttribute("aria-pressed", i === 0);
      $("#showB").setAttribute("aria-pressed", i === 1);
      $("#choose").textContent = (i ? "B" : "A") + " 선택하기";
    };
    display(i);
    bind("close", () => dialog.close());
    bind("showA", () => display(0));
    bind("showB", () => display(1));
    bind("choose", () => {
      dialog.close();
      all("main [data-opt]")[i].click();
    });
    dialog.showModal();
  });
  if (p === 0 && s.choice !== null) $(".posters").classList.add("compared");
  all("[data-weight]").forEach(
    (b) =>
      (b.onclick = () => {
        $("#weight").value = b.dataset.weight;
        $("#weight").dispatchEvent(new Event("input"));
      }),
  );
  if (p === 2) {
    let letter = "H",
      zoom = false;
    const refresh = () => {
      for (let i = 0; i < 2; i++) {
        const el = $("#glyph" + i);
        el.innerHTML = specimen(i, letter);
        if (zoom)
          el.firstChild.setAttribute(
            "viewBox",
            letter === "I" ? "51 92 98 72" : i ? "20 92 85 72" : "17 92 85 72",
          );
      }
      $("#zoom").setAttribute("aria-pressed", zoom);
      $("#zoom").textContent = zoom ? "전체 보기" : "획 끝 확대";
      all("[data-letter]").forEach((b) =>
        b.setAttribute("aria-pressed", letter === b.dataset.letter),
      );
    };
    all("[data-letter]").forEach(
      (b) =>
        (b.onclick = () => {
          letter = b.dataset.letter;
          refresh();
        }),
    );
    bind("zoom", () => {
      zoom = !zoom;
      refresh();
    });
  }
  bind("grid", () => {
    $("#grid").textContent = $("#lines").classList.toggle("plain")
      ? "줄 경계 표시"
      : "줄 경계 숨기기";
  });

  bind("next", next);
  bind("prev", () => go(p - 1));
  bind("menu", menu);
  bind("bookmark", () => {
    s.mark = s.mark === p ? null : p;
    save();
    $("#bookmark").textContent = s.mark === p ? "◆ 책갈피 해제" : "◇ 책갈피";
  });
  bind("again", () => {
    const { engine, mark } = s;
    s = { ...fresh(), engine, mark };
    go(0);
  });
  all("[data-opt]").forEach(
    (el, i) =>
      (el.onclick = () => {
        all("[data-opt]").forEach((x) => x.setAttribute("aria-pressed", String(x === el)));
        if (p === 0) {
          s.choice = i;
          tell(observe[i]);
          $("#reveal").hidden = false;
          $(".posters").classList.add("compared");
        }
        if (p === 2) {
          s.glyph = i;
          tell(pick(i), !i);
          $("#glyphs").classList.add("marked");
          $("#fontNames").hidden = i !== 1;
        }
        if (p === 7) {
          s.answers[s.q] = i;
          const wrong = i !== quiz[s.q][2];
          if (wrong) s.miss++;
          tell(quiz[s.q][3][i], wrong);
        }
        save();
        sync();
      }),
  );
  slide("weight", (v) => {
    all("[data-weight]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.weight === v));
    $("#sample").style.fontWeight = $("#weightLine").style.fontWeight = v;
    return v;
  });
  slide("space", (v) => {
    $("#kern span").style.marginLeft = $("#tracking").style.letterSpacing = v + "px";
    $("#meter").textContent = `두 번째 틈의 변화　 01　0px　 /　 02　${v > 0 ? "+" : ""}${v}px`;
    return v + "px";
  });
  slide("leading", (v) => {
    $("#lines").style.setProperty("--lh", v * 0.16 + "px");
    $("#dimension").textContent = `한 줄　16px × ${v / 100} = ${Number((v * 0.16).toFixed(1))}px`;
    return v + "%";
  });
  if (p === 5) {
    model = prepareNotebook(copy[s.line]);
    const input = $("#typing");
    input.value = s.text;
    input.oncompositionstart = () => {
      composing = true;
      sync();
    };
    input.oncompositionend = () => {
      composing = false;
      s.text = input.value;
      type();
    };
    input.oninput = () => {
      s.text = input.value;
      type();
    };
    input.onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing && !composing && allowed()) next();
    };
    type();
  }
  if (p === 6) {
    for (const name of ["width", "track", "lh"]) {
      const input = $("#" + name);
      const wrap = document.createElement("div");
      wrap.className = "adjust";
      const label = input.parentElement;
      label.htmlFor = name;
      label.after(wrap);
      for (const dir of [-1, 1]) {
        const change = document.createElement("button");
        change.textContent = dir < 0 ? "−" : "+";
        change.setAttribute(
          "aria-label",
          label.firstChild.textContent + (dir < 0 ? " 줄이기" : " 늘리기"),
        );
        change.onclick = () => {
          input.stepUp(dir);
          input.dispatchEvent(new Event("input"));
        };
        wrap.append(change);
        if (dir < 0) wrap.append(input);
      }
    }
    const compare = document.createElement("div");
    compare.id = "compare";
    $(".paper").before(compare);
    let original = false;
    function update() {
      const el = $("#lab");
      compare.textContent = original
        ? "원본　·　폭 100% / 자간 0 / 줄 높이 19.2px"
        : `내 시안　·　폭 ${s.width}% / 자간 ${s.track}px / 줄 높이 ${Number((s.lh * 0.16).toFixed(1))}px`;
      el.style.width = (original ? 100 : s.width) + "%";
      el.style.letterSpacing = (original ? 0 : s.track) + "px";
      el.style.lineHeight = (original ? 120 : s.lh) / 100;
    }
    const measure = new ResizeObserver(() => {
      if (!$("#lab")) return;
      const el = $("#lab");
      $("#lineCount").textContent =
        `현재 ${Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))}줄　·　본문 너비 ${Math.round(el.getBoundingClientRect().width)}px`;
    });
    measure.observe($("#lab"));
    stopMeasure = () => measure.disconnect();
    for (const id of ["width", "track", "lh"])
      slide(id, (v) => {
        original = false;
        $("#original").textContent = "원본 비교";
        update();
        return id === "width"
          ? v + "%"
          : id === "track"
            ? v + "px"
            : Number((v * 0.16).toFixed(1)) + "px";
      });
    bind("original", () => {
      original = !original;
      update();
      $("#original").textContent = original ? "내 시안 보기" : "원본 비교";
    });
    bind("check", () => {
      original = false;
      update();
      $("#original").textContent = "원본 비교";
      const errors = [
        s.width !== 80 ? "폭을 80%로" : "",
        s.track !== 0 ? "자간을 0px로" : "",
        s.lh !== 162.5 ? "줄 높이를 26px로" : "",
      ].filter(Boolean);
      s.lab = !errors.length;
      tell(
        s.lab
          ? "조건을 모두 맞췄어요. 원본과 번갈아 보며 마지막 줄의 길이를 비교해 보세요."
          : errors.join(", ") + " 조절해 보세요.",
        !s.lab,
      );
      sync();
      save();
    });
  }
  sync();
}
setInterval(() => {
  if (document.hidden || dialog.open || s.p > 4 || seconds() >= required) return;
  s.engine = recordReadingExposure(s.engine, {
    ...mission,
    deltaSeconds: 1,
    deviceId: "local",
    nowMs: Date.now(),
  }).state;
  save();
  sync();
}, 1000);
render();
