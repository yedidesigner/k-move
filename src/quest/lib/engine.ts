import {
  isValidVariantForSpecies,
  resolvePetVariant,
  type PetLevel,
  type PetVariant,
} from "./v2-assets";

export type BookCategoryKey =
  | "design_theory"
  | "ux_ui"
  | "ai_core"
  | "vibe_coding"
  | "practice_guide"
  | "unclassified";

export const BOOK_COVER_INK = "#25243A";

export const BOOK_CATEGORIES: Record<
  BookCategoryKey,
  { label: string; color: string; neutral?: boolean }
> = {
  design_theory: { label: "디자인 이론", color: "#F2A69A" },
  ux_ui: { label: "UX·UI 디자인", color: "#A6C9F4" },
  ai_core: { label: "AI 핵심 개념", color: "#C9B8ED" },
  vibe_coding: { label: "바이브 코딩", color: "#9DD8C4" },
  practice_guide: { label: "실무 가이드", color: "#F5D782" },
  unclassified: { label: "분류 대기", color: "#DCE1EA", neutral: true },
};

export type PetSpecies = "cat" | "dog" | "hamster" | "gecko" | "rabbit" | "hedgehog";

export const PET_CATALOG: {
  species: PetSpecies;
  label: string;
  group: "기본" | "소형동물";
  placeholderTag: string;
  accent: string;
}[] = [
  { species: "cat", label: "고양이", group: "기본", placeholderTag: "PET · CAT", accent: "#F5B88E" },
  { species: "dog", label: "강아지", group: "기본", placeholderTag: "PET · DOG", accent: "#E9C89B" },
  { species: "hamster", label: "햄스터", group: "소형동물", placeholderTag: "PET · HAMSTER", accent: "#F7D49C" },
  { species: "gecko", label: "게코 도마뱀", group: "소형동물", placeholderTag: "PET · GECKO", accent: "#A9DBB8" },
  { species: "rabbit", label: "토끼", group: "소형동물", placeholderTag: "PET · RABBIT", accent: "#F3D6E4" },
  { species: "hedgehog", label: "고슴도치", group: "소형동물", placeholderTag: "PET · HEDGEHOG", accent: "#C9B9A6" },
];

export function petPledgeMessage(petName: string) {
  return `“${petName.trim()}(이)와 평생 함께하시겠어요? 건강한 입양 문화를 위해 한 번 가족이 된 반려동물은 바꾸거나 되돌릴 수 없어요.”`;
}

export const PET_PLEDGE_CHECKBOX = "한 번 입양한 반려동물은 변경할 수 없음을 확인했어요.";

export function readingKingAchievementMessage(name: string) {
  return `“${name}님, 두 번째 책장을 채웠어요. 나만의 서재와 독서왕 키트가 열렸어요!”`;
}

export const READING_WAIT_PROMPT =
  "로고에서 간격이 달라진 두 글자를 찾아볼까요? 잠시 후 따라 쓰기가 열려요.";

export type RoomPropItem = {
  id:
    | "prop_desk_plant"
    | "prop_desk_lamp"
    | "prop_alarm_clock"
    | "prop_wood_mug"
    | "prop_mini_poster";
  name: string;
  description: string;
  price: number;
  w: number;
  h: number;
  accent: string;
  placeholderTag: string;
};

export const PHASE1_ROOM_PROPS: RoomPropItem[] = [
  {
    id: "prop_desk_plant",
    name: "탁상 화분",
    description: "작업실 책상 위를 싱그럽게 채워 주는 작은 미니 화분",
    price: 40,
    w: 1,
    h: 1,
    accent: "#93B64D",
    placeholderTag: "DECOR · PLANT",
  },
  {
    id: "prop_desk_lamp",
    name: "버터 데스크 스탠드",
    description: "따뜻한 노란빛으로 스케치북을 비추는 조절식 스탠드",
    price: 60,
    w: 1,
    h: 1,
    accent: "#FCD350",
    placeholderTag: "DECOR · LAMP",
  },
  {
    id: "prop_alarm_clock",
    name: "빈티지 알람시계",
    description: "집중 시간을 챙겨 주는 둥근 픽셀 탁상시계",
    price: 50,
    w: 1,
    h: 1,
    accent: "#F2A69A",
    placeholderTag: "DECOR · CLOCK",
  },
  {
    id: "prop_wood_mug",
    name: "원목 코스터 머그컵",
    description: "따뜻한 커피 한 잔이 담긴 작업실 단짝 머그컵",
    price: 30,
    w: 1,
    h: 1,
    accent: "#C9B8ED",
    placeholderTag: "DECOR · MUG",
  },
  {
    id: "prop_mini_poster",
    name: "미니 타이포 포스터",
    description: "벽면이나 선반 옆을 채우는 작은 그래픽 포스터",
    price: 45,
    w: 1,
    h: 1,
    accent: "#A6C9F4",
    placeholderTag: "DECOR · POSTER",
  },
];

