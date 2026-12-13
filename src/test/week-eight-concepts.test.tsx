import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import WeekEightResources from "@/components/WeekEightResources";
import { WeekEightMaterials } from "@/components/WeekEightMaterials";

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ user: { id: "student" }, isStudentPreview: false }),
}));
vi.mock("@/components/WeekEightSlides", () => ({
  WeekEightSlides: () => <section aria-label="기존 그림 자료" />,
}));

// jsdom does not implement modal opening and closing.
const prototype = HTMLDialogElement.prototype;
const needsDialog = typeof prototype.showModal !== "function";
beforeAll(() => {
  if (!needsDialog) return;
  prototype.showModal = function () {
    this.open = true;
  };
  prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});
afterAll(() => {
  if (!needsDialog) return;
  Reflect.deleteProperty(prototype, "showModal");
  Reflect.deleteProperty(prototype, "close");
});
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.history.replaceState({}, "", "/sessions/S08");
});

describe("S08 concept slides", () => {
  it("keeps the opening interview free of tool names and opens all eight read-only lessons in order", () => {
    window.history.replaceState({}, "", "/sessions/S08#s08-step-1");
    const { container } = render(<WeekEightResources />);
    expect(screen.getByRole("link", { name: "공동 시트 열기" })).toBeVisible();
    expect(container.textContent).not.toMatch(/github|supabase|vercel|깃허브|슈퍼베이스|버셀/i);
    const materials = screen.getByRole("region", { name: /수업 자료/ });
    fireEvent.click(within(materials).getByRole("button", { name: /바이브 코딩 개념/ }));
    const viewer = within(screen.getByRole("dialog"));
    const next = viewer.getByRole("button", { name: "다음" });
    expect(viewer.getByRole("button", { name: "이전" })).toBeDisabled();
    const pages = [
      ["한눈에 이해하기", "소스코드"],
      ["GitHub", "커밋"],
      ["Supabase", "공개 문항 9개"],
      ["Vercel", "도메인"],
      ["네 가지 서비스의 연결 구조", "Meta Muse"],
      ["실제 사용 상황으로 이해하기", "오답 노트"],
      ["세 가지 서비스를 반드시 모두 사용해야 할까?", "실시간 예약"],
      ["이것만 기억하세요", "Meta Muse"],
    ] as const;
    pages.forEach(([title, detail], i) => {
      if (i) fireEvent.click(next);
      const slide = viewer.getByRole("article");
      expect(within(slide).getByRole("heading", { level: 3 })).toHaveTextContent(title);
      expect(slide).toHaveTextContent(detail);
      expect(materials.querySelector("[download]")).toBeNull();
    });
    expect(next).toBeDisabled();
    fireEvent.click(viewer.getByRole("button", { name: "닫기" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.location.hash).toBe("#s08-step-1");
    expect(screen.getByRole("link", { name: "공동 시트 열기" })).toBeVisible();
  });

  it("opens the guide link and supports keyboard, desktop and mobile navigation", () => {
    window.history.replaceState({}, "", "/sessions/S08#week-eight-concepts");
    render(<WeekEightMaterials />);
    const dialog = screen.getByRole("dialog");
    const menu = within(dialog).getByRole("combobox", { name: "개념 수업 목차" });
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(menu).toHaveValue("1");
    fireEvent.change(menu, { target: { value: "7" } });
    expect(within(dialog).getByRole("article")).toHaveTextContent("이것만 기억하세요");
    fireEvent.click(within(dialog).getByRole("button", { name: /한눈에 이해하기/ }));
    expect(menu).toHaveValue("0");
    fireEvent.click(within(dialog).getByRole("button", { name: "닫기" }));
    expect(window.location.hash).toBe("");
  });

  it("preserves the original four-slide viewer and its existing address", () => {
    window.history.replaceState({}, "", "/sessions/S08#week-eight-slides");
    render(<WeekEightMaterials />);
    const button = screen.getByRole("button", { name: /그림 자료 4장/ });
    expect(screen.getByRole("region", { name: "기존 그림 자료" })).toBeVisible();
    fireEvent.click(button);
    expect(screen.queryByRole("region", { name: "기존 그림 자료" })).toBeNull();
    fireEvent.click(button);
    expect(screen.getByRole("region", { name: "기존 그림 자료" })).toBeVisible();
  });
});
