export { learningCredits } from "@/lib/learning-credits";
export { attachCurriculum, projectEdition } from "./contract";
export { savePlace, loadPlace } from "@/quest/lib/reader";
import { mergeGuides, mergeGlossary } from "@/lib/content-model";
import { indexLibrary, guideQuiz } from "@/quest/lib/resource-library";
import { glossaryQuiz } from "@/quest/lib/glossary-library";
import { arrangeShelves } from "@/quest/lib/library-shelves";
import { getGlossaryDepth } from "@/data/glossary-depth";
import { getGlossaryLearning } from "@/data/glossary-learning";
import { getPracticeKind, getGlossaryPractice } from "@/data/glossary-practice";
import { notebookText } from "@/quest/lib/notebook";
import { DESIGN_SOURCES } from "@/data/design-sources";
import { GLOSSARY } from "@/data/glossary";
import { STUDY_GUIDES } from "@/data/study-materials";
import { libraryProgress, libraryCover } from "@/quest/lib/resource-library";
import {
  createInitialAccountState,
  completeLibraryMission,
  defaultGameSettings,
  recordReadingExposure,
} from "@/quest/lib/engine";
export const engine = {
  indexLibrary,
  libraryProgress,
  libraryCover,
  createInitialAccountState,
  completeLibraryMission,
  defaultGameSettings,
  recordReadingExposure,
};
export function extract() {
  const terms = mergeGlossary([]),
    guides = mergeGuides([], terms);
  const catalog = indexLibrary(terms, guides, {});
  if (
    GLOSSARY.length !== terms.length ||
    STUDY_GUIDES.length !== guides.length ||
    catalog.items.size !== terms.length + guides.length
  )
    throw Error("Duplicate or dropped fixture");
  const slots = arrangeShelves(catalog.items.values()).flatMap((c) =>
    c.shelves.flatMap((s) => s.books.map((b) => [b.key, s.code] as const)),
  );
  const shelves = new Map(slots);
  if (slots.length !== catalog.items.size || shelves.size !== slots.length)
    throw Error("Shelf mismatch");
  return {
    terms,
    guides,
    sources: DESIGN_SOURCES,
    items: Array.from(catalog.items.values(), (x) => {
      const id = x.mission.contentKey,
        depth = getGlossaryDepth(id),
        learn = getGlossaryLearning(id);
      const common = {
        key: x.key,
        id,
        kind: x.kind,
        title: x.mission.title,
        shelf: shelves.get(x.key),
        rawCopy: x.mission.keySentence,
        copy: notebookText(x.mission.keySentence),
        category: x.mission.categoryKey,
      };
      if (x.kind === "guide") {
        const g = x.guide;
        return {
          ...common,
          quiz: guideQuiz(x, catalog),
          links: g.relatedTerms.map((t) => t.id),
          data: g,
          figure: g.visualTermId || "",
          practice: "assignment",
          figTitle: g.visualTermId ? getGlossaryLearning(g.visualTermId)?.figure?.title : "",
          assignment: g.exercise.brief,
          criteria: g.exercise.criteria,
          caption: g.visualTermId ? getGlossaryLearning(g.visualTermId)?.figure?.caption : "",
          origin: g.references.slice(g.sourceRefs.length).map((v) => v.title),
          refs: g.sourceRefs,
          other: g.references.length - g.sourceRefs.length,
          topic: g.topic,
        };
      }
      return {
        ...common,
        quiz: glossaryQuiz(x, catalog.terms),
        links: catalog.related.get(id)?.map((v) => v.guide.id) || [],
        data: x.term,
        figure: learn?.figure?.kind || "",
        modeReason: learn?.rationale,
        entry: getGlossaryPractice(id)?.kind || "",
        figTitle: learn?.figure?.title,
        caption: learn?.figure?.caption,
        assignment: getGlossaryPractice(id)?.instruction || learn?.practiceReason,
        origin: [...(depth?.webReferences || []), ...(learn?.references || [])].map((v) => v.title),
        practice: getPracticeKind(x.term) || "",
        refs: depth?.sourceRefs || [],
        other: (depth?.webReferences?.length || 0) + (learn?.references?.length || 0),
        topic: depth?.topic || x.term.topic || "",
        confused: depth?.confusedWith?.map((c) => c.id) || [],
        depth: depth?.essential,
        sourceScope: depth?.sourceNote,
      };
    }),
  };
}
