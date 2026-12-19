import { reading, button, poster, observe, counter, specimen, pick, spacing } from "./plates.js";
import { missionView, stage, word, settings, owl } from "./missions.js";
import { quiz, copy, terms, chapters, link, sources, references } from "./content.js";
import {
  createInitialAccountState,
  defaultGameSettings,
  recordReadingExposure,
  completeLibraryMission,
} from "../../src/quest/lib/engine";
import { prepareNotebook, notebookProgress } from "../../src/quest/lib/notebook";
const mission = __MISSION__,
  cfg = defaultGameSettings(),
  key = "guide:" + mission.contentKey,
  required = cfg.resource_read_seconds;
const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)],
  app = $("#app"),
  dialog = $("dialog");
let volatile = false,
  account = 0,
  model,
  composing = false,
  trial = false,
  stored,
  measure;
const storage = () => "quest:isolated:15:a06:v3:" + account;
const reset = () => ({
  texts: ["", ""],
  labs: [
    { pair: 0, all: 0 },
    { pair: 0, all: 0 },
  ],
  lh: 20,
  passed: [],
  missed: [],
  answers: [],
  high: 8,
});
const fresh = () => ({
  ...reset(),
  p: 0,
  mark: null,
  face: false,
  weight: 450,
  space: 4,
  ch: "O",
  choice: null,
  glyph: null,
  leading: 150,
  visited: [0],
  engine: createInitialAccountState("type-test-" + account, "가상 독자"),
});
function read() {
  try {
    return JSON.parse(localStorage.getItem(storage())) || fresh();
  } catch {
    volatile = true;
    return fresh();
  }
}
let s = read();
function save() {
  if (trial) return;
  try {
    localStorage.setItem(storage(), JSON.stringify(s));
  } catch {
    volatile = true;
    if ($("#notice")) $("#notice").textContent = "저장 공간이 없어 이 창에서만 진행됩니다.";
  }
}
const seconds = () => s.engine.readingProgress[key]?.activeSeconds || 0;
function tell(t, bad = false) {
  const el = $("#feedback");
  el.textContent = t;
  el.hidden = false;
  el.className = "feedback " + (bad ? "bad" : "");
}
function bind(id, fn) {
  if ($("#" + id)) $("#" + id).onclick = fn;
}
function type() {
  const v = notebookProgress(model, s.texts[s.p - 9], composing);
  $("#prompt").innerHTML = "<span>" + v.before + "</span><mark>" + v.current + "</mark>" + v.after;
  tell(
    v.matched
      ? "잘 썼어요. " + (s.p === 9 ? "한 쌍의 간격을 조절했어요." : "선택 범위 전체가 바뀌어요.")
      : v.hasError
        ? v.extra
          ? "마지막에 더 입력한 글자를 지워 주세요."
          : "표시된 글자부터 다시 확인해 보세요."
        : "입력한 글자 " + v.correct + " / " + v.total,
    v.hasError,
  );
  sync();
  if (!composing) {
    if (!v.matched) s.high = Math.min(s.high, s.p);
    save();
  }
}
function slide(id, action) {
  const el = $("#" + id);
  if (!el) return;
  const apply = () => {
    $("#" + id + "Val").textContent = action(s[id]);
    el.setAttribute("aria-valuetext", $("#" + id + "Val").textContent);
  };
  el.oninput = () => {
    s[id] = +el.value;
    if (s.p === 11 || s.p === 12) s.labs[s.p - 11][id] = s[id];
    apply();
    save();
  };
  for (const [suffix, dir] of [
    ["More", 1],
    ["Less", -1],
  ])
    bind(id + suffix, () => {
      el.stepUp(dir);
      el.oninput();
    });
  apply();
}
const missing = () =>
  chapters.findIndex(
    (_, i) =>
      !s.visited.includes(i) || (i === 0 && s.choice === null) || (i === 5 && s.glyph !== 1),
  );
