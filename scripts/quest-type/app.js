import { beforeTurn, bindCorners, clearPaper } from "./corners.js";
import {
  activities,
  activityDone,
  unfinished,
  upgrade,
  readingHint,
  missionHint,
  showCue,
  clearCue,
} from "./guidance.js";
import { briefs, reflect, reasons } from "./judgment.js";
import { showGuides } from "./guides.js";
import {
  lessonNotes,
  reading,
  button,
  poster,
  observe,
  counter,
  specimen,
  pick,
  spacing,
} from "./plates.js";
import { missionView, stage, word, settings, owl, hintFor } from "./missions.js";
import { quiz, copy, terms, chapters, link, sources, references } from "./content.js";
import {
  createInitialAccountState,
  defaultGameSettings,
  recordReadingExposure,
  completeLibraryMission,
} from "../../src/quest/lib/engine";
import { prepareNotebook, notebookProgress } from "../../src/quest/lib/notebook";
import * as seventh from "./seventh/reader.js";
import * as revised from "./seventh/edition72.js";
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
  trialStart = 0,
  stored,
  measure;
const storage = () =>
  (__EDITION72__
    ? "quest:isolated:15:a06:v72:"
    : __FACING__
      ? "quest:isolated:15:a06:v71:"
      : __SEVENTH__
        ? "quest:isolated:15:a06:v7:"
        : "quest:isolated:15:a06:v4:") + account;
