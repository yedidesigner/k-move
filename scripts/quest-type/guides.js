import { link } from "./content.js";
export const guides = {
  krds: {
    label: "한국",
    title: "KRDS · 공공 서비스의 제목과 본문",
    kind: "디자인 시스템의 표준형 예시",
    desc: "PC용 중간 제목은 24px, 기본 본문은 17px에 해당해요. 둘 다 줄 높이가 글자 크기의 150%라서 실제 한 줄 높이는 서로 달라요.",
    spec: [24, 36, 17, 25.5],
    alt: [22, 33, 17, 25.5],
    buttons: ["모바일 규격 보기", "PC 규격 보기"],
    take: "모바일에서는 제목이 22px로 줄어도 본문은 17px로 유지돼요. 같은 화면에서 제목과 설명을 얼마나 쉽게 구분할 수 있나요?",
  },
  us: {
    label: "미국",
    title: "USWDS · 글의 길이와 줄 높이",
    kind: "미국 연방 웹 디자인 지침",
    desc: "한두 줄 제목에는 1~1.35배, 긴 글에는 1.5배 이상을 권해요. 여기서는 16px 본문에서 줄 높이만 바꿔 봅니다.",
    spec: [24, 30, 16, 24],
    alt: [24, 30, 16, 20],
    buttons: ["본문을 1.25배로 좁혀 보기", "본문을 1.5배로 복원"],
    take: "1.25배는 비교를 위해 좁힌 값이에요. 글줄이 길어질수록 다음 줄의 시작을 찾기 쉬운지 살펴보세요.",
  },
  wcag: {
    label: "국제",
    title: "WCAG 2.2 · 간격을 바꿔도 읽히나요?",
    kind: "접근성 기준 1.4.12 · AA",
    desc: "사용자가 줄 높이 1.5배, 문단 뒤 간격 2배, 글자 간격 0.12배, 단어 간격 0.16배로 동시에 늘려도 내용과 기능을 잃지 않아야 해요. 값은 글자 크기를 기준으로 합니다.",
    spec: [22, 28, 16, 20],
    alt: [22, 33, 16, 24],
    buttons: ["네 가지 간격 함께 적용", "원래 간격 보기"],
    take: "문자와 기술이 지원하는 항목에 적용해요. 사용자가 간격을 바꾼 뒤에도 읽고 조작할 수 있는지를 살펴요. 처음부터 모든 글에 이 수치를 적용하라는 뜻은 아니에요. 표본에서 잘리거나 가려진 글이 있는지 확인하세요.",
  },
  gov: {
    label: "영국",
    title: "GOV.UK · 화면 크기에 따른 위계",
    kind: "영국 정부 서비스 글자 규격",
    desc: "큰 화면의 최상위 제목과 본문에 쓰는 규격 한 쌍입니다. 작은 화면용으로 바꾸면 제목은 작아지고 본문 크기는 유지돼요.",
    spec: [48, 50, 19, 25],
    alt: [32, 35, 19, 25],
    buttons: ["작은 화면 규격 보기", "큰 화면 규격 보기"],
    take: "짧은 제목은 줄 사이를 좁게 잡아도 한 덩어리로 읽을 수 있어요. 긴 설명은 다음 줄을 찾기 쉬운지도 함께 살펴보세요.",
  },
  ibm: {
    label: "IBM",
    title: "Carbon · 같은 크기, 다른 줄 높이",
    kind: "제품 디자인 시스템의 본문 예시",
    desc: "두 본문 스타일은 글자 크기가 14px로 같아요. 짧은 문단용 body-compact-01과 일반 본문용 body-01의 줄 높이를 비교하세요.",
    spec: [20, 26, 14, 18],
    alt: [20, 26, 14, 20],
    buttons: ["body-01 보기", "body-compact-01 보기"],
    take: "한 화면에 여러 안내를 모아 둘 때와 하나의 글을 오래 읽을 때 필요한 여백이 다를 수 있어요.",
  },
};
export function showGuides(modal, initial = "krds") {
  modal(
    "공식 가이드 비교",
    `<div class="presets countries">${Object.entries(guides)
      .map(([id, g]) => `<button id="ref-${id}">${g.label}</button>`)
      .join(
        "",
      )}</div><div id="guide"></div><small>공식 자료의 수치를 활용한 수업용 예시입니다. 문구와 서체는 수업에 맞춰 재구성했어요.</small>`,
  );
  function choose(id) {
    const g = guides[id];
    for (const k of Object.keys(guides))
      document.getElementById("ref-" + k).setAttribute("aria-pressed", id === k);
    document.getElementById("guide").innerHTML =
      `<small>${g.kind}</small><h3>${g.title}</h3><p>${g.desc}</p><div id="case" class="case" aria-live="polite"></div><button id="toggle"></button><p>${g.take}</p><div class="outlink">${link(id)}</div>`;
    let alt = false;
    function update() {
      const [a, h, b, l] = alt ? g.alt : g.spec,
        expanded = alt && id === "wcag",
        toggle = document.getElementById("toggle");
      const block = `letter-spacing:${expanded ? ".12em" : "0"};word-spacing:${expanded ? ".16em" : "0"};margin:0;margin-bottom:${expanded ? "2em" : ".5em"};`;
      document.getElementById("case").innerHTML =
        `<small>글자 크기 / 줄 높이<br>제목 ${a}px / ${h}px　·　본문 ${b}px / ${l}px</small>
 <div class="guideTitle" style="font:700 ${a}px/${h}px Quest;${block}margin-top:12px">예약 확인</div>
 <div style="font:400 ${b}px/${l}px Quest;${block}">전시장에 도착하면 입구에서 예약 문자를 보여 주세요. 현장에서 표를 받으실 수 있어요.</div><div style="font:400 ${b}px/${l}px Quest;${block}margin-bottom:0">전시실은 2층입니다.</div>`;
      toggle.textContent = g.buttons[+alt];
      toggle.onclick = () => {
        alt = !alt;
        update();
      };
    }
    update();
  }
  for (const id of Object.keys(guides))
    document.getElementById("ref-" + id).onclick = () => choose(id);
  choose(initial);
}
