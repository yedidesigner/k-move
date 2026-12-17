// Check the built offline reader in Chromium with real storage, touch and keyboard events.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const url = pathToFileURL(
  process.argv[2] || require("node:path").resolve(__dirname, "../../dist/quest-offline/index.html"),
).href;
async function exercise(browser) {
  const p = await browser.newPage({
    viewport: { width: 1366, height: 840 },
    offline: true,
    hasTouch: true,
  });
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 120));
  });
  p.on("requestfailed", (r) => errors.push(r.url().slice(0, 120)));
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const pageIds = async (...ids) => {
    await p.locator('[data-leaf="' + ids[0] + '"]:not([hidden])').waitFor();
    const visible = p.locator(".qr-paper:not([hidden])");
    assert.deepEqual(await visible.evaluateAll((ps) => ps.map((p) => p.dataset.leaf)), ids);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  };
  const guide = "guide:interaction-forms";
  const open = async (student, started = false) => {
    await p.goto(url + "?library&student=" + student);
    await p.locator('[data-spine="' + guide + '"]').click();
    const read = p.locator(".qs-read");
    assert.equal((await read.innerText()).includes("이어서"), started);
    await read.click();
  };
  await open(1);
  await pageIds("opening", "section-1");
  assert.ok(await btn("이전 쪽").isDisabled());
  await p.locator(".qr-volume").focus();
  await p.keyboard.press("ArrowRight");
  await pageIds("section-2", "section-3");
  await btn("4쪽 책갈피 꽂기").click();
  await btn("4쪽 책갈피 빼기").waitFor();
  await btn("큰 글씨").click();
  await pageIds("section-3");
  assert.ok(
    await p
      .locator("[data-leaf=section-3] p")
      .first()
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize) >= 20),
  );
  await btn("큰 글씨").click();
  await pageIds("section-2", "section-3");
  await btn("책 목차").click();
  await p.keyboard.press("Escape");
  assert.ok(!(await p.locator(".qr-toc").isVisible()));
  await btn("책 목차").click();
  await p.locator("[data-jump=exercise]").click();
  await pageIds("exercise");
  assert.ok(await btn("다음 쪽").isDisabled());
  await p.locator(".qr-volume").focus();
  await p.keyboard.press("ArrowLeft");
  await pageIds("visual", "decision");
  console.log("PASS desktop spreads, arrows, endpoints, ribbon, large print, TOC & Escape");
  await p.setViewportSize({ width: 390, height: 844 });
  await pageIds("visual");
  await p.reload();
  await p.locator('[data-spine="' + guide + '"]').click();
  assert.match(await p.locator(".qs-read").innerText(), /이어서/);
  await p.locator(".qs-read").click();
  await pageIds("visual");
  await btn("책 목차").click();
  await p.locator(".qr-return").click();
  await pageIds("section-3");
  assert.equal(await btn("4쪽 책갈피 빼기").getAttribute("aria-pressed"), "true");
  await p.emulateMedia({ reducedMotion: "reduce" });
  const cdp = await p.context().newCDPSession(p);
  const swipe = async (x, toX) => {
    await p.locator(".qr-volume").evaluate((el) => el.scrollIntoView({ block: "start" }));
    for (let n = 0; n <= 8; n++)
      await cdp.send("Input.dispatchTouchEvent", {
        type: n ? "touchMove" : "touchStart",
        touchPoints: [{ x: x + ((toX - x) * n) / 8, y: 145 }],
      });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await swipe(296, 80);
  await pageIds("section-4");
  assert.equal(
    await p.locator(".qr-paper:not([hidden])").evaluate((el) => el.getAnimations().length),
    0,
  );
  await swipe(82, 300);
  await pageIds("section-3");
  await btn("4쪽 책갈피 빼기").click();
  await btn("책 목차").click();
  assert.equal(await p.locator(".qr-return").count(), 0);
  await p.locator("[data-jump=decision]").click();
  await pageIds("decision");
  await p.locator(".qr-paper:not([hidden]) .qr-ribbon").click();
  await btn("학습 미션").click();
  assert.ok(await p.locator(".ql-mission").evaluate((e) => e.matches(":focus")));
  console.log(
    "PASS auto-resume, bookmark jump/remove, phone swipes, reduced motion, mission focus",
  );
  await p.setViewportSize({ width: 320, height: 568 });
  await open(2);
  await pageIds("opening");
  assert.equal(await p.locator(".qr-return").count(), 0);
  await open(1, true);
  await pageIds("decision");
  assert.equal(await p.locator(".qr-return").count(), 1);
  await btn("← 책 고르기").click();
  await p.locator('[data-volume="glossary:call-to-action-cta"]').click();
  await p.locator(".qs-read").click();
  await pageIds("opening");
  assert.equal(await p.locator(".qr-return").count(), 0);
  await btn("다음 쪽").click();
  await pageIds("structure");
  await btn("2쪽 책갈피 꽂기").click();
  await btn("다음 쪽").click();
  await pageIds("example");
  await open(1, true);
  await pageIds("decision");
  await p.locator(".qr-paper:not([hidden]) [aria-pressed=true]").first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS profile & publication isolation, 320px, no external requests, errors or network",
  );
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    await exercise(browser);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
