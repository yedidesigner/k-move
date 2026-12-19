import mapping from "./mapping.json" with { type: "json" };
import pairs from "./pairs.json" with { type: "json" };
import { strict as check } from "node:assert";
import { createHash } from "node:crypto";
export { mapping, pairs };
export const digest = (data) => createHash("sha256").update(JSON.stringify(data)).digest("hex");
const classes = Object.entries(mapping).flatMap(([c, keys]) => keys.map((k) => [k, c]));
const domain = new Map(classes);
const normalize = (v) =>
  v
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]/gu, "");
const size = (s) => Array.from(s).length;
const sentences = new Intl.Segmenter("ko", { granularity: "sentence" });
const count = (a, fn) => a.filter(fn).length;
const measure = (body) => Array.from(sentences.segment(body), (s) => size(s.segment.trim()));
const by = (rows, fn) =>
  Object.fromEntries(
    [...new Set(rows.map(fn))].sort().map((k) => [k, count(rows, (r) => fn(r) === k)]),
  );
const focus = {
  "guide:identity-and-brand-systems":
    "브랜드 철학과 전략은 이번 핵심 과정에서 보류하고, 문자·기호 조합만 별도 검토한다.",
  "glossary:dopamine":
    "화면 반응을 신경전달물질로 단정하는 문항을 피한다. 교재 범위 밖이므로 별도 검토한다.",
  "glossary:lightness":
    "HSL 수치와 지각적 밝기의 구별을 유지한다. 배경만 바꾼 비교 자료가 필요하다.",
  "glossary:leading": "인쇄 조판과 화면의 줄 높이 설정을 구별한다. 두 기준선의 위치를 표시한다.",
  "glossary:hamburger-menus":
    "여는 아이콘과 열린 메뉴 영역을 나눠 보여 준다. ‘트리거’라는 용어보다 아이콘을 눌렀을 때 일어나는 일을 먼저 설명한다.",
};
export function audit(s) {
  const { items } = s;
  check.equal(domain.size, classes.length, "Repeated content in mapping");
  check.deepEqual([...domain.keys()].sort(), items.map((r) => r.key).sort(), "Review source drift");
  const terms = items.filter((r) => r.kind === "glossary"),
    guides = items.filter((r) => r.kind === "guide");
  const docs = new Map(s.sources.map((r) => [r.id, r]));
  const seen = new Map(),
    index = new Map(items.map((r) => [r.key, r]));
  for (const t of terms) {
    for (const v of [t.data.english, t.data.korean, ...(t.data.aliases || [])]) {
      const alias = normalize(v);
      if (!alias) continue;
      if (!seen.has(alias)) seen.set(alias, new Set());
      seen.get(alias).add(t.key);
    }
  }
  const clashes = [...seen]
    .filter(([, ks]) => ks.size > 1)
    .map(([name, ks]) => ({ name, keys: [...ks] }));
  const answers = new Map(
    items.map((r) => [r.quiz.options[r.quiz.correctIndex], domain.get(r.key)]),
  );
  const rows = items.map((t) => {
    const g = t.kind === "guide",
      d = t.data,
      q = t.quiz,
      track = domain.get(t.key);
    const links = t.links.map((id) => (g ? "glossary:" : "guide:") + id);
    for (const key of links)
      check(index.get(key)?.links.includes(t.id), "Broken or one-way link " + key);
    check.equal(new Set(links).size, links.length);
    const text = g
      ? [d.intro, ...d.sections.map((a) => a.body), d.decision.context, d.decision.why].join("\n")
      : d.description.split("[실무 참고]")[0].trim();
    const sample =
      Array.from(sentences.segment(text), (s) => s.segment.trim()).sort(
        (a, b) => size(b) - size(a),
      )[0] || "";
    const longest = Math.max(0, ...measure(text)),
      length = size(t.copy);
    const clipped = t.rawCopy.trim().replace(/\s+/gu, " ") !== t.copy;
    const repeated = !g && !!d.korean && text.startsWith(d.korean);
    const cues = [
      ...new Set(
        text.match(
          /에 의해|에 대한|에 있어서|에 대하여|을 통해|를 통해|을 기반으로|를 기반으로|함으로써|하는 것을|하는 데 있어|할 수 있도록|[가-힣]+되어지는|[가-힣]+되어진/gu,
        ) || [],
      ),
    ];
    const foreign = [...new Set(text.match(/\b[A-Za-z][A-Za-z0-9-]+\b/g) || [])];
    const refs = t.refs.map((a) => ({
      id: a.sourceId,
      pages: a.pdfPages,
      section: a.section,
      relation: a.relation,
      valid:
        !!docs.get(a.sourceId) &&
        !!a.pdfPages?.length &&
        a.pdfPages.every(
          (n) => Number.isInteger(n) && n >= 1 && n <= docs.get(a.sourceId).pageCount,
        ),
    }));
    const matches = pairs.filter((p) => p.keys.includes(t.key));
    const collision = clashes.filter((c) => c.keys.includes(t.key)).map((c) => c.name);
    const choices = q.options
      .filter((_, i) => i !== q.correctIndex)
      .map((a) => answers.get(a) || null);
    check(
      q.question?.trim() &&
        q.options.length === 3 &&
        q.options[q.correctIndex]?.trim() &&
        new Set(q.options).size === 3,
      "Malformed question " + t.key,
    );
    const otherSubjects = choices.every((c) => c && c !== track);
    const nameInClue =
      !g &&
      [d.korean, d.english].some(
        (n) => normalize(n).length >= 3 && normalize(q.question).includes(normalize(n)),
      );
    const hold =
      /^(brand-|non-disclosure|nda$|presentation|presenter$|elevator-pitch|identity-and-brand-systems)/.test(
        t.id,
      );
    const issues = [];
    function add(test, code, action) {
      if (test) issues.push({ code, action });
    }
    add(hold, "범위 재검토", "기존 소장은 유지하고 새 기본 과정 편입을 보류한다.");
    add(
      refs.some((a) => !a.valid),
      "쪽수 오류",
      "자료 ID와 PDF 쪽수를 대조한다.",
    );
    add(clipped, "문구 잘림", "140자 이내에서 뜻이 완결되는 문장으로 지정한다.");
    add(
      matches.some((p) => p.decision === "대표어 제안"),
      "대표어 후보",
      "대표 표제를 정하고 검색어로 연결한다. 두 기록은 보존한다.",
    );
    add(
      !refs.length && !t.other,
      "출처 필드 미확인",
      "정의의 근거와 적용 범위를 확인한 뒤 출처를 연결한다.",
    );
    add(collision.length, "검색어 충돌", "검색 결과에 분야와 구별 기준을 붙인다.");
    add(repeated, "표제 반복", "따라쓰기 앞에서 중복되는 표제를 한 번만 보인다.");
    add(length > 80, "필사 분량", "한 가지 판단이 담긴 짧은 문장을 따로 고른다.");
    add(longest > 65, "긴 문장", "조건, 행동, 결과를 구별해 가장 긴 문장을 나눈다.");
    add(
      cues.length,
      "문장 표현",
      "주어와 행동이 명확한지 읽어 본다. 원서 번역 여부는 단정하지 않는다.",
    );
    add(foreign.length >= 3, "영문 병기", "처음 등장할 때만 한글 풀이와 함께 제시한다.");
    add(nameInClue, "정답 단서", "질문에 표제가 노출되는지 확인한다.");
    add(otherSubjects, "타 단원 보기", "같은 상황에서 혼동할 수 있는 오답이 있는지 살핀다.");
    add(!links.length, "직접 연결 없음", "단원의 학습 목표와 맞는 자료에만 연결한다.");
    add(
      !t.practice,
      t.entry ? "실습 설정 확인" : "실습 미연결",
      t.entry
        ? "기존에 예시만 보이게 한 이유와 실습 내용을 함께 검토한다."
        : "용어의 성격에 맞는 확인 활동을 검토한다.",
    );
    add(!t.figure, "대표 도해 별도 확인", "전용 뷰어나 본문 그림을 확인한다.");
    const burden =
      Number(longest > 65) +
      Number(foreign.length >= 3) +
      Number(length > 80) +
      Number(cues.length >= 2);
    const priority = hold
      ? "범위 보류"
      : issues.some((i) =>
            ["쪽수 오류", "문구 잘림", "대표어 후보", "출처 필드 미확인"].includes(i.code),
          )
        ? "우선 검토"
        : issues.some((i) =>
              ["긴 문장", "표제 반복", "정답 단서", "필사 분량", "검색어 충돌"].includes(i.code),
            )
          ? "편집 검토"
          : "일반 검토";
    return {
      key: t.key,
      kind: t.kind,
      title: t.title,
      category: t.category,
      shelf: t.shelf,
      track,
      links,
      refs,
      other: t.other,
      sourceScope: t.sourceScope || "",
      figure: t.figure,
      practice: t.practice,
      modeReason: t.entry && !t.practice ? t.modeReason || "" : "",
      entry: t.entry || "",
      copy: t.copy,
      sample,
      figureTitle: t.figTitle || "",
      caption: t.caption || "",
      assignment: t.assignment || "",
      criteria: t.criteria || [],
      origin: [...new Set(t.origin)],
      also: (t.confused || []).map((id) => "glossary:" + id).filter((k) => index.has(k)),
      length,
      longest,
      foreign,
      cues,
      collision,
      quiz: {
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        choiceTracks: choices,
      },
      burden: burden >= 2 ? "높음" : burden ? "중간" : "낮음",
      priority,
      issues,
      review: focus[t.key] || "",
      version: digest([
        t.data,
        t.refs,
        t.copy,
        t.quiz,
        t.figure,
        t.practice,
        t.assignment,
        t.caption,
        t.origin,
        t.depth,
      ]).slice(0, 16),
    };
  });
  const codes = rows.flatMap((r) => r.issues.map((i) => i.code));
  const stats = {
    all: items.length,
    terms: terms.length,
    guides: guides.length,
    links: terms.reduce((n, r) => n + r.links.length, 0),
    linked: count(terms, (r) => r.links.length),
    active: count(terms, (r) => r.practice),
    inactiveEntries: count(terms, (r) => r.entry && !r.practice),
    shelves: by(rows, (r) => r.shelf),
    priorities: by(rows, (r) => r.priority),
    flags: by(codes, (c) => c),
    practice: by(terms, (r) => r.practice || "없음"),
    refs: rows.reduce((n, r) => n + r.refs.length, 0),
  };
  return {
    rows,
    stats,
    pairs,
    clashes,
    sources: s.sources.map(({ id, title, pageCount }) => ({ id, title, pageCount })),
  };
}
