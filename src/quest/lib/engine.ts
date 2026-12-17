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

export type PlacementLayer = 0 | 1 | 2 | 3;
export type TabletopSlotSize = "tabletop-s" | "tabletop-l";

export type TabletopSlotSpec = {
  id: string;
  size: TabletopSlotSize;
  label: string;
};

export type RoomItemCategory = "furniture" | "prop" | "kit";

export type V2ShopItemId =
  | "shop-mug"
  | "shop-plant"
  | "shop-nightstand"
  | "shop-pet-cushion"
  | "shop-sofa"
  | "shop-desktop";

export type LegacyRoomPropId =
  | "prop_desk_plant"
  | "prop_desk_lamp"
  | "prop_alarm_clock"
  | "prop_wood_mug"
  | "prop_mini_poster";

export type RoomPropItem = {
  id: V2ShopItemId | LegacyRoomPropId;
  name: string;
  description: string;
  price: number;
  w: number;
  h: number;
  layer: PlacementLayer;
  slotSize?: TabletopSlotSize;
  category: RoomItemCategory;
  accent: string;
  placeholderTag: string;
};

/** Phase 1 v2.0 SHOP — 6 flat-illustrated room furniture & prop items (ART_DIRECTION_V2.md §5). */
export const V2_SHOP_ITEMS: (RoomPropItem & { id: V2ShopItemId })[] = [
  {
    id: "shop-mug",
    name: "머그컵",
    description: "작업실 책상이나 협탁 위에 올려두는 따뜻한 크림 머그컵",
    price: 30,
    w: 1,
    h: 1,
    layer: 3,
    slotSize: "tabletop-s",
    category: "prop",
    accent: "#F5D782",
    placeholderTag: "TABLETOP-S",
  },
  {
    id: "shop-plant",
    name: "초록 화분",
    description: "작업실에 싱그러운 세이지 그린 포인트를 더해 주는 바닥 화분",
    price: 80,
    w: 1,
    h: 1,
    layer: 2,
    category: "prop",
    accent: "#9DD8C4",
    placeholderTag: "TILE 1×1",
  },
  {
    id: "shop-nightstand",
    name: "원목 협탁",
    description: "침대 옆에 두고 소형 소품 1개를 올릴 수 있는 내추럴 우드 협탁",
    price: 120,
    w: 1,
    h: 1,
    layer: 2,
    category: "furniture",
    accent: "#D6A87C",
    placeholderTag: "TILE 1×1 · SLOT S1",
  },
  {
    id: "shop-pet-cushion",
    name: "반려동물 쿠션",
    description: "반려동물이 작업실 바닥에서 포근하게 쉬어 가는 패브릭 쿠션",
    price: 150,
    w: 1,
    h: 1,
    layer: 2,
    category: "prop",
    accent: "#F2A69A",
    placeholderTag: "TILE 1×1",
  },
  {
    id: "shop-sofa",
    name: "패브릭 쇼파 (2인용)",
    description: "따뜻한 파스텔 패브릭으로 작업실 휴식 공간을 채우는 2인용 쇼파",
    price: 250,
    w: 2,
    h: 1,
    layer: 2,
    category: "furniture",
    accent: "#A6C9F4",
    placeholderTag: "TILE 2×1",
  },
  {
    id: "shop-desktop",
    name: "일체형 데스크탑",
    description: "책상 중앙 대형 슬롯에 올려두는 깔끔한 무로고 일체형 데스크탑",
    price: 400,
    w: 1,
    h: 1,
    layer: 3,
    slotSize: "tabletop-l",
    category: "prop",
    accent: "#DCE1EA",
    placeholderTag: "TABLETOP-L",
  },
];

