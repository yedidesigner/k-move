const seventh = process.env.A06_EDITION === "7";
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = require("node:url").pathToFileURL(
  require("node:path").resolve(
    __dirname,
    seventh ? "../../dist/quest-type-r7/index.html" : "../../dist/quest-type/index.html",
  ),
).href;
async function run(b, width, height, reduced = false) {
  const touch = width < 600;
  const p = await b.newPage({
    offline: true,
    viewport: { width, height },
    isMobile: touch,
    hasTouch: touch,
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (/^http/.test(r.url())) errors.push(r.url());
  });
  await p.goto(url);
  await p.evaluate(() => document.fonts.ready);
  const shot = async (id) => {
    if (process.env.SHOTS && !reduced) await p.screenshot({ path: `/tmp/r43-${width}-${id}.png` });
  };
  const current = async (n) => {
    assert.equal(await p.getAttribute("main", "data-page"), String(n));
    assert.equal(await p.locator("section").count(), 2);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  };
  const clean = () => p.locator("[data-paper]").waitFor({ state: "detached" });
  const click = (selector) => (touch ? p.tap(selector) : p.click(selector));
  const right = ".qr-next",
    left = ".qr-prev";
  const grab = async (side, delta, dy = 0) => {
    const tip = p.locator(side);
    await tip.scrollIntoViewIfNeeded();
    const r = await tip.boundingBox();
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + delta, y + dy, { steps: 6 });
  };
  await current(0);
  assert.equal(await p.locator(left).count(), 0);
  await click(right);
  await current(0);
  assert.equal(await p.locator("#posters.guided").count(), 1);
  assert.equal(await p.locator("[data-paper]").count(), 0);
  await click("[data-opt='0']");
  await click(right);
  await current(1);
  await clean();
  await click(left);
  await current(0);
  await clean();
  await click("#menu");
  await click("#j2");
  await current(2);
  await shot("ready");
  if (touch) {
    const c = await p.context().newCDPSession(p);
    const tip = p.locator(right);
    await tip.scrollIntoViewIfNeeded();
    const r = await tip.boundingBox();
    const send = (type, d) =>
      c.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: d == null ? [] : [{ x: r.x + 28 - d, y: r.y + 28 }],
      });
    await send("touchStart", 0);
    await send("touchMove", 72);
    await send("touchEnd");
    await current(3);
  } else {
    for (const [dx, dy, esc] of [
      [-22, 0, false],
      [25, 0, false],
      [-110, 0, true],
      [0, -50, false],
    ]) {
      await grab(right, dx, dy);
      if (esc) await p.keyboard.press("Escape");
      await p.mouse.up();
      await clean();
      await current(2);
    }
    await grab(right, -Math.round(width * 0.28));
    assert.equal(
      await p.locator("[data-paper='lift'][inert][aria-hidden='true']").count(),
      reduced ? 0 : 1,
    );
    await current(2);
    await shot("lift");
    await p.mouse.up();
    await current(3);
  }
  await clean();
  await click(right);
  await current(3);
  assert.equal(await p.locator("#fill.guided").count(), 1);
  await p.press(left, "Enter");
  await current(2);
  await clean();
  await p.press(right, "Space");
  await current(3);
  await clean();
  if (!touch) {
    await grab(left, 124);
    await p.mouse.up();
    await current(2);
    await clean();
    await p.click("#next");
    await current(3);
    await clean();
  }
  await click("#menu");
  await click("#j5");
  await current(5);
  if (!touch) {
    await grab(right, -140);
    await p.mouse.up();
    await current(5);
    assert.equal(await p.locator("#glyphs.guided").count(), 1);
  }
  await click(right);
  await current(5);
  assert.equal(await p.locator("#glyphs.guided").count(), 1);
  await click("#glyph0");
  await click(right);
  assert.match(await p.innerText("#activityHint"), /다시/);
  await click("#glyph1");
  await click(right);
  await current(6);
  await clean();
  await click("#spaceLess");
  await click(right);
  await current(7);
  await clean();
  await click(right);
  assert.equal(await p.locator("#leading[aria-describedby=activityHint]").count(), 1);
  await click("#leading200");
  await click(right);
  assert.equal(await p.locator("#unread.guided").count(), 1);
  await current(7);
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    width,
    height,
    touch ? "touch tap + swipe" : "mouse click + drag + cancellation",
    reduced ? "reduced" : "motion",
    "keyboard, hints, progress gates, no remote calls",
  );
  await p.close();
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    await Promise.all([
      run(b, 1366, 768),
      run(b, 1280, 650, true),
      run(b, 820, 800),
      run(b, 390, 844),
      run(b, 320, 680, true),
    ]);
  } finally {
    await b.close();
  }
})();
