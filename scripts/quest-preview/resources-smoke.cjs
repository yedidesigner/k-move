// Run against the actual offline package. No sign-in, server, fake timer or seeded reward.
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
  const read = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("quest-v2-test:local:student:offline-quest-01") || "null"),
    );
  const title = "질문부터 줄이는 폼 설계",
    id = "interaction-forms",
    key = "guide:" + id;
  const reader = page.locator('[data-reader="' + key + '"]');
  await page.goto(url + "?resources");
  await btn(page, "전체 410").click();
  const search = page.getByLabel("학습자료 및 용어 검색");
  await search.fill("CTA");
  await page.locator("[data-term]").first().waitFor();
  await page.locator("[data-guide]").first().waitFor();
  await search.fill(title);
  await page.locator('[data-guide="' + id + '"]').click();
  await btn(page, "책 목차").click();
  await page.locator("[data-jump=decision]").click();
  const leaf = reader.locator("[data-leaf=decision]");
  await leaf.waitFor();
  assert.ok(!(await page.locator(".ql-mission").first().isVisible()));
  await btn(page, "책 목차").click();
  await page.locator(".qr-toc [data-jump]").last().click();
  await btn(page, "다 읽었어요").click();
  assert.equal(await reader.locator(".ql-mission textarea").count(), 0);
  await reader.locator(".qr-hint").waitFor();
  await btn(page, "책 목차").click();
  await reader.locator("[data-jump=decision]").click();
  const link = reader.locator(".ql-related button").filter({ hasText: /CTA/ }).first();
  await link.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  assert.ok(y > 0);
  await link.click();
  const back = btn(page, "← 읽던 학습자료");
  await back.waitFor();
  const reverse = page
    .locator('[data-reader^="glossary:"] .ql-related button')
    .filter({ hasText: title });
  await reverse.waitFor();
  await page.waitForTimeout(800);
  const before = (await read())?.readingProgress[key]?.activeSeconds || 0;
  await page.waitForTimeout(5500);
  assert.equal((await read())?.readingProgress[key]?.activeSeconds || 0, before);
  await reverse.click();
  await leaf.waitFor();
  assert.ok(Math.abs(y - (await page.evaluate(() => scrollY))) <= 3, "scroll position");
  assert.ok(await leaf.isVisible());
  console.log(
    "PASS search across both types, early guard, related term and reverse link, paused clock, scroll & chapter. Waiting 60 active seconds.",
  );
  await page.waitForFunction(
    (k) =>
      JSON.parse(localStorage.getItem("quest-v2-test:local:student:offline-quest-01") || "null")
        ?.readingProgress[k]?.activeSeconds >= 60,
    key,
    { timeout: 78000 },
  );
  await btn(page, "책 목차").click();
  await reader.locator(".qr-toc [data-jump]").last().click();
  await btn(page, "다 읽었어요").click();
  const text = await reader.locator(".ql-mission blockquote").innerText();
  const input = page.getByLabel("핵심 문장 따라 쓰기 입력");
  assert.equal(await page.locator('[aria-label="모바일 어절 보조 입력"]').count(), 0);
  await input.fill("잘못된 문장");
  assert.ok(await btn(page, "적용 퀴즈 풀기").isDisabled());
  await input.fill(text);
  await btn(page, "책으로 돌아가기").click();
  await link.click();
  await back.click();
  await btn(page, "다 읽었어요").click();
  assert.equal(await input.inputValue(), text);
  await btn(page, "적용 퀴즈 풀기").click();
  const submit = btn(page, "정답 확인하고 보상 받기");
  await page
    .getByRole("radio", { name: /^(?!이름·이메일)/ })
    .first()
    .check();
  await submit.click();
  assert.equal((await read()).pointsBalance, 1500);
  await btn(page, "관련 부분 다시 보기 (읽기·따라 쓰기 유지)").click();
  await reader.locator(".qr-stage").waitFor();
  await btn(page, "다 읽었어요").click();
  await page.getByRole("radio", { name: /이름·이메일/ }).check();
  await submit.click();
  await page.getByText(/\+30P · 책 1권/).waitFor();
  const earned = await read();
  assert.deepEqual(
    [earned.books.length, earned.pointsBalance, earned.books[0].contentKey],
    [1, 1530, id],
  );
  console.log("PASS 60s, typing draft, wrong and correct answer, one book and +30P.");
  await btn(page, "내 책장에서 확인하기").click();
  await page.locator(".book-slot").filter({ hasText: title }).click();
  await btn(page, "원문 복습하기").click();
  await page.getByText(/소장 중 · 자유 복습/).waitFor();
  assert.equal(await btn(page, "따라 쓰기").count(), 0);
  await btn(page, "책 목차").click();
  await page.locator("[data-jump=opening]").click();
  const teacher = await context.newPage();
  await teacher.goto(url + "?resources&teacher");
  await teacher.getByText("강사 · 학습자료 수정 테스트", { exact: true }).click();
  const choose = teacher.getByLabel("편집할 학습자료");
  await choose.selectOption(id);
  const field = (label) => teacher.getByLabel(label, { exact: true });
  await field("학습자료 제목").fill("QA 수정 폼 설계");
  await teacher.getByLabel("학습자료 분류").selectOption({ index: 1 });
  await btn(teacher, "공개 저장").click();
  await reader.getByText("QA 수정 폼 설계").first().waitFor();
  await btn(page, "내 책장").click();
  await page.locator(".book-slot").filter({ hasText: "QA 수정 폼 설계" }).click();
  await btn(teacher, "비공개 전환").click();
  await page.getByText(/원문 접근이 제한/).waitFor();
  assert.equal(await btn(page, "원문 복습하기").count(), 0);
  assert.equal(await page.getByText(/QA 수정 폼 설계/).count(), 0);
  await btn(teacher, "다시 공개").click();
  await btn(page, "원문 복습하기").click();
  await reader.getByText("QA 수정 폼 설계").first().waitFor();
  await page.reload();
  await page.locator(".ql-head").waitFor();
  assert.deepEqual(await read(), earned);
  await choose.selectOption("");
  for (const label of [
    "학습자료 제목",
    "핵심 요약",
    "학습자료 소개",
    "첫 단락 본문",
    "설계 상황",
    "선택한 방법",
    "선택 이유",
    "실습 내용",
    "결과물",
  ])
    await field(label).fill("신규 QA " + label);
  await btn(teacher, "공개 저장").click();
  await btn(page, "학습자료 31").click();
  await search.fill("신규 QA");
  await page.locator("[data-guide]").filter({ hasText: "신규 QA 학습자료 제목" }).click();
  await btn(page, "책 목차").click();
  await page.locator("[data-jump=section-1]").click();
  await page.getByText("신규 QA 첫 단락 본문").first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS shelf review, rename, hide & republish, exact snapshot, addition, no network/errors.",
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
