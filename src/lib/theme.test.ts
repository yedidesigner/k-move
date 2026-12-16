import { afterEach, describe, expect, it } from "vitest";
import {
  AFTER_THEME,
  DEFAULT_THEME,
  LIQUID_GLASS_BASIC_THEME,
  LIQUID_GLASS_COLOR_THEME,
  THEME_STORAGE_KEY,
  canChangeTheme,
  setTheme,
  syncStoredTheme,
  themeBootstrapScript,
} from "./theme";

let cleanup: (() => void) | undefined;
function mount(allowed: boolean) {
  cleanup?.();
  cleanup = syncStoredTheme(allowed);
}
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  localStorage.clear();
  delete document.documentElement.dataset["theme"];
});

describe("LMS theme authorization", () => {
  it("only allows the verified instructor owner in instructor view", () => {
    expect(canChangeTheme({ status: "instructor", canChooseView: true, isStudentPreview: false })).toBe(true);
    expect(canChangeTheme({ status: "instructor", canChooseView: false, isStudentPreview: false })).toBe(false);
    expect(canChangeTheme({ status: "student", canChooseView: false, isStudentPreview: false })).toBe(false);
    expect(canChangeTheme({ status: "student", canChooseView: true, isStudentPreview: true })).toBe(false);
    expect(canChangeTheme({ status: "instructor", canChooseView: true, isStudentPreview: true })).toBe(false);
    for (const status of ["loading", "signedOut", "error", "notConfigured"] as const) {
      expect(canChangeTheme({ status, canChooseView: true, isStudentPreview: false })).toBe(false);
    }
  });
  it("forces the After theme for students without changing a saved preference", () => {
    localStorage.setItem(THEME_STORAGE_KEY, LIQUID_GLASS_COLOR_THEME);
    document.documentElement.dataset["theme"] = LIQUID_GLASS_COLOR_THEME;
    mount(false);
    expect(document.documentElement.dataset["theme"]).toBeUndefined();
    setTheme(LIQUID_GLASS_BASIC_THEME);
    window.dispatchEvent(new StorageEvent("storage", { key: THEME_STORAGE_KEY, newValue: LIQUID_GLASS_BASIC_THEME }));
    expect(document.documentElement.dataset["theme"]).toBeUndefined();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(LIQUID_GLASS_COLOR_THEME);
  });
  it("restores the instructor's preference when returning from student preview", () => {
    mount(true);
    expect(document.documentElement.dataset["theme"]).toBe(DEFAULT_THEME);
    setTheme(LIQUID_GLASS_BASIC_THEME);
    expect(document.documentElement.dataset["theme"]).toBe(LIQUID_GLASS_BASIC_THEME);
    mount(false);
    expect(document.documentElement.dataset["theme"]).toBeUndefined();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(LIQUID_GLASS_BASIC_THEME);
    mount(true);
    expect(document.documentElement.dataset["theme"]).toBe(LIQUID_GLASS_BASIC_THEME);
    setTheme(AFTER_THEME);
    expect(document.documentElement.dataset["theme"]).toBeUndefined();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(AFTER_THEME);
  });
  it("locks the theme when leaving the verified workspace", () => {
    mount(true);
    setTheme(LIQUID_GLASS_COLOR_THEME);
    cleanup?.();
    cleanup = undefined;
    setTheme(LIQUID_GLASS_BASIC_THEME);
    expect(document.documentElement.dataset["theme"]).toBeUndefined();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(LIQUID_GLASS_COLOR_THEME);
  });
  it("never restores saved theme before the role is verified", () => {
    expect(themeBootstrapScript).not.toContain("localStorage");
  });
});
