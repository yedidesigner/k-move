// A curriculum edition lives outside QuestAccountState. A track never substitutes for a shelf.
export type PublicationKey = `${"guide" | "glossary"}:${string}`;
export type UnitCode = `${"A" | "B" | "C" | "D"}${number}`;
export type Candidate = {
  key: PublicationKey;
  kind: "guide" | "glossary";
  title: string;
  track: UnitCode;
  shelf: string;
  category: string;
  links: PublicationKey[];
  practice: string;
  entry: string;
  version: string;
  copy: string;
  figure: string;
  quiz: { question: string; options: string[]; correctIndex: number };
  priority: string;
};
export type Evidence = {
  id: string;
  track: UnitCode;
  scope: string;
  pages: number[];
  tier: "우선" | "선별";
  related: PublicationKey[];
};
export type Edition = {
  schema: "quest-curriculum/v1";
  status: "review";
  units: { code: UnitCode; requires: UnitCode[]; suggestedGuides: PublicationKey[] }[];
  books: Evidence[];
  rows: Candidate[];
};
// A UI can only join visible keys from its own, already filtered catalog.
export function projectEdition(edition: Edition, visible: ReadonlySet<string>) {
  const assets = new Map<PublicationKey, string[]>();
  for (const b of edition.books) {
    for (const key of b.related) {
      const refs = assets.get(key) ?? [];
      refs.push(b.id);
      assets.set(key, refs);
    }
  }
  const unitMap = new Map(edition.units.map((u) => [u.code, u]));
  const complete = edition.rows.every((row) => visible.has(row.key));
  const records = edition.rows
    .filter((row) => visible.has(row.key))
    .map((row) => {
      const key = row.key;
      const unit = unitMap.get(row.track);
      if (!unit) throw Error("Unknown unit " + row.track);
      const links = row.links.filter((k) => visible.has(k));
      const suggested =
        row.kind === "guide" || row.priority === "범위 보류"
          ? []
          : unit.suggestedGuides.filter((k) => visible.has(k) && !links.includes(k));
      return {
        publicationKey: key,
        title: row.title,
        edition: row.version,
        section: unit.code,
        prerequisites: unit.requires,
        shelf: row.shelf,
        category: row.category,
        related: links,
        suggested,
        candidateSources: assets.get(key) ?? [],
        visual: { id: `visual:${key}`, current: row.figure || null },
        note: { id: `copy:${key}`, text: row.copy },
        practice: row.practice ? { id: `practice:${key}`, kind: row.practice } : null,
        quiz: complete
          ? {
              id: `quiz:${key}`,
              question: row.quiz.question,
              choices: row.quiz.options,
              correct: row.quiz.correctIndex,
            }
          : null,
      };
    });
  return records;
}
export function attachCurriculum<T extends { key: string }>(
  visible: readonly T[],
  edition: Edition,
) {
  const keys = new Set(visible.map((i) => i.key));
  if (keys.size !== visible.length) throw Error("Duplicate visible key");
  const records = new Map<string, ReturnType<typeof projectEdition>[number]>();
  for (const record of projectEdition(edition, keys)) {
    if (records.has(record.publicationKey)) throw Error("Duplicate edition key");
    records.set(record.publicationKey, record);
  }
  // Future publications stay visible and unclassified. Never mutate their state.
  return visible.map((item) => ({ item, curriculum: records.get(item.key) ?? null }));
}
