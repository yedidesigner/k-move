import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ProjectChartShortcut } from "@/components/ProjectChartShortcut";

const auth = vi.hoisted(() => ({
  status: "student",
  hasCourseEnrollment: true,
  studentPreviewTrack: null as string | null,
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => auth }));
vi.mock("@/components/LifecycleShortcut", () => ({
  LifecycleShortcut: () => <div>기존 학습자료</div>,
}));

afterEach(() => {
  cleanup();
  auth.status = "student";
  auth.hasCourseEnrollment = true;
  auth.studentPreviewTrack = null;
});

it("opens the class chart directly and expands the guide without navigating", () => {
  render(<ProjectChartShortcut />);
  const open = screen.getByRole("link", { name: /프로젝트 차트 보기/ });
  expect(open.getAttribute("href")).toMatch(/\/edit#gid=1325794504$/);
  expect(open.getAttribute("target")).toBe("_blank");
  expect(open.getAttribute("rel")).toContain("noopener");
  const summary = screen.getByText("차트 사용법");
  const details = summary.closest("details")!;
  expect(details.open).toBe(false);
  fireEvent.click(summary);
  expect(details.open).toBe(true);
  const guide = within(details);
  expect(guide.getAllByRole("listitem")).toHaveLength(3);
  expect(guide.getByText("65%")).toBeTruthy();
  const links = guide.getAllByRole("link") as HTMLAnchorElement[];
  expect(links.map((link) => link.hash)).toEqual([
    "#gid=753942012&range=F13",
    "#gid=1325794504",
    "#gid=673476839&range=U7",
  ]);
  expect(links.every((link) => link.pathname === (open as HTMLAnchorElement).pathname)).toBe(true);
  fireEvent.click(summary);
  expect(details.open).toBe(false);
});

it.each(["T", "C"])("keeps the existing shortcut for preview %s", (track) => {
  auth.studentPreviewTrack = track;
  render(<ProjectChartShortcut />);
  expect(screen.queryByRole("link", { name: /프로젝트 차트 보기/ })).toBeNull();
  expect(screen.getByText("기존 학습자료")).toBeTruthy();
});

it("shows the shortcut for instructors and K-MOVE preview only outside regular enrollment", () => {
  auth.hasCourseEnrollment = false;
  const { rerender } = render(<ProjectChartShortcut />);
  expect(screen.queryByRole("link", { name: /프로젝트 차트 보기/ })).toBeNull();
  auth.status = "instructor";
  rerender(<ProjectChartShortcut />);
  expect(screen.getByRole("link", { name: /프로젝트 차트 보기/ })).toBeTruthy();
  auth.status = "student";
  auth.studentPreviewTrack = "K";
  rerender(<ProjectChartShortcut />);
  expect(screen.getByRole("link", { name: /프로젝트 차트 보기/ })).toBeTruthy();
});
