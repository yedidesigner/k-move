// Generate text, prompts, and an offline hand-off from the same design inputs.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname, basename } from "node:path";
import assert from "node:assert/strict";

const root = fileURLToPath(new URL("../", import.meta.url));
const path = (rel) => resolve(root, rel);
const read = (rel) => readFileSync(path(rel), "utf8").replaceAll("\r\n", "\n").trim();
const [mode] = process.argv.slice(2);
assert(["--check", "--write", "--export"].includes(mode), "Use --check, --write or --export");
const ds = "design-system/";
const data = JSON.parse(read(ds + "tokens.json"));
const { ui, art, grid, version, references, profiles } = data;
const entries = Object.entries;
const names = {
  espresso: "외곽선",
  chestnut: "원목 음영",
  maple: "원목",
  cream: "벽",
  blue: "패브릭",
  butter: "별과 조명",
  leaf: "잎",
  highlight: "빛",
};
const stamp = "K-MOVE · Project Quest v" + version;
const style = read(ds + "ART_DIRECTION.md")
  .split("## 모든 제작 도구가 공유할 기준")[1]
  .split("## 기존 게임 연결")[0]
  .trim();
assert(style.includes("2:1"));
const artLine = entries(art)
  .map(([key, hex]) => names[key] + " " + hex)
  .join(", ");
const ratio = `배치 시 바닥 한 칸 ${grid.tile.join("×")}px, 아바타 키 ${grid.avatarHeight}px, 문 ${grid.doorHeight}px, 책상 높이 ${grid.deskHeight}px다. 외곽선은 배치 크기에서 ${grid.outline.join("~")}px다. 이 숫자를 그림에 쓰지 않는다.`;
const base = `${stamp} · 공통 기준
${style.replaceAll("**", "")}
- 색 기준 — ${artLine}. 소재에 맞는 색만 쓴다.
- 비율 — ${ratio}`;
const alpha =
  "바깥쪽은 실제 알파 투명으로 비우고 네 변에 최소 4% 여백을 둔다. 흰 배경이나 바둑판을 그리지 않는다.";
const out = (id, p) =>
  `${p.canvas.join("×")}px sRGB PNG 한 장을 목표로 한다. ${id === "finish" ? "전체가 불투명한 재질 원본이다." : alpha} 이미지에 맞춤 규격을 표시하지 않는다.`;
const intro = `붙여 넣은 요청에 맞춰 게임용 픽셀아트 이미지 한 장을 만들어 줘. 첨부 자료는 그림체와 비율을 확인하는 용도야. 도감 전체를 다시 그리지 말고 아래 대상만 그려 줘.`;
const refNames = (p) => p.refs.map((key) => basename(references[key].src)).join(", ");
const brief = (id, p) =>
  [intro, "제작 대상 — " + p.example, "참고 원본 — " + refNames(p), p.rule, out(id, p), base].join(
    "\n\n",
  );
const refIndex = entries(references)
  .map(([, r]) => basename(r.src) + " · " + r.label)
  .join("\n");
const gem = `${stamp}
사용자가 요청한 방 또는 물건을 게임용 픽셀아트 이미지 한 장으로 만든다. 사용자가 프롬프트나 검수를 요청하면 그 작업만 한국어로 수행한다. 첨부한 시트를 통째로 복제하지 않는다. 아래 파일명과 용도에 맞는 자료만 참고한다. 기본 아바타는 크기와 그림체 참고용이다. 필요한 이미지가 없으면 해당 파일만 요청한다.

${refIndex}

${base}

${entries(profiles)
  .map(([id, p]) => p.label + " · " + refNames(p) + "\n" + p.rule + " " + out(id, p))
  .join("\n\n")}

방향은 화면 기준으로 se 오른쪽 아래, sw 왼쪽 아래, ne 오른쪽 위, nw 왼쪽 위다. 첫 시안은 한 방향만 만든다. 알파·치수·배치를 확인하려면 실제 파일이 필요하다.`;

