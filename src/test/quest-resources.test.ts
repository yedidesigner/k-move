import { afterEach, expect, it, vi } from "vitest";
import { mergeGlossary, mergeGuides } from "@/lib/content-model";
import { createInitialAccountState, shelfView } from "@/quest/lib/engine";
import {
  guideQuiz,
  indexLibrary,
  libraryCover,
  libraryProgress,
  publicationKey,
} from "@/quest/lib/resource-library";
import { searchGlossary } from "@/quest/lib/glossary-library";
import {
  fetchQuestState,
  completeLibraryMissionApi,
  syncReadingExposureApi,
} from "@/quest/lib/v1-api";
import { createCollection } from "../../scripts/quest-preview/collection";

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
const guides = mergeGuides([], glossary);
const index = indexLibrary(glossary, guides, {});
const form = index.resources.get("interaction-forms")!;
const term = glossary.find((t) => t.lessonId === "cta")!;

it("resolves every LMS resource, decision, quiz and forward / reverse relationship", () => {
  expect([index.items.size, index.resources.size, index.terms.size]).toEqual([410, 30, 380]);
  for (const g of guides) {
    const item = index.resources.get(g.id)!;
    expect(item.guide.sections).toEqual(g.sections);
    expect(item.mission.keySentence.trim()).not.toBe("");
    const quiz = guideQuiz(item, index);
    expect(new Set(quiz.options).size).toBe(3);
    expect(quiz.options[quiz.correctIndex]).toBe(g.decision.choice.trim() || g.title);
    for (const t of item.guide.relatedTerms) {
      expect(index.terms.has(t.id)).toBe(true);
      expect(index.related.get(t.id)).toContain(item);
    }
  }
  const rows = libraryProgress(index, createInitialAccountState("test"));
  expect(new Set(searchGlossary(rows, "ＣＴＡ", "", "", "").map((r) => r.kind))).toEqual(
    new Set(["guide", "glossary"]),
  );
  const same = indexLibrary([term], [{ ...form.guide, id: term.id }], {});
  expect([...same.items.keys()]).toEqual(["guide:" + term.id, "glossary:" + term.id]);
});

it("protects hidden titles, links, snippets and shelf details without changing the earned record", () => {
  const account = createCollection("preview:qa");
  const snapshot = account.books.find((b) => publicationKey(b) === form.key)!;
  const hidden = indexLibrary(glossary, guides, {
    [form.key]: {
      contentKind: "guide",
      contentKey: form.guide.id,
      isHidden: true,
      categoryKey: "ux_ui",
      updatedAt: "2026-12-17T00:00:00Z",
    },
  });
  expect(hidden.items.has(form.key)).toBe(false);
  expect(hidden.related.get(term.id)?.some((r) => r.key === form.key)).toBeFalsy();
  expect(libraryCover(snapshot, hidden)).toMatchObject({
    title: "비공개 학습자료",
    copiedSentence: "",
    substituteCover: true,
  });
  expect(libraryCover(snapshot, index)).toEqual(snapshot);
  const renamed = indexLibrary(glossary, [{ ...form.guide, title: "수정본" }], {});
  expect(libraryCover(snapshot, renamed)).toEqual({ ...snapshot, title: "수정본" });
  const removed = indexLibrary(
    glossary.filter((t) => t !== term),
    guides,
    {},
  );
  expect(removed.related.has(term.id)).toBe(false);
  expect(
    removed.resources.get(form.guide.id)?.guide.relatedTerms.some((t) => t.id === term.id),
  ).toBe(false);
});

const profiles = Array.from({ length: 15 }, (_, i) => {
  const previewTrack = "local:student:offline-quest-" + String(i + 1).padStart(2, "0");
  return {
    preview: true,
    previewTrack,
    ownerId: "preview:" + previewTrack,
    displayName: "가상 학생 " + (i + 1),
  };
});
it("isolates 15 real preview stores and reloads while enforcing time, quiz and retry gates", async () => {
  const { mission } = form;
  const pass = { ...mission, copiedSentence: mission.keySentence, quizPassed: true };
  for (const [i, ctx] of profiles.entries()) {
    const { account, settings } = await fetchQuestState(ctx);
    expect(account.booksCount).toBe(0);
    const tick = (deltaSeconds: number) =>
      syncReadingExposureApi(ctx, account, { ...mission, deltaSeconds });
    const almost = await tick(59);
    expect(libraryProgress(index, almost.account).find((r) => r.key === form.key)?.status).toBe(
      "reading",
    );
    expect((await completeLibraryMissionApi(ctx, account, settings, pass)).granted).toBe(false);
    const ready = await tick(1);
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
      completeLibraryMissionApi(ctx, ready.account, settings, { ...pass, title: "변경됨" }),
    ]);
    expect([first.pointsAwarded, retry.pointsAwarded, retry.duplicate]).toEqual([30, 0, true]);
    await syncReadingExposureApi(ctx, account, {
      contentKind: "glossary",
      contentKey: glossary[i]!.id,
      deltaSeconds: i + 1,
    });
  }
  for (const [i, ctx] of profiles.entries()) {
    const { account } = await fetchQuestState(ctx);
    expect([
      account.ownerId,
      account.books.length,
      account.ledger.length,
      account.pointsBalance,
    ]).toEqual([ctx.ownerId, 1, 1, 1530]);
    expect(account.readingProgress["glossary:" + glossary[i]!.id]?.activeSeconds).toBe(i + 1);
    expect(Object.keys(account.readingProgress)).toHaveLength(2);
    expect(libraryProgress(index, account).find((r) => r.key === form.key)?.status).toBe("owned");
  }
});

it("keeps 410 unique awards and ordered seats for each of 15 synthetic collections", () => {
  for (const ctx of profiles) {
    const a = createCollection(ctx.ownerId);
    expect([a.booksCount, a.pointsBalance, a.ownerId]).toEqual([410, 6200, ctx.ownerId]);
    expect(new Set(a.books.map(publicationKey))).toEqual(new Set(index.items.keys()));
    expect(new Set(a.ledger.filter((e) => e.booksDelta === 1).map((e) => e.sourceKey)).size).toBe(
      410,
    );
    expect(a.secondShelfUnlockedAt).toBeTruthy();
    expect(a.studyRoomUnlockedAt).toBeTruthy();
    expect(a.unlockedSpaces).toEqual(["space_120", "space_300"]);
    for (let page = 1; page <= 14; page++) {
      const view = shelfView(a.books, page > 2 ? "study_room" : "my_room", page, 30, true);
      expect(view.slots).toHaveLength(30);
      expect(view.slots.filter(Boolean)).toEqual(a.books.slice(30 * (page - 1), 30 * page));
    }
  }
}, 30000);
