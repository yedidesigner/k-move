// R7-specific coverage, independent of the shared full course and corner tests.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { facing, revised, record, htmlPath } = require("../edition-target.cjs");
const earlier = revised
  ? "quest:isolated:15:a06:v71:0"
  : facing
    ? "quest:isolated:15:a06:v7:0"
    : "quest:isolated:15:a06:v4:0";
const { pathToFileURL } = require("node:url");
const file = pathToFileURL(htmlPath).href;
const keys = [
  ["hierarchy"],
  ["face", "font", "staticFont"],
  ["weight"],
  ["counter"],
  ["variable", "axis"],
  ["serif", "sans"],
  ["kern", "track", "spacing"],
  ["leading", "height", "baseline"],
];
const sizes = [
  [1280, 650],
  [1280, 720],
  [1366, 640],
  [1366, 768],
  [1440, 810],
  [1440, 900],
  [1536, 864],
  [1024, 650],
  [820, 820],
  [768, 1024],
  [390, 844],
  [320, 640],
  ...(facing
    ? [
        [1280, 620],
        [1366, 730],
        [1600, 840],
        [1920, 1080],
        [800, 930],
        [801, 930],
      ]
    : []),
];
async function inspect(p, chapter, hints = false) {
  const report = await p.evaluate(() => {
    const main = document.querySelector("main");
    const labels = [...main.querySelectorAll(".usageTerm")];
    const ok = (el) => {
      const r = el.getBoundingClientRect(),
        c = getComputedStyle(el);
      return (
        !el.closest('button,a,details,[hidden],[aria-hidden="true"]') &&
        r.width > 0 &&
        r.height > 0 &&
        r.left >= 0 &&
        r.right <= innerWidth + 1 &&
        c.visibility === "visible" &&
        +c.opacity === 1 &&
        parseFloat(c.fontSize) >= 16 &&
        el.scrollHeight <= el.clientHeight + 1
      );
    };
    const parts = labels.map((el) => {
      const term = el.querySelector("h2"),
        definition = el.querySelector("[data-concept]"),
        use = el.querySelector("[data-use]");
      const def = getComputedStyle(definition),
        practice = getComputedStyle(use);
      return {
        key: el.dataset.key,
        en: term.querySelector('[lang="en"]').textContent,
        ko: term.lastElementChild.textContent,
        definition: definition.textContent,
        use: use.textContent,
        normal:
          ok(definition) &&
          ok(use) &&
          ok(term) &&
          practice.color === "rgb(33, 91, 73)" &&
          def.fontSize === practice.fontSize &&
          el.querySelector(".usageText b").textContent === "쓰임" &&
          use.getBoundingClientRect().y >= definition.getBoundingClientRect().bottom - 1,
      };
    });
    const l = main.querySelector(".visualPage"),
      r = main.querySelector(".textPage");
    const spread = l &&
      r &&
      labels.every((x) => r.contains(x)) &&
      l.querySelector("button,input") && [
        +l.dataset.num,
        +r.dataset.num,
        l.getBoundingClientRect().toJSON(),
        r.getBoundingClientRect().toJSON(),
      ];
    const next = document.querySelector("#next").getBoundingClientRect();
    return {
      parts,
      spread,
      overflow: document.documentElement.scrollWidth - innerWidth,
      bottom: Math.ceil(next.bottom + scrollY) - innerHeight,
    };
  });
  assert.deepEqual(
    report.parts.map((t) => t.key),
    keys[chapter],
  );
  if (facing) {
    assert(report.spread, "Expected a visual page beside a page of definitions and uses");
    assert(
      !report.parts.some((t) => t.definition.includes("아래에서는")),
      "Use layout-neutral wording",
    );
    const [left, right, l, r] = report.spread;
    assert.equal(left, chapter * 2 + 1);
    assert.equal(right, left + 1);
    if (p.viewportSize().width > 800)
      assert(
        Math.abs(l.right - r.left) < 1 &&
          l.top === r.top &&
          l.height === r.height &&
          Math.abs(l.width - r.width) < 1,
      );
    else assert(l.bottom <= r.top + 1 && l.x === r.x && l.width === r.width);
  }
  assert(report.overflow <= 1, "overflow " + report.overflow);
  if (p.viewportSize().width >= 1024 && !hints)
    assert(report.bottom <= 0, "below viewport " + report.bottom);
  for (const t of report.parts) {
    assert(t.normal, "visibility, size or colour issue at " + t.key);
    assert(t.en && t.ko.includes("·") && t.definition && t.use);
  }
  return report.parts;
}
async function run(browser, width, height) {
  const p = await browser.newPage({
    viewport: { width, height },
    offline: true,
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (!/^(?:file|data):/.test(r.url())) errors.push(r.url());
  });
  p.setDefaultTimeout(4500);
  await p.goto(file);
  await p.evaluate((key) => localStorage.setItem(key, "earlier edition"), earlier);
  assert.match(await p.title(), revised ? /A06 7[.]2판/ : facing ? /7[.]1판/ : /7판/);
  const click = (id) => p.locator("#" + id).click();
  for (let i = 0; i < 8; i++) {
    try {
      await p.goto(file + "#chapter-" + (i + 1));
      await p.waitForSelector('main[data-page="' + i + '"]');
      await p.evaluate(() => document.fonts.ready);
      const before = await inspect(p, i);
      await click("terms");
      const digest = await p.evaluate(() =>
        [...document.querySelectorAll('dialog details[id^="g-"][open]')].map((d) => [
          d.id.slice(2),
          d.querySelector("summary b").textContent,
          d.querySelector(".definition").textContent,
          d.querySelector(".useCase span").textContent,
        ]),
      );
      assert.deepEqual(
        digest,
        before.map((t) => [t.key, t.en, t.definition, t.use]),
      );
      assert.equal(await p.locator('dialog details[id^="g-"]').count(), 16);
      await click("close");
      if (i === 0) {
        await click("ratioLess");
        assert.equal(await p.getAttribute("#next", "data-ready"), "false");
        assert.equal(await p.locator("#ratioVal").textContent(), "1.4배");
        await p.locator("#posters button").first().click();
      } else if (i === 6) {
        const gaps = () =>
          p
            .locator(".r6letters")
            .evaluateAll((rows) =>
              rows
                .map((row) => Array.from(row.children, (x) => x.getBoundingClientRect().left))
                .map(([a, v, a2]) => [v - a, a2 - v]),
            );
        const initial = await gaps();
        await click("spaceMore");
        assert.deepEqual(
          (await gaps()).map((pair, j) => pair.map((v, k) => Math.round(v - initial[j][k]))),
          [
            [1, 0],
            [1, 1],
          ],
        );
      } else if (i === 5) {
        await click("glyph0");
        await click("next");
        assert(await p.locator("#activityHint").isVisible());
        assert.deepEqual(await inspect(p, i, true), before);
        await click("glyph1");
      } else {
        await click([null, "font2", "switch", "fill", "w900", null, null, "leading200"][i]);
      }
      await p.evaluate(() => {
        scrollTo(0, 0);
        return document.fonts.ready;
      });
      assert.deepEqual(await inspect(p, i), before);
      if (i === 1) {
        await click("bookmark");
        assert.equal(await p.getAttribute("#bookmark", "aria-pressed"), "true");
        assert.equal(
          await p.evaluate((key) => JSON.parse(localStorage.getItem(key)).mark, record),
          1,
        );
        await p.reload();
        await p.waitForSelector("main.bookmark-on[data-page='1']");
      }
    } catch (err) {
      console.error(
        width,
        height,
        "chapter",
        i + 1,
        errors,
        await p.evaluate(
          (key) => [
            document.querySelector("main")?.dataset.page,
            document.querySelector("main")?.className,
            JSON.parse(localStorage.getItem(key))?.mark,
            location.hash,
          ],
          record,
        ),
      );
      throw err;
    }
  }
  assert.deepEqual(
    await p.evaluate(
      ([prior, key]) => [
        localStorage.length,
        localStorage.getItem(prior),
        !!localStorage.getItem(key),
      ],
      [earlier, record],
    ),
    [2, "earlier edition", true],
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    width,
    height,
    "8 chapters, 16 in-page terms + glossary, practical text before/after interaction, spacing, isolated state",
  );
  await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (let i = 0; i < sizes.length; i += 3)
      await Promise.all(sizes.slice(i, i + 3).map((args) => run(b, ...args)));
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
