const seventh = process.env.A06_EDITION === "7";
// Offline regression suite. The only request served is a local top-level document.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(
  path.resolve(
    __dirname,
    seventh ? "../../dist/quest-type-r7/index.html" : "../../dist/quest-type/index.html",
  ),
  "utf8",
);
const host = "https://a06.test/";
const getState = (page) =>
  page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k)),
    seventh ? "quest:isolated:15:a06:v7:0" : "quest:isolated:15:a06:v4:0",
  );
async function caseFor(browser, width, height, prior = false) {
  const p = await browser.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(5000);
  const errors = [];
  let pageHTML = prior ? fs.readFileSync(process.env.PRIOR_HTML, "utf8") : html;
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*", async (route) => {
    const r = route.request();
    if (r.url() === host && r.isNavigationRequest() && r.frame() === p.mainFrame())
      return route.fulfill({ contentType: "text/html;charset=utf-8", body: pageHTML });
    errors.push(r.url());
    return route.abort();
  });
  await p.clock.install();
  await p.clock.pauseAt(new Date((await p.evaluate(() => Date.now())) + 2000));
  const settled = () =>
    p.evaluate(async () => {
      await document.fonts.ready;
      scrollTo(0, 0);
      void document.body.offsetHeight;
    });
  const click = async (id) => p.locator("#" + id).click();
  const press = (i) => p.locator("[data-opt]").nth(i).click();
  const next = () => click("next");
  let bottomMax = 0,
    checks = 0;
  const show = async (idx, state = "") => {
    await settled();
    const measure = await p.evaluate(() => {
      const target = document.querySelector("#next") || document.querySelector("#retry");
      const r = target.getBoundingClientRect();
      return {
        page: document.querySelector("main").dataset.page,
        bottom: Math.ceil(r.bottom),
        top: r.top,
        overshoot: document.documentElement.scrollWidth - innerWidth,
        covered: !target.contains(
          document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2),
        ),
      };
    });
    const msg = `${width}x${height} p${idx} ${state} ${JSON.stringify(measure)}`;
    assert.equal(measure.page, String(idx), msg);
    assert(
      measure.bottom <= height && measure.top >= 0 && !measure.covered && measure.overshoot <= 1,
      msg,
    );
    bottomMax = Math.max(bottomMax, measure.bottom);
    checks++;
    return measure.bottom;
  };
  const set = async (id, value) =>
    p.locator("#" + id).evaluate((e, v) => {
      e.value = v;
      e.dispatchEvent(new Event("input"));
    }, value);
  const expectPage = async (idx) =>
    assert.equal(await p.locator("main").getAttribute("data-page"), String(idx));
  const solved = async () => {
    await p.evaluate(() => document.fonts.ready);
    for (let idx = 0; idx < 8; idx++) {
      await expectPage(idx);
      if (!prior) {
        await show(idx);
        await click(seventh ? "readMore" : "notes");
        assert(await p.locator(seventh ? "dialog .citation a" : "dialog .entry").count());
        await click("close");
        if (idx !== 2) {
          await next();
          await show(idx, "guided");
          assert(await p.locator(".guided").isVisible());
        }
      }
      if (idx === 0) await press(1);
      if (idx === 1) await click("font2");
      if (idx === 3) await click("fill");
      if (idx === 4) await click("w700");
      if (idx === 5) {
        await click("bookmark");
        await press(0);
        await next();
        await expectPage(5);
        if (!prior) await show(idx, "retry");
        await press(1);
      }
      if (idx === 6) await set("space", 8);
      if (idx === 7) {
        await click("leading200");
        await p.clock.runFor(61000);
      }
      if (!prior) await show(idx, "completed");
      await next();
    }
    if (!prior) await show(8);
    await next();
    for (let idx of [9, 10]) {
      await p.locator("#typing").fill(await p.locator("#prompt").textContent());
      if (!prior) await show(idx);
      await next();
    }
    for (let idx of [11, 12]) {
      if (!prior) {
        await show(idx);
        await next();
        await show(idx, "guided");
        assert.equal(await p.locator(":focus").getAttribute("id"), idx === 11 ? "pair" : "all");
        await click("hint");
        assert.doesNotMatch(await p.locator("#clue").textContent(), /80|60/);
        await click("hint");
        assert.match(await p.locator("#clue").textContent(), idx === 11 ? /80/ : /60/);
        await click("overlay");
      }
      await set(idx === 11 ? "pair" : "all", idx === 11 ? -80 : 60);
      if (!prior) {
        const positions = await p.locator(".proofing .word").evaluateAll((words) =>
          words.map((w) => {
            let r = w.getBoundingClientRect();
            return [r.left, r.width, r.top];
          }),
        );
        assert.deepEqual(positions[0].slice(0, 2), positions[1].slice(0, 2));
        assert.deepEqual(positions[1], positions[2]);
      }
      await click("check");
      if (!prior) await show(idx, "match");
      await next();
    }
    if (!prior) await show(13);
    await click("brief1");
    await set("lh", 210);
    await press(2);
    await click("check");
    if (!prior) await show(13, "longest");
    await next();
    for (const [n, right] of [1, 0, 2].entries()) {
      const idx = n + 14;
      if (!prior) {
        await show(idx);
        assert(await p.locator("#evidenceNote").isHidden());
        await press((right + 1) % 3);
        await click("check");
        assert(await p.locator(".explained #evidenceNote").isVisible());
        await next();
        await show(idx, "wrong + guided");
      }
      await press(right);
      if (!prior) assert(await p.locator("#evidenceNote").isHidden());
      await click("check");
      if (!prior) {
        assert(await p.locator(".explained #evidenceNote").isVisible());
        await show(idx, "correct");
      }
      await next();
    }
    await expectPage(17);
    if (!prior) await show(17);
  };
  try {
    await p.goto(host);
    await settled();
    const first = await p.locator("#next").boundingBox();
    const firstY = Math.round(first.y + first.height);
    await solved();
    const before = await getState(p);
    assert.equal(before.engine.booksCount, 1);
    assert.equal(before.engine.pointsBalance, 30);
    assert.equal(before.mark, 5);
    assert.equal(before.lh, 210);
    if (prior) {
      pageHTML = html;
      await p.reload();
      assert.match(await p.title(), /5판/);
      await expectPage(17);
      assert.deepEqual(await getState(p), before);
      await click("reread");
      await click("menu");
      await click("j5");
      assert.match(await p.locator("#bookmark").innerText(), /◆/);
      assert.equal(await p.locator("#next").getAttribute("data-ready"), "true");
      console.log(
        "PASS 4.3 to 5, same-origin reload after a full 4.3 course. Bookmark, 7 activities, typing, 3 labs, decisions, quiz, book and points intact.",
      );
    } else {
      for (let id of [9, 11, 12, 13, 14, 15, 16]) {
        await p.goto("about:blank");
        await p.goto(host + "#try-" + id);
        await expectPage(id);
        assert(await p.locator("#leave").isVisible());
        if (id === 11) await click("pairLess");
        if (id === 13) {
          await press(1);
          await click("check");
        }
        if (id >= 14) {
          await press(1);
          await click("check");
        }
        assert.deepEqual(await getState(p), before);
        await click("leave");
        await expectPage(17);
        assert.deepEqual(await getState(p), before);
      }
      console.log(
        "PASS",
        width,
        height,
        checks,
        "stages and interactions, first button bottom",
        firstY,
        "maximum primary button bottom",
        bottomMax,
        "7 no-save trial links. No remote requests.",
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    await p.close();
  }
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    await Promise.all(
      [
        ...(seventh
          ? [
              [1024, 650],
              [1366, 640],
              [1280, 720],
              [1440, 900],
            ]
          : []),
        [1280, 650],
        [1366, 768],
        [1440, 800],
        [1536, 864],
      ].map(([w, h]) => caseFor(browser, w, h)),
    );
    if (seventh) return;
    if (process.env.PRIOR_HTML) await caseFor(browser, 1366, 768, true);
    else console.log("SKIP 4.3 compatibility. Provide PRIOR_HTML to check the previous artifact.");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
