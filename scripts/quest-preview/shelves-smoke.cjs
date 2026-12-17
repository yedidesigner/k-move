// Exercise rendered shelf geometry and navigation in the actual offline build.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const url = pathToFileURL(
  process.argv[2] || require("node:path").resolve(__dirname, "../../dist/quest-offline/index.html"),
).href;
const guide = "guide:interaction-forms",
  term = "glossary:call-to-action-cta";
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function exercise(browser, width, height, collection) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width <= 500,
    offline: true,
  });
  const errors = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push("network");
  });
  page.on("requestfailed", (r) => errors.push(r.url().slice(0, 100)));
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 100));
  });
  page.setDefaultTimeout(6500);
  await page.goto(url + (collection ? "?collection" : "?library"));
  const wall = page.locator(".qs-wall");
  await wall.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const measure = await wall.evaluate((el) => {
    const spines = [...el.querySelectorAll("[data-spine]")];
    const boxes = spines.map((b) => b.getBoundingClientRect());
    const tiers = [...el.querySelectorAll("[data-tier]")];
    const aligned = tiers.every((t, i) => {
      const books = [...t.querySelectorAll("[data-spine]")].map((b) => b.getBoundingClientRect());
      const row = tiers[i % 6].querySelector("[data-spine]").getBoundingClientRect();
      return (
        t.getBoundingClientRect().height >= 44 &&
        books.every((b) => b.top === row.top && b.bottom === row.bottom)
      );
    });
    return {
      counts: [...el.querySelectorAll(".qs-case")].map(
        (c) => c.querySelectorAll("[data-spine]").length,
      ),
      tiers: tiers.length,
      ids: new Set(spines.map((b) => b.dataset.spine)).size,
      heights: new Set(boxes.map((b) => b.height)).size,
      aligned,
      visible: boxes.every((b) => b.width > 1 && b.left >= 0 && b.right <= innerWidth),
      bottom: Math.ceil(el.getBoundingClientRect().bottom),
      width: document.documentElement.scrollWidth,
    };
  });
  assert.deepEqual(measure.counts, [135, 137, 138]);
  assert.deepEqual(
    [measure.tiers, measure.ids, measure.heights, measure.aligned, measure.visible, measure.width],
    [18, 410, 1, true, true, width],
  );
  if (height >= 740)
    assert.ok(
      measure.bottom <= height,
      "shelves extend beyond " + height + " at " + width + " (" + measure.bottom + ")",
    );
  const technology = page.locator('[data-tier="B01"]');
  assert.equal(await technology.getAttribute("aria-label"), "B01 바이브 코딩·AI 25권 확대");
  assert.equal(
    await page.locator('[data-tier="B06"]').getAttribute("aria-label"),
    "B06 UX·UI 개념 24권 확대",
  );
  const order = await technology
    .locator("[data-spine]")
    .evaluateAll((books) => books.map((b) => b.dataset.spine));
  const spine = page.locator('[data-spine="' + guide + '"]');
  await spine.click();
  const chosen = page.locator("[data-volume][aria-pressed=true]");
  assert.equal(await chosen.getAttribute("data-volume"), guide);
  assert.equal(await chosen.locator("b").innerText(), "09");
  const checkDetail = async () => {
    const aligned = await page.locator(".qs-track").evaluate((track) => {
      const bounds = track.getBoundingClientRect();
      const rects = [...track.children].map((b) => b.getBoundingClientRect());
      const selected = track.querySelector("[aria-pressed=true]").getBoundingClientRect();
      return (
        rects.every(
          (b) => b.top === rects[0].top && b.bottom === rects[0].bottom && b.width >= 43.9,
        ) &&
        selected.left >= bounds.left &&
        selected.right <= bounds.right &&
        document.documentElement.scrollWidth === innerWidth
      );
    });
    assert.ok(aligned, "zoom geometry at " + width);
  };
  await checkDetail();
  await chosen.press("ArrowRight");
  await button(page, "이전 책").click();
  assert.equal(await chosen.getAttribute("data-volume"), guide);
  const read = () => page.locator(".qs-read").click();
  await read();
  await page.locator('[data-reader="' + guide + '"] .ql-mission').waitFor();
  await button(page, "← 책 고르기").click();
  assert.equal(await chosen.getAttribute("data-volume"), guide);
  await page.locator('[data-volume="' + term + '"]').click();
  await checkDetail();
  assert.equal(await chosen.locator("b").innerText(), "14");
  assert.equal(await page.locator(".qs-info h3").innerText(), "Call-to-action (CTA)");
  assert.equal(await chosen.getAttribute("aria-label"), "Call-to-action (CTA)");
  await read();
  await page.locator('[data-reader="' + term + '"] .ql-mission').waitFor();
  await button(page, "← 책 고르기").click();
  await button(page, "도서 검색").click();
  await page.getByLabel("학습자료 및 용어 검색").fill("질문부터 줄이는 폼 설계");
  assert.equal(await page.locator('[data-guide="interaction-forms"] i').textContent(), "B0209");
  for (const [title, key, row] of [
    ["AI 핵심", "guide:ai-core-terms", '[data-guide="ai-core-terms"]'],
    ["API", "glossary:vibe-api", '[data-term="vibe-api"]'],
  ]) {
    await page.getByLabel("학습자료 및 용어 검색").fill(title);
    assert.ok(order.includes(key));
    assert.equal(
      await page.locator(row + " i").textContent(),
      "B01" + String(order.indexOf(key) + 1).padStart(2, "0"),
    );
  }
  await button(page, "책 고르기").click();
  assert.equal(await chosen.getAttribute("data-volume"), term);
  await button(page, "전체 서가").click();
  await wall.waitFor();
  for (const code of ["A01", "A06", "B01", "B06", "C04", "C05", "C06"]) {
    await page.locator('[data-tier="' + code + '"] .qs-rail').click();
    await checkDetail();
    if (code === "B01")
      assert.deepEqual(
        await page
          .locator("[data-volume]")
          .evaluateAll((books) => books.map((b) => b.dataset.volume)),
        order,
      );
    await page.locator("[data-volume]").last().click();
    await checkDetail();
    await button(page, "전체 서가").click();
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    width,
    height,
    collection ? "owned" : "student",
    "410 equal spines; 18 tiers; 8 zoom rows; B01 vibe and AI, B06 UX/UI, B02 guide, CTA, return, search; no errors",
  );
  await page.close();
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const [w, h, owned] of [
      [320, 568, false],
      [390, 844, false],
      [768, 1024, true],
      [1024, 768, false],
      [1366, 768, false],
      [1440, 900, true],
      [1920, 1080, false],
    ])
      await exercise(browser, w, h, owned);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
