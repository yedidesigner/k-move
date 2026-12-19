import { activityDone } from "./guidance.js";
import counters from "./counters.json";
import { terms, chapters, link } from "./content.js";
import outlines from "./outlines.json";

export const caption = (label, txt) =>
  `<aside class="field"><b>${label}</b><div>${txt}</div></aside>`;
export const prompt = (title, action) => `<h1>${title}</h1><p class="action">${action}</p>`;
export const observe = [
  "A에서 먼저 찾았군요. 제목을 건너뛰고 아래쪽에서 날짜를 찾았나요?",
  "B에서 먼저 찾았군요. 숫자가 처음부터 눈에 띄었나요, 아니면 꽃을 먼저 봤나요?",
];
export const pick = (i, done) =>
  i === 0
    ? "A는 획 끝이 곧게 잘린 산세리프예요. " +
      (done
        ? "두 글자의 아래쪽 끝을 비교해 보세요."
        : "양옆으로 짧은 획이 뻗은 글자를 다시 골라 보세요.")
    : "B의 세로획 끝에서 양옆으로 뻗은 짧은 부분이 세리프예요.";
export function specimen(i, ch = "H") {
  const [[x, , right, h], d] = outlines[i][ch];
  const scale = 122 / h,
    offset = 100 - ((x + right) * scale) / 2;
  const marks = [x, right]
    .flatMap((l) =>
      [0, 1].map((top) => `<circle cx="${offset + l * scale}" cy="${top ? 26 : 148}" r="10" />`),
    )
    .join("");
  return `<svg viewBox="0 0 200 174" role="img" aria-label="대문자 ${ch}의 ${i ? "가로로 뻗은" : "곧게 잘린"} 획 끝"><path d="M8 26H192 M8 148H192" stroke="#b7b5a7" stroke-dasharray="3 3"/><path transform="translate(${offset} 148) scale(${scale} ${-scale})" fill="#213f36" d="${d}"/><g class="focusRing" stroke="#b84526" fill="#ffac542b" stroke-width="1.6">${marks}</g></svg>`;
}
export function spacing(pair, value = 0) {
  return `<div class="av" style="letter-spacing:${pair ? 0 : value}px">A<span style="margin-left:${pair ? value : 0}px">V</span>A</div>`;
}
export const passage =
  "작은 인쇄실 문을 열자 잉크 냄새가 났습니다. 창가에 나란히 놓인 두 장의 초대장에는 같은 글자가 찍혀 있었습니다. 종이에 번진 획의 끝을 돋보기로 살펴보니 작은 차이가 보였습니다.";
export const poster = (i) =>
  `<span class="poster ${i ? "large" : ""}"><span class="imprint">STUDIO 03 <span>SEOUL　/　전시</span></span><span class="display">Type <i>in Bloom</i></span><span class="when">10.18 — 11.02</span><span class="venue">성수 전시실　·　11–18시</span></span><span class="pick">${i ? "B" : "A"} <span>선택</span></span>`;
export const button = (id, label, cl = "", lock = false) =>
  `<button id="${id}" class="${cl}" ${lock ? "disabled" : ""}>${label}</button>`;
export const range = (id, text, a, b, v, step = 1) =>
  `<label for="${id}">${text}<output id="${id}Val"></output></label><div class="adjust"><button aria-label="${text} 줄이기" id="${id}Less">−</button><input type="range" id="${id}" min="${a}" max="${b}" step="${step}" value="${v}"><button aria-label="${text} 늘리기" id="${id}More">+</button></div>`;
export function counter(ch, show) {
  const [[l, , r], d] = counters[0][ch],
    holes =
      ch === "P"
        ? "M423 714H" + d.split("318V714H")[1].split("V0")[0] + "Z"
        : d.slice(d.indexOf("Z") + 1);
  return `<svg viewBox="0 0 1800 1800" role="img" aria-label="${ch}${show ? "의 속공간 " + (ch === "8" || ch === "B" ? "두" : "한") + " 곳 표시" : ""}"><g transform="translate(${900 - (l + r) / 2} 1624) scale(1 -1)"><path fill="#203b33" d="${d}"/>${show ? `<path fill="#ffaf76" d="${holes}"/>` : ""}</g></svg>`;
}
export const presets = (id, value) =>
  `<div class="presets">${[120, 150, 200].map((v) => tab(id + v, v + "%", v === value)).join("")}</div>`;
const tab = (id, text, on) => `<button id="${id}" aria-pressed="${on}">${text}</button>`;
const pair = (id, make, chosen) =>
  `<div id="${id}" class="pair ${id}" role="group" aria-label="${id === "glyphs" ? "글자 표본 A와 B" : "초대장 A와 B"}">${[0, 1].map((i) => `<button class="plate" data-opt="${i}" aria-pressed="${chosen === i}">${make(i)}</button>`).join("")}</div>`;
