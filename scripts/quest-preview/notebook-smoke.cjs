// Exercise the exact offline bundle including the browser's Korean composition events.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = require("node:url").pathToFileURL(
  process.argv[2] || require("node:path").resolve(__dirname, "../../dist/quest-offline/index.html"),
).href;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const p = await b.newPage({
      offline: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 128));
    });
    p.on("requestfailed", (r) => errors.push(r.url().slice(0, 100)));
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    const select = p.getByLabel("체험 도서", { exact: true });
    const field = p.getByLabel("핵심 문장 따라 쓰기 입력");
    const original = p.locator(".qn blockquote");
    const next = p.locator(".qn-quiz");
    const result = () => p.locator(".qn").getAttribute("data-result");
    const percent = () => p.locator(".qn progress").evaluate((e) => e.value);
    const key = "quest-v2-test:local:student:offline-notebook-11";
    const account = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    const pick = async (id) => {
      await select.selectOption(id);
      await field.waitFor();
    };
    await p.goto(url + "?notebook");
    await field.waitFor();
    const id = await select.inputValue();
    assert.equal(id, "glossary:grid-of-cards-layout");
    assert.equal(await select.locator("option").count(), 410);
    const target = await original.innerText();
    assert.ok(target.startsWith("카드"));
    assert.equal(await percent(), 0);
    await field.focus();
    const cdp = await p.context().newCDPSession(p);
    const ime = async (text) =>
      cdp.send("Input.imeSetComposition", {
        text,
        selectionStart: text.length,
        selectionEnd: text.length,
      });
    const commit = async (text) => cdp.send("Input.insertText", { text });
    for (const part of ["ㅋ", "카", "칻"]) {
      await ime(part);
      assert.equal(await result(), "writing");
      assert.ok(await next.isDisabled());
    }
    await commit("카");
    assert.equal(await field.inputValue(), "카");
    await ime("트");
    assert.equal(await result(), "writing");
    await commit("트");
    assert.equal(await result(), "error");
    assert.equal(await p.locator(".qn-written").innerText(), "카");
    assert.equal(await p.locator(".qn mark").innerText(), "드");
    await p.keyboard.press("Backspace");
    assert.equal(await result(), "writing");
    await ime("드");
    await commit("드");
    assert.equal(await field.inputValue(), "카드");
    await p.getByRole("button", { name: "지우기", exact: true }).click();
    assert.equal(await field.inputValue(), "");
    await p.getByRole("button", { name: "되돌리기", exact: true }).click();
    assert.equal(await field.inputValue(), "카드");
    await p.reload();
    await field.waitFor();
    assert.equal(await field.inputValue(), "카드");
    await pick("guide:interaction-forms");
    assert.equal(await field.inputValue(), "");
    await field.fill("다른 자료");
    await pick(id);
    assert.equal(await field.inputValue(), "카드");
    console.log(
      "PASS real Chromium IME events, error, deletion, undo, reload, per-publication drafts",
    );
    await field.fill(target.slice(0, -4));
    await p.setViewportSize({ width: 320, height: 304 });
    await p.locator(".qn[data-compact]").waitFor();
    await p.waitForTimeout(200);
    const fit = await p.locator(".qn-work").evaluate((e) => {
      const bbox = (s) => e.querySelector(s).getBoundingClientRect();
      const m = bbox("mark"),
        q = bbox("blockquote"),
        input = bbox("textarea");
      return [
        input.top >= 0,
        input.bottom <= innerHeight,
        m.top >= q.top - 1,
        m.bottom <= q.bottom + 1,
        q.top >= 0,
        document.documentElement.scrollWidth <= innerWidth,
      ];
    });
    assert.ok(fit.every(Boolean), JSON.stringify(fit));
    await p.setViewportSize({ width: 390, height: 844 });
    await field.fill(target.slice(0, -1));
    await ime(target.slice(-1));
    assert.notEqual(await percent(), 100);
    assert.equal(await result(), "writing");
    await commit(target.slice(-1));
    assert.equal(await result(), "done");
    assert.equal(await percent(), 100);
    await field.fill(target + "가");
    assert.equal(await result(), "error");
    assert.ok(await next.isDisabled());
    await field.fill(target.toUpperCase().replace(/\s/g, ""));
    assert.ok(await next.isEnabled());
    await next.click();
    const answer = p.getByRole("radio", { name: /Grid of cards layout/i });
    const submit = p.getByRole("button", { name: "정답 확인하고 보상 받기" });
    await p
      .getByRole("radio", { name: /^(?!Grid of cards layout)/i })
      .first()
      .check();
    await submit.click();
    assert.equal((await account()).pointsBalance, 1500);
    await p.getByRole("button", { name: "따라 쓴 문장 다시 보기" }).click();
    assert.ok(await next.isEnabled());
    assert.equal(await field.inputValue(), target.toUpperCase().replace(/\s/g, ""));
    await next.click();
    await answer.check();
    await submit.click();
    await p.getByText(/\+10P · 책 1권/).waitFor();
    const saved = await account();
    assert.equal(saved.pointsBalance, 1510);
    assert.equal(saved.books.length, 1);
    assert.equal(saved.books[0].copiedSentence, target);
    await p.reload();
    await p.getByText(/이미 책장에 소장된/).waitFor();
    assert.deepEqual(await account(), saved);
    await p.goto(url + "?library&student=01");
    await p
      .locator(".ql-head")
      .getByText(/0권 소장/)
      .waitFor();
    assert.deepEqual(await account(), saved);
    console.log(
      "PASS small visual area, IME completion gate, quiz, one reward, reload and separate sandbox",
    );
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
