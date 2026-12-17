import type { ManagedTerm } from "@/lib/content-model";
import { getGlossaryDepth } from "@/data/glossary-depth";
import { getLearningMode } from "@/data/glossary-learning";
import {
  inferBookCategory,
  type ContentMetaOverride,
  type OwnedBook,
  type QuestAccountState,
} from "./engine";

export function normalizeSearch(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
}

export function glossaryMission(term: ManagedTerm) {
  const definition = term.description.split("[실무 참고]")[0]?.trim() || term.example;
  const topic =
    term.topic || (term.id.startsWith("vibe-") ? "vibe_coding" : getGlossaryDepth(term.id)?.topic);
  return {
    contentKind: "glossary" as const,
    contentKey: term.id,
    title: term.korean ? `${term.english} (${term.korean})` : term.english,
    categoryKey: inferBookCategory(topic),
    keySentence: term.korean ? `${term.korean}: ${definition}` : definition,
  };
}

// Only published terms enter the index, including the pool of quiz distractors.
export function indexGlossary(terms: ManagedTerm[], meta: Record<string, ContentMetaOverride>) {
  const byId = new Map<string, ReturnType<typeof indexEntry>>();
  for (const term of terms) {
    const override = meta[`glossary:${term.id}`];
    if (override?.isHidden || !term.id.trim()) continue;
    byId.set(term.id, indexEntry(term, override));
  }
  return byId;
}
function indexEntry(term: ManagedTerm, override?: ContentMetaOverride) {
  const mission = glossaryMission(term);
  if (override) mission.categoryKey = override.categoryKey;
  const words = [term.english, term.korean, term.pronunciation, ...(term.aliases ?? [])];
  return {
    term,
    mission,
    mode: getLearningMode(term) ?? "example",
    name: normalizeSearch(words.join(" ")),
    text: normalizeSearch([...words, term.description, term.example].join(" ")),
  };
}
export type LibraryIndex = ReturnType<typeof indexGlossary>;
type Entry = ReturnType<typeof indexEntry>;
export function glossaryProgress(index: LibraryIndex, account: QuestAccountState) {
  const owned = new Set(
    account.books.filter((b) => b.contentKind === "glossary").map((b) => b.contentKey),
  );
  return Array.from(index.values(), (entry) => ({
    ...entry,
    status: owned.has(entry.term.id)
      ? "owned"
      : account.readingProgress[`glossary:${entry.term.id}`]?.activeSeconds
        ? "reading"
        : "new",
  }));
}

export function searchGlossary<
  T extends Pick<Entry, "name" | "text"> & {
    status: string;
    mode: string;
    mission: { categoryKey: string };
  },
>(rows: T[], query: string, category: string, status: string, mode: string) {
  const words = query.trim().split(/\s+/).map(normalizeSearch);
  const results = rows.filter(
    (row) =>
      (!category || category === row.mission.categoryKey) &&
      (!status || status === row.status) &&
      (!mode || mode === row.mode) &&
      words.every((word) => row.text.includes(word)),
  );
  const score = (row: T) =>
    row.name.startsWith(normalizeSearch(query))
      ? 0
      : words.every((word) => row.name.includes(word))
        ? 1
        : 2;
  return query ? results.sort((a, b) => score(a) - score(b)) : results;
}

// Project the current publication onto the shelf without rewriting the acquisition snapshot or ledger.
export function shelfPublication(book: OwnedBook, index: LibraryIndex): OwnedBook {
  if (book.contentKind !== "glossary" || /^demo-book-\d+$/.test(book.contentKey)) return book;
  const entry = index.get(book.contentKey);
  if (!entry || book.substituteCover)
    return { ...book, title: "비공개 용어", copiedSentence: "", substituteCover: true };
  return { ...book, title: entry.mission.title, categoryKey: entry.mission.categoryKey };
}

export function glossaryQuiz(entry: Entry, index: LibraryIndex) {
  const { term, mission } = entry;
  const clue = term.example.trim() || term.description.split("[실무 참고]")[0]?.trim();
  if (!clue) return undefined;
  const seed = [...term.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0);
  const options: string[] = [];
  const pool = [...index.values()];
  for (let i = 0; i < pool.length && options.length < 2; i++) {
    const other = pool[(seed + i) % pool.length]!;
    if (
      other.term.id === term.id ||
      normalizeSearch(other.term.english) === normalizeSearch(term.english) ||
      options.includes(other.mission.title) ||
      other.term.example === clue
    )
      continue;
    options.push(other.mission.title);
  }
  if (options.length < 2) return undefined;
  const correctIndex = seed % 3;
  options.splice(correctIndex, 0, mission.title);
  return {
    question: `다음 사례에 해당하는 용어를 선택하세요. “${clue}”`,
    options,
    correctIndex,
    hint:
      term.description.split("[실무 참고]")[0]?.trim() || "핵심 구조와 사례를 다시 비교해 보세요.",
  };
}
