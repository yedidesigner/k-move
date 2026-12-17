const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const p = await b.newPage({
      viewport: { width: Number(process.argv[3] || 320), height: 568 },
      reducedMotion: "reduce",
      offline: true,
    });
    const assert = require("node:assert/strict");
    let errors = [];
    p.on("pageerror", (e) => errors.push(e.message.slice(0, 150)));
    p.on("requestfailed", (r) => errors.push(r.url().slice(0, 120)));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 100));
    });
    await p.goto(
      require("node:url").pathToFileURL(
        process.argv[2] ||
          require("node:path").resolve(__dirname, "../../dist/quest-offline/index.html"),
      ).href + "?library",
    );
    await p.getByRole("button", { name: "도서 검색" }).click();
    await p.getByRole("button", { name: /^용어집 \d+$/ }).click();
    await p.waitForSelector("[data-term]");
    const total = Number(
      (await p.getByRole("button", { name: /^용어집 \d+$/ }).innerText()).split(" ").pop(),
    );
    const audit = await p.evaluate(async () => {
      const root = document.querySelector("#root").lastElementChild.shadowRoot;
      const delay = () => new Promise((r) => setTimeout(r, 0));
      const q = (s) => root.querySelector(s);
      const get = async (s) => {
        for (let i = 0; i < 600; i++) {
          if (q(s)) return q(s);
          await delay();
        }
        throw Error(
          "Missing " +
            s +
            " " +
            ids.at(-1) +
            " " +
            root.querySelector(".quest-screen")?.innerText?.slice(0, 120),
        );
      };
      const ids = [],
        wide = [],
        empty = [],
        noImage = [];
      let count = 0;
      for (let page = 1; page <= Number(q(".ql-breakdown progress").max); page++) {
        let terms = Array.from(root.querySelectorAll("[data-term]"), (b) => b.dataset.term);
        for (let id of terms) {
          if (ids.includes(id)) throw Error("Duplicate " + id);
          ids.push(id);
          (await get('[data-term="' + id + '"]')).click();
          await get(".ql-mission button");
          if (!q(".ql-lesson h2") || !q(".ql-mission section")) empty.push(id);
          for (const jump of root.querySelectorAll(".qr-toc [data-jump]")) {
            q(".qr-options button").click();
            jump.click();
            await delay();
            const key = jump.dataset.jump;
            const paper = q('.qr-paper[data-leaf="' + key + '"]:not([hidden])');
            if (paper && paper.scrollWidth > paper.clientWidth + 1)
              wide.push([id, key, paper.scrollWidth, paper.clientWidth]);
            if (
              !paper ||
              paper.dataset.leaf !== key ||
              !paper.querySelector(".qr-content").textContent.trim()
            )
              empty.push([id, key]);
            if (key !== "opening") count++;
            if (document.documentElement.scrollWidth > innerWidth + 1)
              wide.push([id, key, document.documentElement.scrollWidth]);
            for (const image of root.querySelectorAll(".ql-reader img"))
              try {
                await image.decode();
              } catch {
                noImage.push(id);
              }
          }
          q(".ql-head button").click();
          await get(".ql-results button");
        }
        let next = q(".ql-pages button:last-child");
        if (!next || next.disabled) break;
        next.click();
        await delay();
      }
      return {
        n: ids.length,
        count,
        wide: wide.slice(0, 18),
        wideTotal: wide.length,
        empty,
        noImage,
      };
    });
    console.log(JSON.stringify(audit).slice(0, 1200));
    assert.equal(audit.n, total);
    assert.equal(audit.wideTotal, 0);
    assert.equal(audit.count, 3 * total);
    assert.deepEqual(audit.empty, []);
    assert.deepEqual(audit.noImage, []);
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.log(e.message.slice(0, 380));
  process.exit(1);
});
