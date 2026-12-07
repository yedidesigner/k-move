import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
  dashboard: vi.fn(),
  choices: vi.fn(),
  submit: vi.fn(),
  role: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => mocks.auth,
  instructorViewKey: "kmove-instructor-view",
}));
vi.mock("@/lib/tutoring-availability", () => ({
  getTutoringCalendarWeek: mocks.week,
  getTutoringRole: mocks.role,
}));
vi.mock("@/components/AuthRedirect", () => ({
  AuthRedirect: ({ to }: { to: string }) => <p>redirect {to}</p>,
}));
vi.mock("@/lib/tutoring-bookings", () => ({
  getBookingDashboard: mocks.dashboard,
  getBookingChoices: mocks.choices,
  submitBooking: mocks.submit,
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

const firstWeek = "2026-12-07";
const nextWeek = "2026-12-14";
const sample = {
  start_at: "2026-12-08T00:00:00Z",
  end_at: "2026-12-08T03:00:00Z",
};
const weekData = { first_week: firstWeek, last_week: nextWeek, slots: [sample] };

function dayButton(day: number) {
  return within(screen.getByRole("group", { name: "날짜 선택" })).getByRole("button", {
    name: new RegExp(`2026년 12월 ${day}일`),
  });
}
function dayDetails() {
  return within(screen.getByRole("region", { name: "선택한 날짜의 수업 시간" }));
}
function showPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <TutoringWeekPage />
    </QueryClientProvider>,
  );
  return client;
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-06T15:30:00Z")); // Still Sunday UTC, already Monday in Seoul.
  Object.assign(mocks.auth, {
    user: null,
    status: "signedOut",
    needsPinSetup: false,
    isStudentPreview: false,
    canChooseView: false,
    isPasswordRecovery: false,
  });
  mocks.dashboard.mockReset().mockResolvedValue({ enabled: false, accounts: [], bookings: [] });
  mocks.choices.mockReset().mockResolvedValue([]);
  mocks.submit.mockReset().mockResolvedValue(undefined);
  mocks.week.mockReset().mockResolvedValue(weekData);
  mocks.role.mockReset().mockResolvedValue("ineligible");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("opens on the current Seoul Monday with seven ordered dates and the public sign-in link", async () => {
  showPage();
  await waitFor(() => expect(mocks.week).toHaveBeenCalledWith(firstWeek));
  const days = within(screen.getByRole("group", { name: "날짜 선택" })).getAllByRole("button");
  expect(days.map((button) => button.getAttribute("aria-label"))).toEqual([
    "2026년 12월 7일 (월)",
    "2026년 12월 8일 (화)",
    "2026년 12월 9일 (수)",
    "2026년 12월 10일 (목)",
    "2026년 12월 11일 (금)",
    "2026년 12월 12일 (토)",
    "2026년 12월 13일 (일)",
  ]);
  expect(dayButton(7)).toHaveAttribute("aria-current", "date");
  expect(screen.getByRole("region", { name: "주간 시간표" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "로그인하기" })).toHaveAttribute(
    "href",
    "/login?returnTo=tutoring",
  );
  expect(screen.queryByRole("button", { name: /예약/ })).toBeNull();
  expect(mocks.role).not.toHaveBeenCalled();
});

it("lists just the selected date's three-hour candidates, including overlapping starts, without private details", async () => {
  mocks.week.mockResolvedValue({
    ...weekData,
    slots: [
      { ...sample, title: "민감한 개인 일정", attendee_email: "private@example.com" },
      { start_at: "2026-12-08T00:30:00Z", end_at: "2026-12-08T03:30:00Z" },
      { start_at: "2026-12-09T14:00:00Z", end_at: "2026-12-09T17:00:00Z" },
    ],
  });
  showPage();
  await screen.findByRole("region", { name: "선택한 날짜의 수업 시간" });
  fireEvent.click(dayButton(7));
  expect(dayDetails().getByText("가능한 시간대가 없습니다.")).toBeVisible();
  fireEvent.click(dayButton(8));
  expect(dayButton(8)).toHaveAttribute("aria-pressed", "true");
  const candidates = dayDetails().getAllByRole("listitem");
  expect(candidates).toHaveLength(2);
  expect(candidates[0]).toHaveTextContent(/오전 9:00.*오후 12:00/);
  expect(candidates[1]).toHaveTextContent(/오전 9:30.*오후 12:30/);
  fireEvent.click(dayButton(9));
  expect(dayDetails().getAllByRole("listitem")).toHaveLength(1);
  expect(dayDetails().getByRole("listitem")).toHaveTextContent(/오후 11:00.*다음 날 오전 2:00/);
  expect(dayDetails().queryByText(/오전 9:00/)).toBeNull();
  expect(screen.queryByText(/민감한 개인 일정|private@example.com/)).toBeNull();
  expect(mocks.week).toHaveBeenCalledTimes(1);
});

it("labels each hour across noon and preserves minute and day boundaries in a midnight-spanning block", async () => {
  mocks.week.mockResolvedValue({
    ...weekData,
    slots: [{ start_at: "2026-12-08T12:45:00Z", end_at: "2026-12-08T15:45:00Z" }],
  });
  showPage();
  const grid = within(screen.getByRole("region", { name: "주간 시간표" }));
  const range = "오후 9:45 – 다음 날 오전 12:00";
  const block = await grid.findByRole("button", {
    name: `2026년 12월 8일 (화) ${range} 수업 시간 확인`,
  });
  expect(block).toHaveAttribute("title", range);
  expect(block).toHaveTextContent(range);
  for (const label of ["오전 10:00", "오전 11:00", "오후 12:00", "오후 1:00"]) {
    expect(grid.getByText(label)).toBeVisible();
  }
  fireEvent.click(dayButton(8));
  expect(dayDetails().getByRole("listitem")).toHaveTextContent(/오후 9:45.*다음 날 오전 12:45/);
});

it("draws every hour from the default morning start through the midnight boundary even with no slots", async () => {
  mocks.week.mockResolvedValue({ ...weekData, slots: [] });
  showPage();
  await screen.findByRole("region", { name: "선택한 날짜의 수업 시간" });
  const grid = screen.getByRole("region", { name: "주간 시간표" });
  const axis = within(grid).getByText("자정 12시").parentElement!;
  const labels = [...axis.children].map((tick) => tick.textContent);
  expect(labels).toEqual([
    "오전 10:00",
    "오전 11:00",
    "오후 12:00",
    "오후 1:00",
    "오후 2:00",
    "오후 3:00",
    "오후 4:00",
    "오후 5:00",
    "오후 6:00",
    "오후 7:00",
    "오후 8:00",
    "오후 9:00",
    "오후 10:00",
    "오후 11:00",
    "자정 12시",
  ]);
  expect(grid.style.getPropertyValue("--tutor-rows")).toBe("14");
});

it("shows earlier starts and aligns Sunday's 11 PM continuation to the final midnight edge", async () => {
  mocks.week.mockResolvedValue({
    ...weekData,
    slots: [sample, { start_at: "2026-12-13T14:00:00Z", end_at: "2026-12-13T17:00:00Z" }],
  });
  showPage();
  const grid = screen.getByRole("region", { name: "주간 시간표" });
  const lastHour = await within(grid).findByRole("button", {
    name: /12월 13일.*오후 11:00.*다음 날 오전 12:00/,
  });
  expect(within(grid).getByText("오전 9:00")).toBeVisible();
  expect(within(grid).getByText("자정 12시")).toBeVisible();
  expect(grid.style.getPropertyValue("--tutor-rows")).toBe("15");
  const top = Number.parseFloat(lastHour.style.top);
  const height = Number.parseFloat(lastHour.style.height);
  expect(height).toBeCloseTo(100 / 15);
  expect(top + height).toBeCloseTo(100);
});

it("opens a grid range to inspect only its exact candidates", async () => {
  mocks.week.mockResolvedValue({
    ...weekData,
    slots: [
      sample,
      { start_at: "2026-12-08T00:30:00Z", end_at: "2026-12-08T03:30:00Z" },
      { start_at: "2026-12-08T08:00:00Z", end_at: "2026-12-08T11:00:00Z" },
    ],
  });
  showPage();
  const grid = within(screen.getByRole("region", { name: "주간 시간표" }));
  const morning = await grid.findByRole("button", { name: /12월 8일.*오전 9:00.*오후 12:30/ });
  const evening = grid.getByRole("button", { name: /12월 8일.*오후 5:00.*오후 8:00/ });
  fireEvent.click(morning);
  expect(dayDetails().getAllByRole("listitem")).toHaveLength(2);
  expect(dayDetails().queryByText("오후 5:00")).toBeNull();
  fireEvent.click(evening);
  expect(dayDetails().getAllByRole("listitem")).toHaveLength(1);
  expect(dayDetails().getByRole("listitem")).toHaveTextContent(/오후 5:00.*오후 8:00/);
  expect(screen.queryByRole("button", { name: /예약/ })).toBeNull();
});

const sundayCarryover = {
  start_at: "2026-12-06T14:00:00Z", // Sunday 23:00 KST
  end_at: "2026-12-06T17:00:00Z", // Monday 02:00 KST
};

it("displays an explicitly allowed overnight carryover while selecting the first in-week start for the day list", async () => {
  mocks.week.mockResolvedValue({ ...weekData, slots: [sundayCarryover, sample] });
  showPage();
  const grid = within(screen.getByRole("region", { name: "주간 시간표" }));
  await screen.findByRole("region", { name: "선택한 날짜의 수업 시간" });
  expect(grid.getByRole("button", { name: /12월 7일.*오전 12:00.*오전 2:00/ })).toBeVisible();
  expect(dayButton(8)).toHaveAttribute("aria-pressed", "true");
  expect(dayDetails().getByRole("listitem")).toHaveTextContent(/오전 9:00.*오후 12:00/);
  expect(dayDetails().queryByText(/오후 11:00/)).toBeNull();
  fireEvent.click(dayButton(7));
  expect(dayDetails().getByRole("listitem")).toHaveTextContent("전날 오후 11:00");
});

it("still selects a date inside the week when all candidates started on the preceding Sunday", async () => {
  mocks.week.mockResolvedValue({ ...weekData, slots: [sundayCarryover] });
  showPage();
  await screen.findByRole("region", { name: "선택한 날짜의 수업 시간" });
  expect(dayButton(7)).toHaveAttribute("aria-pressed", "true");
  expect(dayDetails().getByRole("listitem")).toHaveTextContent("전날 오후 11:00");
});

it("disables navigation at the server's first and last weeks", async () => {
  mocks.week.mockImplementation(async (week: string) =>
    week === firstWeek ? weekData : { ...weekData, slots: [] },
  );
  showPage();
  const previous = screen.getByRole("button", { name: "이전 주" });
  const next = screen.getByRole("button", { name: "다음 주" });
  await waitFor(() => expect(next).toBeEnabled());
  expect(previous).toBeDisabled();
  fireEvent.click(previous);
  fireEvent.click(next);
  await waitFor(() => expect(previous).toBeEnabled());
  expect(next).toBeDisabled();
  fireEvent.click(next);
  expect(dayButton(14)).toHaveAttribute("aria-pressed", "true");
  expect(mocks.week.mock.calls.map(([week]) => week)).toEqual([firstWeek, nextWeek]);
  fireEvent.click(screen.getByRole("button", { name: "이번 주" }));
  await waitFor(() => expect(dayButton(7)).toHaveAttribute("aria-current", "date"));
});

it("returns to a valid week when the instructor shortens the horizon while the page is open", async () => {
  let lastWeek = nextWeek;
  mocks.week.mockImplementation(async (week: string) => ({
    first_week: firstWeek,
    last_week: lastWeek,
    slots: week === firstWeek ? [sample] : [],
  }));
  const client = showPage();
  const next = screen.getByRole("button", { name: "다음 주" });
  await waitFor(() => expect(next).toBeEnabled());
  fireEvent.click(next);
  await waitFor(() => expect(dayButton(14)).toHaveAttribute("aria-pressed", "true"));
  lastWeek = firstWeek;
  await act(async () => {
    await client.invalidateQueries();
  });
  await waitFor(() => expect(dayButton(7)).toHaveAttribute("aria-current", "date"));
  expect(next).toBeDisabled();
  expect(screen.getByRole("button", { name: "이전 주" })).toBeDisabled();
});

it("clears previous candidate data while another week loads, distinguishes failure from no slots, and can retry", async () => {
  let rejectNext!: (reason: Error) => void;
  mocks.week.mockResolvedValueOnce(weekData).mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        rejectNext = reject;
      }),
  );
  showPage();
  await screen.findByRole("region", { name: "선택한 날짜의 수업 시간" });
  fireEvent.click(dayButton(8));
  expect(await dayDetails().findByRole("listitem")).toHaveTextContent(/오전 9:00.*오후 12:00/);
  fireEvent.click(screen.getByRole("button", { name: "다음 주" }));
  expect(screen.queryByRole("listitem")).toBeNull();
  expect(mocks.week).toHaveBeenCalledWith(nextWeek);
  await act(async () => rejectNext(new Error("private backend detail")));
  expect(await screen.findByRole("alert")).toHaveTextContent("일정을 불러오지 못했습니다.");
  expect(screen.queryByText(/private backend detail/)).toBeNull();
  expect(screen.queryByText("가능한 시간대가 없습니다.")).toBeNull();
  mocks.week.mockResolvedValueOnce({ ...weekData, slots: [] });
  fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
  expect(await screen.findByText("가능한 시간대가 없습니다.")).toBeVisible();
});