export const READING_KING_KIT_ITEMS = [
  { id: "kit_reading_note", name: "독서왕 노트", placeholderTag: "KIT · NOTE", w: 1, h: 1, accent: "#F5D782" },
  { id: "kit_premium_desk", name: "고급 원목 책상", placeholderTag: "KIT · DESK", w: 3, h: 2, accent: "#F8AB64" },
  { id: "kit_toggle_lamp", name: "On/Off 스탠드", placeholderTag: "KIT · LAMP", w: 1, h: 1, accent: "#FCD350" },
] as const;

export type PortfolioMilestoneConfig = {
  percent: number;
  points: number;
  limited_decor: boolean;
  require_teacher_confirm: boolean;
};

export type FutureSpaceConfig = {
  id: string;
  label: string;
  enabled: boolean;
  threshold: number;
};

export type GameSettingsConfig = {
  resource_read_seconds: number;
  glossary_read_seconds: number;
  resource_points: number;
  glossary_points: number;
  assignment_points: number;
  assignment_first_bonus_enabled: boolean;
  assignment_first_bonus_points: number;
  portfolio_milestones: PortfolioMilestoneConfig[];
  bookshelf_cols: number;
  bookshelf_rows: number;
  graduation_grace_days: number;
  future_spaces: FutureSpaceConfig[];
};

export function defaultGameSettings(): GameSettingsConfig {
  return {
    resource_read_seconds: 60,
    glossary_read_seconds: 25,
    resource_points: 30,
    glossary_points: 10,
    assignment_points: 50,
    assignment_first_bonus_enabled: false,
    assignment_first_bonus_points: 100,
    portfolio_milestones: [
      { percent: 25, points: 50, limited_decor: false, require_teacher_confirm: false },
      { percent: 50, points: 50, limited_decor: false, require_teacher_confirm: false },
      { percent: 75, points: 50, limited_decor: false, require_teacher_confirm: false },
      { percent: 100, points: 100, limited_decor: true, require_teacher_confirm: false },
    ],
    bookshelf_cols: 6,
    bookshelf_rows: 5,
    graduation_grace_days: 90,
    future_spaces: [
      { id: "space_120", label: "확장 공간 1 (120권)", enabled: true, threshold: 120 },
      { id: "space_300", label: "확장 공간 2 (300권)", enabled: true, threshold: 300 },
      { id: "space_600", label: "확장 공간 3 (600권)", enabled: true, threshold: 600 },
    ],
  };
}

export type RoomId = "my_room" | "study_room";

export type Placement = {
  id: string;
  itemId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  locked?: boolean;
  state?: "on" | "off";
};

export type OwnedBook = {
  contentKind: "guide" | "glossary";
  contentKey: string;
  bookOrder: number;
  shelfNumber: number;
  slotIndex: number;
  roomId: RoomId;
  title: string;
  categoryKey: BookCategoryKey;
  copiedSentence: string;
  acquiredAt: string;
  substituteCover?: boolean;
};

export type ReadingProgress = {
  contentKind: "guide" | "glossary";
  contentKey: string;
  activeSeconds: number;
  lastDeviceId: string;
  lastHeartbeatMs: number;
  copiedSentence: string;
  completedAt: string | null;
};

export type RewardLedgerEntry = {
  key: string; // `${rewardType}:${sourceKey}`
  rewardType:
    | "resource_mission"
    | "glossary_mission"
    | "assignment_first"
    | "assignment_bonus"
    | "portfolio_milestone"
    | "space_unlock"
    | "shop_purchase";
  sourceKey: string;
  pointsDelta: number;
  booksDelta: number;
  createdAt: string;
};

export type QuestAccountState = {
  ownerId: string;
  displayName: string;
  avatarStyle: "bob" | "short";
  onboardingCompleted: boolean;
  petSpecies: PetSpecies | null;
  petVariant: PetVariant | null;
  petLevel: PetLevel;
  petName: string | null;
  petAdoptedAt: string | null;
  petDeferred: boolean;
  owlVoucherGrantedAt: string | null;
  owlAdoptedAt: string | null;
  owlName: string | null;
  owlRoom: RoomId;
  pointsBalance: number;
  booksCount: number;
  secondShelfUnlockedAt: string | null;
  secondShelfMode: "none" | "placed" | "paged";
  studyRoomUnlockedAt: string | null;
  readingKingKitGrantedAt: string | null;
  unlockedSpaces: string[];
  grandfatheredTargets: Record<string, number>;
  books: OwnedBook[];
  inventory: { itemId: string; source: string; acquiredAt: string }[];
  layouts: Record<RoomId, { revision: number; placements: Placement[] }>;
  readingProgress: Record<string, ReadingProgress>;
  ledger: RewardLedgerEntry[];
};

