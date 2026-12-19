const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const url = require("node:url").pathToFileURL(
  require("node:path").resolve(__dirname, "../../dist/quest-type/index.html"),
).href;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    await Promise.all(
      [320, 390, 820, 1366].map(async (width) => {
        const p = await b.newPage({
          viewport: { width, height: 875 },
          offline: true,
          reducedMotion: "reduce",
        });
        p.setDefaultTimeout(6500);
        let errors = [];
        p.on("pageerror", (e) => errors.push(e.message));
        p.on("request", (r) => {
          if (/^http/.test(r.url())) errors.push(r.url());
        });
        if (!process.env.REAL) await p.clock.install();
        await p.goto(url);
        await p.evaluate(() => document.fonts.ready);
        const click = (id) => p.locator("#" + id).click(),
          opt = (i) => p.locator("[data-opt]").nth(i).click(),
          next = () => click("next");
        const id = (x) => p.locator("#" + x),
          check = () => click("check"),
          locked = async () => assert(await id("next").isDisabled()),
          set = async (x, v) =>
            id(x).evaluate((e, v) => {
              e.value = v;
              e.dispatchEvent(new Event("input"));
            }, v),
          state = () =>
            p.evaluate(() => JSON.parse(localStorage.getItem("quest:isolated:15:a06:v3:0")));
        const shot = async (i) => {
          assert.equal(await p.locator("main").getAttribute("data-page"), String(i));
          if (i < 8) {
            const [l, r] = await p
              .locator("section")
              .evaluateAll((e) => e.map((x) => x.getBoundingClientRect()));
            assert(width > 800 ? l.x < r.x && l.height === r.height : l.y < r.y);
          } else assert.equal(await p.locator("section").count(), 0);
          assert(
            await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            width + " overflow " + i,
          );
          if (process.env.SHOTS)
            await p.screenshot({ path: "/tmp/r3-" + width + "-" + i + ".png", fullPage: true });
          assert.deepEqual(errors, []);
        };
        await shot(0);
        await locked();
        assert(
          await p.evaluate(() =>
            [...document.fonts].some((f) => f.family === "Quest" && f.status === "loaded"),
          ),
        );
        await click("menu");
        await click("j7");
        await locked();
        await click("menu");
        await click("j0");
        for (let i of [9, 11, 14]) {
          await click("menu");
          await p.getByText("개발 검토용", { exact: false }).click();
          await click("try" + i);
          assert(await id("leave").isVisible());
          if (i === 9) await id("typing").fill("체험");
          if (i === 11) await click("pairLess");
          if (i === 14) {
            await opt(0);
            await check();
          }
          await click("leave");
          assert.equal((await state()).p, 0);
          assert.equal((await state()).texts[0], "");
          assert.equal((await state()).labs[0].pair, 0);
          assert.deepEqual((await state()).missed, []);
        }
        await click("terms");
        assert.equal(await p.locator("dialog details").count(), 15);
        await p.locator("[data-see=weight]").first().click();
        await click("close");
        const dates = await p
          .locator(".when")
          .evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
        assert(Math.abs(dates[1] / dates[0] - 1.5) < 0.01);
        await click("enlarge");
        await click("showB");
        await click("choose");
        assert(await id("reveal").isVisible());
        await click("example");
        await click("toggle");
        assert((await id("case").innerText()).includes("19px"));
        await click("close");
        await next();
        await shot(1);
        await click("serif");
        assert.match(await id("file").innerText(), /DejaVu/);
        await next();
        await shot(2);
        await click("switch");
        await click("switch");
        await next();
        for (let c of "OPB8") {
          await click("c" + c);
          if (c === "O") await click("fill");
          assert.equal(await p.locator("#counter path").count(), 2);
          if (c === "B") await shot(3);
        }
        await next();
        await click("w700");
        await click("weightMore");
        assert.equal(await id("sample").evaluate((e) => getComputedStyle(e).fontWeight), "710");
        await shot(4);
        await next();
        await opt(0);
        await locked();
        await click("I");
        await click("zoom");
        await click("close");
        await click("H");
        await opt(1);
        await shot(5);
        await next();
        await click("bookmark");
        await p.reload();
        await p.evaluate(() => document.fonts.ready);
        assert.match(await id("bookmark").innerText(), /◆/);
        await set("space", 8);
        await shot(6);
        await next();
        await click("lines");
        await click("lines");
        await set("leading", 165);
        assert.match(await id("readout").innerText(), /26.4/);
        await shot(7);
        await click("example");
        await click("toggle");
        assert.match(await id("case").innerText(), /20px/);
        if (!process.env.REAL) {
          let t = await id("clock").innerText();
          await p.clock.runFor(61000);
          assert.equal(await id("clock").innerText(), t);
        }
        await click("close");
        await locked();
        if (process.env.REAL) await p.waitForSelector("#next:enabled", { timeout: 70000 });
        else await p.clock.runFor(61000);
        await next();
        await shot(8);
        await next();
        for (let round = 0; round < 2; round++) {
          for (let n of [9, 10]) {
            const t = await id("prompt").textContent();
            await id("typing").fill("틀린 글자");
            await locked();
            await id("typing").dispatchEvent("compositionstart");
            await id("typing").fill(t.replaceAll(" ", ""));
            await locked();
            await id("typing").dispatchEvent("compositionend");
            assert(await id("next").isEnabled());
            await id("typing").fill(t + "x");
            await locked();
            await id("typing").fill(t.slice(0, 4));
            if (!round) await shot(n);
            await id("typing").fill(t);
            await next();
          }
          await check();
          await locked();
          await click("overlay");
          await set("pair", -80);
          await set("all", 20);
          await check();
          await locked();
          await set("all", 0);
          await check();
          if (!round) await shot(11);
          await next();
          await click("hint");
          await set("all", 60);
          await check();
          await click("prev");
          assert.equal(await id("pair").inputValue(), "-80");
          await next();
          assert.equal(await id("all").inputValue(), "60");
          if (!round) await shot(12);
          await next();
          await opt(1);
          await check();
          await locked();
          await set("lh", 30);
          await opt(0);
          await check();
          await locked();
          await opt(1);
          await check();
          if (!round) await shot(13);
          await next();
          for (let [j, a] of [1, 0, 2].entries()) {
            assert(await id("check").isDisabled());
            await opt((a + 1) % 3);
            await check();
            await locked();
            await opt(a);
            await locked();
            await check();
            if (!round) await shot(14 + j);
            await next();
          }
          let s = await state();
          assert.equal(s.engine.booksCount, 1);
          assert.equal(s.award, round ? 0 : 30);
          assert.equal(s.engine.pointsBalance, 30);
          assert.equal(s.duplicate, !!round);
          if (!round) {
            await shot(17);
            await click("menu");
            await click("swap");
            await locked();
            await click("menu");
            await click("swap");
            await click("retry");
          }
        }
        assert.deepEqual(errors, []);
        console.log(
          "PASS",
          width,
          process.env.REAL ? "real 60s" : "clock 60s",
          "18 states, trials, IME events, retry, 1 book 30P, no requests",
        );
        await p.close();
      }),
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
