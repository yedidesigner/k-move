// Offline QA packaging only. Do not load the app's plugins, environment or backend.
import { build } from "vite";
import { resolve, join } from "node:path";
import { cp, mkdir, writeFile, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
const here = fileURLToPath(new URL(".", import.meta.url));
const root = resolve(here, "../..");
const dest = resolve(root, "dist/quest-offline");
const stub = join(here, "offline.tsx");
const result = await build({
  root,
  configFile: false,
  publicDir: false,
  envDir: false,
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "quest-no-network",
      enforce: "pre",
      resolveId(id, importer) {
        if (id.startsWith(root + "/src/")) id = "@" + id.slice((root + "/src").length);
        if (id === "@/lib/published-content") return join(here, "preview-catalog.tsx");
        if (
          id === "../StudyMaterials" &&
          importer?.endsWith("/glossary/GlossaryLearningLesson.tsx")
        )
          return stub;
        if (id === "./ServiceCaseStudies" && importer?.endsWith("/components/StudyMaterials.tsx"))
          return stub;
        if (id === "./supabase" && importer?.endsWith("/lib/preview-demo.ts")) return stub;
        if (
          [
            "@/lib/auth",
            "@/lib/supabase",
            "@/lib/classroom-context",
            "@/components/lms",
            "@tanstack/react-router",
          ].includes(id)
        )
          return stub;
      },
    },
    react(),
  ],
  resolve: { alias: { "@": resolve(root, "src") } },
  build: {
    write: false,
    lib: { entry: join(here, "demo.tsx"), name: "QuestOffline", formats: ["iife"] },
    minify: true,
  },
});
// The shadow root includes all original lesson styles through ?inline.
const chunks = [result]
  .flat()
  .flatMap((r) => r.output)
  .filter((item) => !item.fileName.endsWith(".css"));
if (chunks.length !== 1 || chunks[0].type !== "chunk") throw Error("Expected one JS bundle");
// Embed the tint source so canvas pixel reads also work with opaque file origins.
const cottage = await readFile(join(root, "public/quest/v2/village/cottage.webp"));
const code = chunks[0].code
  .replaceAll(
    "/quest/v2/village/cottage.webp",
    "data:image/webp;base64," + cottage.toString("base64"),
  )
  .replaceAll("/quest/", "./quest/")
  .replaceAll("/glossary/", "./glossary/")
  .replaceAll("/ai-core-terms/", "./ai-core-terms/")
  .replace(/<\/script/gi, "<\\/script");
if (code.includes(".supabase.co") || code.includes("VITE_SUPABASE_"))
  throw Error("Unexpected backend");
await mkdir(dest, { recursive: true });
await cp(join(root, "public/ai-core-terms"), join(dest, "ai-core-terms"), { recursive: true });
await cp(join(root, "public/glossary"), join(dest, "glossary"), { recursive: true });
await cp(join(root, "public/quest"), join(dest, "quest"), { recursive: true });
await writeFile(
  join(dest, "index.html"),
  `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' file: data: blob:; font-src 'self' file: data:; form-action 'none'; base-uri 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PROJECT QUEST · STEP 10 책장을 넘기는 마을 도서관</title>
<style>body{margin:0;background:#fbf7f0}.qa-bar{font:14px QuestSans,sans-serif;color:#4a3528;text-align:center;padding:10px}.qa-bar a{color:inherit;padding:6px;display:inline-block}
.qa-bar select,.qa-bar button{padding:6px;border:1px solid #d8c7b4;border-radius:8px;background:#fffdf9;color:inherit}
.qa-editor{max-width:760px;margin:auto;line-height:1.6;padding:8px;text-align:left}
.qa-editor summary{text-align:center;cursor:pointer}
.qa-editor label{display:grid;margin-bottom:8px;gap:3px}
.qa-editor input,.qa-editor textarea,.qa-editor select{box-sizing:border-box;min-width:0;width:100%;padding:8px;font:inherit}
.qa-editor button{padding:10px 16px;font:inherit;margin-right:8px;cursor:pointer}
</style>
</head><body><div id="root"></div><script>${code}</script></body></html>`,
);
console.log(join(dest, "index.html"));
