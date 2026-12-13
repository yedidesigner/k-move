const el = (id) => document.getElementById(id);
const { version, art, names, profiles, images, web } = JSON.parse(el("data").textContent);
const nav = document.querySelector("nav");
const edits = new Map();
let current,
  toastTimer,
  inspection = 0;
const node = (tag, text) => {
  const n = document.createElement(tag);
  n.textContent = text;
  return n;
};
function notify(text) {
  if (el("guide").open) {
    el("gemstatus").textContent = text;
    return;
  }
  clearTimeout(toastTimer);
  el("toast").textContent = text;
  toastTimer = setTimeout(() => {
    el("toast").textContent = "";
  }, 2600);
}
async function copy(value, field) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    if (field === el("result")) el("fold").open = true;
    if (!field) {
      notify(value);
      return;
    }
    field.focus();
    field.select();
    if (!document.execCommand("copy")) {
      notify("선택된 내용을 직접 복사해 주세요.");
      return;
    }
  }
  notify(field ? "복사했어요. Gemini에 붙여넣으세요." : value + " 복사 완료");
}
function syncText() {
  const value = el("item").value;
  edits.set(current.id, value);
  el("copy").disabled = !value.trim();
  el("result").value = current.brief.replace(current.example, () => value.trim());
}
function select(p) {
  current = p;
  Array.from(nav.children).forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.id === p.id)),
  );
  el("thumbs").replaceChildren();
  el("count").textContent = "첨부 " + p.refs.length + "장";
  for (const id of p.refs) {
    const img = images.find((r) => r.id === id);
    const button = node("button", "");
    const thumb = new Image();
    thumb.src = img.file;
    thumb.alt = "";
    button.append(thumb, node("span", img.label), node("small", img.file));
    button.onclick = () => {
      for (const b of el("thumbs").children) b.setAttribute("aria-pressed", String(b === button));
      el("preview").src = img.file;
      el("preview").alt = img.label;
    };
    el("thumbs").append(button);
  }
  el("thumbs").firstChild.click();
  el("item").value = edits.get(p.id) ?? p.example;
  el("size").textContent = p.canvas.join(" × ") + " px";
  el("format").textContent = p.id === "finish" ? "불투명 PNG" : "투명 PNG";
  el("rule").textContent = p.rule;
  syncText();
  checkImage();
}
for (const p of profiles) {
  const button = node("button", p.label);
  button.dataset.id = p.id;
  button.onclick = () => select(p);
  nav.append(button);
}
for (const [key, hex] of Object.entries(art)) {
  const b = node("button", "");
  b.style.backgroundColor = hex;
  b.title = names[key] + " " + hex + " 복사";
  b.setAttribute("aria-label", b.title);
  b.onclick = () => copy(hex);
  el("swatches").append(b);
}
el("version").textContent = "v" + version;
el("item").oninput = syncText;
el("reset").onclick = () => {
  el("item").value = current.example;
  syncText();
};
el("copy").onclick = () => copy(el("result").value, el("result"));
el("setup").onclick = () => {
  el("gemstatus").textContent = "";
  el("guide").showModal();
};
el("accountName").textContent = web.name;
el("desc").textContent = web.description;
el("gem").value = web.guide;
el("gemcopy").onclick = () => copy(web.guide, el("gem"));
for (const img of images) el("fileList").append(node("li", img.file + " · " + img.label));
el("upload").onchange = checkImage;
async function checkImage() {
  const id = ++inspection;
  const file = el("upload").files[0],
    report = el("report");
  report.textContent = "";
  if (!file) return;
  let img;
  try {
    const bytes = new Uint8Array(await file.slice(0, 26).arrayBuffer());
    if (![137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b))
      throw Error("PNG 원본을 선택해 주세요.");
    const view = new DataView(bytes.buffer);
    if (view.getUint32(16) * view.getUint32(20) > 16777216)
      throw Error("이 검사는 최대 1,678만 화소까지 지원합니다.");
    img = await createImageBitmap(file);
    if (id !== inspection) return;
    const { width: w, height: h } = img;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, w, h).data;
    const dx = Math.ceil(w * 0.04),
      dy = Math.ceil(h * 0.04);
    let visible = false,
      opaque = true,
      clear = true;
    for (let i = 3, n = 0; i < pixels.length; i += 4, n++) {
      const a = pixels[i];
      if (a < 255) opaque = false;
      if (a === 0) continue;
      visible = true;
      const x = n % w,
        y = Math.floor(n / w);
      if (x < dx || x >= w - dx || y < dy || y >= h - dy) clear = false;
    }
    const errors = [];
    if (current.canvas[0] !== w || current.canvas[1] !== h)
      errors.push("목표 " + current.canvas.join("×") + "px로 조정 필요");
    if (bytes[24] !== 8) errors.push("8비트로 변환 필요");
    if (!visible) errors.push("빈 이미지");
    else if (current.id === "finish") {
      if (!opaque) errors.push("마감재 투명 픽셀 제거 필요");
    } else if (opaque) errors.push("투명 배경 필요");
    else if (!clear) errors.push("네 변의 투명 여백 4% 확인 필요");
    report.textContent =
      w + "×" + h + "px · " + (errors.length ? errors.join(" · ") : "크기와 알파 검사 통과");
  } catch (err) {
    if (id === inspection) report.textContent = err.message;
  } finally {
    img?.close();
  }
}
select(profiles[0]);
