import tracks from "./tracks.json" with { type: "json" };
import evidence from "./evidence.json" with { type: "json" };
import { strict as check } from "node:assert";
export { tracks, evidence };
// Explicit allowlist. New books, merged units and widened extracts require a separate review.
const core =
  "01.1 01.2 01.3 01.4 01.5 01.6 01.7 01.8 02.1 03.1 03.2 04.1 04.2 05.2 05.3 06.1 06.2 07.1 07.2 08.1".split(
    " ",
  );
const limited = {
  "02.3": ["도상과 지표 및 상징", [22, 23, 24, 25, 26]],
  "04.3": ["양의 공간과 음의 공간", [79, 80]],
  "03.3": ["판면과 블록 그리드 및 단", [84, 85, 86, 87]],
  "05.1": ["슬랩 세리프와 산세리프", [116, 117, 174, 175]],
  "09.2": ["고객 요구와 차별점", [51, 52, 53, 54, 108]],
  "09.3": ["주장과 근거의 연결", [124, 125, 126, 127]],
};
const tidy = (s) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^a-z가-힣0-9]/g, "");
export function plan(audit, snapshot, units = tracks, books = evidence) {
  const rows = new Map(audit.rows.map((r) => [r.key, r]));
  const codes = new Map(units.map((u) => [u.code, u]));
  check.equal(units.length, 34);
  for (const code of ["A05", "A07"]) check(!codes.has(code), "Retired curriculum unit " + code);
  check.equal(codes.size, units.length);
  for (const r of rows.values()) check(codes.has(r.track));
  const levels = new Map(),
    visiting = new Set();
  function depth(code) {
    check(codes.has(code), "Missing prerequisite " + code);
    check(!visiting.has(code), "Curriculum cycle " + code);
    if (!levels.has(code)) {
      visiting.add(code);
      levels.set(code, 1 + Math.max(0, ...codes.get(code).requires.map(depth)));
      visiting.delete(code);
    }
    return levels.get(code);
  }
  check.deepEqual(
    books.map((b) => b.id).sort(),
    core
      .concat(Object.keys(limited))
      .map((i) => "ref-" + i)
      .sort(),
    "Book scope",
  );
  for (const b of books) {
    const code = b.id.substring(4);
    check(codes.has(b.track) && b.scope && b.observation && b.boundary && b.proposal);
    check(b.compare !== b.id && books.some((o) => o.id === b.compare));
    check(["게임", "실습"].includes(b.mode));
    check(
      b.pages.length > 0 && b.pages.every((n) => Number.isInteger(n) && n >= 1 && n <= b.total),
      "Page range " + b.id,
    );
    check(new Set(b.pages).size === b.pages.length && b.searchable <= b.total);
    check(
      b.related.length &&
        b.related.every((k) => rows.has(k) && rows.get(k).priority !== "범위 보류"),
    );
    if (limited[code]) {
      check.equal(b.tier, "선별");
      check.deepEqual([b.scope, b.pages], limited[code], "Selected unit scope " + code);
    } else check.equal(b.tier, "우선");
  }
  const terms = snapshot.items.filter((t) => t.kind === "glossary");
  const aliases = terms.map((t) => ({
    key: t.key,
    words: [t.data.korean, t.data.english, ...(t.data.aliases || [])].map(tidy),
  }));
  const texts = snapshot.items.map((t) => ({
    key: t.key,
    body: (t.kind === "guide"
      ? [t.title, t.data.intro, ...t.data.sections.map((s) => s.body)].join(" ")
      : [t.data.description, t.data.example].join(" ")
    )
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^a-z가-힣0-9]+/g, " "),
  }));
  const modules = units
    .map((u) => {
      const items = audit.rows.filter((r) => r.track === u.code);
      const sources = books.filter((b) => b.track === u.code);
      const glossary = items.filter((r) => r.kind === "glossary");
      check(
        u.suggestedGuides.every(
          (k) => rows.get(k)?.kind === "guide" && rows.get(k).priority !== "범위 보류",
        ),
      );
      const probes = u.probes.map((name) => {
        const query = tidy(name);
        const found = aliases.filter((t) => t.words.includes(query)).map((t) => t.key);
        const phrase = new RegExp(
          "(?:^| )" +
            name.toLowerCase().split(" ").map(tidy).join(" ?") +
            "(?:$| |[은는이가을를의로와과에도만과])",
        );
        const mention = texts.filter((t) => phrase.test(t.body)).map((t) => t.key);
        return {
          name,
          found,
          mention,
          status: found.length ? "표제 일치" : mention.length ? "본문 언급" : "표제 검토",
        };
      });
      return {
        ...u,
        level: depth(u.code),
        probes,
        terms: glossary.map((r) => r.key),
        guides: items.filter((r) => r.kind === "guide").map((r) => r.key),
        sources: sources.map((b) => b.id),
        unlinked: glossary.filter((r) => !r.links.length).length,
        active: glossary.filter((r) => r.practice).length,
        hold: items.filter((r) => r.priority === "범위 보류").length,
      };
    })
    .sort((a, b) => a.level - b.level || a.code.localeCompare(b.code));
  return { modules, books, reserved: ["E01", "E02", "E03", "E04", "E05"] };
}
