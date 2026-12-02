import { beforeEach, expect, it, vi } from "vitest";
import {
  getTutoringRole,
  getTutoringSettings,
  getTutoringWeek,
  saveTutoringSettings,
} from "@/lib/tutoring-availability";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({ rpc }) }));
beforeEach(() => rpc.mockReset());

const window = {
  start_at: "2026-12-08T01:00:00+00:00",
  end_at: "2026-12-08T04:00:00+00:00",
};

it("requests only the public weekly projection and accepts timestamp pairs", async () => {
  rpc.mockResolvedValue({ data: [window], error: null });
  expect(await getTutoringWeek("2026-12-06")).toEqual([window]);
  expect(rpc).toHaveBeenCalledExactlyOnceWith("kmove_tutoring_week", {
    p_week_start: "2026-12-06",
  });
});

it("fails closed on unexpected event details in the public response", async () => {
  rpc.mockResolvedValue({ data: [{ ...window, title: "private event" }], error: null });
  await expect(getTutoringWeek("2026-12-06")).rejects.toThrow();
});

it("requires an explicit role from the server", async () => {
  rpc.mockResolvedValue({ data: null, error: null });
  await expect(getTutoringRole()).rejects.toThrow();
});

it("propagates a revision conflict without exposing a backend error message", async () => {
  const policy = {
    windows: [],
    holidays: [],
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
