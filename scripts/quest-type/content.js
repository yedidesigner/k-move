// These are classroom labels. A gloss need not be an exact translation.
const term = (en, reading, ko, meaning, use, related) => ({
  en,
  reading,
  ko,
  meaning,
  use,
  related,
  audio: null,
  exampleEn: null,
});
export const terms = {
  hierarchy: term(
    "Visual Hierarchy",
    "비주얼 하이어라키",
    "시각적 위계",
    "정보가 눈에 띄는 정도에 차이를 두어 읽는 순서를 유도하는 방식입니다.",
    "예매를 마친 관객에게 보낼 초대장이라면 날짜와 장소를 빠르게 찾을 수 있게 해 보세요.",
    ["weight"],
  ),
  face: term(
    "Typeface",
    "타입페이스",
    "서체",
    "여러 글자에 공통으로 나타나는 형태의 디자인입니다. 획 끝이나 곡선, 글자의 비례에서 특징을 찾을 수 있어요.",
    "전시의 분위기에 어울리는 글자 모양을 고를 때 서체를 비교합니다.",
    ["font", "serif"],
  ),
  font: term(
    "Font",
    "폰트",
    "글꼴",
    "서체를 실제로 쓸 수 있게 구현한 것입니다. 디지털 환경에서는 글자 모양과 간격 정보 등을 담은 파일로 제공됩니다.",
    "웹사이트에 쓸 때는 사용할 글자와 굵기가 폰트 파일에 들어 있는지 확인합니다.",
    ["face", "variable"],
  ),
  weight: term(
    "Weight",
    "웨이트",
    "획 굵기",
    "한 서체에서 획이 얼마나 가늘거나 두꺼운지를 나타냅니다.",
    "같은 크기의 메뉴 이름 중 선택한 항목만 굵게 표시할 수 있습니다.",
    ["variable", "counter"],
  ),
  counter: term(
    "Counter",
    "카운터",
    "속공간",
    "획이 전부 또는 일부를 둘러싼 글자 안쪽의 공간입니다. 여기서는 완전히 닫힌 속공간을 살펴봅니다.",
    "작은 크기로 인쇄할 때는 B의 안쪽 두 곳이 뭉개지지 않는지 확인합니다.",
    ["weight"],
  ),
  variable: term(
    "Variable Font",
    "베리어블 폰트",
    "가변 폰트",
    "한 파일 안에서 굵기나 너비 같은 속성을 정해진 범위 안에서 바꿀 수 있는 폰트입니다.",
    "웹에서 제목과 설명에 서로 다른 굵기를 쓸 때 필요한 조절 축이 있는지 확인합니다.",
    ["weight", "font"],
  ),
  serif: term(
    "Serif",
    "세리프",
    "획 끝의 장식",
    "주요 획의 끝에 붙은 짧은 마무리 획입니다. 이런 특징이 있는 서체 계열도 세리프라고 부릅니다.",
    "영문 로고를 검토할 때 H의 세로획 끝과 가운데 가로획을 구분해 보세요.",
    ["sans"],
  ),
  sans: term(
    "Sans Serif",
    "산세리프",
    "세리프 없는 서체",
    "세리프가 없는 서체 계열입니다. 프랑스어 sans는 ‘없이’를 뜻합니다.",
    "간판의 영문 서체를 고를 때 I, H, T처럼 여러 글자의 획 끝을 함께 살펴봅니다.",
    ["serif"],
  ),
  spacing: term(
    "Character Spacing",
    "캐릭터 스페이싱",
    "글자 간격 · 자간",
    "이웃한 글자 사이의 간격을 폭넓게 가리킵니다.",
    "‘자간을 줄여 주세요’라는 요청을 받으면 전체 제목인지 한 쌍인지 먼저 확인하세요.",
    ["kern", "track"],
  ),
  kern: term(
    "Kerning",
    "커닝",
    "글자 쌍 간격 조정",
    "특정한 두 글자 사이의 간격을 조정합니다. 글자의 모양에 따라 유독 벌어지거나 붙어 보이는 곳을 다듬을 때 씁니다.",
    "로고에서 A와 V 사이만 좁히고 V와 E 사이의 간격은 그대로 둡니다.",
    ["track", "spacing"],
  ),
  track: term(
    "Tracking",
    "트래킹",
    "자간",
    "선택한 범위의 글자 간격에 같은 조정량을 더하거나 뺍니다. 눈에 보이는 빈틈의 크기는 글자 모양에 따라 다를 수 있어요.",
    "제목 전체를 조금 더 넓게 펼치려면 제목을 선택하고 트래킹을 높입니다.",
    ["kern", "spacing"],
  ),
  baseline: term(
    "Baseline",
    "베이스라인",
    "기준선",
    "글자를 나란히 놓는 기준이 되는 가상의 선입니다. 영문 g처럼 일부가 선 아래로 내려오는 글자도 있어요.",
    "여러 단으로 나뉜 본문에서 같은 높이의 글줄이 나란한지 확인할 때 씁니다.",
    ["leading"],
  ),
  leading: term(
    "Leading",
    "레딩",
    "행간",
    "편집 프로그램에서는 보통 한 줄의 기준선에서 다음 줄의 기준선까지의 거리를 뜻합니다.",
    "책의 본문을 편집할 때 같은 행간을 적용해 글줄의 흐름을 맞춥니다.",
    ["baseline", "height"],
  ),
  height: term(
    "Line Height",
    "라인 하이트",
    "줄 높이",
    "웹의 가로쓰기에서 한 줄이 차지하는 높이를 정하는 속성입니다. 글자 자체가 차지하는 높이도 포함합니다.",
    "웹 본문에서 글자 크기가 16px이고 줄 높이 배수가 1.5이면 한 줄은 24px입니다.",
    ["leading", "baseline"],
  ),
};
export const chapters = [
  ["Visual Hierarchy", "시각적 위계", ["hierarchy"]],
  ["Typeface & Font", "서체와 폰트", ["face", "font"]],
  ["Weight", "획 굵기", ["weight"]],
  ["Counter", "속공간", ["counter"]],
  ["Variable Font", "가변 폰트", ["variable"]],
  ["Serif & Sans Serif", "세리프와 산세리프", ["serif", "sans"]],
  ["Kerning & Tracking", "커닝과 트래킹", ["kern", "track"]],
  ["Leading & Line Height", "행간과 줄 높이", ["leading", "height"]],
];
export const copy = [
  "커닝은 특정한 두 글자 사이의 간격을 조절한다.",
  "트래킹은 선택한 범위의 자간을 한꺼번에 조절한다.",
];
export const quiz = [
  {
    topic: "글자 간격",
    ask: "로고에서 T와 o만 가까워졌습니다. 어떤 조정일까요?",
    options: ["Tracking · 트래킹", "Kerning · 커닝", "Leading · 레딩"],
    answer: 1,
    why: [
      "전체에 트래킹을 적용하면 o와 n 사이의 간격도 변합니다.",
      "T의 가로획 아래로 o가 들어갔어요. 뒤의 o와 n 간격은 그대로이므로 한 쌍에 적용한 커닝입니다.",
      "행간은 두 글줄의 기준선 사이 거리와 관련됩니다.",
    ],
    review: 6,
  },
  {
    topic: "글자의 구조",
    ask: "색으로 표시된 두 공간을 가리키는 용어는 무엇일까요?",
    options: ["Counter · 카운터", "Weight · 웨이트", "Serif · 세리프"],
    answer: 0,
    why: [
      "두 곳 모두 B의 획이 둘러싼 속공간입니다.",
      "굵기는 어두운 획의 두께를 가리킵니다. 색이 들어간 부분은 획 안쪽입니다.",
      "세리프는 획의 끝에 붙은 짧은 획입니다. 표시된 곳은 비어 있는 부분입니다.",
    ],
    review: 3,
  },
  {
    topic: "폰트의 구조",
    ask: "같은 파일에서 굵기 값만 바꿨습니다. 이 표본으로 확인할 수 있는 사실은 무엇일까요?",
    options: [
      "글자가 굵어지면 글자 크기도 반드시 커진다",
      "두 줄에 서로 다른 서체를 사용했다",
      "이 가변 폰트에는 굵기 조절 축이 있다",
    ],
    answer: 2,
    why: [
      "표본의 글자 크기는 같습니다. 달라진 부분은 획의 두께입니다.",
      "서체 이름과 파일은 같아요. 굵기가 다르다고 서체가 달라지지는 않습니다.",
      "같은 파일에서 wght 값으로 굵기를 바꿨습니다. 지원하는 축과 범위는 폰트마다 다릅니다.",
    ],
    review: 4,
  },
];
export const references = {
  gov: ["GOV.UK · Type scale", "https://design-system.service.gov.uk/styles/type-scale/"],
  ibm: [
    "IBM Carbon · Type sets",
    "https://www.carbondesignsystem.com/building-blocks/foundations/typography/type-sets",
  ],
  spacing: [
    "Adobe · 커닝 및 자간",
    "https://helpx.adobe.com/kr/illustrator/desktop/design-with-text/edit-format-text/adjust-kerning-and-tracking.html",
  ],
  leading: [
    "Adobe · 행간",
    "https://helpx.adobe.com/kr/indesign/desktop/format-and-style-text/character-formatting/adjust-line-spacing-with-leading.html",
  ],
  height: [
    "MDN · line-height",
    "https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/line-height",
  ],
  variable: [
    "MDN · 가변 폰트",
    "https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Fonts/Variable_fonts",
  ],
  pret: ["Pretendard", "https://github.com/orioncactus/pretendard"],
  deja: ["DejaVu Serif", "https://dejavu-fonts.github.io/"],
};
export const link = (k) =>
  `<a href="${references[k][1]}" target="_blank" rel="noopener noreferrer">${references[k][0]} ↗</a>`;
