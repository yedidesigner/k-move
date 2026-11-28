import { afterEach, expect, test, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { EnglishProjectLinks } from "@/components/EnglishProjectLinks";
let allowed = true;
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "local-fixture" } }) }));
vi.mock("@/lib/supabase", () => ({
  getSupabase: () => ({ rpc: async () => ({ data: allowed, error: null }) }),
}));
afterEach(cleanup);
test("enrolled students open each canonical original in a new tab", async () => {
  render(<EnglishProjectLinks />);
  const links = await screen.findAllByRole("link");
  expect(links.map((a) => a.getAttribute("href"))).toEqual([
    "/english-lab?app=giu",
    "/english-lab?app=mew",
    "/english-lab?app=arcade",
  ]);
  expect(links[0]).toHaveTextContent("시스템 완성 + 디자인 수정중");
  expect(links[1]).toHaveTextContent("시안 완성 + 진행중");
  expect(links[2]).toHaveTextContent("시안 완성 + 진행중");
  expect(links.every((a) => a.getAttribute("target") === "_blank")).toBe(true);
});
test("old mew deep link targets the original", async () => {
  render(<EnglishProjectLinks selected="mew" />);
  expect(await screen.findAllByRole("link")).toHaveLength(1);
  expect(screen.getByRole("link").getAttribute("href")).toBe("/english-lab?app=mew");
});
test("unenrolled account sees no project links", async () => {
  allowed = false;
  render(<EnglishProjectLinks />);
  await screen.findByText("K-MOVE 수강생 전용 프로젝트입니다.");
  expect(screen.queryByRole("link")).toBeNull();
});