export type ContentMetaOverride = {
  contentKind: "guide" | "glossary";
  contentKey: string;
  categoryKey: BookCategoryKey;
  isHidden: boolean;
  updatedAt: string;
};

export type RaisePolicy = "existing_included" | "new_only";

export const ROOM_GRID_SIZE = 8;

export function createInitialAccountState(
  ownerId: string,
  displayName = "수강생",
  avatarStyle: "bob" | "short" = "bob",
): QuestAccountState {
  return {
    ownerId,
    displayName,
    avatarStyle,
    onboardingCompleted: false,
    petSpecies: null,
    petVariant: null,
    petLevel: 1,
    petName: null,
    petAdoptedAt: null,
    petDeferred: false,
    owlVoucherGrantedAt: null,
    owlAdoptedAt: null,
    owlName: null,
    owlRoom: "study_room",
    pointsBalance: 0,
    booksCount: 0,
    secondShelfUnlockedAt: null,
    secondShelfMode: "none",
    studyRoomUnlockedAt: null,
    readingKingKitGrantedAt: null,
    unlockedSpaces: [],
    grandfatheredTargets: {},
    books: [],
    inventory: [],
    layouts: {
      my_room: {
        revision: 1,
        placements: [
          {
            id: "base_bookshelf",
            itemId: "base_bookshelf",
            x: 0,
            y: 0,
            w: 2,
            h: 1,
            locked: true,
          },
        ],
      },
      study_room: {
        revision: 1,
        placements: [],
      },
    },
    readingProgress: {},
    ledger: [],
  };
}

/** Map legacy LMS topic/category names to the 5 canonical Phase 1 book cover categories. */
export function inferBookCategory(topicOrCategory?: string): BookCategoryKey {
  const v = (topicOrCategory ?? "").toLowerCase();
  if (/vibe|coding|stitch|muse|prototype|코드|바이브/.test(v)) return "vibe_coding";
  if (/ai|llm|prompt|인공지능|핵심/.test(v)) return "ai_core";
  if (/ux|ui|interaction|navigation|form|access|usability|인터랙션/.test(v)) return "ux_ui";
  if (/foundation|visual|typo|color|brand|theory|이론|타이포|색/.test(v)) return "design_theory";
  if (/research|system|handoff|critique|career|production|portfolio|실무|가이드/.test(v))
    return "practice_guide";
  return "unclassified";
}

/**
 * Normalize text for key-sentence copy-typing check:
 * - NFKC normalization
 * - Flexible spacing (strips whitespace)
 * - Case-insensitive for English
 */
export function normalizeCopyText(input: string): string {
  return input.normalize("NFKC").replace(/\s+/g, "").toLowerCase();
}

export function evaluateCopyTyping(
  target: string,
  typed: string,
  isComposing: boolean,
): { matched: boolean; hasError: boolean; progressRatio: number } {
  const expected = normalizeCopyText(target);
  const actual = normalizeCopyText(typed);
  if (!expected) return { matched: false, hasError: false, progressRatio: 0 };
  if (actual === expected) return { matched: true, hasError: false, progressRatio: 1 };
  // Never flag Korean IME composition in-flight as a typo.
  if (isComposing) {
    return {
      matched: false,
      hasError: false,
      progressRatio: Math.min(0.99, actual.length / expected.length),
    };
  }
  const hasError = actual.length > 0 && !expected.startsWith(actual);
  return {
    matched: false,
    hasError,
    progressRatio: Math.min(1, actual.length / expected.length),
  };
}

