import { useSyncExternalStore } from "react";
import type { AuthStatus } from "./auth";

export const AFTER_THEME = "After_261127";
export const LIQUID_GLASS_COLOR_THEME = "Liquid Glass_color";
export const LIQUID_GLASS_BASIC_THEME = "Liquid Glass_basic";
export const LIQUID_GLASS_V2_THEME = "LiquidGlass_v2";
export const DEFAULT_THEME = LIQUID_GLASS_V2_THEME;
export const THEME_STORAGE_KEY = "kmove:theme";
const themeChangeEvent = "kmove:themechange";
let instructorThemeEnabled = false;

/** canChooseView is derived from the authenticated profile for 강예지. */
export function canChangeTheme(auth: { status: AuthStatus; canChooseView: boolean; isStudentPreview: boolean }): boolean {
  return auth.status === "instructor" && auth.canChooseView && !auth.isStudentPreview;
}
type Theme =
  | typeof AFTER_THEME
  | typeof LIQUID_GLASS_COLOR_THEME
  | typeof LIQUID_GLASS_BASIC_THEME
  | typeof LIQUID_GLASS_V2_THEME;

const preferences = new Map<string, Theme>([
  [AFTER_THEME, AFTER_THEME],
  [LIQUID_GLASS_V2_THEME, LIQUID_GLASS_V2_THEME],
  [LIQUID_GLASS_COLOR_THEME, LIQUID_GLASS_COLOR_THEME],
  [LIQUID_GLASS_BASIC_THEME, LIQUID_GLASS_BASIC_THEME],
  ["Liquid Class_color", LIQUID_GLASS_COLOR_THEME],
  ["Liquid Class_basic", LIQUID_GLASS_BASIC_THEME],
  ["Apple_261127", LIQUID_GLASS_BASIC_THEME],
  ["LiquidGlass_261127", LIQUID_GLASS_BASIC_THEME],
]);

// Always start with After 261127. Only a verified instructor workspace may restore a preference.
export const themeBootstrapScript = `delete document.documentElement.dataset.theme;`;

function currentTheme(): Theme {
  if (!instructorThemeEnabled) return AFTER_THEME;
  return preferences.get(document.documentElement.dataset["theme"] ?? "") ?? AFTER_THEME;
}

function applyTheme(theme: Theme) {
  if (theme !== AFTER_THEME) document.documentElement.dataset["theme"] = theme;
  else delete document.documentElement.dataset["theme"];
  window.dispatchEvent(new Event(themeChangeEvent));
}

export function setTheme(value: string) {
  if (!instructorThemeEnabled) return;
  const theme = preferences.get(value) ?? DEFAULT_THEME;
  applyTheme(theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // The active tab still keeps the selection until it closes or reloads.
  }
}

/** Activate theme restoration only while the authorized instructor shell is mounted.
 * Cleanup resets the DOM without overwriting the instructor's saved preference.
 */
export function syncStoredTheme(allowInstructorTheme = false) {
  instructorThemeEnabled = allowInstructorTheme;
  if (!allowInstructorTheme) {
    applyTheme(AFTER_THEME);
    return () => {};
  }

  function restore() {
    if (!instructorThemeEnabled) return;
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      const selected = preferences.get(saved ?? "");
      const theme = selected ?? DEFAULT_THEME;
      if (selected && theme !== saved) setTheme(theme);
      else applyTheme(theme);
    } catch {
      // The instructor can still choose themes if storage is unavailable.
      applyTheme(DEFAULT_THEME);
    }
  }
  function onStorage(event: StorageEvent) {
    if (event.key === THEME_STORAGE_KEY || event.key === null) restore();
  }
  restore();
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("storage", onStorage);
    instructorThemeEnabled = false;
    applyTheme(AFTER_THEME);
  };
}

function subscribe(notify: () => void) {
  window.addEventListener(themeChangeEvent, notify);
  return () => window.removeEventListener(themeChangeEvent, notify);
}

export function useTheme() {
  return useSyncExternalStore(subscribe, currentTheme, () => AFTER_THEME);
}
