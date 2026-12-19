// R7 keeps the original eight chapter IDs. Display order in the three-page
// study is deliberately not used for progress, hints, or mission evidence.
import { reading as classicSpread } from "../review/edition43.js";
import { chapters, link } from "../content.js";
import { activityDone } from "../guidance.js";
import { button, range, presets, pick, specimen } from "../plates.js";
import { title, letters } from "../review/lessons.js";
import { definition, reviewTerms, pages } from "../review/usage.js";

// One record drives both the printed lesson and the lookup copy.
// Changing a use case here cannot leave a second, hidden version behind.
export const vocabulary = {
  ...reviewTerms,
  weight: {
    ...reviewTerms.weight,
    meaning:
      "획 굵기는 글자를 이루는 선의 굵기예요. 글자 크기가 같아도 획이 굵을수록 글자가 더 짙게 보여요.",
    use: "전시 안내에서 제목만 굵게 잡으면 크기를 키우지 않고도 본문과 구분할 수 있어요.",
  },
  counter: {
    ...reviewTerms.counter,
    meaning: __FACING__
      ? "글자의 획이 전부 또는 일부를 둘러싼 빈 곳이에요. 이 예시에서는 완전히 닫힌 속공간만 세어 봅니다."
      : "글자의 획이 전부 또는 일부를 둘러싼 빈 곳이에요. 아래에서는 완전히 닫힌 속공간만 세어 봅니다.",
    use: "작은 예매 번호를 디자인할 때는 8의 위아래 빈 곳이 뭉개지지 않고 0과 구별되는지 확인해요.",
  },
  axis: {
    ...reviewTerms.axis,
    meaning: "획의 굵기를 조절하는 항목이에요. 폰트 안에서는 wght라는 이름으로 표시해요.",
    use: "제목이 700에서는 무겁고 400에서는 가볍다면 그 사이의 굵기도 시험해 보세요.",
  },
  variable: {
    ...reviewTerms.variable,
    use: "한 파일로 제목과 본문의 굵기를 다르게 쓰려면 그 폰트가 굵기 조절을 지원하는지 확인해요.",
  },
  serif: {
    ...reviewTerms.serif,
    ko: "획 끝 장식",
    meaning:
      "글자의 주요 획 끝에 붙은 짧은 획이에요. 이런 마무리가 있는 서체를 세리프체라고도 해요.",
    use: "영문 로고에 쓸 서체를 고를 때 획 끝이 얇게 휘는지, 두꺼운 판처럼 뻗는지 비교해요.",
  },
  sans: {
    ...reviewTerms.sans,
    meaning: "주요 획 끝에 세리프가 없는 서체예요. 프랑스어 sans는 ‘없는’이라는 뜻이에요.",
    use: "단순한 윤곽의 안내판을 만들 때 후보로 두고, 멀리서도 I와 l이 구별되는지 살펴보세요.",
  },
  staticFont: {
    ...reviewTerms.staticFont,
    meaning: "굵기나 너비가 한 가지로 정해진 폰트예요.",
    use: "이 초대장에서는 제목에 Bold 파일을, 일정에 Regular 파일을 써요.",
  },
  spacing: {
    ...reviewTerms.spacing,
    use: "“자간을 줄여 주세요”라는 요청을 받으면 한 쌍인지, 제목 전체인지 먼저 확인해요.",
  },
  baseline: {
    ...reviewTerms.baseline,
    meaning: "글자를 나란히 놓을 때 기준이 되는 가상의 선이에요.",
    use: "두 단으로 나뉜 본문에서 양쪽 글줄이 같은 높이에 놓였는지 살펴봐요.",
  },
  height: {
    ...reviewTerms.height,
    meaning: "웹에서 가로로 쓴 글 한 줄이 차지하는 높이예요. 글자 자체의 높이도 포함해요.",
    use: "웹 본문의 글자가 16px라면 줄 높이를 1.5배로 설정해 24px 간격으로 읽어 볼 수 있어요.",
  },
  leading: {
    ...reviewTerms.leading,
    meaning: "편집 디자인에서 보통 한 줄의 기준선부터 다음 줄의 기준선까지의 거리를 말해요.",
    use: "전시 도록의 본문을 편집할 때 행간을 일정하게 맞춰 글줄이 고르게 이어지게 해요.",
  },
};

