import { getResourceCollection } from "@/data/resource-collections";
import type { StudyGuide } from "@/data/study-materials";
import type { ManagedTerm } from "@/lib/content-model";
import type { LibraryQuizSpec } from "@/components/quest/LibraryMissionPanel";
import type { BookCategoryKey, ContentMetaOverride, OwnedBook, QuestAccountState } from "./engine";
import {
  indexGlossary,
  normalizeSearch,
  shelfPublication,
  type LibraryIndex,
} from "./glossary-library";

const categories = {
  vibe: "vibe_coding",
  ai: "ai_core",
  ux: "ux_ui",
  design: "design_theory",
  practice: "practice_guide",
} as const;
export type Kind = OwnedBook["contentKind"];
export const publicationKey = (book: Pick<OwnedBook, "contentKind" | "contentKey">) =>
  book.contentKind + ":" + book.contentKey;

export function guideMission(
  guide: StudyGuide,
  categoryKey: BookCategoryKey = categories[getResourceCollection(guide)],
) {
  return {
    contentKind: "guide" as const,
    contentKey: guide.id,
    title: guide.title,
    categoryKey,
    keySentence: guide.summary.trim() || guide.intro.trim(),
  };
}

function guideItem(guide: StudyGuide, terms: LibraryIndex, override?: ContentMetaOverride) {
  // Resolve names from the active index. Never keep a hidden term as a search keyword or link.
  const related = new Set(guide.relatedTerms.map((t) => t.id));
  if (guide.visualTermId) related.add(guide.visualTermId);
  const relatedTerms = [...related].flatMap((id) => {
    const term = terms.get(id)?.term;
    return term ? [{ id, english: term.english, korean: term.korean }] : [];
  });
  const safe = { ...guide, relatedTerms };
  if (safe.visualTermId && !terms.has(safe.visualTermId)) delete safe.visualTermId;
  const mission = guideMission(safe, override?.categoryKey);
  const name = normalizeSearch(guide.title);
  const text = normalizeSearch(
    [
      guide.title,
      guide.summary,
      guide.intro,
      guide.category,
      ...guide.sections.flatMap((s) => [s.title, s.body, ...(s.bullets ?? [])]),
      ...guide.objectives,
      ...relatedTerms.flatMap((t) => [t.english, t.korean]),
      guide.decision.context,
      guide.exercise.brief,
    ].join(" "),
  );
  return {
    kind: "guide" as const,
    mode: "guide" as const,
    guide: safe,
    mission,
    name,
    text,
    key: publicationKey(mission),
  };
}

type TermItem = (LibraryIndex extends Map<string, infer E> ? E : never) & {
  kind: "glossary";
  key: string;
};
export type GuideItem = ReturnType<typeof guideItem>;
export type LibraryItem = TermItem | GuideItem;
export function indexLibrary(
  glossary: ManagedTerm[],
  guides: StudyGuide[],
  meta: Record<string, ContentMetaOverride>,
) {
  const terms = indexGlossary(glossary, meta);
  const items = new Map<string, LibraryItem>();
  const resources = new Map<string, GuideItem>();
  const related = new Map<string, GuideItem[]>();
  for (const g of guides) {
    const override = meta["guide:" + g.id];
    if (!g.id.trim() || !g.title.trim() || override?.isHidden || resources.has(g.id)) continue;
    const item = guideItem(g, terms, override);
    resources.set(g.id, item);
    items.set(item.key, item);
    for (const t of item.guide.relatedTerms) {
      related.set(t.id, [...(related.get(t.id) ?? []), item]);
    }
  }
  for (const [id, entry] of terms) {
    const key = "glossary:" + id;
    items.set(key, { ...entry, key, kind: "glossary" });
  }
  return { terms, resources, items, related };
}
export type Catalog = ReturnType<typeof indexLibrary>;

export function libraryProgress(catalog: Catalog, account: QuestAccountState) {
  const owned = new Set(account.books.map(publicationKey));
  return Array.from(catalog.items.values(), (item) => ({
    ...item,
    status: owned.has(item.key)
      ? ("owned" as const)
      : account.readingProgress[item.key]?.activeSeconds
        ? ("reading" as const)
        : ("new" as const),
  }));
}

export function libraryCover(book: OwnedBook, catalog: Catalog) {
  if (book.contentKind === "glossary") return shelfPublication(book, catalog.terms);
  if (/^demo-book-\d+$/.test(book.contentKey)) return book;
  const item = catalog.resources.get(book.contentKey);
  if (!item || book.substituteCover)
    return { ...book, title: "비공개 학습자료", copiedSentence: "", substituteCover: true };
  return { ...book, title: item.mission.title, categoryKey: item.mission.categoryKey };
}

// A decision and its original scenario are kept together. New summaries also work without a scenario.
export function guideQuiz(item: GuideItem, catalog: Catalog): LibraryQuizSpec {
  const { guide, mission } = item;
  const scenario = guide.decision.context.trim();
  const decision = scenario && guide.decision.choice.trim();
  const correct = decision || mission.title;
  const seed = Array.from(guide.id).reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 0);
  const other = [...catalog.resources.values()].filter((g) => g.key !== item.key);
  const choices = new Set<string>();
  for (let n = 0; n < other.length && choices.size < 2; n++) {
    const g = other[(n + seed) % other.length]!.guide;
    const answer = decision ? g.decision.choice.trim() : g.title.trim();
    if (answer && answer !== correct) choices.add(answer);
  }
  // Small catalogs can still contain a single authored guide.
  for (const fallback of [
    "요구사항과 무관하게 기존 방식을 반복한다.",
    "검증 없이 첫 결과를 그대로 확정한다.",
  ]) {
    if (choices.size < 2 && fallback !== correct) choices.add(fallback);
  }
  const options = [...choices];
  const correctIndex = seed % 3;
  options.splice(correctIndex, 0, correct);
  return {
    question: decision
      ? `‘${guide.title}’에서 다음 상황에 선택한 방법은 무엇인가요? ${scenario}`
      : `다음 설명에 해당하는 학습자료는 무엇인가요? ${mission.keySentence}`,
    options,
    correctIndex,
    hint: guide.decision.why || guide.intro || "학습자료의 제목과 핵심 내용을 비교해 보세요.",
  };
}
