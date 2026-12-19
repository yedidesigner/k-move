import { digest, audit } from "./audit.mjs";
import { plan } from "./curriculum.mjs";
import { strict as check } from "node:assert";
export function editionOf(snapshot) {
  const a = audit(snapshot);
  const { modules, books, reserved } = plan(a, snapshot);
  const data = {
    schema: "quest-curriculum/v1",
    status: "review",
    units: modules,
    books,
    reserved,
    ...a,
  };
  return { ...data, revision: digest(data).slice(0, 16) };
}
export function validate(edition) {
  const { revision, ...payload } = edition;
  check.equal(revision, digest(payload).slice(0, 16), "Revision mismatch");
  check.equal(edition.status, "review");
  check.equal(edition.schema, "quest-curriculum/v1");
  const { rows, units, books, pairs, clashes } = edition;
  const records = new Map(rows.map((r) => [r.key, r]));
  check.equal(records.size, rows.length);
  for (const u of units) {
    for (const k of [...u.terms, ...u.guides]) check.equal(records.get(k)?.track, u.code);
  }
  for (const pair of pairs) check(pair.keys.every((k) => records.has(k)));
  for (const c of clashes)
    check(
      pairs.some((p) => c.keys.every((k) => p.keys.includes(k))),
      "Unreviewed alias " + c.name,
    );
  for (const r of rows) {
    check(
      r.key.startsWith(r.kind + ":") && r.version && r.shelf && r.category && r.title && r.copy,
    );
    check(r.refs.every((a) => a.valid));
    check(r.links.every((k) => records.get(k)?.links.includes(r.key)));
    check(
      units
        .find((u) => u.code === r.track)
        ?.[r.kind === "guide" ? "guides" : "terms"].includes(r.key),
    );
  }
  check.equal(books.filter((b) => b.tier === "우선").length, 20);
  check.equal(books.filter((b) => b.tier === "선별").length, 6);
}