const lessons = [
  {
    ...pages[0],
    refs: ["krds", "us", "wcag"],
    source: "초대장 두 장은 이 수업을 위해 만들었어요. 날짜 크기만 바꿔 읽는 순서를 비교해 보세요.",
  },
  {
    ...pages[1],
    extra: "staticFont",
    refs: ["pret", "variable"],
    source:
      "Bloom Study는 Pretendard에서 ‘봄 전시 안내’에 필요한 글자만 추린 수업용 정적 폰트 세 벌이에요. 05장에서는 같은 문구를 한 파일로 표시해요.",
  },
  {
    question: "크기를 그대로 두고 제목을 강조하려면?",
    refs: ["krds", "axis"],
    source:
      "KRDS 표준형은 제목과 본문에 700과 400을 사용해 대비를 줍니다. 이 표본에서도 그 차이를 시험해요. 숫자가 같아도 서체에 따라 보이는 굵기는 달라요.",
  },
  {
    question: "숫자 8 안에는 빈 곳이 몇 개 있을까요?",
    refs: ["pret"],
    source:
      "O, P, B, 8은 Pretendard의 실제 글자 윤곽이에요. 색으로 표시하는 부분은 그 안에 완전히 닫힌 속공간이에요.",
  },
  {
    question: "파일 하나로 굵기를 어떻게 바꿀까요?",
    refs: ["variable", "axis", "pret"],
    source:
      "예시의 Pretendard Variable은 굵기 축을 지원해요. 다른 가변 폰트는 너비나 기울기 등 조절할 수 있는 항목과 범위가 다를 수 있어요.",
  },
  {
    question: "세로획 끝에 짧은 획이 붙은 글자는?",
    refs: ["pret", "deja"],
    source:
      "A는 Pretendard, B는 DejaVu Serif의 윤곽입니다. 같은 높이로 맞춰도 글자의 너비와 획 굵기는 달라요. 서체를 분류할 때는 여러 글자를 함께 확인해요.",
  },
  {
    ...pages[6],
    extra: "spacing",
    refs: ["spacing"],
    source:
      "자동 커닝을 끈 AVA에 간격 차이를 적용했어요. 숫자는 이 표본의 기본 간격에 더하거나 뺀 값입니다. 한 쌍의 간격을 줄이면 뒤의 글자도 함께 움직여요.",
  },
  {
    question: "줄 높이를 바꾸면 줄바꿈도 달라질까요?",
    extra: "baseline",
    refs: ["leading", "height", "krds", "us", "wcag"],
    source:
      "이 예시에서는 크기와 서체가 같은 본문만 사용해요. 가로선은 각 줄이 차지하는 영역의 경계예요. 글자 정렬에 쓰는 기준선은 그 안에 있어요.",
  },
];

const keys = (p) => (p === 4 ? ["variable", "axis"] : chapters[p][2]);
const termsFor = (p) => [...keys(p), ...(lessons[p].extra ? [lessons[p].extra] : [])];
const term = (k) => definition(k, false, false, vocabulary);
const leaf = (cls, html) => `<section class="folio ${cls}">${html}</section>`;
const tab = (id, name, on) => `<button id="${id}" aria-pressed="${on}">${name}</button>`;

export function glossary(p, ref) {
  const active = p < 8 ? termsFor(p) : [];
  const all = [...active, ...Object.keys(vocabulary).filter((k) => !active.includes(k))];
  return `<p>영어 원어　·　한글 읽기　·　한국어 뜻</p>${all
    .map((k) => {
      const t = vocabulary[k];
      return `<details id="g-${k}" ${active.includes(k) ? "open" : ""}><summary><b lang="en">${t.en}</b>　${t.reading} · ${t.ko}</summary>
      <p class="definition">${t.meaning}</p><p class="useCase"><b>쓰임</b>　<span>${t.use}</span></p>
      ${t.caution ? `<p class="glossNote">${t.caution}</p>` : ""}
      <div class="row">${t.related.map((id) => `<button data-see="${id}">${vocabulary[id].en} ↗</button>`).join("")}</div></details>`;
    })
    .join("")}${ref}`;
}

export function sourcePanel(p) {
  const t = lessons[p];
  return `<div class="citation"><p>${t.source}</p>${t.refs.map(link).join("")}<small>참고 사이트는 인터넷이 연결된 새 탭에서 열립니다.</small></div>`;
}

function hierarchy(s, item) {
  return `${__FACING__ ? "" : item.art(s)}<div class="purposes"><div class="reasoning">
    <h3>${item.heading}</h3><p>${item.takeaway}</p>
    <div class="meter">${range("ratio", "A와 비교한 B의 날짜 크기", 1, 1.6, s.ratio, 0.1)}</div>
    <div id="reveal"><p id="feedback" aria-live="polite"></p></div></div></div>`;
}

