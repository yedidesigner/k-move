// Generate text, prompts, and an offline hand-off from the same design inputs (v2.0 SSOT).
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
const { ui, art, grid, v2, version, references, profiles } = data;
const entries = Object.entries;
const names = {
  outline: "코코아 브라운 외곽선",
  woodDark: "딥우드 · 음영",
  woodLight: "내추럴 우드",
  cream: "크림 · 아이보리 배경",
  card: "크림 카드 배경",
  peach: "파스텔 피치",
  sage: "파스텔 세이지",
  sky: "파스텔 스카이",
  butter: "버터 옐로우",
  bookInk: "도서 표지 제목 잉크",
};
const stamp = "K-MOVE · Project Quest v" + version;
const v2Doc = read(v2.spec);
assert(v2Doc.includes("30° 아이소메트릭") && v2Doc.includes("#4A3528"));
const artLine = entries(art)
  .map(([key, hex]) => names[key] + " " + hex)
  .join(", ");
const ratio = `30° 아이소메트릭 2:1 바닥 격자(${grid.floor.join("×")}칸), 1칸 ${grid.tile.join("×")}px, 아바타·반려동물 2~2.5등신 치비 비율(512×512 기준 발 접지점 x 50%, y 88%). 외곽선은 균일한 코코아 브라운(${art.outline})을 유지한다.`;
const base = `${stamp} · v2.0 공통 기준 (ART_DIRECTION_V2.md)
- 화풍 — 따뜻한 2.5D 아이소메트릭 플랫 일러스트 (깔끔한 벡터형 선화 + 맑은 셀 셰이딩, 픽셀아트 도트·순흑색 외곽선 금지)
- 광원 — 우상단 단일 광원 고정. 1단계 기본색 + 1단계 그림자색 + 부드러운 접촉 그림자
- 색 기준 — ${artLine}. 소재에 맞는 색만 쓴다.
- 비율 — ${ratio}`;
const alpha =
  "바깥쪽은 실제 알파 투명으로 비우고 흰 테두리(할로)나 배경 패턴을 넣지 않는다.";
const out = (id, p) =>
  `${p.canvas.join("×")}px 8-bit RGBA sRGB PNG 한 장을 목표로 한다. ${id === "finish" ? "전체가 불투명한 재질 원본이다." : alpha} 이미지에 치수나 가이드 텍스트를 표시하지 않는다.`;
const intro = `붙여 넣은 요청에 맞춰 K-MOVE Project Quest v2.0용 2.5D 아이소메트릭 플랫 일러스트 이미지 한 장을 만들어 줘. 첨부 자료는 공간 구조와 비율 참고용이며, 픽셀아트가 아닌 깔끔한 벡터형 선화 + 맑은 셀 셰이딩으로 아래 대상만 그려 줘.`;
const refNames = (p) => p.refs.map((key) => basename(references[key].src)).join(", ");
const brief = (id, p) =>
  [intro, "제작 대상 — " + p.example, "참고 자료 — " + refNames(p), p.rule, out(id, p), base].join(
    "\n\n",
  );
const refIndex = entries(references)
  .map(([, r]) => basename(r.src) + " · " + r.label)
  .join("\n");
const gem = `${stamp}
사용자가 요청한 방, 가구, 소품, 캐릭터를 K-MOVE Project Quest v2.0 기준(따뜻한 2.5D 아이소메트릭 플랫 일러스트)의 PNG 한 장으로 만든다. 사용자가 프롬프트나 검수를 요청하면 그 작업만 한국어로 수행한다. v1 픽셀아트와 일러스트를 혼용하지 않는다. 필요한 이미지가 없으면 해당 파일만 요청한다.

${refIndex}

${base}

${entries(profiles)
  .map(([id, p]) => p.label + " · " + refNames(p) + "\n" + p.rule + " " + out(id, p))
  .join("\n\n")}

방향은 30° 아이소메트릭(2:1 정대칭 다이아몬드)을 고정한다. 알파·치수·접지점 배치를 확인하려면 실제 파일이 필요하다.`;

