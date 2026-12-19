const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs/promises");
const url = require("node:url").pathToFileURL(
  process.argv[2] || path.resolve(__dirname, "../../dist/curriculum/QUEST_STEP12-14_Review.html"),
).href;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    for (const width of [320, 390, 820, 1366]) {
      const p = await b.newPage({ offline: true, viewport: { width, height: 850 } });
      const errors = [];
      p.setDefaultTimeout(4000);
      p.on("request", (r) => {
        if (r.url() !== url) errors.push("Request " + r.url().split(":")[0]);
      });
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text().slice(0, 150));
      });
      await p.goto(url);
      const click = (s) => p.locator(s).first().click();
      const tab = (t) => click('nav [data-page="' + t + '"]');
      const valid = async () =>
        assert(
          await p.evaluate(
            () =>
              document.documentElement.scrollWidth <= innerWidth + 1 &&
              [...document.querySelectorAll("dialog[open],button,p")].every(
                (x) => x.scrollWidth <= x.clientWidth + 2,
              ),
          ),
        );
      await valid();
      await click("main [data-page=rows]");
      assert.match(await p.innerText("#count"), /총 30건/);
      await tab("overview");
      await click("main [data-page=books]");
      assert.equal(await p.locator(".card").count(), 6);
      await click(".card");
      await valid();
      await click("#inside .links button");
      await valid();
      await click("#back");
      await click("#close");
      await tab("units");
      assert.equal(await p.locator(".card").count(), 34);
      assert.equal(await p.locator("[data-key=A05],[data-key=A07]").count(), 0);
      await click("[data-key=A06]");
      assert.match(await p.innerText("#inside"), /좋은 디자인을 만드는 33가지/);
      assert.match(await p.innerText("#inside"), /PDF 116/);
      await valid();
      await click("#close");
      await tab("pairs");
      assert.equal(await p.locator(".pair").count(), 17);
      await tab("rows");
      await click('[data-move="1"]');
      assert.match(await p.innerText("#count"), /21–40/);
      await p.selectOption("#choice", "실습 설정 확인");
      assert.match(await p.innerText("#count"), /195/);
      await valid();
      await click("#reset");
      await p.fill("#q", "햄버거 메뉴");
      await click('[data-key="glossary:hamburger-menus"]');
      await valid();
      assert.match(await p.innerText("#inside"), /표제 반복/);
      await click("#jump");
      await p.selectOption("#decision", "수정 요청");
      await p.fill("#comment", "<img src=x> 예시 교체");
      await click("#apply");
      await tab("notes");
      assert.match(await p.innerText("#list"), /<img src=x>/);
      const downloaded = p.waitForEvent("download");
      await click("#save");
      const file = await (await downloaded).path();
      assert.equal(
        JSON.parse(await fs.readFile(file, "utf8")).notes[0].key,
        "glossary:hamburger-menus",
      );
      await p.reload();
      await p.setInputFiles("#file", file);
      await p.waitForSelector(".pair");
      assert.match(await p.innerText("#list"), /수정 요청/);
      await p.setInputFiles("#file", {
        name: "invalid.json",
        mimeType: "application/json",
        buffer: Buffer.from("{}"),
      });
      await p.waitForFunction(() =>
        document.querySelector("#status").textContent.includes("판에 맞는"),
      );
      assert.equal(await p.locator(".pair").count(), 1);
      await p.setInputFiles("#file", {
        name: "previous.json",
        mimeType: "application/json",
        buffer: Buffer.from(
          JSON.stringify({
            schema: "review-notes/v1",
            revision: "f711e7d5b9fcc2c5",
            notes: [
              { key: "A06", status: "확인", note: "유지" },
              { key: "A05", status: "확인", note: "제외" },
            ],
          }),
        ),
      });
      await p.waitForFunction(() =>
        document.querySelector("#status").textContent.includes("1판에서"),
      );
      assert.equal(await p.locator(".pair").count(), 2);
      if (width === 320 || width === 1366) {
        const total = await p.evaluate(async () => {
          let n = 0;
          const view = document.querySelector("#view");
          const sweep = async (tab, cls) => {
            document.querySelector('nav [data-page="' + tab + '"]').click();
            do {
              for (const el of document.querySelectorAll("#list " + cls)) {
                const close = new Promise((res) =>
                  view.addEventListener("close", () => res(), { once: true }),
                );
                el.click();
                if (
                  !view.open ||
                  !view.querySelector("#apply") ||
                  !view.querySelector("#subject").textContent ||
                  view.scrollWidth > view.clientWidth + 1
                )
                  throw Error("Detail " + el.dataset.key);
                n++;
                view.close();
                await close;
              }
              const next = document.querySelector('[data-move="1"]:enabled');
              if (!next) break;
              next.click();
            } while (true);
          };
          await sweep("rows", ".line");
          await sweep("books", ".card");
          await sweep("units", ".card");
          return n;
        });
        assert.equal(total, 470);
      }
      assert.deepEqual(errors, []);
      console.log(
        "PASS",
        width,
        "offline navigation, filters, notes round trip and invalid import",
        width === 320 || width === 1366 ? " + 470 detail sheets" : "",
      );
      await p.close();
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
