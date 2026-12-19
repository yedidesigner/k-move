// The switch is in the isolated proof only. Exercise the same live DOM in both
// directions and check its printed contents, focus, gating and isolation.
const { chromium } = require("playwright");

const assert = require("node:assert/strict");
const { revised, htmlPath, record } = require("../edition-target.cjs");
assert(revised, "Run with A06_EDITION=72");
const url = "https://a06-compare.test/";
const oldKey = record.replace("v72", "v71");
const sizes = [
  [1366, 640],
  [1280, 620],
  [1440, 900],
  [1024, 650],
  [1366, 768],
  [820, 930],
  [801, 930],
  [800, 930],
  [390, 844],
  [320, 640],
];
async function inspect(browser, [width, height]) {
  const page = await browser.newPage({
    offline: true,
    reducedMotion: "reduce",
    viewport: { width, height },
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  // Fulfil the single document and reject any attempt to reach a data service.
  await page.route("**/*", (route) => {
    if (
      route.request().url().split("#")[0] === url &&
      route.request().resourceType() === "document"
    )
      return route.fulfill({ path: htmlPath, contentType: "text/html" });
    errors.push("Unexpected request");
    return route.abort();
  });
  page.setDefaultTimeout(4000);
  await page.goto(url);
  await page.evaluate((key) => localStorage.setItem(key, "old-reader-sentinel"), oldKey);
  const show = async (chapter) => {
    await page.goto(url + "#chapter-" + chapter);
    await page.waitForSelector('main[data-page="' + (chapter - 1) + '"]');
    await page.evaluate(() => document.fonts.ready);
  };
  const click = (selector) => page.locator(selector).first().click();
  const snapshot = () =>
    page.evaluate(() => ({
      defs: [...document.querySelectorAll("main [data-concept],main [data-use]")].map(
        (el) => el.innerText,
      ),
      state: [...document.querySelectorAll("main input,main [aria-pressed]")].map((el) => [
        el.id,
        el.value,
        el.getAttribute("aria-pressed"),
      ]),
      ready: document.querySelector("#next").dataset.ready,
      hint: document.querySelector("#activityHint")?.innerText,
      progress: document.querySelector("#step").innerText,
      chapter: document.querySelector("main").dataset.page,
      mark: document.querySelector("#bookmark").getAttribute("aria-pressed"),
    }));
  async function layout(edition, i) {
    const report = await page.evaluate(
      ({ edition, i }) => {
        const el = (s) => document.querySelector(s);
        const rect = (s) => el(s).getBoundingClientRect();
        const check = (v, what) => {
          if (!v) failures.push(what);
        };
        const failures = [];
        check(document.documentElement.scrollWidth <= innerWidth + 1, "horizontal overflow");
        check(el("#proof" + edition).getAttribute("aria-pressed") === "true", "switch");
        check(el("#next") && el("#prev"), "navigation");
        check(document.querySelectorAll(".progress").length === 1, "one progress row");
        check(
          document.querySelectorAll(".progress .bar .now").length === 1 &&
            el(".bar").children[i - 1].classList.contains("now"),
          "current",
        );
        const fields = [
          ...document.querySelectorAll(
            "header button,header #clock,header .progress,header .brand",
          ),
        ].map((x) => x.getBoundingClientRect());
        for (const [n, r] of fields.entries()) {
          check(r.left >= -1 && r.right <= innerWidth + 1, "header clipped " + n);
          for (const other of fields.slice(n + 1))
            check(
              r.right <= other.left + 1 ||
                r.bottom <= other.top + 1 ||
                r.left >= other.right - 1 ||
                r.top >= other.bottom - 1,
              "header overlap " + n,
            );
        }
        if (edition === 71) {
          check(el("footer .progress") && el("footer #next") && !el(".page72"), "7.1 footer");
          check(!el(".translation") && !el(".sideTurn"), "7.1 restored");
          if (i === 1) check(el(".textPage #ratio"), "original control");
        } else {
          check(el("header .progress") && !el("footer"), "7.2 header");
          check(el(".folioTally").textContent === "0" + i + " / 08", "numbering");
          check(el(".translation").textContent.trim().length > 0, "translation");
          if (i === 1) check(el(".visualPage #ratio"), "reflowed control");
          const left = rect(".visualPage h1"),
            translation = rect(".translation");
          check(
            left.bottom <= rect(".visualPage").bottom &&
              translation.right <= rect(".textPage").right,
            "text in bounds",
          );
          check(
            parseFloat(getComputedStyle(el(".translation")).fontWeight) <= 450,
            "light Korean title",
          );
          if (innerWidth > 800) {
            if (i > 1) check(rect("#prev").right <= rect("main").left, "outer left");
            if (i < 8) check(rect("#next").left >= rect("main").right, "outer right");
          }
          if (innerWidth >= 1024) {
            for (const use of document.querySelectorAll("[data-use]"))
              check(use.getBoundingClientRect().bottom + scrollY <= innerHeight + 1, "below fold");
            if (i === 8) check(rect("#next").bottom + scrollY <= innerHeight + 1, "last action");
          }
        }
        return failures;
      },
      { edition, i },
    );
    assert.deepEqual(report, [], [width, height, edition, i, report.join(",")].join(" / "));
  }
  try {
    for (let i = 1; i <= 8; i++) {
      await show(i);
      await layout(72, i);
      if (i === 1) await click("#ratioLess");
      if (i === 6) {
        await page.locator("main").focus();
        await page.keyboard.press("ArrowRight");
        assert(await page.isVisible("#activityHint"));
        assert.equal(await page.locator("main").getAttribute("data-page"), "5");
      } else
        await click(
          [
            "",
            "#posters button",
            "#font2",
            "#switch",
            "#fill",
            "#w900",
            "",
            "#spaceMore",
            "#leading200",
          ][i],
        );
      const a = await snapshot();
      const x = (await page.locator("#proof71").boundingBox()).x;
      await click("#proof71");
      assert(
        Math.abs(x - (await page.locator("#proof71").boundingBox()).x) < 4,
        "Switch drift at " + width,
      );
      await layout(71, i);
      assert.deepEqual(await snapshot(), a);
      await click("#proof72");
      await layout(72, i);
      assert.deepEqual(await snapshot(), a);
      if (i === 6) {
        await click("#glyph1");
        assert(!(await page.isVisible("#activityHint")));
        await click("#proof71");
        await click("#next");
        await page.waitForSelector("main[data-page='6']");
        await layout(71, 7);
        await click("#proof72");
        assert(
          await page
            .locator("header .bar i")
            .nth(5)
            .evaluate((el) => el.classList.contains("on")),
        );
        await page.locator("main").focus();
        await page.keyboard.press("ArrowLeft");
        await page.waitForSelector("main[data-page='5']");
        await page.keyboard.press("ArrowRight");
        await page.waitForSelector("main[data-page='6']");
      }
    }
    await show(5);
    await click("#bookmark");
    const readable = await page.locator("#bookmark").evaluate((el) => {
      const css = getComputedStyle(el);
      return css.backgroundColor !== css.color && css.backgroundColor !== "rgb(255, 255, 255)";
    });
    assert(readable, "Selected bookmark needs contrast");
    await click("#proof71");
    assert.equal(await page.getAttribute("#bookmark", "aria-pressed"), "true");
    await click("#proof72");
    const prev = Number(await page.locator("#weight").inputValue());
    await page.locator("#weight").focus();
    await page.keyboard.press("ArrowLeft");
    assert.equal(Number(await page.locator("#weight").inputValue()), prev - 10);
    await click("#terms");
    await page.keyboard.press("ArrowRight");
    assert(await page.isVisible("dialog[open]"));
    await click("#close");
    await click(".textPage .usageTerm [data-concept]");
    assert(await page.isVisible("main[data-page='4']"));
    assert.equal(
      await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).weight, record),
      prev - 10,
    );
    await page.reload();
    await page.waitForSelector("main[data-page='4']");
    assert.equal(Number(await page.locator("#weight").inputValue()), prev - 10);
    assert.equal(
      await page.evaluate((key) => localStorage.getItem(key), oldKey),
      "old-reader-sentinel",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS",
      width,
      height,
      "same spread, 7.2→7.1→7.2 × 8, layout, controls, hints, key handling, old record intact",
    );
  } finally {
    await page.close();
  }
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    for (let i = 0; i < sizes.length; i += 3)
      await Promise.all(sizes.slice(i, i + 3).map((size) => inspect(b, size)));
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
