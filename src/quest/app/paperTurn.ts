// Temporary, inert copies of only the visible printed faces. The real fields,
// diagrams and reader stay mounted, and no page art is sent to a canvas.
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function face(stage: HTMLElement, side: "left" | "right" | "full", parent: HTMLElement) {
  const sheet = document.createElement("div");
  sheet.className = "qr-face qr-face-" + side;
  const impression = stage.cloneNode(true) as HTMLElement;
  impression.querySelectorAll(".qr-content[inert],.qr-corner").forEach((e) => e.remove());
  impression.querySelectorAll("[id],[data-leaf],[data-fold],[data-sheet]").forEach((el) => {
    for (const attr of ["id", "data-leaf", "data-fold", "data-sheet"]) el.removeAttribute(attr);
  });
  impression.removeAttribute("data-testid");
  sheet.append(impression);
  parent.append(sheet);
  return sheet;
}
export function prepareTurn(stage: HTMLElement, layer: HTMLElement, forward: boolean) {
  layer.replaceChildren();
  if (reduced()) return;
  const full = stage.classList.contains("qr-solo") || stage.classList.contains("qr-wide");
  const side = forward ? "right" : "left";
  const reverse = forward ? "left" : "right";
  if (!full) face(stage, reverse, layer);
  const leaf = document.createElement("div");
  leaf.className = "qr-moving qr-moving-" + side + (full ? " qr-whole" : "");
  layer.append(leaf);
  const front = face(stage, full ? "full" : side, leaf);
  let back: HTMLDivElement | undefined;
  const direction = forward ? -1 : 1;
  let fraction = 0;
  function pose(t: number) {
    fraction = t;
    leaf.style.transform = "rotateY(" + direction * t * (full ? 103 : 180) + "deg)";
    const shadow = 1 - 0.21 * Math.sin(t * Math.PI);
    front.style.filter = "brightness(" + shadow + ")";
    if (back) back.style.filter = front.style.filter;
    if (back) {
      back.style.visibility = t >= 0.5 ? "visible" : "hidden";
      front.style.visibility = t < 0.5 ? "visible" : "hidden";
    }
    if (full) leaf.style.opacity = String(Math.min(1, (1 - t) * 3));
  }
  let frame = 0;
  function run(to: number) {
    if (to && !full) {
      back = face(stage, reverse, leaf);
      back.style.transform = "rotateY(180deg)";
    }
    const from = fraction;
    const start = performance.now();
    const duration = Math.max(120, 410 * Math.abs(to - from));
    const tick = (now: number) => {
      if (!leaf.isConnected) return;
      const x = Math.min(1, Math.max(0, (now - start) / duration));
      pose(from + (to - from) * (0.5 - 0.5 * Math.cos(x * Math.PI)));
      if (x < 1) frame = requestAnimationFrame(tick);
      else layer.replaceChildren();
    };
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }
  return { lift: (t: number) => pose(Math.min(0.46, Math.max(0, t))), run };
}
