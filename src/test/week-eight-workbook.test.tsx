import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WeekEightWorkbook } from "@/components/WeekEightResources";
import { finalChecks, steps, workbookText } from "@/data/week-eight/practice";
import questions from "@/data/week-eight/questions.json";
import { starterFiles, starterZip, questionSql } from "@/data/week-eight/starter";
import { mergeSessions } from "@/lib/content-model";

vi.mock("@tanstack/react-router", async (load) => ({
  ...(await load<typeof import("@tanstack/react-router")>()),
  Link: ({
    to,
    search,
    children,
  }: {
    to: string;
    search: { week: number };
    children: ReactNode;
  }) => <a href={to + "?week=" + search.week}>{children}</a>,
}));

function go(number: number) {
  fireEvent.change(screen.getByRole("combobox", { name: "단계 이동" }), {
    target: { value: String(number) },
  });
}
beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/sessions/S08");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("English Lab · S08", () => {
  it("keeps the opening interview, both navigation layouts and its download free of deployment tools", () => {
    const { container } = render(<WeekEightWorkbook userId={null} />);
    const names = /github|supabase|vercel|깃허브|슈퍼베이스|수파베이스|버셀/i;
    for (const stage of [0, 1]) {
      go(stage);
      if (stage === 1) fireEvent.click(screen.getByRole("button", { name: "양식 전문 보기" }));
      expect(container.textContent).not.toMatch(names);
      const link = screen.getByRole("link", { name: "1교시 인터뷰 양식 TXT" });
      const contents = decodeURIComponent(link.getAttribute("href")!);
      expect(contents).toContain(steps[0]!.prompt);
      expect(contents).not.toMatch(names);
      expect(screen.queryByRole("button", { name: "앱 시작 파일 ZIP" })).toBeNull();
    }
    go(2);
    expect(screen.getByRole("link", { name: "전체 프롬프트 TXT" })).toBeVisible();
    for (const [stage, name] of [
      [5, "GitHub"],
      [6, "Supabase"],
      [7, "Vercel"],
    ] as const) {
      go(stage);
      expect(screen.getByRole("link", { name: name + " 열기" })).toBeVisible();
    }
  });
  it("shows the new lesson on the published schedule and isolates progress from S07", () => {
    const lesson = mergeSessions([]).find((s) => s.id === "S08")!;
    expect(lesson.detailsPublished).toBe(true);
    expect(lesson.curriculum?.cycle).toBe("Meta Muse · GitHub · Supabase · Vercel");
    const seven = "kmove:s07-practice:v1:student";
    const old = JSON.stringify({ schemaVersion: 1, activeStep: 3, checks: { "step-1-0": true } });
    localStorage.setItem(seven, old);
    const first = render(<WeekEightWorkbook userId="student" />);
    fireEvent.click(screen.getByRole("button", { name: "STEP 1 시작하기" }));
    expect(screen.getByRole("progressbar")).toHaveAttribute("max", "8");
    for (const step of steps) {
      expect(screen.getByRole("heading", { level: 2, name: step.title })).toHaveFocus();
      const current = within(screen.getByRole("article"));
      expect(current.getByRole("button", { name: "완료 기준을 체크해 주세요" })).toBeDisabled();
      for (const check of step.checks)
        fireEvent.click(current.getByRole("checkbox", { name: check }));
      fireEvent.click(current.getByRole("button", { name: /확인 완료 ·/ }));
    }
    expect(screen.getByRole("progressbar")).toHaveAttribute("value", "8");
    expect(screen.getAllByRole("checkbox")).toHaveLength(finalChecks.length);
    expect(screen.getByRole("link", { name: /8회차 과제/ })).toHaveAttribute(
      "href",
      "/feedback?week=8",
    );
    first.unmount();
    render(<WeekEightWorkbook userId="student" />);
    expect(screen.getByRole("heading", { name: "점검·제출" })).toBeVisible();
    expect(localStorage.getItem(seven)).toBe(old);
  });
  it("keeps preview temporary and exposes the full prompt, SQL and variable names separately", () => {
    window.history.replaceState({}, "", "/sessions/S08#s08-step-4");
    render(<WeekEightWorkbook userId={null} />);
    fireEvent.click(
      within(screen.getByRole("region", { name: "STEP 4 프롬프트" })).getByRole("button", {
        name: "프롬프트 전문 보기",
      }),
    );
    expect(screen.getByRole("textbox")).toHaveValue(steps[3]!.prompt);
    go(5);
    expect(screen.getByRole("button", { name: "앱 시작 파일 ZIP" })).toBeVisible();
    go(6);
    fireEvent.click(screen.getByRole("button", { name: "SQL 전문 보기" }));
    expect(screen.getByRole("textbox")).toHaveValue(questionSql);
    go(7);
    expect(screen.getAllByRole("textbox").map((t) => (t as HTMLInputElement).value)).toEqual([
      "VITE_SUPABASE_URL",
      "VITE_SUPABASE_PUBLISHABLE_KEY",
    ]);
    expect(localStorage.length).toBe(0);
    expect(workbookText).toContain(questionSql);
    expect(workbookText).not.toMatch(/Google AI Studio|갤러리/);
  });
  it("uses the same nine practice questions for the prototype, starter app and read-only SQL", () => {
    expect(questions.filter((q) => q.title)).toHaveLength(3);
    expect(questions.filter((q) => q.options).map((q) => q.correct)).toEqual([0, 1, 2, 1, 0, 2]);
    expect(new Set(questions.map((q) => q.id)).size).toBe(9);
    for (const q of questions) {
      expect(starterFiles["index.html"]).toContain(q.question);
      expect(steps[3]!.prompt).toContain(q.question);
      expect(questionSql).toContain(q.id);
    }
    expect(questionSql).toContain("enable row level security");
    expect(questionSql).toContain("using (published is true)");
    expect(questionSql).not.toMatch(/drop table|grant (all|insert|delete|update)/i);
    expect(starterFiles["index.html"]).not.toMatch(/service_role|sb_secret_|\/\*QUESTIONS\*\//);
    expect(Array.from(starterZip().slice(0, 4))).toEqual([80, 75, 3, 4]);
  });
});
