import type { ProjectBridge, Snapshot } from "./bridge";
type Values = Record<string, string>;
type Edit = { before: string | null; after: string | null };
type Edits = Record<string, Edit>;
export type SyncIssue = "offline" | "conflict" | null;
const pendingKey = "unsaved-arcade-edits";

// The original game uses synchronous browser storage. Keep a per-account
// journal until each changed key has been acknowledged by the server.
export function arcadeSync(
  bridge: ProjectBridge,
  snapshot: Snapshot,
  report: (issue: SyncIssue) => void,
) {
  let cloud = (snapshot.state ?? {}) as Values;
  let edits: Edits = {};
  try {
    edits = JSON.parse(bridge.local.getItem(pendingKey) ?? "{}");
  } catch {
    /* Empty device journal. */
  }
  let revision = snapshot.revision,
    writing = false,
    stopped = false,
    conflict = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const getItem = (key: string) => (edits[key] ? edits[key]!.after : (cloud[key] ?? null));
  function persist() {
    bridge.local.setItem(pendingKey, JSON.stringify(edits));
  }
  function schedule() {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(() => void flush(), 120);
  }
  function change(key: string, after: string | null) {
    if (getItem(key) === after) return;
    edits[key] = { before: edits[key] ? edits[key]!.before : (cloud[key] ?? null), after };
    persist();
    schedule();
  }
  async function flush() {
    if (writing || stopped || conflict || !Object.keys(edits).length) return;
    writing = true;
    try {
      while (!stopped && Object.keys(edits).length) {
        const sent = { ...edits },
          next = { ...cloud };
        for (const [key, e] of Object.entries(sent)) {
          const current = cloud[key] ?? null;
          if (current !== e.before && current !== e.after) {
            conflict = true;
            report("conflict");
            return;
          }
          if (e.after === null) delete next[key];
          else next[key] = e.after;
        }
        const saved = await bridge.save(next, revision);
        if (stopped) return;
        revision = saved.revision;
        cloud = (saved.state ?? {}) as Values;
        if (saved.conflict) continue;
        for (const [key, e] of Object.entries(sent)) {
          if (edits[key]?.after === e.after) delete edits[key];
          else if (edits[key]) edits[key] = { ...edits[key]!, before: e.after };
        }
        persist();
        report(null);
      }
    } catch {
      if (!stopped) report("offline");
    } finally {
      writing = false;
    }
  }
  function retry(preferDevice = false) {
    if (preferDevice)
      for (const key of Object.keys(edits))
        edits[key] = { ...edits[key]!, before: cloud[key] ?? null };
    conflict = false;
    persist();
    void flush();
  }
  const online = () => void flush();
  window.addEventListener("online", online);
  schedule();
  return {
    store: {
      getItem,
      setItem: (k: string, v: string) => change(k, String(v)),
      removeItem: (k: string) => change(k, null),
    },
    retry,
    discard() {
      bridge.local.removeItem(pendingKey);
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("online", online);
    },
  };
}