it.each([
  ["student", "TUTORING 수강생으로 로그인했습니다."],
  ["instructor", "강사로 로그인했습니다."],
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

it.each(["ineligible", "pin", "preview", "error"])(
  "guards direct entry for %s before showing the timetable",
  async (mode) => {
    Object.assign(mocks.auth, {
      user: { id: "fixture" },
      status: "student",
      needsPinSetup: mode === "pin",
      isStudentPreview: mode === "preview",
    });
    if (mode === "error") mocks.role.mockRejectedValue(new Error("private"));
    showPage();
    if (mode === "error") expect(await screen.findByRole("alert")).toBeVisible();
    else
      expect(
        await screen.findByText(mode === "pin" ? "redirect /password" : "redirect /"),
      ).toBeVisible();
    expect(mocks.week).not.toHaveBeenCalled();
    expect(mocks.dashboard).not.toHaveBeenCalled();
  },
);

it("opens the booking confirmation from a bookable slot, using the server's name and sequence", async () => {
  Object.assign(mocks.auth, { user: { id: "fixture" }, status: "student" });
  mocks.role.mockResolvedValue("student");
  mocks.dashboard.mockResolvedValue({
    enabled: true,
    accounts: [{ id: "fixture", name: "김나나", last_total: 24, last_cycle: 4 }],
    bookings: [],
  });
  mocks.choices.mockResolvedValue([{ ...sample, total: 25, cycle: 1 }]);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  showPage();
  fireEvent.click(await screen.findByRole("button", { name: /12월 8일.*수업 시간 확인/ }));
  fireEvent.click(await screen.findByRole("button", { name: "예약하기" }));
  expect(screen.getByText("김나나 / 25회차 (1/4) 예정")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "180분 예약 확정" }));
  await waitFor(() =>
    expect(mocks.submit).toHaveBeenCalledWith(
      { p_action: "create", p_start: sample.start_at },
      expect.any(String),
    ),
  );
});
it("opens the public month grid and returns to the chosen date in week view", async () => {
  showPage();
  await screen.findByRole("region", { name: "선택한 날짜의 수업 시간" });
  fireEvent.change(screen.getByRole("combobox", { name: "캘린더 보기" }), {
    target: { value: "month" },
  });
  const month = within(screen.getByRole("region", { name: "월간 시간표" }));
  fireEvent.click(month.getByRole("button", { name: "2026년 12월 8일 (화)" }));
  expect(dayButton(8)).toHaveAttribute("aria-pressed", "true");
});

