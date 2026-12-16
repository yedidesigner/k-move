import type { User } from "@supabase/supabase-js";
import * as supabaseMod from "./supabase";
import type { Classroom, ClassroomContext } from "./classrooms";
import type {
  Assignment,
  ContentDraft,
  ContentKind,
  ContentPublication,
  Enrollment,
  OperationLog,
  PortfolioInput,
  PortfolioStudent,
  PortfolioVersion,
} from "./instructor-api";
import {
  completeLibraryMission,
  createInitialAccountState,
  defaultGameSettings,
  recordReadingExposure,
  ROOM_GRID_SIZE,
  type BookCategoryKey,
  type Placement,
  type QuestAccountState,
} from "@/quest/lib/engine";
import { loadLocalSettings } from "@/quest/lib/v1-api";
import type { PetLevel } from "@/quest/lib/v2-assets";

export type PreviewDemoPersona = "kmove_student" | "multi_student" | "instructor";

const PERSONA_STORAGE_KEY = "kmove-preview-demo-persona";
const BOARD_STORAGE_KEY = "kmove-preview-demo-board-v1";
const DRAFTS_STORAGE_KEY = "kmove-preview-demo-content-drafts-v1";
const PUBS_STORAGE_KEY = "kmove-preview-demo-content-pubs-v1";
const OPS_LOG_STORAGE_KEY = "kmove-preview-demo-ops-log-v1";
const PORTFOLIO_STORAGE_KEY = "kmove-preview-demo-portfolio-v1";
const ACCOUNT_STORAGE_PREFIX = "kmove-quest-v1-account:";

export const PREVIEW_DEMO_ACCOUNTS: Record<
  PreviewDemoPersona,
  {
    persona: PreviewDemoPersona;
    id: string;
    studentKey: string;
    name: string;
    role: "student" | "instructor";
    badge: string;
    description: string;
  }
> = {
  kmove_student: {
    persona: "kmove_student",
    id: "d0000000-0000-4000-8000-000000000001",
    studentKey: "d0000000-0000-4000-8000-000000000101",
    name: "김예디",
    role: "student",
    badge: "K-MOVE 학생",
    description: "단일 반(K-MOVE) 수강생 · 도서관 미션·책장·반려동물·SHOP·내 일정 수정 체험",
  },
  multi_student: {
    persona: "multi_student",
    id: "d0000000-0000-4000-8000-000000000002",
    studentKey: "d0000000-0000-4000-8000-000000000102",
    name: "박다반",
    role: "student",
    badge: "복수 반 수강생",
    description: "K-MOVE + COHORT 2기 동시 수강 · 상단 반 전환기와 CLASS↔GAME 분리 체험",
  },
  instructor: {
    persona: "instructor",
    id: "d0000000-0000-4000-8000-000000000099",
    studentKey: "d0000000-0000-4000-8000-000000000199",
    name: "강예지",
    role: "instructor",
    badge: "강사",
    description: "학생용 미리보기 샌드박스 · 전체 간트차트 수정 · [분류만 적용] · GAME SETTINGS",
  },
};

/** Strictly allowed ONLY when Supabase environment variables are absent. */
export function isPreviewDemoAllowed(): boolean {
  if (typeof supabaseMod.isSupabaseConfigured === "function") {
    return !supabaseMod.isSupabaseConfigured();
  }
  return false;
}

export function getActivePreviewDemoPersona(): PreviewDemoPersona | null {
  if (!isPreviewDemoAllowed() || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PERSONA_STORAGE_KEY);
    if (raw === "kmove_student" || raw === "multi_student" || raw === "instructor") return raw;
  } catch {
    // ignore
  }
  return null;
}

