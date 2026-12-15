/**
 * Dual-mode (CLASS <-> GAME) and per-class draft isolation store.
 * - Switching CLASS <-> GAME preserves scroll positions and in-progress writing/typing drafts.
 * - Switching classrooms isolates assignment/chat drafts per classKey so work is never cross-submitted.
 * - Instructor preview runs in an isolated sandbox namespace and never mutates real student data.
 */

export type AppMode = "class" | "game";

export type ModeSnapshot = {
  lastClassPath: string;
  scrollByPath: Record<string, number>;
  activeClassKey: string;
  copyTypingDrafts: Record<string, string>; // key: `${contentKind}:${contentKey}`
  classDrafts: Record<string, { assignment: string; chat: string }>; // key: classKey
};

const STORAGE_PREFIX = "kmove-quest-session-v1:";

const DEFAULT_SNAPSHOT: ModeSnapshot = {
  lastClassPath: "/",
  scrollByPath: {},
  activeClassKey: "kmove-default",
  copyTypingDrafts: {},
  classDrafts: {},
};

function storageKey(scope: string) {
  return `${STORAGE_PREFIX}${scope}`;
}

export function loadModeSnapshot(scope: string): ModeSnapshot {
  try {
    const raw = sessionStorage.getItem(storageKey(scope));
    if (!raw) return { ...DEFAULT_SNAPSHOT, scrollByPath: {}, copyTypingDrafts: {}, classDrafts: {} };
    const parsed = JSON.parse(raw) as Partial<ModeSnapshot>;
    return {
      lastClassPath: typeof parsed.lastClassPath === "string" ? parsed.lastClassPath : "/",
      scrollByPath: parsed.scrollByPath && typeof parsed.scrollByPath === "object" ? parsed.scrollByPath : {},
      activeClassKey: typeof parsed.activeClassKey === "string" ? parsed.activeClassKey : "kmove-default",
      copyTypingDrafts:
        parsed.copyTypingDrafts && typeof parsed.copyTypingDrafts === "object"
          ? parsed.copyTypingDrafts
          : {},
      classDrafts:
        parsed.classDrafts && typeof parsed.classDrafts === "object" ? parsed.classDrafts : {},
    };
  } catch {
    return { ...DEFAULT_SNAPSHOT, scrollByPath: {}, copyTypingDrafts: {}, classDrafts: {} };
  }
}

export function saveModeSnapshot(scope: string, snapshot: ModeSnapshot) {
  try {
    sessionStorage.setItem(storageKey(scope), JSON.stringify(snapshot));
  } catch {
    // Private browsing or unavailable sessionStorage: keep operating in memory.
  }
}

export function saveScrollForPath(scope: string, path: string, scrollY: number): ModeSnapshot {
  const current = loadModeSnapshot(scope);
  const next: ModeSnapshot = {
    ...current,
    ...(path !== "/project-quest" ? { lastClassPath: path } : {}),
    scrollByPath: { ...current.scrollByPath, [path]: Math.max(0, Math.round(scrollY)) },
  };
  saveModeSnapshot(scope, next);
  return next;
}

export function getScrollForPath(scope: string, path: string): number {
  return loadModeSnapshot(scope).scrollByPath[path] ?? 0;
}

export function saveCopyTypingDraft(scope: string, contentId: string, text: string): ModeSnapshot {
  const current = loadModeSnapshot(scope);
  const next: ModeSnapshot = {
    ...current,
    copyTypingDrafts: { ...current.copyTypingDrafts, [contentId]: text },
  };
  saveModeSnapshot(scope, next);
  return next;
}

export function getCopyTypingDraft(scope: string, contentId: string): string {
  return loadModeSnapshot(scope).copyTypingDrafts[contentId] ?? "";
}

/**
 * Class-isolated drafts: switching from classA to classB never leaks classA's
 * assignment or chat draft into classB.
 */
export function saveClassDraft(
  scope: string,
  classKey: string,
  field: "assignment" | "chat",
  text: string,
): ModeSnapshot {
  const current = loadModeSnapshot(scope);
  const prev = current.classDrafts[classKey] ?? { assignment: "", chat: "" };
  const next: ModeSnapshot = {
    ...current,
    classDrafts: {
      ...current.classDrafts,
      [classKey]: { ...prev, [field]: text },
    },
  };
  saveModeSnapshot(scope, next);
  return next;
}

export function getClassDraft(
  scope: string,
  classKey: string,
): { assignment: string; chat: string } {
  return loadModeSnapshot(scope).classDrafts[classKey] ?? { assignment: "", chat: "" };
}

export function switchActiveClass(scope: string, nextClassKey: string): ModeSnapshot {
  const current = loadModeSnapshot(scope);
  const next: ModeSnapshot = {
    ...current,
    activeClassKey: nextClassKey,
  };
  saveModeSnapshot(scope, next);
  return next;
}

export function getSessionScope(userId: string | undefined, isStudentPreview: boolean, track?: string | null) {
  if (isStudentPreview) return `preview-sandbox:${track ?? "K"}`;
  return userId ?? "guest";
}

export function getDeviceId(): string {
  const key = "kmove-quest-device-id";
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const created = `dev-${crypto.randomUUID().slice(0, 12)}`;
    localStorage.setItem(key, created);
    return created;
  } catch {
    return "dev-ephemeral";
  }
}
