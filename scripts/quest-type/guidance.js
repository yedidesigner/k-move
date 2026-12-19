// Order follows the eight A06 spreads. The weight explanation is a free read.
// Store stable activity ids separately from mutable display/answer values.
export const activities = [
  [
    "poster",
    "초대장 선택",
    "#posters",
    "날짜를 먼저 찾은 초대장을 눌러 보세요. 어느 쪽이든 좋아요.",
  ],
  [
    "font",
    "파일 비교",
    "#faces",
    "지금과 다른 굵기를 누르고 파일 이름이 어떻게 달라지는지 보세요.",
  ],
  null,
  [
    "counter",
    "속공간 확인",
    "#fill",
    "‘속공간 표시’를 눌러 획 안쪽에 색이 채워지는 곳을 찾아보세요.",
  ],
  ["weight", "굵기 변경", "#weight", "굵기 막대를 움직이거나 다른 숫자를 눌러 보세요."],
  [
    "serif",
    "세리프 찾기",
    "#glyphs",
    "두 표본 중 세로획 끝에 짧은 가로획이 붙은 글자를 눌러 보세요.",
  ],
  [
    "space",
    "간격 조절",
    "#space",
    "막대를 움직이거나 − 또는 +를 눌러 V 오른쪽의 간격을 비교하세요.",
  ],
  [
    "leading",
    "줄 높이 변경",
    "#leading",
    "막대를 움직이거나 다른 비율을 눌러 줄 높이를 바꿔 보세요.",
  ],
];

export function activityDone(s, p) {
  return !activities[p] || s.activities.includes(activities[p][0]);
}

export function unfinished(s) {
  return activities.flatMap((_, i) => (s.visited.includes(i) && activityDone(s, i) ? [] : [i]));
}

// Never revoke a completed read, mission or award when opening an older local preview.
export function upgrade(s, wasComplete) {
  if (Array.isArray(s.activities)) return;
  s.activities = activities.flatMap((a) =>
    a &&
    (wasComplete || (a[0] === "poster" && s.choice != null) || (a[0] === "serif" && s.glyph === 1))
      ? [a[0]]
      : [],
  );
}

export function readingHint(s) {
  const [, , target, text] = activities[s.p];
  if (s.p === 5 && s.glyph === 0)
    return [
      target,
      "표본 A의 끝은 곧게 잘려 있어요. 양옆으로 뻗은 부분이 있는 글자를 다시 골라 보세요.",
    ];
  return [target, text];
}

// Keep grading in the mission. These cues only identify the next action.
export function missionHint(s, selected, checked, notebook) {
  if (s.p < 11) {
    return [
      "#typing",
      notebook.extra
        ? "문장 끝에 덧붙은 글자를 지워 주세요."
        : notebook.hasError
          ? "위 문장에서 표시된 글자를 보고 입력한 내용을 고쳐 보세요."
          : "이 입력란에 위 문장을 마침표까지 따라 써 보세요.",
    ];
  }
  if (s.p < 13) {
    const pair = s.p === 11;
    const other = pair ? s.all : s.pair;
    if (checked && other)
      return [
        pair ? "#all" : "#pair",
        (pair ? "전체 트래킹" : "AV 커닝") + "을 0으로 되돌리고 기준본과 다시 비교하세요.",
      ];
    if (checked || (!s.pair && !s.all))
      return [
        pair ? "#pair" : "#all",
        pair
          ? "Kerning 막대로 A와 V 사이만 좁힌 뒤 ‘기준본과 비교’를 누르세요."
          : "Tracking 막대로 전체 간격을 넓힌 뒤 ‘기준본과 비교’를 누르세요.",
      ];
    return ["#check", "‘기준본과 비교’를 눌러 조절한 간격을 확인하세요."];
  }
  if (s.p === 13)
    return selected == null
      ? [".reasons", "줄 높이를 정할 때 우선한 이유를 한 가지 고르세요. 정답은 없어요."]
      : ["#check", "‘내 선택 살펴보기’를 눌러 선택한 줄 높이의 효과를 살펴보세요."];
  if (checked) return [".answers", "해설을 참고해 보기를 다시 고른 뒤 ‘정답 확인’을 누르세요."];
  return selected == null
    ? [".answers", "보기 세 개 중 하나를 고른 뒤 ‘정답 확인’을 누르세요."]
    : ["#check", "‘정답 확인’을 눌러 선택한 답의 해설을 확인하세요."];
}

// One in-flow cue at a time. Keep it next to the actual control on stacked screens,
// with focus on the group (never on the correct answer), or the editable control.
let active;
export function clearCue() {
  if (!active) return;
  active.box.classList.remove("guided");
  active.focus.removeAttribute("aria-describedby");
  active.cue.remove();
  active = null;
}
export function showCue(selector, text) {
  clearCue();
  const focus = document.querySelector(selector);
  const box = focus.closest(".adjust") || focus;
  const cue = document.createElement("div");
  cue.id = "activityHint";
  cue.setAttribute("role", "status");
  const anchor = box.closest(".row") || box;
  anchor.after(cue);
  const title = document.createElement("b");
  title.textContent = "남은 활동";
  cue.append(title, document.createTextNode(text));
  box.classList.add("guided");
  if (!focus.matches("button,input")) focus.tabIndex = -1;
  focus.setAttribute("aria-describedby", cue.id);
  active = { box, focus, cue };
  focus.focus({ preventScroll: true });
  const top = box.getBoundingClientRect().top;
  const bottom = cue.getBoundingClientRect().bottom;
  if (top < 20 || bottom > innerHeight - 20) {
    const slack = Math.max(0, (innerHeight - (bottom - top)) / 2);
    window.scrollBy({
      top: top - Math.max(slack, 16),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }
}
