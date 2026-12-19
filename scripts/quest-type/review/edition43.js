// Historical 4.3 snapshot, only A06 01, 02 and 07. Shared controls and poster are identical.
import { button, range, poster } from "../plates.js";
import { terms, chapters, link } from "../content.js";
export const caption = (label, txt) =>
  `<aside class="field"><b>${label}</b><div>${txt}</div></aside>`;
export const prompt = (title, action) => `<h1>${title}</h1><p class="action">${action}</p>`;
export const observe = [
  "A에서 먼저 찾았군요. 제목을 건너뛰고 아래쪽에서 날짜를 찾았나요?",
  "B에서 먼저 찾았군요. 숫자가 처음부터 눈에 띄었나요, 아니면 꽃을 먼저 봤나요?",
];
export function spacing(pair, value = 0) {
  return `<div class="av" style="letter-spacing:${pair ? 0 : value}px">A<span style="margin-left:${pair ? value : 0}px">V</span>A</div>`;
}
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
  }
  return [
    left,
    `<h1 lang="en">${en}</h1><div class="definitions">${ids.length === 1 ? `<div class="entry"><span>${terms[ids[0]].reading}　·　${ko}</span><p>${terms[ids[0]].meaning}</p></div>` : ids.map(termText).join("")}</div>${body}${caption("디자인할 때 생각할 점", tip)}${more ? `<div class="more">${more}</div>` : ""}`,
    ko,
  ];
}
