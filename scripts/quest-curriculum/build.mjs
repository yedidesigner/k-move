import { studentPreview } from "./student.mjs";
import { load, here, out } from "./load.mjs";
import { editionOf, validate } from "./edition.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { strict as check } from "node:assert";
const api = await load();
const snapshot = api.extract();
const data = editionOf(snapshot);
const student = studentPreview(snapshot, api.learningCredits);
validate(data);
const records = api.projectEdition(data, new Set(data.rows.map((r) => r.key)));
const template = await readFile(resolve(here, "review.html"), "utf8");
const behavior = await readFile(resolve(here, "review.js"), "utf8");
const json = JSON.stringify({ ...data, records });
check(
  !/drive\.google\.com|naver\.me|\.supabase\.co|session_id|libfile_|\/workspace\/|data:image|@gmail\.com/i.test(
    json,
  ),
);
const html = template
  .replace("__SCRIPT__", () => behavior)
  .replace("__DATA__", () => json.replaceAll("<", "\\u003c"));
await writeFile(resolve(out, "QUEST_STEP12-14_Review.html"), html);
await writeFile(resolve(out, "edition.json"), JSON.stringify(data, null, 2));
await writeFile(resolve(out, "projection.json"), JSON.stringify(records, null, 2));
await writeFile(resolve(out, "QUEST_STEP14_Student_R2.html"), student);
console.log(data.revision, data.stats);
// Only the student excerpt is eligible for a non-production static preview.
if (process.argv.includes("--preview")) {
  check(process.env.VERCEL_ENV === "preview", "Preview target required");
  const { mkdir } = await import("node:fs/promises");
  const dir = resolve(out, "../curriculum-review");
  await mkdir(dir, { recursive: true });
  await writeFile(resolve(dir, "index.html"), student);
}
