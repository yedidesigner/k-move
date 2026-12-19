// Only these three spreads are being considered. Keep the definitions and the
// work examples in the document even when an illustration changes.
import { terms } from "../content.js";
import { poster, range, button } from "../plates.js";

const leaf = (name, content) => `<section class="folio ${name}">${content}</section>`;

export function title(id, question) {
  return `<div class="folioTitle"><span>${id}</span><h1>${question}</h1></div>`;
}

function heading(key) {
  const { en, reading, ko } = terms[key];
  return `<h2><span lang="en">${en}</span><span>${reading} <i>·</i> ${ko}</span></h2>`;
}

function typeface(s) {
  return (
    leaf(
      "fontLesson",
      title("01", "같은 서체인데, 왜 파일이 다를까요?") +
        `<div class="termDuo">
      <div>${heading("face")}<p data-concept>여러 글자에 공통으로 드러나는 디자인을 <strong>서체</strong>라고 해요. 획의 끝 모양이나 글자의 비례에서 그 특징을 찾을 수 있어요.</p></div>
      <div>${heading("font")}<p data-concept>서체를 실제로 쓸 수 있게 만든 것이 <strong>폰트</strong>예요. 디지털 폰트 파일에는 글자의 모양과 간격 정보가 들어 있어요.</p></div>
    </div>
    ${fontSample(s)}`,
    ) +
    leaf(
      "inPractice",
      `<div data-use><h2>초대장에 제목과 일정을 넣을 때</h2>
      <p>먼저 전시 분위기에 맞는 <strong>서체</strong>를 고르고, 필요한 굵기의 <strong>폰트</strong>가 있는지 확인해요. <span class="useLine">가령 제목은 굵게(Bold), 일정은 보통 굵기(Regular)로 쓰면 통일감을 유지하면서 제목을 강조할 수 있어요.</span></p></div>
      <p data-why>이 예시의 정적 폰트는 굵기마다 파일이 달라요. 굵기를 조절할 수 있는 가변 폰트는 한 파일에 여러 굵기를 담을 수 있어요.</p>`,
    )
  );
}

export function letters(pair, value) {
  const offset = (n) => `<span style="margin-inline-start:${n}px;--shift:${n / 2}px">`;
  return `<div class="r6letters" role="img" aria-label="A V A"><span>A</span>${offset(value)}V</span>${offset(pair ? 0 : value)}A</span></div>`;
}

function compare(s) {
  const pair = [
    [
      "kern",
      "특정한 두 글자 사이를 다듬어요. 여기서는 <strong>첫 A와 V 사이</strong>만 바꾸고, V와 마지막 A 사이는 그대로 둡니다.",
      "한 곳만 벌어져 보일 때",
      "로고에서 A와 V의 사선 사이에 유독 큰 틈이 보인다면 그 사이만 조금 좁혀 보세요. 나머지 간격은 유지할 수 있어요.",
    ],
    [
      "track",
      "선택한 범위의 간격을 일괄 조정해요. 여기서는 <strong>세 글자 전체</strong>를 선택해 두 곳에 같은 값을 더하거나 뺍니다.",
      "제목 전체가 답답해 보일 때",
      "전시 제목의 글자들이 다닥다닥 붙어 보인다면 전체를 조금 벌려 보세요. 너무 벌리면 한 단어가 흩어져 보일 수도 있어요.",
    ],
  ];
  return (
    leaf(
      "gapLesson",
      title("02", "“자간을 줄여 주세요.” 어디를 좁힐까요?") +
        `<div class="termDuo">
          ${pair.map(([key, meaning]) => `<div>${heading(key)}<p data-concept>${meaning}</p></div>`).join("")}
        </div>
        ${gapSample(s)}`,
    ) +
    leaf(
      "spaceControls",
      `<div class="termDuo">
        ${pair.map(([key, , when, how]) => `<div data-use><h3><span class="miniTerm">${terms[key].reading} · </span>${when}</h3><p>${how}</p></div>`).join("")}
      </div>
      <p data-why>실무에서 ‘자간’은 글자 사이의 간격 자체를 뜻하기도 해요. 수정 요청을 받으면 <strong>특정 두 글자인지, 제목 전체인지</strong> 먼저 확인하세요.</p>`,
    )
  );
}

function hierarchy(s) {
  return (
    leaf(
      "hierarchyLesson",
      title("03", "초대장을 받는 사람은 무엇부터 볼까요?") +
        `<div class="principle">${heading("hierarchy")}
    <p data-concept>정보마다 눈에 띄는 정도를 달리해 읽는 순서를 유도하는 방식이에요. 글자의 <strong>크기, 굵기, 색의 대비</strong>로 강조할 정보를 정할 수 있어요.</p></div>`,
    ) +
    leaf(
      "invitation",
      `${invitations(s)}
    <div class="purposes">
      <div data-use><h3>처음 전시를 알린다면</h3><p>전시 제목이나 작품을 강조해 어떤 전시인지 먼저 전할 수 있어요. 날짜는 관심이 생긴 뒤에도 쉽게 찾을 수 있어야 해요.</p></div>
      <div data-use><h3>이미 예매한 사람에게 보낸다면</h3><p>언제 가야 하는지 바로 확인할 수 있도록 날짜를 키워 보세요. 대신 제목과 날짜가 비슷하게 눈에 띄면 시선이 나뉠 수 있어요.</p></div>
      <div class="meter">${range("ratio", "A와 비교한 B의 날짜 크기", 1, 1.6, s.ratio, 0.1)}</div>
      <p data-why id="feedback" aria-live="polite"></p>
    </div>`,
    )
  );
}

export function lesson(s) {
  if (s.p === 1) return typeface(s);
  if (s.p === 6) return compare(s);
  if (s.p === 0) return hierarchy(s);
  throw new RangeError("검토 대상이 아닌 장입니다.");
}

export function fontSample(s) {
  return `<div class="studySheet">
      <div class="typeSample"><div id="face">봄 전시 안내</div><div class="familyName" lang="en">Bloom Study</div></div>
      <div class="fileSpec"><p>굵기를 바꿔 파일 이름을 비교해 보세요.</p>
        <div class="presets" id="faces" role="group" aria-label="폰트 굵기 선택">
          ${__STUDY__.map(({ weight, style }, i) => `<button id="font${i}" aria-pressed="${s.face === i}"><span lang="en">${style}</span> ${weight}</button>`).join("")}
        </div><div id="file" role="status"></div>
      </div>
    </div>`;
}

export function gapSample(s) {
  return `<div class="samplePair">
          ${["kern", "track"]
            .map(
              (key, i) => `<figure class="gapSample" aria-label="${terms[key].reading} 표본">
              <b class="miniTerm">${terms[key].reading}</b>
              <div id="av${i + 1}">${letters(!i, s.space)}</div>
              <figcaption id="gap${i}"></figcaption>
            </figure>`,
            )
            .join("")}
        </div>
        <div class="meter">${range("space", "간격을 바꿔 V 오른쪽을 비교해 보세요", -6, 10, s.space)}</div>`;
}

export function invitations(s) {
  return `<div class="tryPosters">
      <div id="posters" class="pair posters" role="group" aria-label="날짜를 먼저 찾은 초대장">
        ${[0, 1].map((i) => `<button class="plate" data-opt="${i}" aria-pressed="${s.choice === i}">${poster(i)}</button>`).join("")}
      </div>
      <div class="posterCaption">${button("enlarge", "확대 비교")}<span>${button("example", "공식 가이드 비교")}</span></div>
    </div>`;
}
