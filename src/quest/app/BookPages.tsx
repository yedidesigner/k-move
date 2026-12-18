import type { ReactNode } from "react";
import { GlossaryLearningLesson } from "@/components/glossary/GlossaryLearningLesson";
import { ManagedTermExample, hasManagedExample } from "@/components/glossary/ManagedTermExample";
import { GlossaryExampleFigure } from "@/components/glossary/GlossaryExampleFigure";
import { GuideDecision, GuideExercise, GuideReferences } from "@/components/StudyMaterials";
import AiCoreLecture from "@/components/AiCoreLecture";
import LifecycleMap from "@/components/LifecycleMap";
import { AI_CORE_ID } from "@/data/ai-core-guide";
import { LIFECYCLE_GUIDE_ID } from "@/data/resource-collections";
import { getGlossaryDepth } from "@/data/glossary-depth";
import { getGlossaryLearning } from "@/data/glossary-learning";
import { getGlossaryPractice } from "@/data/glossary-practice";
import type { LibraryItem } from "../lib/resource-library";
import { firstPage, type PageSpec } from "../lib/reader";
import { BookPlate } from "./BookPlate";
import { Frontispiece } from "./Frontispiece";
import { BOOK_CATEGORIES } from "../lib/engine";

export type Leaf = PageSpec & { label: string; body: ReactNode };

// Keep equations, illustrations, exercises and disclosure widgets intact when turning a leaf.
export function bookPages(item: LibraryItem, openTerm: (id: string) => void): Leaf[] {
  if (item.kind === "glossary") {
    const t = item.term;
    const learning = getGlossaryLearning(t.id);
    const custom = hasManagedExample(t);
    const [description, note] = t.description.split("[실무 참고]");
    const pages: Leaf[] = [
      {
        id: firstPage,
        label: BOOK_CATEGORIES[item.mission.categoryKey].label,
        body: (
          <Frontispiece
            title={t.english}
            subtitle={[t.pronunciation && "[" + t.pronunciation + "]", t.korean]
              .filter(Boolean)
              .join("  ·  ")}
          >
            <p>{description}</p>
            {note && (
              <details>
                <summary>실무 참고</summary>
                <p>{note}</p>
              </details>
            )}
          </Frontispiece>
        ),
      },
    ];
    if (custom)
      pages.push({
        id: "teacher",
        label: "강사 예시",
        body: (
          <div className="qr-managed">
            <ManagedTermExample term={t} />
          </div>
        ),
      });
    if (learning) {
      const depth = getGlossaryDepth(t.id);
      const chapters = [
        ["structure", "핵심 구조"],
        ["example", learning.mode === "practice" ? "예시와 실습" : "예시 보기"],
        ["reasoning", depth ? "실무 해설" : "실무에서 생각해 보기"],
      ] as const;
      for (const [chapter, label] of chapters) {
        if (chapter === "reasoning" && !depth) {
          // Some flow lessons supply a question in place of a separate depth article.
          pages.push({
            id: chapter,
            label,
            body: (
              <section className="qr-prose qr-chapter">
                <h3>{label}</h3>
                <p>{t.example || learning.figure.caption}</p>
                <aside className="qr-prose">{learning.figure.focus}</aside>
              </section>
            ),
          });
          continue;
        }
        pages.push({
          id: chapter,
          label,
          body: (
            <>
              <GlossaryLearningLesson
                embedded
                chapter={chapter}
                illustrate={(body, label) => <BookPlate label={label}>{body}</BookPlate>}
                entry={t}
                learning={learning}
                practice={getGlossaryPractice(t.id)}
              />
              {chapter === "example" && depth && !custom && t.example && (
                <aside className="qr-prose">
                  <h4>적용 예시</h4>
                  <p>{t.example}</p>
                </aside>
              )}
            </>
          ),
        });
      }
    } else if (!custom && t.example)
      pages.push({
        id: "example",
        label: "적용 예시",
        body: (
          <section className="qr-prose">
            <h3>적용 예시</h3>
            <p>{t.example}</p>
          </section>
        ),
      });
    return pages;
  }
  const g = item.guide;
  const pages: Leaf[] = [
    {
      id: firstPage,
      label: g.category || "학습자료",
      body: (
        <Frontispiece title={g.title} subtitle={g.summary}>
          <p>{g.intro}</p>
          {g.objectives.length > 0 && (
            <details>
              <summary>이 책에서 배울 것</summary>
              <ul>
                {g.objectives.map((goal, i) => (
                  <li key={i}>{goal}</li>
                ))}
              </ul>
            </details>
          )}
        </Frontispiece>
      ),
    },
  ];
  g.sections.forEach((s, i) => {
    pages.push({
      id: "section-" + (i + 1),
      label: s.title,
      body: (
        <section className="qr-prose qr-chapter">
          <span className="qr-number">{String(i + 1).padStart(2, "0")}</span>
          <h3>{s.title}</h3>
          <div className="study-section-body">
            <p>{s.body}</p>
            {!!s.bullets?.length && (
              <ul>
                {s.bullets.map((b, j) => (
                  <li key={j}>{b}</li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ),
    });
  });
  if (g.id === LIFECYCLE_GUIDE_ID)
    pages.splice(2, 0, {
      id: "map",
      label: "서비스 개발 지도",
      wide: true,
      body: (
        <BookPlate label="서비스 개발 지도 열기">
          <LifecycleMap guide={g} onTerm={openTerm} />
        </BookPlate>
      ),
    });
  if (g.id === AI_CORE_ID)
    pages.splice(2, 0, {
      id: "lecture",
      label: "AI 핵심 강의",
      wide: true,
      body: (
        <BookPlate label="AI 핵심 강의 열기">
          <AiCoreLecture embedded title={g.title} />
        </BookPlate>
      ),
    });
  const visual = g.visualTermId && getGlossaryLearning(g.visualTermId);
  if (visual)
    pages.push({
      id: "visual",
      label: "시각 예시",
      body: (
        <div className="study-guide-visual gl-lesson gp-lesson">
          <BookPlate label="시각 예시 확대">
            <GlossaryExampleFigure figure={visual.figure} termId={visual.id} />
          </BookPlate>
        </div>
      ),
    });
  pages.push({ id: "decision", label: "설계 판단", body: <GuideDecision guide={g} /> });
  pages.push({
    id: "exercise",
    label: "내 작업에 적용",
    body: (
      <>
        <GuideExercise guide={g} />
        <GuideReferences guide={g} />
      </>
    ),
  });
  return pages;
}
