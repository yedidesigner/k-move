import * as supabaseMod from "@/lib/supabase";
import {
  adoptInitialPet,
  adoptReadingOwl,
  applyGameSettingsToAccounts,
  completeLibraryMission,
  createInitialAccountState,
  defaultGameSettings,
  previewGameSettingsImpact,
  purchaseRoomProp,
  recordReadingExposure,
  restoreEarnedShelf,
  rewardAssignmentSubmission,
  rewardPortfolioProgress,
  validateRoomLayout,
  withStarterFurniture,
  withStudySlots,
  type BookCategoryKey,
  type ContentMetaOverride,
  type GameSettingsConfig,
  type PetSpecies,
  type Placement,
  type QuestAccountState,
  type RaisePolicy,
  type RoomId,
  type RoomPropItem,
} from "./engine";
import { getDeviceId } from "./session-store";
import { resolvePetVariant, type PetLevel, type PetVariant } from "./v2-assets";

const getSupabase = () => supabaseMod.getSupabase();
const isSupabaseConfigured = () =>
  typeof supabaseMod.isSupabaseConfigured === "function"
    ? supabaseMod.isSupabaseConfigured()
    : true;

const ACCOUNT_STORAGE_PREFIX = "kmove-quest-v1-account:";
const SETTINGS_STORAGE_KEY = "kmove-quest-v1-settings";
const SETTINGS_HISTORY_KEY = "kmove-quest-v1-settings-history";
const CONTENT_META_KEY = "kmove-quest-v1-content-meta";
const PENDING_REWARD_PREFIX = "kmove-quest-v1-pending:";

export type SettingsAuditRecord = {
  id: string;
  version: number;
  raisePolicy: RaisePolicy;
  previousConfig: GameSettingsConfig;
  nextConfig: GameSettingsConfig;
  impact: ReturnType<typeof previewGameSettingsImpact> & { appliedImmediateGrants: number };
  changedAt: string;
};

export type PendingLibraryReward = {
  contentKind: "guide" | "glossary";
  contentKey: string;
  title: string;
  categoryKey: BookCategoryKey;
  copiedSentence: string;
  queuedAt: string;
  floorHasSpace?: boolean;
};

const memoryOnly = new Set<string>();
const previewSandboxes = new Map<string, QuestAccountState>();

function safeJsonParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readLocalAccount(ownerId: string, displayName: string): QuestAccountState {
  try {
    const raw = localStorage.getItem(`${ACCOUNT_STORAGE_PREFIX}${ownerId}`);
    if (!raw) return createInitialAccountState(ownerId, displayName);
    const parsed = JSON.parse(raw) as QuestAccountState;
    const state = { ...createInitialAccountState(ownerId, displayName), ...parsed, ownerId };
    state.layouts.my_room = withStarterFurniture(state.layouts.my_room);
    state.layouts.study_room = withStudySlots(state.layouts.study_room);
    return state;
  } catch {
    return createInitialAccountState(ownerId, displayName);
  }
}

