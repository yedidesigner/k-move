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
  loadPendingRewards,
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
  const { canUseQuest } = useAuth();
  if (!canUseQuest) return <>{children}</>;
  return <EnabledQuestProvider>{children}</EnabledQuestProvider>;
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
  accountRef.current = account;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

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

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await recoverPendingLibraryRewards(runtimeCtx);
      const data = await fetchQuestState(runtimeCtx);
      setAccount(data.account);
      setSettings(data.settings);
      setContentMeta(data.contentMeta);
      setPendingRecoveryCount(sandbox ? 0 : loadPendingRewards(ownerId).length);
    } finally {
      setLoading(false);
    }
  }, [runtimeCtx, sandbox, ownerId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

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
    async (params: { contentKind: "guide" | "glossary"; contentKey: string; deltaSeconds: number }) => {
      const res = await syncReadingExposureApi(runtimeCtx, accountRef.current, params);
      setAccount(res.account);
      return res.activeSeconds;
    },
    [runtimeCtx],
  );

  const completeLibrary = useCallback(
    async (params: {
      contentKind: "guide" | "glossary";
      contentKey: string;
      title: string;
      categoryKey: BookCategoryKey;
      copiedSentence: string;
      quizPassed: boolean;
    }) => {
      const res = await completeLibraryMissionApi(
        runtimeCtx,
        accountRef.current,
        settingsRef.current,
        params,
      );
      setAccount(res.account);
      setPendingRecoveryCount(sandbox ? 0 : loadPendingRewards(ownerId).length);
      return {
        granted: res.granted,
        duplicate: res.duplicate,
        delayed: res.delayed,
        pointsAwarded: res.pointsAwarded,
        events: res.events,
        ...(res.error ? { error: res.error } : {}),
      };
    },
    [runtimeCtx, sandbox, ownerId],
  );

  const rewardAssignment = useCallback(
    async (params: { assignmentId: string; hasValidDeliverable: boolean }) => {
      const res = await rewardAssignmentApi(
        runtimeCtx,
        accountRef.current,
        settingsRef.current,
        params,
      );
      setAccount(res.state);
      return { granted: res.granted, pointsAwarded: res.pointsAwarded };
    },
    [runtimeCtx],
  );

  const rewardPortfolio = useCallback(
    async (params: {
      projectKey: string;
      progress: number;
      hasDeliverable: boolean;
      teacherConfirmed?: boolean;
    }) => {
      const res = await rewardPortfolioApi(
        runtimeCtx,
        accountRef.current,
        settingsRef.current,
        params,
      );
      setAccount(res.state);
      return {
        granted: res.granted,
        pointsAwarded: res.pointsAwarded,
        milestones: res.milestones,
      };
    },
    [runtimeCtx],
  );

  const adoptPet = useCallback(
    async (params: {
      avatarStyle: "bob" | "short";
      species?: PetSpecies;
      variant?: PetVariant;
      name?: string;
      pledged?: boolean;
      defer?: boolean;
    }) => {
      const res = await adoptPetApi(runtimeCtx, accountRef.current, params);
      setAccount(res.state);
      return { ok: res.ok, ...(res.error ? { error: res.error } : {}) };
    },
    [runtimeCtx],
  );

  const adoptOwl = useCallback(
    async (params: { name: string; pledged: boolean }) => {
      const res = await adoptOwlApi(runtimeCtx, accountRef.current, params);
      setAccount(res.state);
      return { ok: res.ok, ...(res.error ? { error: res.error } : {}) };
    },
    [runtimeCtx],
  );

  const buyProp = useCallback(
    async (itemId: RoomPropItem["id"]) => {
      const res = await buyRoomPropApi(runtimeCtx, accountRef.current, itemId);
      setAccount(res.state);
      return { ok: res.ok, ...(res.error ? { error: res.error } : {}) };
    },
    [runtimeCtx],
  );

  const saveLayout = useCallback(
    async (roomId: RoomId, placements: Placement[]) => {
      const res = await saveRoomLayoutApi(runtimeCtx, accountRef.current, roomId, placements);
      setAccount(res.state);
      return { ok: res.ok, ...(res.error ? { error: res.error } : {}) };
    },
    [runtimeCtx],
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
