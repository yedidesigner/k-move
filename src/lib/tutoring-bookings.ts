import { googleRequest } from "./tutor-google";
import { z } from "zod";
import { getSupabase } from "./supabase";

const account = z.object({
  id: z.string().uuid(),
  name: z.string(),
  last_total: z.number(),
  last_cycle: z.number(),
  test_scope: z.boolean(),
});
const sequence = { total: z.number().int(), cycle: z.number().int() };
const times = {
  start_at: z.string().datetime({ offset: true }),
  end_at: z.string().datetime({ offset: true }),
};
const choice = z.object({ ...times, ...sequence });
const booking = z.object({
  ...times,
  ...sequence,
  id: z.string().uuid(),
  student: z.string().uuid(),
  name: z.string(),
  revision: z.number(),
  acknowledged: z.boolean().optional(),
  provider_issue: z.string().nullable().optional(),
  pending: z.enum(["create", "move", "cancel"]).nullable().optional(),
  sync: z.string().optional(),
  invitation: z.string().nullable().optional(),
  move_to: z.string().nullable().optional(),
  conflict: z.boolean(),
  can_change: z.boolean(),
  can_settle: z.boolean(),
  consumed: z.boolean().nullable(),
  state: z.enum(["scheduled", "cancelled", "completed", "no_show", "makeup"]),
});
const dashboard = z.object({
  enabled: z.boolean(),
  mode: z.enum(["fixture", "google"]).optional(),
  can_book: z.boolean().optional(),
  accounts: account.array(),
  bookings: booking.array(),
});
export type TutorBooking = z.infer<typeof booking>;
export type BookingChoice = z.infer<typeof choice>;
export type TutorDashboard = z.infer<typeof dashboard>;
export type TutorCommand = {
  p_action: "baseline" | "create" | "move" | "cancel" | "completed" | "no_show" | "makeup";
  p_booking?: string;
  p_start?: string;
  p_revision?: number;
  p_student?: string;
  p_total?: number;
  p_cycle?: number;
  p_consume?: boolean;
};
async function rpc(name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await getSupabase().rpc(name, args);
  if (error)
    throw new Error(
      error.code === "P0001"
        ? error.message
        : error.code === "42501"
          ? "예약 권한을 확인해 주세요."
          : "예약 정보를 확인할 수 없습니다. 다시 조회해 주세요.",
    );
  return data;
}
export async function getBookingDashboard() {
  return dashboard.parse(await rpc("kmove_tutor_dashboard"));
}
export async function getBookingChoices(week: string, id: string | null, student?: string) {
  return choice.array().parse(
    await rpc("kmove_tutor_choices", {
      p_week: week,
      p_booking: id,
      ...(student ? { p_student: student } : {}),
    }),
  );
}
export async function submitBooking(command: TutorCommand, request: string, google = false) {
  if (google && (command.p_action === "create" || command.p_action === "move"))
    await googleRequest("refresh");
  await rpc("kmove_tutor_command", { ...command, p_request: request });
}
