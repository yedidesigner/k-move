import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
// npm ci here, then node pack.mjs ARCADE_CHECKOUT MEW_CHECKOUT GIU_CHECKOUT OUTPUT_DIR
const [arcade, mew, giu, output] = process.argv.slice(2);
if (!arcade || !mew || !giu || !output)
  throw new Error("Provide all three checkouts and an output directory.");
const sources = { arcade, mew, giu };
const here = path.dirname(fileURLToPath(import.meta.url)),
  modules = path.join(here, "node_modules");
const out = path.resolve(output);
fs.mkdirSync(out, { recursive: true });
const staging = fs.mkdtempSync(path.join(tmpdir(), "student-english-"));
try {
  const releases = {};
  for (const app of ["arcade", "mew", "giu"]) {
    const root = path.join(staging, app);
    fs.cpSync(path.resolve(sources[app]), root, {
      recursive: true,
      filter: (file) => !["node_modules", ".git", ".openai", "dist"].includes(path.basename(file)),
    });
    fs.symlinkSync(modules, path.join(root, "node_modules"), "dir");
    if (app === "giu")
      execFileSync(
        path.join(modules, ".bin", "tailwindcss"),
        ["-i", "app/globals.css", "-o", "student-style.css", "--minify"],
        { cwd: root },
      );
    const student =
      app === "arcade"
        ? "import './src/main.tsx'"
        : app === "mew"
          ? `import './app/globals.css';import React from 'react';import{createRoot}from'react-dom/client';import Mew from './app/components/mew-app';createRoot(document.getElementById('root')).render(<Mew/>);`
          : `import './student-style.css';import React from 'react';import{createRoot}from'react-dom/client';import Giu from './app/learning-app';import{giuRequest}from './student-giu-adapter';window.kmoveGiuRequest=giuRequest;const b=window.kmoveStudent;createRoot(document.getElementById('root')).render(<Giu userId={b.userId} displayName={b.name} signInUrl="/login"/>);`;
    if (app === "giu")
      fs.copyFileSync(path.join(here, "giu-adapter.ts"), path.join(root, "student-giu-adapter.ts"));
    const data = (file, mime) =>
      "data:" +
      mime +
      ";base64," +
      fs.readFileSync(path.join(root, "public", file)).toString("base64");
    const plugin = {
      name: "student-project",
      setup(b) {
        b.onResolve({ filter: /^@\// }, (a) =>
          b.resolve("./" + a.path.slice(2), { resolveDir: root, kind: a.kind }),
        );
        b.onResolve({ filter: /^lucide-react$/ }, (a) =>
          app === "arcade"
            ? b.resolve("arcade-icons", { resolveDir: path.dirname(modules), kind: a.kind })
            : undefined,
        );
        b.onResolve({ filter: /^\/fonts\// }, (a) => ({ path: path.join(root, "public", a.path) }));
        b.onLoad({ filter: /\.(tsx?|jsx)$/, namespace: "file" }, async (a) => {
          if (!a.path.startsWith(root + "/")) return;
          let s = fs.readFileSync(a.path, "utf8");
          s = s
            .replace(/(?:window\.)?\blocalStorage\b/g, "window.kmoveStudent.local")
            .replace(/(?:window\.)?\bsessionStorage\b/g, "window.kmoveStudent.session");
          if (app === "giu") {
            s = s.replace(/fetch\((['"])\/api\/state\1/g, 'window.kmoveGiuRequest("/api/state"');
            s = s.replace(
              /<div className="about-links"><a href=\{sourceLinks.book\}.*?<\/div>/s,
              "",
            );
          }
          if (app === "mew") {
            s = s
              .replace(
                /fetch\((['"])\/api\/state\1/g,
                'window.kmoveStudent.mewRequest("/api/state"',
              )
              .replace('name:"예지",accent', "name:window.kmoveStudent.name,accent");
            s = s.replaceAll("/images/cat-coach.png", data("images/cat-coach.png", "image/png"));
          }
          if (app === "arcade")
            s = s.replace(/\/mascots\/([\w-]+\.(png|webp))/g, (_, file, ext) =>
              data("mascots/" + file, "image/" + ext),
            );
          return {
            contents: s,
            loader: a.path.endsWith("x") ? "tsx" : "ts",
            resolveDir: path.dirname(a.path),
          };
        });
      },
    };
    const res = await build({
      stdin: { contents: student, resolveDir: root, loader: "tsx" },
      bundle: true,
      minify: true,
      legalComments: "inline",
      jsx: "automatic",
      nodePaths: [modules],
      define: { "process.env.NODE_ENV": '"production"', "import.meta.env.BASE_URL": '"/"' },
      target: "es2020",
      format: "iife",
      loader: { ".woff2": "dataurl", ".woff": "dataurl" },
      outfile: "bundle.js",
      plugins: [plugin],
      write: false,
      logLevel: "warning",
    });
    let js = res.outputFiles
      .find((x) => x.path.endsWith(".js"))
      .text.replace(/<\/script/gi, "<\\/script");
    let css = res.outputFiles.find((x) => x.path.endsWith(".css")).text;
    const title = {
      arcade: "Grammar Arcade Lab",
      mew: "mew · 매일 조금씩 영어 회화",
      giu: "GIU English Studio",
    }[app];
    let notices =
      app === "arcade" ? fs.readFileSync(path.join(root, "THIRD_PARTY_NOTICES.md"), "utf8") : "";
    if (app === "mew") notices += fs.readFileSync(path.join(root, "public/fonts/OFL.txt"), "utf8");
    let html =
      '<!doctype html><html lang="' +
      (app === "giu" ? "en" : "ko") +
      '"' +
      (app === "arcade" ? ' data-theme="light"' : "") +
      '><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
      title +
      "</title><style>" +
      css +
      '</style></head><body><div id="root"></div><script>' +
      js +
      '</script><script type="text/plain" id="licenses">' +
      notices.replace(/<\/script/gi, "<\\/script") +
      "</script></body></html>";
    const gz = gzipSync(html, { level: 9 });
    let hash = createHash("sha256").update(gz).digest("hex");
    fs.writeFileSync(path.join(out, app + ".gz"), gz);
    releases[app] = hash;
    console.log(app, gz.length);
  }
  fs.writeFileSync(path.join(out, "hashes.json"), JSON.stringify(releases));
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}
