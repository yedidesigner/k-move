import outlines from "./outlines.json";

export const caption = (label, txt) =>
  `<aside class="field"><b>${label}</b><div>${txt}</div></aside>`;
export const prompt = (title, action) => `<h1>${title}</h1><p class="action">${action}</p>`;
export const pattern = `<svg aria-hidden="true" viewBox="0 0 200 124" fill="none" class="bloom">
<g transform="translate(100 62)" stroke="currentColor" stroke-width="1.2">${Array.from({ length: 24 }, (_, i) => `<ellipse rx="57" ry="17" transform="rotate(${i * 7.5})"/>`).join("")}</g><circle cx="100" cy="62" r="14" fill="#ff8f69"/></svg>`;
export const poster = (i) =>
  `<span class="poster"><span class="imprint">STUDIO 03 <span>EXHIBITION</span></span><span class="display">Type <i>in Bloom</i></span>${pattern}<span class="when">10.18 — 11.02</span><span class="venue">성수 전시실　·　11–18시</span></span><span class="pick">${i ? "B" : "A"} <span>선택</span></span>`;
export const observe = [
  "A에서 먼저 찾았군요. 제목을 건너뛰고 아래쪽에서 날짜를 찾았나요?",
  "B에서 먼저 찾았군요. 숫자가 처음부터 눈에 띄었나요, 아니면 꽃을 먼저 봤나요?",
];
export const pick = (i) =>
  i === 0
    ? "A의 끝은 곧게 잘려 있어요. 다른 표본의 맨 아래도 확인하세요."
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
export const face = (i) =>
  `<span id="glyph${i}">${specimen(i)}</span><span class="pick">표본 ${i ? "B" : "A"} <span>선택</span></span>`;
export const lesson = (title, body, tag, after) => `<h2>${title}</h2>${body}${caption(tag, after)}`;
export function spacing(pair, value = 0) {
  return `<div class="av" style="letter-spacing:${pair ? 0 : value}px">A<span style="margin-left:${pair ? value : 0}px">V</span>A</div>`;
}
export const proof = (n) =>
  [
    '<div class="proof titleProof">A<span>V</span>ENUE</div>',
    '<div class="proof linesProof"><span>전시의 마지막 날에는<br>작가와 함께 걸어요.</span><span>전시의 마지막 날에는<br>작가와 함께 걸어요.</span></div>',
    '<div class="proof wtProof"><b>전시 안내</b><span>한 파일에서 꺼낸 두 굵기</span></div>',
  ][n];
export const passage =
  "작은 인쇄실 문을 열자 잉크 냄새가 났습니다. 창가에 나란히 놓인 두 장의 초대장에는 같은 글자가 찍혀 있었습니다. 종이에 번진 획의 끝을 돋보기로 살펴보니 작은 차이가 보였습니다.";
export const brief =
  "예약한 시간보다 10분 먼저 도착해 주세요. 전시실 입구에서 예약 문자를 보여 주시면 안내 책자를 드립니다. 마지막 입장은 오후 다섯 시입니다.";
