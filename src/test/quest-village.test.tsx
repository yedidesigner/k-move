import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { Village } from "../quest/app/Village";
import { facilities, homeWidth, homes, roofPreference, roofs } from "../quest/lib/village";
import type { Player } from "../quest/lib/quest";

const player: Player = {
  id: 1,
  key: "person",
  name: "연습생",
  mine: true,
  planSize: 5,
  revision: 0,
  projects: [],
};
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

it("positions 8 + 7 houses and links facilities to the corresponding views", () => {
  const nav = vi.fn();
  const { container } = render(<Village players={[player]} scope="local:student:test" nav={nav} />);
  expect(homes.filter(([x]) => x < 50)).toHaveLength(8);
  expect(container.querySelectorAll(".v-home")).toHaveLength(15);
  for (const [title, index] of [
    ["디자인 아카데미", 1],
    ["분수 공원", 2],
    ["상점", 3],
    ["도서관", 4],
  ] as const) {
    fireEvent.click(screen.getByRole("button", { name: title }));
    expect(nav).toHaveBeenLastCalledWith(index, index === 4);
  }
  fireEvent.click(screen.getByRole("button", { name: "내 작업실" }));
  expect(nav).toHaveBeenLastCalledWith(4);
});
it("does not assign a student home to the instructor or expose guest editing", () => {
  const { container } = render(
    <Village players={[{ ...player, mine: false }]} scope="local:instructor:test" nav={vi.fn()} />,
  );
  expect(screen.queryByText("지붕 색상")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "연습생 작업실 관람" }));
  expect(container.querySelector(".v-visit")).toBeTruthy();
  expect(screen.queryByText("색상 저장")).toBeNull();
});
it("separates saved roofs by account and tab preview and rejects unknown colors", () => {
  const pref = roofPreference("local:student:a", "one");
  expect(roofs).toHaveLength(12);
  expect(pref.save(7)).toBe(true);
  expect(pref.save(12)).toBe(false);
  expect(pref.read()).toBe(7);
  expect(roofPreference("local:student:b", "one").read()).toBe(0);
  expect(roofPreference("local:student:a", "two").read()).toBe(0);
  const tab = roofPreference("tab:K:a", "one");
  expect(tab.save(3)).toBe(true);
  sessionStorage.clear();
  expect(tab.read()).toBe(0);
  expect(pref.read()).toBe(7);
});

it("uses the same cottage, facing inward, with non-overlapping targets smaller than all landmarks", () => {
  const { container } = render(
    <Village players={[player]} scope="local:student:test" nav={vi.fn()} />,
  );
  expect(container.querySelectorAll(".v-home .v-cottage.mirrored")).toHaveLength(7);
  const paths = Array.from(container.querySelectorAll(".v-home img"), (img) =>
    img.getAttribute("src"),
  );
  expect(paths).toHaveLength(15);
  expect(new Set(paths).size).toBe(1);
  const homeHeight = (((homeWidth * 361) / 440) * 16) / 9;
  for (const [i, [x, y]] of homes.entries()) {
    for (const [otherX, otherY] of homes.slice(i + 1)) {
      expect(Math.abs(x - otherX) >= homeWidth || Math.abs(y - otherY) >= homeHeight).toBe(true);
    }
    for (const [, , center, , width] of facilities) {
      expect(homeWidth).toBeLessThan(width);
      expect(Math.abs(x - center)).toBeGreaterThan((width + homeWidth) / 2);
    }
  }
});
it("only applies a new roof to the owner and persists the saved color after remount", () => {
  const props = { players: [player], scope: "local:student:test", nav: vi.fn() };
  const view = render(<Village {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "지붕 색상" }));
  fireEvent.click(screen.getByRole("button", { name: "데님" }));
  fireEvent.click(screen.getByRole("button", { name: "색상 저장" }));
  view.unmount();
  const { container } = render(<Village {...props} />);
  expect(container.querySelectorAll(".v-home canvas")).toHaveLength(1);
  expect(screen.getByRole("button", { name: "내 작업실" }).querySelector("canvas")).toBeTruthy();
});