const reset = () => ({
  texts: ["", ""],
  labs: [
    { pair: 0, all: 0 },
    { pair: 0, all: 0 },
  ],
  lh: 150,
  context: 0,
  reason: null,
  passed: [],
  missed: [],
  answers: [],
  high: 8,
});
const fresh = () => ({
  ...reset(),
  p: 0,
  mark: null,
  face: 0,
  weight: 450,
  space: 4,
  ch: __SEVENTH__ ? "8" : "O",
  ...(__SEVENTH__ ? { ratio: 1.5 } : {}),
  choice: null,
  glyph: null,
  leading: 150,
  visited: [],
  activities: [],
  engine: createInitialAccountState("type-test-" + account, "가상 독자"),
});
function read() {
  try {
    const reader = JSON.parse(localStorage.getItem(storage())) || fresh();
    const priorRead =
      reader.p >= 8 ||
      reader.high > 8 ||
      reader.engine.booksCount > 0 ||
      (reader.visited.length === chapters.length &&
        reader.choice != null &&
        reader.engine.readingProgress[key]?.activeSeconds >= required);
    upgrade(reader, priorRead);
    return reader;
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
  clearCue();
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
    const changed = s[id] !== +el.value;
    s[id] = +el.value;
    if (s.p < 8 && changed && (!__SEVENTH__ || id !== "ratio")) finish(id);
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
function finish(id) {
  if (!s.activities.includes(id)) s.activities.push(id);
  clearCue();
  sync();
}
const readOK = () => !unfinished(s).length && seconds() >= required;
const typed = (i) => notebookProgress(prepareNotebook(copy[i]), s.texts[i], false).matched;
const ok = (p) =>
  p < 8
    ? p === 7
      ? readOK()
      : activityDone(s, p)
    : p === 8
      ? readOK()
      : p < 11
        ? !composing && typed(p - 9)
        : p < 14
          ? s.passed[p - 11] === true
          : p < 17
            ? s.answers[p - 14] === quiz[p - 14].answer
            : false;
function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}
function sync() {
  const ready = ok(s.p);
  const forward = $("#next");
  if (forward) forward.dataset.ready = String(ready);
  if (ready) clearCue();
  if ($("#glyphs")) {
    const retry = s.glyph === 0 && !activityDone(s, 5);
    $("#glyphs").classList.toggle("retry", retry);
    const label = $("#glyphs .pick span");
    setText(label, retry ? "다시 보기" : "선택");
  }
  if ($("#clock")) {
    $("#clock").textContent = `독서 ${Math.min(seconds(), required)} / ${required}초`;
    const task = activities[s.p];
    const status = task ? (activityDone(s, s.p) ? "활동 완료 ✓" : task[1]) : "개념 읽기";
    setText($("#step"), status);
  }
  if ($("#timer")) {
    const gaps = unfinished(s).filter((i) => i !== 7);
    const t = !activityDone(s, 7)
      ? "줄 높이를 한 번 바꿔 보세요."
      : gaps.length
        ? `앞에서 마치지 않은 장이 ${gaps.length}개 있어요.`
        : seconds() < required
          ? `독서 완료까지 ${required - seconds()}초 남았어요.`
          : "독서를 마쳤어요. 책을 덮고 학습 미션을 확인하세요.";
    setText($("#timer"), t);
    if ($("#unread")) $("#unread").hidden = !activityDone(s, 7);
  }
}
let guideMission;
function guide() {
  const p = s.p;
  if (p < 8) {
    if (!activityDone(s, p)) return showCue(...readingHint(s));
    const gap = unfinished(s)[0];
    if (gap !== undefined) {
      const task = s.visited.includes(gap)
        ? "남은 활동은 ‘" + activities[gap][1] + "’예요."
        : "아직 읽지 않은 장이에요.";
      return showCue(
        "#unread",
        `${task} 위 버튼을 눌러 ‘0${gap + 1} ${chapters[gap][1]}’ 장을 여세요.`,
      );
    }
    return showCue(
      "#timer",
      "책을 펼쳐 둔 채 내용을 더 읽어 보세요. 독서 시간이 차면 ‘책 덮기’를 누르세요.",
    );
  }
  if (p === 8) return go(7);
  if (p < 11)
    return showCue(
      ...missionHint(s, null, false, notebookProgress(model, s.texts[p - 9], composing)),
    );
  guideMission();
}
function go(p, turn = false) {
  const leaf = turn && p < 8 && s.p < 8 ? beforeTurn($(".book"), p > s.p) : null;
  if (!leaf) clearPaper();
  s.p = p;
  if (p === 11 || p === 12) Object.assign(s, s.labs[p - 11]);
  s.high = Math.max(p, s.high);
  if (p < 8 && !s.visited.includes(p)) s.visited.push(p);
  save();
  render();
  leaf?.finish($(".book"));
  window.scrollTo(0, 0);
  $("main").focus({ preventScroll: true });
}
function leave() {
  trial = false;
  s = stored;
  go(s.p);
}
function next() {
  if (!ok(s.p)) {
    clearPaper();
    return guide();
  }
  if (trial && [10, 13, 16].includes(s.p)) return leave();
  if (s.p === 16) {
    if (!readOK()) return go(7);
    const pending = [9, 10, 11, 12, 13, 14, 15, 16].find((i) => !ok(i));
    if (pending !== undefined) {
      go(pending);
      return guide();
    }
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
  go(s.p + 1, true);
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
const demos = [9, 11, 12, 13, 14, 15, 16];
function startTrial(i) {
  if (!demos.includes(i)) return;
  if (!trial) stored = s;
  trial = true;
  trialStart = i;
  s = fresh();
  go(i);
}
function menu() {
  modal(
    "목차 · 기록",
    `<p>가상 독자 ${account + 1}　·　${s.engine.booksCount}권　·　${s.engine.pointsBalance}P</p>${button("swap", "가상 독자 " + (account ? 1 : 2) + "로 전환")}<h3>글자를 읽는 눈</h3>${chapters.map(([en, ko], i) => button("j" + i, `0${i + 1}　${ko} ${s.mark === i ? " ◆" : ""} <small>${!s.visited.includes(i) ? "읽기 전" : !activityDone(s, i) ? activities[i][1] : "✓"}</small>`, "choice")).join("")}${readOK() ? button("resume", s.high === 8 ? "독서 완료 화면" : "이어서 보기 · " + stage(s.high), "choice primary") : ""}<details><summary>개발 검토용 · 미션 바로 체험</summary><p>저장과 보상 없이 미션 한 종류를 체험한 뒤 원래 화면으로 돌아옵니다.</p>${demos.map((i) => button("try" + i, { 11: "실습 1 · 커닝", 12: "실습 2 · 트래킹", 13: "실습 3 · 줄 높이 선택", 14: "퀴즈 1 · 커닝과 트래킹", 15: "퀴즈 2 · 속공간", 16: "퀴즈 3 · 가변 폰트" }[i] ?? stage(i), "choice")).join("")}</details>${ref}`,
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
  for (let i of demos)
    bind("try" + i, () => {
      dialog.close();
      startTrial(i);
    });
}
function glossary() {
  if (__SEVENTH__) {
    modal("타이포그래피 용어", seventh.glossary(s.p, ref));
  } else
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
  if (!__SEVENTH__ && s.p < 8)
    for (const k of [...chapters[s.p][2]].reverse()) {
      const entry = $("#g-" + k);
      entry.open = true;
      dialog.querySelector("p").after(entry);
    }
  dialog.scrollTop = 0;
}
function heightPresets(id) {
  for (const v of [120, 150, 200])
    bind(id + v, () => {
      $("#" + id).value = v;
      $("#" + id).oninput();
    });
  return (value) => {
    for (const v of [120, 150, 200]) $("#" + id + v).setAttribute("aria-pressed", v === value);
  };
}
function bindReading(p) {
  if (!__SEVENTH__ && p === 0 && s.choice !== null) $("#posters").classList.add("compared");
  if (__SEVENTH__)
    bind("readMore", () => modal(chapters[p][1] + " · 참고 자료", seventh.sourcePanel(p)));
  bind("notes", () => modal(chapters[p][1], lessonNotes(p)));
  bind("example", () => showGuides(modal));
  const choose = (i) => {
    const isPoster = p === 0;
    if (!__SEVENTH__) $("#definition").hidden = true;
    if (isPoster) {
      s.choice = i;
      finish("poster");
      if (!__SEVENTH__) {
        $("#reveal").hidden = false;
        $("#posters").classList.add("compared");
      }
    } else {
      s.glyph = i;
      if (i === 1) finish("serif");
      else clearCue();
      $("#glyphs").classList.add("marked");
    }
    all(".plate").forEach((e, j) => e.setAttribute("aria-pressed", i === j));
    if (__SEVENTH__ && isPoster) seventh.setRatio($("main"), s);
    else tell(isPoster ? observe[i] : pick(i, activityDone(s, 5)));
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
      if (__SEVENTH__) seventh.setRatio($(".magnify"), s);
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
    const view = (i) => {
      s.face = i;
      const { weight, file } = __STUDY__[i];
      $("#face").style.fontWeight = weight;
      $("#file").textContent = "폰트 파일　" + file;
      __STUDY__.forEach((_, j) => $("#font" + j).setAttribute("aria-pressed", i === j));
    };
    view(s.face);
    __STUDY__.forEach((_, i) =>
      bind("font" + i, () => {
        if (i !== s.face) finish("font");
        view(i);
        save();
      }),
    );
  }
  if (__SEVENTH__ && p === 0) slide("ratio", () => seventh.setRatio($("main"), s));
  let same = false;
  bind("switch", () => {
    same = !same;
    $("#secondWeight").style.fontWeight = same ? 400 : 700;
    $("#weightB").textContent = same ? "Regular　400" : "Bold　700";
    $("#weightNote").textContent = same
      ? "이제 두 표본 모두 굵기가 400이에요. ‘전’의 가로획도 같은 두께로 보이나요?"
      : "글자 크기는 그대로예요. 굵기 값을 높이면 획이 차지하는 면적이 커집니다.";
    $("#switch").textContent = same ? "다른 굵기로 보기" : "같은 굵기로 보기";
  });
  if (p === 3) {
    let show = false;
    const view = () => {
      $("#counter").innerHTML = counter(s.ch, show);
      if (__SEVENTH__) $("#fill").setAttribute("aria-pressed", show);
      $("#count").textContent = show ? ("B8".includes(s.ch) ? "두 곳" : "한 곳") + "이에요. " : "";
      $("#fill").textContent = show ? "표시 숨기기" : "속공간 표시";
      for (let ch of "OPB8") $("#c" + ch).setAttribute("aria-pressed", s.ch === ch);
    };
    bind("fill", () => {
      show = !show;
      finish("counter");
      view();
      save();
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
    if (__SEVENTH__) return seventh.drawGaps($("main"), v);
    $("#av1").innerHTML = spacing(true, v);
    $("#av2").innerHTML = spacing(false, v);
    $("#gap0").textContent = "V–A 간격 변화　0px";
    $("#gap1").textContent = "V–A 간격 변화　" + (v > 0 ? "+" : "") + v + "px";
    return v + "px";
  });
  if (p === 7) {
    const gap = unfinished(s).find((i) => i !== 7);
    if (gap !== undefined) {
      $("#timer").insertAdjacentHTML(
        "afterend",
        button("unread", `0${gap + 1} ${chapters[gap][1]} 보러 가기 →`),
      );
      bind("unread", () => {
        const revisit = s.visited.includes(gap);
        go(gap);
        if (revisit && !ok(gap)) guide();
      });
    }
    let el = $("#paragraph");
    bind("lines", () => {
      $("#lines").textContent = el.classList.toggle("plain") ? "줄 경계 보기" : "줄 경계 숨기기";
    });
    const info = () => {
      $("#readout").textContent =
        `16px × ${s.leading / 100} = ${+((16 * s.leading) / 100).toFixed(1)}px　 ·　 ${Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))}줄`;
    };
    const setPreset = heightPresets("leading");
    slide("leading", (v) => {
      setPreset(v);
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
  let clueLevel = 0;
  let selected = p === 13 ? s.reason : (s.answers[p - 14] ?? null);
  if (q)
    bind("review", () => {
      const [en, ko, ids] = chapters[q.review];
      modal(
        ko,
        `<small>0${q.review + 1}　/　${en}</small>${ids.map((id) => `<h3>${terms[id].en} · ${terms[id].reading}</h3><p>${terms[id].meaning}</p><p>${terms[id].use}</p>`).join("")}`,
      );
    });
  guideMission = () => {
    const [target, hint] = missionHint(s, selected, !$("#feedback").hidden);
    const closed = $(target).closest("details");
    if (closed) closed.open = true;
    showCue(target, hint);
  };
  function evidence(show) {
    $(".board").classList.toggle("explained", show);
    $("#evidenceNote").hidden = !show;
  }
  function invalidate() {
    clearCue();
    s.high = Math.min(s.high, p);
    if (q) {
      s.answers[p - 14] = null;
      evidence(false);
    } else s.passed[n] = false;
    $("#feedback").hidden = true;
    sync();
  }
  function select(i) {
    selected = i;
    if (p === 13) s.reason = i;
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
      $("#overlay").textContent = el.hidden ? "예시와 겹쳐 보기" : "겹쳐 보기 끄기";
      $("#overlay").setAttribute("aria-pressed", !el.hidden);
    });
    $("#overlay").setAttribute("aria-pressed", "false");

    bind("hint", () => {
      clueLevel = (clueLevel + 1) % 3;
      $("#clue").hidden = clueLevel === 0;
      $("#clue").textContent = hintFor(n, clueLevel === 2);
      $("#hint").textContent = ["힌트", "예시 값 보기", "힌트 닫기"][clueLevel];
    });
  } else if (n === 2) {
    let init = true;
    const setPreset = heightPresets("lh");
    const format = (n) => +n.toFixed(1);
    function update() {
      const brief = briefs[s.context];
      briefs.forEach((b, i) => $("#brief" + i).setAttribute("aria-pressed", i === s.context));
      for (const [id, pct] of [
        ["ref", 150],
        ["my", s.lh],
      ]) {
        const el = $("#" + id + "text");
        el.innerHTML = brief.copy;
        el.style.fontSize = brief.size + "px";
        el.style.fontWeight = s.context === 0 ? 680 : 400;
        el.style.lineHeight = pct / 100;
        $("#" + id + "meta").textContent =
          `${id === "ref" ? "조정 전" : "내가 조정한 문단"}　·　${pct}%　/　${format((brief.size * pct) / 100)}px`;
      }
    }
    const resize = () => {
      const h = (id) => $("#" + id + "text").getBoundingClientRect().height;
      const count = Math.round(h("my") / parseFloat(getComputedStyle($("#mytext")).lineHeight));
      $("#measure").textContent =
        `글자 ${briefs[s.context].size}px　·　${count}줄　·　글 전체 높이 ${format(h("ref"))} → ${format(h("my"))}px`;
    };
    slide("lh", (v) => {
      if (!init) invalidate();
      setPreset(v);
      update();
      return v + "%";
    });
    measure = new ResizeObserver(resize);
    measure.observe($("#mytext"));
    measure.observe($("#reftext"));
    briefs.forEach((b, i) =>
      bind("brief" + i, () => {
        if (s.context === i) return;
        s.context = i;
        invalidate();
        update();
        save();
      }),
    );
    bind("guides", () => showGuides(modal));
    init = false;
  }
  function check() {
    clearCue();
    let success, why;
    if (q) {
      if (selected === null) return;
      success = selected === q.answer;
      if (success) s.answers[p - 14] = selected;
      else if (!s.missed.includes(p)) s.missed.push(p);
      why = q.why[selected];
      evidence(true);
    } else if (n === 2) {
      if (!reasons[selected]) return;
      s.passed[2] = true;
      tell(reflect(s.context, s.lh, selected));
      sync();
      save();
      return;
    } else {
      $("#clue").hidden = true;
      $("#hint").textContent = "힌트";
      clueLevel = 0;
      const d = (n ? settings.all : settings.pair) - (n ? s.all : s.pair),
        other = n ? s.pair : s.all;
      success = other === 0 && d === 0;
      why = other
        ? `${n ? "AV 한 쌍의 커닝" : "전체 트래킹"}을 0으로 되돌려 보세요. 다른 조건도 바뀌었어요.`
        : d
          ? `${n ? "전체 트래킹" : "AV 커닝"}을 ${Math.abs(d)}만큼 더 ${d > 0 ? "넓혀" : "좁혀"} 보세요.`
          : n
            ? "각 틈을 글자 크기의 6%만큼 넓혔어요. 긴 본문에 같은 값을 쓰면 줄이 빨리 바뀔 수 있어요."
            : "V부터 뒤의 글자가 함께 움직여 다른 간격은 그대로예요. 작은 크기에서도 두 획이 붙지 않는지 확인하세요.";
    }
    if (!q) s.passed[n] = success;
    tell(
      (success ? (q ? "정답입니다. " : "예시와 일치해요. ") : "다시 해 보세요. ") + why,
      !success,
    );
    save();
    sync();
  }
  bind("check", check);
  if (ok(p)) check();
}
function spread(p) {
  if (__SEVENTH__) return seventh.spread({ ...s, p });
  const [lesson, explanation] = reading({ ...s, p });
  return `<section class="lesson" data-num="${p * 2 + 1}">${lesson}</section><section class="explanation" aria-label="핵심 해설" data-num="${p * 2 + 2}">${explanation}</section>`;
}
// Only a printed view. Peeking at the adjacent spread must never mark it visited.
function peek(forward) {
  const p = s.p + (forward ? 1 : -1);
  const paper = document.createElement("main");
  paper.className = "book qr-stage";
  paper.dataset.page = p;
  paper.innerHTML = spread(p);
  if (__SEVENTH__ && p === 0) seventh.setRatio(paper, s);
  if (p === 1) {
    const { weight, file } = __STUDY__[s.face];
    paper.querySelector("#face").style.fontWeight = weight;
    paper.querySelector("#file").textContent = "폰트 파일　" + file;
  }
  if (p === 3) paper.querySelector("#counter").innerHTML = counter(s.ch, false);
  if (p === 4)
    paper
      .querySelectorAll("#sample,#smallSample")
      .forEach((el) => (el.style.fontWeight = s.weight));
  if (__SEVENTH__ && p === 6) seventh.drawGaps(paper, s.space);
  else if (p === 6) {
    paper.querySelector("#av1").innerHTML = spacing(true, s.space);
    paper.querySelector("#av2").innerHTML = spacing(false, s.space);
  }
  if (__EDITION72__) revised.preparePeek(paper, p);
  return paper;
}
function render() {
  clearCue();
  guideMission = null;
  measure?.disconnect();
  composing = false;
  const p = s.p,
    book = p < 8;
  let screen;
  if (book) {
    screen = `<main tabindex="-1" class="book" data-page="${p}">${spread(p)}</main>
      <footer>${button("prev", "← 이전", "", !p)}<div class="progress">
      <div class="bar" aria-hidden="true">${chapters.map((_, i) => `<i class="${i === p ? "now" : s.visited.includes(i) && activityDone(s, i) ? "on" : ""}"></i>`).join("")}</div>
      <small>${p + 1} / 8<span id="step" role="status"></span></small></div>
      ${button("next", p === 7 ? "책 덮기 →" : "다음 장 →", "primary")}</footer>`;
  } else {
    screen = `<div class="route">${["독서", "따라쓰기", "디자인 실습실", "개념 확인 퀴즈", "소장"].map((str, i) => `<span ${i === (p === 8 ? 0 : p < 11 ? 1 : p < 14 ? 2 : p < 17 ? 3 : 4) ? 'class="here" aria-current="step"' : ""}>${str}</span>`).join("")}</div>
    <main tabindex="-1" data-page="${p}" class="stage">${missionView(s, trial)}</main>`;
  }
  app.innerHTML = `<header><div class="brand">${owl}<b>마을 도서관</b><strong>A06　타이포그래피</strong></div>
    <div class="row">${book ? `<span id="clock"></span>` + button("bookmark", s.mark === p ? "◆ 책갈피" : "◇ 책갈피") : ""}
    ${__SEVENTH__ && book ? button("readMore", "참고 자료") : ""}${button("terms", "용어집")}${trial ? button("leave", "체험 종료") : button("menu", "목차 · 기록")}</div></header>
    ${screen}<div class="note" id="notice">${trial ? "미션 체험　·　저장 및 보상 없음" : `개발 체험　·　A06 ${__EDITION72__ ? "7.2판 · 판본 비교" : __FACING__ ? "7.1판 · 양면" : __SEVENTH__ ? "7판 (4.3+6)" : "5판"}　·　가상 독자 ${account + 1}　·　${volatile ? "이 창에서만 진행" : "이 브라우저에만 저장"}`}</div>`;
  function reflectBookmark() {
    $("#bookmark").setAttribute("aria-pressed", s.mark === p);
    $(".book").classList.toggle("bookmark-on", s.mark === p);
  }
  if (__SEVENTH__ && book) reflectBookmark();
  bind("bookmark", () => {
    s.mark = s.mark === p ? null : p;
    save();
    if (__SEVENTH__) reflectBookmark();
    $("#bookmark").textContent = s.mark === p ? "◆ 책갈피" : "◇ 책갈피";
  });
  bind("terms", glossary);
  bind("menu", menu);
  bind("leave", leave);
  const previous = () => (trial && trialStart === p ? leave() : go(p - 1, true));
  bind("prev", previous);
  bind("next", next);
  if (book) {
    if (__EDITION72__) revised.install(app, p, clearPaper);
    bindReading(p);
    bindCorners($(".book"), {
      first: p === 0,
      last: p === 7,
      ready: () => ok(p),
      peek,
      previous,
      next,
    });
  } else bindTask(p);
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
// Links target A06 only. A trial never completes a chapter or creates a reward.
function openLocation() {
  const chapter = __SEVENTH__ && Number(/^#chapter-([1-8])$/.exec(location.hash)?.[1]);
  const page = chapter
    ? chapter * 2 - 1
    : Number(/^#page-([1-9]|1[0-6])$/.exec(location.hash)?.[1]);
  const demo = Number(/^#try-([0-9]{1,2})$/.exec(location.hash)?.[1]);
  if (!page && !demos.includes(demo)) return false;
  if (dialog.open) dialog.close();
  if (location.protocol === "https:" || location.protocol === "http:") {
    history.replaceState(null, "", location.pathname + location.search);
  }
  if (page) {
    if (trial) {
      s = stored;
      trial = false;
    }
    go(Math.floor((page - 1) / 2));
  } else startTrial(demo);
  return true;
}
if (__EDITION72__) window.addEventListener("keydown", revised.navigate);
window.addEventListener("hashchange", openLocation);
if (!openLocation()) {
  if (s.p < 8 && !s.visited.includes(s.p)) s.visited.push(s.p);
  render();
}
