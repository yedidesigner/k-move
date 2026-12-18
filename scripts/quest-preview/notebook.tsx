// Dedicated offline QA profile. No reading or reward bypass is added to Quest itself.
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LibraryMissionPanel } from "../../src/components/quest/LibraryMissionPanel";
import { guideQuiz, type LibraryItem } from "../../src/quest/lib/resource-library";
import { scope, getBank } from "./notebook-fixture";
import { glossaryQuiz } from "../../src/quest/lib/glossary-library";
import { useQuestV1 } from "../../src/quest/lib/quest-provider";
import globals from "../../src/quest/app/globals.css?inline";
import fonts from "../../src/quest/app/fonts.css?inline";
import library from "../../src/quest/app/library.css?inline";
import reader from "../../src/quest/app/book-reader.css?inline";

function Practice({ item }: { item: LibraryItem }) {
  const start = useRef<() => Promise<boolean>>(null);
  const bank = getBank();
  const quiz = item.kind === "guide" ? guideQuiz(item, bank) : glossaryQuiz(item, bank.terms);
  useLayoutEffect(() => {
    void start.current?.();
  }, []);
  return (
    <LibraryMissionPanel
      {...item.mission}
      quiz={quiz}
      readerStart={start}
      active={false}
      onOpenRoom={() => {
        location.href = "./index.html?library";
      }}
    />
  );
}

export function NotebookPreview() {
  const quest = useQuestV1();
  const host = useRef<HTMLDivElement>(null);
  const [shadow, setShadow] = useState<ShadowRoot | null>(null);
  const bank = getBank();
  const [selected, choose] = useState(
    () => new URLSearchParams(location.search).get("book") || "glossary:grid-of-cards-layout",
  );
  const item = bank.items.get(selected) ?? bank.items.get("glossary:grid-of-cards-layout")!;
  const [entries] = useState(() => Array.from(bank.items.values()));
  useLayoutEffect(() => {
    const h = host.current!;
    setShadow(h.shadowRoot ?? h.attachShadow({ mode: "open" }));
  }, []);
  if (quest?.sandbox !== scope) return <p>체험 전용 계정이 필요합니다.</p>;
  const offset = entries.indexOf(item);
  const select = (id: string) => {
    choose(id);
    const url = new URL(location.href);
    url.searchParams.set("book", id);
    try {
      history.replaceState(null, "", url.href);
    } catch {
      /* Some file viewers cannot update the query string. */
    }
  };
  return (
    <>
      <style>{fonts}</style>
      <aside className="qa-bar">
        따라쓰기 체험 · 미리 읽은 410권 · 가상 계정에만 저장{" "}
        <a href="./index.html?library">학생 도서관으로</a>
      </aside>
      <div ref={host} />
      {shadow &&
        createPortal(
          <>
            <style>{globals + library + reader}</style>
            <style>{`
 .qt-demo{padding:clamp(12px,5vh,52px) 14px 54px}
 .qt-demo .qr-complete{max-width:850px;margin:0 auto}
 .qt-range{display:flex;align-items:center;gap:12px;margin:0 0 17px;font-size:14px}
 .qt-range button,.qt-range select{min-height:44px;border:1px solid var(--card-border);border-radius:12px;background:var(--card);padding:5px 12px}
 .qt-range select{flex:1;max-width:490px;text-overflow:ellipsis}
 .qt-range span{margin-left:auto;font-variant-numeric:tabular-nums}
 @media(max-width:600px){.qt-range{gap:7px}.qt-range span{display:none}.qt-range button{padding:4px 9px}.qt-range select{width:0}}
 `}</style>
            <main className="quest-screen qt-demo">
              <div className="qr-complete">
                <nav className="qt-range" aria-label="체험 도서 선택">
                  <select
                    aria-label="체험 도서"
                    value={item.key}
                    onChange={(e) => select(e.target.value)}
                  >
                    {entries.map((entry, i) => (
                      <option key={entry.key} value={entry.key}>
                        {i + 1}. {entry.mission.title}
                      </option>
                    ))}
                  </select>
                  <span>
                    {quest.account.books.length}권 소장 ·{" "}
                    {quest.account.pointsBalance.toLocaleString("ko-KR")}P
                  </span>
                  <button onClick={() => select(entries[(offset + 1) % entries.length]!.key)}>
                    다음 책 →
                  </button>
                </nav>
                <div className="ql-mission">
                  <Practice key={item.key} item={item} />
                </div>
              </div>
            </main>
          </>,
          shadow,
        )}
    </>
  );
}
