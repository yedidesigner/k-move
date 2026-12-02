import { z } from "zod";
import { getSupabase } from "./supabase";
const adminSchema = z.object({
  connected: z.boolean(),
  calendar: z.string().nullable().optional(),
  open: z.boolean(),
  fixture: z.boolean(),
  checked: z.string().nullable(),
  issue: z.string().nullable(),
  sources: z.string().array(),
  students: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      email: z.string().nullable(),
      enabled: z.boolean(),
    }),
  ),
  failures: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      operation: z.string(),
      issue: z.string().nullable(),
      attempts: z.number(),
      retryable: z.boolean().optional(),
    }),
  ),
});
export async function googleAdmin() {
  const { data, error } = await getSupabase().rpc("kmove_tutor_google_admin");
  if (error) throw Error("연결 상태를 조회할 수 없습니다.");
  return adminSchema.parse(data);
}
export async function googleRequest(op: string, body: unknown = {}) {
  const {
    data: { session },
  } = await getSupabase().auth.getSession();
  if (!session) throw Error("로그인이 필요합니다.");
  const r = await fetch("/api/tutoring/google/" + op, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + session.access_token,
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw Error("Google 연결과 캘린더 권한을 확인해 주세요.");
  return z.object({ url: z.string().url().optional() }).parse(await r.json());
}
export async function setGoogleStudent(
  student: string,
  email: string,
  enabled: boolean,
  verified: boolean,
) {
  const { error } = await getSupabase().rpc("kmove_tutor_google_student", {
    p_student: student,
    p_email: email,
    p_enabled: enabled,
    p_verified: verified,
  });
  if (error) throw Error("수강 상태와 확인한 초대 이메일을 다시 확인해 주세요.");
}