/** Accumulate reading exposure time while preventing double-counting across concurrent devices. */
export function recordReadingExposure(
  state: QuestAccountState,
  params: {
    contentKind: "guide" | "glossary";
    contentKey: string;
    deltaSeconds: number;
    deviceId: string;
    nowMs: number;
  },
): { state: QuestAccountState; activeSeconds: number; addedSeconds: number } {
  const key = `${params.contentKind}:${params.contentKey}`;
  const prev = state.readingProgress[key] ?? {
    contentKind: params.contentKind,
    contentKey: params.contentKey,
    activeSeconds: 0,
    lastDeviceId: "",
    lastHeartbeatMs: 0,
    copiedSentence: "",
    completedAt: null,
  };
  const clamped = Math.max(0, Math.min(60, Math.floor(params.deltaSeconds)));
  let effective = clamped;
  if (prev.lastHeartbeatMs > 0 && prev.lastDeviceId && prev.lastDeviceId !== params.deviceId) {
    const wallGap = Math.max(0, Math.floor((params.nowMs - prev.lastHeartbeatMs) / 1000));
    effective = Math.min(clamped, wallGap);
  }
  const nextProgress: ReadingProgress = {
    ...prev,
    activeSeconds: prev.activeSeconds + effective,
    lastDeviceId: params.deviceId,
    lastHeartbeatMs: Math.max(prev.lastHeartbeatMs, params.nowMs),
  };
  return {
    state: {
      ...state,
      readingProgress: { ...state.readingProgress, [key]: nextProgress },
    },
    activeSeconds: nextProgress.activeSeconds,
    addedSeconds: effective,
  };
}

/** Check if a rectangle fits cleanly inside the 8x8 room grid without overlapping existing items. */
export function canPlaceRect(
  placements: Placement[],
  rect: { x: number; y: number; w: number; h: number },
  ignoreId?: string,
): boolean {
  if (
    rect.x < 0 ||
    rect.y < 0 ||
    rect.w < 1 ||
    rect.h < 1 ||
    rect.x + rect.w > ROOM_GRID_SIZE ||
    rect.y + rect.h > ROOM_GRID_SIZE
  ) {
    return false;
  }
  return !placements.some((p) => {
    if (ignoreId && p.id === ignoreId) return false;
    return (
      rect.x < p.x + p.w &&
      rect.x + rect.w > p.x &&
      rect.y < p.y + p.h &&
      rect.y + rect.h > p.y
    );
  });
}

export function findFreeFloorSpot(
  placements: Placement[],
  w: number,
  h: number,
): { x: number; y: number } | null {
  for (let y = 0; y <= ROOM_GRID_SIZE - h; y++) {
    for (let x = 0; x <= ROOM_GRID_SIZE - w; x++) {
      if (canPlaceRect(placements, { x, y, w, h })) return { x, y };
    }
  }
  return null;
}

/** Evaluate 30-book, 60-book, and 120/300/600 future-space milestones (vested, idempotent). */
export function evaluateBookMilestones(
  state: QuestAccountState,
  settings: GameSettingsConfig,
  nowIso: string,
): { state: QuestAccountState; events: string[] } {
  let next = state;
  const events: string[] = [];
  const shelfCap = Math.max(1, settings.bookshelf_cols * settings.bookshelf_rows);

  if (next.booksCount >= shelfCap && !next.secondShelfUnlockedAt) {
    const freeSpot = findFreeFloorSpot(next.layouts.my_room.placements, 2, 1);
    const mode: "placed" | "paged" = freeSpot ? "placed" : "paged";
    const nextMyRoomPlacements = freeSpot
      ? [
          ...next.layouts.my_room.placements,
          {
            id: "second_bookshelf",
            itemId: "second_bookshelf",
            x: freeSpot.x,
            y: freeSpot.y,
            w: 2,
            h: 1,
            locked: false,
          },
        ]
      : next.layouts.my_room.placements;
    next = {
      ...next,
      secondShelfUnlockedAt: nowIso,
      secondShelfMode: mode,
      inventory: next.inventory.some((i) => i.itemId === "second_bookshelf")
        ? next.inventory
        : [...next.inventory, { itemId: "second_bookshelf", source: "bookshelf", acquiredAt: nowIso }],
      layouts: {
        ...next.layouts,
        my_room: {
          ...next.layouts.my_room,
          placements: nextMyRoomPlacements,
        },
      },
    };
    events.push(mode === "placed" ? "second_shelf_placed" : "second_shelf_paged");
  }

  if (next.booksCount >= shelfCap * 2 && !next.studyRoomUnlockedAt) {
    const kitAdds = [
      { itemId: "third_bookshelf", source: "bookshelf", acquiredAt: nowIso },
      ...READING_KING_KIT_ITEMS.map((k) => ({
        itemId: k.id,
        source: "reading_king_kit",
        acquiredAt: nowIso,
      })),
    ].filter((add) => !next.inventory.some((i) => i.itemId === add.itemId));

    const studyPlacements: Placement[] = next.layouts.study_room.placements.length
      ? next.layouts.study_room.placements
      : [
          { id: "third_bookshelf", itemId: "third_bookshelf", x: 0, y: 0, w: 2, h: 1, locked: true },
          { id: "kit_premium_desk", itemId: "kit_premium_desk", x: 2, y: 2, w: 3, h: 2 },
          { id: "kit_reading_note", itemId: "kit_reading_note", x: 3, y: 2, w: 1, h: 1 },
          { id: "kit_toggle_lamp", itemId: "kit_toggle_lamp", x: 4, y: 2, w: 1, h: 1, state: "on" },
        ];

    next = {
      ...next,
      studyRoomUnlockedAt: nowIso,
      readingKingKitGrantedAt: nowIso,
      owlVoucherGrantedAt: nowIso,
      inventory: [...next.inventory, ...kitAdds],
      layouts: {
        ...next.layouts,
        study_room: { ...next.layouts.study_room, placements: studyPlacements },
      },
    };
    events.push("study_room_unlocked");
  }

  for (const space of settings.future_spaces) {
    if (!space.enabled) continue;
    const effectiveThreshold =
      next.grandfatheredTargets[space.id] !== undefined
        ? Math.min(space.threshold, next.grandfatheredTargets[space.id]!)
        : space.threshold;
    const ledgerKey = `space_unlock:${space.id}`;
    if (
      next.booksCount >= effectiveThreshold &&
      !next.unlockedSpaces.includes(space.id) &&
      !next.ledger.some((l) => l.key === ledgerKey)
    ) {
      next = {
        ...next,
        unlockedSpaces: [...next.unlockedSpaces, space.id],
        ledger: [
          ...next.ledger,
          {
            key: ledgerKey,
            rewardType: "space_unlock",
            sourceKey: space.id,
            pointsDelta: 0,
            booksDelta: 0,
            createdAt: nowIso,
          },
        ],
      };
      events.push(`space_unlocked:${space.id}`);
    }
  }

  return { state: next, events };
}

