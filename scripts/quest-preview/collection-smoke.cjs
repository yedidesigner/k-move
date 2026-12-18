// Exercise all 15 profile selectors and the isolated 410-book fixture in a fresh browser.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
const { resolve } = require("node:path");
const url = pathToFileURL(
  process.argv[2] || resolve(__dirname, "../../dist/quest-offline/index.html"),
).href;
const btn = (page, name) => page.getByRole("button", { name, exact: true });
async function exercise(browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    offline: true,
  });
  context.setDefaultTimeout(7000);
  const errors = [];
  context.on("page", (page) => {
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("requestfailed", (r) => errors.push(r.url().slice(0, 120)));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push("network");
    });
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 135));
    });
  });
  const page = await context.newPage();
  await page.goto(url + "?resources");
  for (let n = 1; n <= 15; n++) {
    const id = String(n).padStart(2, "0");
    if (n > 1) {
      await Promise.all([
        page.waitForURL("**/*student=" + id),
        page.getByLabel("가상 학생 선택").selectOption(id),
      ]);
    }
    await page
      .locator(".ql-head")
      .getByText(/410권 중 0권 소장/)
      .waitFor();
    assert.equal(await page.getByLabel("가상 학생 선택").inputValue(), id);
    assert.equal(await page.locator(".qa-editor").count(), 0);
  }
  await page.getByText("410권 소장 체험", { exact: true }).click();
  await page
    .locator(".ql-head")
    .getByText(/410권 중 410권 소장/)
    .waitFor();
  const read = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("quest-v2-test:local:student:offline-collection-07")),
    );
  const before = await read();
  assert.equal(before.pointsBalance, 6200);
  await btn(page, "도서 검색").click();
  assert.equal(await page.locator(".ql-breakdown progress").getAttribute("value"), "410");
  await page.getByLabel("학습 상태").selectOption("owned");
  const last = before.books.at(-1);
  await page.getByLabel("학습자료 및 용어 검색").fill(last.title.split(" (")[0]);
  await page.locator('[data-term="' + last.contentKey + '"]').click();
  await btn(page, "책 목차").click();
  await page.locator(".qr-toc [data-jump]").last().click();
  await btn(page, "복습 완료").click();
  assert.equal(await page.locator(".ql-mission textarea").count(), 0);
  await btn(page, "내 책장에서 확인하기").click();
  const shelf = page.locator('.bookshelf-grid[aria-label^="14번"]');
  await shelf.waitFor();
  assert.equal(await shelf.locator("button.book-slot").count(), 20);
  assert.equal(await shelf.locator(".empty").count(), 10);
  await shelf.getByText("#410", { exact: true }).click();
  await btn(page, "원문 복습하기").click();
  await page.getByText(/소장 중 · 자유 복습/).waitFor();
  await page.reload();
  await page
    .locator(".ql-head")
    .getByText(/410권 중 410권 소장/)
    .waitFor();
  assert.deepEqual(await read(), before);
  await page.getByText("학생 체험으로 돌아가기", { exact: true }).click();
  await page.getByText("학습자료 바로가기", { exact: true }).click();
  await page
    .locator(".ql-head")
    .getByText(/410권 중 0권 소장/)
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS 15 profile switches, 410/410, shelf 14 with 20 books, #410 review, unchanged balances & isolation",
  );
  await context.close();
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
