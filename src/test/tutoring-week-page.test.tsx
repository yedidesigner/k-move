import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TutoringWeekPage } from "@/components/TutoringWeekPage";

const mocks = vi.hoisted(() => ({
  auth: {
    user: null as null | { id: string },
    status: "signedOut",
    needsPinSetup: false,
    isStudentPreview: false,
    canChooseView: false,
    isPasswordRecovery: false,
  },
  week: vi.fn(),
  role: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => mocks.auth,
  instructorViewKey: "kmove-instructor-view",
}));
vi.mock("@/lib/tutoring-availability", () => ({
  getTutoringWeek: mocks.week,
  getTutoringRole: mocks.role,
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    search,
    children,
  }: {
    to: string;
    search?: Record<string, string>;
    children: ReactNode;
  }) => <a href={search ? to + "?" + new URLSearchParams(search) : to}>{children}</a>,
}));

const sample = {
  start_at: "2026-12-08T00:00:00Z",
  end_at: "2026-12-08T03:00:00Z",
};
function showPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <TutoringWeekPage />
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-05T15:30:00Z")); // Sunday in Seoul.
  Object.assign(mocks.auth, {
    user: null,
    status: "signedOut",
    needsPinSetup: false,
    isStudentPreview: false,
    canChooseView: false,
    isPasswordRecovery: false,
  });
  mocks.week.mockReset().mockResolvedValue([sample]);
  mocks.role.mockReset().mockResolvedValue("ineligible");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("shows seven Korean dates, public ranges and a login return link without loading a student record", async () => {
  showPage();
  expect(await screen.findByText("09:00")).toBeVisible();
  expect(mocks.week).toHaveBeenCalledWith("2026-12-06");
  expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(7);
  const tuesday = screen.getByRole("region", { name: "2026년 12월 8일 (화)" });
  expect(within(tuesday).getByRole("listitem")).toHaveTextContent("09:00 – 12:00");
  expect(screen.getByRole("link", { name: "로그인하기" })).toHaveAttribute(
    "href",
    "/login?returnTo=tutoring",
  );
  expect(screen.queryByRole("button", { name: /예약/ })).toBeNull();
  expect(mocks.role).not.toHaveBeenCalled();
});

it("does not carry public availability across weeks or display internal errors", async () => {
  let rejectNext!: (reason: Error) => void;
  mocks.week.mockResolvedValueOnce([sample]).mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        rejectNext = reject;
      }),
  );
  showPage();
  await screen.findByText("09:00");
  fireEvent.click(screen.getByRole("button", { name: "다음 주" }));
  expect(screen.queryByText("09:00")).toBeNull();
  expect(mocks.week).toHaveBeenCalledWith("2026-12-13");
  await act(async () => rejectNext(new Error("private backend detail")));
  expect(await screen.findByRole("alert")).toHaveTextContent("일정을 불러오지 못했습니다.");
  expect(screen.queryByText(/private backend detail/)).toBeNull();
  expect(screen.queryByText("시간대 없음")).toBeNull();
  mocks.week.mockResolvedValueOnce([]);
  fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
  expect(await screen.findAllByText("시간대 없음")).toHaveLength(7);
});

it.each([
  ["student", "TUTORING 수강생으로 로그인했습니다."],
  ["instructor", "강사로 로그인했습니다."],
  ["ineligible", "개인과외 수강 대상이 아닌 계정입니다."],
])(
  "uses the server's %s role while keeping the weekly calendar read-only",
  async (role, message) => {
    mocks.auth.user = { id: "user-a" };
    mocks.auth.status = role === "instructor" ? "instructor" : "student";
    mocks.role.mockResolvedValue(role);
    showPage();
    expect(await screen.findByText(message, { exact: false })).toBeVisible();
    expect(Boolean(screen.queryByRole("link", { name: "CLASSES에서 운영 시간 설정" }))).toBe(
      role === "instructor",
    );
    expect(screen.getByRole("link", { name: "LMS 홈" })).toHaveAttribute("href", "/?view=lms");
    expect(screen.queryByRole("button", { name: /예약/ })).toBeNull();
  },
);

it("preserves a PIN setup return link and does not load eligibility before verification", async () => {
  Object.assign(mocks.auth, { user: { id: "t" }, status: "student", needsPinSetup: true });
  showPage();
  await screen.findByText("09:00");
  expect(screen.getByRole("link", { name: "비밀번호 설정" })).toHaveAttribute(
    "href",
    "/password?returnTo=tutoring",
  );
  expect(mocks.role).not.toHaveBeenCalled();
});

it("does not show instructor management in student preview or on server authorization failure", async () => {
  Object.assign(mocks.auth, {
    user: { id: "instructor" },
    status: "student",
    isStudentPreview: true,
  });
  showPage();
  await screen.findByText("09:00");
  expect(mocks.role).not.toHaveBeenCalled();
  expect(screen.queryByRole("link", { name: "CLASSES에서 운영 시간 설정" })).toBeNull();
  cleanup();
  mocks.auth.isStudentPreview = false;
  mocks.role.mockRejectedValue(new Error("private role detail"));
  showPage();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "개인과외 수강 자격을 확인하지 못했습니다.",
  );
  expect(screen.queryByText("private role detail")).toBeNull();
  expect(screen.queryByRole("link", { name: "CLASSES에서 운영 시간 설정" })).toBeNull();
});

it("honors the instructor's existing student-preview choice outside the protected layout", async () => {
  Object.assign(mocks.auth, {
    user: { id: "instructor", last_sign_in_at: "signed" },
    status: "instructor",
    canChooseView: true,
  });
  sessionStorage.setItem(
    "kmove-instructor-view",
    JSON.stringify({ session: "instructor:signed", view: "student" }),
  );
  try {
    showPage();
    await screen.findByText("09:00");
    expect(mocks.role).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: "CLASSES에서 운영 시간 설정" })).toBeNull();
  } finally {
    sessionStorage.removeItem("kmove-instructor-view");
  }
});
