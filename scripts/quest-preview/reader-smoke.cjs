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
  const guide = "glossary:grid-of-cards-layout";
  const stage = p.locator(".qr-volume > .qr-stage");
  const film = p.locator(".qr-film .qr-moving");
  const open = async (student, started = false, id = guide) => {
    await p.goto(url + "?library&student=" + student);
    await p.locator('[data-spine="' + id + '"]').click();
    const read = p.locator(".qs-read");
    assert.equal((await read.innerText()).includes("이어서"), started);
    await read.click();
    await stage.waitFor();
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(300);
  };
  async function sheet(number, count) {
    await stage.locator('[data-sheet="' + number + '"]').waitFor();
    assert.equal(await stage.locator("[data-sheet]").count(), count);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  async function settled() {
    await film.waitFor({ state: "detached" });
    assert.equal(await p.locator(".qr-film > *").count(), 0);
  }
  const stack = () =>
    p.locator(".qr-volume").evaluate((e) => e.style.getPropertyValue("--left-stack"));
  const jump = async (key) => {
    await btn("책 목차").click();
    await p.locator('[data-jump="' + key + '"]').click();
    await settled();
  };
  await open(1);
  await sheet(1, 2);
  assert.ok(await btn("이전 쪽").isDisabled());
  assert.equal(await p.locator(".qr-arrow").count(), 2);
  assert.equal(await p.locator(".qr-finish").count(), 0);
  assert.ok(!(await p.locator(".ql-mission").isVisible()));
  const size = await stage.boundingBox(),
    start = await stack();
  const owl = await stage.locator(".qr-emblem span").boundingBox();
  assert.ok(Math.abs(owl.width - 58 * 0.7) < 1 && Math.abs(owl.height - 64 * 0.7) < 1);
  await btn("도해 확대").click();
  await btn("확대 화면 닫기").waitFor();
  await p.keyboard.press("ArrowRight");
  await sheet(1, 2);
  await p.keyboard.press("Escape");
  await stage.locator(".qr-corner.qr-next").click();
  await film.waitFor({ state: "attached" });
  await sheet(3, 2);
  await settled();
  assert.notEqual(await stack(), start);
  assert.equal((await stage.boundingBox()).height, size.height);
  await btn("예시 확대").click();
  await btn("확대 화면 닫기").click();
  await p.locator(".qr-volume").focus();
  await p.keyboard.press("ArrowLeft");
  await sheet(1, 2);
  await settled();
  const drag = async (delta) => {
    const corner = stage.locator(".qr-corner.qr-next");
    await corner.scrollIntoViewIfNeeded();
    const { x, y } = await corner.boundingBox();
    await p.mouse.move(x + 26, y + 22);
    await p.mouse.down();
    await p.mouse.move(x + 26 - delta, y + 14, { steps: 8 });
    assert.match(await film.evaluate((el) => el.style.transform), /rotateY/);
    await p.mouse.up();
    await settled();
  };
  await drag(24);
  await sheet(1, 2);
  await drag(220);
  await sheet(3, 2);
  await btn("4쪽 책갈피 꽂기").click();
  await btn("4쪽 책갈피 빼기").waitFor();
  await btn("큰 글씨").click();
  assert.equal(await stage.locator("[data-sheet]").count(), 1);
  assert.ok(
    await stage
      .locator("[data-leaf=opening] p")
      .first()
      .evaluate((e) => parseFloat(getComputedStyle(e).fontSize) >= 20),
  );
  await btn("큰 글씨").click();
  await sheet(4, 2);
  await btn("책 목차").click();
  await p.keyboard.press("Escape");
  assert.ok(!(await p.locator(".qr-toc").isVisible()));
  await jump("opening");
  console.log(
    "PASS book size, owl, film, corner drag/cancel, thickness, modal, keyboard, large print",
  );
  await p.setViewportSize({ width: 390, height: 844 });
  await p.emulateMedia({ reducedMotion: "reduce" });
  await sheet(1, 1);
  await btn("책 목차").click();
  await p.locator(".qr-return").click();
  await stage.locator("[data-leaf=example]:not([inert])").waitFor();
  const marked = await stage.locator("[data-sheet]").getAttribute("data-sheet");
  await open(1, true);
  await sheet(marked, 1);
  assert.equal(await stage.locator(".qr-ribbon").getAttribute("aria-pressed"), "true");
  const cdp = await p.context().newCDPSession(p);
  const swipe = async (x, toX) => {
    await stage.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await p.waitForTimeout(400);
    const rect = await stage.boundingBox();
    const touchY = Math.max(48, rect.y + rect.height / 2);
    for (let n = 0; n <= 8; n++)
      await cdp.send("Input.dispatchTouchEvent", {
        type: n ? "touchMove" : "touchStart",
        touchPoints: [{ x: x + ((toX - x) * n) / 8, y: touchY }],
      });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await swipe(296, 80);
  await sheet(Number(marked) + 1, 1);
  assert.equal(await film.count(), 0);
  await swipe(82, 300);
  await sheet(marked, 1);
  await stage.locator(".qr-ribbon").click();
  assert.equal(await p.locator(".qr-return").count(), 0);
  await jump("reasoning");
  await stage.locator(".qr-ribbon").click();
  console.log(
    "PASS saved offset, profile reload, bookmark jump/remove, phone swipes, reduced motion",
  );
  await p.setViewportSize({ width: 320, height: 568 });
  await open(2);
  await sheet(1, 1);
  assert.equal(await p.locator(".qr-return").count(), 0);
  await open(1, true);
  await stage.locator("[data-leaf=reasoning]:not([inert])").waitFor();
  assert.equal(await p.locator(".qr-return").count(), 1);
  await open(1, false, "glossary:call-to-action-cta");
  await sheet(1, 1);
  assert.equal(await p.locator(".qr-return").count(), 0);
  await btn("다음 쪽").click();
  await sheet(2, 1);
  await btn("2쪽 책갈피 꽂기").click();
  await open(1, true);
  await stage.locator("[data-leaf=reasoning]:not([inert])").waitFor();
  await stage.locator("[aria-pressed=true]").first().waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS profile & publication isolation, 320px, no external requests or errors");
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
