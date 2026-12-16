import { afterEach, expect, it, vi } from "vitest";
import {
  createInitialAccountState,
  defaultGameSettings,
  recordReadingExposure,
  completeLibraryMission,
  shelfView,
  restoreEarnedShelf,
  validateRoomLayout,
} from "../quest/lib/engine";
import {
  completeLibraryMissionApi,
  recoverPendingLibraryRewards,
  pendingCount,
  recoverPendingSubmissions,
  rewardPortfolioApi,
  rewardAssignmentApi,
  buyRoomPropApi,
  adoptPetApi,
  adoptOwlApi,
  applyGameSettingsApi,
  previewGameSettingsApi,
  fetchQuestState,
  fetchGameSettingsHistory,
  saveRoomLayoutApi,
  loadLocalSettingsHistory,
} from "../quest/lib/v1-api";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({ rpc }),
}));
const ctx = { ownerId: "fake-1", displayName: "가상 학생", preview: false };
const initial = createInitialAccountState(ctx.ownerId);
const config = defaultGameSettings();
const mission = {
  contentKind: "guide" as const,
  contentKey: "one",
  title: "가상 자료",
  categoryKey: "ux_ui" as const,
  copiedSentence: "UI",
  quizPassed: true,
};
const ready = recordReadingExposure(initial, {
  ...mission,
  deltaSeconds: 60,
  deviceId: "mock",
  nowMs: 123456,
}).state;
const assignment = { assignmentId: "assignment", hasValidDeliverable: true };
const portfolio = { projectKey: "sample", progress: 55, hasDeliverable: true };
afterEach(() => {
  rpc.mockReset();
  localStorage.clear();
  sessionStorage.clear();
});

it("does not announce a grant before confirmation, preserves pending entries across missing RPCs", async () => {
  rpc
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ error: { code: "PGRST202" } });
  const res = await completeLibraryMissionApi(ctx, ready, config, mission);
  expect(res).toMatchObject({ delayed: true, granted: false, pointsAwarded: 0, account: ready });
  expect(await recoverPendingLibraryRewards(ctx)).toBe(0);
  expect(pendingCount(ctx.ownerId)).toBe(1);
  rpc.mockResolvedValueOnce({ data: { duplicate: true, granted: false, pointsAwarded: 0 } });
  expect(await recoverPendingLibraryRewards(ctx)).toBe(1);
  expect(pendingCount(ctx.ownerId)).toBe(0);
  expect(await recoverPendingLibraryRewards(ctx)).toBe(0);
});
it("honors a duplicate response from another device", async () => {
  rpc
    .mockResolvedValueOnce({ data: { granted: false, duplicate: true, pointsAwarded: 0 } })
    .mockResolvedValueOnce({ data: { account: { pointsBalance: 30, booksCount: 1 } } });
  const result = await completeLibraryMissionApi(ctx, ready, config, mission);
  expect(result).toMatchObject({
    granted: false,
    duplicate: true,
    account: { pointsBalance: 30, booksCount: 1 },
  });
});
it("recognizes an owned book outside the last 50 ledger entries", () => {
  const params = { ...mission, nowIso: new Date().toISOString() };
  const { state } = completeLibraryMission(ready, config, params);
  expect(completeLibraryMission({ ...state, ledger: [] }, config, params)).toMatchObject({
    duplicate: true,
    granted: false,
  });
});
it("separates assignment and portfolio retries by owner and deduplicates retries", async () => {
  rpc.mockResolvedValue({ error: { code: "offline" } });
  for (let i = 0; i < 2; i++) {
    expect((await rewardAssignmentApi(ctx, initial, config, assignment)).granted).toBe(false);
    expect((await rewardPortfolioApi(ctx, initial, config, portfolio)).pointsAwarded).toBe(0);
  }
  expect(pendingCount(ctx.ownerId)).toBe(2);
  await recoverPendingSubmissions({ ...ctx, ownerId: "fake-2" });
  await recoverPendingSubmissions({ ...ctx, preview: true });
  expect(rpc).toHaveBeenCalledTimes(4);
  rpc.mockResolvedValue({ data: { granted: false, pointsAwarded: 0 } });
  await recoverPendingSubmissions(ctx);
  await recoverPendingSubmissions(ctx);
  expect(pendingCount(ctx.ownerId)).toBe(0);
  expect(rpc).toHaveBeenCalledTimes(6);
});
it("uses the awarded amount and refreshed balance instead of predicted rewards", async () => {
  rpc
    .mockResolvedValueOnce({ data: { granted: true, pointsAwarded: 35 } })
    .mockResolvedValueOnce({ data: { account: { pointsBalance: 85 } } });
  expect(await rewardAssignmentApi(ctx, initial, config, assignment)).toMatchObject({
    pointsAwarded: 35,
    state: { pointsBalance: 85 },
  });
});
it("skips remote rewards without valid deliverables", async () => {
  await rewardAssignmentApi(ctx, initial, config, { ...assignment, hasValidDeliverable: false });
  await rewardPortfolioApi(ctx, initial, config, { ...portfolio, hasDeliverable: false });
  expect(rpc).not.toHaveBeenCalled();
});
it.each(["offline", "PGRST202", "40001"])(
  "does not persist unconfirmed purchases or irreversible adoptions on %s",
  async (code) => {
    if (code === "offline") rpc.mockRejectedValue(new Error(code));
    else rpc.mockResolvedValue({ error: { code } });
    const state = { ...initial, pointsBalance: 500, owlVoucherGrantedAt: "2026-12-01" };
    for (const res of [
      await buyRoomPropApi(ctx, state, "shop-mug"),
      await adoptPetApi(ctx, state, {
        avatarStyle: "bob",
        species: "cat",
        pledged: true,
        name: "두부",
      }),
      await adoptOwlApi(ctx, state, { pledged: true, name: "콩이" }),
    ]) {
      expect(res.ok).toBe(false);
      expect(res.state).toBe(state);
    }
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(localStorage.length).toBe(0);
  },
);
it("a settings conflict never appends a fake success record", async () => {
  rpc.mockResolvedValue({ error: { code: "40001" } });
  await expect(previewGameSettingsApi(config, config, "existing_included", [])).rejects.toThrow();
  await expect(
    applyGameSettingsApi({
      scopeKey: "global",
      current: config,
      next: config,
      raisePolicy: "existing_included",
      expectedVersion: 1,
      sampleAccounts: [],
    }),
  ).rejects.toThrow();
  expect(loadLocalSettingsHistory()).toEqual([]);
});
it("refuses an old tab's room write", async () => {
  const scope = { ...ctx, preview: true, previewTrack: "local:student:two-tabs" };
  const { account } = await fetchQuestState(scope);
  const items = account.layouts.my_room.placements;
  expect((await saveRoomLayoutApi(scope, account, "my_room", items)).ok).toBe(true);
  expect((await saveRoomLayoutApi(scope, account, "my_room", items)).ok).toBe(false);
  expect(rpc).not.toHaveBeenCalled();
});
it("reconciles an earned shelf without duplicating or moving other objects", () => {
  const restored = restoreEarnedShelf({
    ...initial,
    secondShelfMode: "placed",
    secondShelfUnlockedAt: "earned",
  });
  expect(restored.layouts.my_room.placements.slice(0, -1)).toEqual(
    initial.layouts.my_room.placements,
  );
  expect(restoreEarnedShelf(restored)).toBe(restored);
  expect(validateRoomLayout("my_room", restored.layouts.my_room.placements).ok).toBe(true);
});
it.each([61, 90, 91, 120, 300, 411, 600])("exposes all %i titles via room pages", (n) => {
  const books = Array.from({ length: n }, (_, i) => ({
    bookOrder: i + 1,
    shelfNumber: 1 + Math.floor(i / 30),
    slotIndex: 1 + (i % 30),
  }));
  const last = shelfView(books, "study_room", 999, 30, true);
  expect(last.page).toBe(Math.ceil(n / 30));
  const visible = Array.from(
    { length: last.page },
    (_, i) => shelfView(books, i < 2 ? "my_room" : "study_room", i + 1, 30, true).slots,
  )
    .flat()
    .filter(Boolean);
  expect(visible).toEqual(books);
});

