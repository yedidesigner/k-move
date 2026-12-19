import { build } from "vite";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const here = fileURLToPath(new URL(".", import.meta.url)),
  root = resolve(here, "../..");
if (process.argv.includes("--preview")) assert.equal(process.env.VERCEL_ENV, "preview");
const compare = process.argv.includes("--compare");
const usage = process.argv.includes("--usage");
const edition72 = process.argv.includes("--edition72");
const facing = edition72 || process.argv.includes("--facing");
const seventh = edition72 || process.argv.includes("--edition7");
if (facing) assert(seventh, "The facing layout uses the full seventh edition.");
if (seventh) {
  assert(!compare && !usage, "The full seventh edition is separate from comparison builds.");
  assert.notEqual(process.env.VERCEL_ENV, "production");
}
if (usage) assert(compare, "The usage review is available only in --compare builds.");
let mission = {};
if (compare) {
  assert.notEqual(process.env.VERCEL_ENV, "production");
} else {
  const { load } = await import("../quest-curriculum/load.mjs");
  const api = await load(),
    s = api.extract(),
    item = api.engine.indexLibrary(s.terms, s.guides, {}).items.get("guide:typography-reading");
  assert(item && s.guides.some((g) => g.id === "typography-spacing"));
  const { contentKind, contentKey, title, categoryKey } = item.mission;
  mission = { contentKind, contentKey, title, categoryKey };
}
const specimens = JSON.parse(await readFile(resolve(here, "specimens.json"), "utf8"));
assert.deepEqual(
  specimens.map((f) => f.weight),
  [400, 500, 700],
);
const studyCSS = specimens
  .map(
    ({ data, weight }) =>
      `@font-face{font-family:BloomStudy;src:url(data:font/ttf;base64,${data}) format('truetype');font-weight:${weight}}`,
  )
  .join("");
const b = await build({
  root,
  envDir: false,
  configFile: false,
  publicDir: false,
  logLevel: "error",
  resolve: { alias: { "@": resolve(root, "src") } },
  define: {
    __SEVENTH__: JSON.stringify(seventh),
    __FACING__: JSON.stringify(facing),
    __EDITION72__: JSON.stringify(edition72),
    __USAGE__: JSON.stringify(usage),
    __STUDY__: JSON.stringify(
      specimens.map(({ file, weight, style }) => ({ file, weight, style })),
    ),
    __MISSION__: JSON.stringify(mission),
  },
  build: {
    write: false,
    lib: {
      entry: resolve(here, compare ? "review/entry.js" : "app.js"),
      name: "A06",
      formats: ["iife"],
    },
  },
});
const c = b[0].output[0];
assert(
  !c.imports.length &&
    !c.dynamicImports.length &&
    !Object.keys(c.modules).some((x) =>
      /supabase|auth\.tsx|published-content|quest-provider/.test(x),
    ),
);
const asset = async (path) =>
  (await readFile(resolve(root, "public/quest", path))).toString("base64");
const readBloom = (await readFile(resolve(here, "bloom.b64"), "utf8")).trim();
const css = (
  compare
    ? ":root{--reviewPhoto:url(BLOOM_IMAGE)}"
    : (
        await Promise.all(
          (seventh
            ? [
                "style.css",
                "review/lessons.css",
                "review/usage.css",
                "seventh/book.css",
                ...(facing ? ["seventh/facing.css"] : []),
                ...(edition72 ? ["seventh/edition72.css"] : []),
              ]
            : ["style.css"]
          ).map((file) => readFile(resolve(here, file), "utf8")),
        )
      ).join("\n")
).replace("BLOOM_IMAGE", () => "data:image/webp;base64," + readBloom);
const awaitAsset = await asset("v2/pets/pet-owl-lv1.png");
const specimenNotice = await readFile(resolve(here, "DejaVu-Notice.txt"), "utf8");
let html =
  "<!doctype html><html lang=\"ko\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';img-src data:;font-src data:;connect-src 'none';base-uri 'none';form-action 'none'\"><title>글자를 읽는 눈 · A06 5판 · QUEST 도서관</title><style id=a06Style>@font-face{font-family:Quest;src:url(data:font/woff2;base64," +
  (await asset("PretendardVariable.woff2")) +
  ");font-weight:100 900}" +
  studyCSS +
  css +
  '</style><body><div id="app"></div><dialog></dialog><script>' +
  c.code
    .replaceAll("OWL_IMAGE", () => "data:image/png;base64," + awaitAsset)
    .replaceAll("</script", "<\\/script") +
  "</script><!--" +
  (await readFile(resolve(root, "public/quest/Pretendard-OFL.txt"), "utf8")).replaceAll("--", "—") +
  "Bloom Study educational subsets derived from Pretendard Variable, distributed under SIL OFL 1.1. " +
  specimenNotice +
  "--></body></html>";
assert(!/supabase\.co|pdfPages|google\.com\/drive|service_role|@gmail|\d+쪽 · 총/.test(html));
if (compare) {
  assert(
    !/localStorage|sessionStorage|indexedDB|XMLHttpRequest|document\.cookie|fetch\(|WebSocket|supabase/i.test(
      html,
    ),
  );
  html = html
    .replace(
      "글자를 읽는 눈 · A06 5판",
      usage ? "타이포그래피 · 4.3판과 6판 쓰임 비교" : "타이포그래피 · 4.3판 · 5판 · 6판 비교",
    )
    .replace("<style id=a06Style>", "<style id=fonts>");
}
if (seventh) {
  html = html.replace(
    "글자를 읽는 눈 · A06 5판",
    edition72
      ? "글자를 읽는 눈 · A06 7.2판 · 7.1판 비교"
      : facing
        ? "글자를 읽는 눈 · A06 7.1판 · 양면 교재"
        : "글자를 읽는 눈 · A06 7판 (4.3+6)",
  );
  assert(
    html.includes(edition72 ? "a06:v72:" : facing ? "a06:v71:" : "a06:v7:") &&
      !html.includes("a06:v4:"),
  );
  if (facing) assert(!html.includes("a06:v7:"));
  if (edition72) assert(!html.includes("a06:v71:") && html.includes("7.2판"));
  assert(
    !/fetch\(|XMLHttpRequest|document\.cookie|WebSocket|supabase|<script[^>]*\bsrc=/i.test(html),
  );
}
const dir = resolve(
  root,
  edition72
    ? "dist/quest-type-r72"
    : facing
      ? "dist/quest-type-r71"
      : seventh
        ? "dist/quest-type-r7"
        : usage
          ? "dist/quest-type-usage"
          : compare
            ? "dist/quest-type-review"
            : "dist/quest-type",
);
await mkdir(dir, { recursive: true });
await writeFile(resolve(dir, "index.html"), html);
await writeFile(
  resolve(dir, "OFL.txt"),
  await readFile(resolve(root, "public/quest/Pretendard-OFL.txt")),
);
console.log(mission.title ?? "A06 · 세 장 판본 비교", html.length);
