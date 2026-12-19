const { facing, record, htmlPath } = require("./edition-target.cjs");
const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const url = require("node:url").pathToFileURL(htmlPath).href;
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
          pending = async () => {
            assert(await id("next").isEnabled());
            assert.equal(await id("next").getAttribute("data-ready"), "false");
          },
          promptFor = async (selector, message) => {
            await pending();
            const page = await p.locator("main").getAttribute("data-page");
            await next();
            assert.equal(await p.locator("main").getAttribute("data-page"), page);
            assert.equal(await p.locator(".guided").count(), 1);
            assert.equal(await p.locator("#activityHint").count(), 1);
            assert.match(await id("activityHint").innerText(), message);
            assert(
              await p
                .locator(selector)
                .evaluate(
                  (el) =>
                    document.activeElement === el &&
                    el.getAttribute("aria-describedby") === "activityHint",
                ),
              selector,
            );
            assert(
              await p.evaluate(() => {
                const a = document.querySelector(".guided").getBoundingClientRect();
                const z = document.querySelector("#activityHint").getBoundingClientRect();
                return (
                  a.top >= -1 &&
                  z.bottom <= innerHeight + 1 &&
                  a.bottom <= z.top &&
                  document.documentElement.scrollWidth <= innerWidth + 1
                );
              }),
              "cue placement " + width + " / " + page + " / " + selector,
            );
          },
          ready = async () => {
            assert.equal(await id("next").getAttribute("data-ready"), "true");
            assert.equal(await p.locator("#activityHint,.guided").count(), 0);
          },
          set = async (x, v) =>
            id(x).evaluate((e, v) => {
              e.value = v;
              e.dispatchEvent(new Event("input"));
            }, v),
          state = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), record);
        const shot = async (i) => {
          assert.equal(await p.locator("main").getAttribute("data-page"), String(i));
          if (i < 8) {
            const [l, r] = await p
              .locator("section")
              .evaluateAll((e) => e.map((x) => x.getBoundingClientRect()));
            if (facing && width > 800)
              assert(
                Math.abs(l.x + l.width - r.x) < 1 &&
                  l.y === r.y &&
                  l.height === r.height &&
                  Math.abs(l.width - r.width) < 1,
              );
            else assert(l.y + l.height <= r.y + 1 && l.x === r.x && l.width === r.width);
          } else assert.equal(await p.locator("section").count(), 0);
          assert(
            await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            width + " overflow " + i,
          );
          if (process.env.SHOTS)
            await p.screenshot({ path: "/tmp/r5-" + width + "-" + i + ".png", fullPage: true });
          assert.deepEqual(errors, []);
        };
        await shot(0);
        await promptFor("#posters", /어느 쪽/);
        await promptFor("#posters", /먼저/);
        await p.keyboard.press("Tab");
        assert.equal(await p.locator(":focus").getAttribute("data-opt"), "0");
        assert(
          await p.evaluate(() =>
            [...document.fonts].some((f) => f.family === "Quest" && f.status === "loaded"),
          ),
        );
        await click("menu");
        await click("j7");
        await promptFor("#leading", /비율/);
        await click("menu");
        await click("j0");
        for (let i of [9, 11, 13, 14, 16]) {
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
          if (i === 13) {
            await click("brief1");
            await click("lh120");
            await opt(0);
            await check();
            await next();
          } else if (i === 16) {
            await opt(2);
            await check();
            await next();
          } else await click("leave");
          assert.equal((await state()).p, 0);
          assert.equal((await state()).texts[0], "");
          assert.equal((await state()).reason, null);
          assert.equal((await state()).engine.booksCount, 0);
          assert.equal((await state()).labs[0].pair, 0);
          assert.deepEqual((await state()).missed, []);
        }
        await click("terms");
        assert.equal(await p.locator("dialog details").count(), 17);
        await p.locator("[data-see=weight]").first().click();
        await click("close");
        const dates = await p
          .locator(".when")
          .evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
        assert(Math.abs(dates[1] / dates[0] - 1.5) < 0.01);
        await opt(0);
        await ready();
        await click("enlarge");
        await click("showB");
        await click("choose");
        assert(await id("reveal").isVisible());
        await click("example");
        for (const name of ["krds", "us", "wcag", "gov", "ibm"]) {
          await click("ref-" + name);
          const before = await id("case").innerText();
          await click("toggle");
          assert.notEqual(await id("case").innerText(), before);
          assert(await p.locator("dialog").evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
          assert.match(await p.locator(".outlink a").getAttribute("href"), /^https:/);
          if (name === "wcag") {
            assert.equal(
              await p
                .locator("#case div")
                .nth(1)
                .evaluate((el) => getComputedStyle(el).lineHeight),
              "24px",
            );
            if (process.env.SHOTS) await p.screenshot({ path: "/tmp/r5-" + width + "-wcag.png" });
          }
        }
        await click("close");
        await next();
        assert.equal(await p.locator("main svg").count(), 0);
        await promptFor("#faces", /다른 굵기/);
        await click("font0");
        await pending();
        for (const [i, style] of ["Regular", "Medium", "Bold"].entries()) {
          await click("font" + i);
          await p.evaluate(() => document.fonts.ready);
          const weight = [400, 500, 700][i];
          assert.equal(await id("face").evaluate((e) => +getComputedStyle(e).fontWeight), weight);
          assert(
            await p.evaluate(
              async (w) =>
                (await document.fonts.load(w + " 44px BloomStudy", "봄 전시 안내")).some(
                  (f) => f.status === "loaded" && +f.weight === w,
                ),
              weight,
            ),
          );
          assert((await id("file").innerText()).includes(style + ".ttf"));
        }
        await shot(1);
        await next();
        await shot(2);
        await ready();
        await click("switch");
        await click("switch");
        await next();
        await promptFor("#fill", /속공간/);
        for (let c of "OPB8") {
          await click("c" + c);
          if (c === "O") await click("fill");
          assert.equal(await p.locator("#counter path").count(), 2);
          if (c === "B") await shot(3);
        }
        await next();
        await promptFor("#weight", /막대/);
        await click("w450");
        await pending();
        await click("w700");
        await ready();
        await click("weightMore");
        assert.equal(await id("sample").evaluate((e) => getComputedStyle(e).fontWeight), "710");
        await shot(4);
        await next();
        await promptFor("#glyphs", /가로획/);
        assert.equal(await p.locator("#glyphs .plate[aria-pressed=true]").count(), 0);
        assert.equal(await p.locator("#glyphs .plate.guided").count(), 0);
        assert.doesNotMatch(await id("activityHint").innerText(), /표본 B/);
        await click("I");
        await click("zoom");
        await click("close");
        await promptFor("#glyphs", /가로획/);
        await opt(0);
        assert.match(await id("feedback").innerText(), /산세리프/);
        await promptFor("#glyphs", /양옆/);
        await p.reload();
        await promptFor("#glyphs", /양옆/);
        await p.keyboard.press("Tab");
        await p.keyboard.press("Tab");
        await p.keyboard.press("Enter");
        await ready();
        assert.match(await id("feedback").innerText(), /세리프/);
        await shot(5);
        await next();
        await click("prev");
        await opt(0);
        await p.reload();
        await ready();
        await next();
        await promptFor("#space", /간격/);
        await p.keyboard.press("ArrowLeft");
        await ready();
        await click("bookmark");
        await p.reload();
        await p.evaluate(() => document.fonts.ready);
        assert.match(await id("bookmark").innerText(), /◆/);
        await set("space", 8);
        await shot(6);
        await next();
        await click("lines");
        await click("lines");
        await promptFor("#leading", /줄 높이/);
        let counts = [];
        for (const v of [120, 150, 200]) {
          await click("leading" + v);
          assert.equal(await id("leading").inputValue(), String(v));
          counts.push((await id("readout").innerText()).split("·").at(-1).trim());
        }
        assert.equal(new Set(counts).size, 1);
        await set("leading", 165);
        assert.match(await id("readout").innerText(), /26.4/);
        await shot(7);
        await click("example");
        await click("toggle");
        assert.match(await id("case").innerText(), /22px/);
        if (!process.env.REAL) {
          let t = await id("clock").innerText();
          await p.clock.runFor(61000);
          assert.equal(await id("clock").innerText(), t);
        }
        await click("close");
        await promptFor("#timer", /시간/);
        if (process.env.REAL)
          await p.waitForSelector('#next[data-ready="true"]', { timeout: 70000 });
        else await p.clock.runFor(61000);
        await ready();
        await next();
        await shot(8);
        await next();
        for (let round = 0; round < 2; round++) {
          for (let n of [9, 10]) {
            const t = await id("prompt").textContent();
            await promptFor("#typing", /입력란/);
            await id("typing").fill("틀린 글자");
            await promptFor("#typing", /고쳐/);
            await id("typing").dispatchEvent("compositionstart");
            await id("typing").fill(t.replaceAll(" ", ""));
            await pending();
            await id("typing").dispatchEvent("compositionend");
            await ready();
            await id("typing").fill(t + "x");
            await pending();
            await id("typing").fill(t.slice(0, 4));
            if (!round) await shot(n);
            await id("typing").fill(t);
            await next();
          }
          await promptFor("#pair", /Kerning/);
          await check();
          await promptFor("#pair", /Kerning/);
          await click("overlay");
          await set("pair", -80);
          await set("all", 20);
          await check();
          await promptFor("#all", /되돌리고/);
          await set("all", 0);
          await promptFor("#check", /간격 확인하기/);
          await check();
          if (!round) await shot(11);
          await next();
          await promptFor("#all", /Tracking/);
          await click("hint");
          await set("all", 60);
          await check();
          await click("prev");
          assert.equal(await id("pair").inputValue(), "-80");
          await next();
          assert.equal(await id("all").inputValue(), "60");
          if (!round) await shot(12);
          await next();
          await promptFor(".reasons", /정답은 없어요/);
          assert(await id("check").isDisabled());
          const seen = new Set();
          for (const context of [0, 1]) {
            await click("brief" + context);
            for (const level of [120, 200, 150]) {
              await click("lh" + level);
              await pending();
              for (const intent of [0, 2, 1]) {
                await opt(intent);
                if (context === 0 && level === 120 && intent === 0)
                  await promptFor("#check", /선택 살펴보기/);
                await check();
                const note = await id("feedback").innerText();
                assert(!/오답|정답|틀렸|다시 해/.test(note));
                await ready();
                seen.add(note);
                assert.deepEqual((await state()).missed, []);
              }
            }
          }
          assert.equal(seen.size, 18);
          await set("lh", round ? 110 : 175);
          await check();
          await ready();
          await click("guides");
          await click("ref-us");
          await click("close");
          await p.reload();
          await p.evaluate(() => document.fonts.ready);
          await ready();
          assert.equal((await state()).reason, 1);
          if (!round) await shot(13);
          await next();
          for (let [j, a] of [1, 0, 2].entries()) {
            assert(await id("check").isDisabled());
            await promptFor(".answers", /세 개/);
            await click("review");
            assert(await p.locator("dialog").isVisible());
            await click("close");
            if (j === 2)
              assert.deepEqual(
                await p
                  .locator(".evidence div")
                  .evaluateAll((els) =>
                    els.map((e) => [getComputedStyle(e).fontSize, getComputedStyle(e).fontWeight]),
                  ),
                [
                  ["40px", "350"],
                  ["40px", "750"],
                ],
              );
            const seen = new Set();
            for (const wrong of [(a + 1) % 3, (a + 2) % 3]) {
              await opt(wrong);
              await check();
              await promptFor(".answers", /다시 고른/);
              seen.add(await id("feedback").innerText());
            }
            assert.equal(seen.size, 2);
            await opt(a);
            await promptFor("#check", /정답 확인/);
            await check();
            if (!round) await shot(14 + j);
            await next();
          }
          let s = await state();
          assert.equal(s.engine.booksCount, 1);
          assert.deepEqual(s.missed, [14, 15, 16]);
          assert.equal(s.award, round ? 0 : 30);
          assert.equal(s.engine.pointsBalance, 30);
          assert.equal(s.duplicate, !!round);
          if (!round) {
            await shot(17);
            await click("menu");
            await click("swap");
            await pending();
            await click("menu");
            await click("swap");
            await click("retry");
          }
        }
        // Review is free after completion. A different reader still needs guidance.
        await click("reread");
        for (let i = 0; i < 8; i++) {
          await ready();
          await next();
        }
        await shot(8);
        await click("menu");
        await click("swap");
        await promptFor("#posters", /날짜/);
        await click("menu");
        await click("j7");
        await click("leading120");
        await promptFor("#unread", /초대장/);
        await click("unread");
        assert.equal(await p.locator("#posters.guided").count(), 1);
        await opt(1);
        await ready();
        await next();
        await pending();
        await p.goto("about:blank");
        await p.goto(url + "#page-11");
        await ready();
        await next();
        await shot(6);
        assert.equal((await state()).engine.booksCount, 1);
        assert.deepEqual(errors, []);
        console.log(
          "PASS",
          width,
          process.env.REAL ? "real 60s" : "clock 60s",
          "guided next + keyboard (7 activities, A retry, B, reload, missing chapter, free review), assisted missions, 18 states, 5 trial paths, 5 guides, 3 static fonts, IME events, 18 judgment outcomes, all distractors, retry, 1 book 30P, no HTTP requests",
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
