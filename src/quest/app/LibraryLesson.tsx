import { useMemo, useRef } from "react";
import { GlossaryLearningLesson } from "@/components/glossary/GlossaryLearningLesson";
import { ManagedTermExample, hasManagedExample } from "@/components/glossary/ManagedTermExample";
import { GlossaryNavigationContext } from "@/components/glossary/navigation-context";
import { DesignGuideContent } from "@/components/StudyMaterials";
import AiCoreLecture from "@/components/AiCoreLecture";
import LifecycleMap from "@/components/LifecycleMap";
import { AI_CORE_ID } from "@/data/ai-core-guide";
import { LIFECYCLE_GUIDE_ID } from "@/data/resource-collections";
import { getGlossaryLearning } from "@/data/glossary-learning";
import { getGlossaryPractice } from "@/data/glossary-practice";
import { LibraryMissionPanel } from "@/components/quest/LibraryMissionPanel";
import { glossaryQuiz } from "../lib/glossary-library";
import { guideQuiz, publicationKey, type Catalog, type LibraryItem } from "../lib/resource-library";
import { useQuestV1 } from "../lib/quest-provider";

// Bring the existing LMS readers into the game's ShadowRoot.
const lessonCSS = Object.values(
  import.meta.glob<string>(
    [
      "../../components/glossary/**/*.css",
      "../../components/study-materials.css",
      "../../components/ai-core-lecture.css",
      "../../components/lifecycle-map.css",
    ],
    { query: "?inline", import: "default", eager: true },
  ),
).join("\n");

function TermContent({ entry }: { entry: Extract<LibraryItem, { kind: "glossary" }> }) {
  const { term, mission } = entry;
  const learning = getGlossaryLearning(term.id);
  return (
    <>
      {hasManagedExample(term) ? (
        <ManagedTermExample term={term} />
      ) : !learning ? (
        <>
          <h2>{mission.title}</h2>
          <p>{term.pronunciation}</p>
          <p>{term.description}</p>
        </>
      ) : null}
      {learning && (
        <GlossaryLearningLesson
          embedded
          entry={term}
          learning={learning}
          practice={getGlossaryPractice(term.id)}
        />
      )}
      {!hasManagedExample(term) && term.example && (
        <div className="ql-example">
          <strong>적용 예시</strong>
          <p>{term.example}</p>
        </div>
      )}
    </>
  );
}

export default function LibraryLesson({
  entry,
  catalog,
  open,
  onShelf,
  active,
}: {
  entry: LibraryItem;
  catalog: Catalog;
  open: (key: string) => void;
  onShelf: () => void;
  active: boolean;
}) {
  const quest = useQuestV1();
  const anchor = useRef<HTMLDivElement>(null);
  const { mission } = entry;
  const quiz = useMemo(
    () => (entry.kind === "guide" ? guideQuiz(entry, catalog) : glossaryQuiz(entry, catalog.terms)),
    [entry, catalog],
  );
  const book = quest?.account.books.find((b) => publicationKey(b) === entry.key);
  const openTerm = (id: string) => {
    if (catalog.terms.has(id)) open("glossary:" + id);
  };
  const links =
    entry.kind === "guide"
      ? entry.guide.relatedTerms.map((t) => ({
          key: "glossary:" + t.id,
          title: t.english + " · " + t.korean,
        }))
      : (catalog.related.get(entry.term.id) ?? []).map((item) => ({
          key: item.key,
          title: item.guide.title,
        }));
  const ready =
    entry.kind === "guide"
      ? mission.keySentence.trim()
      : entry.term.example.trim() || entry.term.description.trim();
  return (
    <div className="ql-reader">
      <style>{lessonCSS}</style>
      <div className="ql-actions">
        <span>
          {entry.kind === "guide" ? "학습자료" : "용어집"} ·{" "}
          {book ? "소장 중 · 자유 복습" : "열람 → 따라 쓰기 → 퀴즈 1문항"}
        </span>
        <button onClick={() => anchor.current?.scrollIntoView({ block: "start" })}>
          {book ? "복습 기록" : "학습 미션으로 ↓"}
        </button>
      </div>
      <GlossaryNavigationContext.Provider value={openTerm}>
        <div className="ql-lesson">
          {entry.kind === "glossary" ? (
            <TermContent entry={entry} />
          ) : (
            <div className="study-shared">
              {entry.guide.id === LIFECYCLE_GUIDE_ID && (
                <LifecycleMap guide={entry.guide} onTerm={openTerm} />
              )}
              {entry.guide.id === AI_CORE_ID && (
                <AiCoreLecture embedded title={entry.guide.title} />
              )}
              <DesignGuideContent guide={entry.guide} embedded />
            </div>
          )}
        </div>
      </GlossaryNavigationContext.Provider>
      {links.length > 0 && (
        <section
          className="ql-related"
          aria-label={entry.kind === "guide" ? "관련 용어" : "관련 학습자료"}
        >
          <h3>{entry.kind === "guide" ? "관련 용어" : "관련 학습자료"}</h3>
          <div className="ql-actions">
            {links.map((link) => (
              <button type="button" key={link.key} onClick={() => open(link.key)}>
                {link.title}
              </button>
            ))}
          </div>
        </section>
      )}
      <div ref={anchor} className="ql-mission">
        {ready ? (
          <LibraryMissionPanel
            key={JSON.stringify([mission, quiz])}
            {...mission}
            quiz={quiz}
            active={active}
            onOpenRoom={onShelf}
            observationPrompt={
              entry.kind === "guide"
                ? "학습자료에서 선택한 방법과 그 이유를 살펴보세요. 이 화면에서 읽은 시간이 쌓이면 따라 쓰기가 열려요."
                : `‘${entry.term.english}’의 뜻과 적용 예시를 비교해 보세요. 이 화면에서 읽은 시간이 쌓이면 따라 쓰기가 열려요.`
            }
          />
        ) : (
          <p>자료 설명이 준비되면 미션을 열 수 있어요.</p>
        )}
        {book && <button onClick={onShelf}>내 책장에서 확인하기</button>}
      </div>
    </div>
  );
}
