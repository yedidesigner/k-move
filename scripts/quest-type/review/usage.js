// A reversible, two-layout study. The original comparison and live LMS share no state with it.
import { chapters, terms } from "../content.js";
import { range } from "../plates.js";
import { reading as originalSpread } from "./edition43.js";
import { fontSample, gapSample, invitations, title } from "./lessons.js";

// Keep both layouts and the glossary on the very same record. Adapt the logo
// to the letters shown in this preview without editing the archived AVE example.
export const reviewTerms = {
  ...terms,
  hierarchy: {
    ...terms.hierarchy,
    meaning:
      terms.hierarchy.meaning + " 글자의 크기나 굵기, 색의 대비로 강조할 정보를 정할 수 있어요.",
  },
  kern: {
    ...terms.kern,
    use: "로고 ‘AVA’에서 첫 A와 V가 벌어져 보이면 그 사이만 좁히고, 뒤의 V와 A 사이는 그대로 둡니다.",
  },
};

export const pages = {
  1: {
    number: "01",
    question: "같은 서체인데, 왜 파일이 다를까요?",
    art: fontSample,
    heading: "한 서체로 제목과 일정을 구분하려면",
    takeaway:
      "제목은 굵게(Bold), 일정은 보통 굵기(Regular)로 쓰면 초대장에 통일감을 주면서 제목을 강조할 수 있어요.",
    note: "이 예시의 정적 폰트는 굵기마다 파일이 달라요. 가변 폰트는 한 파일에 여러 굵기를 담을 수 있어요.",
  },
  6: {
    number: "02",
    question: "“자간을 줄여 주세요.” 어디를 좁힐까요?",
    art: gapSample,
    heading: "수정 요청을 받았다면",
    takeaway:
      "실무에서 ‘자간’은 글자 사이의 간격을 두루 가리켜요. “A와 V 사이만 좁힐까요, 제목 전체를 좁힐까요?”라고 물어보세요.",
    note: "V와 마지막 A 사이까지 바뀌는 쪽이 트래킹이에요. 너무 벌리면 한 단어가 흩어져 보일 수 있어요.",
  },
  0: {
    number: "03",
    question: "초대장을 받는 사람은 무엇부터 볼까요?",
    prompt: "날짜를 먼저 찾은 초대장을 눌러 보세요.",
    art: invitations,
    heading: "날짜를 키울수록 좋을까요?",
    takeaway:
      "날짜를 키우면 제목과 날짜가 비슷하게 눈에 띄어 시선이 나뉠 수도 있어요. 사진과 문구를 그대로 두고 날짜의 크기만 바꿔 보세요.",
  },
};

export function definition(key, single, book, vocabulary = reviewTerms) {
  const t = vocabulary[key];
  const label = book && single ? "" : `<span lang="en">${t.en}</span>`;
  return `<div class="usageTerm" data-key="${key}">
    <h2>${label}<span>${t.reading} <i>·</i> ${t.ko}</span></h2>
    <p data-concept>${t.meaning}</p>
    <div class="usageText"><b>쓰임</b><p data-use>${t.use}</p></div>
  </div>`;
}

function applications(s, lesson) {
  const controls =
    s.p === 0
      ? `<div class="meter">${range("ratio", "A와 비교한 B의 날짜 크기", 1, 1.6, s.ratio, 0.1)}</div><p id="feedback" aria-live="polite"></p>`
      : "";
  return `<div class="reasoning"><h3>${lesson.heading}</h3><p>${lesson.takeaway}</p>${controls}</div>`;
}

export function usageSpread(s, edition) {
  const item = pages[s.p];
  const [en, ko, ids] = chapters[s.p];
  const book = edition === "4.3";
  const concepts = ids.map((id) => definition(id, ids.length === 1, book)).join("");
  const use = applications(s, item);
  const note = item.note ? `<p data-why>${item.note}</p>` : "";
  if (book) {
    const art =
      s.p === 0
        ? `<h1>전시 날짜를 찾아보세요</h1><p class="action">${item.prompt}</p>${item.art(s)}`
        : originalSpread(s)[0];
    return `<section class="visualLeaf" data-num="${Number(item.number) * 2 - 1}"><div class="k">${item.number}　 /　 ${ko}</div>${art}</section>
      <section class="conceptLeaf" data-num="${Number(item.number) * 2}"><div class="k">글자를 읽는 눈　 /　 개념과 쓰임</div>
      <h1 lang="en">${en}</h1>${concepts}${note}${use}</section>`;
  }
  const intro = title(item.number, item.question);
  if (s.p === 0)
    return `<section class="folio usageIntro">${intro}${concepts}</section>
     <section class="folio invitation">${item.art(s)}<div class="purposes">${use}</div></section>`;
  return `<section class="folio ${s.p === 1 ? "fontLesson" : "gapLesson"}">${intro}<div class="termDuo">${concepts}</div>${item.art(s)}</section>
     <section class="folio practiceCopy">${use}${note}</section>`;
}