/** Complete a Library Mission (idempotent per account + contentKind + contentKey). */
export function completeLibraryMission(
  state: QuestAccountState,
  settings: GameSettingsConfig,
  params: {
    contentKind: "guide" | "glossary";
    contentKey: string;
    title: string;
    categoryKey: BookCategoryKey;
    copiedSentence: string;
    quizPassed: boolean;
    nowIso: string;
  },
): {
  state: QuestAccountState;
  granted: boolean;
  duplicate: boolean;
  error?: string;
  pointsAwarded: number;
  book?: OwnedBook;
  events: string[];
} {
  if (!params.quizPassed) {
    return {
      state,
      granted: false,
      duplicate: false,
      error: "적용 퀴즈를 통과해야 보상을 받을 수 있어요.",
      pointsAwarded: 0,
      events: [],
    };
  }
  const key = `${params.contentKind}:${params.contentKey}`;
  const requiredSeconds =
    params.contentKind === "guide"
      ? settings.resource_read_seconds
      : settings.glossary_read_seconds;
  const progress = state.readingProgress[key];
  if (!progress || progress.activeSeconds < requiredSeconds) {
    return {
      state,
      granted: false,
      duplicate: false,
      error: READING_WAIT_PROMPT,
      pointsAwarded: 0,
      events: [],
    };
  }

  const rewardType = params.contentKind === "guide" ? "resource_mission" : "glossary_mission";
  const ledgerKey = `${rewardType}:${key}`;
  if (state.ledger.some((l) => l.key === ledgerKey)) {
    return { state, granted: false, duplicate: true, pointsAwarded: 0, events: [] };
  }

  const points =
    params.contentKind === "guide" ? settings.resource_points : settings.glossary_points;
  const shelfCap = Math.max(1, settings.bookshelf_cols * settings.bookshelf_rows);
  const nextOrder = state.booksCount + 1;
  const shelfNumber = Math.floor((nextOrder - 1) / shelfCap) + 1;
  const slotIndex = ((nextOrder - 1) % shelfCap) + 1;
  const roomId: RoomId = shelfNumber >= 3 ? "study_room" : "my_room";

  const book: OwnedBook = {
    contentKind: params.contentKind,
    contentKey: params.contentKey,
    bookOrder: nextOrder,
    shelfNumber,
    slotIndex,
    roomId,
    title: params.title.trim(),
    categoryKey: params.categoryKey,
    copiedSentence: params.copiedSentence.trim(),
    acquiredAt: params.nowIso,
  };

  const updated: QuestAccountState = {
    ...state,
    pointsBalance: state.pointsBalance + points,
    booksCount: nextOrder,
    books: [...state.books, book],
    readingProgress: {
      ...state.readingProgress,
      [key]: {
        ...progress,
        copiedSentence: book.copiedSentence,
        completedAt: params.nowIso,
      },
    },
    ledger: [
      ...state.ledger,
      {
        key: ledgerKey,
        rewardType,
        sourceKey: key,
        pointsDelta: points,
        booksDelta: 1,
        createdAt: params.nowIso,
      },
    ],
  };

  const milestone = evaluateBookMilestones(updated, settings, params.nowIso);
  return {
    state: milestone.state,
    granted: true,
    duplicate: false,
    pointsAwarded: points,
    book,
    events: milestone.events,
  };
}