const readOK = () => missing() === -1 && seconds() >= required;
const typed = (i) => notebookProgress(prepareNotebook(copy[i]), s.texts[i], false).matched;
const ok = (p) =>
  p < 8
    ? p === 0
      ? s.choice !== null
      : p === 5
        ? s.glyph === 1
        : p === 7
          ? readOK()
          : true
    : p === 8
      ? readOK()
      : p < 11
        ? !composing && typed(p - 9)
        : p < 14
          ? s.passed[p - 11] === true
          : p < 17
            ? s.answers[p - 14] === quiz[p - 14].answer
            : false;
function sync() {
  if ($("#next")) $("#next").disabled = !ok(s.p);
  if ($("#clock"))
    $("#clock").textContent = `독서 ${Math.min(seconds(), required)} / ${required}초`;
  if ($("#timer")) {
    const m = missing();
    const t =
      m !== -1
        ? `목차에서 ‘${chapters[m][1]}’ 활동을 마치세요.`
        : seconds() < required
          ? `독서 완료까지 ${required - seconds()}초 남았어요.`
          : "독서를 마쳤어요. 책을 덮고 학습 미션을 확인하세요.";
    if ($("#timer").textContent !== t) $("#timer").textContent = t;
  }
}
function go(p) {
  const dir = p < s.p ? "prev" : "next";
  s.p = p;
  if (p === 11 || p === 12) Object.assign(s, s.labs[p - 11]);
  s.high = Math.max(p, s.high);
  if (p < 8 && !s.visited.includes(p)) s.visited.push(p);
  save();
  render(dir);
  window.scrollTo(0, 0);
  $("main").focus({ preventScroll: true });
}
function leave() {
  trial = false;
  s = stored;
  go(s.p);
}
function next() {
  if (!ok(s.p)) return;
  if (trial && [10, 13, 16].includes(s.p)) return leave();
  if (s.p === 16) {
    if (!readOK() || ![9, 10, 11, 12, 13, 14, 15, 16].every(ok))
      return tell("목차에서 미완료 활동을 마쳐 주세요.", true);
    const r = completeLibraryMission(s.engine, cfg, {
      ...mission,
      copiedSentence: copy.join(" "),
      quizPassed: true,
      nowIso: new Date().toISOString(),
    });
    if (!r.granted && !r.duplicate) return tell(r.error, true);
    s.engine = r.state;
    s.duplicate = r.duplicate;
    s.award = r.pointsAwarded;
  }
  go(s.p + 1);
  if (s.p === 10) $("#typing").focus();
}
const ref = `<details><summary>교재와 공식 자료</summary><ul>${sources.map((x) => `<li>${x}</li>`).join("")}${Object.keys(
  references,
)
  .map((k) => `<li>${link(k)}</li>`)
  .join("")}</ul></details>`;
