import { useMemo, useRef, useLayoutEffect, useState } from "react";
import { GlossaryNavigationContext } from "@/components/glossary/navigation-context";
import { BookReader } from "./BookReader";
import { bookPages } from "./BookPages";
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
  const pages = bookPages(entry, openTerm);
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
  // The existing mission owns time, draft, quiz and reward, including during review.
  const start = useRef<() => Promise<boolean>>(null);
  const [finished, setFinished] = useState(false);
  const [hint, setHint] = useState("");
  const returning = useRef(false);
  const pending = useRef(false);
  const readingView = useRef<HTMLDivElement>(null);
  const observation =
    entry.kind === "guide"
      ? "학습자료에서 선택한 방법과 그 이유를 살펴보세요."
      : "용어의 뜻과 적용 예시를 비교해 보세요.";
  function returnToBook() {
    returning.current = true;
    setFinished(false);
  }
  async function finish() {
    if (pending.current) return;
    pending.current = true;
    try {
      if (book || !ready || (await start.current?.())) {
        setHint("");
        setFinished(true);
      } else setHint(observation + " 조금 더 읽은 뒤 다시 눌러 주세요.");
    } catch {
      setHint("읽기 기록을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      pending.current = false;
    }
  }
  useLayoutEffect(() => {
    if (!active) return;
    const target = finished
      ? anchor.current
      : readingView.current?.querySelector<HTMLElement>(".qr-volume");
    if (!finished && !returning.current) return;
    returning.current = false;
    target?.scrollIntoView({ block: "start" });
    target?.focus({ preventScroll: true });
  }, [active, finished]);
  return (
    <div className="ql-reader">
      <style>{lessonCSS}</style>
      <div className="qr-reading-view" hidden={finished} ref={readingView}>
        <GlossaryNavigationContext.Provider value={openTerm}>
          <BookReader
            key={entry.key}
            pages={pages}
            active={active && !finished}
            publication={entry.key}
            sandbox={quest?.sandbox}
            heading={entry.kind === "guide" ? entry.guide.title : entry.term.english}
            guide={entry.kind === "guide"}
            owned={!!book}
            mission={finish}
            hint={hint}
          />
        </GlossaryNavigationContext.Provider>
        {book && <p className="qr-status">소장 중 · 자유 복습</p>}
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
      </div>
      <div ref={anchor} className="qr-complete" hidden={!finished} tabIndex={-1}>
        <h2>{book ? "내 책장에 담긴 책" : "독서 완료"}</h2>
        <button type="button" aria-label="책으로 돌아가기" onClick={returnToBook}>
          책으로 돌아가기
        </button>
        <div className="ql-mission">
          {ready ? (
            <LibraryMissionPanel
              key={JSON.stringify([mission, quiz])}
              {...mission}
              readerStart={start}
              onReaderReturn={returnToBook}
              quiz={quiz}
              active={active && !finished}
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
    </div>
  );
}