const note = (v = "") =>
  `<div id="feedback" aria-live="polite" class="feedback" ${v ? "" : "hidden"}>${v}</div>`;
const termText = (id) => {
  let t = terms[id];
  return `<div class="entry"><b lang="en">${t.en}</b> <span>${t.reading}　·　${t.ko}</span><p>${t.meaning}</p></div>`;
};
export function reading(s) {
  const p = s.p,
    [en, ko, ids] = chapters[p];
  let left,
    tip,
    body = "",
    more = "";
  switch (p) {
    case 0:
      left =
        prompt("전시 날짜를 찾아보세요", "두 장 중 날짜를 더 빨리 찾은 쪽을 고르세요.") +
        pair("posters", poster, s.choice) +
        `<div class="underPoster">${button("enlarge", "확대 비교")}<small>관찰 활동 · 정답은 없어요.</small></div>` +
        note(observe[s.choice]);
      body = `<p>두 초대장의 문구와 사진은 같습니다. 제목을 먼저 읽었나요, 꽃 아래 날짜를 먼저 봤나요?</p><p id="reveal" ${s.choice === null ? "hidden" : ""}>B의 날짜는 A보다 <strong>1.5배</strong> 큽니다. 위치와 굵기는 그대로 두고 글자 크기만 바꿨어요.</p>`;
      tip = terms.hierarchy.use;
      more = button("example", "공식 가이드 비교　·　한국과 미국 등");
      break;
    case 1:
      left =
        prompt("한 서체에 파일이 세 개예요", "다른 굵기를 눌러 문구와 파일 이름을 비교해 보세요.") +
        `<div class="board fontcard"><small>서체　 /　 Bloom Study</small><div id="face">봄 전시 안내</div><div id="file" role="status"></div></div><div class="presets" id="faces" role="group" aria-label="폰트 굵기 선택">${__STUDY__.map(({ weight, style }, i) => tab("font" + i, style + "<br>" + weight, s.face === i)).join("")}</div><small>수업용 정적 폰트 3개　·　Pretendard에서 이 문구에 필요한 글자만 추렸어요.</small>`;
      body =
        "<p>이 세 파일은 <strong>같은 서체</strong>를 담고 있어요. 굵기마다 파일이 따로 있는 이런 폰트를 <strong>정적 폰트</strong>라고 해요.</p>";
      tip =
        "제목은 Bold, 설명은 Regular로 골라도 글자의 기본 모양이 닮아 통일감을 줄 수 있어요. 05장에서는 파일 하나로 굵기를 바꿔 봅니다.";
      break;
    case 2:
      left =
        prompt("어디가 더 두꺼워졌나요?", "같은 서체와 크기로 찍은 두 줄을 비교해 보세요.") +
        `<div class="board weights"><small>Regular　400</small><div>전시 안내</div><small>Bold　700</small><div style="font-weight:700">전시 안내</div></div>${button("switch", "같은 굵기로 보기")}`;
      body =
        "<p>두 줄에서 ‘전’의 가로획과 ‘내’의 세로획을 번갈아 보세요. 글자 크기를 그대로 두어도 두꺼운 획이 차지하는 면적은 커집니다.</p><p>400과 700은 이 폰트의 굵기 값입니다. 다른 서체에서 같은 숫자를 골라도 눈에 보이는 굵기는 달라질 수 있어요.</p>";
      tip = terms.weight.use;
      break;
    case 3:
      left =
        prompt(
          "획 안쪽의 빈 곳을 찾아보세요",
          "‘속공간 표시’를 눌러 글자 안에 빈 곳이 몇 개인지 확인하세요.",
        ) +
        `<div class="board single" id="counter"></div><div class="presets">${[..."OPB8"].map((ch) => tab("c" + ch, ch, s.ch === ch)).join("")}</div>${button("fill", "속공간 표시")}<span class="readout" id="count" role="status"></span>`;
      body =
        "<p>O와 P에는 닫힌 속공간이 하나씩 있고, B와 숫자 8에는 두 개씩 있습니다. 같은 B 안에서도 위아래 공간의 넓이는 다를 수 있어요.</p><p>글자를 작게 줄이면 검은 획과 빈 공간의 경계가 흐려질 수 있어요. 실제로 쓸 크기에서 확인해 보세요.</p>";
      tip = terms.counter.use;
      break;
    case 4:
      left =
        prompt("파일 하나로 굵기를 바꿔 보세요", "조절 막대를 움직여 두 굵기 사이를 살펴보세요.") +
        `<div class="board variable"><small>PretendardVariable.woff2</small><div id="sample">봄 전시</div><div id="smallSample">봄 전시 안내</div></div>${range("weight", "굵기 · wght", 100, 900, s.weight, 10)}<div class="presets">${[300, 450, 700, 900].map((n) => tab("w" + n, n, s.weight === n)).join("")}</div>`;
      body =
        "<p>02장에서는 굵기마다 파일을 바꿨어요. 여기서는 같은 파일에서 <strong>굵기 축(wght)</strong>을 움직여요. 굵기를 고르는 조절 막대라고 생각하세요.</p><p>400과 700 사이의 450도 쓸 수 있어요. 굵게 했을 때 ‘봄’의 ㅁ 안쪽이 작은 글자에서도 잘 보이나요?</p>";
      tip =
        "제목에서 힘 있게 보이는 굵기가 작은 글에서는 답답해 보일 수 있어요. 이 예시에서는 100~900을 써 봅니다. 조절 범위는 폰트마다 달라요.";
      more = link("axis");
      break;
    case 5:
      left =
        prompt(
          "세리프가 있는 글자를 찾아보세요",
          "세로획 끝을 비교한 뒤 표본 A나 B를 눌러 보세요.",
        ) +
        pair(
          "glyphs",
          (i) =>
            `<span id="glyph${i}">${specimen(i)}</span><span class="pick">표본 ${i ? "B" : "A"}<span>선택</span></span>`,
          s.glyph,
        ) +
        `<div class="presets letters">${tab("H", "H 비교", true)}${tab("I", "I 비교", false)}${button("zoom", "획 끝 확대")}</div>` +
        note(s.glyph === null ? "" : pick(s.glyph, activityDone(s, 5)));
      body =
        "<p>H의 가운데 가로획은 두 세로획을 잇습니다. 세리프를 찾을 때는 기둥의 끝을 보세요.</p>";
      tip =
        "세리프가 반복되면 글줄 가장자리에 리듬이 생길 수 있어요. 두 표본은 높이만 같고 획의 굵기와 폭은 달라요. 인상 차이를 전부 세리프 때문이라고 보기는 어려워요.";
      break;
    case 6:
      left =
        prompt("V 오른쪽 간격을 비교해 보세요", "막대를 움직여 V와 마지막 A 사이를 살펴보세요.") +
        `<div class="pairsBoard"><div><b>Kerning　·　A와 V 사이</b><div id="av1"></div></div><div><b>Tracking　·　세 글자 전체</b><div id="av2"></div></div></div>${range("space", "간격 변화", -6, 10, s.space)}<div id="delta" class="readout"></div><small>자동 커닝을 끈 실습용 표본입니다.</small>`;
      body =
        "<p>유독 넓은 틈을 좁히면 단어가 한 덩어리로 보여요. 전시 제목을 넓게 펼치려면 글자 전체의 간격을 늘려 볼 수도 있어요.</p>";
      tip =
        "‘자간’은 글자 사이의 간격을 넓게 가리키기도 합니다. 실무에서 ‘자간을 줄여 달라’는 요청을 받으면 한 쌍인지, 제목 전체인지 확인하세요.";
      more = link("spacing");
      break;
    case 7:
      left =
        prompt(
          "줄 높이를 바꿔 보세요",
          "줄 높이를 바꾸고 둘째 줄의 첫 글자와 문단 전체의 높이를 비교하세요.",
        ) +
        `<div class="sheetMeta"><b>본문　16px</b>${button("lines", "줄 경계 숨기기")}</div><div id="paragraph" class="gridlines">${passage}</div>${range("leading", "줄 높이", 115, 200, s.leading, 5)}${presets("leading", s.leading)}<div class="readout" id="readout"></div><small>가로선은 한 줄이 차지하는 영역의 경계입니다. 글자가 놓이는 기준선과 구분하세요.</small><div id="timer"></div>`;
      body =
        "<p>줄 사이에 여백이 생기면 다음 줄의 시작을 찾기 쉬울 수 있어요. 너무 벌리면 한 문단이 여러 문장으로 흩어져 보이기도 해요.</p>";
      tip =
        "이 표본처럼 글자 크기와 서체가 일정하면 두 기준선 사이의 거리와 줄 높이가 같아요. 줄 높이만 바꾸면 이 문단의 줄바꿈은 유지됩니다.";
      more = button("example", "공식 가이드 비교　·　줄 높이와 접근성");
      break;
  }
  return [
    left,
    `<h1 lang="en">${en}</h1><div class="definitions">${ids.length === 1 ? `<div class="entry"><span>${terms[ids[0]].reading}　·　${ko}</span><p>${terms[ids[0]].meaning}</p></div>` : ids.map(termText).join("")}</div>${body}${caption("디자인할 때 생각할 점", tip)}${more ? `<div class="more">${more}</div>` : ""}`,
    ko,
  ];
}