const web = {
  name: "k-move-project-quest",
  description:
    "K-MOVE Project Quest의 빈 방, 복층, 가구, 인테리어 소품과 디자인 도구를 같은 픽셀아트 스타일로 제작할 때 사용합니다. K-MOVE 공간·에셋 이미지 생성과 프롬프트 작성, 시안 검수에만 사용합니다.",
  guide: `K-MOVE · Project Quest 디자인 시스템 v${version}
작업을 시작할 때 첨부한 GEM.txt를 읽고 그 안의 공통 규격과 요청 유형별 기준을 적용한다. 대화는 한국어로 진행한다. 학생 자료나 계정 정보는 사용하지 않는다.

1. 사용자가 요청한 종류에 맞는 원본만 골라서 시각적으로 참조한다. room-basic.png는 빈 단층, room-loft.png는 계단과 난간이 있는 빈 복층, furniture.png는 가구와 문·창문, decor.png는 소품과 작업 도구, base-smile.webp는 아바타의 스타일과 키 기준이다. 캐릭터를 배경에 자동으로 넣지 않는다.
2. 밝은 원목과 크림 벽, 블루와 버터 옐로 포인트, 진한 갈색 외곽선, 오른쪽 위 광원, 2:1 평행 투영을 유지한다. 바닥 1칸은 ${grid.tile.join("×")}px, 배치 기준 키는 아바타 ${grid.avatarHeight}px, 문 ${grid.doorHeight}px, 책상 높이 ${grid.deskHeight}px다. 방은 벽과 바닥, 복층의 구조물만 남긴다. 단일 가구와 소품은 한 번에 한 방향 한 점을 그린다. 문과 창문은 설치할 벽의 기울기를 따른다.
3. 이미지 요청은 해당 이미지 한 장을 생성한다. 방과 물건은 바깥쪽이 투명한 PNG에 네 변 여백 4% 이상, 마감재는 예외로 정면의 불투명 반복 패턴이다. 프롬프트만 요청하면 복사할 최종 문구와 필요한 참조 파일명만 준다. 검수 요청 시 실제 확인한 항목과 수정할 부분을 구분한다.
4. 생성 기능이나 첨부 이미지에 접근할 수 없으면 그 한계를 알리고 이미지 생성 채팅에 바로 붙여넣을 프롬프트와 필요한 파일명을 제공한다. 픽셀 치수, 알파, 게임 배치, GitHub 반영을 확인하지 않았다면 완료로 표현하지 않는다.`,
};
const setup = `# Gemini 웹 · ${web.name}

[Gemini 설정](https://gemini.google.com/customize/skills)에서 **${web.name} → 기능 작업 → 지금 사용**을 선택한다. 입력창에 이름이 표시되면 원하는 작업을 입력한다.

> K-MOVE 작업실의 왼쪽 벽에 달 원목 창문을 한 점 만들어 줘.

계정에 아직 설정이 없다면 **만들기 → 수동으로 만들기**를 선택한다. 아래 세 항목을 채우고 [GEM.txt](GEM.txt)와 [원본 이미지 5장](README.md)을 파일로 첨부한 뒤 저장한다. GitHub의 파일을 갱신해도 첨부된 사본은 바뀌지 않는다. 기존 항목에서 바뀐 파일과 지침을 교체하고 저장한다.

## 이름

${web.name}

## 설명

${web.description}

## 요청 사항

${web.guide}`;

const colors = `# 색과 서체 · v${version}

방은 따뜻한 목재와 밝은 벽을 크게 잡는다. 작은 별, 조명, 쿠션 등 시선을 모을 곳에만 노란색을 쓴다. 각 HEX 값은 재질별 기준 색이다. 하이라이트와 음영은 같은 재질 안에서 조절한다.

| 아트 토큰 | 용도 | sRGB |
| --- | --- | --- |
${entries(art)
  .map(([k, v]) => `| ${k} | ${names[k]} | ${v} |`)
  .join("\n")}

## 현재 운영 UI

[Quest 스타일](../src/quest/app/globals.css)의 :host 변수를 우선 사용한다. [폰트](../src/quest/app/fonts.css)는 제목·버튼에 Galmuri11(${ui.pixel}), 본문·검색·긴 설명에는 Pretendard(${ui.base})를 쓴다. 테두리는 2~3px, 키보드 포커스는 3px 외곽선과 3px 간격을 유지한다. 작은 아이콘 버튼에도 접근 가능한 이름을 둔다.

| 토큰 | 값 |
| --- | --- |
${entries(ui)
  .filter(([key]) => !["project", "portfolio"].includes(key))
  .map(([key, v]) => "| --" + key + " | " + v + " |")
  .join("\n")}
| 포트폴리오 | ${ui.portfolio} |
| 프로젝트 1~7 | ${ui.project.join(" · ")} |

진행 상태는 색과 문구를 함께 쓴다. 기존 차트와 SHOP이 같은 색을 다른 의미로 사용하지 않게 점검한다. 방의 목재색은 UI 글자색과 분리한다.

원본은 [tokens.json](tokens.json)이다. 이 표는 kit.mjs로 갱신한다.`;

