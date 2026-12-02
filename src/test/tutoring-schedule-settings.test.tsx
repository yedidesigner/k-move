import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getBookingDashboard, type TutorBooking } from "@/lib/tutoring-bookings";
import { SessionManager } from "@/components/instructor/SessionManager";
import { TutoringScheduleSettings } from "@/components/instructor/TutoringScheduleSettings";
import {
  getTutoringSettings,
  saveTutoringSettings,
  type TutoringSettings,
} from "@/lib/tutoring-availability";

vi.mock("@/lib/tutoring-availability", () => ({
  getTutoringSettings: vi.fn(),
  saveTutoringSettings: vi.fn(),
}));
vi.mock("@/lib/tutoring-bookings", () => ({ getBookingDashboard: vi.fn() }));
vi.mock("@/components/instructor/ClassroomManager", () => ({ ClassroomManager: () => null }));
vi.mock("@/components/instructor/ContentManager", () => ({ ContentManager: () => null }));
vi.mock("@/components/instructor/ClassroomTestTools", () => ({ ClassroomTestTools: () => null }));

const stored: TutoringSettings = {
  revision: 4,
  step_minutes: 30,
  horizon_days: 42,
  notice_hours: 12,
  change_notice_hours: 36,
  buffer_minutes: 45,
  max_future: 4,
  windows: [],
  holidays: [],
  exceptions: [],
};

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}
function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe("instructor tutoring schedule", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getBookingDashboard).mockResolvedValue({
      enabled: false,
      accounts: [],
      bookings: [],
    });
    vi.mocked(getTutoringSettings).mockResolvedValue(stored);
    vi.mocked(saveTutoringSettings).mockImplementation(async (s) => ({
      ...s,
      revision: s.revision + 1,
    }));
  });
  afterEach(cleanup);

  it("loads only on opening, keeps a local draft between tabs, and saves all windows and closed dates explicitly", async () => {
    render(<SessionManager />);
    expect(getTutoringSettings).not.toHaveBeenCalled();
    click("TUTORING 일정 설정");
    expect(await screen.findByText("등록된 주간 시간대가 없습니다.")).toBeVisible();
    expect(screen.getByLabelText("예약을 여는 기간 (일)")).toHaveValue(42);
    click("시간대 추가");
    change("시작 시각", "08:00");
    change("종료 시각", "12:00");
    click("시간대 추가");
    const afternoon = within(screen.getByRole("group", { name: "시간대 2" }));
    fireEvent.change(afternoon.getByLabelText("시작 시각"), { target: { value: "14:30" } });
    fireEvent.change(afternoon.getByLabelText("종료 시각"), { target: { value: "24:00" } });
    click("휴무일 추가");
    change("휴무일 1", "2027-01-04");
    change("수업 사이 여유 시간 (분)", "25");
    click("교실 관리");
    click("TUTORING 일정 설정");
    expect(getTutoringSettings).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("휴무일 1")).toHaveValue("2027-01-04");
    expect(saveTutoringSettings).not.toHaveBeenCalled();
    click("일정 설정 저장");
    await screen.findByText("일정 설정을 저장했습니다.");
    expect(saveTutoringSettings).toHaveBeenCalledWith({
      ...stored,
      buffer_minutes: 25,
      holidays: ["2027-01-04"],
      windows: [
        { weekday: 1, start_minute: 480, end_minute: 720 },
        { weekday: 1, start_minute: 870, end_minute: 1440 },
      ],
    });
    click("시간대 1 삭제");
    click("휴무일 1 삭제");
    click("일정 설정 저장");
    await waitFor(() =>
      expect(saveTutoringSettings).toHaveBeenLastCalledWith(
        expect.objectContaining({
          revision: 5,
          holidays: [],
          windows: [{ weekday: 1, start_minute: 870, end_minute: 1440 }],
        }),
      ),
    );
  });

  it("saves overnight opt-in and warns about confirmed bookings affected by the change", async () => {
    vi.mocked(getBookingDashboard).mockResolvedValue({
      enabled: true,
      accounts: [],
      bookings: [{ conflict: true } as TutorBooking],
    });
    render(<TutoringScheduleSettings />);
    const option = await screen.findByRole("checkbox");
    expect(option).not.toBeChecked();
    fireEvent.click(option);
    click("일정 설정 저장");
    expect(await screen.findByText(/기존 예약 1건이 새 운영 설정과 충돌합니다/)).toBeVisible();
    expect(saveTutoringSettings).toHaveBeenCalledWith({ ...stored, allow_overnight: true });
    expect(screen.getByRole("link", { name: "전체 예약 확인" })).toHaveAttribute(
      "href",
      "/tutoring",
    );
  });

  it("rejects overlapping windows and duplicate dates before saving", async () => {
    vi.mocked(getTutoringSettings).mockResolvedValue({
      ...stored,
      windows: [{ weekday: 1, start_minute: 480, end_minute: 720 }],
      holidays: ["2027-03-03"],
    });
    render(<TutoringScheduleSettings />);
    await screen.findByLabelText("휴무일 1");
    click("시간대 추가");
    const second = within(screen.getByRole("group", { name: "시간대 2" }));
    fireEvent.change(second.getByLabelText("시작 시각"), { target: { value: "11:59" } });
    fireEvent.change(second.getByLabelText("종료 시각"), { target: { value: "14:00" } });
    click("일정 설정 저장");
    expect(screen.getByRole("alert")).toHaveTextContent("시간이 겹칩니다");
    fireEvent.change(second.getByLabelText("시작 시각"), { target: { value: "12:00" } });
    click("휴무일 추가");
    change("휴무일 2", "2027-03-03");
    click("일정 설정 저장");
    expect(screen.getByRole("alert")).toHaveTextContent("같은 휴무일");
    expect(saveTutoringSettings).not.toHaveBeenCalled();
  });

  it("loads, edits and removes date-specific blocks and openings without changing the recurring schedule", async () => {
    const date = "2027-03-05";
    const original = {
      ...stored,
      windows: [{ weekday: 5, start_minute: 480, end_minute: 960 }],
      holidays: ["2027-03-06"],
      exceptions: [{ date, kind: "closed" as const, start_minute: 720, end_minute: 900 }],
    };
    vi.mocked(getTutoringSettings).mockResolvedValue(original);
    render(<TutoringScheduleSettings />);
    const first = within(await screen.findByRole("group", { name: "날짜별 조정 1" }));
    expect(first.getByLabelText("시작 시각")).toHaveValue("12:00");
    expect(first.getByLabelText("조정 방식")).toHaveValue("closed");
    click("날짜별 조정 추가");
    const second = within(screen.getByRole("group", { name: "날짜별 조정 2" }));
    fireEvent.change(second.getByLabelText("날짜"), { target: { value: date } });
    fireEvent.change(second.getByLabelText("조정 방식"), { target: { value: "open" } });
    fireEvent.change(second.getByLabelText("시작 시각"), { target: { value: "14:00" } });
    fireEvent.change(second.getByLabelText("종료 시각"), { target: { value: "24:00" } });
    click("일정 설정 저장");
    await screen.findByText("일정 설정을 저장했습니다.");
    expect(saveTutoringSettings).toHaveBeenLastCalledWith({
      ...original,
      exceptions: [
        ...original.exceptions,
        { date, kind: "open", start_minute: 840, end_minute: 1440 },
      ],
    });
    click("날짜별 조정 1 삭제");
    click("일정 설정 저장");
    await screen.findByText("일정 설정을 저장했습니다.");
    expect(saveTutoringSettings).toHaveBeenLastCalledWith({
      ...original,
      revision: 5,
      exceptions: [{ date, kind: "open", start_minute: 840, end_minute: 1440 }],
    });
  });

  it("rejects same-kind overlaps or malformed times and accepts adjacent date-specific windows", async () => {
    const date = "2028-02-29";
    vi.mocked(getTutoringSettings).mockResolvedValue({
      ...stored,
      exceptions: [{ date, kind: "closed", start_minute: 480, end_minute: 720 }],
    });
    render(<TutoringScheduleSettings />);
    await screen.findByLabelText("조정 방식");
    click("날짜별 조정 추가");
    const row = within(screen.getByRole("group", { name: "날짜별 조정 2" }));
    fireEvent.change(row.getByLabelText("날짜"), { target: { value: date } });
    fireEvent.change(row.getByLabelText("시작 시각"), { target: { value: "11:00" } });
    fireEvent.change(row.getByLabelText("종료 시각"), { target: { value: "24:01" } });
    click("일정 설정 저장");
    expect(screen.getByRole("alert")).toHaveTextContent("HH:MM");
    fireEvent.change(row.getByLabelText("종료 시각"), { target: { value: "11:00" } });
    click("일정 설정 저장");
    expect(screen.getByRole("alert")).toHaveTextContent("종료 시각은 시작 시각보다 늦어야");
    fireEvent.change(row.getByLabelText("종료 시각"), { target: { value: "13:00" } });
    click("일정 설정 저장");
    expect(screen.getByRole("alert")).toHaveTextContent("같은 종류의 조정 시간이 겹칩니다");
    expect(saveTutoringSettings).not.toHaveBeenCalled();
    fireEvent.change(row.getByLabelText("시작 시각"), { target: { value: "12:00" } });
    click("일정 설정 저장");
    await screen.findByText("일정 설정을 저장했습니다.");
    expect(saveTutoringSettings).toHaveBeenCalledTimes(1);
  });

  it("retains conflicting edits until an explicit reload and then uses the latest revision", async () => {
    vi.mocked(saveTutoringSettings).mockRejectedValueOnce({ code: "40001" });
    render(<TutoringScheduleSettings />);
    await screen.findByLabelText("시작 시각 간격 (분)");
    change("시작 시각 간격 (분)", "40");
    click("일정 설정 저장");
    expect(await screen.findByRole("alert")).toHaveTextContent("다른 창에서 설정이 변경");
    expect(screen.getByLabelText("시작 시각 간격 (분)")).toHaveValue(40);
    expect(screen.getByRole("button", { name: "일정 설정 저장" })).toBeDisabled();
    vi.mocked(getTutoringSettings).mockResolvedValue({ ...stored, revision: 8, step_minutes: 60 });
    click("내 입력을 버리고 최신 설정 불러오기");
    await waitFor(() => expect(screen.getByLabelText("시작 시각 간격 (분)")).toHaveValue(60));
    change("시작 시각 간격 (분)", "45");
    click("일정 설정 저장");
    await screen.findByText("일정 설정을 저장했습니다.");
    expect(saveTutoringSettings).toHaveBeenLastCalledWith({
      ...stored,
      revision: 8,
      step_minutes: 45,
    });
  });

  it("offers retry without invented defaults after a read error", async () => {
    vi.mocked(getTutoringSettings).mockRejectedValueOnce(new Error("network"));
    render(<TutoringScheduleSettings />);
    await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: "일정 설정 저장" })).toBeNull();
    click("다시 불러오기");
    expect(await screen.findByLabelText("예약을 여는 기간 (일)")).toHaveValue(42);
  });
});
