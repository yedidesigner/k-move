import { expect, it } from "vitest";
import { mergeGlossary, mergeGuides } from "@/lib/content-model";
import { indexLibrary } from "@/quest/lib/resource-library";
import { normalizeCopyText } from "@/quest/lib/engine";
import { notebookProgress, notebookText, prepareNotebook } from "@/quest/lib/notebook";
import { getCopyTypingDraft, saveCopyTypingDraft } from "@/quest/lib/session-store";
const terms = mergeGlossary([]);
const catalog = indexLibrary(terms, mergeGuides([], terms), {});
const run = (target: string, value: string, ime = false) =>
  notebookProgress(prepareNotebook(target), value, ime);
it("covers all published targets from first keystroke through quiz readiness", () => {
  expect(catalog.items.size).toBe(410);
  let tested = 0;
  for (const { mission } of catalog.items.values()) {
    const text = notebookText(mission.keySentence);
    const model = prepareNotebook(text);
    expect(text).toEqual(mission.keySentence.trim().replace(/\s+/gu, " "));
    expect(model.units.length).toBeGreaterThan(0);
    for (let i = 0; i < model.units.length; i++) {
      const { index } = model.units[i]!;
      const partial = text.slice(0, index);
      const state = notebookProgress(model, partial, false);
      if (
        state.correct !== i ||
        state.hasError ||
        state.matched ||
        state.pct >= 100 ||
        state.before + state.current + state.after !== text
      )
        throw Error(mission.contentKey + " position " + i);
      if (!notebookProgress(model, partial + "!", false).hasError && state.current !== "!")
        throw Error(mission.contentKey + " typo " + i);
      tested++;
    }
    expect(notebookProgress(model, text, true).matched).toBe(false);
    expect(notebookProgress(model, text, false)).toMatchObject({
      matched: true,
      pct: 100,
      hasError: false,
    });
    expect(notebookProgress(model, text + "X", false)).toMatchObject({
      matched: false,
      hasError: true,
      extra: true,
      pct: 99,
    });
  }
  expect(tested).toBeGreaterThan(10000);
});
it("counts only the correct prefix and follows deletion and repair", () => {
  expect(run("카드 모양", "카트 모양")).toMatchObject({
    correct: 1,
    pct: 25,
    current: "드",
    hasError: true,
  });
  expect(run("카드 모양", "카")).toMatchObject({ correct: 1, hasError: false });
  expect(run("카드 모양", "카드 모")).toMatchObject({ pct: 75, current: "양" });
  expect(run("카드 모양", "카드모양")).toMatchObject({ matched: true, pct: 100 });
});
it("defers mismatches and completion until the Korean composition commits", () => {
  for (const part of ["ㅎ", "하", "한", "한ㄱ", "한그", "한글"]) {
    expect(run("한글", part, true)).toMatchObject({ hasError: false, matched: false });
  }
  expect(run("한글", "한글")).toMatchObject({ matched: true });
  expect(run("한글", "한굴")).toMatchObject({ hasError: true });
});
it("preserves the existing spacing, NFC and English case rules without accepting missing marks", () => {
  expect(run("ＡI 한글·UI", " ai\n한글·ui ")).toMatchObject({ matched: true });
  expect(run("AI·UI", "aiui")).toMatchObject({ hasError: true, current: "·" });
  expect(run("ﬁgma", "f").current).toBe("ﬁ");
  expect(run("한👩‍💻글", "한").current).toBe("👩‍💻");
  expect(normalizeCopyText(notebookText("가".repeat(139) + "👩‍💻"))).toHaveLength(139);
  expect(run("", "").matched).toBe(false);
});
it("keeps the active sentence aligned with punctuation, backtracking and final completion", () => {
  const target = "폭은 1.5배다. 색을 고른다.";
  expect(run(target, "폭은 1.5")).toMatchObject({ sentence: 1, sentences: 2 });
  expect(run(target, "폭은 1.5배다.")).toMatchObject({ sentence: 2, current: "색" });
  expect(run(target, target)).toMatchObject({ sentence: 2, pct: 100 });
});
it("isolates resumable drafts by profile, content kind and key", () => {
  saveCopyTypingDraft("qa1", "guide:test", "첫 문장");
  expect(getCopyTypingDraft("qa2", "guide:test")).toBe("");
  expect(getCopyTypingDraft("qa1", "glossary:test")).toBe("");
  expect(getCopyTypingDraft("qa1", "guide:test")).toBe("첫 문장");
  saveCopyTypingDraft("qa1", "guide:test", "");
  expect(getCopyTypingDraft("qa1", "guide:test")).toBe("");
});