const web = {
  name: "k-move-project-quest",
  description:
    "K-MOVE Project Quest v2.0의 빈 작업실, 나만의 서재, 가구, 탁상 소품, 아바타와 반려동물을 따뜻한 2.5D 아이소메트릭 플랫 일러스트 스타일로 제작할 때 사용합니다.",
  guide: `K-MOVE · Project Quest 디자인 시스템 v${version}
작업을 시작할 때 첨부한 GEM.txt와 ART_DIRECTION_V2.md의 Style Lock 규칙을 적용한다. 대화는 한국어로 진행한다. 학생 자료나 계정 정보는 사용하지 않는다.

1. 화풍은 따뜻한 2.5D 아이소메트릭 플랫 일러스트(깔끔한 벡터형 선화 + 맑은 셀 셰이딩)로 고정한다. 픽셀 도트 계단선, 수채화 번짐, 순흑색(#000000) 외곽선을 사용하지 않는다.
2. 외곽선은 균일한 진한 코코아 브라운(${art.outline}), 배경·카드는 크림 아이보리(${art.cream}/${art.card}), 원목은 내추럴 우드(${art.woodLight}/${art.woodDark}), 포인트는 저채도 파스텔(피치·세이지·스카이·버터 옐로우)과 우상단 단일 광원을 유지한다.
3. 30° 아이소메트릭(2:1 정대칭 8×8 바닥 격자)을 유지하며 모든 개별 오브젝트는 투명 배경 8-bit RGBA PNG로 출력한다. 반려동물과 아바타는 512×512 공통 캔버스(발 접지점 x 50%, y 88%)로 통일한다.
4. 생성 기능이나 첨부 이미지에 접근할 수 없으면 그 한계를 알리고 바로 붙여넣을 프롬프트와 파일명만 제공한다. 실제 확인하지 않은 PNG 치수·알파·게임 배치·GitHub 반영을 완료로 보고하지 않는다.`,
};
const setup = `# Gemini 웹 · ${web.name}

[Gemini 설정](https://gemini.google.com/customize/skills)에서 **${web.name} → 기능 작업 → 지금 사용**을 선택한다. 입력창에 이름이 표시되면 원하는 작업을 입력한다.

> K-MOVE 작업실의 5단 원목 책장(2×1칸)을 v2.0 2.5D 아이소메트릭 플랫 일러스트로 만들어 줘.

계정에 아직 설정이 없다면 **만들기 → 수동으로 만들기**를 선택한다. 아래 세 항목을 채우고 [GEM.txt](GEM.txt)와 [ART_DIRECTION_V2.md](ART_DIRECTION_V2.md)를 함께 참고해 저장한다.

## 이름

${web.name}

## 설명

${web.description}

## 요청 사항

${web.guide}`;

const colors = `# 색과 서체 · v${version}

v2.0은 따뜻한 크림·아이보리 배경과 내추럴 우드, 진한 코코아 브라운 외곽선, 저채도 파스텔 포인트를 사용한다. 픽셀 폰트(Galmuri11)는 UI에서 제거하고 Pretendard(${ui.base})로 통일한다.

| 아트 토큰 | 용도 | sRGB |
| --- | --- | --- |
${entries(art)
  .map(([k, v]) => `| ${k} | ${names[k]} | ${v} |`)
  .join("\n")}

## 현재 운영 UI (v2.0)

[Quest 스타일](../src/quest/app/globals.css)의 :host 변수를 우선 사용한다. [폰트](../src/quest/app/fonts.css)는 CLASS LMS와 동일한 가독성을 위해 Pretendard(${ui.base})를 사용한다. 테두리는 1.5~2px 브라운/샌드 톤과 둥근 모서리(16~24px), 활성·비활성 버튼의 충분한 명도 대비를 유지한다.

| 토큰 | 값 |
| --- | --- |
${entries(ui)
  .filter(([key]) => !["project", "portfolio"].includes(key))
  .map(([key, v]) => "| --" + key + " | " + v + " |")
  .join("\n")}
| 포트폴리오 (간트차트 유지) | ${ui.portfolio} |
| 프로젝트 1~7 (간트차트 유지) | ${ui.project.join(" · ")} |

진행 상태는 색과 문구를 함께 쓴다. 기존 간트차트 팔레트(.portfolio, .tone0~6)는 v2.0에서도 그대로 보존한다.

원본은 [tokens.json](tokens.json)과 [ART_DIRECTION_V2.md](ART_DIRECTION_V2.md)이다. 이 표는 kit.mjs로 갱신한다.`;

