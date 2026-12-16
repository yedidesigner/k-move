import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/lib/auth";
import { useClassroom } from "@/lib/classroom-context";
import {
  createInitialAccountState,
  defaultGameSettings,
  type BookCategoryKey,
  type ContentMetaOverride,
  type GameSettingsConfig,
  type PetSpecies,
  type Placement,
  type QuestAccountState,
  type RoomId,
  type RoomPropItem,
} from "./engine";
import type { PetVariant } from "./v2-assets";
import {
  adoptOwlApi,
  adoptPetApi,
  buyRoomPropApi,
  completeLibraryMissionApi,
  fetchQuestState,
  loadContentMetaMap,
  pendingCount,
  recoverPendingSubmissions,
  recoverPendingLibraryRewards,
  rewardAssignmentApi,
  rewardPortfolioApi,
  saveRoomLayoutApi,
  syncReadingExposureApi,
  type QuestRuntimeCtx,
} from "./v1-api";
import {
  getSessionScope,
  loadModeSnapshot,
  saveScrollForPath,
  switchActiveClass,
} from "./session-store";

export type ActiveClassOption = {
  key: string;
  label: string;
  kind: "project" | "cohort" | "tutoring";
};

type QuestContextValue = {
  loading: boolean;
  account: QuestAccountState;
  settings: GameSettingsConfig;
  contentMeta: Record<string, ContentMetaOverride>;
  pendingRecoveryCount: number;
  preview: boolean;
  sandbox: string | undefined;
  sessionScope: string;
  classes: ActiveClassOption[];
  activeClass: ActiveClassOption;
  selectClass: (classKey: string) => void;
  saveCurrentScroll: (path: string) => void;
  refresh: () => Promise<void>;
  syncReading: (params: {
    contentKind: "guide" | "glossary";
    contentKey: string;
    deltaSeconds: number;
  }) => Promise<number>;
  completeLibrary: (params: {
    contentKind: "guide" | "glossary";
    contentKey: string;
    title: string;
    categoryKey: BookCategoryKey;
    copiedSentence: string;
    quizPassed: boolean;
  }) => Promise<{
    granted: boolean;
    duplicate: boolean;
    delayed: boolean;
    pointsAwarded: number;
    events: string[];
    error?: string;
  }>;
  rewardAssignment: (params: {
    assignmentId: string;
    hasValidDeliverable: boolean;
  }) => Promise<{ granted: boolean; pointsAwarded: number }>;
  rewardPortfolio: (params: {
    projectKey: string;
    progress: number;
    hasDeliverable: boolean;
    teacherConfirmed?: boolean;
  }) => Promise<{ granted: boolean; pointsAwarded: number; milestones: number[] }>;
  adoptPet: (params: {
    avatarStyle: "bob" | "short";
    species?: PetSpecies;
    variant?: PetVariant;
    name?: string;
    pledged?: boolean;
    defer?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  adoptOwl: (params: { name: string; pledged: boolean }) => Promise<{ ok: boolean; error?: string }>;
  buyProp: (itemId: RoomPropItem["id"]) => Promise<{ ok: boolean; error?: string }>;
  saveLayout: (roomId: RoomId, placements: Placement[]) => Promise<{ ok: boolean; error?: string }>;
};

const QuestContext = createContext<QuestContextValue | null>(null);

export function QuestProvider({ children }: { children: ReactNode }) {
  const { canUseQuest, user, status, isStudentPreview, studentPreviewTrack } = useAuth();
  if (!canUseQuest) return <>{children}</>;
  return <EnabledQuestProvider key={[user?.id, status, isStudentPreview, studentPreviewTrack].join(":")}>{children}</EnabledQuestProvider>;
}

function EnabledQuestProvider({ children }: { children: ReactNode }) {
  const { user, status, isPreviewDemo, isStudentPreview, studentPreviewTrack, hasCourseEnrollment } = useAuth();
  const { context: classroom } = useClassroom();
  const sandbox = isStudentPreview ? `tab:K:${user?.id}`
    : isPreviewDemo ? undefined : `local:${status}:${user?.id}`;
  const ownerId = sandbox
    ? `preview:${sandbox}`
    : (user?.id ?? "guest");
  const displayName = isStudentPreview
    ? `수강생 ${studentPreviewTrack ?? "K"}`
    : String(user?.user_metadata?.["username"] ?? (status === "instructor" ? "강예지" : "수강생"));
  const sessionScope = getSessionScope(ownerId, !!sandbox, sandbox);

  const classes = useMemo<ActiveClassOption[]>(() => {
    const list: ActiveClassOption[] = [];
    if (hasCourseEnrollment || status === "instructor" || studentPreviewTrack === "K") {
      list.push({ key: "kmove-default", label: "K-MOVE · 프로젝트 반", kind: "project" });
    }
    for (const c of classroom?.classes ?? []) {
      if (c.status !== "active") continue;
      if (list.some((item) => item.key === c.id)) continue;
      list.push({
        key: c.id,
        label: c.cohort_label ? `${c.title} (${c.cohort_label})` : c.title,
        kind: c.kind,
      });
    }
    if (!list.length) {
      if (studentPreviewTrack === "T") {
        list.push({ key: "tutoring-studio", label: "1:1 개인 스튜디오", kind: "tutoring" });
      } else {
        list.push({ key: "kmove-default", label: "K-MOVE · 프로젝트 반", kind: "project" });
      }
    }
    return list;
  }, [classroom?.classes, hasCourseEnrollment, status, studentPreviewTrack]);

  const [activeClassKey, setActiveClassKey] = useState<string>(
    () => loadModeSnapshot(sessionScope).activeClassKey || classes[0]!.key,
  );

  useEffect(() => {
    if (!classes.some((c) => c.key === activeClassKey)) {
      setActiveClassKey(classes[0]!.key);
    }
  }, [classes, activeClassKey]);

  const activeClass = classes.find((c) => c.key === activeClassKey) ?? classes[0]!;

  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<QuestAccountState>(() =>
    createInitialAccountState(ownerId, displayName),
  );
  const [settings, setSettings] = useState<GameSettingsConfig>(() => defaultGameSettings());
  const [contentMeta, setContentMeta] = useState<Record<string, ContentMetaOverride>>(() =>
    loadContentMetaMap(),
  );
  const [pendingRecoveryCount, setPendingRecoveryCount] = useState(0);
  const accountRef = useRef(account);
  // Reading ticks, purchases and layout saves return complete snapshots. Commit them
  // in invocation order so an older response cannot overwrite a newer mutation.
  const tail = useRef(Promise.resolve());
  const enqueue = useCallback(<T,>(work: () => Promise<T>) => {
    const result = tail.current.then(work);
    tail.current = result.then(() => undefined, () => undefined);
    return result;
  }, []);
  const commit = useCallback((next: QuestAccountState) => {
    accountRef.current = next;
    setAccount(next);
    setPendingRecoveryCount(sandbox ? 0 : pendingCount(ownerId));
  }, [sandbox, ownerId]);
  const settingsRef = useRef(settings);


  const runtimeCtx = useMemo<QuestRuntimeCtx>(
    () => ({
      ownerId,
      displayName,
      preview: !!sandbox,
      previewTrack: sandbox,
      classKey: activeClass.key,
    }),
    [ownerId, displayName, sandbox, activeClass.key],
  );

  const refresh = useCallback(() => enqueue(async () => {
    setLoading(true);
    try {
      await recoverPendingLibraryRewards(runtimeCtx);
      await recoverPendingSubmissions(runtimeCtx);
      const data = await fetchQuestState(runtimeCtx);
      commit(data.account);
      settingsRef.current = data.settings;
      setSettings(data.settings);
      setContentMeta(data.contentMeta);
    } finally {
      setLoading(false);
    }
  }), [runtimeCtx, enqueue, commit]);

  useEffect(() => {
    void refresh();
    const online = () => { if (!sandbox && pendingCount(ownerId)) void refresh(); };
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [refresh, sandbox, ownerId]);

  const selectClass = useCallback(
    (classKey: string) => {
      switchActiveClass(sessionScope, classKey);
      setActiveClassKey(classKey);
    },
    [sessionScope],
  );

  const saveCurrentScroll = useCallback(
    (path: string) => {
      saveScrollForPath(sessionScope, path, window.scrollY || 0);
    },
    [sessionScope],
  );

  const syncReading = useCallback(
    (params: { contentKind: "guide" | "glossary"; contentKey: string; deltaSeconds: number }) => enqueue(async () => {
      const res = await syncReadingExposureApi(runtimeCtx, accountRef.current, params);
      commit(res.account);
      return res.activeSeconds;
    }),
    [runtimeCtx, commit, enqueue],
  );

  const completeLibrary = useCallback(
    (params: {
      contentKind: "guide" | "glossary";
      contentKey: string;
      title: string;
      categoryKey: BookCategoryKey;
      copiedSentence: string;
      quizPassed: boolean;
    }) => enqueue(async () => {
      const res = await completeLibraryMissionApi(
        runtimeCtx,
        accountRef.current,
        settingsRef.current,
        params,
      );
      commit(res.account);
      return {
        granted: res.granted,
        duplicate: res.duplicate,
        delayed: res.delayed,
        pointsAwarded: res.pointsAwarded,
        events: res.events,
        ...(res.error ? { error: res.error } : {}),
      };
    }),
    [runtimeCtx, commit, enqueue],
  );

  const rewardAssignment = useCallback(
    (params: { assignmentId: string; hasValidDeliverable: boolean }) => enqueue(async () => {
      const res = await rewardAssignmentApi(
        runtimeCtx,
        accountRef.current,
        settingsRef.current,
        params,
      );
      commit(res.state);
      return { granted: res.granted, pointsAwarded: res.pointsAwarded };
    }),
    [runtimeCtx, commit, enqueue],
  );

  const rewardPortfolio = useCallback(
    (params: {
      projectKey: string;
      progress: number;
      hasDeliverable: boolean;
      teacherConfirmed?: boolean;
    }) => enqueue(async () => {
      const res = await rewardPortfolioApi(
        runtimeCtx,
        accountRef.current,
        settingsRef.current,
        params,
      );
      commit(res.state);
      return {
        granted: res.granted,
        pointsAwarded: res.pointsAwarded,
        milestones: res.milestones,
      };
    }),
    [runtimeCtx, commit, enqueue],
  );

  const adoptPet = useCallback(
    (params: {
      avatarStyle: "bob" | "short";
      species?: PetSpecies;
      variant?: PetVariant;
      name?: string;
      pledged?: boolean;
      defer?: boolean;
    }) => enqueue(async () => {
      const res = await adoptPetApi(runtimeCtx, accountRef.current, params);
      commit(res.state);
      return { ok: res.ok, ...(res.error ? { error: res.error } : {}) };
    }),
    [runtimeCtx, commit, enqueue],
  );

  const adoptOwl = useCallback(
    (params: { name: string; pledged: boolean }) => enqueue(async () => {
      const res = await adoptOwlApi(runtimeCtx, accountRef.current, params);
      commit(res.state);
      return { ok: res.ok, ...(res.error ? { error: res.error } : {}) };
    }),
    [runtimeCtx, commit, enqueue],
  );

  const buyProp = useCallback(
    (itemId: RoomPropItem["id"]) => enqueue(async () => {
      const res = await buyRoomPropApi(runtimeCtx, accountRef.current, itemId);
      commit(res.state);
      return { ok: res.ok, ...(res.error ? { error: res.error } : {}) };
    }),
    [runtimeCtx, commit, enqueue],
  );

  const saveLayout = useCallback(
    (roomId: RoomId, placements: Placement[]) => enqueue(async () => {
      const res = await saveRoomLayoutApi(runtimeCtx, accountRef.current, roomId, placements);
      commit(res.state);
      return { ok: res.ok, ...(res.error ? { error: res.error } : {}) };
    }),
    [runtimeCtx, commit, enqueue],
  );

  const value = useMemo<QuestContextValue>(
    () => ({
      loading,
      account,
      settings,
      contentMeta,
      pendingRecoveryCount,
      preview: !!sandbox,
      sandbox,
      sessionScope,
      classes,
      activeClass,
      selectClass,
      saveCurrentScroll,
      refresh,
      syncReading,
      completeLibrary,
      rewardAssignment,
      rewardPortfolio,
      adoptPet,
      adoptOwl,
      buyProp,
      saveLayout,
    }),
    [
      loading,
      account,
      settings,
      contentMeta,
      pendingRecoveryCount,
      sandbox,
      sessionScope,
      classes,
      activeClass,
      selectClass,
      saveCurrentScroll,
      refresh,
      syncReading,
      completeLibrary,
      rewardAssignment,
      rewardPortfolio,
      adoptPet,
      adoptOwl,
      buyProp,
      saveLayout,
    ],
  );

  return <QuestContext.Provider value={value}>{children}</QuestContext.Provider>;
}

export function useQuestV1() {
  return useContext(QuestContext);
}
