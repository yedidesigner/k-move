// Bundle the same static content pipeline as the library. No environment, network or database.
import { build } from "vite";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
export const here = fileURLToPath(new URL(".", import.meta.url));
export const root = resolve(here, "../.."),
  out = resolve(root, "dist/curriculum");
export async function load() {
  const r = await build({
    root,
    configFile: false,
    publicDir: false,
    envDir: false,
    logLevel: "error",
    resolve: { alias: { "@": resolve(root, "src") } },
    build: {
      write: false,
      minify: false,
      lib: { entry: resolve(here, "extract.ts"), name: "Catalog", formats: ["es"] },
    },
  });
  const chunk = r[0].output.find((x) => x.type === "chunk" && x.isEntry);
  if (
    !chunk ||
    chunk.imports.length ||
    chunk.dynamicImports.length ||
    Object.keys(chunk.modules).some((k) =>
      /supabase|published-content|classroom-context|quest-provider/.test(k),
    )
  )
    throw Error("Non-static catalog import");
  await mkdir(out, { recursive: true });
  const f = resolve(out, "local-source.mjs");
  await writeFile(f, chunk.code);
  return import(f);
}
