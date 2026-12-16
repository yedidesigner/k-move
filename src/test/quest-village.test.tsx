import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { Village } from "../quest/app/Village";
import { homes, roofPreference, roofs } from "../quest/lib/village";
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
  expect(homes.filter(([x]) => x < 1024)).toHaveLength(8);
  expect(container.querySelectorAll(".v-home")).toHaveLength(15);
  for (const [title, index] of [
    ["디자인 아카데미", 1],
    ["마을 광장", 2],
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
