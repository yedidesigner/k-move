import { quiz, copy, terms } from "./content.js";
import { briefs, reasons } from "./judgment.js";
import { button, range, counter, presets } from "./plates.js";
export const owl = '<img class="owl" alt="" src="OWL_IMAGE">';
const cover =
  '<div class="bookCover"><small>A06　 /　 TYPOGRAPHY</small>글자를 읽는 눈<i>Type in Bloom</i></div>';
const status = '<div role="status" id="feedback" class="feedback" hidden></div>';
const answerButtons = (items) =>
  items
    .map(
      (v, i) =>
        `<button data-opt="${i}" class="choice" aria-pressed="false"><b>${"ABC"[i]}</b>${v}</button>`,
    )
    .join("");
export const stage = (p) =>
  p < 8
    ? "독서"
    : p === 8
      ? "독서 완료"
      : p < 11
        ? "따라쓰기"
        : p < 14
          ? "디자인 실습실"
          : p < 17
            ? "개념 확인 퀴즈"
            : "내 책장";
export const labels = [
  "학습 미션 시작하기",
  "다음 문장",
  "실습실 입장",
  "다음 실습",
  "다음 실습",
  "퀴즈 시작",
  "다음 문제",
  "다음 문제",
  "내 책장에 담기",
];
export function word(pair, all) {
  return `<span class="word" style="letter-spacing:${all / 1000}em">A<span style="margin-left:${pair / 1000}em">V</span>ENUE</span>`;
}
export const settings = { pair: -80, all: 60 };
const labTitles = [
  "한 쌍만 좁히기",
  "제목의 간격 복원하기",
  "이 글에는 어떤 줄 높이가 어울릴까요?",
];
const labDesc = [
  "A와 V 사이만 좁혀 기준본과 맞추세요. V 뒤의 글자 간격은 그대로 두세요.",
  "기준본은 제목 전체에 같은 조정량을 더했습니다. 첫 글자를 맞춘 뒤 마지막 글자의 위치를 비교하세요.",
  "용도와 줄 높이를 고른 뒤 선택 이유를 표시해 보세요. 150%는 비교를 위한 출발점이에요.",
];
export function labPaper(n, pair, all) {
  const target = n === 0 ? word(settings.pair, 0) : word(0, settings.all);
  return `<div class="proofing"><div><small>기준본</small>${target}</div><div><small>내 시안</small><div id="edited">${word(pair, all)}</div><div id="trace" hidden>${target}</div></div></div>`;
}
const judgment = (s) => `<div class="desk"><div>
<div class="presets">${briefs.map((b, i) => button("brief" + i, b.name)).join("")}</div>
<div class="proofing prooftext"><div><small id="refmeta"></small><p id="reftext"></p></div><div><small id="mymeta"></small><p id="mytext"></p></div></div>
<small id="measure"></small></div><div>${range("lh", "내 시안 · 줄 높이", 110, 210, s.lh, 5)}${presets("lh", s.lh)}
<h3>무엇을 우선했나요?</h3><div class="reasons" role="group" aria-label="줄 높이를 선택한 이유">${reasons.map((v, i) => `<button data-opt="${i}" aria-pressed="false">${v}</button>`).join("")}</div>
<div class="row">${button("check", "내 선택 살펴보기", "primary", true)}${button("guides", "공식 가이드 비교")}</div>${status}</div></div>`;
const proof = (n) =>
  [
    `<div class="tone"><div><small>조정 전</small>Tone</div><div><small>조정 후</small>T<span style="margin-left:-.12em">o</span>ne</div></div>`,
    `<div class="single">${counter("B", true)}</div>`,
    `<div class="weights evidence">${[350, 750].map((v) => `<small>PretendardVariable.woff2<br>글자 크기 40px　·　굵기 ${v}</small><div style="font-weight:${v}">봄 전시</div>`).join("")}</div>`,
  ][n];
