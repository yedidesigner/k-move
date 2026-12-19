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
const seconds = () => s.engine.readingProgress[key]?.activeSeconds || 0,
  done = () => s.engine.booksCount > 0;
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
const poster = (flat) =>
  '<div class="poster ' +
  (flat ? "flat" : "") +
  '"><small>STUDIO 03　/　전시</small><div><b>Type</b><em>in Bloom</em></div><span>10. 18 — 11. 02<br>성수 전시실</span></div>';
const glyph = (slab) =>
  '<svg viewBox="0 0 130 124" aria-hidden="true"><path fill="currentColor" d="M20 8h18v108H20zM92 8h18v108H92zM37 54h56v16H37z' +
  (slab ? "M7 8h44v13H7zM79 8h44v13H79zM7 103h44v13H7zM79 103h44v13H79z" : "") +
  '"/></svg>';
const passage =
  "전시장 안쪽에는 활자를 찍는 작은 인쇄기가 있습니다. 종이에 잉크가 스며들면 같은 글자도 조금씩 다른 표정을 짓습니다. 창가에 놓인 돋보기로 그 차이를 찾아보세요.";
const brief =
  "예약한 시간보다 10분 먼저 도착해 주세요. 전시실 입구에서 예약 문자를 보여 주시면 안내 책자를 드립니다. 마지막 입장은 오후 다섯 시입니다.";
const observe = [
  "A에서는 날짜와 전시명이 비슷한 크기예요. 줄을 차례로 훑을 때 위치를 예측하기 쉽죠.",
  "B에서는 큰 전시명과 아래쪽 일정이 분리돼요. 시선이 먼저 머문 곳과 날짜를 찾은 곳이 같았나요?",
];
const pick = (i) =>
  i === 0
    ? "가로획이 세로획과 만나는 가운데를 봤나요? 세로획의 맨 위와 아래를 다시 살펴보세요."
    : "B는 세로획의 양 끝이 양옆으로 튀어나와 있습니다. 여기서는 네모지고 두꺼운 세리프가 단서예요.";
