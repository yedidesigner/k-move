import { z } from "zod";
import { getSupabase } from "./supabase";

const timestamp = z.string().datetime({ offset: true });
const slot = z.object({ start_at: timestamp, end_at: timestamp }).strict();
const date = z.string().date();
const monday = date.refine((day) => new Date(day + "T00:00:00Z").getUTCDay() === 1);
const calendarWeek = z
  .object({
    first_week: monday,
    last_week: monday,
    slots: slot.array(),
    valid_until: timestamp.optional(),
  })
  .strict()
  .refine((week) => week.first_week <= week.last_week);
const role = z.enum(["student", "instructor", "ineligible"]);
const settings = z.object({
  allow_overnight: z.boolean().optional(),
  revision: z.number().int().positive(),
  step_minutes: z.number().int(),
  horizon_days: z.number().int(),
  notice_hours: z.number().int(),
  change_notice_hours: z.number().int(),
  buffer_minutes: z.number().int(),
  max_future: z.number().int(),
  windows: z.array(
    z.object({
      weekday: z.number().int().min(0).max(6),
      start_minute: z.number().int(),
      end_minute: z.number().int(),
    }),
  ),
  holidays: z.array(date),
  exceptions: z.array(
    z.object({
      date,
      kind: z.enum(["open", "closed"]),
      start_minute: z.number().int().min(0).max(1439),
      end_minute: z.number().int().min(1).max(1440),
    }),
  ),
});

export type TutoringSettings = z.infer<typeof settings>;
export type TutoringRole = z.infer<typeof role>;
export type TutoringSlot = z.infer<typeof slot>;
export type TutoringCalendarWeek = z.infer<typeof calendarWeek>;

function checkRpc(error: { code: string } | null) {
  if (!error) return;
  const messages: Record<string, string> = {
    "40001": "다른 화면에서 설정을 변경했습니다. 최신 설정을 확인해 주세요.",
    "42501": "이 작업을 수행할 권한이 없습니다.",
    "22023": "운영 시간과 예약 정책 값을 다시 확인해 주세요.",
  };
  throw Object.assign(new Error(messages[error.code] ?? "수업 일정 정보를 확인할 수 없습니다."), {
    code: error.code,
  });
}

// Only this projection is available to the public calendar.
export async function getTutoringCalendarWeek(weekStart: string): Promise<TutoringCalendarWeek> {
  const { data, error } = await getSupabase().rpc("kmove_tutoring_calendar_week", {
    p_week_start: weekStart,
  });
  checkRpc(error);
  return calendarWeek.parse(data);
}

export async function getTutoringRole(): Promise<TutoringRole> {
  const { data, error } = await getSupabase().rpc("kmove_tutoring_role");
  checkRpc(error);
  return role.parse(data);
}

export async function getTutoringSettings(): Promise<TutoringSettings> {
  const { data, error } = await getSupabase().rpc("kmove_tutoring_get_settings");
  checkRpc(error);
  return settings.parse(data);
}

export async function saveTutoringSettings(input: TutoringSettings): Promise<TutoringSettings> {
  const { revision, ...policy } = settings.parse(input);
  const { data, error } = await getSupabase().rpc("kmove_tutoring_save_settings", {
    p_revision: revision,
    p_settings: policy,
  });
  checkRpc(error);
  return settings.parse(data);
}
