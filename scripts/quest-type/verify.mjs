const seventh = process.env.A06_EDITION === "7";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chapters, terms, quiz, references } from "./content.js";
import { guides } from "./guides.js";
import { briefs, reflect, reasons } from "./judgment.js";
const source = (path) => readFile(new URL(path, import.meta.url), "utf8");
const evidence = {
  hierarchy: ["krds", "gov"],
  face: ["pret", "variable"],
  weight: ["axis", "pret"],
  counter: ["pret"],
  variable: ["pret", "axis"],
  serif: ["deja", "pret"],
  kern: ["spacing"],
  leading: ["leading", "height", "krds", "us", "wcag", "ibm"],
};
test("Each topic has a source, valid terminology and reviewable student copy", async () => {
  assert.equal(chapters.length, 8);
  assert.equal(Object.keys(terms).length, 16);
  for (const [en, ko, ids] of chapters) {
    assert(en && ko && ids.length && evidence[ids[0]]?.length);
    for (const id of ids) assert(terms[id]);
    for (const key of evidence[ids[0]]) assert(references[key]);
  }
  for (const term of Object.values(terms)) {
    for (const key of ["en", "reading", "ko", "common", "meaning", "use"])
      assert(term[key]?.trim());
    for (const key of term.related) assert(terms[key]);
  }
  for (const path of ["guides.js", "plates.js", "judgment.js", "missions.js", "content.js"]) {
    const copy = await source(path);
    assert.doesNotMatch(
      copy,
      /반드시|무조건|절대적|제일 좋은|가장 좋은|유일한 정답|[0-9]+\s*쪽(?![가-힣])/u,
    );
  }
});
test("Examples retain their original scope and distinct lesson values", () => {
  assert.deepEqual(Object.keys(guides), ["krds", "us", "wcag", "gov", "ibm"]);
  for (const [key, g] of Object.entries(guides)) {
    assert(references[key]);
    assert(g.take && g.kind && g.desc);
    assert.notDeepEqual(g.spec, g.alt);
  }
  for (const [, url] of Object.values(references)) assert.equal(new URL(url).protocol, "https:");
  assert.deepEqual(guides.krds.spec, [24, 36, 17, 25.5]);
  assert.deepEqual(guides.krds.alt, [22, 33, 17, 25.5]);
  assert.deepEqual(guides.gov.alt, [32, 35, 19, 25]);
  assert.match(guides.wcag.desc, /1.5배.*2배.*0.12배.*0.16배/);
  assert.match(guides.us.desc, /긴 글/);
});
test("Two contexts × 21 values × three reasons give 126 ungraded reflections", () => {
  assert.equal(briefs.length, 2);
  assert.equal(reasons.length, 3);
  for (const [i, brief] of briefs.entries()) {
    assert(!("answer" in brief));
    for (let v = 110; v <= 210; v += 5) {
      const feedback = reasons.map((_, j) => reflect(i, v, j));
      assert.equal(new Set(feedback).size, 3);
      for (const text of feedback) {
        assert.match(text, /다른 상황/);
        assert.doesNotMatch(text, /정답|오답|틀렸|잘못|맞았|undefined/);
      }
    }
  }
});
test("Each scored question has a review destination and unique feedback per option", () => {
  assert.equal(quiz.length, 3);
  for (const q of quiz) {
    assert(chapters[q.review]);
    assert(Number.isInteger(q.answer) && q.options[q.answer]);
    assert.equal(new Set(q.options).size, 3);
    assert.equal(q.options.length, q.why.length);
    assert.equal(new Set(q.why).size, q.options.length);
    assert(q.why.every((v) => v.length > 15));
  }
});
test("Static data matches each actual SFNT weight and contains no variation tables", async () => {
  for (const { weight, file, data } of JSON.parse(await source("specimens.json"))) {
    const buf = Buffer.from(data, "base64");
    const tables = new Map();
    for (let i = 0; i < buf.readUInt16BE(4); i++) {
      const pos = 12 + 16 * i;
      tables.set(buf.toString("ascii", pos, pos + 4), buf.readUInt32BE(pos + 8));
    }
    assert(!tables.has("fvar"));
    assert.equal(buf.readUInt16BE(tables.get("OS/2") + 4), weight);
    assert.match(file, /^BloomStudy-(Regular|Medium|Bold)\.ttf$/);
  }
});
test("Standalone page omits instructor references, production access and remote dependencies", async () => {
  const html = await source(
    seventh ? "../../dist/quest-type-r7/index.html" : "../../dist/quest-type/index.html",
  );
  assert.match(html, /connect-src 'none'/);
  assert.match(html, seventh ? /a06:v7:/ : /a06:v4:/);
  assert.doesNotMatch(
    html,
    /교재 대조 기록|[0-9]+\s*쪽(?![가-힣])|\.supabase\.|drive\.google|<script[^>]*\bsrc=|https?:\/\/[^\s]+\.vercel\.app/,
  );
  assert.equal((html.match(/data:font\/ttf/g) || []).length, 3);
  assert.equal((html.match(/data:font\/woff2/g) || []).length, 1);
});

import {
  activities,
  activityDone,
  unfinished,
  upgrade,
  readingHint,
  missionHint,
} from "./guidance.js";
test("The chapter menu and the reader use one completion rule, with free reading on Weight", () => {
  const s = { visited: [], activities: [] };
  assert.equal(chapters.length, activities.length);
  assert.equal(activities.filter(Boolean).length, 7);
  assert.equal(activities[2], null);
  for (const [p, a] of activities.entries()) {
    assert.equal(unfinished(s)[0], p);
    s.visited.push(p);
    if (a) {
      assert.equal(activityDone(s, p), false);
      assert.equal(unfinished(s)[0], p);
      const [selector, text] = readingHint({ ...s, p });
      assert(selector && text);
      s.activities.push(a[0]);
    }
    assert(activityDone(s, p));
  }
  assert.deepEqual(unfinished(s), []);
});
test("Earlier completion survives migration, incomplete readers retain their observations", () => {
  for (const complete of [true, false]) {
    const s = {
      visited: chapters.map((_, p) => p),
      choice: 0,
      glyph: 0,
      mark: 5,
      engine: { booksCount: complete ? 1 : 0, pointsBalance: complete ? 30 : 0 },
    };
    const before = structuredClone(s);
    upgrade(s, complete);
    const { activities: completed, ...rest } = s;
    assert.deepEqual(rest, before);
    assert.deepEqual(unfinished(s), complete ? [] : [1, 3, 4, 5, 6, 7]);
    upgrade(s, !complete);
    assert.equal(completed, s.activities);
  }
});
test("Hints point to whole option groups, never a single quiz answer", () => {
  for (let p = 14; p <= 16; p++) {
    assert.equal(missionHint({ p }, null, false)[0], ".answers");
    for (const i of [0, 1, 2]) {
      assert.equal(missionHint({ p }, i, false)[0], "#check");
      assert.equal(missionHint({ p }, i, true)[0], ".answers");
    }
  }
  for (const glyph of [null, 0]) {
    const [target, text] = readingHint({ p: 5, glyph });
    assert.equal(target, "#glyphs");
    assert.doesNotMatch(text, /표본 B/);
  }
});