export function setRatio(root, s) {
  const b = root.querySelector(".large .when");
  if (b) b.style.fontSize = 8.5 * s.ratio + "cqw";
  const el = root.querySelector("#feedback");
  const value = s.ratio.toFixed(1) + "배";
  if (el) {
    root.querySelector("#ratioVal").textContent = value;
    el.textContent =
      s.choice == null
        ? s.ratio === 1
          ? "두 날짜가 같은 크기예요. B의 날짜만 키워 보세요."
          : "날짜를 먼저 찾은 초대장을 눌러 보세요. 어느 쪽을 골라도 좋아요."
        : "AB"[s.choice] +
          "를 골랐어요. " +
          (s.ratio === 1
            ? "두 날짜의 크기가 같아요. B의 날짜만 키우면 시선이 달라지나요?"
            : "날짜를 찾기 전에 어떤 정보가 먼저 눈에 들어왔나요?");
  }
  return value;
}

export function drawGaps(root, v) {
  const px = (n) => (n > 0 ? "+" : "") + n + "px";
  for (let i = 0; i < 2; i++) {
    root.querySelector("#av" + (i + 1)).innerHTML = letters(i === 0, v);
    root.querySelector("#gap" + i).innerHTML =
      `<span>A–V　${px(v)}</span><span>V–A　${px(i ? v : 0)}</span>`;
  }
  return px(v);
}

function weight() {
  const text = "<u>전</u>시 안내";
  return `<div class="twins weights"><figure><figcaption>Regular　400</figcaption><div>${text}</div></figure>
    <figure><figcaption id="weightB">Bold　700</figcaption><div id="secondWeight" style="font-weight:700">${text}</div></figure></div>
    <div class="weightControl">${button("switch", "같은 굵기로 보기")}<p id="weightNote" aria-live="polite">밑줄 친 ‘전’의 가로획을 비교해 보세요. 두 글자의 크기와 서체는 같아요.</p></div>`;
}
function counterStudy(s) {
  return `<div class="counterStudy">
     <div class="counterPaper"><div id="counter"></div></div>
     <div class="counterTools"><h3>획 안쪽을 살펴보세요</h3><p>글자를 고른 뒤 ‘속공간 표시’를 누르세요. 표시를 켜 둔 채로 다른 글자와 비교할 수 있어요.</p>
       <div class="presets alphabet" role="group" aria-label="글자 고르기">${[..."OPB8"].map((ch) => tab("c" + ch, ch, s.ch === ch)).join("")}</div>
       <div class="fillLine">${button("fill", "속공간 표시")}<span id="count" role="status"></span></div>
     </div></div>`;
}
function variable(s) {
  return `<div class="varStudy">
    <div class="variable"><small lang="en">PretendardVariable.woff2</small><div id="sample">봄 전시</div><div id="smallSample">봄 전시 안내</div></div>
    <div class="meter">${range("weight", "굵기 축 · wght", 100, 900, s.weight, 10)}
      <div class="presets">${[300, 450, 700, 900].map((n) => tab("w" + n, n, s.weight === n)).join("")}</div>
      <p>굵기를 바꿔 보세요. 작은 ‘봄’의 ㅁ 안쪽도 또렷하게 보이나요?</p>
    </div>
  </div>`;
}
function serifStudy(s) {
  const message = s.glyph == null ? "" : pick(s.glyph, activityDone(s, 5));
  return `<div class="serifStudy">
    <div><div id="glyphs" class="pair glyphs ${s.glyph == null ? "" : "marked"}" role="group" aria-label="세리프가 있는 표본 고르기">
      ${[0, 1].map((i) => `<button class="plate" data-opt="${i}" aria-pressed="${s.glyph === i}"><span id="glyph${i}">${specimen(i)}</span><span class="pick">표본 ${"AB"[i]}<span>선택</span></span></button>`).join("")}
    </div></div>
    <div><h3>세리프가 있는 표본을 눌러 보세요</h3><p>H의 가운데 가로획은 두 기둥을 이어요. 위아래 끝만 보려면 I로 바꿔 보세요.</p>
    <div class="presets letters">${tab("H", "H 비교", true)}${tab("I", "I 비교", false)}${button("zoom", "획 끝 확대")}</div>
    <div class="feedback" id="feedback" aria-live="polite" ${message ? "" : "hidden"}>${message}</div>
    </div></div>`;
}
function heightStudy(s) {
  return `<div class="heightStudy">
     <div><div class="sheetMeta"><b>본문 16px</b><span id="readout" role="status"></span>${button("lines", "줄 경계 숨기기", "quiet")}</div>
     <div class="gridlines" style="--lh:${(16 * s.leading) / 100}px" id="paragraph">작은 인쇄실 문을 열자 잉크 냄새가 났습니다. 창가에는 초대장 두 장이 놓여 있었습니다. 글자 크기는 같았지만 줄 사이의 여백이 달랐습니다.</div></div>
     <div class="meter">${range("leading", "줄 높이", 115, 200, s.leading, 5)}${presets("leading", s.leading)}
     <p>가로선은 줄의 경계예요. 줄 높이를 바꿔도 둘째 줄은 같은 단어로 시작해요.</p></div>
   </div>`;
}