it("preserves another tab's purchase during layout and reward writes", async () => {
  const scope = { ...ctx, preview: true, previewTrack: "local:student:merge" };
  const { account } = await fetchQuestState(scope);
  const bought = await buyRoomPropApi(scope, account, "shop-plant");
  expect(bought.ok).toBe(true);
  const saved = await saveRoomLayoutApi(
    scope,
    account,
    "my_room",
    account.layouts.my_room.placements,
  );
  expect(saved.state.pointsBalance).toBe(1420);
  expect(saved.state.inventory).toEqual(bought.state.inventory);
  const reward = await rewardAssignmentApi(scope, account, config, assignment);
  expect(reward.state.layouts.my_room.revision).toEqual(saved.state.layouts.my_room.revision);
  expect(reward.state.pointsBalance).toBe(1420 + reward.pointsAwarded);
  expect(rpc).not.toHaveBeenCalled();
});

it("loads the authoritative settings version and refuses an unsupported class scope", async () => {
  const history = { version: 7, config, history: [] };
  rpc.mockResolvedValueOnce({ data: history, error: null });
  expect(await fetchGameSettingsHistory()).toEqual(history);
  expect(rpc).toHaveBeenCalledWith("kmove_quest_settings_history", { p_scope_key: "global" });
  await expect(
    previewGameSettingsApi(config, config, "new_only", [], "kmove-default"),
  ).rejects.toThrow();
  await expect(
    applyGameSettingsApi({
      scopeKey: "kmove-default",
      current: config,
      next: config,
      raisePolicy: "new_only",
      expectedVersion: 7,
      sampleAccounts: [],
    }),
  ).rejects.toThrow();
  expect(rpc).toHaveBeenCalledTimes(1);
  rpc.mockRejectedValueOnce(new Error("offline"));
  await expect(fetchGameSettingsHistory()).rejects.toThrow();
});