function modal(title, body) {
  dialog.innerHTML = `<div class="row"><h2 id="dtitle">${title}</h2>${button("close", "닫기")}</div>${body}`;
  dialog.setAttribute("aria-labelledby", "dtitle");
  bind("close", () => dialog.close());
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function menu() {
  modal(
    "목차 · 기록",
    `<p>가상 독자 ${account + 1}　·　${s.engine.booksCount}권　·　${s.engine.pointsBalance}P</p>${button("swap", "가상 독자 " + (account ? 1 : 2) + "로 전환")}<h3>글자를 읽는 눈</h3>${chapters.map(([en, ko], i) => button("j" + i, `0${i + 1}　${ko} ${s.mark === i ? " ◆" : ""} <small>${s.visited.includes(i) && ok(i) ? "✓" : ""}</small>`, "choice")).join("")}${readOK() ? button("resume", s.high === 8 ? "독서 완료 화면" : "이어서 보기 · " + stage(s.high), "choice primary") : ""}<details><summary>개발 검토용 · 미션 바로 체험</summary><p>저장과 보상 없이 미션 한 종류를 체험한 뒤 원래 화면으로 돌아옵니다.</p>${[9, 11, 14].map((i) => button("try" + i, stage(i), "choice")).join("")}</details>${ref}`,
  );
  dialog.querySelector("h3").before(dialog.querySelector("details"));
  bind("swap", () => {
    dialog.close();
    account = 1 - account;
    s = read();
    go(s.p);
  });
  chapters.forEach((_, i) =>
    bind("j" + i, () => {
      dialog.close();
      go(i);
    }),
  );
  bind("resume", () => {
    dialog.close();
    go(s.high);
  });
  for (let i of [9, 11, 14])
    bind("try" + i, () => {
      dialog.close();
      stored = s;
      trial = true;
      s = fresh();
      go(i);
    });
}
function glossary() {
  modal(
    "타이포그래피 용어",
    `<p>영어 원어　·　한글 읽기　·　실무에서 쓰는 말</p>${Object.entries(terms)
      .map(
        ([k, t]) =>
          `<details id="g-${k}"><summary><b>${t.en}</b>　${t.reading}${t.common === t.reading ? "" : " · " + t.common}</summary><p><strong>뜻　</strong>${t.meaning}</p><p><strong>실무　</strong>${t.use}</p>${t.caution ? `<p class="glossNote">${t.caution}</p>` : ""}<div class="row">${t.related.map((id) => `<button data-see="${id}">${terms[id].en} ↗</button>`).join("")}</div></details>`,
      )
      .join("")}${ref}`,
  );
  all("[data-see]").forEach(
    (el) =>
      (el.onclick = () => {
        const t = $("#g-" + el.dataset.see);
        t.open = true;
        t.querySelector("summary").focus();
        t.scrollIntoView({ block: "nearest" });
      }),
  );
  if (s.p < 8)
    for (const k of [...chapters[s.p][2]].reverse()) {
      const entry = $("#g-" + k);
      entry.open = true;
      dialog.querySelector("p").after(entry);
    }
  dialog.scrollTop = 0;
}
function example() {
  const gov = s.p === 0;
  modal(
    gov ? "GOV.UK · 제목과 본문" : "IBM Carbon · 줄 높이",
    `<p>${gov ? "영국 정부 디자인 시스템의 큰 화면용 제목과 본문 규격을 전시 예약 안내에 적용했습니다." : "같은 14px 본문에서 짧은 안내용과 일반 본문용 줄 높이를 비교합니다."}</p><div class="case" id="case"></div>${button("toggle", "")}<p>수업용 재구성 · Pretendard 사용</p>${link(gov ? "gov" : "ibm")}`,
  );
  let alt = false;
  function change() {
    const a = gov && !alt ? 48 : 19,
      h = alt ? 20 : 18;
    $("#case").innerHTML = gov
      ? `<small>제목　${a}px　 /　본문　19px</small><div style="font:700 ${a}px/${a === 48 ? 50 : 25}px Quest">예약 확인</div><div style="font:400 19px/25px Quest">전시장 입구에서 예약 문자를 보여 주세요. 발권은 오전 열한 시부터 가능합니다.</div>`
      : `<small>${alt ? "body-01" : "body-compact-01"}　·　14px / ${h}px</small><div style="font:400 14px/${h}px Quest">예약 시간보다 10분 먼저 도착해 주세요.<br>전시실은 건물 2층에 있습니다.<br>입구에서 예약 문자를 보여 주세요.<br>안내 책자는 입구에서 받을 수 있습니다.</div>`;
    $("#toggle").textContent = gov
      ? alt
        ? "제목 크기 복원"
        : "본문 크기로 제목 보기"
      : alt
        ? "18px로 보기"
        : "20px로 보기";
  }
  change();
  bind("toggle", () => {
    alt = !alt;
    change();
  });
}
function bindReading(p) {
  bind("example", example);
  const choose = (i) => {
    const isPoster = p === 0;
    if (isPoster) {
      s.choice = i;
      $("#reveal").hidden = false;
    } else {
      s.glyph = i;
      $("#glyphs").classList.add("marked");
    }
    all(".plate").forEach((e, j) => e.setAttribute("aria-pressed", i === j));
    tell(isPoster ? observe[i] : pick(i), !isPoster && !i);
    sync();
    save();
  };
  all(".plate").forEach((el, i) => (el.onclick = () => choose(i)));
  bind("enlarge", () => {
    let i = s.choice ?? 0;
    modal(
      "초대장 확대",
      `<div class="presets">${button("showA", "A 보기")}${button("showB", "B 보기")}</div><div class="magnify"></div>${button("choose", "이 초대장 선택", "primary choice")}`,
    );
    const show = (n) => {
      i = n;
      $(".magnify").innerHTML = poster(n);
      for (let j of [0, 1]) $("#show" + "AB"[j]).setAttribute("aria-pressed", n === j);
    };
    show(i);
    bind("showA", () => show(0));
    bind("showB", () => show(1));
    bind("choose", () => {
      dialog.close();
      choose(i);
    });
  });
  if (p === 1) {
    const view = (f) => {
      s.face = f;
      $("#face").innerHTML = ["H", "I"].map((ch) => specimen(+f, ch)).join("");
      $("#file").textContent = f
        ? "DejaVu Serif · DejaVuSerif-Bold.ttf"
        : "Pretendard · PretendardVariable.woff2";
      $("#serif").setAttribute("aria-pressed", f);
      $("#sans").setAttribute("aria-pressed", !f);
      save();
    };
    view(s.face);
    bind("serif", () => view(true));
    bind("sans", () => view(false));
  }
  let same = false;
  bind("switch", () => {
    same = !same;
    $(".weights div:last-child").style.fontWeight = same ? 400 : 700;
    $(".weights small:nth-child(3)").textContent = same ? "Regular　400" : "Bold　700";
    $("#switch").textContent = same ? "다른 굵기로 보기" : "같은 굵기로 보기";
  });
  if (p === 3) {
    let show = false;
    const view = () => {
      $("#counter").innerHTML = counter(s.ch, show);
      $("#count").textContent = show ? "　" + ("B8".includes(s.ch) ? "두 곳" : "한 곳") : "";
      $("#fill").textContent = show ? "표시 숨기기" : "속공간 표시";
      for (let ch of "OPB8") $("#c" + ch).setAttribute("aria-pressed", s.ch === ch);
    };
    bind("fill", () => {
      show = !show;
      view();
    });
    for (let ch of "OPB8")
      bind("c" + ch, () => {
        s.ch = ch;
        save();
        view();
      });
    view();
  }
  slide("weight", (v) => {
    for (let el of all("#sample,#smallSample")) el.style.fontWeight = v;
    for (let n of [300, 450, 700, 900]) $("#w" + n).setAttribute("aria-pressed", v === n);
    return v;
  });
  for (let n of [300, 450, 700, 900])
    bind("w" + n, () => {
      $("#weight").value = n;
      $("#weight").oninput();
    });
  let letter = "H";
  for (let ch of "HI")
    bind(ch, () => {
      letter = ch;
      for (let i of [0, 1]) $("#glyph" + i).innerHTML = specimen(i, ch);
      for (let c of "HI") $("#" + c).setAttribute("aria-pressed", c === letter);
    });
  if (s.glyph !== null && p === 5) $("#glyphs").classList.add("marked");
  bind("zoom", () => {
    modal(
      "왼쪽 세로획의 아래쪽 끝",
      `<div class="pair detail">${[0, 1].map((i) => `<div>표본 ${"AB"[i]}${specimen(i, letter)}</div>`).join("")}</div><p>끝이 옆으로 뻗은 쪽을 찾으세요.</p>`,
    );
    all(".detail svg").forEach((el, i) =>
      el.setAttribute("viewBox", `${letter === "I" ? (i ? 44 : 56) : 21} 99 86 70`),
    );
  });
  slide("space", (v) => {
    $("#av1").innerHTML = spacing(true, v);
    $("#av2").innerHTML = spacing(false, v);
    $("#delta").textContent = `V–A 간격 변화　 위 0px　 /　아래 ${v}px`;
    return v + "px";
  });
  if (p === 7) {
    let el = $("#paragraph");
    bind("lines", () => {
      $("#lines").textContent = el.classList.toggle("plain") ? "줄 경계 보기" : "줄 경계 숨기기";
    });
    const info = () => {
      $("#readout").textContent =
        `16px × ${s.leading / 100} = ${+((16 * s.leading) / 100).toFixed(1)}px　 ·　 ${Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))}줄`;
    };
    slide("leading", (v) => {
      el.style.setProperty("--lh", (16 * v) / 100 + "px");
      info();
      return v + "%";
    });
    measure = new ResizeObserver(info);
    measure.observe(el);
  }
}
function bindTask(p) {
  bind("reread", () => go(0));
  bind("retry", () => {
    Object.assign(s, reset());
    go(9);
  });
  if (p === 9 || p === 10) {
    model = prepareNotebook(copy[p - 9]);
    const el = $("#typing");
    el.value = s.texts[p - 9];
    el.addEventListener("compositionstart", () => {
      composing = true;
      type();
    });
    el.addEventListener("compositionend", () => {
      composing = false;
      el.oninput();
    });
    el.oninput = (event) => {
      if (event?.isComposing) composing = true;
      s.texts[p - 9] = el.value;
      type();
    };
    el.onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing && !composing && ok(p)) {
        e.preventDefault();
        next();
      }
    };
    type();
    return;
  }
  if (p < 11 || p > 16) return;
  const n = p - 11,
    q = quiz[p - 14];
  let selected = p === 13 ? (s.passed[2] ? 1 : null) : (s.answers[p - 14] ?? null);
  function invalidate() {
    s.high = Math.min(s.high, p);
    if (q) s.answers[p - 14] = null;
    else s.passed[n] = false;
    $("#feedback").hidden = true;
    sync();
  }
  function select(i) {
    selected = i;
    all("[data-opt]").forEach((el, j) => el.setAttribute("aria-pressed", j === i));
    $("#check").disabled = i === null;
  }
  all("[data-opt]").forEach(
    (e, i) =>
      (e.onclick = () => {
        invalidate();
        select(i);
        save();
      }),
  );
  if (q || n === 2) select(selected);
  if (n < 2) {
    let init = true;
    for (let id of ["pair", "all"])
      slide(id, (v) => {
        if (!init) invalidate();
        $("#edited").innerHTML = word(s.pair, s.all);
        return (v > 0 ? "+" : "") + v;
      });
    init = false;
    bind("overlay", () => {
      const el = $("#trace");
      el.hidden = !el.hidden;
      $("#overlay").textContent = el.hidden ? "기준본 겹치기" : "겹치기 해제";
    });
    bind("hint", () => {
      $("#clue").hidden = !$("#clue").hidden;
    });
  } else if (n === 2) {
    let init = true;
    slide("lh", (v) => {
      if (!init) invalidate();
      $(".lines div:last-child p").style.lineHeight = v + "px";
      return v + "px";
    });
    init = false;
  }
  function check() {
    let success, why;
    if (q) {
      if (selected === null) return;
      success = selected === q.answer;
      if (success) s.answers[p - 14] = selected;
      else if (!s.missed.includes(p)) s.missed.push(p);
      why = q.why[selected];
    } else if (n === 2) {
      success = s.lh > 20 && selected === 1;
      why =
        s.lh === 20
          ? "먼저 줄 높이를 20px보다 높여 보세요."
          : success
            ? `세 줄의 높이가 60px에서 ${3 * s.lh}px로 바뀌었어요. 한 줄에 담긴 글자와 글자 크기는 그대로입니다.`
            : "두 표본의 줄 수와 각 줄의 첫 글자를 비교하세요. 세로 방향에서 생긴 변화를 찾아보세요.";
    } else {
      let d = (n ? settings.all : settings.pair) - (n ? s.all : s.pair),
        other = n ? s.pair : s.all;
      success = other === 0 && d === 0;
      why = other
        ? `${n ? "AV 한 쌍의 커닝" : "전체 트래킹"}을 0으로 되돌려 보세요. 다른 조건도 바뀌었어요.`
        : d
          ? `${n ? "전체 트래킹" : "AV 커닝"}을 ${Math.abs(d)}만큼 더 ${d > 0 ? "넓혀" : "좁혀"} 보세요.`
          : n
            ? "전체 자간을 +60으로 맞췄어요. 다섯 간격이 각각 0.06em씩 늘었습니다."
            : "AV 간격만 0.08em 줄였어요. V 뒤 글자들은 함께 이동해 서로의 간격을 유지합니다.";
    }
    if (!q) s.passed[n] = success;
    tell(
      (success ? (q ? "정답입니다. " : "조건을 충족했어요. ") : "다시 해 보세요. ") + why,
      !success,
    );
    save();
    sync();
  }
  bind("check", check);
  if (ok(p)) check();
}
function render(dir = "") {
  measure?.disconnect();
  composing = false;
  const p = s.p,
    book = p < 8;
  let screen;
  if (book) {
    const [left, right, ko] = reading(s);
    screen = `<div class="meta"><strong>A06　타이포그래피</strong><div class="bar">${chapters.map((_, i) => `<i class="${i <= p ? "on" : ""}"></i>`).join("")}</div><span id="clock"></span></div><main tabindex="-1" class="book" data-page="${p}"><section class="${dir === "prev" ? dir : ""}" data-num="${p * 2 + 1}"><div class="k">0${p + 1}　 /　 ${ko}</div>${left}</section><section class="${dir === "next" ? dir : ""}" data-num="${p * 2 + 2}"><div class="k">글자를 읽는 눈　 /　 개념</div>${right}</section></main><footer>${button("prev", "← 이전", "", !p)}<small>${p + 1} / 8</small>${button("next", p === 7 ? "책 덮기 →" : "다음 장 →", "primary")}</footer>`;
  } else
    screen = `<div class="route">${["독서", "따라쓰기", "디자인 실습실", "개념 확인 퀴즈", "소장"].map((str, i) => `<span class="${i === (p === 8 ? 0 : p < 11 ? 1 : p < 14 ? 2 : p < 17 ? 3 : 4) ? "here" : ""}">${str}</span>`).join("")}</div><main tabindex="-1" data-page="${p}" class="stage">${missionView(s, trial)}</main>`;
  app.innerHTML = `<header><div class="brand">${owl}<b>마을 도서관</b></div><div class="row">${book ? button("bookmark", s.mark === p ? "◆ 책갈피" : "◇ 책갈피") : ""}${button("terms", "용어집")}${trial ? button("leave", "체험 종료") : button("menu", "목차 · 기록")}</div></header>${screen}<div class="note" id="notice">${trial ? "미션 체험　·　저장 및 보상 없음" : `개발 체험　·　가상 독자 ${account + 1}　·　${volatile ? "이 창에서만 진행" : "이 브라우저에만 저장"}`}</div>`;
  bind("bookmark", () => {
    s.mark = s.mark === p ? null : p;
    save();
    $("#bookmark").textContent = s.mark === p ? "◆ 책갈피" : "◇ 책갈피";
  });
  bind("terms", glossary);
  bind("menu", menu);
  bind("leave", leave);
  bind("prev", () => (trial && [9, 11, 14].includes(p) ? leave() : go(p - 1)));
  bind("next", next);
  if (book) bindReading(p);
  else bindTask(p);
  sync();
}
setInterval(() => {
  if (document.hidden || dialog.open || s.p > 7 || seconds() >= required) return;
  s.engine = recordReadingExposure(s.engine, {
    ...mission,
    deltaSeconds: 1,
    deviceId: "local",
    nowMs: Date.now(),
  }).state;
  save();
  sync();
}, 1000);
render();
