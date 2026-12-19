const seventh = process.env.A06_EDITION === "7";
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const file = path.resolve(
  __dirname,
  seventh ? "../../dist/quest-type-r7/index.html" : "../../dist/quest-type/index.html",
);
const url = "https://a06.test/";
async function test(b, width, height) {
  const mobile = width < 600;
  const p = await b.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
  const errors = [];
  p.setDefaultTimeout(5500);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*", (route) => {
    if (route.request().url().split("#")[0] !== url) {
      errors.push(route.request().url());
      return route.abort();
    }
    return route.fulfill({ path: file, contentType: "text/html" });
  });
  const tap = (selector) => (mobile ? p.tap(selector) : p.click(selector));
  const page = () => p.locator("main").getAttribute("data-page");
  const shot = async (name) => {
    if (process.env.SHOTS) await p.screenshot({ path: `/tmp/r42-${width}-${name}.png` });
  };
  const locate = async (selector) => {
    await tap("#next");
    assert.equal(await p.locator(".guided").count(), 1);
    await p.waitForFunction((selector) => {
      const a = document.querySelector(selector).getBoundingClientRect(),
        z = document.querySelector("#activityHint").getBoundingClientRect();
      return (
        a.top >= 0 &&
        z.bottom <= innerHeight &&
        document.documentElement.scrollWidth <= innerWidth + 1
      );
    }, selector);
  };
  await p.goto(url + "#page-11");
  assert.equal(p.url(), url);
  assert.equal(await page(), "5");
  await p.evaluate(() => document.fonts.ready);
  await locate("#glyphs");
  await shot("before");
  await tap("#glyph0");
  await locate("#glyphs");
  assert.equal(await page(), "5");
  await shot("retry");
  await tap("#glyph1");
  assert.equal(await p.locator(".guided,#activityHint").count(), 0);
  await tap("#next");
  assert.equal(await page(), "6");
  await p.reload();
  assert.equal(await page(), "6");
  await locate("#space");
  await tap("#spaceLess");
  await tap("#next");
  await locate("#leading");
  await tap("#leading200");
  await locate("#unread");
  assert.match(await p.textContent("#unread"), /시각적 위계/);
  await tap("#unread");
  assert.equal(await page(), "0");
  await locate("#posters");
  await shot("posters");
  await tap("#posters .plate:last-child");
  await tap("#next");
  await locate("#faces");
  await tap("#font2");
  await tap("#next");
  await tap("#next");
  await locate("#fill");
  await tap("#fill");
  await tap("#next");
  await locate("#weight");
  await tap("#w700");
  await tap("#next");
  assert.equal(await page(), "5");
  assert.equal(await p.getAttribute("#next", "data-ready"), "true");
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    width,
    mobile ? "touch" : "mouse",
    "HTTPS fixture, direct reader link, no reveal, A/B, motion, reload, returning to missing spreads and saved activities",
  );
  await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    await Promise.all(
      [
        [390, 844],
        [320, 568],
        [1366, 768],
      ].map(([w, h]) => test(b, w, h)),
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
