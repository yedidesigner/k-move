import { build } from "vite";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { load } from "../quest-curriculum/load.mjs";
const here = fileURLToPath(new URL(".", import.meta.url)),
  root = resolve(here, "../..");
if (process.argv.includes("--preview")) assert.equal(process.env.VERCEL_ENV, "preview");
const api = await load(),
  s = api.extract(),
  item = api.engine.indexLibrary(s.terms, s.guides, {}).items.get("guide:typography-reading");
assert(item && s.guides.some((g) => g.id === "typography-spacing"));
const { contentKind, contentKey, title, categoryKey } = item.mission;
const b = await build({
  root,
  envDir: false,
  configFile: false,
  publicDir: false,
  logLevel: "error",
  resolve: { alias: { "@": resolve(root, "src") } },
  define: { __MISSION__: JSON.stringify({ contentKind, contentKey, title, categoryKey }) },
  build: { write: false, lib: { entry: resolve(here, "app.js"), name: "A06", formats: ["iife"] } },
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
const css = (await readFile(resolve(here, "style.css"), "utf8")).replace(
  "BLOOM_IMAGE",
  () => "data:image/webp;base64," + readBloom,
);
const awaitAsset = await asset("v2/pets/pet-owl-lv1.png");
const specimenNotice = await readFile(resolve(here, "DejaVu-Notice.txt"), "utf8");
const html =
  "<!doctype html><html lang=\"ko\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';img-src data:;font-src data:;connect-src 'none';base-uri 'none';form-action 'none'\"><title>글자를 읽는 눈 · QUEST 도서관</title><style>@font-face{font-family:Quest;src:url(data:font/woff2;base64," +
  (await asset("PretendardVariable.woff2")) +
  ");font-weight:100 900}" +
  css +
  '</style><body><div id="app"></div><dialog></dialog><script>' +
  c.code
    .replaceAll("OWL_IMAGE", () => "data:image/png;base64," + awaitAsset)
    .replaceAll("</script", "<\\/script") +
  "</script><!--" +
  (await readFile(resolve(root, "public/quest/Pretendard-OFL.txt"), "utf8")).replaceAll("--", "—") +
  specimenNotice +
  "--></body></html>";
assert(!/supabase\.co|pdfPages|google\.com\/drive|service_role|@gmail|\d+쪽 · 총/.test(html));
const dir = resolve(root, "dist/quest-type");
await mkdir(dir, { recursive: true });
await writeFile(resolve(dir, "index.html"), html);
await writeFile(
  resolve(dir, "OFL.txt"),
  await readFile(resolve(root, "public/quest/Pretendard-OFL.txt")),
);
console.log(title, html.length);