export function missionView(s, trial) {
  const p = s.p,
    n = p - 11,
    q = quiz[p - 14],
    done = p === 17;
  if (p === 8 || done)
    return `<div class="finish">${cover}<div>${owl}<div class="k">${done ? "A06　 /　 소장 기록" : "A06　 /　 독서 완료"}</div><h1>${done ? (s.duplicate ? "복습을 마쳤어요" : "내 책장에 담았어요") : "《글자를 읽는 눈》을 다 읽었어요!"}</h1>${done ? `<p>${s.duplicate ? "이미 소장한 책이라 보상은 한 번만 지급돼요." : `첫 소장　<strong>+1권　+${s.award}P</strong>`}</p><p>현재 소장 ${s.engine.booksCount}권　·　${s.engine.pointsBalance}P</p><p>따라쓰기 2문장　·　실습 3개　·　퀴즈 3문제 통과</p><small>다시 시도한 문제 ${s.missed.length}개</small><p class="decision"><strong>내 디자인 메모</strong><br>${briefs[s.context].name}　·　줄 높이 ${s.lh}%<br>${reasons[s.reason]}</p><div class="row">${button("reread", "다시 읽기")}${button("retry", "미션 다시 풀기", "primary")}</div>` : `<p>시선의 순서, 글자의 모양, 글자와 줄 사이의 간격을 살펴봤어요. 이제 책을 덮고 직접 편집해 볼 차례예요.</p><ol><li>따라쓰기　 ·　핵심 문장 2개</li><li>디자인 실습실　 ·　시안 재현 2개와 디자인 판단 1개</li><li>개념 확인 퀴즈　 ·　시각 문제 3개</li></ol><div class="row">${button("reread", "다시 읽기")}${button("next", labels[0] + " →", "primary")}</div>`}</div></div>`;
  const foot = `<div class="bottom">${button("prev", "← 이전")}${button("next", trial && [10, 13, 16].includes(p) ? "체험 마치기" : labels[p - 8] + " →", "primary")}</div>`;
  if (p < 11) {
    const t = terms[p === 9 ? "kern" : "track"];
    return `<div class="notebook"><div class="k">따라쓰기　 ${p - 8} / 2</div><h1>${t.en} <span>${t.reading}</span></h1><p class="action">아래 문장을 마침표까지 따라 쓰세요. 띄어쓰기는 자유로워요.</p><div id="prompt" class="line">${copy[p - 9]}</div><input id="typing" type="text" aria-label="따라 쓸 문장" placeholder="여기에 따라 쓰세요" maxlength="100" autocomplete="off" spellcheck="false"><div class="coach">${owl}${status}</div>${foot}</div>`;
  }
  if (p < 14) {
    const matching = `<div class="desk"><div>${n < 2 ? labPaper(n, s.pair, s.all) : ""}<p class="labhint">${n ? "글자가 넓게 펼쳐지면 제목에 여유가 생겨요. 너무 벌어지면 한 단어로 읽기 어려울 수 있어요." : "A와 V의 비스듬한 획 사이가 넓어 보일 수 있어요. 이 틈을 좁히면 두 글자가 더 단단히 묶여 보여요."}</p></div><div>${range("pair", "Kerning · AV", -120, 120, s.pair, 10)}${range("all", "Tracking · 전체", -40, 120, s.all, 10)}<small>10은 글자 크기의 1%예요. 이 과제에서는 기준본과 같은 값으로 맞춰 보세요.</small><div class="row">${button("overlay", "기준본 겹치기")}${button("hint", "힌트")}</div><p id="clue" class="action" hidden>기준본은 ${n ? "전체 자간을 +60으로" : "AV 커닝만 −80으로"} 조절했어요. 나머지 값은 0입니다.</p>${button("check", "기준본과 비교", "primary")}${status}</div></div>`;
    return `<div class="workshop"><div class="k">디자인 실습실　 ${n + 1} / 3　 ·　 ${n < 2 ? "기준본 재현" : "디자인 판단 · 채점 없음"}</div><h1>${labTitles[n]}</h1><p>${labDesc[n]}</p>${n < 2 ? matching : judgment(s)}${foot}</div>`;
  }
  return `<div class="quiz"><div class="k">개념 확인 퀴즈　 ${p - 13} / 3　 ·　 ${q.topic}</div><h1>${q.ask}</h1><div class="desk"><div class="board">${proof(p - 14)}</div><div><strong>정답을 하나 선택한 뒤 확인하세요.</strong><div class="answers" role="group" aria-label="퀴즈 보기">${answerButtons(q.options)}</div>${button("check", "정답 확인", "primary", true)}${status}<div class="more">${button("review", "관련 개념 다시 보기")}</div></div></div>${foot}</div>`;
}
