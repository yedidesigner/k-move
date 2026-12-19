import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Quest from "@/quest/app/quest";
import { loadBoard } from "@/quest/lib/api";
import { items as legacyAvatarParts } from "@/quest/lib/inventory";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ isSupabaseConfigured: () => true, getSupabase: () => ({ rpc }) }));
// Only the synthetic enrollment keys ending in 04 and 11 use the short cut.
vi.mock("@/quest/lib/avatar", () => ({
  hasShortHair: async (key: string) => key.endsWith("04") || key.endsWith("11"),
}));

afterEach(() => {
  cleanup();
  rpc.mockReset();
  vi.restoreAllMocks();
});

async function mount(role: "student" | "instructor" | "preview" = "student") {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const players = Array.from({ length: 15 }, (_, i) => ({
    key: "00000000-0000-4000-8000-" + String(i + 1).padStart(12, "0"),
    mine: role === "student" && i === 3,
    name: "테스트" + String(i + 1).padStart(2, "0"),
    planSize: 5,
    revision: 0,
    projects: [
      {
        id: "portfolio-" + i,
        portfolio: true,
        title: "개인 포트폴리오",
        start: "2026-10-01",
        due: "2027-02-28",
        history: [],
      },
    ],
  })).reverse();
  rpc.mockResolvedValue({ data: { teacher: role !== "student", players }, error: null });
  const board = await loadBoard();
  const onTabChange = vi.fn();
  const { container } = render(
    <Quest
      initial={board.players}
      initialTab={1}
      onTabChange={onTabChange}
      preview={role === "preview"}
      instructor={role === "instructor"}
      denied={vi.fn()}
    />,
  );
  return { container, onTabChange };
}

it("keeps the common avatar and assigned hairstyle across filtering, profile and details", async () => {
  const { container } = await mount();
  expect(container.querySelectorAll('.name-cell .sprite[data-hair="short"]')).toHaveLength(2);
  expect(container.querySelectorAll('.name-cell .sprite[data-hair="bob"]')).toHaveLength(13);
  expect(container.querySelector(".profile .sprite")).toHaveAttribute("data-hair", "short");
  expect(container.innerHTML).not.toContain("team.webp");
  const search = screen.getByRole("searchbox");
  for (const [name, hair] of [
    ["테스트04", "short"],
    ["테스트09", "bob"],
    ["테스트11", "short"],
  ] as const) {
    fireEvent.change(search, { target: { value: name } });
    expect(container.querySelectorAll(".name-cell")).toHaveLength(1);
    expect(container.querySelector(".name-cell .sprite")).toHaveAttribute("data-hair", hair);
  }
  fireEvent.click(screen.getByLabelText(/테스트11.*플레이어 정보/));
  const details = screen.getByRole("dialog");
  expect(details.querySelector(".sprite")).toHaveAttribute("data-hair", "short");
  expect(
    within(details).queryByRole("button", { name: /프로젝트 수정|프로젝트 추가|기록하기/ }),
  ).toBeNull();
});

it("shows Phase 1 v2 6 room items without pixel avatar parts while preserving 64 parts in inventory.ts", async () => {
  // Verify Phase 2 avatar parts remain preserved in code (ART_DIRECTION_V2.md §2.4)
  expect(legacyAvatarParts).toHaveLength(64);

  const { container, onTabChange } = await mount();
  const menu = within(screen.getByRole("navigation", { name: "프로젝트 메뉴" }));
  const shop = menu.getByRole("button", { name: "SHOP" });
  fireEvent.click(shop);
  expect(onTabChange).toHaveBeenCalledWith(3);
  expect(shop).toHaveAttribute("aria-current", "page");

  const cards = () => Array.from(container.querySelectorAll<HTMLButtonElement>(".shop-item"));
  expect(cards()).toHaveLength(6);
  expect(new Set(cards().map((card) => card.textContent)).size).toBe(6);
  expect(container.querySelector(".sprite")).toBeNull();
  expect(container.innerHTML).not.toContain("/quest/shop/hair.webp");

  const filters = within(container.querySelector<HTMLElement>(".shop-filters")!);
  for (const [name, count] of [
    ["가구", 2],
    ["소품", 4],
    ["전체", 6],
  ] as const) {
    fireEvent.click(filters.getByRole("button", { name: new RegExp(name) }));
    expect(cards()).toHaveLength(count);
  }

  fireEvent.click(cards()[0]!);
  const detail = screen.getByRole("dialog");
  expect(detail.querySelector(".sprite")).toBeNull();
  fireEvent.keyDown(detail, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();

  fireEvent.click(menu.getByRole("button", { name: "프로젝트" }));
  expect(screen.getByLabelText(/테스트04.*프로젝트 1/)).toBeEnabled();
  expect(screen.getByLabelText(/테스트11.*프로젝트 1/)).toBeDisabled();
  expect(rpc.mock.calls.every(([method]) => method === "kmove_quest_board")).toBe(true);
});

it.each(["instructor", "preview"] as const)(
  "keeps %s project permissions after browsing SHOP",
  async (role) => {
    const { container } = await mount(role);
    const menu = within(screen.getByRole("navigation", { name: "프로젝트 메뉴" }));
    fireEvent.click(menu.getByRole("button", { name: "SHOP" }));
    expect(container.querySelectorAll(".shop-item")).toHaveLength(6);
    fireEvent.click(menu.getByRole("button", { name: "프로젝트" }));
    const slots = screen.getAllByLabelText(/테스트.*프로젝트 1/);
    expect(slots).toHaveLength(15);
    expect(slots.every((button) => button.hasAttribute("disabled") === (role === "preview"))).toBe(
      true,
    );
    expect(rpc.mock.calls.every(([method]) => method === "kmove_quest_board")).toBe(true);
  },
);

it("searches v2 SHOP item names, resets an empty search and steps through the selected category", async () => {
  const { container } = await mount();
  const menu = within(screen.getByRole("navigation", { name: "프로젝트 메뉴" }));
  fireEvent.click(menu.getByRole("button", { name: "SHOP" }));
  const search = screen.getByRole("searchbox", { name: "아이템 검색" });
  fireEvent.change(search, { target: { value: "데스크탑" } });
  expect(container.querySelectorAll(".shop-item")).toHaveLength(1);
  expect(screen.getByText("일체형 데스크탑")).toBeVisible();
  fireEvent.change(search, { target: { value: "없는아이템" } });
  expect(container.querySelector(".shop-item")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "전체 아이템 보기" }));
  expect(search).toHaveValue("");
  const filters = within(screen.getByRole("group", { name: "아이템 분류" }));
  fireEvent.click(filters.getByRole("button", { name: /가구/ }));
  fireEvent.click(screen.getByText("원목 협탁"));
  const detail = within(screen.getByRole("dialog"));
  fireEvent.click(detail.getByRole("button", { name: "다음 아이템" }));
  expect(detail.getByText("패브릭 쇼파 (2인용)")).toBeVisible();
  fireEvent.click(detail.getByRole("button", { name: "이전 아이템" }));
  expect(detail.getByText("원목 협탁")).toBeVisible();
  expect(rpc.mock.calls.every(([method]) => method === "kmove_quest_board")).toBe(true);
});
