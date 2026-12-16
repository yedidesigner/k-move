// Run after build.mjs, with Playwright and Chromium available in the test environment.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { resolve } = require("node:path");
const path = process.argv[2] || resolve(__dirname, "../../dist/quest-offline/index.html");

async function check(browser, width, height) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: width < 600,
    offline: true,
  });
  const p = await context.newPage();
  p.setDefaultTimeout(6500);
  const err = [];
  p.on("pageerror", (e) => err.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") err.push(m.text().slice(0, 155));
  });
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) err.push(r.url());
  });
  p.on("requestfailed", (r) => err.push(r.url()));
  const go = async () => {
    await p.goto(pathToFileURL(path).href);
    await p.locator(".quest-screen").waitFor();
  };
  const btn = (s) => p.getByRole("button", { name: s, exact: true });
  const view = () => p.locator(".diorama-viewport");
  const state = () =>
    p.evaluate(() =>
      JSON.parse(localStorage.getItem("quest-v2-test:local:student:offline-quest-01")),
    );
  await go();
  const screen = () => p.locator(".quest-screen").innerText();
  const click = async (loc) => (width < 600 ? loc.tap() : loc.click());
  assert.ok((await screen()).includes("1500P"));
  await click(btn("SHOP").first());
  await click(p.getByRole("button", { name: /초록 화분/ }));
  await click(btn("80P로 구매"));
  await p.waitForTimeout(250);
  assert.equal((await state()).pointsBalance, 1420);
  await go();
  assert.ok((await screen()).includes("1420P"));
  await click(btn("꾸미기"));
  await click(p.getByRole("button", { name: /초록 화분/ }));
  assert.equal(await p.locator("[data-tile]").count(), 64);
  await click(p.locator('[data-tile="3,6"]'));
  await click(btn("저장"));
  await p.waitForTimeout(250);
  await go();
  const saved = await state();
  const plant = saved.layouts.my_room.placements.find((item) => item.itemId === "shop-plant");
  assert.deepEqual([plant.x, plant.y], [3, 6]);
  await p
    .getByRole("button", { name: /5단 원목 책장/ })
    .first()
    .click();
  await click(btn("닫기"));
  await view().scrollIntoViewIfNeeded();
  const r = await view().boundingBox();
  const x = r.x + r.width * 0.5,
    y = r.y + (r.height * (261 + 13 * 21.25)) / 640;
  if (width < 600) await p.touchscreen.tap(x, y);
  else await p.mouse.click(x, y);
  await p.waitForTimeout(1350);
  const avatar = p.locator("button.iso-character");
  assert.equal(await avatar.getAttribute("data-cell"), "6,6");
  await view().focus();
  await view().press("ArrowDown");
  await p.waitForTimeout(300);
  assert.equal(await avatar.getAttribute("data-cell"), "7,6");
  console.log("walk, purchase, save, restore, shelf and keyboard OK", width);
  await click(btn("마을"));
  await p
    .getByText(/집 15채/)
    .first()
    .waitFor();
  await click(btn("지붕 색상"));
  await p.locator(".modal").first().waitFor();
  await click(btn("닫기"));
  await p.getByText("강사 체험으로 전환").click();
  await view().waitFor();
  assert.ok((await screen()).includes("1500P"));
  await p.getByText("학생 체험으로 전환").click();
  await view().waitFor();
  assert.ok((await screen()).includes("1420P"));
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  for (const i of [1, 2]) {
    await click(btn("프로젝트"));
    await click(p.getByRole("button", { name: /내 일정 기록|기록하기/ }).first());
    const form = p.locator("form.editor");
    assert.equal(await form.locator("select option:checked").last().innerText(), "개인 포트폴리오");
    await form.locator("input[type=number]").fill("55");
    await form.locator("textarea").fill("테스트 포트폴리오 기록 " + i);
    await form.locator("input[type=url]").fill("https://example.invalid/sample");
    await click(btn("기록 저장"));
    await form.waitFor({ state: "hidden" });
    assert.equal((await state()).pointsBalance, 1520);
    await go();
  }
  await click(btn("활동 기록"));
  await p.getByText("테스트 포트폴리오 기록 2", { exact: true }).first().waitFor();
  await p.getByText("91권 서재 체험").click();
  await btn("나만의 서재").click();
  await btn("책장 보기 (91권)").click();
  await btn("다음 서가").click();
  assert.ok((await screen()).includes("체험 도서 #91"));
  await click(btn("닫기"));
  for (const level of [2, 3, 1]) {
    await btn("Lv." + level).click();
    await p
      .locator(".hud-chip-badge")
      .filter({ hasText: "Lv." + level })
      .first()
      .waitFor();
    assert.ok((await screen()).includes("91권"));
  }
  await p.getByText("학생 체험으로 돌아가기").click();
  await view().waitFor();
  assert.ok((await screen()).includes("1520P"));
  assert.deepEqual(err, []);
  console.log(
    "PASS",
    width,
    height,
    "role isolation, 55% log twice, 91 books, pet levels, no network or page errors",
  );
  await context.close();
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const [w, h] of [
      [320, 568],
      [390, 844],
      [1280, 940],
      [1920, 1080],
    ])
      await check(browser, w, h);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
