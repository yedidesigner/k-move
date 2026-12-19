const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = require("node:url").pathToFileURL(
  require("node:path").resolve(__dirname, "../../dist/curriculum/QUEST_STEP14_Student_R2.html"),
).href;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const width of [320, 390, 820, 1366]) {
      const page = await b.newPage({ offline: true, viewport: { width, height: 850 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (r) => {
        if (r.url() !== url) errors.push("network");
      });
      await page.goto(url);
      for (const i of [0, 1]) {
        await page.locator("nav button").nth(i).click();
        const panel = page.locator("article:visible");
        assert.equal(await panel.count(), 1);
        assert.equal(await panel.locator("details[open]").count(), 0);
        await panel.locator("summary").evaluateAll((items) => items.forEach((x) => x.click()));
        assert.match(await panel.innerText(), i === 0 ? /Laws of UX/ : /W3C/);
        assert.doesNotMatch(await panel.innerText(), /PDF|\d+\s*(쪽|페이지)|보강 후보/);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      }
      assert.deepEqual(errors, []);
      console.log("PASS student sample", width);
      await page.close();
    }
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
