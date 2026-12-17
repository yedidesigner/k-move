import { it, expect } from "vitest";
import { mergeGlossary, mergeGuides } from "@/lib/content-model";
import { indexLibrary, type LibraryItem } from "@/quest/lib/resource-library";
import { arrangeShelves } from "@/quest/lib/library-shelves";
const glossary = mergeGlossary([]);
const guides = mergeGuides([], glossary);
const index = indexLibrary(glossary, guides, {});
const cases = arrangeShelves(index.items.values());
const ids = (cabinets: typeof cases) =>
  cabinets.flatMap((c) => c.shelves.flatMap((s) => s.books.map((b) => b.key)));
it("shelves every published guide and term once in its subject, independent of collection order", () => {
  expect(cases.map((c) => c.total)).toEqual([135, 137, 138]);
  expect(cases.map((c) => c.shelves.map((s) => s.books.length))).toEqual([
    [22, 22, 22, 22, 24, 23],
    [25, 21, 21, 21, 25, 24],
    [24, 24, 23, 29, 14, 24],
  ]);
  expect(ids(cases).sort()).toEqual([...index.items.keys()].sort());
  expect(ids(arrangeShelves([...index.items.values()].reverse()))).toEqual(ids(cases));
  expect(cases[1]!.shelves[1]!.books.map((b) => b.key)).toEqual(
    expect.arrayContaining(["guide:interaction-forms", "glossary:call-to-action-cta"]),
  );
});
it("places all vibe coding and AI titles on B01 without renumbering the middle tiers", () => {
  const shelves = cases[1]!.shelves;
  expect(shelves.map(({ code, label }) => [code, label])).toEqual([
    ["B01", "바이브 코딩·AI"],
    ["B02", "리서치·인터랙션"],
    ["B03", "인터랙션·정보 구조"],
    ["B04", "인터랙션·시스템"],
    ["B05", "접근성"],
    ["B06", "UX·UI 개념"],
  ]);
  const expected = [...index.items.values()].filter((b) =>
    ["vibe_coding", "ai_core"].includes(b.mission.categoryKey),
  );
  expect(shelves[0]!.books.map((b) => b.key).sort()).toEqual(expected.map((b) => b.key).sort());
  expect(shelves[0]!.books.map((b) => b.key)).toEqual(
    expect.arrayContaining(["glossary:vibe-api", "guide:ai-core-terms"]),
  );
});
it("leaves no copy of a hidden entry and reclassifies the same publication key", () => {
  const form = index.resources.get("interaction-forms")!;
  const meta = {
    contentKind: form.kind,
    contentKey: form.guide.id,
    categoryKey: "design_theory" as const,
    updatedAt: "2026-12-17T00:00:00Z",
  };
  const change = (isHidden: boolean) =>
    arrangeShelves(
      indexLibrary(glossary, guides, { [form.key]: { ...meta, isHidden } }).items.values(),
    );
  expect(ids(change(true))).not.toContain(form.key);
  expect(ids([change(false)[0]!])).toContain(form.key);
  expect(ids(change(false)).sort()).toEqual(ids(cases).sort());
});
it("handles an empty library, unknown topics and new tiers without truncating or mutating input", () => {
  expect(ids(arrangeShelves([]))).toEqual([]);
  const src = index.resources.get("interaction-forms")!;
  const books = Array.from({ length: 94 }, (_, i): LibraryItem => ({
    ...src,
    key: "guide:future-" + i,
    mission: { ...src.mission, categoryKey: "unclassified" },
  }));
  const result = arrangeShelves(books);
  expect(result[2]!.shelves).toHaveLength(4);
  expect(result[2]!.shelves.every((s) => s.books.length <= 30)).toBe(true);
  expect(ids(result).sort()).toEqual(books.map((b) => b.key).sort());
});
