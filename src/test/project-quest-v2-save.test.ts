import { afterEach, expect, it, vi } from "vitest";
import { createInitialAccountState, SHELF_VIEW_MESSAGE, type Placement } from "../quest/lib/engine";
import { fetchQuestState, saveRoomLayoutApi } from "../quest/lib/v1-api";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({ rpc }),
}));

const ctx = { ownerId: "room-qa", displayName: "수강생", preview: false };
const initial = createInitialAccountState(ctx.ownerId);
const shelf = initial.layouts.my_room.placements[0]!;
const hidden = [{ ...shelf, x: 2 }];

afterEach(() => {
  rpc.mockReset();
  localStorage.removeItem("kmove-quest-v1-account:" + ctx.ownerId);
});

it("saves a shelf-only room and keeps both starters hidden on reload", async () => {
  rpc.mockResolvedValueOnce({ data: {}, error: null });
  const saved = await saveRoomLayoutApi(ctx, initial, "my_room", hidden);
  expect(saved.ok).toBe(true);
  expect(rpc).toHaveBeenCalledWith("kmove_quest_save_layout", {
    p_room_id: "my_room", p_revision: 1, p_placements: hidden,
  });
  rpc.mockResolvedValueOnce({ data: { layouts: saved.state.layouts }, error: null });
  const { account } = await fetchQuestState(ctx);
  expect(account.layouts.my_room).toEqual({ revision: 2, placements: hidden });
});

it("rejects obstructions before the RPC and keeps the prior revision after a server error", async () => {
  const blocked = [...hidden, { ...initial.layouts.my_room.placements[1]!, x: 1, y: 2 }];
  const refused = await saveRoomLayoutApi(ctx, initial, "my_room", blocked);
  expect(refused.error).toBe(SHELF_VIEW_MESSAGE);
  expect(rpc).not.toHaveBeenCalled();
  for (const reject of [false, true]) {
    if (reject) rpc.mockRejectedValueOnce(new Error("offline"));
    else rpc.mockResolvedValueOnce({ error: { code: "40001" } });
    const failed = await saveRoomLayoutApi(ctx, initial, "my_room", hidden);
    expect(failed.ok).toBe(false);
    expect(failed.state).toBe(initial);
  }
});

it("loads the untouched v1 study kit as a desk with two occupied slots", async () => {
  const seed = (id: string, x: number, w = 1, h = 1): Placement =>
    ({ id, itemId: id, x, y: 2, w, h });
  const placements = [
    { ...seed("third_bookshelf", 0, 2), y: 0, locked: true },
    seed("kit_premium_desk", 2, 3, 2), seed("kit_reading_note", 3), seed("kit_toggle_lamp", 4),
  ];
  rpc.mockResolvedValueOnce({ data: { layouts: { study_room: { revision: 1, placements } } } });
  const { account } = await fetchQuestState(ctx);
  const items = account.layouts.study_room.placements;
  expect(items[1]).toMatchObject({ layer: 2, w: 2, h: 1 });
  expect(items[2]).toMatchObject({ layer: 3, hostPlacementId: "kit_premium_desk", slotId: "left-s" });
  expect(items[3]).toMatchObject({ layer: 3, hostPlacementId: "kit_premium_desk", slotId: "right-s" });
  expect(placements[1]!.w).toBe(3);
});
