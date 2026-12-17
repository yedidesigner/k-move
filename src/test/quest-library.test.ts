import { afterEach, expect, it, vi } from "vitest";
import { GLOSSARY } from "@/data/glossary";
import { getGlossaryLearning } from "@/data/glossary-learning";
import { mergeGlossary, type PublishedContentRow } from "@/lib/content-model";
import { BOOK_CATEGORIES, createInitialAccountState, type OwnedBook } from "@/quest/lib/engine";
import {
  glossaryMission,
  glossaryProgress,
  glossaryQuiz,
  indexGlossary,
  searchGlossary,
  shelfPublication,
} from "@/quest/lib/glossary-library";
import {
  fetchQuestState,
  completeLibraryMissionApi,
  syncReadingExposureApi,
} from "@/quest/lib/v1-api";
const access = vi.hoisted(() =>
  vi.fn(() => {
    throw Error("Server forbidden in preview");
  }),
);
vi.mock("@/lib/supabase", () => ({ isSupabaseConfigured: () => true, getSupabase: access }));
afterEach(() => {
  expect(access).not.toHaveBeenCalled();
  localStorage.clear();
});
const glossary = mergeGlossary([]);
const index = indexGlossary(glossary, {});
const term = glossary.find((t) => t.lessonId === "cta")!;
const row: PublishedContentRow = {
  kind: "glossary",
  content_key: term.id,
  published_at: "2026-12-17T00:00:00Z",
  hidden: false,
  document: {
    english: "CTA updated",
    korean: "행동 유도",
    topic: "ai-knowledge",
    description: "가상 설명",
    example: "가상 예시",
  },
};

it("matches every shipped LMS term by stable ID and creates three distinct choices from published content", () => {
  expect(index.size).toBe(GLOSSARY.length);
  const counts: Record<string, number> = {};
  for (const [id, entry] of index) {
    expect(getGlossaryLearning(id), id).toBeTruthy();
    expect(entry.mission.keySentence.trim(), id).not.toBe("");
    expect(BOOK_CATEGORIES[entry.mission.categoryKey]).toBeDefined();
    const quiz = glossaryQuiz(entry, index)!;
    expect(new Set(quiz.options).size, id).toBe(3);
    expect(quiz.options[quiz.correctIndex], id).toBe(entry.mission.title);
    counts[entry.mode] = (counts[entry.mode] ?? 0) + 1;
  }
  console.info("Shipped catalog", index.size, counts);
});

it("searches Korean, English, pronunciations and aliases and intersects the three filters", () => {
  const account = createInitialAccountState("qa-only");
  const rows = glossaryProgress(index, account);
  for (const keyword of ["ＣＴＡ", "씨 티 에이", "call-to-action", term.korean]) {
    expect(
      searchGlossary(rows, keyword, "ux_ui", "new", "practice").some((r) => r.term.id === term.id),
    ).toBe(true);
  }
  expect(searchGlossary(rows, "CTA", "", "owned", "")).toHaveLength(0);
  const a = glossary.find((t) => t.aliases?.length)!;
  expect(searchGlossary(rows, a.aliases![0]!, "", "", "").some((r) => r.term.id === a.id)).toBe(
    true,
  );
});

it("uses new publications without creating a second glossary or accepting hidden IDs", () => {
  const add = {
    ...row,
    content_key: "qa-only-term",
    document: { ...row.document, english: "QA add" },
  };
  const next = indexGlossary(mergeGlossary([row, add]), {});
  expect(next.size).toBe(index.size + 1);
  expect(next.get(add.content_key)?.mission.keySentence).toContain("가상 설명");
  const hidden = indexGlossary(mergeGlossary([{ ...row, hidden: true }]), {});
  expect(hidden.size).toBe(index.size - 1);
  for (const e of hidden.values())
    expect(glossaryQuiz(e, hidden)?.options).not.toContain(glossaryMission(term).title);
  const override = indexGlossary(glossary, {
    ["glossary:" + term.id]: {
      contentKind: "glossary",
      contentKey: term.id,
      isHidden: true,
      categoryKey: "ai_core",
      updatedAt: row.published_at,
    },
  });
  expect(override.has(term.id)).toBe(false);
});