function writeLocalAccount(state: QuestAccountState) {
  try {
    localStorage.setItem(`${ACCOUNT_STORAGE_PREFIX}${state.ownerId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private mode failures.
  }
}

export function loadLocalSettings(): { version: number; config: GameSettingsConfig } {
  try {
    const parsed = safeJsonParse<{ version: number; config: GameSettingsConfig } | null>(
      localStorage.getItem(SETTINGS_STORAGE_KEY),
      null,
    );
    if (parsed?.config) return parsed;
  } catch {
    // ignore
  }
  return { version: 1, config: defaultGameSettings() };
}

function saveLocalSettings(version: number, config: GameSettingsConfig) {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ version, config }));
  } catch {
    // ignore
  }
}

export function loadLocalSettingsHistory(): SettingsAuditRecord[] {
  try {
    return safeJsonParse<SettingsAuditRecord[]>(localStorage.getItem(SETTINGS_HISTORY_KEY), []);
  } catch {
    return [];
  }
}

function appendLocalSettingsHistory(record: SettingsAuditRecord) {
  try {
    const prev = loadLocalSettingsHistory();
    localStorage.setItem(SETTINGS_HISTORY_KEY, JSON.stringify([record, ...prev].slice(0, 30)));
  } catch {
    // ignore
  }
}

export function loadContentMetaMap(): Record<string, ContentMetaOverride> {
  try {
    return safeJsonParse<Record<string, ContentMetaOverride>>(
      localStorage.getItem(CONTENT_META_KEY),
      {},
    );
  } catch {
    return {};
  }
}

function saveContentMetaMap(map: Record<string, ContentMetaOverride>) {
  try {
    localStorage.setItem(CONTENT_META_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function loadPendingRewards(ownerId: string): PendingLibraryReward[] {
  try {
    const queue = safeJsonParse<PendingLibraryReward[]>(
      localStorage.getItem(`${PENDING_REWARD_PREFIX}${ownerId}`),
      [],
    );
    return Array.isArray(queue) ? queue.filter(p => p && typeof p.contentKey === "string") : [];
  } catch {
    return [];
  }
}

function savePendingRewards(ownerId: string, list: PendingLibraryReward[]) {
  try {
    localStorage.setItem(`${PENDING_REWARD_PREFIX}${ownerId}`, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function getPreviewSandbox(trackKey: string, displayName: string): QuestAccountState {
  const existing = previewSandboxes.get(trackKey);
  if (existing && memoryOnly.has(trackKey)) return existing;
  const fresh = createInitialAccountState(`preview:${trackKey}`, displayName);
  if (/^(tab|local):/.test(trackKey)) {
    fresh.pointsBalance = 1500;
    try {
      const storage = trackKey.startsWith("tab:") ? sessionStorage : localStorage;
      const saved = safeJsonParse<QuestAccountState | null>(storage.getItem("quest-v2-test:" + trackKey), null);
      if (saved?.ownerId === fresh.ownerId && saved.layouts?.my_room?.placements) {
        previewSandboxes.set(trackKey, saved);
        return saved;
      }
    } catch { /* Memory-only fallback for private browsing. */ }
  }
  if (existing) return existing;
  previewSandboxes.set(trackKey, fresh);
  return fresh;
}

function setPreviewSandbox(trackKey: string, next: QuestAccountState) {
  previewSandboxes.set(trackKey, next);
  if (/^(tab|local):/.test(trackKey)) {
    try {
      const storage = trackKey.startsWith("tab:") ? sessionStorage : localStorage;
      storage.setItem("quest-v2-test:" + trackKey, JSON.stringify(next));
      memoryOnly.delete(trackKey);
    } catch { memoryOnly.add(trackKey); }
  }
}

export type QuestRuntimeCtx = {
  ownerId: string;
  displayName: string;
  preview: boolean;
  previewTrack?: string | null | undefined;
  classKey?: string | null;
};

// Refresh locally persisted snapshots before synchronous read/modify/write operations.
// A separate tab can have earned points or bought an item without a layout revision.
function latestPreview(ctx: QuestRuntimeCtx, current: QuestAccountState) {
  return ctx.preview && ctx.previewTrack && /^(tab|local):/.test(ctx.previewTrack)
    ? getPreviewSandbox(ctx.previewTrack, ctx.displayName) : current;
}

/** Load current Quest v1 state (sandboxed in instructor preview). */
export async function fetchQuestState(ctx: QuestRuntimeCtx): Promise<{
  account: QuestAccountState;
  settings: GameSettingsConfig;
  settingsVersion: number;
  contentMeta: Record<string, ContentMetaOverride>;
}> {
  const localSettings = loadLocalSettings();
  const contentMeta = loadContentMetaMap();
  if (ctx.preview) {
    return {
      account: getPreviewSandbox(ctx.previewTrack ?? "K", ctx.displayName),
      settings: localSettings.config,
      settingsVersion: localSettings.version,
      contentMeta,
    };
  }
  const localAccount = readLocalAccount(ctx.ownerId, ctx.displayName);
  if (!isSupabaseConfigured()) {
    return {
      account: localAccount,
      settings: localSettings.config,
      settingsVersion: localSettings.version,
      contentMeta,
    };
  }
  try {
    const { data, error } = await getSupabase().rpc("kmove_quest_state", {
      p_class_key: ctx.classKey ?? null,
    });
    if (error || !data || typeof data !== "object") {
      return {
        account: localAccount,
        settings: localSettings.config,
        settingsVersion: localSettings.version,
        contentMeta,
      };
    }
    const raw = data as Record<string, unknown>;
    const acct = (raw["account"] ?? {}) as Record<string, unknown>;
    const books = Array.isArray(raw["books"]) ? (raw["books"] as QuestAccountState["books"]) : [];
    const inventory = Array.isArray(raw["inventory"])
      ? (raw["inventory"] as QuestAccountState["inventory"])
      : [];
    const layoutsRaw = (raw["layouts"] ?? {}) as Record<
      string,
      { revision: number; placements: Placement[] }
    >;
    const progressList = Array.isArray(raw["readingProgress"])
      ? (raw["readingProgress"] as {
          contentKind: "guide" | "glossary";
          contentKey: string;
          activeSeconds: number;
          copiedSentence: string;
          completedAt: string | null;
        }[])
      : [];
    const readingProgress: QuestAccountState["readingProgress"] = {};
    for (const p of progressList) {
      readingProgress[`${p.contentKind}:${p.contentKey}`] = {
        ...p,
        lastDeviceId: getDeviceId(),
        lastHeartbeatMs: Date.now(),
      };
    }
    const ledgerRaw = Array.isArray(raw["ledger"])
      ? (raw["ledger"] as {
          rewardType: QuestAccountState["ledger"][number]["rewardType"];
          sourceKey: string;
          pointsDelta: number;
          booksDelta: number;
          createdAt: string;
        }[])
      : [];
    const species = (acct["petSpecies"] as PetSpecies | null) ?? null;
    const rawLevel = Number(acct["petLevel"] ?? localAccount.petLevel ?? 1);
    const petLevel: PetLevel = rawLevel === 2 || rawLevel === 3 ? rawLevel : 1;
    const merged: QuestAccountState = {
      ...localAccount,
      ownerId: ctx.ownerId,
      displayName: ctx.displayName,
      avatarStyle: acct["avatarStyle"] === "short" ? "short" : "bob",
      onboardingCompleted: Boolean(acct["onboardingCompleted"]),
      petSpecies: species,
      petVariant: resolvePetVariant(
        species,
        (acct["petVariant"] as string | null | undefined) ?? localAccount.petVariant,
      ),
      petLevel,
      petName: (acct["petName"] as string | null) ?? null,
      petAdoptedAt: (acct["petAdoptedAt"] as string | null) ?? null,
      petDeferred: Boolean(acct["petDeferred"]),
      owlVoucherGrantedAt: (acct["owlVoucherGrantedAt"] as string | null) ?? null,
      owlAdoptedAt: (acct["owlAdoptedAt"] as string | null) ?? null,
      owlName: (acct["owlName"] as string | null) ?? null,
      owlRoom: acct["owlRoom"] === "my_room" ? "my_room" : "study_room",
      pointsBalance: Number(acct["pointsBalance"] ?? 0),
      booksCount: Number(acct["booksCount"] ?? books.length),
      secondShelfUnlockedAt: (acct["secondShelfUnlockedAt"] as string | null) ?? null,
      secondShelfMode:
        acct["secondShelfMode"] === "placed" || acct["secondShelfMode"] === "paged"
          ? acct["secondShelfMode"]
          : "none",
      studyRoomUnlockedAt: (acct["studyRoomUnlockedAt"] as string | null) ?? null,
      readingKingKitGrantedAt: (acct["readingKingKitGrantedAt"] as string | null) ?? null,
      unlockedSpaces: Array.isArray(acct["unlockedSpaces"])
        ? (acct["unlockedSpaces"] as string[])
        : [],
      grandfatheredTargets:
        acct["grandfatheredTargets"] && typeof acct["grandfatheredTargets"] === "object"
          ? (acct["grandfatheredTargets"] as Record<string, number>)
          : {},
      books,
      inventory,
      layouts: {
        my_room: withStarterFurniture(layoutsRaw["my_room"] ?? localAccount.layouts.my_room),
        study_room: withStudySlots(layoutsRaw["study_room"] ?? localAccount.layouts.study_room),
      },
      readingProgress,
      ledger: ledgerRaw.map((l) => ({ ...l, key: `${l.rewardType}:${l.sourceKey}` })),
    };
    const restored = restoreEarnedShelf(merged);
    writeLocalAccount(restored);
    const serverSettings =
      raw["settings"] && typeof raw["settings"] === "object"
        ? ({ ...defaultGameSettings(), ...(raw["settings"] as Partial<GameSettingsConfig>) } as GameSettingsConfig)
        : localSettings.config;
    return {
      account: restored,
      settings: serverSettings,
      settingsVersion: localSettings.version,
      contentMeta,
    };
  } catch {
    return {
      account: localAccount,
      settings: localSettings.config,
      settingsVersion: localSettings.version,
      contentMeta,
    };
  }
}

/** Sync active reading seconds (no server writes during instructor preview). */
export async function syncReadingExposureApi(
  ctx: QuestRuntimeCtx,
  current: QuestAccountState,
  params: { contentKind: "guide" | "glossary"; contentKey: string; deltaSeconds: number },
): Promise<{ account: QuestAccountState; activeSeconds: number }> {
  const local = recordReadingExposure(latestPreview(ctx, current), {
    ...params,
    deviceId: getDeviceId(),
    nowMs: Date.now(),
  });
  if (ctx.preview) {
    setPreviewSandbox(ctx.previewTrack ?? "K", local.state);
    return { account: local.state, activeSeconds: local.activeSeconds };
  }
  writeLocalAccount(local.state);
  if (!isSupabaseConfigured()) {
    return { account: local.state, activeSeconds: local.activeSeconds };
  }
  try {
    const { data, error } = await getSupabase().rpc("kmove_quest_sync_reading", {
      p_content_kind: params.contentKind,
      p_content_key: params.contentKey,
      p_delta_seconds: params.deltaSeconds,
      p_device_id: getDeviceId(),
    });
    if (!error && data && typeof data === "object" && "activeSeconds" in data) {
      const serverSec = Number((data as { activeSeconds: number }).activeSeconds);
      const key = `${params.contentKind}:${params.contentKey}`;
      const existing = local.state.readingProgress[key]!;
      const synced: QuestAccountState = {
        ...local.state,
        readingProgress: {
          ...local.state.readingProgress,
          [key]: { ...existing, activeSeconds: Math.max(existing.activeSeconds, serverSec) },
        },
      };
      writeLocalAccount(synced);
      return { account: synced, activeSeconds: Math.max(existing.activeSeconds, serverSec) };
    }
  } catch {
    // Keep local exposure so student progress is preserved on transient errors.
  }
  return { account: local.state, activeSeconds: local.activeSeconds };
}

/** Complete library mission with delayed-reward recovery queue on transient failure. */
export async function completeLibraryMissionApi(
  ctx: QuestRuntimeCtx,
  current: QuestAccountState,
  settings: GameSettingsConfig,
  params: {
    contentKind: "guide" | "glossary";
    contentKey: string;
    title: string;
    categoryKey: BookCategoryKey;
    copiedSentence: string;
    quizPassed: boolean;
  },
): Promise<{
  account: QuestAccountState;
  granted: boolean;
  duplicate: boolean;
  delayed: boolean;
  pointsAwarded: number;
  events: string[];
  error?: string;
}> {
  const nowIso = new Date().toISOString();
  const res = completeLibraryMission(latestPreview(ctx, current), settings, { ...params, nowIso });
  if (res.error) {
    return {
      account: current,
      granted: false,
      duplicate: false,
      delayed: false,
      pointsAwarded: 0,
      events: [],
      error: res.error,
    };
  }
  if (ctx.preview) {
    setPreviewSandbox(ctx.previewTrack ?? "K", res.state);
    return {
      account: res.state,
      granted: res.granted,
      duplicate: res.duplicate,
      delayed: false,
      pointsAwarded: res.pointsAwarded,
      events: res.events,
    };
  }
  if (!isSupabaseConfigured()) {
    writeLocalAccount(res.state);
    return { ...res, account: res.state, delayed: false };
  }

  const entry = { ...params, queuedAt: nowIso, floorHasSpace: res.state.secondShelfMode !== "paged" };
  const result = await sendMission(entry);
  const others = loadPendingRewards(ctx.ownerId).filter(
    p => p.contentKind !== entry.contentKind || p.contentKey !== entry.contentKey,
  );
  if (!result) {
    savePendingRewards(ctx.ownerId, [...others, entry]);
    const queued = loadPendingRewards(ctx.ownerId).some(p => p.queuedAt === nowIso);
    return {
      account: current, granted: false, duplicate: false, delayed: queued, pointsAwarded: 0, events: [],
      ...(!queued ? {error: "저장하지 못했어요. 연결을 확인하고 다시 시도해 주세요."} : {}),
    };
  }
  savePendingRewards(ctx.ownerId, others);
  const { account } = await fetchQuestState(ctx);
  return {
    account, granted: result.granted, duplicate: !result.granted, delayed: false,
    pointsAwarded: result.pointsAwarded, events: result.granted ? res.events : [],
  };
}

type Receipt = { granted: boolean; pointsAwarded: number; duplicate?: boolean; milestones?: number[] };
async function sendMission(item: PendingLibraryReward): Promise<Receipt | null> {
  try {
    const {data, error} = await getSupabase().rpc("kmove_quest_complete_library_mission", {
      p_content_kind: item.contentKind, p_content_key: item.contentKey,
      p_title: item.title, p_category_key: item.categoryKey,
      p_copied_sentence: item.copiedSentence, p_quiz_passed: true,
      p_floor_has_space: item.floorHasSpace ?? true,
    });
    return !error && (data?.granted === true || data?.duplicate === true) ? data : null;
  } catch {
    return null;
  }
}

export async function recoverPendingLibraryRewards(ctx: QuestRuntimeCtx): Promise<number> {
  if (ctx.preview || !isSupabaseConfigured()) return 0;
  let recovered = 0;
  for (const item of loadPendingRewards(ctx.ownerId)) {
    if (!(await sendMission(item))) continue;
    // Another tab may have queued a different mission while the request ran.
    savePendingRewards(ctx.ownerId, loadPendingRewards(ctx.ownerId).filter(p =>
      p.contentKind !== item.contentKind || p.contentKey !== item.contentKey || p.queuedAt !== item.queuedAt
    ));
    recovered++;
  }
  return recovered;
}

// Keep only idempotent reward facts. Never queue a spend, adoption or arbitrary RPC.
type Submission =
  | {kind: "assignment"; assignmentId: string}
  | {kind: "portfolio"; projectKey: string; progress: number; teacherConfirmed: boolean};

const receiptPrefix = (owner: string) => "kmove-quest-v1-receipt:" + encodeURIComponent(owner) + ":";
function queuedSubmissions(owner: string) {
  const entries: [string, Submission][] = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(receiptPrefix(owner))) continue;
      const item = safeJsonParse<Submission | null>(localStorage.getItem(key), null);
      if (item && key === receiptPrefix(owner) + JSON.stringify(item) &&
          (item.kind === "assignment" || item.kind === "portfolio")) entries.push([key, item]);
    }
  } catch { /* Storage unavailable. */ }
  return entries;
}

export function pendingCount(owner: string) {
  return loadPendingRewards(owner).length + queuedSubmissions(owner).length;
}

async function sendSubmission(item: Submission): Promise<Receipt | null> {
  try {
    const {data, error} = item.kind === "assignment"
      ? await getSupabase().rpc("kmove_quest_reward_assignment", {
          p_assignment_id: item.assignmentId, p_has_valid_deliverable: true,
        })
      : await getSupabase().rpc("kmove_quest_reward_portfolio", {
          p_project_key: item.projectKey, p_progress: item.progress,
          p_has_deliverable: true, p_teacher_confirmed: item.teacherConfirmed,
        });
    return !error && typeof data?.granted === "boolean" && Number.isFinite(data.pointsAwarded) ? data : null;
  } catch {
    return null;
  }
}

export async function recoverPendingSubmissions(ctx: QuestRuntimeCtx) {
  if (ctx.preview || !isSupabaseConfigured()) return;
  for (const [key, item] of queuedSubmissions(ctx.ownerId)) {
    if (await sendSubmission(item)) {
      try { localStorage.removeItem(key); } catch { /* Safe to replay. */ }
    }
  }
}

async function settleSubmission(ctx: QuestRuntimeCtx, current: QuestAccountState, item: Submission) {
  const encoded = JSON.stringify(item);
  const key = receiptPrefix(ctx.ownerId) + encoded;
  try { localStorage.setItem(key, encoded); } catch { /* Still attempt the write. */ }
  const receipt = await sendSubmission(item);
  if (!receipt) return {state: current, granted: false, pointsAwarded: 0, milestones: [], delayed: true};
  try { localStorage.removeItem(key); } catch { /* Safe to replay. */ }
  const {account} = await fetchQuestState(ctx);
  return {state: account, granted: receipt.granted, pointsAwarded: receipt.pointsAwarded,
    milestones: receipt.milestones ?? [], delayed: false};
}

/** Assignment first valid submission reward (works identically in CLASS-only mode). */
export async function rewardAssignmentApi(
  ctx: QuestRuntimeCtx,
  current: QuestAccountState,
  settings: GameSettingsConfig,
  params: { assignmentId: string; hasValidDeliverable: boolean },
) {
  const nowIso = new Date().toISOString();
  const res = rewardAssignmentSubmission(latestPreview(ctx, current), settings, { ...params, nowIso });
  if (ctx.preview) {
    setPreviewSandbox(ctx.previewTrack ?? "K", res.state);
    return res;
  }
  if (!isSupabaseConfigured()) {
    writeLocalAccount(res.state);
    return res;
  }
  if (!params.hasValidDeliverable) return res;
  return settleSubmission(ctx, current, { kind: "assignment", assignmentId: params.assignmentId });
}

/** Portfolio milestone reward (works identically in CLASS-only mode and Quest Gantt). */
export async function rewardPortfolioApi(
  ctx: QuestRuntimeCtx,
  current: QuestAccountState,
  settings: GameSettingsConfig,
  params: {
    projectKey: string;
    progress: number;
    hasDeliverable: boolean;
    teacherConfirmed?: boolean;
  },
) {
  const nowIso = new Date().toISOString();
  const res = rewardPortfolioProgress(latestPreview(ctx, current), settings, { ...params, nowIso });
  if (ctx.preview) {
    setPreviewSandbox(ctx.previewTrack ?? "K", res.state);
    return res;
  }
  if (!isSupabaseConfigured()) {
    writeLocalAccount(res.state);
    return res;
  }
  if (!params.hasDeliverable) return res;
  return settleSubmission(ctx, current, { kind: "portfolio", projectKey: params.projectKey, progress: params.progress, teacherConfirmed: !!params.teacherConfirmed });
}

export async function adoptPetApi(
  ctx: QuestRuntimeCtx,
  current: QuestAccountState,
  params: {
    avatarStyle: "bob" | "short";
    species?: PetSpecies;
    variant?: PetVariant;
    name?: string;
    pledged?: boolean;
    defer?: boolean;
  },
) {
  const res = adoptInitialPet(latestPreview(ctx, current), { ...params, nowIso: new Date().toISOString() });
  if (!res.ok) return res;
  if (ctx.preview) {
    setPreviewSandbox(ctx.previewTrack ?? "K", res.state);
    return res;
  }
  if (!isSupabaseConfigured()) {
    writeLocalAccount(res.state);
    return res;
  }
  try {
    const { error } = await getSupabase().rpc("kmove_quest_adopt_pet", {
      p_avatar_style: params.avatarStyle,
      p_species: params.species ?? null,
      p_name: params.name ?? null,
      p_pledged: Boolean(params.pledged),
      p_defer: Boolean(params.defer),
      p_variant: res.state.petVariant ?? params.variant ?? null,
    });
    if (error) throw error;
    writeLocalAccount(res.state);
  } catch {
    return { state: current, ok: false, error: "입양 결과를 확인할 수 없어요. 새로고침 후 확인해 주세요." };
  }
  return res;
}

export async function adoptOwlApi(
  ctx: QuestRuntimeCtx,
  current: QuestAccountState,
  params: { name: string; pledged: boolean },
) {
  const res = adoptReadingOwl(latestPreview(ctx, current), { ...params, nowIso: new Date().toISOString() });
  if (!res.ok) return res;
  if (ctx.preview) {
    setPreviewSandbox(ctx.previewTrack ?? "K", res.state);
    return res;
  }
  if (!isSupabaseConfigured()) {
    writeLocalAccount(res.state);
    return res;
  }
  try {
    const { error } = await getSupabase().rpc("kmove_quest_adopt_owl", {
      p_name: params.name,
      p_pledged: params.pledged,
    });
    if (error) throw error;
    writeLocalAccount(res.state);
  } catch {
    return { state: current, ok: false, error: "부엉이 입양 결과를 확인할 수 없어요. 새로고침 후 확인해 주세요." };
  }
  return res;
}

export async function buyRoomPropApi(
  ctx: QuestRuntimeCtx,
  current: QuestAccountState,
  itemId: RoomPropItem["id"],
) {
  const res = purchaseRoomProp(latestPreview(ctx, current), itemId, new Date().toISOString());
  if (!res.ok) return res;
  if (ctx.preview) {
    setPreviewSandbox(ctx.previewTrack ?? "K", res.state);
    return res;
  }
  if (!isSupabaseConfigured()) {
    writeLocalAccount(res.state);
    return res;
  }
  try {
    const { error } = await getSupabase().rpc("kmove_quest_shop_buy", {
      p_item_id: itemId,
      p_price: current.pointsBalance - res.state.pointsBalance,
    });
    if (error) throw error;
    writeLocalAccount(res.state);
  } catch {
    return { state: current, ok: false, error: "구매 결과를 확인할 수 없어요. 새로고침 후 확인해 주세요." };
  }
  return res;
}

export async function saveRoomLayoutApi(
  ctx: QuestRuntimeCtx,
  current: QuestAccountState,
  roomId: RoomId,
  placements: Placement[],
): Promise<{ state: QuestAccountState; ok: boolean; error?: string }> {
  const latest = latestPreview(ctx, current);
  if (latest.layouts[roomId].revision !== current.layouts[roomId].revision) {
    return { state: latest, ok: false, error: "다른 창에서 배치가 변경됐어요. 최신 배치를 확인해 주세요." };
  }
  const check = validateRoomLayout(roomId, placements, latest.layouts[roomId].placements);
  if (!check.ok) return { state: current, ok: false, error: check.error ?? "배치를 확인해 주세요." };
  const prevRoom = current.layouts[roomId];
  const nextState: QuestAccountState = {
    ...latest,
    layouts: {
      ...latest.layouts,
      [roomId]: { revision: prevRoom.revision + 1, placements },
    },
  };
  if (ctx.preview) {
    const track = ctx.previewTrack ?? "K";
    setPreviewSandbox(track, nextState);
    return { state: nextState, ok: true };
  }
  if (!isSupabaseConfigured()) {
    writeLocalAccount(nextState);
    return { state: nextState, ok: true };
  }
  try {
    const { error } = await getSupabase().rpc("kmove_quest_save_layout", {
      p_room_id: roomId,
      p_revision: prevRoom.revision,
      p_placements: placements,
    });
    if (error) return { state: current, ok: false, error: "배치 저장에 실패해 원래 배치로 되돌렸어요." };
  } catch {
    return { state: current, ok: false, error: "연결을 확인한 뒤 다시 저장해 주세요." };
  }
  writeLocalAccount(nextState);
  return { state: nextState, ok: true };
}

/** Instructor [분류만 적용] — updates cover category immediately without publishing draft body/title. */
export async function applyContentCategoryOnlyApi(params: {
  contentKind: "guide" | "glossary";
  contentKey: string;
  categoryKey: BookCategoryKey;
  isHidden?: boolean;
}): Promise<ContentMetaOverride> {
  const nowIso = new Date().toISOString();
  const map = loadContentMetaMap();
  const key = `${params.contentKind}:${params.contentKey}`;
  const prev = map[key];
  const next: ContentMetaOverride = {
    contentKind: params.contentKind,
    contentKey: params.contentKey,
    categoryKey: params.categoryKey,
    isHidden: params.isHidden ?? prev?.isHidden ?? false,
    updatedAt: nowIso,
  };
  if (isSupabaseConfigured()) {
    const { error } = await getSupabase().rpc("kmove_quest_apply_category", {
      p_content_kind: params.contentKind,
      p_content_key: params.contentKey,
      p_category_key: params.categoryKey,
      p_is_hidden: params.isHidden ?? null,
    });
    if (error) throw new Error("분류를 저장하지 못했습니다.");
  }
  map[key] = next;
  saveContentMetaMap(map);
  return next;
}

export async function fetchGameSettingsHistory() {
  if (!isSupabaseConfigured()) return { ...loadLocalSettings(), history: loadLocalSettingsHistory() };
  const { data, error } = await getSupabase().rpc("kmove_quest_settings_history", { p_scope_key: "global" });
  if (error || !Number.isInteger(data?.version) || !Array.isArray(data?.history) ||
      !Array.isArray(data?.config?.portfolio_milestones) || !Array.isArray(data?.config?.future_spaces)) {
    throw new Error("현재 운영 설정을 확인할 수 없습니다.");
  }
  return data as {version: number; config: GameSettingsConfig; history: SettingsAuditRecord[]};
}

function requireSupportedScope(scope: string) {
  if (scope !== "global") throw new Error("반별 개방 기준 적용은 준비 중입니다.");
}

/** GAME SETTINGS dry-run preview (zero writes) & apply with grandfathering. */
export async function previewGameSettingsApi(
  current: GameSettingsConfig,
  next: GameSettingsConfig,
  raisePolicy: RaisePolicy,
  sampleAccounts: QuestAccountState[],
  scopeKey = "global",
) {
  requireSupportedScope(scopeKey);
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await getSupabase().rpc("kmove_quest_settings_preview", {
        p_scope_key: scopeKey,
        p_next_config: next,
        p_raise_policy: raisePolicy,
      });
      if (!error && data && typeof data === "object") {
        return data as ReturnType<typeof previewGameSettingsImpact>;
      }
    } catch { /* Do not present local samples as a server preview. */ }
    throw new Error("설정 변경 대상을 확인하지 못했습니다.");
  }
  return previewGameSettingsImpact(current, next, sampleAccounts, raisePolicy);
}

export async function applyGameSettingsApi(params: {
  scopeKey: string;
  current: GameSettingsConfig;
  next: GameSettingsConfig;
  raisePolicy: RaisePolicy;
  expectedVersion: number;
  sampleAccounts: QuestAccountState[];
}): Promise<{
  version: number;
  config: GameSettingsConfig;
  record: SettingsAuditRecord;
  accounts: QuestAccountState[];
}> {
  requireSupportedScope(params.scopeKey);
  if (!isSupabaseConfigured() && loadLocalSettings().version !== params.expectedVersion) {
    throw new Error("다른 창에서 설정을 변경했습니다.");
  }
  const nowIso = new Date().toISOString();
  const preview = previewGameSettingsImpact(
    params.current,
    params.next,
    params.sampleAccounts,
    params.raisePolicy,
  );
  const applied = applyGameSettingsToAccounts(
    params.current,
    params.next,
    params.sampleAccounts,
    params.raisePolicy,
    nowIso,
  );
  let version = params.expectedVersion + 1;
  let impact = { ...preview, appliedImmediateGrants: applied.immediateGrants };
  if (isSupabaseConfigured()) {
    try {
      const { data, error } = await getSupabase().rpc("kmove_quest_settings_apply", {
        p_scope_key: params.scopeKey,
        p_next_config: params.next,
        p_raise_policy: params.raisePolicy,
        p_expected_version: params.expectedVersion,
      });
      if (!error && data?.version === params.expectedVersion + 1 && data?.impact) {
        version = Number((data as { version: number }).version);
        if (data.impact) impact = data.impact;
      }
      else throw new Error("invalid settings response");
    } catch {
      throw new Error("설정 저장을 확인할 수 없습니다. 최신 버전을 확인해 주세요.");
    }
  }
  if (!isSupabaseConfigured()) saveLocalSettings(version, params.next);
  const record: SettingsAuditRecord = {
    id: crypto.randomUUID(),
    version,
    raisePolicy: params.raisePolicy,
    previousConfig: params.current,
    nextConfig: params.next,
    impact,
    changedAt: nowIso,
  };
  if (!isSupabaseConfigured()) appendLocalSettingsHistory(record);
  if (!isSupabaseConfigured()) for (const acct of applied.accounts) {
    if (!acct.ownerId.startsWith("preview:")) writeLocalAccount(acct);
  }
  return { version, config: params.next, record, accounts: applied.accounts };
}