const prompts = `# Gemini 이미지 제작 · v${version}

원하는 유형에서 원본 이미지를 내려받아 함께 첨부한 뒤 블록 전체를 복사하세요. ‘제작 대상’만 원하는 내용으로 바꿉니다. 그림은 한 번에 한 방향, 한 점씩 만듭니다. 반복해서 쓸 때는 [Gemini 웹 설정](GEMINI_WEB.md)을 이용하세요.

${entries(profiles)
  .map(
    ([id, p]) => `## ${p.label}

${p.refs
  .map((key) => {
    const r = references[key];
    return "[" + r.label + "](../" + r.src + ")";
  })
  .join(" · ")}

~~~text
${brief(id, p)}
~~~`,
  )
  .join("\n\n")}`;

function sync(rel, source) {
  const content = source.trim() + "\n";
  if (mode === "--write") {
    mkdirSync(dirname(path(rel)), { recursive: true });
    writeFileSync(path(rel), content);
  } else
    assert.equal(
      readFileSync(path(rel), "utf8").replaceAll("\r\n", "\n") === content,
      true,
      rel + " differs. Run --write and review the changes.",
    );
}
function checkSources() {
  const css = read("src/quest/app/globals.css").toLowerCase();
  const fonts = read("src/quest/app/fonts.css");
  const diagram = read(ds + "ISOMETRIC.md");
  for (const n of [
    grid.tile.join("px, 세로 ") + "px",
    grid.floor.join("×") + "칸",
    grid.avatarHeight + "px",
    grid.doorHeight + "px",
    grid.deskHeight + "px",
    grid.outline.join("~") + "px",
  ])
    assert(diagram.includes(n), "Review ISOMETRIC.md width, height and scale: " + n);
  assert(read("GEMINI.md").includes("@./AGENTS.md"));
  const review = read(".gemini/commands/quest/review.toml");
  for (const [, ref] of review.matchAll(/@\{([^}]+)\}/g)) assert(existsSync(path(ref)), ref);
  const example = JSON.parse(read(ds + "example/furniture-maple-desk-sw-v01.json"));
  assert.deepEqual(example.canvas, profiles.furniture.canvas);
  assert.equal(example.designVersion, version, "Review example for this version");
  assert.equal(grid.tile[0], grid.tile[1] * 2);
  for (const [key, v] of entries(ui)) {
    if (key === "project" || key === "portfolio") continue;
    assert(css.includes("--" + key + ": " + v.toLowerCase()), "Quest UI drift: " + key);
  }
  for (const key of ["pixel", "base"]) assert(fonts.includes("font-family: " + ui[key] + ";"));
  [ui.portfolio, ...ui.project].forEach((hex, i) =>
    assert(
      css.includes(
        (i ? ".tone" + (i - 1) : ".portfolio") + " {\n  --paint: " + hex.toLowerCase() + ";",
      ),
      "Chart drift " + hex,
    ),
  );
  for (const [key, value] of entries(art)) assert(names[key] && /^#[A-F0-9]{6}$/.test(value), key);
  for (const [key, r] of entries(references)) {
    assert(
      /^(design-system\/references\/[a-z-]+\.png|public\/quest\/base-smile\.webp)$/.test(r.src),
    );
    const buf = readFileSync(path(r.src));
    if (key === "avatar") {
      assert.equal(buf.toString("ascii", 8, 16), "WEBPVP8L");
      const bits = buf.readUInt32LE(21);
      assert.deepEqual([(bits & 16383) + 1, ((bits >>> 14) & 16383) + 1], r.px);
    } else {
      assert.equal(buf.toString("hex", 0, 8), "89504e470d0a1a0a");
      assert.deepEqual([buf.readUInt32BE(16), buf.readUInt32BE(20)], r.px);
      assert.equal(buf[24], 8, r.src);
      assert.equal(buf[25], 6, "RGBA " + r.src);
    }
  }
  for (const [id, p] of entries(profiles)) {
    assert(
      /^[a-z]+$/.test(id) &&
        p.example &&
        p.rule &&
        p.refs.length > 0 &&
        p.refs.every((k) => Object.hasOwn(references, k)),
      id,
    );
    assert(p.canvas.length === 2 && p.canvas.every((n) => Number.isInteger(n) && n > 0));
  }
}
checkSources();
const markdown = (content) =>
  "<!-- prettier-ignore-start -->\n\n" + content + "\n\n<!-- prettier-ignore-end -->";
