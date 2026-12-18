// No student access. Each target is opened in a disposable, offline Chromium profile.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = require("node:url").pathToFileURL(
  process.argv[2] || require("node:path").resolve(__dirname, "../../dist/quest-offline/index.html"),
).href;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const [width, height] of [
      [320, 568],
      [1366, 840],
    ]) {
      const p = await b.newPage({
        viewport: { width, height },
        offline: true,
        reducedMotion: "reduce",
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("requestfailed", (r) => errors.push(r.url().slice(0, 100)));
      p.on("request", (r) => {
        if (/^https?:/.test(r.url())) errors.push(r.url());
      });
      await p.goto(url + "?notebook");
      await p.locator(".qn").waitFor();
      const stats = await p.evaluate(async () => {
        await document.fonts.ready;
        const root = document.querySelector("#root").lastElementChild.shadowRoot;
        const q = (s) => root.querySelector(s),
          selector = q(".qt-range select");
        const ids = Array.from(selector.options, (o) => o.value);
        const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
        const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
        const type = async (value) => {
          const field = q(".qn textarea");
          set.call(field, value);
          field.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
          await Promise.resolve();
        };
        let glossary = 0,
          guides = 0,
          characters = 0,
          dots = 0;
        for (const id of ids) {
          const check = (ok, why) => {
            if (!ok) throw Error(id + " " + why);
          };
          selector.value = id;
          selector.dispatchEvent(new Event("change", { bubbles: true }));
          await tick();
          const field = q(".qn textarea");
          check(field && field.value === "" && q(".qn-quiz").disabled, "clean page");
          const target = q(".qn blockquote").textContent;
          check(target.trim() && target.length <= 140, "text");
          check(!q("[aria-label='모바일 어절 보조 입력']"), "word controls");
          const wide = () =>
            document.documentElement.scrollWidth > innerWidth + 1 ||
            field.scrollWidth > field.clientWidth + 1 ||
            q(".qn blockquote").scrollWidth > q(".qn blockquote").clientWidth + 1;
          check(!wide(), "initial width");
          const half = target.slice(0, Math.floor(target.length / 2));
          await type(half + "!");
          check(q(".qn").dataset.result === "error" && q(".qn-quiz").disabled, "typo");
          await type(half);
          check(q(".qn").dataset.result === "writing" && q(".qn progress").value > 0, "recovery");
          if (target.includes("·")) {
            const at = target.indexOf("·");
            await type(target.slice(0, at));
            const dot = q(".qn-actions button:first-child");
            check(dot.textContent.includes("가운뎃점"), "dot key");
            dot.click();
            await Promise.resolve();
            check(field.value === target.slice(0, at + 1), "dot inserted");
            dots++;
          }
          await type(target);
          check(
            q(".qn").dataset.result === "done" &&
              q(".qn progress").value === 100 &&
              !q(".qn-quiz").disabled,
            "completion",
          );
          check(!wide(), "completed width");
          q(".qn-quiz").click();
          await Promise.resolve();
          check(root.querySelectorAll("[role=radiogroup] input").length === 3, "quiz choices");
          check(document.documentElement.scrollWidth <= innerWidth + 1, "quiz width");
          if (id.startsWith("glossary:")) glossary++;
          else guides++;
          characters += target.replace(/\s/g, "").length;
        }
        return { glossary, guides, characters, dots, unique: new Set(ids).size };
      });
      console.log(width, stats);
      assert.deepEqual([stats.glossary, stats.guides, stats.unique], [380, 30, 410]);
      assert.deepEqual(errors, []);
      await p.close();
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
