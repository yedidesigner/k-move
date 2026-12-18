import { it, expect, vi } from "vitest";
import { findSpread, paginate, savePlace, loadPlace } from "@/quest/lib/reader";

const chapters = [
  { id: "opening" },
  { id: "section-1" },
  { id: "section-2" },
  { id: "lecture", wide: true },
  { id: "decision" },
  { id: "exercise" },
  { id: "references" },
];
it("keeps single pages, spreads and wide lectures in stable reading order", () => {
  const spreads = paginate(chapters, false);
  expect(spreads).toEqual([[0, 1], [2], [3], [4, 5], [6]]);
  expect(paginate(chapters, true)).toEqual(chapters.map((_, i) => [i]));
  expect(findSpread(chapters, spreads, "exercise")).toBe(3);
  expect(findSpread(chapters, paginate(chapters, true), "exercise")).toBe(5);
  expect(findSpread(chapters, spreads, "removed")).toBe(0);
});
it("pairs every possible combination exactly once and keeps special pages single", () => {
  for (let bits = 0; bits < 128; bits++) {
    const specs = chapters.map((c, i) => ({ ...c, wide: !!(bits & (1 << i)) }));
    const spreads = paginate(specs, false);
    expect(spreads.flat()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    for (const pair of spreads) if (pair.some((i) => specs[i]!.wide)) expect(pair).toHaveLength(1);
  }
});
it("isolates reader positions by book kind, id, profile and storage lifetime", () => {
  const mark = { last: "exercise", bookmark: "section-2" };
  const before = sessionStorage.length;
  expect(savePlace("local:01", "guide:one", mark)).toBe(true);
  expect(sessionStorage.length).toBe(before);
  expect(loadPlace("local:01", "guide:one")).toEqual(mark);
  for (const [s, k] of [
    ["local:01", "glossary:one"],
    ["local:02", "guide:one"],
    ["local:01", "guide:two"],
    ["tab:01", "guide:one"],
  ]) {
    expect(loadPlace(s, k!)).toEqual({ last: "opening", bookmark: "" });
  }
  const n = localStorage.length;
  expect(savePlace("tab:01", "guide:one", mark)).toBe(true);
  expect(localStorage.length).toBe(n);
  expect(loadPlace("tab:01", "guide:one")).toEqual(mark);
  expect(savePlace(undefined, "guide:one", mark)).toBe(false);
});
it("can read with broken storage and never treats malformed records as page IDs", () => {
  const get = vi
    .spyOn(Storage.prototype, "getItem")
    .mockReturnValueOnce('{"last":[],"bookmark":"<b>"}')
    .mockReturnValueOnce("{");
  const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("quota");
  });
  try {
    for (let i = 0; i < 2; i++)
      expect(loadPlace("local:00", "guide:g")).toEqual({ last: "opening", bookmark: "" });
    expect(savePlace("local:00", "guide:g", { last: "opening", bookmark: "" })).toBe(false);
  } finally {
    get.mockRestore();
    set.mockRestore();
  }
});
it("maps text anchors through changes in column height, font size and spread", async () => {
  const { printPages, locatePage } = await import("@/quest/lib/reader");
  const original = printPages(chapters, { "section-1": [0, 93, 221, 430] });
  const resized = printPages(chapters, { "section-1": [0, 120, 363] });
  expect(original[locatePage(original, "section-1", 221)]?.column).toBe(2);
  expect(resized[locatePage(resized, "section-1", 221)]?.column).toBe(1);
  expect(resized[locatePage(resized, "section-1", 430)]?.column).toBe(2);
  expect(locatePage(resized, "missing", 45)).toBe(0);
  expect(paginate(resized, false).flat()).toEqual(resized.map((_, i) => i));
  const record = { last: "section-1", lastOffset: 221, bookmark: "section-1", bookmarkOffset: 93 };
  savePlace("local:reader", "guide:anchors", record);
  expect(loadPlace("local:reader", "guide:anchors")).toEqual(record);
});