export function setActivePreviewDemoPersona(persona: PreviewDemoPersona | null) {
  if (!isPreviewDemoAllowed() || typeof window === "undefined") return;
  try {
    if (persona) window.localStorage.setItem(PERSONA_STORAGE_KEY, persona);
    else window.localStorage.removeItem(PERSONA_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isPreviewDemoActive(): boolean {
  return getActivePreviewDemoPersona() !== null;
}

export function buildDemoUser(persona: PreviewDemoPersona): User {
  const info = PREVIEW_DEMO_ACCOUNTS[persona];
  return {
    id: info.id,
    aud: "authenticated",
    role: "authenticated",
    email: `${persona}@preview.kmove.local`,
    app_metadata: { provider: "preview-demo" },
    user_metadata: { username: info.name, preview_demo: true },
    created_at: "2026-10-01T00:00:00Z",
    last_sign_in_at: "2026-12-15T00:00:00Z",
  } as unknown as User;
}

const DEMO_CLASSES: Classroom[] = [
  {
    id: "demo-class-kmove",
    slug: "k-move-2026",
    title: "K-MOVE 프로젝트 반",
    kind: "project",
    is_test: false,
    cohort_label: "2026 1기",
    legacy_course: true,
    subject: "UX/UI & AI 디자인",
    status: "active",
    created_at: "2026-10-01T00:00:00Z",
  },
  {
    id: "demo-class-cohort-2",
    slug: "cohort-2026-2",
    title: "COHORT 디자인 심화",
    kind: "cohort",
    is_test: false,
    cohort_label: "2기",
    legacy_course: false,
    subject: "실무 디자인 시스템",
    status: "active",
    created_at: "2026-11-01T00:00:00Z",
  },
];

export function getDemoClassroomContext(
  persona: PreviewDemoPersona,
  previewTrack?: "K" | "T" | "C" | null,
): ClassroomContext {
  if (previewTrack === "T") {
    return {
      managed: true,
      enabled: true,
      is_test: false,
      role: "student",
      classes: [
        {
          id: "demo-class-tutoring",
          slug: "tutoring-preview",
          title: "1:1 개인 스튜디오",
          kind: "tutoring",
          is_test: false,
          cohort_label: null,
          legacy_course: false,
          subject: "개인 멘토링",
          status: "active",
          created_at: "2026-10-01T00:00:00Z",
        },
      ],
    };
  }
  if (previewTrack === "C") {
    return {
      managed: true,
      enabled: true,
      is_test: true,
      role: "student",
      classes: [DEMO_CLASSES[1]!],
    };
  }
  if (previewTrack === "K" || persona === "kmove_student") {
    return {
      managed: false,
      enabled: true,
      is_test: false,
      role: "student",
      classes: [],
    };
  }
  if (persona === "multi_student") {
    return {
      managed: false,
      enabled: true,
      is_test: false,
      role: "student",
      classes: [DEMO_CLASSES[1]!],
    };
  }
  return {
    managed: false,
    enabled: true,
    is_test: false,
    role: "instructor",
    classes: DEMO_CLASSES,
  };
}

// --- LocalStorage-backed Quest Gantt Board ---

type StoredBoardPlayer = {
  key: string;
  name: string;
  revision: number;
  planSize: 5 | 7;
  projects: {
    id: string;
    title: string;
    start: string;
    due: string;
    portfolio?: boolean;
    slot?: number;
    history: {
      id: string;
      time: string;
      progress: number;
      status: "진행 중" | "피드백 요청" | "완료" | "시작 전";
      note: string;
      link: string;
      byTeacher?: boolean;
    }[];
  }[];
};

function defaultDemoBoardPlayers(): StoredBoardPlayer[] {
  const peers = [
    { key: PREVIEW_DEMO_ACCOUNTS.kmove_student.studentKey, name: "김예디", pct: 20 },
    { key: PREVIEW_DEMO_ACCOUNTS.multi_student.studentKey, name: "박다반", pct: 45 },
    { key: "d0000000-0000-4000-8000-000000000103", name: "이서연", pct: 60 },
    { key: "d0000000-0000-4000-8000-000000000104", name: "정민수", pct: 35 },
    { key: "d0000000-0000-4000-8000-000000000105", name: "최하늘", pct: 80 },
    { key: "d0000000-0000-4000-8000-000000000106", name: "한지우", pct: 50 },
  ];
  return peers.map((peer, idx) => ({
    key: peer.key,
    name: peer.name,
    revision: 1,
    planSize: 5,
    projects: [
      {
        id: `portfolio-${peer.key}`,
        title: "개인 포트폴리오",
        portfolio: true,
        start: "2026-10-01",
        due: "2027-02-28",
        history: [
          {
            id: `entry-p-${idx}`,
            time: "2026-12-10T02:00:00Z",
            progress: peer.pct,
            status: "진행 중",
            note: `${peer.name} 포트폴리오 구조 정리 중`,
            link: "https://www.figma.com/file/demo-portfolio",
            byTeacher: false,
          },
        ],
      },
      {
        id: `proj-${idx}-1`,
        title: idx % 2 === 0 ? "감성커피 리디자인" : "영어 학습 앱 UI",
        slot: 1,
        start: "2026-10-01",
        due: "2026-10-31",
        history: [
          {
            id: `entry-t-${idx}`,
            time: "2026-10-25T05:00:00Z",
            progress: idx === 4 ? 100 : 70,
            status: idx === 4 ? "완료" : "피드백 요청",
            note: "시안 1차 완료",
            link: "https://example.com/demo-work",
            byTeacher: false,
          },
        ],
      },
    ],
  }));
}

function boardStorage(scope?: string) {
  return scope?.startsWith("tab:") ? window.sessionStorage : window.localStorage;
}
function boardKey(scope?: string) {
  return scope ? "quest-v2-board:" + scope : BOARD_STORAGE_KEY;
}
function boardPersona(scope?: string) {
  if (!scope) return getActivePreviewDemoPersona();
  return scope.startsWith("local:instructor:") ? "instructor" : "kmove_student";
}
function readStoredBoard(scope?: string): StoredBoardPlayer[] {
  try {
    const raw = boardStorage(scope).getItem(boardKey(scope));
    if (raw) {
      const parsed = JSON.parse(raw) as StoredBoardPlayer[];
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch {
    // ignore
  }
  const initial = defaultDemoBoardPlayers();
  if (scope && initial[0]) initial[0].name = "수강생K";
  try {
    boardStorage(scope).setItem(boardKey(scope), JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

function writeStoredBoard(players: StoredBoardPlayer[], scope?: string) {
  try {
    boardStorage(scope).setItem(boardKey(scope), JSON.stringify(players));
  } catch {
    // ignore
  }
}

export function loadDemoQuestBoardPayload(scope?: string) {
  const persona = boardPersona(scope);
  if (!persona) throw new Error("quest_forbidden");
  const info = PREVIEW_DEMO_ACCOUNTS[persona];
  const teacher = info.role === "instructor";
  const stored = readStoredBoard(scope);
  return {
    teacher,
    players: stored.map((p) => {
      const mine = !teacher && p.key === info.studentKey;
      return {
        ...p,
        mine,
        projects: p.projects.map((proj) => ({
          ...proj,
          history:
            teacher || mine
              ? proj.history
              : proj.history.map((h) => ({ ...h, note: "", link: "" })),
        })),
      };
    }),
  };
}

export function saveDemoQuestBoardChange(
  studentKey: string,
  expectedRevision: number,
  change: Record<string, unknown>,
  scope?: string,
) {
  const persona = boardPersona(scope);
  if (!persona) throw new Error("quest_forbidden");
  const info = PREVIEW_DEMO_ACCOUNTS[persona];
  const teacher = info.role === "instructor";
  const kind = String(change["kind"] ?? "");
  if (!teacher && studentKey !== info.studentKey) {
    throw Object.assign(new Error("quest_forbidden"), { code: "42501" });
  }
  if (kind === "rename" && !teacher) {
    throw Object.assign(new Error("quest_forbidden"), { code: "42501" });
  }
  const players = readStoredBoard(scope);
  const idx = players.findIndex((p) => p.key === studentKey);
  if (idx === -1) throw Object.assign(new Error("quest_forbidden"), { code: "42501" });
  const target = players[idx]!;
  if (target.revision !== expectedRevision) {
    throw Object.assign(new Error("quest_conflict"), { code: "40001" });
  }

  let nextProjects = [...target.projects];
  let nextPlanSize = target.planSize;

  if (kind === "rename") {
    const size = Number(change["planSize"]);
    if (size !== 5 && size !== 7) throw new Error("quest_invalid");
    if (size !== nextPlanSize) {
      nextPlanSize = size;
      nextProjects = nextProjects.map(({ slot: _slot, ...rest }) => rest);
    }
  } else if (kind === "new") {
    const title = String(change["title"] ?? "").trim();
    const start = String(change["start"] ?? "");
    const due = String(change["due"] ?? "");
    const slot = typeof change["slot"] === "number" ? change["slot"] : undefined;
    if (!title || due < start) throw new Error("quest_dates");
    const progress = Number(change["progress"] ?? 0);
    const review = Boolean(change["review"]);
    const note = String(change["note"] ?? "").trim();
    const link = String(change["link"] ?? "").trim();
    const status: "진행 중" | "피드백 요청" | "완료" | "시작 전" =
      progress === 100 ? "완료" : review ? "피드백 요청" : progress === 0 ? "시작 전" : "진행 중";
    const history = note
      ? [
          {
            id: crypto.randomUUID(),
            time: new Date().toISOString(),
            progress,
            status,
            note,
            link,
            byTeacher: teacher,
          },
        ]
      : [];
    nextProjects = [
      {
        id: crypto.randomUUID(),
        title,
        start,
        due,
        ...(slot !== undefined ? { slot } : {}),
        history,
      },
      ...nextProjects,
    ];
  } else if (kind === "edit") {
    const projectId = String(change["project"] ?? "");
    const title = String(change["title"] ?? "").trim();
    const start = String(change["start"] ?? "");
    const due = String(change["due"] ?? "");
    if (!title || due < start) throw new Error("quest_dates");
    nextProjects = nextProjects.map((p) =>
      p.id === projectId ? { ...p, title, start, due } : p,
    );
  } else if (kind === "log") {
    const projectId = String(change["project"] ?? "");
    const progress = Number(change["progress"] ?? 0);
    const review = Boolean(change["review"]);
    const note = String(change["note"] ?? "").trim();
    const link = String(change["link"] ?? "").trim();
    const status: "진행 중" | "피드백 요청" | "완료" | "시작 전" =
      progress === 100 ? "완료" : review ? "피드백 요청" : progress === 0 ? "시작 전" : "진행 중";
    const found = nextProjects.find((p) => p.id === projectId);
    if (!found) throw new Error("quest_project_missing");
    const updated = {
      ...found,
      history: [
        {
          id: crypto.randomUUID(),
          time: new Date().toISOString(),
          progress,
          status,
          note,
          link,
          byTeacher: teacher,
        },
        ...found.history,
      ],
    };
    nextProjects = [updated, ...nextProjects.filter((p) => p.id !== projectId)];
  }

  players[idx] = {
    ...target,
    revision: target.revision + 1,
    planSize: nextPlanSize,
    projects: nextProjects,
  };
  writeStoredBoard(players, scope);
  return loadDemoQuestBoardPayload(scope);
}

// --- LocalStorage-backed Content / Ops Log / Portfolio / Enrollments ---

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export function loadDemoContentDrafts(): ContentDraft[] {
  return readJson<ContentDraft[]>(DRAFTS_STORAGE_KEY, []);
}

export function loadDemoContentPublications(): ContentPublication[] {
  return readJson<ContentPublication[]>(PUBS_STORAGE_KEY, []);
}

export function saveDemoContentDraft(
  kind: ContentKind,
  key: string,
  payload: { document: Record<string, unknown>; hidden: boolean },
  expectedVersion: number,
): ContentDraft {
  const drafts = loadDemoContentDrafts();
  const prev = drafts.find((d) => d.kind === kind && d.content_key === key);
  const next: ContentDraft = {
    kind,
    content_key: key,
    document: payload.document,
    hidden: payload.hidden,
    version: Math.max(prev?.version ?? 0, expectedVersion) + 1,
    published_version: prev?.published_version ?? 0,
    updated_at: new Date().toISOString(),
    updated_by: PREVIEW_DEMO_ACCOUNTS.instructor.id,
  };
  writeJson(DRAFTS_STORAGE_KEY, [
    ...drafts.filter((d) => !(d.kind === kind && d.content_key === key)),
    next,
  ]);
  return next;
}

export function publishDemoContent(
  kind: ContentKind,
  key: string,
  expectedVersion: number,
  publishAt: string | null,
): ContentPublication {
  const drafts = loadDemoContentDrafts();
  const draft = drafts.find((d) => d.kind === kind && d.content_key === key);
  const pub: ContentPublication = {
    id: crypto.randomUUID(),
    kind,
    content_key: key,
    document: draft?.document ?? {},
    hidden: draft?.hidden ?? false,
    version: expectedVersion,
    published_at: publishAt ?? new Date().toISOString(),
    created_at: new Date().toISOString(),
    created_by: PREVIEW_DEMO_ACCOUNTS.instructor.id,
    cancelled_at: null,
  };
  const pubs = loadDemoContentPublications();
  writeJson(PUBS_STORAGE_KEY, [...pubs, pub]);
  if (draft) {
    writeJson(DRAFTS_STORAGE_KEY, [
      ...drafts.filter((d) => !(d.kind === kind && d.content_key === key)),
      { ...draft, published_version: expectedVersion },
    ]);
  }
  appendDemoOperationLog("content.published", `${kind}:${key}`);
  return pub;
}

export function cancelDemoContentSchedule(publicationId: string) {
  const pubs = loadDemoContentPublications().map((p) =>
    p.id === publicationId ? { ...p, cancelled_at: new Date().toISOString() } : p,
  );
  writeJson(PUBS_STORAGE_KEY, pubs);
  appendDemoOperationLog("content.schedule_cancelled", publicationId);
}

export function loadDemoOperationLogs(): OperationLog[] {
  return readJson<OperationLog[]>(OPS_LOG_STORAGE_KEY, [
    {
      id: "demo-log-1",
      actor_id: PREVIEW_DEMO_ACCOUNTS.instructor.id,
      action: "quest.settings_applied",
      target_id: "global",
      details: {},
      created_at: new Date().toISOString(),
    },
  ]);
}

export function appendDemoOperationLog(action: string, targetId = "demo") {
  const prev = loadDemoOperationLogs();
  const next: OperationLog = {
    id: crypto.randomUUID(),
    actor_id: PREVIEW_DEMO_ACCOUNTS.instructor.id,
    action,
    target_id: targetId,
    details: {},
    created_at: new Date().toISOString(),
  };
  writeJson(OPS_LOG_STORAGE_KEY, [next, ...prev].slice(0, 40));
}

export function loadDemoEnrollments(): Enrollment[] {
  return [
    {
      student_type: "regular",
      user_id: PREVIEW_DEMO_ACCOUNTS.kmove_student.id,
      student_id: PREVIEW_DEMO_ACCOUNTS.kmove_student.studentKey,
      name: PREVIEW_DEMO_ACCOUNTS.kmove_student.name,
      status: "active",
      joined_at: "2026-10-01T00:00:00Z",
      updated_at: "2026-10-01T00:00:00Z",
    },
    {
      student_type: "regular",
      user_id: PREVIEW_DEMO_ACCOUNTS.multi_student.id,
      student_id: PREVIEW_DEMO_ACCOUNTS.multi_student.studentKey,
      name: PREVIEW_DEMO_ACCOUNTS.multi_student.name,
      status: "active",
      joined_at: "2026-10-01T00:00:00Z",
      updated_at: "2026-10-01T00:00:00Z",
    },
  ];
}

export function loadDemoPortfolioStudents(): PortfolioStudent[] {
  return loadDemoEnrollments().map((e) => ({
    user_id: e.user_id,
    name: e.name,
    status: e.status,
    managed: false,
    is_test: false,
    can_append: true,
  }));
}

export function loadDemoPortfolioVersions(): PortfolioVersion[] {
  return readJson<PortfolioVersion[]>(PORTFOLIO_STORAGE_KEY, []);
}

export function appendDemoPortfolioVersion(payload: PortfolioInput): PortfolioVersion {
  const prev = loadDemoPortfolioVersions();
  const existing = prev.filter(
    (v) => v.user_id === payload.user_id && v.project_key === payload.project_key,
  );
  const created: PortfolioVersion = {
    id: crypto.randomUUID(),
    ...payload,
    version: existing.length + 1,
    created_at: new Date().toISOString(),
    created_by: payload.user_id,
  };
  writeJson(PORTFOLIO_STORAGE_KEY, [...prev, created]);
  return created;
}

export function loadDemoAssignments(): Assignment[] {
  return [
    {
      id: "demo-assignment-01",
      session_number: 1,
      title: "오늘의 프로젝트 · UX 리서치 정리",
      description: "프리뷰 체험용 과제입니다. 제출 시 50P 1회 보상이 지급됩니다.",
      requirements: "링크 또는 이미지 1건 이상",
      opens_at: "2026-10-01T00:00:00Z",
      due_at: "2027-02-28T14:59:59Z",
      status: "published",
      allow_resubmit: true,
      version: 1,
      created_at: "2026-10-01T00:00:00Z",
      updated_at: "2026-10-01T00:00:00Z",
    },
  ];
}

// --- Preview Demo Helper Quick Mutations (books jump, +points, fill floor, reading boost, reset) ---

const DEMO_CATEGORIES: BookCategoryKey[] = [
  "design_theory",
  "ux_ui",
  "ai_core",
  "vibe_coding",
  "practice_guide",
];

function readAccountForHelper(ownerId: string, displayName: string): QuestAccountState {
  const base = createInitialAccountState(ownerId, displayName);
  return {
    ...base,
    ...readJson<Partial<QuestAccountState>>(`${ACCOUNT_STORAGE_PREFIX}${ownerId}`, {}),
    ownerId,
  };
}

function saveAccountForHelper(state: QuestAccountState) {
  writeJson(`${ACCOUNT_STORAGE_PREFIX}${state.ownerId}`, state);
}

/** Add N books cleanly through the real completeLibraryMission engine so 30/60/61 triggers fire authentically. */
export function demoHelperAddBooks(ownerId: string, displayName: string, count: number): QuestAccountState {
  const settings = loadLocalSettings().config ?? defaultGameSettings();
  let state = readAccountForHelper(ownerId, displayName);
  const baseTime = Date.now();
  for (let i = 0; i < count; i++) {
    const nextNum = state.booksCount + 1;
    const key = `demo-book-${nextNum}`;
    const cat = DEMO_CATEGORIES[(nextNum - 1) % DEMO_CATEGORIES.length]!;
    state = recordReadingExposure(state, {
      contentKind: "glossary",
      contentKey: key,
      deltaSeconds: Math.max(settings.glossary_read_seconds, 30),
      deviceId: "preview-helper",
      nowMs: baseTime + i * 1000,
    }).state;
    state = completeLibraryMission(state, settings, {
      contentKind: "glossary",
      contentKey: key,
      title: `체험 도서 #${nextNum}`,
      categoryKey: cat,
      copiedSentence: `핵심 디자인 원칙 #${nextNum}을 정리했어요.`,
      quizPassed: true,
      nowIso: new Date(baseTime + i * 1000).toISOString(),
    }).state;
  }
  saveAccountForHelper(state);
  return state;
}

/** Jump exact book count to target (29 or 59) so the very next book tests 29->30 or 59->60 transitions. */
export function demoHelperJumpBooks(ownerId: string, displayName: string, targetCount: 29 | 59): QuestAccountState {
  const current = readAccountForHelper(ownerId, displayName);
  if (current.booksCount < targetCount) {
    return demoHelperAddBooks(ownerId, displayName, targetCount - current.booksCount);
  }
  // Reset account books and rebuild cleanly up to targetCount while preserving avatar/pet/points.
  const rebuiltBase: QuestAccountState = {
    ...createInitialAccountState(ownerId, displayName, current.avatarStyle),
    onboardingCompleted: current.onboardingCompleted,
    petSpecies: current.petSpecies,
    petVariant: current.petVariant,
    petLevel: current.petLevel,
    petName: current.petName,
    petAdoptedAt: current.petAdoptedAt,
    petDeferred: current.petDeferred,
    pointsBalance: current.pointsBalance,
    layouts: current.layouts,
  };
  saveAccountForHelper(rebuiltBase);
  return demoHelperAddBooks(ownerId, displayName, targetCount);
}

/** Preview-only instant pet growth stage switcher (Lv.1 / Lv.2 / Lv.3). */
export function demoHelperSetPetLevel(
  ownerId: string,
  displayName: string,
  level: PetLevel,
): QuestAccountState {
  const current = readAccountForHelper(ownerId, displayName);
  const next: QuestAccountState = {
    ...current,
    petLevel: level,
  };
  saveAccountForHelper(next);
  return next;
}

export function demoHelperAddPoints(ownerId: string, displayName: string, amount: number): QuestAccountState {
  const current = readAccountForHelper(ownerId, displayName);
  const next: QuestAccountState = {
    ...current,
    pointsBalance: current.pointsBalance + amount,
  };
  saveAccountForHelper(next);
  return next;
}

/** Fill or clear MY ROOM floor to easily verify 29->30 auto '서가 넘기기' fallback without moving furniture. */
export function demoHelperToggleFullFloor(ownerId: string, displayName: string): { state: QuestAccountState; full: boolean } {
  const current = readAccountForHelper(ownerId, displayName);
  const isFull = current.layouts.my_room.placements.length >= 60;
  let placements: Placement[];
  if (isFull) {
    placements = [
      { id: "base_bookshelf", itemId: "base_bookshelf", x: 0, y: 0, w: 2, h: 1, layer: 2, locked: true },
      { id: "bed-basic", itemId: "bed-basic", x: 5, y: 0, w: 2, h: 3, layer: 2 },
      { id: "desk-basic-set", itemId: "desk-basic-set", x: 0, y: 4, w: 2, h: 1, layer: 2 },
    ];
  } else {
    placements = [
      { id: "base_bookshelf", itemId: "base_bookshelf", x: 0, y: 0, w: 2, h: 1, layer: 2, locked: true },
    ];
    for (let y = 0; y < ROOM_GRID_SIZE; y++) {
      for (let x = 0; x < ROOM_GRID_SIZE; x++) {
        if (y === 0 && x < 2) continue;
        placements.push({ id: `demo-fill-${x}-${y}`, itemId: "shop-plant", x, y, w: 1, h: 1, layer: 2 });
      }
    }
  }
  const next: QuestAccountState = {
    ...current,
    layouts: {
      ...current.layouts,
      my_room: { revision: current.layouts.my_room.revision + 1, placements },
    },
  };
  saveAccountForHelper(next);
  return { state: next, full: !isFull };
}

/** Boost active reading exposure to 60s for a specific content item or all in-progress items. */
export function demoHelperBoostReading(ownerId: string, displayName: string, contentKind: "guide" | "glossary", contentKey: string): QuestAccountState {
  const current = readAccountForHelper(ownerId, displayName);
  const next = recordReadingExposure(current, {
    contentKind,
    contentKey,
    deltaSeconds: 60,
    deviceId: "preview-helper",
    nowMs: Date.now() + 65_000,
  }).state;
  saveAccountForHelper(next);
  return next;
}

export function resetAllPreviewDemoData() {
  if (!isPreviewDemoAllowed() || typeof window === "undefined") return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith("kmove-preview-demo-") || k.startsWith("kmove-quest-v1-"))) {
        keys.push(k);
      }
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore
  }
}
