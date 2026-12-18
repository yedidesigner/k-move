const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const p = await b.newPage({
      viewport: { width: Number(process.argv[3] || 320), height: Number(process.argv[4] || 568) },
      reducedMotion: "reduce",
      offline: true,
    });
    const assert = require("node:assert/strict");
    let errors = [];
    p.on("pageerror", (e) => errors.push(e.message.slice(0, 150)));
    p.on("requestfailed", (r) => errors.push(r.url().slice(0, 120)));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 100));
    });
    await p.addInitScript({ path: require.resolve("./print-check.cjs") });
    await p.goto(
      require("node:url").pathToFileURL(
        process.argv[2] ||
          require("node:path").resolve(__dirname, "../../dist/quest-offline/index.html"),
      ).href + "?resources",
    );
    await p.getByRole("button", { name: /^학습자료 \d+$/ }).click();
    await p.waitForSelector("[data-guide]");
    const total = Number(
      (await p.getByRole("button", { name: /^학습자료 \d+$/ }).innerText()).split(" ").pop(),
    );
    const audit = await p.evaluate(async () => {
      const root = document.querySelector("#root").lastElementChild.shadowRoot;
      const delay = () => new Promise((r) => setTimeout(r, 0));
      const q = (s) => root.querySelector(s);
      const get = async (s) => {
        for (let i = 0; i < 600; i++) {
          if (q(s)) return q(s);
          await delay();
        }
        throw Error(
          "Missing " +
            s +
            " " +
            ids.at(-1) +
            " " +
            root.querySelector(".quest-screen")?.innerText?.slice(0, 120),
        );
      };
      let sheets = 0;
      const ids = [],
        wide = [],
        empty = [],
        noImage = [];
      let count = 0,
        slides = 0,
        maps = 0,
        visuals = 0,
        sections = 0,
        links = 0,
        refs = 0;
      const inspect = async (id, part) => {
        if (document.documentElement.scrollWidth > innerWidth + 1)
          wide.push([id, part, document.documentElement.scrollWidth]);
        for (const image of root.querySelectorAll(".ql-reader img"))
          try {
            await image.decode();
          } catch {
            noImage.push([id, image.src.slice(-60)]);
          }
      };
      for (let page = 1; page <= Number(q(".ql-breakdown progress").max); page++) {
        let terms = Array.from(root.querySelectorAll("[data-guide]"), (b) => b.dataset.guide);
        for (let id of terms) {
          if (ids.includes(id)) throw Error("Duplicate " + id);
          ids.push(id);
          (await get('[data-guide="' + id + '"]')).click();
          await get(".qr-count");
          await document.fonts.ready;
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          window.checkPrint(root, id, wide, empty);
          if (!q(".study-guide") || !q(".ql-mission section")) empty.push(id);
          const stage = q(".qr-stage").getBoundingClientRect();
          let sheet = 0;
          for (const jump of root.querySelectorAll(".qr-toc [data-jump]")) {
            sheet++;
            sheets++;
            jump.click();
            await delay();
            const key = jump.dataset.jump;
            const paper = q('.qr-stage [data-sheet="' + sheet + '"]');
            if (
              !paper ||
              !q(
                '.qr-stage .qr-content[data-leaf="' +
                  key.replace(/-\d+-continued$/, "") +
                  '"]:not([inert])',
              )
            )
              empty.push([id, key, sheet]);
            const box = q(".qr-stage").getBoundingClientRect();
            if (Math.abs(box.height - stage.height) > 1 || Math.abs(box.width - stage.width) > 1)
              wide.push([id, key, "size"]);
            if (key.endsWith("-continued")) continue;
            if (["opening", "decision", "exercise"].includes(key)) count++;
            if (key === "visual") {
              await get(".study-guide-visual");
              visuals++;
            }
            await inspect(id, key);
          }
          sections += root.querySelectorAll(".study-section-body").length;
          if (!q(".study-references")) throw Error(id + " references");
          q(".study-references summary").click();
          await delay();
          refs += root.querySelectorAll(".study-references li").length;
          links += root.querySelectorAll(".ql-related button").length;
          await inspect(id, "references");
          const player = q("[data-jump=map], [data-jump=lecture]");
          if (player) {
            q(".qr-options button").click();
            player.click();
            await delay();
            q(".qr-content[data-wide] .qr-magnify").click();
            await delay();
          }
          const select = q(".ai-player-controls select");
          if (select) {
            for (const opt of select.options) {
              select.value = opt.value;
              select.dispatchEvent(new Event("change", { bubbles: true }));
              await delay();
              if (select.value !== opt.value) throw Error("slide");
              await inspect(id, opt.value);
              slides++;
            }
          }
          if (q(".lifecycle-canvas img")) {
            for (const label of ["기본 개념", "상세 개념"]) {
              const control = [...root.querySelectorAll(".ql-lesson button")].find(
                (b) => b.textContent === label,
              );
              control.click();
              await delay();
              if (control.getAttribute("aria-pressed") !== "true") throw Error("map");
              await inspect(id, label);
              maps++;
            }
          }
          q("dialog[open] .qr-plate-bar button")?.click();
          q(".ql-head button").click();
          await get(".ql-results button");
        }
        let next = q(".ql-pages button:last-child");
        if (!next || next.disabled) break;
        next.click();
        await delay();
      }
      return {
        n: ids.length,
        sheets,
        count,
        slides,
        maps,
        visuals,
        sections,
        refs,
        links,
        wide: wide.slice(0, 18),
        wideTotal: wide.length,
        empty,
        noImage,
      };
    });
    console.log(JSON.stringify(audit).slice(0, 1200));
    assert.equal(total, 30);
    assert.equal(audit.n, total);
    assert.equal(audit.maps, 2);
    assert.equal(audit.slides, 20);
    assert.equal(audit.wideTotal, 0);
    assert.equal(audit.count, 3 * total);
    assert.deepEqual(audit.empty, []);
    assert.deepEqual(audit.noImage, []);
    assert.deepEqual([audit.visuals, audit.sections, audit.refs, audit.links], [28, 134, 83, 224]);
    p.setDefaultTimeout(5500);
    const search = p.getByLabel("학습자료 및 용어 검색");
    const button = (name) => p.getByRole("button", { name, exact: true });
    await search.fill("서비스 개발 전체 과정");
    await p.locator('[data-guide="service-development-lifecycle"]').click();
    await button("책 목차").click();
    await p.locator("[data-jump=map]").click();
    await button("서비스 개발 지도 열기").click();
    await button("상세 개념").click();
    const canvas = p.locator(".lifecycle-viewport");
    await canvas.focus();
    await p.keyboard.press("ArrowRight");
    await p.locator(".lifecycle-stage-nav button:nth-child(2)[aria-pressed=true]").waitFor();
    const art = p.locator(".lifecycle-canvas");
    await p.waitForTimeout(360);
    const geometry = () => art.evaluate((e) => e.style.transform);
    const initial = await geometry();
    await canvas.hover();
    await p.mouse.wheel(0, -115);
    await p.waitForTimeout(420);
    const zoomed = await geometry();
    assert.notEqual(zoomed, initial);
    await button("확대 화면 닫기").click();
    await p.locator(".ql-related button").first().click();
    await button("← 읽던 학습자료").click();
    await p.waitForTimeout(420);
    await button("서비스 개발 지도 열기").click();
    await p.waitForTimeout(400);
    assert.equal(await geometry(), zoomed);
    await button("전체화면").click();
    await button("전체화면 종료").click();
    await button("확대 화면 닫기").click();
    await button("← 목록").click();
    await search.fill("AI 핵심");
    await p.locator('[data-guide="ai-core-terms"]').click();
    await button("책 목차").click();
    await p.locator("[data-jump=lecture]").click();
    await button("AI 핵심 강의 열기").click();
    const slides = p.locator(".ai-player-controls select");
    await slides.selectOption("11");
    await button("전체 화면").click();
    await button("전체 화면 종료").click();
    await button("확대 화면 닫기").click();
    await p.locator(".ql-related button").first().click();
    await button("← 읽던 학습자료").click();
    assert.equal(await slides.inputValue(), "11");
    console.log("PASS map keyboard, zoom, fullscreen and resume, AI fullscreen and slide resume");
    await p.goto(p.url() + "&teacher");
    await p.getByText("강사 · 학습자료 수정 테스트", { exact: true }).click();
    const list = p.getByLabel("편집할 학습자료");
    const ids = await list
      .locator("option")
      .evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
    for (const id of ids) {
      await list.selectOption(id);
      const valid = await p
        .locator(".qa-editor form")
        .first()
        .evaluate((f) => f.checkValidity());
      assert.ok(valid, id + " editor");
    }
    assert.equal(ids.length, 30);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    console.log("PASS 30 instructor forms at " + p.viewportSize().width + "px");
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.log(e.message.slice(0, 380));
  process.exit(1);
});