/** Legacy v1 room prop IDs preserved for backward compatibility with existing records & tests. */
export const PHASE1_ROOM_PROPS: (RoomPropItem & { id: LegacyRoomPropId })[] = [
  {
    id: "prop_desk_plant",
    name: "탁상 화분",
    description: "작업실 책상 위를 싱그럽게 채워 주는 작은 미니 화분",
    price: 40,
    w: 1,
    h: 1,
    layer: 2,
    category: "prop",
    accent: "#9DD8C4",
    placeholderTag: "DECOR · PLANT",
  },
  {
    id: "prop_desk_lamp",
    name: "버터 데스크 스탠드",
    description: "따뜻한 노란빛으로 스케치북을 비추는 조절식 스탠드",
    price: 60,
    w: 1,
    h: 1,
    layer: 3,
    slotSize: "tabletop-s",
    category: "prop",
    accent: "#F5D782",
    placeholderTag: "DECOR · LAMP",
  },
  {
    id: "prop_alarm_clock",
    name: "빈티지 알람시계",
    description: "집중 시간을 챙겨 주는 둥근 탁상시계",
    price: 50,
    w: 1,
    h: 1,
    layer: 3,
    slotSize: "tabletop-s",
    category: "prop",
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
    layer: 3,
    slotSize: "tabletop-s",
    category: "prop",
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
    layer: 2,
    category: "prop",
    accent: "#A6C9F4",
    placeholderTag: "DECOR · POSTER",
  },
];

export const ALL_SHOP_PROPS: RoomPropItem[] = [...V2_SHOP_ITEMS, ...PHASE1_ROOM_PROPS];

export const V2_STARTER_FURNITURE = [
  {
    id: "bookshelf-5tier",
    name: "5단 원목 책장",
    w: 2,
    h: 1,
    layer: 2 as PlacementLayer,
    storable: false,
    category: "furniture" as RoomItemCategory,
    accent: "#D6A87C",
  },
  {
    id: "bed-basic",
    name: "기본 침대",
    w: 2,
    h: 3,
    layer: 2 as PlacementLayer,
    storable: true,
    category: "furniture" as RoomItemCategory,
    accent: "#A6C9F4",
  },
  {
    id: "desk-basic-set",
    name: "기본 작업 책상",
    w: 2,
    h: 1,
    layer: 2 as PlacementLayer,
    storable: true,
    category: "furniture" as RoomItemCategory,
    accent: "#D6A87C",
  },
] as const;

export const READING_KING_KIT_ITEMS = [
  {
    id: "kit_reading_note",
    name: "독서왕 노트",
    placeholderTag: "KIT · NOTE",
    w: 1,
    h: 1,
    layer: 3 as PlacementLayer,
    slotSize: "tabletop-s" as TabletopSlotSize,
    category: "kit" as RoomItemCategory,
    accent: "#F5D782",
  },
  {
    id: "kit_premium_desk",
    name: "고급 원목 책상",
    placeholderTag: "KIT · DESK",
    w: 2,
    h: 1,
    layer: 2 as PlacementLayer,
    category: "kit" as RoomItemCategory,
    accent: "#9E6F49",
  },
  {
    id: "kit_toggle_lamp",
    name: "독서왕 스탠드",
    placeholderTag: "KIT · LAMP",
    w: 1,
    h: 1,
    layer: 3 as PlacementLayer,
    slotSize: "tabletop-s" as TabletopSlotSize,
    category: "kit" as RoomItemCategory,
    accent: "#F5D782",
  },
] as const;

