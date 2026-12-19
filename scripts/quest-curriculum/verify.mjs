import { strict as assert } from "node:assert";
import { load } from "./load.mjs";
import { audit, digest } from "./audit.mjs";
import { plan, tracks } from "./curriculum.mjs";
import { validate, editionOf } from "./edition.mjs";
import { test } from "node:test";
const api = await load();
const s = api.extract(),
  e = editionOf(s),
  engine = api.engine;
const catalog = engine.indexLibrary(s.terms, s.guides, {});
const keys = new Set(catalog.items.keys());
const items = [...catalog.items.values()];
const fresh = () => engine.createInitialAccountState("fictional-14", "검증 계정");
const change = (obj, set) => {
  const c = structuredClone(obj);
  set(c);
  return c;
};
const mocks = new Map();
const storage = { getItem: (k) => mocks.get(k) ?? null, setItem: (k, v) => mocks.set(k, v) };
globalThis.localStorage = storage;
const sandbox = "dev:curriculum:14";
const settings = engine.defaultGameSettings();
const compiled = api.projectEdition(e, keys);
test("380 terms, 30 guides, no dangling keys or one-way relationships", () => {
  validate(e);
  assert.deepEqual(
    [e.stats.terms, e.stats.guides, e.stats.links, e.stats.linked, e.stats.shelves.B01],
    [380, 30, 224, 161, 25],
  );
  assert.equal(compiled.length, 410);
  assert.equal(compiled.filter((r) => r.practice).length, 80);
  for (const kind of ["quiz", "note", "visual"])
    assert.equal(new Set(compiled.map((r) => r[kind]?.id)).size, 410);
  assert.equal(new Set(compiled.flatMap((r) => (r.practice ? [r.practice.id] : []))).size, 80);
});
test("reproducible, input changes and edited files are detected", () => {
  assert.equal(editionOf(api.extract()).revision, e.revision);
  assert.throws(() => validate(change(e, (c) => (c.rows[0].shelf = "XX"))), /Revision/);
  assert.throws(() => audit(change(s, (c) => c.items.pop())), /drift/);
  assert.throws(() => audit(change(s, (c) => c.items.push(c.items[0]))), /drift/);
});
test("20 core + 6 restricted. Fail closed for substitutions and page drift", () => {
  assert.throws(
    () =>
      plan(
        e,
        s,
        tracks,
        change(e.books, (b) => (b[0].id = "ref-99.9")),
      ),
    /Book scope/,
  );
  assert.throws(
    () =>
      plan(
        e,
        s,
        tracks,
        change(e.books, (b) => b.find((r) => r.id === "ref-05.1").pages.push(118)),
      ),
    /Selected unit scope/,
  );
  assert.throws(
    () =>
      plan(
        e,
        s,
        tracks,
        change(e.books, (b) => b[0].pages.push(9999)),
      ),
    /Page range/,
  );
});
test("valid course dependencies, cycles and orphan prerequisites rejected", () => {
  assert(
    e.units.every((u) =>
      u.requires.every((k) => e.units.find((x) => x.code === k).level < u.level),
    ),
  );
  assert.throws(
    () =>
      plan(
        e,
        s,
        change(tracks, (u) => (u[0].requires = [u[0].code])),
      ),
    /cycle/,
  );
  assert.throws(
    () =>
      plan(
        e,
        s,
        change(tracks, (u) => (u[0].requires = ["X01"])),
      ),
    /Missing/,
  );
});
test("preserve collision keys, including RAG and Rag", () => {
  const one = (k) => compiled.find((r) => r.publicationKey === "glossary:" + k);
  assert.notEqual(one("vibe-rag").section, one("rag").section);
  assert.notEqual(one("vibe-mvp").quiz.id, one("minimum-viable-product").quiz.id);
  assert.equal(one("vibe-mvp").shelf, "B01");
  assert.equal(e.clashes.length, 10);
});
test("filtered catalogs cannot restore hidden items. No cached quiz with hidden options", () => {
  const p = api.attachCurriculum([items[0], { key: "guide:future" }], e);
  assert.equal(p.length, 2);
  assert.equal(p[1].curriculum, null);
  assert.deepEqual(p[0].curriculum.related, []);
  assert.deepEqual(p[0].curriculum.suggested, []);
  assert.equal(p[0].curriculum.quiz, null);
  assert.throws(() => api.attachCurriculum([items[0], items[0]], e), /Duplicate/);
});
test("all 410 awards, replays, shelf locations, bookmarks and room state survive editorial and visual changes", () => {
  let state = fresh();
  const params = (item) => ({
    ...item.mission,
    copiedSentence: item.mission.keySentence,
    quizPassed: true,
    nowIso: "2026-12-19T01:00:00.000Z",
  });
  const place = { last: "example", bookmark: "opening", lastOffset: 80, bookmarkOffset: 12 };
  let points = 0;
  for (const item of items) {
    const p = params(item);
    assert.equal(engine.completeLibraryMission(state, settings, p).granted, false);
    state = engine.recordReadingExposure(state, {
      ...p,
      deltaSeconds: 60,
      deviceId: "offline",
      nowMs: 101000,
    }).state;
    assert.equal(
      engine.completeLibraryMission(state, settings, { ...p, quizPassed: false }).granted,
      false,
    );
    const result = engine.completeLibraryMission(state, settings, p);
    assert(result.granted, item.key + " " + result.error);
    state = result.state;
    points += result.pointsAwarded;
    assert(api.savePlace(sandbox, item.key, place));
  }
  assert.equal(state.books.length, 410);
  assert.equal(state.pointsBalance, points);
  assert(points > 0 && state.inventory.length && state.layouts.my_room.placements.length);
  assert.equal(new Set(state.books.map((b) => b.contentKind + ":" + b.contentKey)).size, 410);
  const prev = digest(state);
  const variant = change(e, (c) => {
    for (const r of c.rows) {
      r.title += " (검증)";
      r.figure = "alternate";
      r.copy = "가상 문구";
    }
  });
  const old = engine.libraryProgress(catalog, state);
  const joined = api.attachCurriculum(old, variant);
  for (const { item, curriculum } of joined) {
    assert.equal(item.status, "owned");
    assert.equal(curriculum.publicationKey, item.key);
    assert.equal(curriculum.visual.current, "alternate");
    assert.notEqual(curriculum.title, item.mission.title);
    const replay = engine.completeLibraryMission(state, settings, {
      ...params(item),
      title: curriculum.title,
      copiedSentence: curriculum.note.text,
    });
    assert(
      replay.duplicate && !replay.granted && replay.pointsAwarded === 0 && replay.state === state,
    );
    assert.deepEqual(api.loadPlace(sandbox, item.key), place);
    assert.equal(api.loadPlace("other", item.key).bookmark, "");
  }
  assert.equal(digest(state), prev);
  assert.equal(
    engine.libraryProgress(catalog, fresh()).filter((r) => r.status !== "new").length,
    0,
  );
});
test("partially read book remains in progress and has no reward", () => {
  const state = engine.recordReadingExposure(fresh(), {
    ...items[1].mission,
    deltaSeconds: 17,
    deviceId: "test",
    nowMs: 101000,
  }).state;
  const before = digest(state);
  const list = api.attachCurriculum(engine.libraryProgress(catalog, state), e);
  assert.equal(list[1].item.status, "reading");
  assert.equal(state.readingProgress[items[1].key].activeSeconds, 17);
  assert.equal(state.pointsBalance, 0);
  assert.equal(before, digest(state));
});
test("retired units have no dependencies or credits and no publication has been removed", () => {
  const old = new Set(["A05", "A07", "ref-05.4", "ref-06.3"]);
  assert.equal(e.units.length, 34);
  assert.equal(e.books.length, 26);
  for (const u of e.units) assert(![u.code, ...u.requires, ...u.sources].some((k) => old.has(k)));
  for (const row of compiled)
    assert(![row.section, ...row.candidateSources].some((k) => old.has(k)));
  assert.deepEqual(compiled.map((x) => x.publicationKey).sort(), [...keys].sort());
  const t = e.units.find((u) => u.code === "A06");
  assert.deepEqual(t.sources.slice().sort(), ["ref-05.1", "ref-05.2", "ref-05.3"]);
  assert.equal(t.guides.length, 2);
  assert.equal(t.terms.length, 21);
  assert(e.units.some((u) => u.code === "A04"));
});
