import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { EnglishProjectLinks } from "@/components/EnglishProjectLinks";
import { projectBridge } from "@/lib/english-projects/bridge";
let allowed = true;
let track: string | null = null;
vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    user: { id: "local-fixture" },
    studentPreviewTrack: track,
    isStudentPreview: !!track,
  }),
}));
vi.mock("@/lib/supabase", () => ({
  getSupabase: () => ({ rpc: async () => ({ data: allowed, error: null }) }),
}));
afterEach(cleanup);
beforeEach(() => {
  allowed = true;
  track = null;
});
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
  await screen.findByText("K-MOVE 및 TUTORING 수강생 전용 프로젝트입니다.");
  expect(screen.queryByRole("link")).toBeNull();
});

test.each(["C"])(
  "%s preview omits K-only projects even when the teacher is eligible",
  (selectedTrack) => {
    track = selectedTrack;
    render(<EnglishProjectLinks />);
    expect(screen.getByText("K-MOVE 및 TUTORING 수강생 전용 프로젝트입니다.")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  },
);

test.each(["K", "T"])("%s preview keeps the switcher in the same tab and discards English practice on exit", async (selectedTrack) => {
  track = selectedTrack;
  render(<EnglishProjectLinks />);
  const links = await screen.findAllByRole("link");
  expect(links.every((link) => !link.hasAttribute("target"))).toBe(true);
  const first = projectBridge("mew", "preview-k", "수강생 K", true);
  first.local.setItem("draft", "example");
  await first.save({ lesson: 2 }, 0);
  expect(await first.read()).toEqual({ state: { lesson: 2 }, revision: 1 });
  const next = projectBridge("mew", "preview-k", "수강생 K", true);
  expect(await next.read()).toEqual({ state: null, revision: 0 });
  expect(next.local.getItem("draft")).toBeNull();
});
