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
    "예매한 사람에게는 일정을 크게 보여 주면 날짜를 찾기 쉬워져요. 전시를 처음 알리는 포스터라면 제목이나 작품이 먼저 눈에 띄게 할 수도 있어요.",
    ["weight"],
  ),
  face: term(
    "Typeface",
    "타입페이스",
    "서체",
    "여러 글자에 공통으로 나타나는 모양을 말해요. 획의 끝이나 곡선, 글자의 비례에서 그 특징을 볼 수 있어요.",
    "전시의 분위기에 어울리는 글자 모양을 고를 때 서체를 비교합니다.",
    ["font", "serif"],
  ),
  font: term(
    "Font",
    "폰트",
    "글꼴",
    "서체를 실제로 사용할 수 있게 만든 것이에요. 디지털 폰트 파일에는 글자의 모양과 간격 정보 등이 들어 있어요.",
    "웹사이트에 쓸 때는 사용할 글자와 굵기가 폰트 파일에 들어 있는지 확인합니다.",
    ["face", "staticFont", "variable"],
  ),
  weight: term(
    "Weight",
    "웨이트",
    "획 굵기",
    "한 서체에서 획이 얼마나 가늘거나 두꺼운지를 나타냅니다.",
    "메뉴에서 선택한 항목만 굵게 하면 다른 항목과 대비돼요. 글자가 이미 굵다면 밑줄로 선택을 표시할 수도 있어요.",
    ["variable", "counter"],
  ),
  counter: term(
    "Counter",
    "카운터",
    "속공간",
    "획이 전부 또는 일부를 둘러싼 글자 안쪽의 공간입니다. 여기서는 완전히 닫힌 속공간을 살펴봅니다.",
    "작은 예매 번호에서는 8과 0을 구별할 수 있는지 확인하세요. 큰 전시 제목에서는 속공간을 좁게 써서 묵직한 인상을 줄 수도 있어요.",
    ["weight"],
  ),
  variable: term(
    "Variable Font",
    "베리어블 폰트",
    "가변 폰트",
    "한 파일 안에서 굵기나 너비 같은 속성을 정해진 범위 안에서 바꿀 수 있는 폰트입니다.",
    "웹에서 제목과 설명에 서로 다른 굵기를 쓸 때 필요한 조절 축이 있는지 확인합니다.",
    ["weight", "font", "axis"],
  ),
  staticFont: term(
    "Static Font",
    "스태틱 폰트",
    "정적 폰트",
    "글자 모양이 미리 정해져 있어 굵기나 너비를 축으로 바꿀 수 없는 폰트예요.",
    "전시 제목을 굵게 만들 때 Regular 파일에서 Bold 파일로 바꿔요.",
    ["font", "variable"],
  ),
  axis: term(
    "Weight Axis",
    "웨이트 액시스",
    "굵기 축",
    "가변 폰트에서 획의 굵기를 바꾸는 조절 항목입니다. 영문 코드로 wght라고 씁니다.",
    "글자 크기를 유지한 채 굵기를 350에서 750으로 바꿔 보세요. 사용할 수 있는 범위는 폰트에 따라 달라요.",
    ["variable", "weight"],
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
    topic: "커닝과 트래킹",
    ask: "T와 o 사이만 좁혔어요. 어떤 조정일까요?",
    options: ["Tracking · 트래킹", "Kerning · 커닝", "Leading · 레딩"],
    answer: 1,
    why: [
      "단어 전체에 트래킹을 적용하면 o와 n 사이도 바뀌어요. 두 줄에서 o와 n 사이를 비교해 보세요.",
      "커닝으로 T와 o 사이만 좁혔어요. o가 T의 가로획 아래로 들어가면서 이 부분의 큰 빈틈이 줄었어요.",
      "레딩은 글줄과 글줄 사이를 조절해요. 여기서는 한 단어 안에서 무엇이 달라졌는지 보세요.",
    ],
    review: 6,
  },
  {
    topic: "글자의 구조",
    ask: "B 안에 색을 칠한 두 곳을 뭐라고 부를까요?",
    options: ["Counter · 카운터", "Weight · 웨이트", "Serif · 세리프"],
    answer: 0,
    why: [
      "두 곳 모두 획에 둘러싸인 속공간이에요. 작은 크기에서도 이 두 공간이 보이면 글자 모양을 구별하는 데 도움이 돼요.",
      "웨이트는 진한 녹색 획의 굵기예요. 주황색으로 표시한 부분은 획 안쪽의 빈 곳이에요.",
      "세리프는 획 끝에 붙은 짧은 획이에요. 색을 칠한 곳은 B의 위아래에 있는 빈 공간이에요.",
    ],
    review: 3,
  },
  {
    topic: "가변 폰트",
    ask: "폰트 파일은 하나예요. 두 줄의 굵기가 왜 다를까요?",
    options: [
      "아래 줄의 글자 크기를 키웠어요",
      "아래 줄에 다른 폰트 파일을 썼어요",
      "한 파일에서 서로 다른 굵기를 골랐어요",
    ],
    answer: 2,
    why: [
      "두 줄의 글자 크기를 확인하세요. 같은 크기에서도 획을 더 두껍게 만들 수 있어요.",
      "두 줄에 표시된 파일 이름을 비교하세요. 이 예시에서는 파일 하나를 함께 쓰고 있어요.",
      "이 가변 폰트 한 개로 위는 350, 아래는 750을 골랐어요. 이렇게 굵기를 바꾸는 항목이 굵기 축(wght)이에요.",
    ],
    review: 4,
  },
];
export const references = {
  krds: ["한국 KRDS · 타이포그래피", "https://www.krds.go.kr/html/site/style/style_03.html"],
  us: ["미국 USWDS · Typography", "https://designsystem.digital.gov/components/typography/"],
  wcag: [
    "W3C · WCAG 2.2 글자 간격 기준 해설",
    "https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html",
  ],
  axis: [
    "OpenType · 굵기 축 wght",
    "https://learn.microsoft.com/en-us/typography/opentype/spec/dvaraxistag_wght",
  ],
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
  face: [
    "서체",
    "일상에서는 글꼴이나 폰트라고도 부릅니다. 여기서는 모양을 설명할 때 서체라고 씁니다.",
  ],
  font: [
    "폰트 · 글꼴",
    "한 서체를 굵기별 파일로 나눌 수도 있고, 한 파일에 여러 굵기를 담을 수도 있어요.",
  ],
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