it("closes expired Google availability for anonymous visitors in both calendar views", async () => {
  mocks.week.mockResolvedValue({ ...weekData, valid_until: "2026-12-06T15:29:59Z" });
  showPage();
  expect(await screen.findByText("현재 예약 불가")).toBeVisible();
  expect(screen.queryByRole("button", { name: /수업 시간 확인/ })).toBeNull();
  fireEvent.change(screen.getByLabelText("캘린더 보기"), { target: { value: "month" } });
  expect(await screen.findByRole("region", { name: "월간 시간표" })).toBeVisible();
  expect(screen.queryByText("예약 가능")).toBeNull();
  expect(mocks.choices).not.toHaveBeenCalled();
});

it("a student can review bookings without an active booking grant", async () => {
  Object.assign(mocks.auth, { user: { id: "learner" }, status: "student" });
  mocks.role.mockResolvedValue("student");
  mocks.week.mockResolvedValue({ ...weekData, valid_until: "2026-12-06T15:32:00Z" });
  mocks.dashboard.mockResolvedValue({
    mode: "google",
    enabled: true,
    can_book: false,
    bookings: [],
    accounts: [],
  });
  showPage();
  expect(await screen.findByRole("button", { name: "내 예약 일정" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Google 캘린더 관리" })).toBeNull();
  expect(screen.queryByRole("button", { name: "예약하기" })).toBeNull();
  expect(mocks.choices).not.toHaveBeenCalled();
});

it("shows that an unconfirmed move retains the student's original booking", async () => {
  Object.assign(mocks.auth, { user: { id: "learner" }, status: "student" });
  mocks.role.mockResolvedValue("student");
  mocks.dashboard.mockResolvedValue({
    mode: "google",
    enabled: true,
    can_book: true,
    accounts: [],
    bookings: [
      {
        id: "fixture-booking",
        name: "테스트",
        start_at: sample.start_at,
        end_at: sample.end_at,
        move_to: "2026-12-10T03:00:00Z",
        pending: "move",
        state: "scheduled",
        acknowledged: true,
        sync: "failed",
        total: 25,
        cycle: 1,
        consumed: null,
      },
    ],
  });
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  showPage();
  fireEvent.click(await screen.findByRole("button", { name: "내 예약 일정" }));
  expect(await screen.findByText(/LMS에는 기존 예약 시간이 유지/)).toBeVisible();
  expect(screen.getByText(/변경 요청/)).toBeVisible();
});