function pages() {
  switch (s.p) {
    case 0:
      return [
        '<h1>글자를 읽는 눈</h1><p>친구가 전시에 가자며 초대장을 보냈습니다. 다음 주말에도 열리는지 확인하려면 어디부터 볼까요?</p><h3>두 시안에서 날짜를 찾아보세요.</h3><p>어느 쪽이 더 빨리 눈에 들어왔나요? 먼저 시선을 끈 요소를 기억해 두세요.</p><div class="row">' +
          opts(["A가 빨랐어요", "B가 빨랐어요"], s.choice, "") +
          "</div>" +
          feedback(observe[s.choice]) +
          '<p class="note">관찰에는 정답이 없습니다. 이 단원에서는 글자의 모양과 간격을 바꿔 읽는 순서를 설계합니다.</p>',
        '<div class="pair">' +
          poster(true) +
          poster(false) +
          '</div><div class="row"><strong>A　같은 크기</strong><strong>B　역할별 크기</strong></div><p>두 장의 문구는 같습니다. B에서는 크기와 서체, 색이 함께 바뀌었어요. 어떤 변화가 영향을 줬는지 알아보려면 다음 장처럼 한 번에 하나씩 바꿔 봅니다.</p>',
      ];
    case 1:
      return [
        "<h1>같은 얼굴,<br>다른 굵기</h1><p><strong>서체</strong>는 글자들의 형태를 하나의 가족으로 묶어 주는 디자인입니다. 둥근 부분의 비례, 획 끝이 잘리는 방향, 반복되는 곡선에 그 특징이 드러납니다.</p><p><strong>폰트</strong>는 그 디자인을 실제로 사용할 수 있게 구현한 것입니다. 디지털 환경에서는 글자 모양과 간격 등의 정보가 담긴 파일을 떠올리면 쉬워요.</p><p>한 서체 가족을 굵기마다 다른 파일로 배포하기도 합니다. 이 책의 예시처럼 가변 폰트 한 파일에서 여러 굵기를 꺼내 쓸 수도 있어요.</p>",
        '<h2>굵기만 바꿔 보세요</h2><div class="block"><div class="big" id="sample">봄 Aa 08</div><div id="weightLine">성수 전시실　Studio 03</div></div>' +
          range("weight", "굵기 축 · wght", 100, 900, s.weight, 25) +
          '<p>숫자 8의 두 빈 공간을 보세요. 획이 굵어지면서 안쪽의 흰 면적은 어떻게 변할까요?</p><p class="note">Pretendard Variable 한 파일로 표시합니다. 제목에 어울리는 굵기를 정한 뒤, 작은 글씨에서도 안쪽 공간이 충분히 열려 있는지 확인하세요.</p>',
      ];
    case 2:
      return [
        '<h1>획은 어디에서<br>끝날까요?</h1><p>대문자 H를 따라 위에서 아래로 내려가 보세요. 획 끝에 붙은 작은 발 같은 마무리를 <strong>세리프</strong>라고 합니다.</p><p>세리프가 두툼한 판처럼 보이는 계열을 슬랩 세리프라고 부릅니다. 산세리프의 ‘산(sans)’은 ‘없이’를 뜻해요. 가운데 가로획은 두 기둥을 연결하는 부분이므로 세리프에 포함되지 않습니다.</p><p class="note">여기서는 특징을 단순화한 두 도형을 봅니다. 실제 서체를 분류할 때는 H 한 글자 외에도 여러 글자의 비례와 획의 굵기 변화를 확인합니다.</p>',
        '<h2>두꺼운 세리프를 찾아보세요</h2><div class="pair">' +
          opts([glyph(false) + "표본 A", glyph(true) + "표본 B"], s.glyph, "spec") +
          "</div>" +
          feedback(s.glyph === null ? "" : pick(s.glyph), s.glyph === 0) +
          '<p class="note">두 표본의 세로획 길이와 굵기는 같습니다. 바뀐 부분은 네 군데입니다.</p>',
      ];
    case 3:
      return [
        "<h1>한 쌍인가요,<br>한 줄인가요?</h1><p>AV처럼 사선이 마주 보면 글자 사이에 흰 쐐기 모양이 생깁니다. 이때 자로 잰 거리와 눈으로 느낀 거리가 다를 수 있어요.</p><h3>커닝 · Kerning</h3><p>특정 글자 쌍 사이의 간격을 조정합니다. AV만 고쳐야 한다면 다른 글자 사이까지 좁힐 필요가 없어요.</p><h3>자간 · Tracking</h3><p>선택한 범위의 글자 사이에 간격을 일괄적으로 더하거나 뺍니다. 여러 글자가 모인 제목의 전체 밀도를 조정할 때 사용합니다.</p>",
        '<h2>AV와 VA를 비교해 보세요</h2><div class="block"><small>한 쌍만 조절</small><div class="av">A<span id="kern">V</span>A</div><small>전체 범위 조절</small><div class="av" id="tracking">AVA</div></div>' +
          range("space", "간격 변화", -9, 9, s.space) +
          "<p>위에서는 첫 A와 V의 간격만 바뀌고, 아래에서는 두 틈이 함께 바뀝니다. 간격을 줄이다 획끼리 닿으면 조금씩 되돌려 보세요.</p><small>비교를 위해 글꼴의 자동 커닝을 끈 예시입니다.</small>",
      ];
    case 4:
      return [
        "<h1>다음 줄의 시작을<br>놓치지 않으려면</h1><p>글줄이 길어지면 시선은 다음 줄을 찾기 위해 더 멀리 돌아갑니다. 줄 사이가 너무 좁으면 옆줄과 섞여 보이고 너무 넓으면 문장이 낱줄처럼 흩어져 보여요.</p><p>편집에서는 인접한 줄의 <strong>기준선 사이 거리</strong>를 살핍니다. 웹에서는 줄 상자의 높이를 <strong>line-height</strong>로 조절해요. 같은 크기와 글꼴로만 채운 이 예시에서는 두 값이 일치합니다.</p><p>글자 크기가 16px이고 줄 높이 배수가 1.5라면 한 줄은 24px입니다. 글줄 사이에 24px의 빈칸이 생긴다는 의미로 읽으면 안 됩니다.</p>" +
          ref,
        '<h2>한 문단을 두 번 읽어보세요</h2><div id="lines" class="gridlines">' +
          passage +
          "</div>" +
          range("leading", "줄 높이", 110, 210, s.leading, 5) +
          '<small>가로선은 줄 상자의 아래 경계입니다.</small><p>슬라이더를 움직여 첫 문장 끝에서 다음 줄로 시선을 옮겨 보세요. 줄 높이가 변해도 한 줄에 들어가는 글자 수는 같습니다.</p><p class="note" id="timer"></p>',
      ];
    case 5:
      return [
        '<h1>어디를 조절할까요?</h1><p>전시 제목 전체가 빽빽할 때와 AV 사이만 어색할 때, 손볼 범위를 구분해 봅니다.</p><div class="block"><div class="av" style="letter-spacing:' +
          (s.line === 0 ? "6" : "0") +
          'px">A<span style="margin-left:' +
          (s.line === 1 ? "-7" : "0") +
          'px">V</span>A</div><strong>' +
          (s.line === 0 ? "세 글자 전체" : "첫 두 글자 사이") +
          "</strong></div><p>문장을 읽고 강조된 예문을 따라 써 보세요. 띄어쓰기는 자유롭습니다. 속도는 점수에 반영되지 않아요.</p>",
        "<h2>핵심 문장　" +
          (s.line + 1) +
          ' / 2</h2><div class="line" id="prompt"></div><label>직접 쓰기<input type="text" autocomplete="off" spellcheck="false" maxlength="95" id="typing" placeholder="이곳에 입력하세요"></label>' +
          feedback() +
          '<p class="note">한글을 조합하는 동안은 오답으로 처리하지 않습니다.</p>',
      ];
    case 6:
      return [
        '<h1>전시 안내문을<br>다듬어 보세요</h1><p>편집자가 시안 두 개를 요청했습니다. 먼저 폭을 좁혀 줄바꿈을 확인하고, 자간을 움직여 문단의 밀도가 어떻게 달라지는지 살펴보세요.</p><h3>제출할 시안의 조건</h3><p>글자 크기 16px, 본문 폭은 원래의 80%, 자간은 기본값, 줄 높이는 26px로 맞춥니다.</p><p class="note">이 수치는 두 시안을 비교하는 실험 조건입니다. 모든 문단에 적용할 권장값은 아닙니다.</p>' +
          feedback(
            s.lab ? "조건에 맞게 편집했습니다. 폭이 줄자 어느 단어가 다음 줄로 넘어갔나요?" : "",
          ),
        '<h2>전시실 입장 안내</h2><div class="sample" id="lab">' +
          brief +
          "</div>" +
          range("width", "본문 폭", 65, 100, s.width, 5) +
          range("track", "자간", -1, 2, s.track, 0.25) +
          range("lh", "줄 높이", 110, 210, s.lh, 2.5) +
          '<div class="row">' +
          button("original", "원본 비교") +
          button("check", "시안 확인", "primary") +
          "</div>",
      ];
    case 7: {
      const q = quiz[s.q];
      return [
        '<h1>디자이너의 선택</h1><p>전시를 준비하는 동안 세 가지 수정 요청이 왔습니다. 문제의 범위를 먼저 찾고 그에 맞는 작업을 골라보세요.</p><div class="block"><strong>의뢰 ' +
          (s.q + 1) +
          " / 3</strong><h3>" +
          q[0] +
          "</h3></div>",
        "<h2>어떻게 수정할까요?</h2>" +
          opts(q[1], s.answers[s.q]) +
          feedback(q[3][s.answers[s.q]], s.answers[s.q] !== q[2]),
      ];
    }
    case 8:
      return [
        '<div class="cover"><small style="color:inherit">A06　 typography</small><i>Aa</i>글자를 읽는 눈</div><p class="note">' +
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
  $("h1")?.focus({ preventScroll: true });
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
function render(anim = "") {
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
  if ($("h1")) $("h1").tabIndex = -1;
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
        }
        if (p === 2) {
          s.glyph = i;
          tell(pick(i), !i);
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
    $("#sample").style.fontWeight = $("#weightLine").style.fontWeight = v;
    return v;
  });
  slide("space", (v) => {
    $("#kern").style.marginLeft = $("#tracking").style.letterSpacing = v + "px";
    return v + "px";
  });
  slide("leading", (v) => {
    $("#lines").style.setProperty("--lh", v * 0.16 + "px");
    return v / 100 + " × 16 = " + Number((v * 0.16).toFixed(1)) + "px";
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
    $("#check").parentNode.after($("#feedback"));
    const compare = document.createElement("div");
    compare.id = "compare";
    $("#lab").before(compare);
    let original = false;
    function update() {
      const el = $("#lab");
      compare.textContent = original
        ? "원본　·　폭 100% / 자간 0 / 줄 높이 19.2px"
        : "내 시안　·　목표 80% / 0px / 26px";
      el.style.width = (original ? 100 : s.width) + "%";
      el.style.letterSpacing = (original ? 0 : s.track) + "px";
      el.style.lineHeight = (original ? 120 : s.lh) / 100;
    }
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