/** First valid assignment submission reward (50P, idempotent; optional first-ever bonus toggle). */
export function rewardAssignmentSubmission(
  state: QuestAccountState,
  settings: GameSettingsConfig,
  params: { assignmentId: string; hasValidDeliverable: boolean; nowIso: string },
): { state: QuestAccountState; granted: boolean; pointsAwarded: number } {
  if (!params.hasValidDeliverable) {
    return { state, granted: false, pointsAwarded: 0 };
  }
  const ledgerKey = `assignment_first:${params.assignmentId}`;
  if (state.ledger.some((l) => l.key === ledgerKey)) {
    return { state, granted: false, pointsAwarded: 0 };
  }
  let awarded = settings.assignment_points;
  const newEntries: RewardLedgerEntry[] = [
    {
      key: ledgerKey,
      rewardType: "assignment_first",
      sourceKey: params.assignmentId,
      pointsDelta: settings.assignment_points,
      booksDelta: 0,
      createdAt: params.nowIso,
    },
  ];
  const bonusKey = "assignment_bonus:first_ever_assignment";
  if (
    settings.assignment_first_bonus_enabled &&
    !state.ledger.some((l) => l.key === bonusKey)
  ) {
    awarded += settings.assignment_first_bonus_points;
    newEntries.push({
      key: bonusKey,
      rewardType: "assignment_bonus",
      sourceKey: "first_ever_assignment",
      pointsDelta: settings.assignment_first_bonus_points,
      booksDelta: 0,
      createdAt: params.nowIso,
    });
  }
  return {
    state: {
      ...state,
      pointsBalance: state.pointsBalance + awarded,
      ledger: [...state.ledger, ...newEntries],
    },
    granted: awarded > 0,
    pointsAwarded: awarded,
  };
}

/** Portfolio milestone reward (25/50/75/100%, deliverable required, jump aggregation, no duplicate/clawback). */
export function rewardPortfolioProgress(
  state: QuestAccountState,
  settings: GameSettingsConfig,
  params: {
    projectKey: string;
    progress: number;
    hasDeliverable: boolean;
    teacherConfirmed?: boolean;
    nowIso: string;
  },
): {
  state: QuestAccountState;
  granted: boolean;
  pointsAwarded: number;
  milestones: number[];
} {
  if (!params.hasDeliverable) {
    return { state, granted: false, pointsAwarded: 0, milestones: [] };
  }
  let next = state;
  let total = 0;
  const hit: number[] = [];
  for (const m of settings.portfolio_milestones) {
    if (params.progress < m.percent) continue;
    if (m.require_teacher_confirm && !params.teacherConfirmed) continue;
    const sourceKey = `${params.projectKey}:${m.percent}`;
    const ledgerKey = `portfolio_milestone:${sourceKey}`;
    if (next.ledger.some((l) => l.key === ledgerKey)) continue;
    total += m.points;
    hit.push(m.percent);
    next = {
      ...next,
      pointsBalance: next.pointsBalance + m.points,
      ledger: [
        ...next.ledger,
        {
          key: ledgerKey,
          rewardType: "portfolio_milestone",
          sourceKey,
          pointsDelta: m.points,
          booksDelta: 0,
          createdAt: params.nowIso,
        },
      ],
      inventory:
        m.limited_decor && !next.inventory.some((i) => i.itemId === "portfolio_100_trophy")
          ? [
              ...next.inventory,
              { itemId: "portfolio_100_trophy", source: "portfolio_100", acquiredAt: params.nowIso },
            ]
          : next.inventory,
    };
  }
  return { state: next, granted: total > 0, pointsAwarded: total, milestones: hit };
}

