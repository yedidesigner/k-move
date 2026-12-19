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
        p.setDefaultTimeout(3500);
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
        await opt(1);
        await next();
        await range("weight", 825);
        await shot(1);
        await next();
        await opt(0);
        await locked();
        await opt(1);
        await shot(2);
        await next();
        await range("space", -6);
        await shot(3);
        await next();
        await range("leading", 150);
        await click("bookmark");
        await p.reload();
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
          await range("lh", 162.5);
          await click("check");
          await locked();
          await range("track", 0);
          await click("original");
          await click("check");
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
