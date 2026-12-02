import { beforeEach, expect, it, vi } from "vitest";
import {
  getTutoringRole,
  getTutoringSettings,
  getTutoringCalendarWeek,
  saveTutoringSettings,
} from "@/lib/tutoring-availability";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({ rpc }) }));
beforeEach(() => rpc.mockReset());

const candidate = {
  start_at: "2026-12-08T01:00:00+00:00",
  end_at: "2026-12-08T04:00:00+00:00",
};

const week = { first_week: "2026-12-07", last_week: "2027-01-04", slots: [candidate] };

it("requests only the public week and receives the server navigation bounds", async () => {
  rpc.mockResolvedValue({ data: week, error: null });
  expect(await getTutoringCalendarWeek("2026-12-07")).toEqual(week);
  expect(rpc).toHaveBeenCalledExactlyOnceWith("kmove_tutoring_calendar_week", {
    p_week_start: "2026-12-07",
  });
});

it.each([
  { ...week, slots: [{ ...candidate, title: "private event" }] },
  { ...week, exceptions: [{ date: "2026-12-08", reason: "private" }] },
  { ...week, first_week: "2026-12-06" },
  { ...week, last_week: "2026-11-30" },
])("rejects unexpected public fields or invalid navigation bounds", async (data) => {
  rpc.mockResolvedValue({ data, error: null });
  await expect(getTutoringCalendarWeek("2026-12-07")).rejects.toThrow();
});

it("requires an explicit role from the server", async () => {
  rpc.mockResolvedValue({ data: null, error: null });
  await expect(getTutoringRole()).rejects.toThrow();
});

it("propagates a revision conflict without exposing a backend error message", async () => {
  const policy = {
    windows: [],
    holidays: [],
    exceptions: [
      { date: "2026-12-10", kind: "closed" as const, start_minute: 600, end_minute: 720 },
    ],
    step_minutes: 30,
    horizon_days: 28,
    notice_hours: 24,
    change_notice_hours: 24,
    buffer_minutes: 30,
    max_future: 4,
  };
  const settings = { ...policy, revision: 1 };
  rpc.mockResolvedValueOnce({ data: settings, error: null }).mockResolvedValueOnce({
    data: null,
    error: { code: "40001", message: "private backend detail" },
  });
  expect(await getTutoringSettings()).toEqual(settings);
  await expect(saveTutoringSettings(settings)).rejects.toMatchObject({
    code: "40001",
    message: "다른 화면에서 설정을 변경했습니다. 최신 설정을 확인해 주세요.",
  });
  expect(rpc).toHaveBeenLastCalledWith("kmove_tutoring_save_settings", {
    p_settings: policy,
    p_revision: 1,
  });
});
