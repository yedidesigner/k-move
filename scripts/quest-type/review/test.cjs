// Offline browser tests. Only a local response is used, including for the HTTPS fixture.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs");
const usage = process.argv.includes("--usage");
const file = path.resolve(
  __dirname,
  usage
    ? "../../../dist/quest-type-usage/index.html"
    : "../../../dist/quest-type-review/index.html",
);
const host = "https://a06-review.test/";
const offline = pathToFileURL(file).href;
const html = fs.readFileSync(file, "utf8");
assert.match(html, /connect-src 'none'/);
assert.doesNotMatch(
  html,
  /localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|XMLHttpRequest|supabase|service_role|@gmail|__MISSION__|\/api\//i,
);
const problems = [];
const chapters = ["type", "spacing", "hierarchy"];
const versions = usage ? ["4.3", "6"] : ["4.3", "5", "6"];
const orig = [1, 6, 0];
const stabilize = (p) =>
  p.evaluate(async () => {
    await document.fonts.ready;
    void document.body.offsetHeight;
  });
const eq = assert.equal;
async function context(browser, width, height, real = false, touch = false) {
  const p = await browser.newPage({
    viewport: { width, height },
    reducedMotion: real ? "no-preference" : "reduce",
    hasTouch: touch,
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(4200);
  p.on("pageerror", (e) => problems.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") problems.push(m.text().slice(0, 210));
  });
  await p.route("**/*", (r) => {
    const req = r.request();
    if (req.isNavigationRequest() && req.frame() === p.mainFrame()) {
      if (req.url() === host)
        return r.fulfill({ contentType: "text/html;charset=utf-8", body: html });
      if (req.url().startsWith("file:")) return r.continue();
    }
    problems.push(req.url().slice(0, 180));
    return r.abort();
  });
  return p;
}
async function open(p, i, ed = 6, root = host) {
  await p.goto(root + "#" + chapters[i] + "-" + ed);
  await p.waitForSelector(`#app[data-edition="${ed}"] main[data-page="${orig[i]}"]`);
  await stabilize(p);
}
const at = async (p, i, v) => {
  eq(await p.locator("main").getAttribute("data-page"), String(orig[i]));
  eq(await p.locator("[data-topic][aria-pressed=true]").getAttribute("data-topic"), String(i));
  eq(await p.locator("[data-ed][aria-pressed=true]").getAttribute("data-ed"), String(v));
  eq(await p.locator("main").count(), 1);
};
const sizes = [
  [1280, 650],
  [1280, 720],
  [1366, 640],
  [1366, 768],
  [1440, 810],
  [1440, 900],
  [1536, 864],
  [1024, 650],
  [820, 820],
  [768, 1024],
  [390, 844],
  [320, 640],
];
async function layout(b) {
  const p = await context(b, 1366, 768);
  await p.goto(host);
  await at(p, 0, 6);
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    const report = [];
    for (const ed of versions) {
      await p.click(`[data-ed="${ed}"]`);
      for (const i of [0, 1, 2]) {
        await p.click("#topic" + i);
        await stabilize(p);
        await at(p, i, ed);
        const m = await p.evaluate(() => {
          const visible = (el) =>
            !!el.offsetHeight &&
            getComputedStyle(el).visibility === "visible" &&
            !el.closest("dialog,[hidden],details,a,button,[aria-hidden=true]");
          const core = [...document.querySelectorAll("main [data-concept],main [data-use]")];
          const bottom = (e) => Math.ceil(e.getBoundingClientRect().bottom);
          const xs = [
            ...document.querySelectorAll(
              "main button:not(.qr-corner),main input,main p,main h1,main h2,.folioTitle>span,.trialInfo,#face,.r6letters",
            ),
          ];
          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            out: xs
              .filter((x) => visible(x) && x.getBoundingClientRect().right > innerWidth + 1)
              .map((x) => x.className || x.tagName),
            counts: ["[data-concept]", "[data-use]"].map(
              (k) => document.querySelectorAll("main " + k).length,
            ),
            all: core.every(visible),
            minFont: Math.min(
              ...core.map((x) =>
                parseFloat(getComputedStyle(x.matches("p") ? x : x.querySelector("p")).fontSize),
              ),
            ),
            bottom: Math.max(...core.map(bottom)),
            next: bottom(document.querySelector("#next")),
            title: document.querySelector(".folioTitle>span")?.offsetHeight || 0,
            illus: document.querySelector("main .poster")
              ? getComputedStyle(document.querySelector("main .poster")).backgroundImage.includes(
                  "data:image/webp",
                )
              : true,
          };
        });
        const key = [width, height, ed, i].join("/");
        eq(m.overflow, 0, key);
        assert.deepEqual(m.out, [], key);
        assert.ok(m.illus, key);
        if (usage || ed === "6") {
          eq(await p.locator("#notes").count(), 0);
          assert.deepEqual(
            m.counts,
            usage
              ? [
                  [2, 2],
                  [2, 2],
                  [1, 1],
                ][i]
              : [
                  [2, 1],
                  [2, 2],
                  [1, 2],
                ][i],
            key,
          );
          assert.ok(m.all && m.minFont >= 16 && m.title < 40, key + " " + JSON.stringify(m));
          if (width >= 1024)
            assert.ok(m.bottom <= height && m.next <= height, key + JSON.stringify(m));
          report.push(m.bottom + "/" + m.next);
        }
      }
    }
    console.log(
      "PASS",
      width,
      height,
      usage
        ? "2x3 inline text & boundaries, lower edge (usage/next)"
        : "3x3 body & boundaries; R6 lower edge (usage/next)",
      report.join(" "),
    );
  }
  await p.close();
}
async function exercise(b) {
  const p = await context(b, 1366, 768);
  const get = (sel) => p.locator(sel);
  const click = (sel) => get(sel).click();
  const option = (v) => click(`[data-ed="${v}"]`);
  const check = async (i, v) => {
    await option(v);
    await at(p, i, v);
  };
  const hint = async (id) => {
    await click("#next");
    eq(await get("#activityHint").count(), 1);
    eq(await get(id).getAttribute("aria-describedby"), "activityHint");
    assert.ok(await get(id).evaluate((el) => el === document.activeElement));
    await click("#next");
    eq(await get("#activityHint").count(), 1);
  };
  const ready = async () => {
    eq(await get("#activityHint").count(), 0);
    eq(await get("#step").textContent(), "활동 완료");
  };
  const core = () => p.locator("main [data-concept],main [data-use]").allInnerTexts();
  const val = async (id) => get("#" + id).inputValue();
  const baseline = "quest:isolated:15:a06:v4:0";
  await p.goto(host);
  await p.evaluate((k) => {
    localStorage.setItem(k, '{"test":"sentinel"}');
    sessionStorage.setItem("test", "preview");
  }, baseline);
  await p.reload();
  await at(p, 0, 6);
  const types = await core();
  await hint("#faces");
  for (const n of [1, 0, 2]) {
    await click("#font" + n);
    await stabilize(p);
    const w = [400, 500, 700][n];
    assert.ok(await get("#file").evaluate((el) => el.textContent.endsWith(".ttf")));
    eq(await get("#face").evaluate((el) => getComputedStyle(el).fontWeight), String(w));
    assert.ok(
      await p.evaluate((w) => document.fonts.check(w + " 40px BloomStudy", "봄 전시 안내"), w),
    );
    await ready();
    assert.deepEqual(await core(), types);
  }
  for (const v of versions) {
    await check(0, v);
    assert.match(await get("#file").textContent(), /Bold\.ttf/);
    if (v === "5") {
      await click("#notes");
      assert.match(await get("dialog").innerText(), /디자인에 적용/);
      await click("#close");
    }
    await click("#terms");
    assert.match(await get("dialog").innerText(), /타입페이스/);
    await p.keyboard.press("Escape");
    await click("#sources");
    assert.ok((await get("dialog a").count()) > 0);
    await click("#close");
  }
  await click("#next");
  await at(p, 1, 6);
  const spaces = await core();
  await hint("#space");
  const gaps = () =>
    get(".r6letters").evaluateAll((els) =>
      els.map((el) => {
        const a = Array.from(el.children, (n) => n.getBoundingClientRect());
        return [a[1].left - a[0].right, a[2].left - a[1].right];
      }),
    );
  for (const [key, v] of [
    ["Home", -6],
    ["End", 10],
    ["ArrowLeft", 9],
  ]) {
    await get("#space").press(key);
    eq(await val("space"), String(v));
    assert.deepEqual(await gaps(), [
      [v, 0],
      [v, v],
    ]);
    await ready();
    assert.deepEqual(await core(), spaces);
  }
  await click("#spaceLess");
  eq(await val("space"), "8");
  for (const v of versions) {
    await check(1, v);
    eq(await val("space"), "8");
    await click("#spaceMore");
    await click("#spaceLess");
    await ready();
  }
  await click("#prev");
  await at(p, 0, 6);
  await p.keyboard.press("ArrowRight");
  await at(p, 1, 6);
  await click("#reset");
  eq(await val("space"), "4");
  await click("#spaceMore");
  await click("#next");
  await at(p, 2, 6);
  const purposes = await core();
  await hint("#posters");
  const ratio = () =>
    get("#posters .when").evaluateAll((els) => {
      const [a, b] = els.map((el) => parseFloat(getComputedStyle(el).fontSize));
      return b / a;
    });
  for (const [k, v] of [
    ["End", 1.6],
    ["Home", 1],
    ["ArrowRight", 1.1],
  ]) {
    await get("#ratio").press(k);
    assert.ok(Math.abs((await ratio()) - v) < 0.003);
  }
  await click("[data-opt='0']");
  await ready();
  assert.deepEqual(await core(), purposes);
  for (const v of versions) {
    await check(2, v);
    eq(await get("[data-opt='0']").getAttribute("aria-pressed"), "true");
    assert.ok(Math.abs((await ratio()) - (usage || v === "6" ? 1.1 : 1.5)) < 0.003);
    await click("#example");
    for (const id of ["krds", "us", "wcag", "gov", "ibm"]) {
      await click("#ref-" + id);
      eq(await get("#ref-" + id).getAttribute("aria-pressed"), "true");
      await click("#toggle");
      assert.match(await get("#guide a").getAttribute("href"), /^https:/);
    }
    await click("#close");
    await click("#enlarge");
    await click("#showB");
    await click("#choose");
    eq(await get("[data-opt='1']").getAttribute("aria-pressed"), "true");
    await click("[data-opt='0']");
  }
  assert.deepEqual(await core(), purposes);
  await click("#next");
  await at(p, 0, 6);
  await ready();
  await click("#topic1");
  eq(await val("space"), "5");
  await p.goBack();
  await at(p, 0, 6);
  await p.goForward();
  await at(p, 1, 6);
  await p.reload();
  eq(await val("space"), "4");
  await p.goto(host + "#page-11");
  await at(p, 0, 6);
  eq(await get("[data-topic]").count(), 3);
  eq(await get("main [data-paper]").count(), 0);
  assert.deepEqual(
    await p.evaluate(() => [Object.entries(localStorage), Object.entries(sessionStorage)]),
    [[[baseline, '{"test":"sentinel"}']], [["test", "preview"]]],
  );
  console.log(
    "PASS definitions + applications persist, 3 fonts, gaps -6/9/10, 1/1.1/1.6 ratios, hints, zoom, guides, matched state, reset, back/forward, unsupported page, in-memory only",
  );
  await p.close();
}
async function corners(b) {
  for (const touch of [true, false]) {
    const p = await context(b, touch ? 390 : 1366, touch ? 844 : 768, true, touch);
    const wait = () => p.waitForSelector("main [data-paper]", { state: "detached" });
    for (const ed of versions) {
      await open(p, 0, ed, offline);
      await p.click("#reset");
      const corner = p.locator(".qr-next");
      if (touch) await corner.tap();
      else await corner.click();
      await p.waitForSelector("#activityHint");
      await p.click("#font2");
      if (!touch) {
        const { x, y, width, height } = await corner.boundingBox();
        const start = x + width / 2,
          mid = y + height / 2;
        await p.mouse.move(start, mid);
        await p.mouse.down();
        await p.mouse.move(start - 22, mid, { steps: 4 });
        await p.waitForSelector("[data-paper=lift]", { state: "attached" });
        await p.mouse.up();
        await wait();
        await at(p, 0, ed);
        await p.mouse.move(start, mid);
        await p.mouse.down();
        await p.mouse.move(start - 165, mid, { steps: 6 });
        await p.mouse.up();
      } else await corner.tap();
      await at(p, 1, ed);
      await wait();
      await p.locator(".qr-prev").press("Enter");
      await at(p, 0, ed);
      await wait();
    }
    await p.close();
    console.log(
      "PASS",
      touch ? "touch tap" : "mouse drag + cancel",
      "corner turns, keyboard return, all editions, local file",
    );
  }
}
async function checkUsage(b) {
  const p = await context(b, 1366, 768);
  await p.goto(host);
  eq(await p.locator("[data-ed]").count(), 2);
  const uses = () =>
    p.locator("main .usageTerm").evaluateAll((els) =>
      els.map((el) => {
        const d = el.querySelector("[data-concept]"),
          u = el.querySelector("[data-use]");
        return {
          key: el.dataset.key,
          definition: d.textContent,
          example: u.textContent,
          green: getComputedStyle(u).color,
          below: u.getBoundingClientRect().top >= d.getBoundingClientRect().bottom - 1,
          sameSize: getComputedStyle(u).fontSize === getComputedStyle(d).fontSize,
          explicit: el.querySelector("b").textContent,
        };
      }),
    );
  for (let i = 0; i < 3; i++) {
    let canonical, pos;
    for (const ed of versions) {
      await open(p, i, ed);
      const snapshot = await uses();
      const toolbar = await p.locator(".editions").boundingBox();
      if (pos)
        assert.ok(
          Math.abs(pos.x - toolbar.x) < 1 && Math.abs(pos.y - toolbar.y) < 1,
          "edition switch moved",
        );
      pos = toolbar;
      if (canonical) assert.deepEqual(snapshot, canonical);
      canonical = snapshot;
      assert.deepEqual(
        snapshot.map((v) => v.key),
        [["face", "font"], ["kern", "track"], ["hierarchy"]][i],
      );
      if (!i)
        assert.deepEqual(
          snapshot.map((v) => v.example),
          [
            "전시의 분위기에 어울리는 글자 모양을 고를 때 서체를 비교합니다.",
            "웹사이트에 쓸 때는 사용할 글자와 굵기가 폰트 파일에 들어 있는지 확인합니다.",
          ],
        );
      for (const t of snapshot) {
        eq(t.explicit, "쓰임");
        eq(t.green, "rgb(33, 91, 73)");
        assert.ok(t.sameSize && t.below && t.example.length > 12);
      }
      await p.click("#terms");
      assert.deepEqual(
        await p.locator("dialog .termDetail p").allTextContents(),
        snapshot.flatMap((t) => [t.definition, t.example]),
      );
      await p.click("#close");
      await p.click(["#font2", "#spaceMore", "[data-opt='1']"][i]);
      assert.deepEqual(await uses(), snapshot);
      await p.click("#reset");
      assert.deepEqual(await uses(), snapshot);
      await at(p, i, ed);
    }
  }
  await p.goto(host + "#type-5");
  await at(p, 0, 6);
  await p.close();
  console.log(
    "PASS same five in-line examples and definitions as glossary, matched green and size, persistent after activity and reset, two layouts only",
  );
}
async function archives(b) {
  for (const [ed, archive] of [
    ["4.3", process.env.A06_R43],
    ["5", process.env.A06_R5],
  ]) {
    if (!archive) continue;
    const original = await context(b, 1366, 768),
      replay = await context(b, 1366, 768);
    const content = async (page) =>
      page.locator("main").evaluate((el) => {
        const text = el.innerText.replace(/\s+/g, " ");
        const controls = [...el.querySelectorAll("button:not(.qr-corner),input")].map((c) => c.id);
        const samples = [...el.querySelectorAll("h1,.poster,#face,.av")].map((e) => {
          const r = e.getBoundingClientRect(),
            style = getComputedStyle(e);
          return [
            Math.round(r.width),
            Math.round(r.height),
            style.fontSize,
            style.fontWeight,
            style.color,
          ];
        });
        return { text, controls, samples };
      });
    for (const i of [0, 1, 2]) {
      // The 4.3 archive reads the URL only on document load.
      await original.goto("about:blank");
      await original.goto(pathToFileURL(path.resolve(archive)).href + "#page-" + (orig[i] * 2 + 1));
      await original.waitForSelector(`main[data-page="${orig[i]}"]`);
      await open(replay, i, ed);
      for (const p of [original, replay]) await stabilize(p);
      assert.deepEqual(await content(replay), await content(original), "archive " + ed + " " + i);
      for (const p of [original, replay]) {
        await p.click(["#font1", "#spaceMore", "[data-opt='1']"][i]);
        await stabilize(p);
      }
      assert.deepEqual(
        await content(replay),
        await content(original),
        "archive after activity " + ed + " " + i,
      );
    }
    await original.close();
    await replay.close();
    console.log(
      "PASS archive body, controls and headline/specimen metrics, before and after actions",
      ed,
    );
  }
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    await Promise.all([layout(b), exercise(b), corners(b), usage ? checkUsage(b) : archives(b)]);
    assert.deepEqual(problems, []);
    console.log("PASS no unapproved requests, page errors or console errors");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
