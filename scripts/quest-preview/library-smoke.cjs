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
  await page.goto(url);
  await btn(page, "마을").click();
  await btn(page, "도서관").click();
  const heading = page.locator(".ql-head");
  await heading.getByText(/0권 소장/).waitFor();
  assert.equal(await page.locator(".qa-editor").count(), 0);
  await btn(page, "도서 검색").click();
  await page.getByLabel("자료 유형").selectOption("practice");
  await page.getByLabel("용어 검색").fill("씨 티 에이");
  const target = page.locator(".ql-results button").filter({ hasText: "Call-to-action" }).first();
  const key = await target.getAttribute("data-term");
  await target.click();
  await btn(page, "책 목차").click();
  await page.locator("[data-jump=structure]").click();
  await page
    .locator("[data-leaf=structure] img")
    .first()
    .evaluate((img) => img.decode());
  for (const leaf of ["example", "reasoning"]) {
    await btn(page, "책 목차").click();
    await page.locator("[data-jump=" + leaf + "]").click();
    await page.locator('[data-leaf="' + leaf + '"]').waitFor();
  }
  await btn(page, "책 목차").click();
  await page.locator("[data-jump=opening]").click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(!(await page.locator(".ql-mission").first().isVisible()));
  await btn(page, "책 목차").click();
  await page.locator(".qr-toc [data-jump]").last().click();
  await btn(page, "다 읽었어요").click();
  assert.equal(await page.locator(".ql-mission textarea").count(), 0);
  await page.locator(".qr-hint").filter({ hasText: "적용 예시를 비교" }).waitFor();
  console.log(
    "PASS village, term search, original lesson, reading guard. Waiting for 25 active seconds.",
  );
  await page.waitForFunction(
    (k) =>
      JSON.parse(localStorage.getItem("quest-v2-test:local:student:offline-quest-01") || "null")
        ?.readingProgress["glossary:" + k]?.activeSeconds >= 25,
    key,
    { timeout: 37000 },
  );

  await btn(page, "다 읽었어요").click();
  const text = await page.locator(".ql-mission blockquote").innerText();
  const input = page.getByLabel("핵심 문장 따라 쓰기 입력");
  assert.equal(await page.locator('[aria-label="모바일 어절 보조 입력"]').count(), 0);
  await input.fill("잘못 쓴 문장");
  assert.ok(await btn(page, "적용 퀴즈 풀기").isDisabled());
  await input.fill(text);
  await btn(page, "적용 퀴즈 풀기").click();
  const submit = btn(page, "정답 확인하고 보상 받기");
  await page
    .getByRole("radio", { name: /^(?!Call-to-action)/i })
    .first()
    .check();
  await submit.click();
  await page.locator(".ql-mission [role=status]").waitFor();
  assert.equal((await read()).pointsBalance, 1500);
  await page.getByRole("radio", { name: /Call-to-action/i }).check();
  await submit.click();
  await page.getByText(/\+10P · 책 1권/).waitFor();
  const earned = await read();
  assert.deepEqual(
    [earned.books.length, earned.pointsBalance, earned.books[0].contentKey],
    [1, 1510, key],
  );
  await btn(page, "내 책장에서 확인하기").click();
  await page.locator(".book-slot").filter({ hasText: "Call-to-action" }).click();
  await btn(page, "원문 복습하기").click();
  await page.getByText(/소장 중 · 자유 복습/).waitFor();
  assert.equal(await btn(page, "따라 쓰기").count(), 0);
  await btn(page, "← 목록").click();
  await btn(page, "도서 검색").click();
  await page.getByLabel("학습 상태").selectOption("owned");
  assert.equal(await page.locator(".ql-results button").count(), 1);
  await page.locator(".ql-results button").click();
  console.log("PASS wrong answer, correct answer, one book, +10P, review and owned filter.");
  await btn(page, "책 목차").click();
  await page.locator("[data-jump=opening]").click();
  const teacher = await context.newPage();
  await teacher.goto(url + "?teacher&library");
  await teacher.getByText("강사 · 용어집 수정 테스트", { exact: true }).click();
  await teacher.getByLabel("편집할 용어").selectOption(key);
  await teacher.getByLabel("영어 이름").fill("CTA revision");
  await teacher.getByLabel("용어 분류").selectOption("ai-knowledge");
  await btn(teacher, "공개 저장").click();
  await page.locator(".ql-lesson h2").filter({ hasText: "CTA revision" }).first().waitFor();
  await btn(page, "내 책장").click();
  await page.locator(".book-slot").filter({ hasText: "CTA revision" }).click();
  await page.getByText(/분류: AI 핵심 개념/).waitFor();
  await btn(teacher, "비공개 전환").click();
  await page.getByText(/원문 접근이 제한/).waitFor();
  assert.equal(await btn(page, "원문 복습하기").count(), 0);
  assert.equal(await page.getByText(/CTA revision/).count(), 0);
  await btn(teacher, "다시 공개").click();
  await btn(page, "원문 복습하기").click();
  await page.locator(".ql-lesson h2").filter({ hasText: "CTA revision" }).waitFor();
  await page.reload();
  await page.locator(".quest-screen").waitFor();
  const after = await read();
  assert.deepEqual(after, earned);
  await teacher.getByLabel("편집할 용어").selectOption("");
  await teacher.getByLabel("영어 이름").fill("QA publication");
  await teacher.getByLabel("한국어 뜻").fill("가상 공개 항목");
  await teacher
    .getByLabel("설명", { exact: true })
    .fill("오프라인 동기화 테스트를 위한 항목입니다.");
  await teacher
    .getByLabel("적용 예시")
    .fill("강사가 수정한 발행본을 같은 브라우저에서 확인합니다.");
  await btn(teacher, "공개 저장").click();
  await page.getByLabel("가상 학생 선택").selectOption("15");
  await page
    .locator(".ql-head")
    .getByText(/0권 소장/)
    .waitFor();
  await btn(page, "도서 검색").click();
  await page.getByLabel("용어 검색").fill("QA publication");
  await page.locator(".ql-results button").first().click();
  await page.getByText("오프라인 동기화 테스트를 위한 항목입니다.").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS live rename, category, hide, protected open book, republish, full snapshot preserved, new term, profile isolation, no network/errors.",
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