const takeaway = (heading, body) =>
  `<div class="reasoning"><h3>${heading}</h3><p>${body}</p></div>`;

// Two paper faces share R7's term, example and activity data. Page numbers
// are physical folios. Chapter IDs and mission destinations remain unchanged.
function facingPages(s, illustration, caption) {
  const p = s.p,
    item = lessons[p],
    [en, ko] = chapters[p],
    ids = termsFor(p);
  const heading = `<h1>${item.question}</h1>`;
  let left = heading + illustration,
    foot = "";
  if (p === 0) {
    left = `<h1>전시 날짜를 찾아보세요</h1><p class="action">${item.prompt}</p>${item.art(s)}`;
    foot = hierarchy(s, item);
  } else if (p === 1) {
    left = classicSpread(s)[0] + `<p class="reflection">${caption}</p>`;
  } else if (p === 6) {
    left += `<p class="reflection">${caption}</p>`;
  } else if (p === 7) {
    left += caption;
  } else if (caption) {
    foot = caption;
  }
  return `<section class="visualPage" data-num="${p * 2 + 1}" aria-label="${ko} · 관찰과 활동">
    <div class="k">0${p + 1}　 /　 ${ko}</div>${left}</section>
    <section class="textPage ${ids.length === 1 ? "singleTopic" : ids.length === 3 ? "threeTerms" : "twoTerms"}" data-num="${p * 2 + 2}" aria-label="${ko} · 개념과 쓰임">
    <div class="k">글자를 읽는 눈　 /　 개념과 쓰임</div>
    ${ids.length === 1 ? "" : `<h2 class="subject" lang="en">${en}</h2>`}
    <div class="printTerms">${ids.map(term).join("")}</div>
    ${foot ? `<aside class="afterword">${foot}</aside>` : ""}</section>`;
}

export function spread(s) {
  const p = s.p,
    item = lessons[p],
    ids = keys(p);
  const intro = title("0" + (p + 1), item.question);
  const vocabularyBlock =
    ids.length === 1 ? term(ids[0]) : `<div class="termDuo">${ids.map(term).join("")}</div>`;
  const lead = leaf(ids.length === 1 ? "usageIntro" : "duoIntro", intro + vocabularyBlock);
  let illustration,
    caption = "",
    cls = "";
  switch (p) {
    case 0:
      if (__FACING__) return facingPages(s);
      return lead + leaf("invitation", hierarchy(s, item));
    case 1:
      cls = "fontLesson";
      illustration = item.art(s);
      caption =
        "세 파일 모두 Bloom Study라는 한 서체를 담고 있어요. 같은 서체로 굵기를 달리하면 제목과 일정을 구분하면서 통일감을 줄 수 있어요.";
      break;
    case 2:
      illustration = weight();
      caption = takeaway(
        "제목과 본문을 구분할 때",
        "두 줄의 굵기를 같게 바꿨을 때 어느 쪽이 제목처럼 보이나요? 굵기 차이가 작다면 글자 크기나 여백으로도 역할을 구분할 수 있어요.",
      );
      break;
    case 3:
      illustration = counterStudy(s);
      caption = takeaway(
        "작게 인쇄할 때도 다시 확인하세요",
        "큰 숫자에서 보이던 작은 틈이 입장권에서는 메워져 보일 수 있어요. 실제 크기에서 08과 88을 번갈아 읽어 보세요.",
      );
      break;
    case 4:
      illustration = variable(s);
      caption = takeaway(
        "02장의 파일과 비교하면",
        "여기서는 파일 이름이 그대로예요. 이 폰트는 100부터 900까지 굵기를 바꿀 수 있어요. 조절할 수 있는 항목과 범위는 폰트마다 달라요.",
      );
      break;
    case 5:
      illustration = serifStudy(s);
      break;
    case 6:
      cls = "gapLesson";
      illustration = item.art(s);
      caption = item.note;
      break;
    case 7:
      illustration = heightStudy(s);
      caption = `<div class="closing">${button("example", "공식 가이드 비교", "quiet")}<div id="timer"></div></div>`;
      break;
    default:
      throw new RangeError("타이포그래피 책의 범위를 벗어났습니다.");
  }
  if (__FACING__) return facingPages(s, illustration, caption);
  const extra = item.extra ? `<div class="relatedTerm">${term(item.extra)}</div>` : "";
  return (
    lead +
    leaf(
      "labBlock " + cls,
      illustration + extra + (caption ? `<div class="conclusion">${caption}</div>` : ""),
    )
  );
}
