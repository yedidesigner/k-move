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
        const shot = async (i) => {
          const layout = await p.evaluate(() => {
            const [left, right] = [...document.querySelectorAll("main section")].map((s) =>
              s.firstElementChild.getBoundingClientRect(),
            );
            const headings = [...document.querySelectorAll("main section")].map((s) =>
              s.querySelector("h1,h2,.cover,#width")?.getBoundingClientRect(),
            );
            return [
              left.x < right.x,
              headings[0].top,
              headings[1].top,
              document.querySelector("main").dataset.page,
            ];
          });
          assert.equal(+layout[3], i);
          if (width > 800) assert(layout[0], "visual left");
          else if (i !== 6) assert(layout[1] < layout[2], "visual first");
          if (process.env.SHOTS)
            await p.screenshot({ path: "/tmp/t" + width + "-" + i + ".png", fullPage: true });
          assert(
            await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            width + " overflow " + i,
          );
        };
        const range = async (id, v) =>
          p.locator("#" + id).evaluate((e, v) => {
            e.value = v;
            e.dispatchEvent(new Event("input"));
          }, v);
        const locked = async () => assert(await p.locator("#next").isDisabled());
        await shot(0);
        await locked();
        const dates = await p
          .locator(".when")
          .evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
        assert(Math.abs(dates[1] / dates[0] - 1.5) < 0.01);
        await click("enlarge");
        await click("showB");
        assert.equal(await p.locator(".magnify").getAttribute("data-which"), "1");
        await click("choose");
        assert(await p.isVisible("#reveal"));
        await next();
        await p.click('[data-weight="900"]');
        assert.equal(await p.inputValue("#weight"), "900");
        await range("weight", 825);
        await shot(1);
        await next();
        await opt(0);
        await locked();
        await opt(1);
        await p.click('[data-letter="I"]');
        await click("zoom");
        assert.equal(await p.locator("#glyph0 svg").getAttribute("viewBox"), "51 92 98 72");
        assert(await p.isVisible("#fontNames"));
        await click("zoom");
        await p.click('[data-letter="H"]');
        await shot(2);
        await next();
        await range("space", -6);
        assert.equal(
          await p.locator("#kern span").evaluate((el) => getComputedStyle(el).marginLeft),
          "-6px",
        );
        assert.equal(
          await p.locator("#tracking").evaluate((el) => getComputedStyle(el).letterSpacing),
          "-6px",
        );
        await shot(3);
        await next();
        await range("leading", 150);
        await click("bookmark");
        await p.reload();
        assert((await p.innerText("#bookmark")).includes("해제"));
        await click("grid");
        assert((await p.innerText("#grid")).includes("표시"));
        await click("grid");
        assert((await p.innerText("#dimension")).includes("24px"));
        await shot(4);
        await locked();
        await click("menu");
        await click("swap");
        await locked();
        await click("menu");
        await click("swap");
        if (!process.env.REAL) await p.clock.runFor(61000);
        await p.waitForSelector("#next:enabled", { timeout: 80000 });
        await next();
        async function game() {
          for (const text of [
            "자간은 여러 글자 사이를 고르게 조절한다.",
            "커닝은 특정 글자 쌍의 간격을 조절한다.",
          ]) {
            await p.locator("#typing").dispatchEvent("compositionstart");
            await p.fill("#typing", "ㅈ");
            await locked();
            await p.locator("#typing").dispatchEvent("compositionend");
            await p.fill("#typing", "틀림");
            await locked();
            await p.fill("#typing", text);
            await shot(5);
            await next();
          }
          await click("check");
          await locked();
          await range("width", 80);
          await range("track", 1);
          await range("lh", 160);
          await p.click('[aria-label="줄 높이 늘리기"]');
          assert.equal(await p.inputValue("#lh"), "162.5");
          await click("check");
          await locked();
          await range("track", 0);
          await click("original");
          assert((await p.innerText("#compare")).includes("원본"));
          await click("original");
          assert((await p.innerText("#compare")).includes("26px"));
          await click("check");
          assert.equal(
            await p.locator("#lab").evaluate((el) => getComputedStyle(el).lineHeight),
            "26px",
          );
          await shot(6);
          await next();
          for (const i of [1, 2, 0]) {
            await opt((i + 1) % 3);
            await locked();
            await opt(i);
            await shot(7);
            await next();
          }
          await p.reload();
          await shot(8);
          assert.match(await p.innerText("main"), /소장 1권.*30P/);
        }
        await game();
        await click("again");
        await opt(0);
        await click("menu");
        await click("j1");
        await next();
        await opt(1);
        await next();
        await next();
        await next();
        await game();
        await click("menu");
        await click("swap");
        await click("menu");
        assert((await p.innerText("dialog")).includes("0권"));
        await click("swap");
        assert.deepEqual(errors, []);
        console.log("PASS", width, "60s, replay, 1 book 30P, zero network");
      }),
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