/** Tabletop slot definitions per host furniture (ART_DIRECTION_V2.md §3). */
export const TABLETOP_HOST_SLOTS: Record<string, TabletopSlotSpec[]> = {
  "desk-basic-set": [
    { id: "left-s", size: "tabletop-s", label: "책상 좌측 (소형)" },
    { id: "center-l", size: "tabletop-l", label: "책상 중앙 (대형)" },
    { id: "right-s", size: "tabletop-s", label: "책상 우측 (소형)" },
  ],
  kit_premium_desk: [
    { id: "left-s", size: "tabletop-s", label: "고급 책상 좌측 (소형)" },
    { id: "center-l", size: "tabletop-l", label: "고급 책상 중앙 (대형)" },
    { id: "right-s", size: "tabletop-s", label: "고급 책상 우측 (소형)" },
  ],
  "kit-desk-premium-set": [
    { id: "left-s", size: "tabletop-s", label: "고급 책상 좌측 (소형)" },
    { id: "center-l", size: "tabletop-l", label: "고급 책상 중앙 (대형)" },
    { id: "right-s", size: "tabletop-s", label: "고급 책상 우측 (소형)" },
  ],
  "shop-nightstand": [{ id: "top-s", size: "tabletop-s", label: "협탁 상단 (소형)" }],
};

export function getTabletopSlotSizeForItem(itemId: string): TabletopSlotSize | null {
  const shop = ALL_SHOP_PROPS.find((p) => p.id === itemId);
  if (shop?.layer === 3 && shop.slotSize) return shop.slotSize;
  const kit = READING_KING_KIT_ITEMS.find((k) => k.id === itemId);
  if (kit && "slotSize" in kit && kit.slotSize) return kit.slotSize;
  if (itemId === "kit-notebook" || itemId === "kit-lamp") return "tabletop-s";
  return null;
}

export function isItemStorable(itemId: string): boolean {
  return !isBookshelfItem(itemId);
}

export function isBookshelfItem(itemId: string): boolean {
  return (
    itemId === "base_bookshelf" ||
    itemId === "bookshelf-5tier" ||
    itemId === "second_bookshelf" ||
    itemId === "third_bookshelf"
  );
}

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
  rotation?: number;
  id: string;
  itemId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  layer?: PlacementLayer;
  hostPlacementId?: string;
  slotId?: string;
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

/** A reset is a draft. Non-starter items return to inventory, unlocked shelves stay in the room. */
export function defaultRoomPlacements(previous: Placement[] = []): Placement[] {
  const shelves = previous.filter((p) => isBookshelfItem(p.itemId));
  if (!shelves.length) {
    shelves.push({ id: "base_bookshelf", itemId: "base_bookshelf", x: 0, y: 0, w: 2, h: 1 });
  }
  return [
    ...shelves.map((p, index) => ({
      ...p, ...(p.rotation ? { rotation: 0 } : {}), x: index * 2, y: 0, w: 2, h: 1, layer: 2 as const, locked: true,
    })),
    { id: "bed-basic", itemId: "bed-basic", x: 5, y: 0, w: 2, h: 3, layer: 2 },
    { id: "desk-basic-set", itemId: "desk-basic-set", x: 0, y: 4, w: 2, h: 1, layer: 2 },
  ];
}

/** Only upgrade untouched v1 seeds. A saved shelf-only room is an intentional customization. */
export function withStarterFurniture(room: QuestAccountState["layouts"]["my_room"]) {
  const [shelf] = room.placements;
  if (room.revision !== 1 || room.placements.length !== 1 || shelf?.itemId !== "base_bookshelf"
      || shelf.x !== 0 || shelf.y !== 0 || shelf.layer !== undefined) return room;
  return { ...room, placements: defaultRoomPlacements(room.placements) };
}

/** Recognize the original v1 study kit without rewriting a student's edited room. */
export function withStudySlots(room: QuestAccountState["layouts"]["study_room"]) {
  const desk = room.placements.find((p) => p.itemId === "kit_premium_desk");
  if (room.revision !== 1 || !desk || desk.layer !== undefined || desk.w !== 3 ||
      desk.h !== 2 || desk.x !== 2 || desk.y !== 2) return room;
  const placements = room.placements.map((p): Placement => {
    if (p === desk) return { ...p, x: 3, w: 2, h: 1, layer: 2 };
    if (p.layer !== undefined || p.hostPlacementId) return p;
    if (p.itemId !== "kit_reading_note" && p.itemId !== "kit_toggle_lamp") return p;
    const slotId = p.itemId === "kit_reading_note" ? "left-s" : "right-s";
    return { ...p, layer: 3, hostPlacementId: desk.id, slotId };
  });
  return { ...room, placements };
}

