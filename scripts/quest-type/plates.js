import { activityDone } from "./guidance.js";
import counters from "./counters.json";
import { terms, chapters, link } from "./content.js";
import outlines from "./outlines.json";

export const observe = [
  "A를 골랐어요. 날짜가 어디에 있을지 짐작하고 찾았나요?",
  "B를 골랐어요. 꽃 아래의 숫자가 먼저 눈에 띄었나요?",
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
  return `<div class="av" style="letter-spacing:${pair ? 0 : value}px">A<span style="margin-left:${pair ? value : 0}px">V</span><i>A</i></div>`;
}
export const passage =
  "작은 인쇄실 문을 열자 잉크 냄새가 났습니다. 창가에 나란히 놓인 두 장의 초대장에는 같은 글자가 찍혀 있었습니다. 돋보기로 획의 끝을 살펴보니 두 장의 글자가 조금씩 달랐습니다.";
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
const extra = [
  "전시를 처음 알리는 포스터라면 작품이나 전시명을, 예매한 관람객의 초대장이라면 일정을 강조할 수 있어요. 같은 정보도 보는 사람에 따라 우선순위가 달라집니다.",
  "여기 쓰인 Bloom Study는 수업용으로 Pretendard에서 ‘봄 전시 안내’에 필요한 글자만 추린 서체입니다. 정적 폰트라서 굵기마다 파일이 따로 있어요. 한 파일에서 굵기를 바꾸는 가변 폰트는 05에서 비교합니다.",
  "두 줄의 ‘전’에서 가로획을, ‘내’에서 세로획을 보세요. 숫자 400과 700은 이 폰트의 굵기 값이에요. 같은 숫자라도 서체에 따라 눈에 보이는 굵기는 달라질 수 있습니다.",
  "이 예시에서 O와 P에는 닫힌 속공간이 하나씩, B와 8에는 두 개씩 있어요. 글자를 실제로 쓸 크기로 줄여서 좁은 틈도 구별되는지 확인해 보세요.",
  "02에서 바꾼 정적 폰트와 달리 이 파일은 wght라는 굵기 축을 지원합니다. 여기에서는 100에서 900까지 조절할 수 있어요. 지원하는 축과 조절 범위는 폰트마다 다릅니다.",
  "H에서 두 세로획을 잇는 가운데 가로획은 세리프에 포함되지 않아요. 두 표본은 높이를 맞췄지만 획 굵기와 너비는 달라요. 서체의 인상을 판단할 때는 여러 글자를 함께 봅니다.",
  "실무에서 ‘자간을 줄여 주세요’라는 요청을 받으면 한 쌍이 유독 벌어졌는지, 제목 전체가 너무 넓은지 확인하세요. 선택한 구간 전체를 조절한 뒤 필요하면 한 쌍씩 다듬어도 됩니다.",
  "웹에서 줄 높이는 글자 자체를 포함한 한 줄의 높이예요. 이 문단처럼 서체와 크기가 같고 글줄이 일정하면 이웃한 두 줄의 기준선 사이 거리도 줄 높이와 같아요. 경계선은 줄 상자를 표시합니다.",
];
const sourcesByChapter = [
  ["krds", "us"],
  ["pret", "variable"],
  ["axis"],
  ["pret"],
  ["axis", "variable"],
  ["pret", "deja"],
  ["spacing"],
  ["leading", "height", "krds", "us"],
];
export function lessonNotes(p) {
  const ids = chapters[p][2];
  return `<div class="deeper">${ids.map((key) => termText(key)).join("")}<h3>표본 읽기</h3><p>${extra[p]}</p><h3>디자인에 적용한다면</h3><p>${terms[ids[0]].use}</p><div class="row">${sourcesByChapter[p].map(link).join("")}</div></div>`;
}
const weightSample = `<u>전</u>시 안내`;
const single = (id, label) => button(id, label, "quiet");
const plateNote = (description, controls) =>
  `<div class="takeaway">${description}</div><div class="links">${controls}${single("notes", "개념과 쓰임")}</div>`;