/** Permanent pet adoption or deferral during initial setup / first adoption in MY ROOM. */
export function adoptInitialPet(
  state: QuestAccountState,
  params: {
    avatarStyle: "bob" | "short";
    species?: PetSpecies;
    variant?: PetVariant;
    name?: string;
    pledged?: boolean;
    defer?: boolean;
    nowIso: string;
  },
): { state: QuestAccountState; ok: boolean; error?: string } {
  if (state.petAdoptedAt) {
    return {
      state,
      ok: false,
      error: "한 번 입양한 반려동물은 변경하거나 되돌릴 수 없어요.",
    };
  }
  if (params.defer) {
    return {
      state: {
        ...state,
        avatarStyle: params.avatarStyle,
        onboardingCompleted: true,
        petDeferred: true,
      },
      ok: true,
    };
  }
  const cleanName = (params.name ?? "").trim();
  if (!params.species || !cleanName || cleanName.length > 20) {
    return { state, ok: false, error: "반려동물 종류와 이름(1~20자)을 입력해 주세요." };
  }
  if (params.variant && !isValidVariantForSpecies(params.species, params.variant)) {
    return { state, ok: false, error: "선택한 반려동물 종류와 맞지 않는 외형이에요." };
  }
  if (!params.pledged) {
    return { state, ok: false, error: "입양 서약 체크박스를 확인해 주세요." };
  }
  const resolvedVariant = resolvePetVariant(params.species, params.variant);
  return {
    state: {
      ...state,
      avatarStyle: params.avatarStyle,
      onboardingCompleted: true,
      petDeferred: false,
      petSpecies: params.species,
      petVariant: resolvedVariant,
      petLevel: 1,
      petName: cleanName,
      petAdoptedAt: params.nowIso,
    },
    ok: true,
  };
}

/** Reading King Owl second-pet adoption (never replaces first pet, defaults to study_room). */
export function adoptReadingOwl(
  state: QuestAccountState,
  params: { name: string; pledged: boolean; nowIso: string },
): { state: QuestAccountState; ok: boolean; error?: string } {
  if (!state.owlVoucherGrantedAt) {
    return { state, ok: false, error: "누적 도서 60권 달성 후 부엉이 입양권이 지급돼요." };
  }
  if (state.owlAdoptedAt) {
    return { state, ok: false, error: "이미 독서왕 부엉이를 입양했어요." };
  }
  const cleanName = params.name.trim();
  if (!cleanName || cleanName.length > 20) {
    return { state, ok: false, error: "부엉이 이름(1~20자)을 입력해 주세요." };
  }
  if (!params.pledged) {
    return { state, ok: false, error: "입양 서약 체크박스를 확인해 주세요." };
  }
  return {
    state: {
      ...state,
      owlAdoptedAt: params.nowIso,
      owlName: cleanName,
      owlRoom: "study_room",
    },
    ok: true,
  };
}

/** Phase 1 Shop room prop purchase (blocks duplicate and insufficient balance). */
export function purchaseRoomProp(
  state: QuestAccountState,
  itemId: RoomPropItem["id"],
  nowIso: string,
): { state: QuestAccountState; ok: boolean; error?: string } {
  const item = PHASE1_ROOM_PROPS.find((p) => p.id === itemId);
  if (!item) return { state, ok: false, error: "판매 중인 1차 소품이 아닙니다." };
  if (state.inventory.some((i) => i.itemId === item.id)) {
    return { state, ok: false, error: "이미 보유 중인 소품이에요." };
  }
  if (state.pointsBalance < item.price) {
    return { state, ok: false, error: "포인트가 부족해요." };
  }
  return {
    state: {
      ...state,
      pointsBalance: state.pointsBalance - item.price,
      inventory: [...state.inventory, { itemId: item.id, source: "shop", acquiredAt: nowIso }],
      ledger: [
        ...state.ledger,
        {
          key: `shop_purchase:${item.id}`,
          rewardType: "shop_purchase",
          sourceKey: item.id,
          pointsDelta: -item.price,
          booksDelta: 0,
          createdAt: nowIso,
        },
      ],
    },
    ok: true,
  };
}

/** Validate & save room layout (base bookshelf cannot be deleted, stored, hidden, or covered). */
export function validateRoomLayout(
  roomId: RoomId,
  placements: Placement[],
): { ok: boolean; error?: string } {
  const requiredShelf = roomId === "my_room" ? "base_bookshelf" : "third_bookshelf";
  if (!placements.some((p) => p.itemId === requiredShelf)) {
    return { ok: false, error: "기본 책장은 삭제하거나 보관·숨기기할 수 없어요." };
  }
  for (let i = 0; i < placements.length; i++) {
    const a = placements[i]!;
    if (a.x < 0 || a.y < 0 || a.x + a.w > ROOM_GRID_SIZE || a.y + a.h > ROOM_GRID_SIZE) {
      return { ok: false, error: "방 바닥 영역을 벗어난 배치가 있어요." };
    }
    for (let j = i + 1; j < placements.length; j++) {
      const b = placements[j]!;
      const overlap =
        a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      if (overlap) {
        return { ok: false, error: "다른 가구나 기본 책장과 겹쳐 배치할 수 없어요." };
      }
    }
  }
  return { ok: true };
}