export const sources = [
  "『타이포그래피 천일야화』 · 원유홍 외",
  "『타이포그래피 불변의 법칙 100가지』 · 아이나 살츠",
  "『좋은 디자인을 만드는 33가지 서체 이야기』 · 김현미",
  "QUEST · 읽히는 타이포그래피 / 타이포그래피 간격",
];

// Common names are distinct from explanations of imported terms.
export const usage = {
  kern: [
    "커닝",
    "‘글자 쌍 간격 조정’은 뜻을 풀어 쓴 말입니다. 편집 도구에서 커닝을 찾을 때는 조정할 두 글자 사이에 커서를 놓습니다.",
  ],
  track: [
    "자간",
    "자간은 글자 사이의 간격 자체를 가리키기도 합니다. 여기서 트래킹은 선택한 범위 전체에 적용하는 조정입니다.",
  ],
  serif: [
    "세리프",
    "한글의 부리와 비교해 볼 수 있습니다. 문자 체계에 따라 획이 만들어지는 방식은 다릅니다.",
  ],
  sans: [
    "산세리프",
    "한글의 민부리와 비교해 볼 수 있습니다. 글자 하나만으로 서체 전체를 분류하기는 어렵습니다.",
  ],
  height: [
    "줄 높이 · 줄 간격",
    "편집 도구에서 행간으로 부르는 값과 웹에서 줄 높이가 가리키는 범위를 구분하세요.",
  ],
  counter: ["속공간", "자간은 서로 다른 글자 사이를 말합니다. 속공간은 한 글자 안에서 찾습니다."],
};
for (const [id, t] of Object.entries(terms)) {
  [t.common, t.caution] = usage[id] ?? [t.ko, null];
}
