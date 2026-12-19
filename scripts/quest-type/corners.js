import { prepareTurn } from "../../src/quest/app/paperTurn";

// Keep temporary printed faces outside the live reader's selectors and tab order.
// The isolated A06 build has one local stylesheet. Fonts and the poster variables
// are already available to the shadow tree, so don't copy their embedded data.
let paperCSS, active;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export function clearPaper() {
  active?.remove();
}

// The comparison reader swaps the printed sheet when changing editions.
export function resetPaperStyle() {
  clearPaper();
  paperCSS = undefined;
}

function liftPage(book, forward) {
  if (active?.book === book && active.forward === forward && active.dragging) return active;
  clearPaper();
  if (reduced()) return;
  const host = document.createElement("div");
  host.inert = true;
  host.setAttribute("aria-hidden", "true");
  host.dataset.paper = "lift";
  const root = host.attachShadow({ mode: "closed" });
  const css = document.createElement("style");
  paperCSS ??= Array.from(document.getElementById("a06Style").sheet.cssRules)
    .filter((rule) => rule.type !== CSSRule.FONT_FACE_RULE && rule.selectorText !== ":root")
    .map((rule) => rule.cssText)
    .join("\n");
  css.textContent = paperCSS;
  const layer = document.createElement("div");
  layer.className = "qr-film";
  root.append(css, layer);
  const stage = document.createElement("main");
  stage.className = "book qr-stage";
  if (matchMedia("(max-width:800px)").matches) stage.classList.add("qr-solo");
  function copyPages(source) {
    stage.dataset.page = source.dataset.page;
    stage.replaceChildren(
      ...Array.from(source.querySelectorAll(":scope > section"), (el) => el.cloneNode(true)),
    );
    // The shared turn engine removes duplicate IDs. Restore the diagram styles
    // only inside the detached, inert shadow tree.
    stage.querySelectorAll("[id]").forEach((el) => (el.dataset.printId = el.id));
  }
  function restoreStyles() {
    layer.querySelectorAll("[data-print-id]").forEach((el) => (el.id = el.dataset.printId));
  }
  copyPages(book);
  const turn = prepareTurn(stage, layer, forward);
  if (!turn) return;
  restoreStyles();
  book.append(host);
  let safety, under;
  const observer = new MutationObserver(() => {
    if (!layer.childElementCount) handle.remove();
  });
  observer.observe(layer, { childList: true });
  const handle = {
    book,
    forward,
    dragging: true,
    lift(distance, peek) {
      if (!under) {
        under = document.createElement("div");
        under.className = "qr-under";
        under.append(peek(forward));
        root.insertBefore(under, layer);
      }
      layer.style.setProperty("--fold", Math.min(72, 34 + distance * 0.16) + "px");
      turn.lift(distance / (book.clientWidth * 0.85));
    },
    finish(destination) {
      handle.dragging = false;
      if (!destination) {
        host.dataset.paper = "return";
      } else {
        under?.remove();
        copyPages(destination);
        host.dataset.paper = "turn";
        destination.append(host);
      }
      layer.style.setProperty("--fold", "0px");
      turn.run(destination ? 1 : 0);
      restoreStyles();
      safety = setTimeout(handle.remove, 850);
    },
    remove() {
      clearTimeout(safety);
      observer.disconnect();
      host.remove();
      if (active === handle) active = null;
    },
  };
  active = handle;
  return handle;
}

// A release reuses any existing lift, after the same checks as the footer.
export { liftPage as beforeTurn };

export function bindCorners(book, { first, last, ready, peek, previous, next }) {
  let drag;
  function attach(forward, label, activate) {
    const tip = document.createElement("button");
    tip.type = "button";
    tip.className = "qr-corner " + (forward ? "qr-next" : "qr-prev");
    tip.title = label;
    tip.setAttribute("aria-label", label);
    book.append(tip);
    let suppressClick = false;
    tip.onclick = (e) => {
      if (e.detail && suppressClick) return;
      activate();
    };
    const delta = (e) => (drag.x - e.clientX) * (forward ? 1 : -1);
    function cancel() {
      if (drag?.tip !== tip) return;
      const { id } = drag;
      drag = null;
      suppressClick = true;
      if (tip.hasPointerCapture(id)) tip.releasePointerCapture(id);
      if (active?.dragging) active.finish(null);
    }
    tip.onpointerdown = (e) => {
      if (e.button !== 0 || !e.isPrimary || drag) return;
      clearPaper();
      suppressClick = false;
      tip.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, tip, x: e.clientX, y: e.clientY, cancel };
    };
    tip.onpointermove = (e) => {
      if (drag?.id !== e.pointerId || drag.tip !== tip) return;
      const dx = delta(e),
        dy = Math.abs(e.clientY - drag.y);
      if (Math.max(Math.abs(dx), dy) > 8) suppressClick = true;
      if (!suppressClick) return;
      if (dx < -8 || dy > Math.max(20, Math.abs(dx) * 1.6)) return cancel();
      if (!forward || (ready() && !last)) liftPage(book, forward)?.lift(Math.max(0, dx), peek);
    };
    tip.onpointerup = (e) => {
      if (drag?.id !== e.pointerId || drag.tip !== tip) return;
      const dx = delta(e),
        dy = Math.abs(e.clientY - drag.y);
      if (!suppressClick && Math.max(Math.abs(dx), dy) <= 8) {
        drag = null;
        // A quick tap after a swipe can end without a compatibility click.
        if (e.pointerType === "touch") {
          suppressClick = true;
          activate();
        }
        return;
      }
      if (dx < 42 || dy > dx * 1.6) return cancel();
      suppressClick = true;
      drag = null;
      activate();
    };
    tip.addEventListener(
      "touchend",
      (e) => {
        if (e.cancelable) e.preventDefault();
      },
      { passive: false },
    );
    tip.onlostpointercapture = tip.onpointercancel = cancel;
  }
  if (!first) attach(false, "왼쪽 아래 모서리로 이전 장 넘기기", previous);
  attach(true, last ? "오른쪽 아래 모서리로 책 덮기" : "오른쪽 아래 모서리로 다음 장 넘기기", next);
  book.onkeydown = (e) => {
    if (e.key === "Escape") drag?.cancel();
  };
}