/** Resolve cover display for an owned book under category override, hide, and graduation policy. */
export function resolveBookCoverView(
  book: OwnedBook,
  params: {
    metaOverride?: ContentMetaOverride;
    graduatedAtIso?: string | null;
    hasActiveEnrollment: boolean;
    graceDays: number;
    nowMs: number;
  },
): OwnedBook & { categoryLabel: string; coverColor: string; inkColor: string; substituteCover: boolean } {
  const categoryKey = params.metaOverride?.categoryKey ?? book.categoryKey ?? "unclassified";
  const category = BOOK_CATEGORIES[categoryKey] ?? BOOK_CATEGORIES.unclassified;
  let expired = false;
  if (!params.hasActiveEnrollment && params.graduatedAtIso) {
    const gradMs = Date.parse(params.graduatedAtIso);
    if (Number.isFinite(gradMs) && params.nowMs > gradMs + params.graceDays * 86400000) {
      expired = true;
    }
  }
  const substituteCover = Boolean(book.substituteCover || params.metaOverride?.isHidden || expired);
  return {
    ...book,
    categoryKey,
    categoryLabel: category.label,
    coverColor: category.color,
    inkColor: BOOK_COVER_INK,
    substituteCover,
  };
}

/** Dry-run preview of GAME SETTINGS changes (zero side effects). */
export function previewGameSettingsImpact(
  current: GameSettingsConfig,
  next: GameSettingsConfig,
  accounts: QuestAccountState[],
  raisePolicy: RaisePolicy,
) {
  const currentCapacity = current.bookshelf_cols * current.bookshelf_rows;
  const nextCapacity = next.bookshelf_cols * next.bookshelf_rows;
  let relaxedGrantCount = 0;
  let grandfatheredKeptCount = 0;
  let raisedUnmetCount = 0;

  for (const space of next.future_spaces) {
    const prev = current.future_spaces.find((s) => s.id === space.id);
    const prevThr = prev?.threshold ?? space.threshold;
    if (space.enabled && space.threshold < prevThr) {
      relaxedGrantCount += accounts.filter(
        (a) => a.booksCount >= space.threshold && !a.unlockedSpaces.includes(space.id),
      ).length;
    } else if (space.threshold > prevThr) {
      grandfatheredKeptCount += accounts.filter((a) =>
        a.unlockedSpaces.includes(space.id),
      ).length;
      raisedUnmetCount += accounts.filter(
        (a) => !a.unlockedSpaces.includes(space.id),
      ).length;
    }
  }

  return {
    capacityWarning: nextCapacity !== currentCapacity,
    currentCapacity,
    nextCapacity,
    relaxedGrantCount,
    grandfatheredKeptCount,
    raisedUnmetCount,
    raisePolicy,
  };
}

/** Apply GAME SETTINGS with strict grandfathering and 1-time immediate grant on relaxation. */
export function applyGameSettingsToAccounts(
  current: GameSettingsConfig,
  next: GameSettingsConfig,
  accounts: QuestAccountState[],
  raisePolicy: RaisePolicy,
  nowIso: string,
): { accounts: QuestAccountState[]; immediateGrants: number } {
  let immediateGrants = 0;
  const updated = accounts.map((acct) => {
    const nextTargets = { ...acct.grandfatheredTargets };
    for (const space of next.future_spaces) {
      const prev = current.future_spaces.find((s) => s.id === space.id);
      const prevThr = prev?.threshold ?? space.threshold;
      if (space.threshold > prevThr && !acct.unlockedSpaces.includes(space.id)) {
        if (raisePolicy === "new_only") {
          nextTargets[space.id] =
            nextTargets[space.id] !== undefined
              ? Math.min(nextTargets[space.id]!, prevThr)
              : prevThr;
        } else {
          delete nextTargets[space.id];
        }
      }
    }
    const evaluated = evaluateBookMilestones(
      { ...acct, grandfatheredTargets: nextTargets },
      next,
      nowIso,
    );
    immediateGrants += evaluated.events.filter((e) => e.startsWith("space_unlocked:")).length;
    return evaluated.state;
  });
  return { accounts: updated, immediateGrants };
}
