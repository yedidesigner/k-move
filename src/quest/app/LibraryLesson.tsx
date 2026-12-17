import { useMemo, useRef } from "react";
import { GlossaryLearningLesson } from "@/components/glossary/GlossaryLearningLesson";
import { ManagedTermExample, hasManagedExample } from "@/components/glossary/ManagedTermExample";
import { GlossaryNavigationContext } from "@/components/glossary/navigation-context";
import { getGlossaryLearning } from "@/data/glossary-learning";
import { getGlossaryPractice } from "@/data/glossary-practice";
import { LibraryMissionPanel } from "@/components/quest/LibraryMissionPanel";
import { glossaryQuiz, type LibraryIndex } from "../lib/glossary-library";
import { useQuestV1 } from "../lib/quest-provider";

// The game lives in a ShadowRoot. Load the original lesson styles there too.
const lessonCSS = Object.values(
  import.meta.glob<string>("../../components/glossary/**/*.css", {
    query: "?inline",
    import: "default",
    eager: true,
  }),
).join("\n");
export default function LibraryLesson({
  id,
  index,
  open,
  onShelf,
}: {
  id: string;
  index: LibraryIndex;
  open: (id: string) => void;
  onShelf: () => void;
}) {
  const quest = useQuestV1();
  const anchor = useRef<HTMLDivElement>(null);
  const entry = index.get(id)!;
  const { term, mission } = entry;
  const learning = getGlossaryLearning(id);
  const quiz = useMemo(() => glossaryQuiz(entry, index), [entry, index]);
  const owned = quest?.account.books.some(
    (b) => b.contentKind === "glossary" && b.contentKey === id,
  );
  return (
    <div className="ql-reader">
      <style>{lessonCSS}</style>
      <div className="ql-actions">
        <span>{owned ? "소장 중 · 자유 복습" : "열람 → 따라 쓰기 → 퀴즈 1문항"}</span>
        <button onClick={() => anchor.current?.scrollIntoView({ block: "start" })}>
          {owned ? "복습 기록" : "학습 미션으로 ↓"}
        </button>
      </div>
      <GlossaryNavigationContext.Provider
        value={(key) => {
          if (index.has(key)) open(key);
        }}
      >
        <div className="ql-lesson">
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
              entry={term}
              learning={learning}
              practice={getGlossaryPractice(id)}
            />
          )}
          {!hasManagedExample(term) && term.example && (
            <div className="ql-example">
              <strong>적용 예시</strong>
              <p>{term.example}</p>
            </div>
          )}
        </div>
      </GlossaryNavigationContext.Provider>
      <div ref={anchor} className="ql-mission">
        {mission.keySentence.trim() && (term.example.trim() || term.description.trim()) ? (
          <LibraryMissionPanel
            key={JSON.stringify([mission, quiz])}
            {...mission}
            observationPrompt={`‘${term.english}’의 뜻과 적용 예시를 비교해 보세요. 이 화면에서 읽은 시간이 쌓이면 따라 쓰기가 열려요.`}
            quiz={quiz}
            onOpenRoom={onShelf}
          />
        ) : (
          <p>용어 설명이 준비되면 미션을 열 수 있어요.</p>
        )}
        {owned && <button onClick={onShelf}>내 책장에서 확인하기</button>}
      </div>
    </div>
  );
}