const prompts = `# Gemini 이미지 제작 · v${version}

v2.0 공식 기준([ART_DIRECTION_V2.md](ART_DIRECTION_V2.md))에 맞춘 프롬프트입니다. ‘제작 대상’만 원하는 내용으로 바꿔 복사하세요. 반복해서 쓸 때는 [Gemini 웹 설정](GEMINI_WEB.md)을 이용하세요.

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

function checkPngRgba(relPath, expectedPx) {
  const buf = readFileSync(path(relPath));
  assert.equal(buf.toString("hex", 0, 8), "89504e470d0a1a0a", "Invalid PNG header: " + relPath);
  assert.deepEqual([buf.readUInt32BE(16), buf.readUInt32BE(20)], expectedPx, "Dimension mismatch: " + relPath);
  assert.equal(buf[24], 8, "Bit depth must be 8: " + relPath);
  assert.equal(buf[25], 6, "Color type must be RGBA(6): " + relPath);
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
  assert.equal(grid.tile[0], grid.tile[1] * 2);

  // Verify v2.0 UI CSS variables in globals.css
  for (const [key, v] of entries(ui)) {
    if (key === "project" || key === "portfolio") continue;
    assert(css.includes("--" + key + ": " + v.toLowerCase()), "Quest UI v2 drift: " + key);
  }
  assert(fonts.includes("font-family: " + ui.base + ";"), "QuestSans (Pretendard) missing in fonts.css");

  // Preserve Gantt chart palette (.portfolio and .tone0..6)
  [ui.portfolio, ...ui.project].forEach((hex, i) =>
    assert(
      css.includes(
        (i ? ".tone" + (i - 1) : ".portfolio") + " {\n  --paint: " + hex.toLowerCase() + ";",
      ),
      "Chart drift " + hex,
    ),
  );

  for (const [key, value] of entries(art)) assert(names[key] && /^#[A-F0-9]{6}$/.test(value), key);

  // Verify v1 archived reference files remain intact on disk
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
      checkPngRgba(r.src, r.px);
    }
  }

  // Verify v2 R5 pet runtime assets (30 files, 512x512 8-bit RGBA PNG) + drafts manifest
  assert(existsSync(path(v2.petsManifest)), "Missing pets-r5 manifest: " + v2.petsManifest);
  const manifest = JSON.parse(read(v2.petsManifest));
  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];
  assert.equal(assets.length, v2.petCount, "Expected 30 pet asset entries in pets.json");
  for (const item of assets) {
    const draftRel = `design-system/drafts/pets-r5/${item.file}`;
    assert(existsSync(path(draftRel)), "Missing draft pet PNG: " + draftRel);
    const runtimeRel = `${v2.petsDir}/pet-${item.id}-lv${item.level}.png`;
    assert(existsSync(path(runtimeRel)), "Missing v2 pet PNG: " + runtimeRel);
    checkPngRgba(runtimeRel, v2.petCanvas);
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
    `description = "Project Quest v2 · ${p.label} 이미지 프롬프트"
prompt = """
아래 기준과 참고 자료를 반영해 Gemini 이미지 생성에 붙여넣을 한국어 프롬프트 한 개만 출력하세요. 이미지 생성이나 파일 수정은 하지 마세요. 대상이 비어 있으면 예시를 사용하세요.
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
  ...[
    "README",
    "ISOMETRIC",
    "ASSET_RULES",
    "ART_DIRECTION",
    "ART_DIRECTION_V2",
    "COLOR",
    "PROMPTS",
    "GEMINI_WEB",
  ].map((k) => ds + k + ".md"),
]) {
  for (const [, href] of read(file).matchAll(/\]\(([^)#]+)\)/g)) {
    if (!href.startsWith("https://"))
      assert(existsSync(resolve(dirname(path(file)), href)), file + " missing link " + href);
  }
}
if (mode === "--export") {
  const folder = path("dist/K-MOVE_Gemini");
  mkdirSync(folder, { recursive: true });
  for (const file of ["favicon.svg", "PretendardVariable.woff2", "Pretendard-OFL.txt"])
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