sync(ds + "COLOR.md", markdown(colors));
sync(ds + "GEM.txt", gem);
sync(ds + "GEMINI_WEB.md", markdown(setup));
sync(ds + "PROMPTS.md", markdown(prompts));
for (const [id, p] of entries(profiles)) {
  sync(
    ".gemini/commands/quest/" + id + ".toml",
    `description = "Project Quest · ${p.label} 이미지 프롬프트"
prompt = """
아래 기준과 참고 이미지를 반영해 Gemini 이미지 생성에 붙여넣을 한국어 프롬프트 한 개만 출력하세요. 이미지 생성이나 파일 수정은 하지 마세요. 대상이 비어 있으면 예시를 사용하세요.
${brief(id, p)}
사용자가 지정한 제작 대상 (예시 대체) — {{args}}
${p.refs.map((key) => "@{" + references[key].src + "}").join("\n")}
"""`,
  );
}
for (const file of [
  "README.md",
  "GEMINI.md",
  "AGENTS.md",
  ...["README", "ISOMETRIC", "ASSET_RULES", "ART_DIRECTION", "COLOR", "PROMPTS", "GEMINI_WEB"].map(
    (k) => ds + k + ".md",
  ),
]) {
  for (const [, href] of read(file).matchAll(/\]\(([^)#]+)\)/g)) {
    if (!href.startsWith("https://"))
      assert(existsSync(resolve(dirname(path(file)), href)), file + " missing link " + href);
  }
}
if (mode === "--export") {
  const folder = path("dist/K-MOVE_Gemini");
  mkdirSync(folder, { recursive: true });
  for (const file of [
    "favicon.svg",
    "Galmuri11-Bold.woff2",
    "Galmuri-OFL.txt",
    "PretendardVariable.woff2",
    "Pretendard-OFL.txt",
  ])
    copyFileSync(path("public/quest/" + file), resolve(folder, file));
  for (const r of Object.values(references))
    copyFileSync(path(r.src), resolve(folder, basename(r.src)));
  writeFileSync(resolve(folder, "GEM.txt"), gem + "\n");
  writeFileSync(
    resolve(folder, "PROMPTS.txt"),
    entries(profiles)
      .map(([id, p]) => p.label + "\n\n" + brief(id, p))
      .join("\n\n————\n\n"),
  );
  const bundle = {
    version,
    art,
    names,
    web,
    profiles: entries(profiles).map(([id, p]) => ({ ...p, id, brief: brief(id, p) })),
    images: entries(references).map(([id, r]) => ({ id, label: r.label, file: basename(r.src) })),
  };
  const html = read(ds + "studio/index.html")
    .replace("/* STYLE */", () => read(ds + "studio/style.css"))
    .replace("/* UI */", "--ink: " + ui.ink + "; --blue: " + ui.link + ";")
    .replace("/* APP */", () => read(ds + "studio/app.js"))
    .replace("/* DATA */", () => JSON.stringify(bundle).replaceAll("<", "\\u003c"));
  writeFileSync(resolve(folder, "START.html"), html);
  console.log("Exported", folder);
}
console.log(stamp, mode, "OK");