export function withoutFurniture(placements: Placement[], targetId: string): Placement[] {
  const target = placements.find((p) => p.id === targetId);
  if (!target || target.locked || !isItemStorable(target.itemId)) return placements;
  return placements.filter((p) => p.id !== targetId && p.hostPlacementId !== targetId);
}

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
    inventory: [
      { itemId: "bed-basic", source: "starter", acquiredAt: "2026-01-01T00:00:00Z" },
      { itemId: "desk-basic-set", source: "starter", acquiredAt: "2026-01-01T00:00:00Z" },
    ],
    layouts: {
      my_room: {
        revision: 1,
        placements: defaultRoomPlacements(),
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
  if (v === "practical-guide" || v === "practice_guide" || v === "strategy")
    return "practice_guide";
  if (v === "foundations") return "ux_ui";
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

type FloorRect = Pick<Placement, "x" | "y" | "w" | "h"> & { itemId?: string | undefined };

export const SHELF_LOCK_MESSAGE = "학습 도서 보관을 위해 책장은 숨기거나 삭제할 수 없어요";
export const OVERLAP_MESSAGE = "다른 가구와 겹쳐요. 빈 칸으로 옮겨 주세요.";

function overlaps(a: FloorRect, b: FloorRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function floorPlacementError(
  placements: Placement[],
  rect: FloorRect,
  ignoreId?: string,
  layer: 1 | 2 = 2,
): string | null {
  const itemId = rect.itemId ?? placements.find((p) => p.id === ignoreId)?.itemId;
  const shelf = isBookshelfItem(itemId ?? "");
  if (shelf && (layer !== 2 || !((rect.w === 2 && rect.h === 1) || (rect.w === 1 && rect.h === 2)))) {
    return "책장은 바닥 두 칸을 차지해요.";
  }
  if (![rect.x, rect.y, rect.w, rect.h].every(Number.isInteger) ||
      rect.x < 0 || rect.y < 0 || rect.w < 1 || rect.h < 1 ||
      rect.x + rect.w > ROOM_GRID_SIZE || rect.y + rect.h > ROOM_GRID_SIZE) {
    return "방 바닥 영역을 벗어난 배치가 있어요.";
  }
  for (const p of placements) {
    if (p.id === ignoreId || (p.layer ?? 2) !== layer) continue;
    if (overlaps(rect, p)) return OVERLAP_MESSAGE;
  }
  return null;
}

export function canPlaceRect(
  placements: Placement[],
  rect: FloorRect,
  ignoreId?: string,
  layer: 1 | 2 = 2,
): boolean {
  return !floorPlacementError(placements, rect, ignoreId, layer);
}

export function findFreeFloorSpot(
  placements: Placement[],
  w: number,
  h: number,
  itemId?: string,
): { x: number; y: number } | null {
  for (let y = 0; y <= ROOM_GRID_SIZE - h; y++) {
    for (let x = 0; x <= ROOM_GRID_SIZE - w; x++) {
      if (canPlaceRect(placements, { x, y, w, h, itemId })) return { x, y };
    }
  }
  return null;
}

/** A milestone may already be committed when the room snapshot still predates it.
 * Preserve the saved revision and every existing placement; reconstruct only the earned shelf.
 */
export function restoreEarnedShelf(state: QuestAccountState): QuestAccountState {
  const room = state.layouts.my_room;
  if (!state.secondShelfUnlockedAt || state.secondShelfMode !== "placed" ||
      room.placements.some(p => p.itemId === "second_bookshelf")) return state;
  const spot = findFreeFloorSpot(room.placements, 2, 1, "second_bookshelf");
  if (!spot) return { ...state, secondShelfMode: "paged" };
  const shelf: Placement = { id: "second_bookshelf", itemId: "second_bookshelf",
    ...spot, w: 2, h: 1, layer: 2, locked: false };
  return { ...state, layouts: { ...state.layouts,
    my_room: { ...room, placements: [...room.placements, shelf] } } };
}

/** Group by persisted shelf numbers. Never discard a title if capacities changed. */
export function shelfView<T extends Pick<OwnedBook, "shelfNumber" | "slotIndex" | "bookOrder">>(
  books: T[], room: RoomId, requested: number, capacity: number, second: boolean,
) {
  const first = room === "study_room" ? 3 : 1;
  const last = room === "study_room"
    ? books.reduce((n,b) => Math.max(n,b.shelfNumber),3)
    : second || books.some(b => b.shelfNumber === 2) ? 2 : 1;
  const page = Math.max(first, Math.min(last, requested));
  const rows = books.filter(b => b.shelfNumber === page).sort((a,b) => a.bookOrder - b.bookOrder);
  const slots: (T|null)[] = Array.from({length: Math.max(1, capacity)}, () => null);
  for (const book of rows) {
    const index = book.slotIndex - 1;
    if (index >= 0 && index < slots.length && !slots[index]) slots[index] = book;
    else slots.push(book);
  }
  return {first, last, page, slots};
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
    const existing = next.layouts.my_room.placements.some((p) => p.itemId === "second_bookshelf");
    const freeSpot = existing ? null : findFreeFloorSpot(next.layouts.my_room.placements, 2, 1, "second_bookshelf");
    const mode: "placed" | "paged" = existing || freeSpot ? "placed" : "paged";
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
            layer: 2 as PlacementLayer,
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
          {
            id: "third_bookshelf",
            itemId: "third_bookshelf",
            x: 0,
            y: 0,
            w: 2,
            h: 1,
            layer: 2,
            locked: true,
          },
          {
            id: "kit_premium_desk",
            itemId: "kit_premium_desk",
            x: 3,
            y: 2,
            w: 2,
            h: 1,
            layer: 2,
          },
          {
            id: "kit_reading_note",
            itemId: "kit_reading_note",
            x: 3,
            y: 2,
            w: 1,
            h: 1,
            layer: 3,
            hostPlacementId: "kit_premium_desk",
            slotId: "left-s",
          },
          {
            id: "kit_toggle_lamp",
            itemId: "kit_toggle_lamp",
            x: 4,
            y: 2,
            w: 1,
            h: 1,
            layer: 3,
            hostPlacementId: "kit_premium_desk",
            slotId: "right-s",
            state: "on",
          },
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
  if (state.books.some(b => b.contentKind === params.contentKind && b.contentKey === params.contentKey) ||
      state.ledger.some((l) => l.key === ledgerKey)) {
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

/** Phase 1 Shop room prop purchase (supports v2 6 items + legacy v1 IDs; blocks duplicate & insufficient balance). */
export function purchaseRoomProp(
  state: QuestAccountState,
  itemId: RoomPropItem["id"],
  nowIso: string,
): { state: QuestAccountState; ok: boolean; error?: string } {
  const item = ALL_SHOP_PROPS.find((p) => p.id === itemId);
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

/**
 * Validate 4-layer room layout (ART_DIRECTION_V2.md §3):
 * - Required 5-tier bookshelf cannot be deleted, stored or hidden.
 * - Layer 1 (rug): bounds-checked, may sit under Layer 2 furniture without collision.
 * - Layer 2 (floor): bounds-checked, strict no-overlap among Layer 2 objects.
 * - Layer 3 (tabletop): host furniture must exist, slot must exist and match size, no duplicate slot occupancy.
 */
export function validateRoomLayout(
  roomId: RoomId,
  placements: Placement[],
  previous: Placement[] = [],
): { ok: boolean; error?: string } {
  const requiredShelf = roomId === "my_room" ? "base_bookshelf" : "third_bookshelf";
  const shelves = placements.filter((p) => isBookshelfItem(p.itemId));
  if (!shelves.some((p) => p.itemId === requiredShelf || p.itemId === "bookshelf-5tier") ||
      shelves.some((p) => (p.layer ?? 2) !== 2) ||
      previous.some((p) => isBookshelfItem(p.itemId) &&
        !shelves.some((s) => s.id === p.id && s.itemId === p.itemId))) {
    return { ok: false, error: SHELF_LOCK_MESSAGE };
  }
  if (new Set(placements.map((p) => p.id)).size !== placements.length) {
    return { ok: false, error: "배치 ID가 중복되었어요." };
  }
  for (const p of placements) {
    const layer = p.layer ?? 2;
    if (![0, 90, 180, 270].includes(p.rotation ?? 0)) {
      return { ok: false, error: "허용되지 않는 가구 방향이에요." };
    }
    if (isBookshelfItem(p.itemId) && p.w !== ((p.rotation ?? 0) % 180 ? 1 : 2)) {
      return { ok: false, error: "책장의 방향과 바닥 칸이 맞지 않아요." };
    }
    if (layer === 3) continue;
    if (layer !== 1 && layer !== 2) return { ok: false, error: "지원하지 않는 배치 레이어예요." };
    const error = floorPlacementError(placements, p, p.id, layer);
    if (error) return { ok: false, error };
  }

  const usedSlots = new Set<string>();
  const placementById = new Map(placements.map((p) => [p.id, p]));
  for (const item of placements) {
    if ((item.layer ?? 2) !== 3) continue;
    if (!item.hostPlacementId || !item.slotId) {
      return { ok: false, error: "탁상 소품은 책상이나 협탁의 슬롯에 올려 배치해야 해요." };
    }
    const host = placementById.get(item.hostPlacementId);
    if (!host || (host.layer ?? 2) !== 2) {
      return { ok: false, error: "탁상 소품이 올라갈 가구를 찾을 수 없어요." };
    }
    const hostSlots = TABLETOP_HOST_SLOTS[host.itemId] ?? [];
    const slot = hostSlots.find((s) => s.id === item.slotId);
    if (!slot) {
      return { ok: false, error: "해당 가구에는 사용할 수 없는 탁상 슬롯이에요." };
    }
    const requiredSize = getTabletopSlotSizeForItem(item.itemId);
    if (requiredSize && slot.size !== requiredSize) {
      return { ok: false, error: "소품 크기와 맞는 탁상 슬롯에만 배치할 수 있어요." };
    }
    const slotKey = `${item.hostPlacementId}:${item.slotId}`;
    if (usedSlots.has(slotKey)) {
      return { ok: false, error: "이미 다른 소품이 놓인 탁상 슬롯이에요." };
    }
    usedSlots.add(slotKey);
  }
  return { ok: true };
}

/** Resolve cover display for an owned book under category override, hide, and graduation policy. */
export function resolveBookCoverView(
  book: OwnedBook,
  params: {
    metaOverride?: ContentMetaOverride | undefined;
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

export function rotatePlacement(placements: Placement[], target: Placement):
  { placements: Placement[]; error?: string } {
  const next = {
    ...target, rotation: ((target.rotation ?? 0) + 90) % 360,
    w: target.h, h: target.w,
    x: Math.min(target.x, ROOM_GRID_SIZE - target.h),
    y: Math.min(target.y, ROOM_GRID_SIZE - target.w),
  };
  if (target.layer !== 3) {
    const error = floorPlacementError(placements, next, target.id);
    if (error) return { placements, error };
  }
  return { placements: placements.map((p) => {
    if (p.id === next.id) return next;
    if (p.hostPlacementId === next.id) return { ...p, x: next.x, y: next.y };
    return p;
  }) };
}
