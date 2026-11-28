import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WeekSixWorkbook } from "@/components/WeekSixResources";
import { WEEK_SIX_ROUTES, WEEK_SIX_STEPS, WEEK_SIX_TEMPLATES } from "@/data/week-six-practice";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    search,
    children,
  }: {
    to: string;
    search: { week: number };
    children: ReactNode;
  }) => <a href={`${to}?week=${search.week}`}>{children}</a>,
}));

const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
  else Reflect.deleteProperty(navigator, "clipboard");
});

describe("week six individual research workbook", () => {
  it("copies the common sheet structure, the selected track and the student's own fields together", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<WeekSixWorkbook userId="student-a" />);
    expect(screen.queryByRole("button", { name: /전체 복사/ })).toBeNull();
    for (const track of WEEK_SIX_ROUTES) {
      fireEvent.click(screen.getByRole("radio", { name: new RegExp(track.label) }));
      fireEvent.change(screen.getByLabelText("조사 산업군"), { target: { value: "커피" } });
      fireEvent.change(screen.getByLabelText("기존 탭 이름"), { target: { value: "브랜드 메모" } });
      fireEvent.change(screen.getByLabelText("방문자가 하려는 행동"), {
        target: { value: "두 원두의 향을 비교한다" },
      });
      fireEvent.click(screen.getByRole("button", { name: /전체 복사/ }));
      await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("복사했습니다"));
      const copied: string = writeText.mock.lastCall![0];
      for (const required of [
        track.prompt,
        "커피",
        "브랜드 메모",
        "두 원두의 향을 비교한다",
        "01 미국 브랜드 조사",
        "02 리디자인 후보 비교",
        "03 최종 선정과 기획 방향",
      ]) {
        expect(copied).toContain(required);
      }
      for (const other of WEEK_SIX_ROUTES.filter((item) => item.id !== track.id)) {
        expect(copied).not.toContain(other.prompt);
      }
    }
  });

  it("restores the student's stage and checklist without sharing preview state, and links to week six submissions", () => {
    const student = render(<WeekSixWorkbook userId="student-a" />);
    const goToFinal = () =>
      fireEvent.change(screen.getByRole("combobox", { name: /교시 이동/ }), {
        target: { value: "5" },
      });
    goToFinal();
    expect(screen.getByRole("link", { name: "6회차 과제&피드백 열기" })).toHaveAttribute(
      "href",
      "/feedback?week=6",
    );
    fireEvent.click(screen.getByRole("checkbox"));
    student.unmount();

    const preview = render(<WeekSixWorkbook userId={null} />);
    expect(screen.getByRole("combobox")).toHaveValue("0");
    goToFinal();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    preview.unmount();
    const secondStudent = render(<WeekSixWorkbook userId="student-b" />);
    expect(screen.getByRole("combobox")).toHaveValue("0");
    secondStudent.unmount();
    render(<WeekSixWorkbook userId="student-a" />);
    expect(screen.getByRole("combobox")).toHaveValue("5");
    expect(screen.getByRole("checkbox")).toBeChecked();
  });

  it("ties each period to a timed activity, a worked example, and a completion condition", () => {
    render(<WeekSixWorkbook userId={null} />);
    for (const [i, step] of WEEK_SIX_STEPS.entries()) {
      fireEvent.change(screen.getByRole("combobox", { name: /교시 이동/ }), {
        target: { value: String(i) },
      });
      expect(screen.getByRole("heading", { name: step.title })).toBeVisible();
      expect(screen.getByText(step.check)).toBeVisible();
      expect(step.activities.reduce((sum, action) => sum + action.minutes, 0)).toBe(50);
    }
  });

  it("lets a student compare the same task on the current and proposed coffee screens", () => {
    render(<WeekSixWorkbook userId={null} />);
    fireEvent.change(screen.getByRole("combobox", { name: /교시 이동/ }), {
      target: { value: "2" },
    });
    const demo = within(screen.getByRole("group", { name: "원두 비교 연습" }));
    expect(demo.queryByText(/오렌지/)).toBeNull();
    fireEvent.click(demo.getByRole("button", { name: "Daybreak 상세 보기" }));
    expect(demo.getByText(/오렌지/)).toBeVisible();
    fireEvent.click(demo.getByRole("button", { name: "목록으로 돌아가기" }));
    expect(demo.getByText("목록 복귀 1회")).toBeVisible();
    expect(demo.getByRole("button", { name: "Daybreak 상세 보기" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "개선 시안" }));
    expect(demo.getByText(/오렌지/)).toBeVisible();
    expect(demo.getByText(/코코아/)).toBeVisible();
    expect(demo.getByText("목록 복귀 0회")).toBeVisible();
  });

  it("offers one paste-ready template per output and exposes the same TSV when clipboard access fails", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<WeekSixWorkbook userId={null} />);
    for (const [index, stage] of [1, 3, 4].entries()) {
      fireEvent.change(screen.getByRole("combobox", { name: /교시 이동/ }), {
        target: { value: String(stage) },
      });
      fireEvent.click(screen.getByRole("button", { name: "시트 양식 복사" }));
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent("양식을 복사했습니다"),
      );
      expect(writeText).toHaveBeenLastCalledWith(WEEK_SIX_TEMPLATES[index]!.text);
    }
    writeText.mockRejectedValueOnce(new Error("Clipboard blocked"));
    fireEvent.click(screen.getByRole("button", { name: "양식 다시 복사" }));
    const manual = await screen.findByRole("textbox", { name: "수동 복사용 양식" });
    expect(manual).toHaveValue(WEEK_SIX_TEMPLATES[2]!.text);
    expect(manual).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: /리디자인 후보 비교 · 4교시로 이동/ }));
    const scores = within(screen.getByRole("table", { name: /가상 후보 3곳/ }));
    expect(scores.getByText("9점")).toBeVisible();
    expect(scores.getByText("7점")).toBeVisible();
    expect(scores.getByText("6점")).toBeVisible();
  });
});
