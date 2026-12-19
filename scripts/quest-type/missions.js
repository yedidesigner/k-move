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
// Keep the first A anchored. A pair adjustment translates V and the entire suffix together.
export function word(pair, all) {
  return `<span class="word" style="letter-spacing:${all / 1000}em"><span class="initial">A<span style="margin-left:${pair / 1000}em">V</span></span>ENUE</span>`;
}
export const settings = { pair: -80, all: 60 };
const tasks = [
  {
    title: "A와 V 사이만 좁혀 보세요",
    goal: "제목의 첫 글자가 떨어져 보일 때, 나머지 간격을 유지하면서 한 단어로 읽히게 하는 연습이에요.",
    label: "커닝 · Kerning",
    key: "pair",
    action: "막대를 왼쪽으로 옮겨 A와 V 아래의 선 길이를 맞춰 보세요.",
    clue: "첫 A는 움직이지 않아요. V가 왼쪽으로 이동하도록 막대를 옮겨 보세요.",
    reveal: "커닝을 −80으로 맞추세요. 트래킹은 0으로 둡니다.",
  },
  {
    title: "제목 전체의 간격을 넓혀 보세요",
    goal: "전시 제목에 여유를 주려고 해요. 다섯 틈을 함께 넓히고, 한 단어로 읽히는지도 살펴보세요.",
    label: "트래킹 · Tracking",
    key: "all",
    action: "막대를 오른쪽으로 옮겨 두 줄의 마지막 E를 맞춰 보세요.",
    clue: "첫 A는 그대로 두고 마지막 E가 오른쪽으로 이동하도록 막대를 옮겨 보세요.",
    reveal: "트래킹을 +60으로 맞추세요. 커닝은 0으로 둡니다.",
  },
];
export function labPaper(n, pair, all) {
  const target = n === 0 ? word(settings.pair, 0) : word(0, settings.all);
  return `<div class="proofing ${n ? "whole" : "two"}">
    <figure><figcaption>따라 만들 예시</figcaption><div>${target}</div></figure>
    <figure><figcaption>내가 조정한 글자</figcaption><div class="layers"><div id="edited">${word(pair, all)}</div><div id="trace" aria-hidden="true" hidden>${target}</div></div></figure>
    <p>${tasks[n].action}</p></div>`;
}
export const hintFor = (index, reveal) => tasks[index][reveal ? "reveal" : "clue"];
function matchView(n, s) {
  const task = tasks[n],
    other = tasks[1 - n];
  const slider = ({ key, label }) =>
    range(
      key,
      label + (key === "pair" ? " · AV 한 쌍" : " · 제목 전체"),
      key === "pair" ? -120 : -40,
      120,
      s[key],
      10,
    );
  return `<div class="k">디자인 실습실　 ${n + 1} / 3　 ·　 예시 따라 만들기</div>
 <h1>${task.title}</h1><p class="action">${task.goal}</p>
 ${labPaper(n, s.pair, s.all)}
 <div class="tools">${slider(task)}
 <details id="alternate" ${s[other.key] ? "open" : ""}><summary>다른 간격도 비교해 보기</summary>
 ${slider(other)}
 <p>10은 글자 크기의 1%예요. 예시를 따라 만들 때는 이 막대를 0에 두세요. 실제 작업에서는 글자 모양에 맞게 조절해요.</p>
 </details></div>
 <div class="row checks">${button("overlay", "예시와 겹쳐 보기")}${button("hint", "힌트")}${button("check", "간격 확인하기", "primary")}</div>
 <p id="clue" role="status" hidden></p>${status}`;
}
const judgment = (s) => `<div class="k">디자인 실습실　 3 / 3　 ·　 나의 선택　 ·　 채점 없음</div>
 <h1>이 글에는 어떤 줄 높이가 어울릴까요?</h1>
 <p class="action">글의 용도를 고르고 줄 높이를 바꿔 보세요. 두 줄이 한 묶음으로 보이는지, 다음 줄을 찾기 편한지 살펴보세요.</p>
 <div class="presets brief" role="group" aria-label="글의 용도">${briefs.map((b, i) => button("brief" + i, b.name)).join("")}</div>
 <div class="twins paragraphs"><figure><figcaption id="refmeta"></figcaption><p id="reftext"></p></figure><figure><figcaption id="mymeta"></figcaption><p id="mytext"></p></figure></div>
 <small id="measure" role="status"></small>
 <div class="tune"><div>${range("lh", "줄 높이", 110, 210, s.lh, 5)}</div>${presets("lh", s.lh)}</div>
 <h3>이 간격을 고른 이유는 무엇인가요?</h3>
 <div class="row decisions"><div class="reasons" role="group" aria-label="줄 높이를 선택한 이유">${reasons.map((v, i) => `<button data-opt="${i}" aria-pressed="false">${v}</button>`).join("")}</div>
 ${button("check", "내 선택 살펴보기", "primary", true)}</div>${status}`;