export function reading(s) {
  const p = s.p;
  let heading,
    action,
    art,
    description,
    links = "";
  switch (p) {
    case 0:
      heading = "어느 초대장에서 날짜를 먼저 찾았나요?";
      action = "전시 일정을 더 빨리 찾은 초대장을 눌러 보세요. 어느 쪽이든 좋아요.";
      art = pair("posters", poster, s.choice);
      description = `<p id="definition" ${s.choice == null ? "" : "hidden"}>${terms.hierarchy.meaning}</p>${note(observe[s.choice])}<p id="reveal" ${s.choice == null ? "hidden" : ""}>B에서는 날짜의 크기만 <strong>1.5배</strong>로 키웠어요. 크기 차이로 읽는 순서를 유도할 수 있어요.</p>`;
      links = single("enlarge", "확대 비교") + single("example", "공식 가이드 비교");
      break;
    case 1:
      heading = "굵기를 바꾸면 파일도 달라질까요?";
      action = "다른 굵기를 누르고 글자 아래에 표시된 파일 이름을 비교해 보세요.";
      art = `<div class="study"><div class="fontcard"><small>Bloom Study</small><div id="face">봄 전시 안내</div><div id="file" role="status"></div></div><div class="presets" id="faces" role="group" aria-label="폰트 굵기 선택">${__STUDY__.map(({ weight, style }, i) => tab("font" + i, style + " " + weight, s.face === i)).join("")}</div></div>`;
      description =
        "글자 모양에 담긴 공통된 디자인이 <strong>서체</strong>예요. 여기서는 같은 서체를 굵기별로 세 개의 <strong>폰트 파일</strong>에 담았습니다.";
      break;
    case 2:
      heading = "어느 ‘전’의 가로획이 더 두꺼운가요?";
      action = "밑줄 친 두 글자를 보세요. 서체와 글자 크기는 같아요.";
      art = `<div class="twins weights"><figure><figcaption>Regular　400</figcaption><div>${weightSample}</div></figure><figure><figcaption id="weightB">Bold　700</figcaption><div id="secondWeight" style="font-weight:700">${weightSample}</div></figure></div>${button("switch", "같은 굵기로 보기")}`;
      description = `<p id="weightNote" aria-live="polite">글자의 크기는 그대로예요. 굵기 값을 높이면 획이 차지하는 면적이 커집니다.</p>`;
      break;
    case 3:
      heading = "획에 둘러싸인 빈 곳은 몇 개인가요?";
      action = "‘속공간 표시’를 누르고 다른 글자로 바꿔 보세요.";
      art = `<div class="study"><div class="single" id="counter"></div><div class="presets alphabet" aria-label="표본 선택" role="group">${[..."OPB8"].map((ch) => tab("c" + ch, ch, s.ch === ch)).join("")}</div>${button("fill", "속공간 표시")}</div>`;
      description = `<span id="count" role="status"></span>속공간은 획이 전부 또는 일부를 둘러싼 빈 곳이에요. 여기서는 완전히 닫힌 곳만 세어 봅니다.`;
      break;
    case 4:
      heading = "폰트 파일 하나로 굵기를 바꿔 볼까요?";
      action = "막대를 움직여 보세요. 작은 ‘봄’에서도 ㅁ 안쪽이 잘 보이나요?";
      art = `<div class="study"><div class="variable"><small>PretendardVariable.woff2</small><div id="sample">봄 전시</div><div id="smallSample">봄 전시 안내</div></div>${range("weight", "굵기 · wght", 100, 900, s.weight, 10)}<div class="presets">${[300, 450, 700, 900].map((n) => tab("w" + n, n, s.weight === n)).join("")}</div></div>`;
      description =
        "이 가변 폰트는 같은 파일 안에서 <strong>굵기 축(wght)</strong>의 값을 바꿔요. 400과 700 사이의 굵기도 선택할 수 있어요.";
      break;
    case 5:
      heading = "세로획 끝에 짧은 가로획이 붙은 글자는?";
      action = "두 글자의 위아래 끝을 보고 세리프가 있는 표본을 눌러 보세요.";
      art =
        pair(
          "glyphs",
          (i) =>
            `<span id="glyph${i}">${specimen(i)}</span><span class="pick">표본 ${i ? "B" : "A"}<span>선택</span></span>`,
          s.glyph,
        ) +
        `<div class="presets letters">${tab("H", "H 비교", true)}${tab("I", "I 비교", false)}${button("zoom", "획 끝 확대")}</div>`;
      description = `<p id="definition" ${s.glyph == null ? "" : "hidden"}>주요 획 끝의 짧은 마무리 획을 <strong>세리프</strong>라고 해요. 이런 획이 없는 서체는 <strong>산세리프</strong>예요.</p>${note(s.glyph === null ? "" : pick(s.glyph, activityDone(s, 5)))}`;
      break;
    case 6:
      heading = "V와 마지막 A 사이도 달라지나요?";
      action = "막대를 움직이며 밑줄 친 두 글자 사이의 간격을 비교하세요.";
      art = `<div class="twins pairsBoard">${[true, false].map((pair, i) => `<figure><figcaption>${pair ? "Kerning · 한 쌍" : "Tracking · 전체"}</figcaption><div id="av${i + 1}">${spacing(pair, s.space)}</div><small id="gap${i}"></small></figure>`).join("")}</div><div class="study">${range("space", "간격 변화", -6, 10, s.space)}</div>`;
      description =
        "<strong>커닝</strong>은 특정 두 글자 사이만 바꿔요. <strong>트래킹</strong>은 선택한 범위의 글자 간격에 같은 양을 더하거나 뺍니다.";
      break;
    case 7:
      heading = "줄 높이를 바꾸면 어디가 달라질까요?";
      action =
        "둘째 줄의 첫 단어와 문단 전체 높이를 살펴보세요. 글자 크기와 문단 너비는 그대로예요.";
      art = `<div class="study readingLines"><div class="sheetMeta"><b>본문 16px</b><span id="readout" role="status"></span>${single("lines", "줄 경계 숨기기")}</div><div id="paragraph" class="gridlines">${passage}</div>${range("leading", "줄 높이", 115, 200, s.leading, 5)}${presets("leading", s.leading)}</div>`;
      description = `<p>이 문단은 줄바꿈이 그대로여도 줄 높이에 따라 전체 높이가 달라져요. 다음 줄을 찾기 편한가요?</p><div id="timer"></div>`;
      links = single("example", "공식 가이드 비교");
      break;
  }
  const ids = chapters[p][2];
  const termsLine = ids
    .map((k) => `<span><b lang="en">${terms[k].en}</b> ${terms[k].reading} · ${terms[k].ko}</span>`)
    .join("");
  return [
    `<div class="termsLine">${termsLine}</div><h1>${heading}</h1><p class="action">${action}</p><div class="art">${art}</div>`,
    plateNote(description, links),
  ];
}
