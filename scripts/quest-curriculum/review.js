(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const data = JSON.parse($("data").textContent),
    { rows, units, books, stats, pairs, records } = data;
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const cat = {
    overview: "검토 순서",
    rows: "콘텐츠 410",
    units: "단원 34",
    books: "교재 26",
    pairs: "용어 대조",
    notes: "검토 의견",
  };
  const entries = new Map([
    ...rows.map((r) => [r.key, r]),
    ...units.map((u) => [u.code, u]),
    ...books.map((b) => [b.id, b]),
  ]);
  const notes = new Map(),
    statuses = ["확인", "수정 요청", "보류"];
  const get = (k) => entries.get(k);
  const label = (k) => get(k)?.title || k;
  const parent = (k) => k + " " + label(k);
  const saved = (k) =>
    notes.has(k) ? `<span class="tag good">${esc(notes.get(k).status)}</span>` : "";
  const link = (k) =>
    `<button data-key="${esc(k)}">${esc(get(k)?.code ? parent(k) : label(k))}</button>`;
  const links = (ks) =>
    ks.length
      ? `<div class="links">${ks.map(link).join("")}</div>`
      : '<p class="small">연결된 항목이 없습니다.</p>';
  const chip = (t, c = "") => `<span class="tag ${c}">${esc(t)}</span>`;
  const small = (t) => `<small>${esc(t)}</small>`;
  const tag = (t) => `<span class="num">${esc(t)}</span>`;
  const h = (t) => `<h3>${esc(t)}</h3>`;
  const para = (t) => `<p>${esc(t)}</p>`;
  const number = (a) => a.toLocaleString("ko-KR");
  const names = {
    visual: "화면 조작",
    decision: "상황 선택",
    sequence: "순서 배열",
    sort: "분류",
    assignment: "학습자료 과제",
  };
  const family = { A: "시각디자인", B: "바이브 코딩·AI", C: "UX·UI", D: "디자인 실무" };
  const normal = (s) => s.toLowerCase().normalize("NFKC").replace(/\s/g, "");
  const head = (t, x = "") => `<div class="heading"><h2>${esc(t)}</h2>${small(x)}</div>`;
  const nav = (page, text, filter = "", style = "minor") =>
    `<button class="${style}" data-page="${page}" data-filter="${esc(filter)}">${esc(text)}</button>`;
  const card = (t, p, a, c, k) =>
    `<button class="card" data-page="${c}" data-filter="${esc(k)}">${tag(t)}<h3>${esc(p)}</h3><p>${esc(a)}</p><span class="go">검토하기 →</span></button>`;
  const bar = (t, n, total, f) =>
    `<button class="barline" data-page="rows" data-filter="${esc(f)}"><span>${esc(t)}</span><span class="bar"><i style="width:${(100 * n) / total}%"></i></span><b>${n}</b></button>`;
  let page = "overview",
    filter = {},
    index = 0,
    historyKeys = [],
    current = "",
    dirty = false;
  function start() {
    const count = units.flatMap((u) => u.probes);
    $("main").innerHTML =
      `<section class="hero"><div><div class="eyebrow">01 &nbsp; / &nbsp; EDITORIAL REVIEW</div><h2>한 개념을 여러 자료로 설명합니다.</h2><p>기존 30편과 용어 380개를 유지합니다. 새 교재는 설명과 실습을 보강할 근거로 연결하고, 학생은 원서를 갖고 있지 않아도 학습을 마칠 수 있도록 구성합니다.</p></div>
 <div class="metrics"><div><strong>${stats.all}</strong><span>용어 380 · 자료 30</span></div><div><strong>${books.length}</strong><span>우선 20 · 선별 6</span></div><div><strong>${units.length}</strong><span>단원 · 8단계</span></div></div></section>
 <div class="space">${head("개념부터 검토하기", "각 항목에서 의견을 남기고 파일로 저장할 수 있습니다.")}</div>
 <div class="grid"><button class="card" data-key="A06">${tag("01  /  타이포그래피")}<h3>폰트와 서체</h3><p>기존 2편과 용어 21개, 서체 분류와 글줄 간격을 보강할 교재 3종을 함께 봅니다.</p><span class="go">단원 열기 →</span></button>
 ${card("02  /  기존 자료", "학습자료 30편", "각 자료의 기존 출처와 추가로 대조할 참고문헌을 구분했습니다. 교재가 없는 분야도 원래 자료를 유지합니다.", "rows", "학습자료 30편")}
 ${card("03  /  근거", "선별한 6종의 사용 범위", "실제로 참고할 단원과 제외할 내용을 확인하세요. 근거 쪽수와 채점 메모는 강사용입니다.", "books", "선별")}</div>
 <div class="hint">학생에게는 개념과 활동을 먼저 보여 주고, 마지막에 자료명과 저자 등 확인한 출처만 표시합니다. 교육과정에서 제외한 두 단원의 번호는 재사용하지 않습니다.</div>
 <div class="split space"><section class="panel">${h("콘텐츠에서 확인한 편집 신호")}${["필사 분량", "표제 반복", "긴 문장", "출처 필드 미확인", "정답 단서"].map((t, i) => bar(["필사 80자 초과", "첫머리 반복", "한 문장 65자 초과", "출처 필드 미확인", "정답 단서 후보"][i], stats.flags[t], stats.all, t)).join("")}${small("410개 기준 · 중복 집계 · 막대를 누르면 해당 목록이 열립니다.")}</section>
 <section class="panel">${h("용어와 실습의 연결 상태")}${bar("학습자료와 연결", stats.linked, stats.terms, "연결됨")}${bar("직접 연결 없음", 380 - stats.linked, 380, "직접 연결 없음")}${bar("실습 경로 있음", stats.active, 380, "실습 경로")}${bar("실습 설정 확인", stats.inactiveEntries, 380, "실습 설정 확인")}${bar("실습 미연결", stats.flags["실습 미연결"], 380, "실습 미연결")}${small("용어 380개 기준 · 상단 두 줄은 학습자료 연결, 하단 세 줄은 실습 경로입니다.")}</section></div>
 <div class="hint">기존 실습 데이터가 있어도 예시만 보이도록 설계된 용어가 있습니다. 195개는 기존 기획 의도를 먼저 확인할 대상입니다. ${nav("rows", "범위 보류 9개 확인", "범위 보류")}</div>
 <details><summary>진단 기준과 한계</summary>${para("학습자료는 도입, 본문, 사례와 근거를, 용어는 정의를 분석했습니다. 따라쓰기는 기존 노트에 보이는 문구를 기준으로 합니다. 문장 65자 초과, 영문 표기 3개 이상, 따라쓰기 80자 초과, 검토할 문장 표현 2개 이상 중 2가지 이상이면 읽기 부담을 높음으로 표시했습니다. 학생의 실측 난이도나 번역 오류 판정으로 쓰지 않습니다.")}${para("출처 필드 미확인은 지정된 도서 또는 외부 참고 필드를 찾지 못했다는 뜻입니다. 같은 표제나 다른 단원의 오답 보기 역시 수정 여부를 판단하기 위한 후보입니다. 표제 반복은 한국어 표제와 정의 첫 글자들이 일치하는 경우입니다.")}${para("교재는 PDF 파일 순서로 표시했습니다. 선정한 쪽과 색인 범위를 대조했으며 전체를 완독하거나 모든 도판을 검수한 결과는 아닙니다. 후보 표현 " + count.length + "개 중 " + count.filter((v) => v.mention.length).length + "개는 기존 본문에서 문자열이 발견됐습니다. 동의어나 개념상 중복은 추가 검토가 필요합니다.")}</details>
 <details><summary>검토 기록과 데이터 보호</summary>${para("이 화면에는 개발본의 기본 콘텐츠와 교재 검토 메모만 들어 있습니다. 원본 PDF, 개인별 진도, 로그인 정보는 포함하지 않습니다. 의견은 창을 닫기 전에 상단의 의견 저장으로 내려받으세요. 같은 판에서 다시 불러올 수 있습니다. 의견을 남겨도 LMS에는 반영되지 않습니다.")}<code>${data.schema} · ${data.revision}</code></details>`;
  }
  function go(p, value = "") {
    page = p;
    index = 0;
    filter = {};
    if (value === "학습자료 30편") filter.kind = "guide";
    else if (value) filter.choice = value;
    $("nav").innerHTML = Object.entries(cat)
      .map(
        ([a, b]) =>
          `<button data-page="${a}" ${page === a ? 'aria-current="page"' : ""}>${b}${a === "notes" ? " " + notes.size : ""}</button>`,
      )
      .join("");
    if (page === "overview") start();
    else {
      const byChoice = {
        rows: [
          "우선 검토",
          "편집 검토",
          "일반 검토",
          "범위 보류",
          "읽기 부담 높음",
          "읽기 부담 중간",
          "읽기 부담 낮음",
          "연결됨",
          "실습 경로",
          ...Object.keys(stats.flags),
        ],
        units: ["교재 연결", "교재 보완", ...Object.values(family)],
        books: ["우선", "선별", "게임", "실습"],
        pairs: ["대표어 제안", "분리 유지", "서로 연결"],
        notes: statuses,
      };
      const sel = (key, title, values) =>
        `<select id="${key}" aria-label="${title}"><option value="">${title}</option>${values
          .map((v) => {
            const [k, t] = Array.isArray(v) ? v : [v, v];
            return `<option value="${esc(k)}" ${filter[key] === k ? "selected" : ""}>${esc(t)}</option>`;
          })
          .join("")}</select>`;
      const desc = {
        rows: "편집 우선순위와 출처, 따라쓰기 원문, 실제 보기까지 대조할 수 있습니다.",
        units: "선수 단원에 따른 권장 순서입니다. 단원 코드는 기존 책장 위치와 별도로 관리합니다.",
        books: "교재의 PDF 순서로 쪽수를 표기했습니다. 우선 20종과 선별 6종만 포함합니다.",
        pairs: "검색어가 겹치거나 구분이 필요한 용어입니다. 각 제목에서 따로 검토할 수 있습니다.",
        notes: "메모는 현재 창에만 있습니다. 닫기 전에 의견을 파일로 저장하세요.",
      };
      $("main").innerHTML =
        head(cat[page], desc[page]) +
        `<div class="filter"><input id="q" type="search" aria-label="목록 검색" placeholder="제목, 키워드, 코드 검색">${sel("choice", "전체 조건", byChoice[page])}${
          page === "rows"
            ? sel("kind", "전체 유형", [
                ["glossary", "용어"],
                ["guide", "학습자료"],
              ]) +
              sel(
                "track",
                "전체 단원",
                [...units]
                  .sort((a, b) => a.code.localeCompare(b.code))
                  .map((u) => [u.code, parent(u.code)]),
              )
            : ""
        }<button id="reset">초기화</button></div><div id="count" aria-live="polite"></div><div id="list"></div>`;
      for (const el of document.querySelectorAll(".filter input,.filter select"))
        el.addEventListener("input", () => {
          filter[el.id] = el.value;
          index = 0;
          render();
        });
      $("reset").onclick = () => go(page);
      render();
    }
    window.scrollTo(0, 0);
  }
  function render() {
    const c = filter.choice,
      query = normal(filter.q || "");
    const has = (...fields) => !query || normal(fields.flat().join(" ")).includes(query);
    let out = "",
      n = 0,
      mode = "grid",
      pages = "";
    if (page === "rows") {
      const arr = rows.filter(
        (r) =>
          (!filter.track || filter.track === r.track) &&
          (!filter.kind || filter.kind === r.kind) &&
          (!c ||
            c === r.priority ||
            c === "읽기 부담 " + r.burden ||
            r.issues.some((i) => i.code === c) ||
            (c === "실습 경로" && r.kind === "glossary" && r.practice) ||
            (c === "연결됨" && r.kind === "glossary" && r.links.length)) &&
          has(r.title, r.key, r.copy, r.track, label(r.track), r.collision),
      );
      n = arr.length;
      mode = "list";
      out = arr
        .slice(index * 20, index * 20 + 20)
        .map(
          (r) =>
            `<button class="line" data-key="${esc(r.key)}" data-group="${r.track[0]}">${tag(r.track)}<span>${esc(r.title)}${small((r.kind === "guide" ? "학습자료" : "용어") + " · 책장 " + r.shelf + " · 필사 " + r.length + "자")}${saved(r.key)}</span><span class="chips">${r.issues
              .slice(0, 3)
              .map((a) => chip(a.code))
              .join(
                "",
              )}${r.issues.length > 3 ? small("+" + (r.issues.length - 3)) : ""}</span><small>${chip(r.priority, r.priority === "우선 검토" ? "hot" : "good")}</small><span>›</span></button>`,
        )
        .join("");
      if (n > 20)
        pages = `<div class="pager"><button data-move="-1" ${!index ? "disabled" : ""}>이전</button>${index + 1} / ${Math.ceil(n / 20)}<button data-move="1" ${(index + 1) * 20 >= n ? "disabled" : ""}>다음</button></div>`;
    } else if (page === "units") {
      const us = units.filter(
        (u) =>
          (!c ||
            (c === "교재 연결" && u.sources.length) ||
            (c === "교재 보완" && !u.sources.length) ||
            c === family[u.code[0]]) &&
          has(
            u.code,
            u.title,
            u.goal,
            u.probes.map((r) => r.name),
          ),
      );
      n = us.length;
      out = us
        .map(
          (u) =>
            `<button class="card" data-key="${u.code}" data-group="${u.code[0]}"><div class="row">${tag(u.code)}${small(u.level + "단계")}${saved(u.code)}</div><h3>${esc(u.title)}</h3>${para(u.goal)}<small>용어 ${u.terms.length} · 학습자료 ${u.guides.length} · 교재 ${u.sources.length}</small><div class="chips">${u.requires.length ? u.requires.map((r) => chip("선수 " + r)).join("") : chip("시작 단원", "good")}${!u.terms.length && !u.guides.length ? chip("주 분류 공백", "hot") : ""}</div></button>`,
        )
        .join("");
    } else if (page === "books") {
      const bs = books
        .filter(
          (b) =>
            (!c || [b.tier, b.mode].includes(c)) &&
            has(b.id, b.title, b.author, b.scope, b.track, b.observation),
        )
        .sort((a, b) => a.id.localeCompare(b.id));
      n = bs.length;
      out = bs
        .map(
          (b) =>
            `<button class="card" data-key="${b.id}" data-group="${b.track[0]}"><div class="row">${tag(b.id.slice(4))}${chip(b.tier, b.tier === "선별" ? "hot" : "good")}${small(b.mode + "형")}${saved(b.id)}</div><h3>${esc(b.title)}</h3>${para(b.scope)}<small>${esc(b.author || "저자 표기 확인 필요")} · ${parent(b.track)}</small></button>`,
        )
        .join("");
    } else if (page === "pairs") {
      const ps = pairs.filter(
        (p) => (!c || p.decision === c) && has(p.rationale, p.keys, p.keys.map(label)),
      );
      n = ps.length;
      mode = "panel";
      out = ps
        .map(
          (p) =>
            `<section class="pair">${links(p.keys)}<div>${chip(p.decision, p.decision === "대표어 제안" ? "hot" : "good")}${para(p.rationale)}</div></section>`,
        )
        .join("");
    } else {
      const ns = [...notes].filter(([k, v]) => (!c || c === v.status) && has(k, label(k), v.note));
      mode = "panel";
      n = ns.length;
      out = ns
        .map(
          ([k, v]) =>
            `<div class="pair">${links([k])}<div>${chip(v.status, "good")}${para(v.note)}</div></div>`,
        )
        .join("");
    }
    $("count").innerHTML =
      `<p class="small" style="margin:12px 0">총 ${n}건 ${n > 20 && page === "rows" ? " · " + (index * 20 + 1) + "–" + Math.min(index * 20 + 20, n) + "번째" : ""}</p>`;
    $("list").innerHTML = n
      ? `<div class="${mode}">${out}</div>${pages}`
      : `<div class="panel">${page === "notes" && !notes.size ? "항목을 열고 의견을 남기면 여기에 모입니다." : "일치하는 항목이 없습니다. 검색어나 조건을 바꿔 보세요."}</div>`;
  }
  function rowInfo(r) {
    const u = get(r.track),
      d = records.find((v) => v.publicationKey === r.key);
    let html = `<div class="row">${chip(r.kind === "guide" ? "학습자료" : "용어")}${chip("책장 " + r.shelf)}${chip(r.priority, "hot")}${chip("읽기 부담 " + r.burden)}</div>${links([r.track])}`;
    if (r.review) html += `<div class="hint">${esc(r.review)}</div>`;
    html += h("기존 따라쓰기 · " + r.length + "자") + `<div class="quote">${esc(r.copy)}</div>`;
    html +=
      h("편집 검토") +
      r.issues
        .map((i) => `<div class="issue"><b>${esc(i.code)}</b><span>${esc(i.action)}</span></div>`)
        .join("");
    if (!r.issues.length)
      html += para("자동 진단에 걸린 항목이 없습니다. 내용 검수는 별도로 진행하세요.");
    html += `<details><summary>가장 긴 문장 · ${r.longest}자</summary>${para(r.sample)}${r.cues.length ? para("표현 후보 · " + r.cues.join(" / ")) : ""}${r.foreign.length ? para("영문 · " + r.foreign.join(", ")) : ""}</details>`;
    for (const p of pairs.filter((p) => p.keys.includes(r.key)))
      html += h(p.decision) + para(p.rationale) + links(p.keys.filter((k) => k !== r.key));
    if (r.also.length) html += h("기존 혼동 용어") + links(r.also);
    html +=
      h("기존 시각자료와 실습") +
      para((r.figureTitle || "대표 도해는 별도 확인") + (r.figure ? " · " + r.figure : "")) +
      para(r.caption);
    html += chip(
      names[r.practice] ||
        (r.entry ? "예시 모드 · " + names[r.entry] + " 데이터 있음" : "연결 실습 없음"),
      r.practice ? "good" : "",
    );
    if (r.modeReason) html += para("기존 설정 이유 · " + r.modeReason);
    if (r.assignment) html += para((!r.practice ? "보관 중인 지시문 · " : "") + r.assignment);
    if (r.criteria.length)
      html += `<ul>${r.criteria.map((v) => `<li>${esc(v)}</li>`).join("")}</ul>`;
    html += `<details><summary>기존 적용 퀴즈와 보기 확인</summary>${para(r.quiz.question)}<ol>${r.quiz.options.map((a, i) => `<li>${esc(a)} ${i === r.quiz.correctIndex ? chip("현재 정답", "good") : ""}</li>`).join("")}</ol>${small("오답 보기의 주 단원 · " + r.quiz.choiceTracks.join(" / "))}</details>`;
    html += h("현재 직접 연결") + links(r.links) + h("현재 참고자료 · 강사용 근거");
    if (!r.refs.length && !r.other) html += para("지정한 출처 필드에서 확인되지 않았습니다.");
    for (const a of r.refs)
      html += para(
        data.sources.find((s) => s.id === a.id).title +
          " · PDF " +
          a.pages.join(", ") +
          "쪽 · " +
          a.section,
      );
    if (r.sourceScope) html += para(r.sourceScope);
    for (const s of r.origin) html += para(s);
    if (r.priority !== "범위 보류") {
      html += h("단원 목표와 평가 방향 · " + u.title) + para(u.method + " · " + u.rubric);
      if (d.suggested.length) html += para("단원에서 함께 볼 자료 후보") + links(d.suggested);
      if (d.candidateSources.length)
        html +=
          para("보강 후보 · 실제 반영 전에는 학생 출처에 표시하지 않습니다.") +
          links(d.candidateSources);
      else html += para("이 항목의 직접 대조 교재는 지정하지 않았습니다.");
    }
    return (
      html +
      `<details><summary>연결 키와 버전</summary>${[
        r.key,
        d.visual.id,
        d.note.id,
        d.practice?.id,
        d.quiz.id,
        "rev " + r.version,
      ]
        .filter(Boolean)
        .map((t) => `<div><code>${esc(t)}</code></div>`)
        .join("")}</details>`
    );
  }
  function bookInfo(b) {
    const compare = get(b.compare);
    return `<div class="row">${chip(b.tier === "선별" ? "선별 단원만" : "우선 제작", b.tier === "선별" ? "hot" : "good")}${chip(b.mode + "형")}${small(b.author || "저자 표기 확인 필요")}</div>${h(b.scope)}${para("PDF " + b.pages.join(", ") + "쪽 · 총 " + b.total + "쪽")}${small(b.searchable ? "PDF에서 공백 제외 60자 이상 추출된 쪽은 " + b.searchable + "쪽입니다." : "텍스트 추출이 어려워 지정한 쪽을 이미지로 대조했습니다.")}${para(b.observation)}${h("활동 제안")}${para(b.proposal)}${h("판정 기준과 한계")}${para(b.boundary)}${h("주 단원")}${links([b.track])}${h("함께 대조할 교재")}${links([b.compare])}${para(compare.scope + " · " + compare.boundary)}${h("기존 콘텐츠와 대조할 후보")}${links(b.related)}<div class="hint">연결 후보는 관련 개념을 대조하기 위한 목록입니다. 교재가 각 용어의 전체 설명을 뒷받침하는지는 따로 확인합니다.</div>`;
  }
  function unitInfo(u) {
    const next = units.filter((v) => v.requires.includes(u.code)).map((v) => v.code);
    const focus =
      u.code === "A06"
        ? h("폰트와 서체 · 개념별 연결 예시") +
          para(
            "기존 용어에서 서체의 조형 특징과 폰트의 쓰임을 구별합니다. 획 끝을 비교할 때와 줄 간격을 비교할 때는 서로 다른 교재를 대조합니다.",
          ) +
          links(["glossary:font", "glossary:typeface", "glossary:type-classification"]) +
          links(u.guides) +
          h("교재별 참고 범위 · 강사 검토용") +
          u.sources
            .map(
              (id) =>
                links([id]) + para(get(id).scope + " · PDF " + get(id).pages.join(", ") + "쪽"),
            )
            .join("")
        : "";
    return `<div class="row">${chip(family[u.code[0]], "good")}${chip("권장 " + u.level + "단계")}</div>${para(u.goal)}${focus}${h("선수 단원")}${u.requires.length ? links(u.requires) : para("바로 시작할 수 있는 단원입니다.")}${next.length ? h("다음 단원") + links(next) : ""}${h("활동 제안과 평가 기준")}${para(u.method)}${para(u.rubric)}${focus ? "" : h("대조 교재") + (u.sources.length ? links(u.sources) : para("이번 26종에서 주 근거를 지정하지 않았습니다. 기존 자료와 별도 전문 출처를 우선 검토합니다."))}${h("보완할 표제 후보")}${u.probes.map((p) => `<div>${chip(p.status)} <b>${esc(p.name)}</b> ${p.mention.length ? links(p.mention) : ""}</div>`).join("")}${small("표제와 별칭, 본문 일부의 문자열 대조입니다. 언급 여부와 개념 설명의 충분성은 구분해서 봅니다.")}${focus ? "" : h("기존 학습자료 · " + u.guides.length) + links(u.guides)}${u.suggestedGuides.some((k) => !u.guides.includes(k)) ? h("함께 검토할 자료") + links(u.suggestedGuides.filter((k) => !u.guides.includes(k))) : ""}${h("기존 용어 · " + u.terms.length)}${small("자료와 미연결 " + u.unlinked + "개 · 실습 경로 " + u.active + "개 · 단원 전체 중 범위 보류 " + u.hold + "개")}${links(u.terms)}`;
  }
  function detail(k, back = false) {
    const r = get(k);
    if (!r) return;
    if (current && !back) historyKeys.push(current);
    current = k;
    const note = notes.get(k);
    $("inside").innerHTML = `<code>${esc(k)}</code><h2 id="subject">${esc(r.title)}</h2>
 <div class="row" style="margin:12px 0"><button id="jump" class="minor">검토 의견으로 이동 ↓</button>${saved(k)}</div>
 ${r.kind ? rowInfo(r) : r.code ? unitInfo(r) : bookInfo(r)}
 <h3 id="memo">검토 의견</h3>
 <label>판단 <select id="decision">${statuses.map((v) => `<option ${note?.status === v ? "selected" : ""}>${v}</option>`).join("")}</select></label>
 <textarea id="comment" rows="3" maxlength="2000" aria-label="검토 메모" placeholder="검토한 내용이나 바꿀 점을 적어 주세요. 개인 정보는 적지 마세요.">${esc(note?.note || "")}</textarea>
 <div class="row"><button class="primary" id="apply">의견 담기</button>${note ? '<button id="drop">이 의견 빼기</button>' : ""}${small("창을 닫기 전 상단에서 파일로 저장하세요.")}</div>`;
    $("jump").onclick = () => {
      $("decision").focus();
      $("memo").scrollIntoView();
    };
    $("apply").onclick = () => {
      notes.set(k, { status: $("decision").value, note: $("comment").value.trim() });
      changed();
    };
    if ($("drop"))
      $("drop").onclick = () => {
        notes.delete(k);
        changed();
      };
    $("back").disabled = !historyKeys.length;
    if (!$("view").open) $("view").showModal();
    $("view").scrollTop = 0;
    $("close").focus({ preventScroll: true });
  }
  function updateCount() {
    $("status").textContent = "의견 " + notes.size + "건" + (dirty ? " · 저장 전" : "");
    document.querySelector('nav [data-page="notes"]').textContent = "검토 의견 " + notes.size;
    $("save").disabled = !notes.size;
  }
  function changed() {
    dirty = true;
    $("view").close();
    updateCount();
    if (page !== "overview") render();
  }
  $("view").onclose = () => {
    current = "";
    historyKeys = [];
  };
  $("close").onclick = () => $("view").close();
  $("back").onclick = () => detail(historyKeys.pop(), true);
  document.addEventListener("click", (ev) => {
    const el = ev.target.closest("button");
    if (!el) return;
    const a = el.dataset;
    if (a.page) go(a.page, a.filter);
    if (a.move) {
      index += Number(a.move);
      render();
      $("count").scrollIntoView();
    }
    if (a.key) detail(a.key);
  });
  $("save").onclick = () => {
    const file = {
      schema: "review-notes/v1",
      revision: data.revision,
      notes: [...notes].map(([key, v]) => ({ key, ...v })),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "QUEST_review_" + data.revision + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    dirty = false;
    updateCount();
  };
  $("read").onclick = () => $("file").click();
  $("file").onchange = async (ev) => {
    try {
      const f = ev.target.files[0];
      if (!f) return;
      if (f.size > 5000000) throw Error();
      const doc = JSON.parse(await f.text());
      const previous = doc.revision === "f711e7d5b9fcc2c5";
      const retired = new Set(["A05", "A07", "ref-06.3", "ref-05.4"]);
      let excluded = 0;
      if (
        doc.schema !== "review-notes/v1" ||
        (!previous && doc.revision !== data.revision) ||
        !Array.isArray(doc.notes) ||
        doc.notes.length > entries.size + (previous ? 4 : 0)
      )
        throw Error();
      const additions = new Map();
      for (const v of doc.notes) {
        if (previous && retired.has(v.key)) {
          excluded++;
          continue;
        }
        if (
          !entries.has(v.key) ||
          additions.has(v.key) ||
          !statuses.includes(v.status) ||
          typeof v.note !== "string" ||
          v.note.length > 2000
        )
          throw Error();
        additions.set(v.key, { note: v.note, status: v.status });
      }
      let skipped = 0;
      for (const [k, v] of additions)
        if (!notes.has(k)) notes.set(k, v);
        else skipped++;
      go("notes");
      updateCount();
      if (skipped) $("status").textContent += " · 기존 의견 " + skipped + "건 유지";
      if (previous)
        $("status").textContent +=
          " · 1판에서 가져옴 · 제외된 항목 " + excluded + "건은 원본에 유지";
    } catch {
      $("status").textContent = "이 판에 맞는 의견 파일을 선택하세요.";
    } finally {
      ev.target.value = "";
    }
  };
  window.addEventListener("beforeunload", (ev) => {
    if (dirty && notes.size) {
      ev.preventDefault();
      ev.returnValue = true;
    }
  });
  go("overview");
  updateCount();
})();
