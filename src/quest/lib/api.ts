import { hasShortHair } from "./avatar";
import { z } from "zod";
import { getSupabase } from "@/lib/supabase";
import {
  isPreviewDemoActive,
  loadDemoQuestBoardPayload,
  saveDemoQuestBoardChange,
} from "@/lib/preview-demo";
import { statuses, type Player } from "./quest";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const entry = z.object({
  id: z.string(),
  time: z.string(),
  progress: z.number().int().min(0).max(100),
  status: z.enum(statuses),
  note: z.string(),
  link: z.string(),
  byTeacher: z.boolean().optional(),
});
const project = z.object({
  id: z.string(),
  title: z.string(),
  start: day,
  due: day,
  portfolio: z.boolean().optional(),
  slot: z.number().int().optional(),
  history: z.array(entry),
});
const payload = z.object({
  teacher: z.boolean(),
  players: z.array(
    z.object({
      key: z.string().uuid(),
      mine: z.boolean(),
      name: z.string(),
      revision: z.number().int().nonnegative(),
      planSize: z.union([z.literal(5), z.literal(7)]),
      projects: z.array(project),
    }),
  ),
});
export type Board = { teacher: boolean; players: Player[] };
export class NoQuestAccess extends Error {}
export function parseBoard(data: unknown): Board {
  const parsed = payload.parse(data);
  const players = parsed.players.map((p, id) => ({ ...p, id }));
  if (!parsed.teacher && players.filter((p) => p.mine).length !== 1) throw new NoQuestAccess();
  return { teacher: parsed.teacher, players };
}
async function unwrap(data: unknown, error: { message: string; code: string } | null) {
  if (error) {
    if (
      error.code === "42501" ||
      error.code === "PGRST301" ||
      error.message.includes("quest_forbidden")
    )
      throw new NoQuestAccess();
    if (error.code === "40001")
      throw new Error("다른 창에서 먼저 수정했어요. 창을 닫고 최신 내용을 확인해 주세요.");
    if (error.message.includes("quest_slot"))
      throw new Error("이미 사용 중인 계획 칸입니다. 최신 일정을 확인해 주세요.");
    if (error.message.includes("quest_dates")) throw new Error("시작일과 마감일을 확인해 주세요.");
    throw new Error("프로젝트를 처리하지 못했어요. 잠시 후 다시 시도해 주세요.");
  }
  const board = parseBoard(data);
  board.players = await Promise.all(
    board.players.map(async (player) => ({ ...player, shortHair: await hasShortHair(player.key) })),
  );
  return board;
}
export async function loadBoard(scope?: string) {
  if (scope || isPreviewDemoActive()) {
    try {
      return await unwrap(loadDemoQuestBoardPayload(scope), null);
    } catch (e) {
      const err = e as { message?: string; code?: string };
      return unwrap(null, { message: err.message ?? "quest_forbidden", code: err.code ?? "42501" });
    }
  }
  const { data, error } = await getSupabase().rpc("kmove_quest_board");
  return unwrap(data, error);
}
export async function saveChange(owner: Player, change: Record<string, unknown>, scope?: string) {
  if (scope || isPreviewDemoActive()) {
    try {
      return await unwrap(saveDemoQuestBoardChange(owner.key, owner.revision, change, scope), null);
    } catch (e) {
      const err = e as { message?: string; code?: string };
      return unwrap(null, { message: err.message ?? "quest_invalid", code: err.code ?? "22023" });
    }
  }
  // Only the stable enrollment key crosses the wire. Display position and names are not identities.
  const { data, error } = await getSupabase().rpc("kmove_quest_save", {
    p_student: owner.key,
    p_revision: owner.revision,
    p_change: change,
  });
  return unwrap(data, error);
}