const proof = (n) =>
  [
    `<div class="twins tone">${[0, -0.12].map((v, i) => `<figure><figcaption>조정 ${i ? "후" : "전"}</figcaption><div><span>T<span style="margin-left:${v}em">o</span></span>ne</div></figure>`).join("")}</div>`,
    `<div class="single">${counter("B", true)}</div>`,
    `<div class="evidence">${[350, 750].map((v) => `<figure><div style="font-weight:${v}">봄 전시</div><figcaption>크기 40px　·　<b>굵기 ${v}</b></figcaption></figure>`).join("")}</div>`,
  ][n];
const captions = [
  "밑줄 친 T와 o 사이만 좁아졌어요. o와 n 사이는 그대로예요.",
  "위쪽과 아래쪽의 주황색 두 곳을 보세요. 두 공간 모두 획으로 둘러싸여 있어요.",
  "같은 파일에서 크기는 40px로 두고, 굵기만 350에서 750으로 바꿨어요.",
];
export function missionView(s, trial) {
  const p = s.p,
    n = p - 11,
    q = quiz[p - 14],
    done = p === 17;
  if (p === 8 || done)
    return `<div class="finish">${cover}<div>${owl}<div class="k">${done ? "A06　 /　 소장 기록" : "A06　 /　 독서 완료"}</div><h1>${done ? (s.duplicate ? "복습을 마쳤어요" : "내 책장에 담았어요") : "《글자를 읽는 눈》을 다 읽었어요!"}</h1>${done ? `<p>${s.duplicate ? "이미 소장한 책이라 보상은 한 번만 지급돼요." : `첫 소장　<strong>+1권　+${s.award}P</strong>`}</p><p>현재 소장 ${s.engine.booksCount}권　·　${s.engine.pointsBalance}P</p><p>따라쓰기 2문장　·　실습 3개　·　퀴즈 3문제 통과</p><small>다시 시도한 문제 ${s.missed.length}개</small><p class="decision"><strong>내 디자인 메모</strong><br>${briefs[s.context].name}　·　줄 높이 ${s.lh}%<br>${reasons[s.reason]}</p><div class="row">${button("reread", "다시 읽기")}${button("retry", "미션 다시 풀기", "primary")}</div>` : `<p>시선의 순서, 글자의 모양, 글자와 줄 사이의 간격을 살펴봤어요. 이제 책을 덮고 직접 편집해 볼 차례예요.</p><ol><li>따라쓰기　 ·　핵심 문장 2개</li><li>디자인 실습실　 ·　예시 따라 만들기 2개와 직접 선택하기 1개</li><li>개념 확인 퀴즈　 ·　시각 문제 3개</li></ol><div class="row">${button("reread", "다시 읽기")}${button("next", labels[0] + " →", "primary")}</div>`}</div></div>`;
  const foot = `<div class="bottom">${button("prev", "← 이전")}${p === 13 ? button("guides", "공식 가이드 비교", "quiet") : ""}${button("next", trial && [10, 13, 16].includes(p) ? "체험 마치기" : labels[p - 8] + " →", "primary")}</div>`;
  if (p < 11) {
    const t = terms[p === 9 ? "kern" : "track"];
    return `<div class="notebook"><div class="k">따라쓰기　 ${p - 8} / 2</div><h1>${t.en} <span>${t.reading}</span></h1><p class="action">아래 문장을 마침표까지 따라 쓰세요. 띄어쓰기는 자유로워요.</p><div id="prompt" class="line">${copy[p - 9]}</div><input id="typing" type="text" aria-label="따라 쓸 문장" placeholder="여기에 따라 쓰세요" maxlength="100" autocomplete="off" spellcheck="false"><div class="coach">${owl}${status}</div>${foot}</div>`;
  }
  if (p < 14)
    return `<div class="workshop ${n === 2 ? "judgment" : "matching"}">${n < 2 ? matchView(n, s) : judgment(s)}${foot}</div>`;
  return `<div class="quiz"><div class="k">개념 확인 퀴즈　 ${p - 13} / 3　 ·　 ${q.topic}</div><h1>${q.ask}</h1>
  <div class="board">${p === 16 ? "<small>PretendardVariable.woff2</small>" : ""}${proof(p - 14)}
  <p id="evidenceNote" hidden>${captions[p - 14]}</p></div>
  <p class="action">정답을 하나 선택한 뒤 확인하세요.</p>
  <div class="answers" role="group" aria-label="퀴즈 보기">${answerButtons(q.options)}</div>
  <div class="row checks">${button("review", "관련 개념 다시 보기", "quiet")}${button("check", "정답 확인", "primary", true)}</div>${status}${foot}</div>`;
}