it("preserves shelf order, slot, copy and original acquisition on publication changes", () => {
  const snapshot: OwnedBook = {
    ...glossaryMission(term),
    bookOrder: 92,
    roomId: "study_room",
    slotIndex: 2,
    shelfNumber: 4,
    acquiredAt: row.published_at,
    copiedSentence: "비공개 전 필사",
  };
  const changed = shelfPublication(snapshot, indexGlossary(mergeGlossary([row]), {}));
  expect(changed).toMatchObject({
    title: "CTA updated (행동 유도)",
    categoryKey: "ai_core",
    bookOrder: 92,
    slotIndex: 2,
    shelfNumber: 4,
    copiedSentence: snapshot.copiedSentence,
  });
  const withheld = shelfPublication(snapshot, new Map());
  expect(withheld).toMatchObject({
    title: "비공개 용어",
    substituteCover: true,
    copiedSentence: "",
  });
  expect(shelfPublication(snapshot, index)).toEqual(snapshot);
  const other = { ...snapshot, contentKind: "guide" as const };
  expect(shelfPublication(other, new Map())).toBe(other);
});

const profiles = Array.from({ length: 15 }, (_, i) => {
  const previewTrack = "local:student:offline-quest-" + String(i + 1).padStart(2, "0");
  return {
    ownerId: "preview:" + previewTrack,
    displayName: "가상 학생 " + (i + 1),
    preview: true,
    previewTrack,
  };
});
it("isolates 15 students, validates reading and quiz gates, stale retries, and reload of every book and point", async () => {
  for (const [i, ctx] of profiles.entries()) {
    const original = await fetchQuestState(ctx);
    const { account, settings } = original;
    expect(account.booksCount).toBe(0);
    expect(account.pointsBalance).toBe(1500);
    const mission = glossaryMission(term);
    const pass = { ...mission, quizPassed: true, copiedSentence: mission.keySentence };
    const tick = (deltaSeconds: number) =>
      syncReadingExposureApi(ctx, account, { ...mission, deltaSeconds });
    await tick(24);
    const blocked = await completeLibraryMissionApi(ctx, account, settings, pass);
    expect(blocked.granted).toBe(false);
    const ready = await tick(1);
    const status = glossaryProgress(index, ready.account).find(
      (r) => r.term.id === term.id,
    )?.status;
    expect(status).toBe("reading");
    expect(
      (
        await completeLibraryMissionApi(ctx, ready.account, settings, {
          ...pass,
          quizPassed: false,
        })
      ).granted,
    ).toBe(false);
    const [first, retry] = await Promise.all([
      completeLibraryMissionApi(ctx, ready.account, settings, pass),
      completeLibraryMissionApi(ctx, ready.account, settings, { ...pass, title: "수정된 용어" }),
    ]);
    expect([first.pointsAwarded, retry.pointsAwarded, retry.duplicate]).toEqual([10, 0, true]);
    const partial = glossary[i]!;
    await syncReadingExposureApi(ctx, account, {
      contentKind: "glossary",
      contentKey: partial.id,
      deltaSeconds: i + 1,
    });
  }
  for (const [i, ctx] of profiles.entries()) {
    const { account } = await fetchQuestState(ctx);
    expect(account.ownerId).toBe(ctx.ownerId);
    expect(account.books).toHaveLength(1);
    expect(account.booksCount).toBe(1);
    expect(account.pointsBalance).toBe(1510);
    expect(account.ledger).toHaveLength(1);
    expect(account.readingProgress["glossary:" + glossary[i]!.id]?.activeSeconds).toBe(i + 1);
    expect(Object.keys(account.readingProgress)).toHaveLength(2);
    expect(glossaryProgress(index, account).find((r) => r.term.id === term.id)?.status).toBe(
      "owned",
    );
  }
});
