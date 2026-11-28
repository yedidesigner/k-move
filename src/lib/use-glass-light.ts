import { useEffect } from "react";
import { isGlassInteractionTheme, LIQUID_GLASS_V2_THEME, useTheme } from "./theme";

const controls = [
  "[data-lms-sidebar] a[data-nav-active]",
  "[data-lms-header] summary",
  ".lms-login-card button",
  ".lms-login-card select",
  ".lms-workbook-submit",
  ".lms-submit-action",
  ".iw-primary",
  "button.bg-primary",
].join(",");

const v3Controls = [
  controls,
  "[data-v3-glass-control]",
  ".lms-route-choice",
  ".lms-step-navigation button",
  "[data-lms-header] a[data-nav-active]",
  "[data-lms-shell] select",
  ":is(button, a):is(.bg-primary, .bg-foreground, .bg-black, .bg-neutral-950)",
  ".iw-tabs button",
  ".pr-tab",
  ".study-reading-tabs button",
  ".feedback-week-tabs button",
].join(",");

export function useGlassLight() {
  const theme = useTheme();
  useEffect(() => {
    if (!isGlassInteractionTheme(theme)) return;
    const tactile = theme !== LIQUID_GLASS_V2_THEME;
    const quiet = window.matchMedia(
      "(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)",
    );
    let active: HTMLElement | null = null;
    let frame = 0;
    let releaseTimer = 0;
    let contactId: number | null = null;
    let x = 0;
    let y = 0;

    function clear() {
      cancelAnimationFrame(frame);
      window.clearTimeout(releaseTimer);
      frame = 0;
      releaseTimer = 0;
      contactId = null;
      active?.removeAttribute("data-glass-lit");
      active?.removeAttribute("data-glass-contact");
      active?.style.removeProperty("--glass-light-x");
      active?.style.removeProperty("--glass-light-y");
      active = null;
    }
    function paint() {
      frame = 0;
      if (!active) return;
      const rect = active.getBoundingClientRect();
      active.style.setProperty("--glass-light-x", `${x - rect.left}px`);
      active.style.setProperty("--glass-light-y", `${y - rect.top}px`);
      active.setAttribute("data-glass-lit", "");
    }
    function move(event: PointerEvent) {
      if (!active || !event.isPrimary) return;
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    }
    function enter(event: PointerEvent) {
      if (quiet.matches || !event.isPrimary || !(event.target instanceof Element)) return;
      const next = event.target.closest<HTMLElement>(tactile ? v3Controls : controls);
      if (next !== active) clear();
      if (!next) return;
      if (next.matches(":disabled, [aria-disabled='true'], :has(input:disabled)")) {
        clear();
        return;
      }
      active = next;
      move(event);
    }
    function press(event: PointerEvent) {
      if (!tactile || !event.isPrimary || event.button !== 0) return;
      enter(event);
      if (!active) return;
      window.clearTimeout(releaseTimer);
      releaseTimer = 0;
      contactId = event.pointerId;
      active.setAttribute("data-glass-contact", "");
      // Even a very quick tap gets an origin before the browser dispatches its click.
      cancelAnimationFrame(frame);
      paint();
    }
    function leave(event: PointerEvent) {
      if (!active || (event.relatedTarget instanceof Node && active.contains(event.relatedTarget)))
        return;
      if (releaseTimer && event.pointerType !== "mouse") return;
      clear();
    }
    function release(event: PointerEvent) {
      if (!event.isPrimary) return;
      if (tactile && active && event.pointerId === contactId) {
        active.removeAttribute("data-glass-contact");
        contactId = null;
        if (event.pointerType !== "mouse") {
          releaseTimer = window.setTimeout(clear, 180);
        }
      } else if (event.pointerType !== "mouse") {
        clear();
      }
    }
    document.addEventListener("pointerover", enter);
    document.addEventListener("pointerdown", press);
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerout", leave);
    document.addEventListener("pointerup", release);
    document.addEventListener("pointercancel", clear);
    window.addEventListener("blur", clear);
    quiet.addEventListener("change", clear);
    return () => {
      clear();
      document.removeEventListener("pointerover", enter);
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerout", leave);
      document.removeEventListener("pointerup", release);
      document.removeEventListener("pointercancel", clear);
      window.removeEventListener("blur", clear);
      quiet.removeEventListener("change", clear);
    };
  }, [theme]);
}
