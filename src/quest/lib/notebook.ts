import { normalizeCopyText } from "./engine";

const segment = (kind: "grapheme" | "sentence") =>
  typeof Intl.Segmenter === "function" ? new Intl.Segmenter("ko", { granularity: kind }) : null;
const glyphs = segment("grapheme");
const sentences = segment("sentence");

// Keep source offsets for rendering the original Korean text. Scoring still follows
// the library's NFKC, space and English case rules, even for expanded ligatures.
export function notebookText(input: string) {
  const text = input.trim().replace(/\s+/gu, " ");
  if (text.length <= 140) return text;
  const pieces = glyphs ? Array.from(glyphs.segment(text), (p) => p.segment) : Array.from(text);
  let output = "";
  for (const part of pieces) {
    if (output.length + part.length > 140) break;
    output += part;
  }
  return output.trimEnd();
}

export function prepareNotebook(text: string) {
  const pieces = glyphs ? Array.from(glyphs.segment(text), (p) => p.segment) : Array.from(text);
  const lines = sentences
    ? Array.from(sentences.segment(text), (p) => p.segment)
    : text.split(/(?<=[.!?。！？])\s+(?=\S)/u);
  let offset = 0;
  const ends = lines.map((line) => (offset += normalizeCopyText(line).length));
  let source = 0,
    normalized = 0;
  const units = pieces.flatMap((piece) => {
    const index = source;
    source += piece.length;
    const size = normalizeCopyText(piece).length;
    if (!size) return [];
    normalized += size;
    return [{ index, end: source, until: normalized }];
  });
  return { text, expected: normalizeCopyText(text), units, ends };
}

export function notebookProgress(
  model: ReturnType<typeof prepareNotebook>,
  value: string,
  composing: boolean,
) {
  const { text, expected, units, ends } = model;
  const typed = normalizeCopyText(value);
  let prefix = 0;
  while (prefix < typed.length && typed[prefix] === expected[prefix]) prefix++;
  const matched = !composing && !!expected && typed === expected;
  const hasError = !composing && prefix < typed.length;
  // With an extra trailing character there is no new target letter. Keep the last
  // letter highlighted and don't award the last point until the extra input is gone.
  const full = prefix === expected.length;
  const next = full ? units.length : units.findIndex((unit) => unit.until > prefix);
  const unit = units[next];
  const boundary = unit?.index ?? text.length;
  const sentence = Math.max(
    0,
    ends.findIndex((end) => end > prefix),
  );
  const pct = matched ? 100 : Math.min(99, Math.floor((100 * next) / Math.max(1, units.length)));
  return {
    matched,
    hasError,
    pct,
    correct: next,
    total: units.length,
    extra: full && hasError,
    before: text.slice(0, boundary),
    current: unit ? text.slice(boundary, unit.end) : "",
    after: unit ? text.slice(unit.end) : "",
    sentence: full ? ends.length : sentence + 1,
    sentences: ends.length,
  };
}
