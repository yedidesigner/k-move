import { libraryCover, publicationKey, type Catalog } from "../lib/resource-library";
import { floorCell, gridPoint as isoPt, stageGrid, walkable, walkPath, type Cell } from "../lib/room-grid";
import { useEffect, useMemo, useState, useRef, type PointerEvent } from "react";
import { BookOpen, RotateCw, Paintbrush, PawPrint, ShoppingBag } from "lucide-react";
import { Modal } from "./panels";
import { V2AssetImage } from "./V2AssetImage";
import { useQuestV1 } from "../lib/quest-provider";
import {
  ALL_SHOP_PROPS,
  BOOK_COVER_INK,
  PET_CATALOG,
  PET_PLEDGE_CHECKBOX,
  READING_KING_KIT_ITEMS,
  ROOM_GRID_SIZE,
  TABLETOP_HOST_SLOTS,
  V2_STARTER_FURNITURE,
  SHELF_LOCK_MESSAGE,
  defaultRoomPlacements,
  floorPlacementError,
  rotatePlacement,
  isBookshelfItem,
  withoutFurniture,
  getTabletopSlotSizeForItem,
  isItemStorable,
  petPledgeMessage,
  resolveBookCoverView,
  shelfView,
  type PetSpecies,
  type Placement,
  type PlacementLayer,
  type RoomId,
  type RoomItemCategory,
} from "../lib/engine";
import {
  PET_LEVEL_LABELS,
  PET_VARIANTS_BY_SPECIES,
  avatarAssetSrc,
  bookCoverAssetSrc,
  defaultVariantForSpecies,
  itemAssetSrc,
  roomSprite,
  petAssetSrc,
  petVariantLabel,
  resolvePetVariant,
  roomAssetSrc,
  type PetVariant,
} from "../lib/v2-assets";
import myRoomCSS from "./my-room.css?inline";

type ItemSpec = {
  id: string;
  name: string;
  w: number;
  h: number;
  layer: PlacementLayer;
  category: RoomItemCategory;
};

const ITEM_SPECS: Record<string, ItemSpec> = {
  base_bookshelf: { id: "base_bookshelf", name: "5단 원목 책장", w: 2, h: 1, layer: 2, category: "furniture" },
  "bookshelf-5tier": { id: "bookshelf-5tier", name: "5단 원목 책장", w: 2, h: 1, layer: 2, category: "furniture" },
  second_bookshelf: { id: "second_bookshelf", name: "2번째 5단 책장", w: 2, h: 1, layer: 2, category: "furniture" },
  third_bookshelf: { id: "third_bookshelf", name: "3번째 서재 책장", w: 2, h: 1, layer: 2, category: "furniture" },
  portfolio_100_trophy: { id: "portfolio_100_trophy", name: "포트폴리오 100% 트로피", w: 1, h: 1, layer: 2, category: "prop" },
  ...Object.fromEntries(
    V2_STARTER_FURNITURE.map((f) => [
      f.id,
      { id: f.id, name: f.name, w: f.w, h: f.h, layer: f.layer, category: f.category },
    ]),
  ),
  ...Object.fromEntries(
    ALL_SHOP_PROPS.map((p) => [
      p.id,
      { id: p.id, name: p.name, w: p.w, h: p.h, layer: p.layer, category: p.category },
    ]),
  ),
  ...Object.fromEntries(
    READING_KING_KIT_ITEMS.map((k) => [
      k.id,
      { id: k.id, name: k.name, w: k.w, h: k.h, layer: k.layer, category: k.category },
    ]),
  ),
};

// 30° 2:1 Isometric projection constants inside 1000×640 stage coordinates
const STAGE_W = 1000;
const STAGE_H = 640;
const { halfWidth: ISO_TW, halfHeight: ISO_TH } = stageGrid;

function isoTilePoints(x: number, y: number, w = 1, h = 1): string {
  const p1 = isoPt(x, y);
  const p2 = isoPt(x + w, y);
  const p3 = isoPt(x + w, y + h);
  const p4 = isoPt(x, y + h);
  return `${p1[0]},${p1[1]} ${p2[0]},${p2[1]} ${p3[0]},${p3[1]} ${p4[0]},${p4[1]}`;
}

function slotOffsetPercent(slotId: string, host?: Placement) {
  const angle = host?.rotation ?? 0;
  const dx = (slotId === "left-s" ? -3.3 : slotId === "right-s" ? 3.3 : 0) * (angle >= 180 ? -1 : 1);
  const top = slotId === "top-s" ? -5.4 : angle >= 180 ? -6.7 : -8;
  return { dx, dy: top + dx * (angle % 180 ? -1 : 1) * ISO_TH / ISO_TW * STAGE_W / STAGE_H };
}

function visualBoxSize(spec: ItemSpec): { wPct: number; hPct: number } {
  if (spec.layer === 3) {
    const slotSize = getTabletopSlotSizeForItem(spec.id);
    if (slotSize === "tabletop-l") return { wPct: 8.4, hPct: 13 };
    if (spec.id === "shop-mug") return { wPct: 3.1, hPct: 4.85 };
    return { wPct: 5.8, hPct: 9.2 };
  }
  if (isBookshelfItem(spec.id)) return { wPct: 20, hPct: 31.25 };
  if (spec.w >= 2 && spec.h >= 3) return { wPct: 21.8, hPct: 34.0625 };
  if (spec.w >= 2 || spec.h >= 2) return { wPct: 14.5, hPct: 22.65625 };
  return { wPct: 9.6, hPct: 15 };
}

function RoomBackdropSvg({ roomId }: { roomId: RoomId }) {
  const isStudy = roomId === "study_room";
  const back = isoPt(0, 0);
  const right = isoPt(ROOM_GRID_SIZE, 0);
  const front = isoPt(ROOM_GRID_SIZE, ROOM_GRID_SIZE);
  const left = isoPt(0, ROOM_GRID_SIZE);
  const wallH = 148;
  const slabH = 22;

  const leftWallFill = isStudy ? "#C99F78" : "#F6ECDD";
  const rightWallFill = isStudy ? "#BA8E66" : "#EFE2CE";
  const floorFill = isStudy ? "#A97851" : "#D6A87C";
  const slabLeft = isStudy ? "#7E5637" : "#B8875E";
  const slabRight = isStudy ? "#6A472D" : "#9E6F49";

  return (
    <g>
      {/* Left Back Wall */}
      <polygon
        points={`${left[0]},${left[1] - wallH} ${back[0]},${back[1] - wallH} ${back[0]},${back[1]} ${left[0]},${left[1]}`}
        fill={leftWallFill}
        stroke="#4A3528"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Right Back Wall */}
      <polygon
        points={`${back[0]},${back[1] - wallH} ${right[0]},${right[1] - wallH} ${right[0]},${right[1]} ${back[0]},${back[1]}`}
        fill={rightWallFill}
        stroke="#4A3528"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Subtle Window on Right Wall */}
      <polygon
        points={`${back[0] + 128},${back[1] - 92} ${back[0] + 242},${back[1] - 35} ${back[0] + 242},${back[1] + 28} ${back[0] + 128},${back[1] - 29}`}
        fill={isStudy ? "#FCE9B8" : "#E3F1FD"}
        stroke="#4A3528"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <line
        x1={back[0] + 185}
        y1={back[1] - 63}
        x2={back[0] + 185}
        y2={back[1] - 1}
        stroke="#4A3528"
        strokeWidth="2.4"
      />
      {/* Floor Platform Slab */}
      <polygon
        points={`${left[0]},${left[1]} ${front[0]},${front[1]} ${front[0]},${front[1] + slabH} ${left[0]},${left[1] + slabH}`}
        fill={slabLeft}
        stroke="#4A3528"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <polygon
        points={`${front[0]},${front[1]} ${right[0]},${right[1]} ${right[0]},${right[1] + slabH} ${front[0]},${front[1] + slabH}`}
        fill={slabRight}
        stroke="#4A3528"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Floor Top Diamond */}
      <polygon
        points={`${back[0]},${back[1]} ${right[0]},${right[1]} ${front[0]},${front[1]} ${left[0]},${left[1]}`}
        fill={floorFill}
        stroke="#4A3528"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
    </g>
  );
}

export function MyRoom({
  preview,
  onOpenShop,
  bookPage = 0,
  library,
  onReview,
}: {
  bookPage?: number;
  library?: Catalog | undefined;
  onReview?: (id: string) => void;
  preview: boolean;
  onOpenShop: () => void;
}) {
  const quest = useQuestV1();
  const readOnly = preview && !quest?.preview;
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const [candidate, setCandidate] = useState<{ x: number; y: number; dragging?: string } | null>(null);
  const suppressClick = useRef(false);
  const [roomId, setRoomId] = useState<RoomId>(bookPage > 2 ? "study_room" : "my_room");
  const [shelfPage, setShelfPage] = useState(bookPage === 2 ? 2 : 1);
  const [studyPage, setStudyPage] = useState(Math.max(3, bookPage));

  // Separated modals per ART_DIRECTION_V2.md §2.2
  const [bookshelfModalOpen, setBookshelfModalOpen] = useState(bookPage > 0);
  const [selectedOrder, setSelectedOrder] = useState<number | null>(null);

  // Decorate mode (Bottom-Sheet Drawer) per ART_DIRECTION_V2.md §2.3
  const [decorateOpen, setDecorateOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"all" | RoomItemCategory>("all");
  const [placingItemId, setPlacingItemId] = useState<string | null>(null);
  const [selectedPlacementId, setSelectedPlacementId] = useState<string | null>(null);
  const [draftPlacements, setDraftPlacements] = useState<Placement[] | null>(null);
  const [savingLayout, setSavingLayout] = useState(false);

  // Optional room skin PNG check (if PNG exists in public/quest/v2/rooms/, display it as Layer 0)
  const [roomSkinAvailable, setRoomSkinAvailable] = useState<Record<RoomId, boolean>>({
    my_room: true,
    study_room: true,
  });

  // Pet adoption & companion info modal
  const [petModalOpen, setPetModalOpen] = useState(false);
  const [avatarStyle, setAvatarStyle] = useState<"bob" | "short">(
    quest?.account.avatarStyle ?? "bob",
  );
  const [petSpecies, setPetSpecies] = useState<PetSpecies>("cat");
  const [petVariant, setPetVariant] = useState<PetVariant>(() => defaultVariantForSpecies("cat"));
  const [petName, setPetName] = useState("");
  const [petStep2, setPetStep2] = useState(false);
  const [petPledged, setPetPledged] = useState(false);

  // Owl adoption flow (60 books second pet)
  const [owlModalOpen, setOwlModalOpen] = useState(false);
  const [owlName, setOwlName] = useState("");
  const [owlPledged, setOwlPledged] = useState(false);

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const account = quest?.account;
  const settings = quest?.settings;
  const contentMeta = quest?.contentMeta;
  const shelfCapacity = settings ? settings.bookshelf_cols * settings.bookshelf_rows : 30;
  const currentRoomLayout = account?.layouts[roomId];
  const placements = draftPlacements ?? currentRoomLayout?.placements ?? [];

  const touch = useRef<{x:number; y:number} | null>(null);
  const [cell, setCell] = useState<Cell | null>(null);
  const [route, setRoute] = useState<Cell[]>([]);
  useEffect(() => {
    setCell(null);
    setRoute([]);
  }, [roomId, decorateOpen, currentRoomLayout?.revision]);
  useEffect(() => {
    const next = route[0];
    if (!next || decorateOpen) return;
    const timer = window.setTimeout(() => {
      setCell(next);
      setRoute(route.slice(1));
    }, 140);
    return () => window.clearTimeout(timer);
  }, [route, decorateOpen]);

  const resolvedBooks = useMemo(() => {
    if (!account || !settings) return [];
    const nowMs = Date.now();
    return account.books.map((book) =>
      resolveBookCoverView(library ? libraryCover(book, library) : book, {
        metaOverride: contentMeta?.[`${book.contentKind}:${book.contentKey}`],
        hasActiveEnrollment: true,
        graceDays: settings.graduation_grace_days,
        nowMs,
      }),
    );
  }, [account, settings, contentMeta, library]);
  const selectedBook = resolvedBooks.find((book) => book.bookOrder === selectedOrder);

  if (!quest || !account || !settings) {
    return (
      <section className="wrap myroom-wrap">
        <p>개인 작업실 정보를 불러오는 중이에요…</p>
      </section>
    );
  }

  const { saveLayout, adoptPet, adoptOwl } = quest;
  const { page, first, last, slots: shelfSlots } = shelfView(
    resolvedBooks, roomId, roomId === "study_room" ? studyPage : shelfPage,
    shelfCapacity, Boolean(account.secondShelfUnlockedAt),
  );
  const studyAt = shelfCapacity * 2;

  const studyUnlocked = Boolean(account.studyRoomUnlockedAt);
  const hasOwlVoucher = Boolean(account.owlVoucherGrantedAt && !account.owlAdoptedAt);
  const canAdoptInitialPet = !account.petAdoptedAt;
  const adoptedVariant = resolvePetVariant(account.petSpecies, account.petVariant);
  const adoptedVariantLabel = petVariantLabel(account.petSpecies, account.petVariant);
  const currentSpeciesVariants = PET_VARIANTS_BY_SPECIES[petSpecies];
  const petLevelLabel = PET_LEVEL_LABELS[account.petLevel];

  const placingSpec = placingItemId ? ITEM_SPECS[placingItemId] ?? null : null;


  // A v1 inventory does not contain the two free items. Shelf cards represent physical shelves only.
  const drawerIds = new Set([
    ...placements.map((p) => p.itemId),
    ...(roomId === "my_room" ? V2_STARTER_FURNITURE.filter((f) => f.storable).map((f) => f.id) : []),
    ...account.inventory.filter((item) => !isBookshelfItem(item.itemId) &&
      (roomId === "my_room" || item.source !== "starter")).map((item) => item.itemId),
  ]);
  const filteredDrawerItems = Array.from(drawerIds).flatMap((itemId) => {
    const spec = ITEM_SPECS[itemId];
    if (!spec || (drawerTab !== "all" && spec.category !== drawerTab)) return [];
    return [{ itemId, spec, placed: placements.find((p) => p.itemId === itemId) }];
  });

  // Depth-sorted Layer 2 floor placements + attached Layer 3 tabletop placements
  const floorPlacements = placements
    .filter((p) => (p.layer ?? 2) === 2)
    .sort((a, b) => a.x + a.w + (a.y + a.h) - (b.x + b.w + (b.y + b.h)));
  const tabletopPlacements = placements.filter((p) => (p.layer ?? 2) === 3);
  const placementById = new Map(placements.map((p) => [p.id, p]));
  const selectedPlacement = selectedPlacementId ? placementById.get(selectedPlacementId) ?? null : null;

  const movingProp = !placingSpec && selectedPlacement?.layer === 3 ? selectedPlacement : null;
  const propId = movingProp?.itemId ?? (placingSpec?.layer === 3 ? placingItemId : null);
  const isPlacingTabletop = !!propId;
  const placingTabletopSize = propId ? getTabletopSlotSizeForItem(propId) : null;
  const moving = selectedPlacement && !placingSpec && (selectedPlacement.layer ?? 2) === 2
    ? selectedPlacement : null;
  const placingFloor = placingSpec?.layer === 2 ? placingSpec : null;
  const floorTarget = moving ?? placingFloor;
  const hoverIssue = candidate && checkDrop(candidate.x, candidate.y);
  const movePreview = (p: Placement) => candidate?.dragging === p.id && !hoverIssue
    ? { ...p, x: candidate.x, y: candidate.y } : p;

  function clearSelection() {
    setSelectedPlacementId(null);
    setPlacingItemId(null);
    setCandidate(null);
    setError("");
    setNotice("");
  }

  function checkDrop(x: number, y: number) {
    if (!floorTarget) return null;
    return floorPlacementError(placements, {
      x, y, w: floorTarget.w, h: floorTarget.h, itemId: moving?.itemId ?? placingFloor?.id,
    }, moving?.id);
  }

  function handleTileClick(x: number, y: number, dragged?: Placement) {
    setCandidate(null);
    const moving = dragged ?? (selectedPlacement?.layer !== 3 ? selectedPlacement : null);
    const floorTarget = moving ?? placingFloor;
    if (!decorateOpen || savingLayout || !floorTarget) return;
    setNotice("");
    const issue = dragged ? floorPlacementError(placements, { ...dragged, x, y }, dragged.id) : checkDrop(x, y);
    setError(issue ?? "");
    if (issue) return;
    if (moving) {
      if (x === moving.x && y === moving.y) return;
      setDraftPlacements(placements.map((p) => {
        if (p.id === moving.id) return { ...p, x, y };
        if (p.hostPlacementId !== moving.id) return p;
        return { ...p, x: x + p.x - moving.x, y: y + p.y - moving.y };
      }));
      setSelectedPlacementId(moving.id);
    } else if (placingFloor) {
      addFloorItem(placingFloor, x, y, placements);
    }
  }

  function addFloorItem(spec: ItemSpec, x: number, y: number, remaining: Placement[]) {
    const item = { id: spec.id, itemId: spec.id, x, y, w: spec.w, h: spec.h, layer: spec.layer };
    const issue = floorPlacementError(remaining, item);
    setError(issue ?? "");
    setNotice("");
    if (issue) return;
    setDraftPlacements([...remaining, item]);
    setSelectedPlacementId(item.id);
    setPlacingItemId(null);
  }

  function handlePlaceOnTabletopSlot(host: Placement, slotId: string) {
    if (movingProp && !savingLayout) {
      setDraftPlacements(placements.map((p) => p.id === movingProp.id
        ? { ...p, hostPlacementId: host.id, slotId, x: host.x, y: host.y } : p));
      setSelectedPlacementId(null);
      setError("");
      setNotice("소품을 옮겼어요. 저장을 눌러 확정해 주세요.");
      return;
    }
    if (savingLayout || !placingItemId || !placingSpec || placingSpec.layer !== 3) return;
    setError("");
    setNotice("");
    const next: Placement[] = [
      ...placements,
      {
        id: `${placingItemId}-${Date.now()}`,
        itemId: placingItemId,
        x: host.x,
        y: host.y,
        w: 1,
        h: 1,
        layer: 3,
        hostPlacementId: host.id,
        slotId,
        ...(placingItemId === "kit_toggle_lamp" ? { state: "on" as const } : {}),
      },
    ];
    setDraftPlacements(next);
    setPlacingItemId(null);
    setNotice(`${placingSpec.name}을(를) 탁상 슬롯에 올렸어요. [저장]을 눌러 확정해 주세요.`);
  }

  function interaction(p: Placement) {
    function destination(e: PointerEvent<HTMLButtonElement>, start: { x: number; y: number }) {
      const scale = STAGE_W / e.currentTarget.parentElement!.getBoundingClientRect().width;
      const dx = (e.clientX - start.x) * scale / ISO_TW;
      const dy = (e.clientY - start.y) * scale / ISO_TH;
      return { x: p.x + Math.round((dy + dx) / 2), y: p.y + Math.round((dy - dx) / 2) };
    }
    return {
      onPointerDown(e: PointerEvent<HTMLButtonElement>) {
        suppressClick.current = false;
        if (!decorateOpen || savingLayout || !e.isPrimary || e.button !== 0 || p.layer === 3) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      },
      onPointerMove(e: PointerEvent<HTMLButtonElement>) {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 5) return;
        if (!d.moved) {
          d.moved = true;
          setPlacingItemId(null);
          setSelectedPlacementId(p.id);
          setNotice("");
          setError("");
        }
        setCandidate({ ...destination(e, d), dragging: p.id });
      },
      onPointerCancel(e: PointerEvent<HTMLButtonElement>) {
        if (drag.current?.id !== e.pointerId) return;
        drag.current = null;
        setCandidate(null);
      },
      onPointerUp(e: PointerEvent<HTMLButtonElement>) {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        drag.current = null;
        if (!d.moved) return;
        suppressClick.current = true;
        const point = destination(e, d);
        handleTileClick(point.x, point.y, p);
      },
      onClick(e: React.MouseEvent) {
        if (!suppressClick.current || e.detail === 0) handleObjectClick(p);
        suppressClick.current = false;
      },
    };
  }

  function handleObjectClick(p: Placement) {
    if (savingLayout) return;
    setError("");
    setNotice("");

    if (!decorateOpen) {
      if (isBookshelfItem(p.itemId)) {
        setShelfPage(p.itemId === "second_bookshelf" ? 2 : 1);
        setBookshelfModalOpen(true);
        return;
      }
      if (p.itemId === "kit_toggle_lamp" || p.itemId === "kit-lamp") {
        const nextState: "on" | "off" = p.state === "on" ? "off" : "on";
        const next = placements.map((item) =>
          item.id === p.id ? { ...item, state: nextState } : item,
        );
        setDraftPlacements(next);
        setNotice(
          `독서왕 스탠드 불빛을 ${nextState === "on" ? "켰어요" : "껐어요"}.`,
        );
        if (!preview) {
          void saveLayout(roomId, next).then((res) => {
            setDraftPlacements(null);
            if (!res.ok) {
              setNotice("");
              setError(res.error ?? "스탠드 상태를 저장하지 못했어요.");
            }
          });
        }
        return;
      }
      return;
    }

    setCandidate(null);
    setPlacingItemId(null);
    setSelectedPlacementId((prev) => (prev === p.id ? null : p.id));
  }

  function handleStorePlacement(target: Placement) {
    setError("");
    setNotice("");
    if (!isItemStorable(target.itemId) || target.locked) {
      setError(SHELF_LOCK_MESSAGE);
      return;
    }
    // Also return any Layer 3 tabletop items sitting on this host furniture back to drawer
    const next = withoutFurniture(placements, target.id);
    setDraftPlacements(next);
    setSelectedPlacementId(null);
    setNotice(
      `${ITEM_SPECS[target.itemId]?.name ?? target.itemId}을(를) 보관함으로 넣었어요. [저장]을 눌러 확정해 주세요.`,
    );
  }

  async function handleSaveLayout() {
    if (!draftPlacements || savingLayout || readOnly) return;
    setSavingLayout(true);
    setError("");
    setNotice("");
    try {
      const res = await saveLayout(roomId, draftPlacements);
      if (!res.ok) {
        setDraftPlacements(null);
        setError(res.error ?? "배치 저장에 실패해 원래 배치로 되돌렸어요.");
      } else {
        setDraftPlacements(null);
        setSelectedPlacementId(null);
        setPlacingItemId(null);
        setNotice("방 배치를 저장했어요!");
      }
    } finally {
      setSavingLayout(false);
    }
  }

  async function handleConfirmPet(defer: boolean) {
    setError("");
    setNotice("");
    const res = await adoptPet({
      avatarStyle,
      ...(defer ? {} : { species: petSpecies, variant: petVariant, name: petName }),
      pledged: defer ? false : petPledged,
      defer,
    });
    if (!res.ok) {
      setError(res.error ?? "반려동물 설정을 저장하지 못했어요.");
      return;
    }
    setPetModalOpen(false);
    setPetStep2(false);
    setPetPledged(false);
    setNotice(
      defer
        ? "입양을 보류했어요. 나중에 개인 작업실에서 1회 입양할 수 있어요."
        : `${petName.trim()}(이)가 가족이 되었어요!`,
    );
  }

  async function handleConfirmOwl() {
    setError("");
    setNotice("");
    const res = await adoptOwl({ name: owlName, pledged: owlPledged });
    if (!res.ok) {
      setError(res.error ?? "부엉이 입양에 실패했어요.");
      return;
    }
    setOwlModalOpen(false);
    setOwlPledged(false);
    setRoomId("study_room");
    setNotice(`독서왕 부엉이 ${owlName.trim()}(이)가 나만의 서재에 입주했어요!`);
  }

  // Prefer the usual character anchors, then an empty spot away from shelf fronts.
  // This affects the display only. Characters never reserve floor cells.
  function characterAnchor(x: number, y: number, other?: [number, number]) {
    const preferred = isoPt(x, y);
    const anchors = [preferred, ...Array.from({ length: ROOM_GRID_SIZE ** 2 }, (_, i) =>
      isoPt(i % ROOM_GRID_SIZE + .5, Math.floor(i / ROOM_GRID_SIZE) + .5))];
    const distance = ([u, v]: [number, number]) => Math.hypot(u - preferred[0], v - preferred[1]);
    return anchors.sort((a, b) => distance(a) - distance(b)).find(([u, v]) => {
      if (other && Math.abs(u - other[0]) < 96 && Math.abs(v - other[1]) < 100) return false;
      return floorPlacements.every((p) => {
        const [cx, cy] = isoPt(p.x + p.w / 2, p.y + p.h / 2);
        const shelf = isBookshelfItem(p.itemId);
        return Math.abs(u - cx) >= (shelf ? 104 : 96) || Math.abs(v - cy) > (shelf ? 133 : 76);
      });
    }) ?? preferred;
  }
  const anchor = characterAnchor(4.7, 5.45);
  const start = floorCell(...anchor);
  const active = cell && walkable(cell, floorPlacements) ? cell : null;
  const avatarCoords = decorateOpen ? isoPt(4.7, 5.45) :
    active ? isoPt(active.x + .5, active.y + .5) : anchor;
  function walkTo(goal: Cell | null) {
    const from = active ?? start;
    if (!from || !goal || decorateOpen) return;
    const path = walkPath(from, goal, floorPlacements);
    if (!path) {
      setRoute([]);
      setNotice("가구를 피해 갈 수 있는 빈 바닥을 선택해 주세요.");
      return;
    }
    setNotice("");
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setRoute([]);
      setCell(goal);
    } else setRoute(path);
  }
  const petCoords = decorateOpen ? isoPt(6.25, 5.35) : characterAnchor(6.25, 5.35, avatarCoords);

  return (
    <section className="wrap myroom-wrap" aria-label="개인 작업실 및 서재 디오라마">
      <style>{myRoomCSS}</style>

      {/* Top Lightweight HUD (ART_DIRECTION_V2.md §2.2) */}
      <div className="myroom-hud">
        <div className="myroom-tabs" role="group" aria-label="공간 선택">
          <button
            type="button"
            aria-pressed={roomId === "my_room"}
            disabled={(decorateOpen && Boolean(draftPlacements)) || savingLayout}
            onClick={() => {
              setRoomId("my_room");
              setDraftPlacements(null);
              setPlacingItemId(null);
              setSelectedPlacementId(null);
            }}
          >
            내 작업실
          </button>
          <button
            type="button"
            aria-pressed={roomId === "study_room"}
            disabled={!studyUnlocked || (decorateOpen && Boolean(draftPlacements)) || savingLayout}
            onClick={() => {
              setRoomId("study_room");
              setDraftPlacements(null);
              setPlacingItemId(null);
              setSelectedPlacementId(null);
            }}
          >
            {studyUnlocked ? "나만의 서재" : `나만의 서재 (${studyAt}권 해금)`}
          </button>
        </div>

        <div className="myroom-chips" aria-label="상태 요약">
          <span className="hud-chip points">보유 포인트 {account.pointsBalance}P</span>
          <span className="hud-chip">누적 도서 {account.booksCount}권</span>
          {account.petName ? (
            <span className="hud-chip pet">
              {adoptedVariantLabel} · {account.petName}
              <span className="hud-chip-badge">{petLevelLabel}</span>
            </span>
          ) : (
            <span className="hud-chip">반려동물 미입양</span>
          )}
          {account.owlName && (
            <span className="hud-chip pet">부엉이 · {account.owlName}</span>
          )}
        </div>
      </div>

      {!decorateOpen && notice && (
        <div className="room-notice" role="status">
          {notice}
        </div>
      )}
      {!decorateOpen && error && (
        <div className="room-error" role="alert">
          {error}
        </div>
      )}

      {hasOwlVoucher && (
        <div className="room-notice" role="status">
          <strong>독서왕 부엉이 입양권 보유 중!</strong> 누적 독서 보상으로 기존 반려동물을 교체하지 않고
          나만의 서재에 둘째로 입양할 수 있어요.{" "}
          {!preview && (
            <button
              type="button"
              className="primary yellow"
              style={{ marginLeft: 8 }}
              onClick={() => setOwlModalOpen(true)}
            >
              부엉이 입양하기
            </button>
          )}
        </div>
      )}

      {/* Central 2.5D Isometric Diorama Stage (ART_DIRECTION_V2.md §2.2 & §3) */}
      <div onKeyDown={(e) => { if (e.key === "Escape" && !drag.current) clearSelection(); }} className={`diorama-shell ${roomId === "study_room" ? "study" : ""}`}>
        <div className="diorama-stage-top">
          <div className="diorama-title">
            <span>
              {roomId === "my_room"
                ? `${account.displayName}의 작업실`
                : `${account.displayName}의 나만의 서재`}
            </span>
            <span className={`diorama-mode-pill ${decorateOpen ? "editing" : ""}`}>
              {decorateOpen ? "꾸미기 모드" : "바닥을 눌러 이동 · 책장을 눌러 열기"}
            </span>
          </div>
          {canAdoptInitialPet && !preview && (
            <button
              type="button"
              className="primary yellow"
              onClick={() => {
                setPetSpecies("cat");
                setPetVariant(defaultVariantForSpecies("cat"));
                setPetStep2(false);
                setPetPledged(false);
                setPetModalOpen(true);
              }}
            >
              {account.petDeferred ? "반려동물 입양하기 (1회)" : "아바타 · 반려동물 설정"}
            </button>
          )}
        </div>

        <div className={`diorama-viewport${decorateOpen ? " decorating" : ""}`} role="region"
          aria-label="2.5D 아이소메트릭 방 디오라마. 바닥을 누르거나 방향키로 이동"
          tabIndex={decorateOpen ? -1 : 0}
          onPointerDownCapture={(e) => {
            touch.current = !decorateOpen && e.pointerType === "touch"
              ? { x: e.clientX, y: e.clientY } : null;
          }}
          onPointerCancelCapture={() => { touch.current = null; }}
          onClickCapture={(e) => {
            // Mobile browsers can retarget a floor tap to a nearby button.
            // Use the original touch coordinates to preserve the intended tile.
            const point = e.detail ? touch.current : null;
            touch.current = null;
            if (decorateOpen) return;
            const target = (e.target as Element).closest("button, a, [role=button]");
            if (target) {
              if (!point || !target.matches("button.iso-character")) return;
              const box = target.getBoundingClientRect();
              if (point.x >= box.left && point.x <= box.right &&
                  point.y >= box.top && point.y <= box.bottom) return;
              e.stopPropagation();
            }
            const r = e.currentTarget.getBoundingClientRect();
            walkTo(floorCell(((point?.x ?? e.clientX)-r.left)*STAGE_W/r.width,
              ((point?.y ?? e.clientY)-r.top)*STAGE_H/r.height));
          }}
          onKeyDown={(e) => {
            if (decorateOpen || e.target !== e.currentTarget) return;
            const current = active ?? start;
            if (!current) return;
            const {x,y} = current;
            const arrows: Record<string, Cell> = {
              ArrowUp:{x:x-1,y}, ArrowDown:{x:x+1,y}, ArrowLeft:{x,y:y+1}, ArrowRight:{x,y:y-1},
            };
            const next = arrows[e.key];
            if (next) { e.preventDefault(); walkTo(next); }
          }}>
          {/* Layer 0: Architectural Isometric Room Backdrop (+ optional real PNG drop-in) */}
          <svg viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} className="diorama-room-svg" aria-hidden={!decorateOpen}>
            {roomSkinAvailable[roomId] ? (
              <image
                key={roomId}
                href={roomAssetSrc(roomId)}
                x={20} y={-46} width={960} height={720}
                onError={() => setRoomSkinAvailable((prev) => ({ ...prev, [roomId]: false }))}
              />
            ) : <RoomBackdropSvg roomId={roomId} />}
            {decorateOpen && (
              <g className="edit-floor">
                <polygon points={isoTilePoints(0, 0, ROOM_GRID_SIZE, ROOM_GRID_SIZE)}
                  fill={roomId === "study_room" ? "#d9ae86" : "#f7dcb3"} />
                <path className="floor-lines" d={Array.from({ length: ROOM_GRID_SIZE - 1 }, (_, i) => {
                  const n = i + 1;
                  return `M${isoPt(n, 0)}L${isoPt(n, ROOM_GRID_SIZE)}M${isoPt(0, n)}L${isoPt(ROOM_GRID_SIZE, n)}`;
                }).join(" ")} />
                {Array.from({ length: ROOM_GRID_SIZE ** 2 }, (_, idx) => {
                  const x = idx % ROOM_GRID_SIZE, y = Math.floor(idx / ROOM_GRID_SIZE);
                  return (
                    <polygon key={idx} points={isoTilePoints(x, y)} data-tile={`${x},${y}`}
                      className={floorTarget ? "iso-tile interactive" : "iso-tile"}
                      role={floorTarget ? "button" : undefined}
                      aria-label={`${x + 1}열 ${y + 1}행`}
                      tabIndex={floorTarget && !checkDrop(x, y) ? 0 : -1}
                      onPointerEnter={() => { if (floorTarget && !drag.current) setCandidate({ x, y }); }}
                      onPointerLeave={() => { if (!drag.current) setCandidate(null); }}
                      onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setCandidate({ x, y }); }}
                      onBlur={() => setCandidate(null)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          handleTileClick(x, y);
                        }
                      }}
                      onClick={() => handleTileClick(x, y)} />
                  );
                })}
                {moving && <polygon className="floor-mark origin"
                  points={isoTilePoints(moving.x, moving.y, moving.w, moving.h)} />}
                {candidate && floorTarget && (
                  <polygon className={`floor-mark ${hoverIssue ? "blocked" : "available"}`}
                    points={isoTilePoints(
                      Math.max(0, Math.min(ROOM_GRID_SIZE - floorTarget.w, candidate.x)),
                      Math.max(0, Math.min(ROOM_GRID_SIZE - floorTarget.h, candidate.y)),
                      floorTarget.w, floorTarget.h)} />
                )}
              </g>
            )}
          </svg>

          {/* Layer 2: Floor Furniture & Props in Isometric Depth Order */}
          {floorPlacements.map((p, idx) => {
            const spec = ITEM_SPECS[p.itemId] ?? {
              id: p.itemId,
              name: p.itemId,
              w: p.w,
              h: p.h,
              layer: 2 as PlacementLayer,
              category: "prop" as RoomItemCategory,
            };
            const pos = movePreview(p);
            const [cx, cy] = isoPt(pos.x + p.w / 2, pos.y + p.h / 2);
            const box = visualBoxSize(spec);
            const sprite = roomSprite(p.itemId, p.rotation, p.state);
            const isShelf = isBookshelfItem(p.itemId);
            const isSelected = decorateOpen && selectedPlacementId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={decorateOpen ? isSelected : undefined}
                className={`iso-object floor-object ${isShelf ? "bookshelf-hotspot" : ""} ${isSelected ? "selected-obj" : ""}`}
                style={{
                  left: `${(cx / STAGE_W) * 100}%`,
                  top: `${((cy + (p.w + p.h) * ISO_TH / 2) / STAGE_H) * 100}%`,
                  width: `${box.wPct}%`,
                  height: `${box.hPct}%`,
                  zIndex: isSelected ? 42 : 10 + idx,
                }}
                aria-label={
                  isShelf && !decorateOpen
                    ? `${spec.name} (클릭해 6×5 책장 열기)`
                    : `${spec.name}${decorateOpen ? " 선택" : ""}`
                }
                {...interaction(p)}
              >
                <span className="iso-object-visual" style={{ transform: sprite.transform, filter: sprite.filter }}>
                  <V2AssetImage src={sprite.src} alt={spec.name} fallbackHint={p.itemId} />
                </span>
                {isShelf && !decorateOpen && (
                  <span className="iso-object-tag">
                    {`책장 (${account.booksCount}권)`}
                  </span>
                )}
              </button>
            );
          })}

          {/* Layer 3: Tabletop Props anchored on Host Furniture Slots */}
          {tabletopPlacements.map((p, idx) => {
            const parent = p.hostPlacementId ? placementById.get(p.hostPlacementId) : undefined;
            const host = parent && movePreview(parent);
            const [cx, cy] = host
              ? isoPt(host.x + host.w / 2, host.y + host.h / 2)
              : isoPt(p.x + 0.5, p.y + 0.5);
            const offset = slotOffsetPercent(p.slotId ?? "center-l", host);
            const spec = ITEM_SPECS[p.itemId] ?? {
              id: p.itemId,
              name: p.itemId,
              w: 1,
              h: 1,
              layer: 3 as PlacementLayer,
              category: "prop" as RoomItemCategory,
            };
            const box = visualBoxSize(spec);
            const sprite = roomSprite(p.itemId, (p.rotation ?? 0) + (host?.rotation ?? 0), p.state);
            const hint =
              p.itemId === "kit_toggle_lamp" || p.itemId === "kit-lamp"
                ? `lamp:${p.state === "on" ? "on" : "off"}`
                : p.itemId;
            return (
              <button
                key={p.id}
                type="button"
                className={`iso-object tabletop-object ${p.itemId === "kit_toggle_lamp" || p.itemId === "kit-lamp" ? "lamp" : ""} ${decorateOpen && selectedPlacementId === p.id ? "selected-obj" : ""}`}
                style={{
                  left: `${(cx / STAGE_W) * 100 + offset.dx}%`,
                  top: `${(cy / STAGE_H) * 100 + offset.dy}%`,
                  width: `${box.wPct}%`,
                  height: `${box.hPct}%`,
                  zIndex: 45 + idx,
                }}
                aria-label={
                  p.itemId === "kit_toggle_lamp" && !decorateOpen
                    ? `${spec.name} (${p.state === "on" ? "켜짐" : "꺼짐"} · 클릭해 전환)`
                    : spec.name
                }
                {...interaction(p)}
              >
                <span className="iso-object-visual" style={{ transform: sprite.transform, filter: sprite.filter }}>
                  <V2AssetImage src={sprite.src} alt={spec.name} fallbackHint={hint} />
                </span>
              </button>
            );
          })}

          {/* Layer 3 Interactive Tabletop Slot Targets while placing a tabletop prop */}
          {decorateOpen &&
            isPlacingTabletop &&
            floorPlacements.flatMap((host) => {
              const slots = TABLETOP_HOST_SLOTS[host.itemId] ?? [];
              if (!slots.length) return [];
              const [cx, cy] = isoPt(host.x + host.w / 2, host.y + host.h / 2);
              return slots.map((slot) => {
                const occupied = tabletopPlacements.some(
                  (tp) => tp.hostPlacementId === host.id && tp.slotId === slot.id,
                );
                const compatible = !placingTabletopSize || slot.size === placingTabletopSize;
                const open = !occupied && compatible;
                const offset = slotOffsetPercent(slot.id, host);
                const slotLabel = `${slot.label} · ${open ? "배치" : occupied ? "사용 중" : "크기 불일치"}`;
                return (
                  <button
                    key={`${host.id}:${slot.id}`}
                    type="button"
                    disabled={!open || savingLayout}
                    aria-label={slotLabel}
                    title={slotLabel}
                    className={`iso-slot-target ${open ? "open" : "blocked"}`}
                    style={{
                      left: `${(cx / STAGE_W) * 100 + offset.dx}%`,
                      top: `${(cy / STAGE_H) * 100 + offset.dy}%`,
                    }}
                    onClick={() => handlePlaceOnTabletopSlot(host, slot.id)}
                  >
                    {open ? "+" : occupied ? "●" : "×"}
                  </button>
                );
              });
            })}

          {/* Layer 2: Avatar Character (Declarative public/quest/v2/avatars/ path) */}
          <button
            type="button"
            className="iso-character"
            data-cell={active ? [active.x,active.y].join(",") : undefined}
            style={{
              left: `${(avatarCoords[0] / STAGE_W) * 100}%`,
              top: `${(avatarCoords[1] / STAGE_H) * 100}%`,
              zIndex: 55,
            }}
            aria-label={`${account.displayName} 아바타`}
            onClick={() => {
              if (!preview && canAdoptInitialPet) {
                setPetModalOpen(true);
              }
            }}
          >
            <span className="iso-character-canvas">
              <V2AssetImage
                src={avatarAssetSrc(account.avatarStyle)}
                alt={`${account.displayName} 아바타`}
                fallbackHint={account.avatarStyle === "short" ? "avatar-short" : "avatar-bob"}
              />
            </span>
            <span className="iso-character-name">{account.displayName}</span>
          </button>

          {/* Layer 2: Adopted Pet (in MY ROOM) or Reading King Owl (in Study Room) — 512×512 R5 Common Canvas */}
          {roomId === "my_room" && adoptedVariant && account.petName && (
            <div
              className="iso-character"
              style={{
                left: `${(petCoords[0] / STAGE_W) * 100}%`,
                top: `${(petCoords[1] / STAGE_H) * 100}%`,
                zIndex: 58,
                cursor: "default",
              }}
              aria-label={`입양한 반려동물 ${account.petName} (${petLevelLabel})`}
            >
              <span className="iso-character-canvas">
                <img
                  src={petAssetSrc(adoptedVariant, account.petLevel)}
                  alt={`${adoptedVariantLabel} ${account.petName} (${petLevelLabel})`}
                  className="pet-sprite-img"
                />
              </span>
              <span className="iso-character-name">
                {account.petName} · {petLevelLabel}
              </span>
            </div>
          )}

          {roomId === "study_room" && account.owlName && (
            <div
              className="iso-character"
              style={{
                left: `${(petCoords[0] / STAGE_W) * 100}%`,
                top: `${(petCoords[1] / STAGE_H) * 100}%`,
                zIndex: 58,
                cursor: "default",
              }}
              aria-label={`독서왕 부엉이 ${account.owlName} (${petLevelLabel})`}
            >
              <span className="iso-character-canvas">
                <img
                  src={petAssetSrc("owl", account.petLevel)}
                  alt={`독서왕 부엉이 ${account.owlName} (${petLevelLabel})`}
                  className="pet-sprite-img"
                />
              </span>
              <span className="iso-character-name">
                {account.owlName} · {petLevelLabel}
              </span>
            </div>
          )}

        </div>
        {decorateOpen && (
          <div className="room-editor">
            <div className="edit-summary" role="status">
              <strong>{selectedPlacement ? ITEM_SPECS[selectedPlacement.itemId]?.name ?? selectedPlacement.itemId
                : placingSpec?.name ?? "가구 선택"}</strong>
              <span className={hoverIssue || (!candidate && error) ? "edit-warning" : ""}>
                {hoverIssue || (!candidate && (error || notice)) || (isPlacingTabletop
                  ? "빈 상판 슬롯을 눌러 옮기세요."
                  : candidate && floorTarget ? "초록색 칸에 놓을 수 있어요."
                  : moving ? "드래그하거나 빈 칸을 눌러 이동하세요."
                  : placingFloor ? "빈 칸을 눌러 배치하세요."
                  : "가구를 누르면 회전할 수 있어요. 바로 드래그해도 돼요.")}
              </span>
            </div>
            <div className="edit-tools">
              <button type="button" className="secondary" disabled={!selectedPlacement || savingLayout || readOnly}
                onClick={() => {
                  if (!selectedPlacement) return;
                  const result = rotatePlacement(placements, selectedPlacement);
                  setError(result.error ?? "");
                  setNotice("");
                  setCandidate(null);
                  if (!result.error) setDraftPlacements(result.placements);
                }}><RotateCw size={15} aria-hidden />90° 회전</button>
              <button type="button" className="secondary"
                disabled={!selectedPlacement || !isItemStorable(selectedPlacement.itemId) || selectedPlacement.locked || savingLayout || readOnly}
                title={selectedPlacement && isBookshelfItem(selectedPlacement.itemId) ? SHELF_LOCK_MESSAGE : "보관함에 넣기"}
                onClick={() => selectedPlacement && handleStorePlacement(selectedPlacement)}>숨기기</button>
              <button type="button" className="secondary" disabled={!selectedPlacement && !placingSpec}
                onClick={clearSelection}>선택 해제</button>
            </div>
            <div className="edit-save">
              <button type="button" className="secondary" disabled={!draftPlacements || savingLayout}
                onClick={() => { clearSelection(); setDraftPlacements(null); }}>되돌리기</button>
              <button type="button" className="primary yellow" disabled={!draftPlacements || savingLayout || readOnly}
                onClick={() => void handleSaveLayout()}>{savingLayout ? "저장 중…" : "저장"}</button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Action Dock (ART_DIRECTION_V2.md §2.2) */}
      <div className="myroom-dock" role="toolbar" aria-label="작업실 주요 기능">
        <button
          type="button"
          className="dock-btn"
          aria-pressed={decorateOpen}
          disabled={readOnly}
          onClick={() => {
            if (decorateOpen && draftPlacements) {
              setError("배치를 저장하거나 되돌린 뒤 닫아 주세요.");
              return;
            }
            clearSelection();
            setDecorateOpen((v) => !v);
          }}
        >
          <Paintbrush size={16} aria-hidden />
          {decorateOpen ? "꾸미기 닫기" : "꾸미기"}
        </button>
        <button
          type="button"
          className="dock-btn"
          onClick={() => setBookshelfModalOpen(true)}
        >
          <BookOpen size={16} aria-hidden />
          책장 보기 ({account.booksCount}권)
        </button>
        <button
          type="button"
          className="dock-btn"
          disabled={preview && canAdoptInitialPet}
          onClick={() => {
            setPetSpecies(account.petSpecies ?? "cat");
            setPetVariant(
              resolvePetVariant(account.petSpecies, account.petVariant) ??
                defaultVariantForSpecies("cat"),
            );
            setPetStep2(false);
            setPetPledged(false);
            setPetModalOpen(true);
          }}
        >
          <PawPrint size={16} aria-hidden />
          아바타 · 반려동물
        </button>
        <button type="button" className="dock-btn accent" onClick={onOpenShop}>
          <ShoppingBag size={16} aria-hidden />
          SHOP
        </button>
      </div>

      {/* Bottom-Sheet Decorate Drawer (ART_DIRECTION_V2.md §2.3) */}
      {decorateOpen && (
        <div className="decorate-sheet" role="region" aria-label="꾸미기 보관함 서랍">
          <div className="decorate-sheet-head">
            <div className="decorate-tabs" role="tablist" aria-label="보관함 카테고리">
              {(
                [
                  ["all", "전체"],
                  ["furniture", "가구"],
                  ["prop", "소품"],
                  ["kit", "독서왕 키트"],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  role="tab"
                  aria-pressed={drawerTab === tabKey}
                  onClick={() => setDrawerTab(tabKey)}
                >
                  {label}
                </button>
              ))}
            </div>
            {roomId === "my_room" && (
              <button type="button" className="secondary" disabled={savingLayout || readOnly}
                onClick={() => {
                  setPlacingItemId(null);
                  setSelectedPlacementId(null);
                  setDraftPlacements(defaultRoomPlacements(placements));
                  setError("");
                  setNotice("기본 배치로 돌리고 추가 가구와 소품은 보관함에 넣었어요. 저장 전에 되돌릴 수 있어요.");
                }}>
                기본 배치로 초기화
              </button>
            )}
            {placingSpec && (
              <span style={{ fontSize: 12, fontWeight: 700, color: "#4a3528" }}>
                <strong>{placingSpec.name}</strong>{" "}
                {placingSpec.layer === 3
                  ? "탁상 초록 슬롯을 눌러 배치하세요."
                  : "빈 칸을 눌러 배치하세요."}
                <button
                  type="button"
                  className="secondary"
                  style={{ marginLeft: 8, minHeight: 30, padding: "4px 10px", fontSize: 12 }}
                  onClick={() => setPlacingItemId(null)}
                >
                  취소
                </button>
              </span>
            )}
          </div>

          {filteredDrawerItems.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: "#7a6355" }}>
              이 분류에 보유한 아이템이 없어요. SHOP에서 가구·소품을 구매하거나 서재 개방으로 독서왕 키트를 모아 보세요.
            </p>
          ) : (
            <div className="decorate-grid">
              {filteredDrawerItems.map(({ itemId, spec, placed }) => {
                const active = placingItemId === itemId || placed?.id === selectedPlacementId;
                const locked = isBookshelfItem(itemId);
                const replace = moving && !placed && !moving.locked && isItemStorable(moving.itemId)
                  && spec.layer === 2 && spec.category !== "prop";
                const src = itemAssetSrc(itemId, "off");
                return (
                  <button
                    key={itemId}
                    type="button"
                    className="drawer-item-card"
                    aria-pressed={active}
                    disabled={savingLayout || readOnly}
                    onClick={() => {
                      setError("");
                      setNotice("");
                      if (placed) return handleObjectClick(placed);
                      if (replace && moving) {
                        return addFloorItem(spec, moving.x, moving.y, withoutFurniture(placements, moving.id));
                      }
                      setSelectedPlacementId(null);
                      setPlacingItemId(active ? null : itemId);
                    }}
                  >
                    <span className="drawer-item-thumb">
                      <V2AssetImage src={src} alt={spec.name} fallbackHint={itemId} />
                    </span>
                    <strong style={{ fontSize: 13 }}>{spec.name}</strong>
                    <span className="drawer-item-meta">
                      {locked ? "이동 · 회전"
                        : replace ? "이 가구로 교체"
                        : placed ? "배치 중 · 선택"
                        : spec.layer === 3
                          ? "탁상 슬롯 배치"
                          : `바닥 ${spec.w}×${spec.h}`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Separated 6×5 Bookshelf Modal (ART_DIRECTION_V2.md §2.2) */}
      {bookshelfModalOpen && (
        <Modal
          title={
            roomId === "study_room"
              ? `나만의 서재 · ${page}번 서가`
              : `5단 원목 책장 · #${page} (${(page - 1) * shelfCapacity + 1}~${page * shelfCapacity}권)`
          }
          busy={false}
          close={() => setBookshelfModalOpen(false)}
        >
          <div className="bookshelf-modal-body">
            {roomId === "study_room" && last > first && (
              <div className="bookshelf-toolbar">
                <button type="button" className="secondary" disabled={page <= first}
                  onClick={() => setStudyPage(page - 1)}>이전 서가</button>
                <span aria-live="polite">{page}번 서가 · 총 {last}개</span>
                <button type="button" className="secondary" disabled={page >= last}
                  onClick={() => setStudyPage(page + 1)}>다음 서가</button>
              </div>
            )}
            {roomId === "my_room" && last === 2 && (
              <div className="bookshelf-toolbar">
                <span style={{ fontSize: 12, color: "#7a6355" }}>
                  {account.secondShelfMode === "paged"
                    ? "방 바닥 여유 공간 부족 → 서가 넘기기로 자동 전환됨"
                    : "2번째 책장 해금됨"}
                </span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="secondary"
                    aria-pressed={shelfPage === 1}
                    onClick={() => setShelfPage(1)}
                  >
                    1번 서가
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    aria-pressed={shelfPage === 2}
                    onClick={() => setShelfPage(2)}
                  >
                    2번 서가
                  </button>
                </div>
              </div>
            )}

            <div
              className="bookshelf-grid"
              aria-label={`${page}번 서가 (${shelfSlots.length}칸)`}
            >
              {shelfSlots.map((book, idx) =>
                book ? (
                  <button
                    key={`${book.contentKind}:${book.contentKey}`}
                    type="button"
                    className={`book-slot ${book.substituteCover ? "substitute" : ""}`}
                    style={{
                      backgroundColor: book.coverColor,
                      backgroundImage: `url(${bookCoverAssetSrc()})`,
                      backgroundBlendMode: "multiply",
                      backgroundSize: "100% 100%",
                      color: BOOK_COVER_INK,
                    }}
                    onClick={() => setSelectedOrder(book.bookOrder)}
                  >
                    <span>{book.title}</span>
                    <small style={{ fontSize: 10, opacity: 0.72 }}>
                      {book.substituteCover ? "대체 표지" : `#${book.bookOrder}`}
                    </small>
                  </button>
                ) : (
                  <div key={`empty-${idx}`} className="book-slot empty" aria-label={`빈 칸 ${idx + 1}`}>
                    {idx + 1}
                  </div>
                ),
              )}
            </div>
            <p style={{ margin: 0, fontSize: 12, color: "#7a6355" }}>
              5대 대표 분류 배경색과 진한 잉크색(#25243A) 제목이 표시됩니다. 책을 누르면 내가 따라 쓴 핵심 문장을 확인할 수 있어요.
            </p>
          </div>
        </Modal>
      )}

      {/* Book Detail / Substitute Cover Modal */}
      {selectedBook && (
        <Modal title={selectedBook.title} busy={false} close={() => setSelectedOrder(null)}>
          <div style={{ display: "grid", gap: 12 }}>
            <div
              style={{
                padding: 16,
                borderRadius: 14,
                border: "2px solid #4a3528",
                backgroundColor: selectedBook.coverColor,
                color: BOOK_COVER_INK,
              }}
            >
              <strong>{selectedBook.title}</strong>
              <p style={{ margin: "6px 0 0", fontSize: 12 }}>
                {selectedBook.contentKind === "guide" ? "학습자료" : "용어집"}
                {" · 분류: "}
                {selectedBook.categoryLabel} · {selectedBook.shelfNumber}
                {"번 책장 "}
                {selectedBook.slotIndex}번 칸
              </p>
            </div>
            <p style={{ margin: 0, fontSize: 13 }}>획득일: {selectedBook.acquiredAt.slice(0, 10)}</p>
            {!selectedBook.substituteCover && selectedBook.copiedSentence && (
              <blockquote style={{ margin: 0, padding: "10px 12px", background: "#fbf7f0", borderRadius: 12, border: "1.5px solid #d8c7b4" }}>
                내가 따라 쓴 핵심 문장: “{selectedBook.copiedSentence}”
              </blockquote>
            )}
            {selectedBook.substituteCover ? (
              <p className="room-notice" role="status">
                이 자료는 비공개 전환 또는 수료 후 열람 기간 종료로 원문 접근이 제한되어 대체 표지로 표시됩니다. 소장 기록과 누적 권수는 영구 보존됩니다.
              </p>
            ) : library?.items.has(publicationKey(selectedBook)) && onReview ? (
              <button
                type="button"
                className="dock-btn accent"
                onClick={() => onReview(publicationKey(selectedBook))}
              >
                원문 복습하기
              </button>
            ) : (
              <p style={{ margin: 0, fontSize: 13, color: "#7a6355" }}>
                CLASS 모드에서 언제든 원문을 자유롭게 복습할 수 있어요.
              </p>
            )}
          </div>
        </Modal>
      )}

      {/* Avatar & Immutable Pet Adoption / Companion Info Modal */}
      {petModalOpen && (
        <Modal
          title={
            !canAdoptInitialPet
              ? "나의 아바타 · 반려동물"
              : petStep2
                ? "반려동물 입양 최종 확인"
                : "아바타 · 반려동물 입양"
          }
          busy={false}
          close={() => {
            setPetModalOpen(false);
            setPetStep2(false);
          }}
        >
          {!canAdoptInitialPet ? (
            <div style={{ display: "grid", gap: 14 }}>
              {adoptedVariant && account.petName && (
                <div className="pet-pledge-preview">
                  <div className="pet-sprite-frame large">
                    <img
                      src={petAssetSrc(adoptedVariant, account.petLevel)}
                      alt={`${adoptedVariantLabel} ${account.petName}`}
                      className="pet-sprite-img"
                    />
                  </div>
                  <div style={{ display: "grid", gap: 4, fontSize: 13 }}>
                    <strong>
                      {account.petName} ({adoptedVariantLabel})
                    </strong>
                    <span className="hud-chip-badge" style={{ width: "fit-content" }}>
                      {petLevelLabel}
                    </span>
                    <span style={{ color: "#7a6355" }}>
                      평생 가족으로 함께하는 중이에요 (변경 불가).
                    </span>
                  </div>
                </div>
              )}
              {account.owlName && (
                <div className="pet-pledge-preview">
                  <div className="pet-sprite-frame large">
                    <img
                      src={petAssetSrc("owl", account.petLevel)}
                      alt={`독서왕 부엉이 ${account.owlName}`}
                      className="pet-sprite-img"
                    />
                  </div>
                  <div style={{ display: "grid", gap: 4, fontSize: 13 }}>
                    <strong>{account.owlName} (독서왕 부엉이)</strong>
                    <span style={{ color: "#7a6355" }}>나만의 서재에 함께 머물고 있어요.</span>
                  </div>
                </div>
              )}
            </div>
          ) : !petStep2 ? (
            <div style={{ display: "grid", gap: 14 }}>
              <div>
                <strong style={{ fontSize: 13 }}>1. 기본 아바타 선택</strong>
                <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
                  {(["bob", "short"] as const).map((style) => (
                    <button
                      key={style}
                      type="button"
                      className="pet-option"
                      aria-pressed={avatarStyle === style}
                      onClick={() => setAvatarStyle(style)}
                    >
                      <div className="pet-sprite-frame">
                        <V2AssetImage
                          src={avatarAssetSrc(style)}
                          alt={style === "bob" ? "기본 아바타 (단발)" : "기본 아바타 (숏컷)"}
                          fallbackHint={style === "short" ? "avatar-short" : "avatar-bob"}
                        />
                      </div>
                      <span>{style === "bob" ? "단발" : "숏컷"}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <strong style={{ fontSize: 13 }}>2. 반려동물 6종 중 1마리 선택 (Lv.1 아기)</strong>
                <div className="pet-grid" style={{ marginTop: 8 }}>
                  {PET_CATALOG.map((pet) => {
                    const previewVariant =
                      petSpecies === pet.species ? petVariant : defaultVariantForSpecies(pet.species);
                    return (
                      <button
                        key={pet.species}
                        type="button"
                        className="pet-option"
                        aria-pressed={petSpecies === pet.species}
                        onClick={() => {
                          setPetSpecies(pet.species);
                          setPetVariant(defaultVariantForSpecies(pet.species));
                        }}
                      >
                        <div className="pet-sprite-frame">
                          <img
                            src={petAssetSrc(previewVariant, 1)}
                            alt={`${pet.label} (Lv.1 아기)`}
                            className="pet-sprite-img"
                          />
                        </div>
                        <strong>{pet.label}</strong>
                        <small>{pet.group}</small>
                      </button>
                    );
                  })}
                </div>
              </div>
              {currentSpeciesVariants.length > 1 && (
                <div>
                  <strong style={{ fontSize: 13 }}>
                    3. {PET_CATALOG.find((p) => p.species === petSpecies)?.label} 세부 외형 선택 (
                    {currentSpeciesVariants.length}종)
                  </strong>
                  <div className="pet-variant-grid" style={{ marginTop: 8 }}>
                    {currentSpeciesVariants.map((variant) => (
                      <button
                        key={variant.id}
                        type="button"
                        className="pet-option"
                        aria-pressed={petVariant === variant.id}
                        onClick={() => setPetVariant(variant.id)}
                      >
                        <div className="pet-sprite-frame">
                          <img
                            src={petAssetSrc(variant.id, 1)}
                            alt={`${variant.label} (Lv.1 아기)`}
                            className="pet-sprite-img"
                          />
                        </div>
                        <strong>{variant.label}</strong>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
                반려동물 이름 (1~20자)
                <input
                  type="text"
                  maxLength={20}
                  value={petName}
                  placeholder="예) 모찌"
                  onChange={(e) => setPetName(e.target.value)}
                />
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "space-between" }}>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => void handleConfirmPet(true)}
                >
                  지금은 입양하지 않기
                </button>
                <button
                  type="button"
                  className="primary yellow"
                  disabled={!petName.trim()}
                  onClick={() => {
                    setPetPledged(false);
                    setPetStep2(true);
                  }}
                >
                  입양 서약 확인으로
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 14 }}>
              <div className="pet-pledge-preview">
                <div className="pet-sprite-frame large">
                  <img
                    src={petAssetSrc(petVariant, 1)}
                    alt={`${petVariantLabel(petSpecies, petVariant)} ${petName.trim()}`}
                    className="pet-sprite-img"
                  />
                </div>
                <div style={{ display: "grid", gap: 4, fontSize: 13 }}>
                  <strong>
                    {petName.trim()} ({petVariantLabel(petSpecies, petVariant)})
                  </strong>
                  <span style={{ color: "#7a6355" }}>Lv.1 아기로 내 작업실에 함께 입주합니다.</span>
                </div>
              </div>
              <p className="room-notice">{petPledgeMessage(petName)}</p>
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={petPledged}
                  onChange={(e) => setPetPledged(e.target.checked)}
                />
                <span>{PET_PLEDGE_CHECKBOX}</span>
              </label>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <button type="button" className="secondary" onClick={() => setPetStep2(false)}>
                  이전으로
                </button>
                <button
                  type="button"
                  className="primary yellow"
                  disabled={!petPledged}
                  onClick={() => void handleConfirmPet(false)}
                >
                  평생 가족으로 입양 확정
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* Reading King Owl 2nd Pet Adoption Modal */}
      {owlModalOpen && (
        <Modal title="독서왕 부엉이 입양 (둘째 추가)" busy={false} close={() => setOwlModalOpen(false)}>
          <div style={{ display: "grid", gap: 14 }}>
            <div className="pet-pledge-preview">
              <div className="pet-sprite-frame large">
                <img
                  src={petAssetSrc("owl", account.petLevel)}
                  alt={`독서왕 부엉이 (${petLevelLabel})`}
                  className="pet-sprite-img"
                />
              </div>
              <p style={{ margin: 0, fontSize: 13 }}>
                누적 독서 보상이에요! 기존 반려동물을 교체하지 않고 <strong>둘째</strong>로 입양하며,
                기본 배치 공간은 <strong>나만의 서재</strong>입니다.
              </p>
            </div>
            <label style={{ display: "grid", gap: 6, fontSize: 13 }}>
              부엉이 이름 (1~20자)
              <input
                type="text"
                maxLength={20}
                value={owlName}
                placeholder="예) 호두"
                onChange={(e) => setOwlName(e.target.value)}
              />
            </label>
            {owlName.trim() && <p className="room-notice">{petPledgeMessage(owlName)}</p>}
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
              <input
                type="checkbox"
                checked={owlPledged}
                onChange={(e) => setOwlPledged(e.target.checked)}
              />
              <span>{PET_PLEDGE_CHECKBOX}</span>
            </label>
            <div style={{ display: "flex", gap: 8, justifyContent: "space-between" }}>
              <button
                type="button"
                className="secondary"
                onClick={() => setOwlModalOpen(false)}
              >
                나중에 입양하기
              </button>
              <button
                type="button"
                className="primary yellow"
                disabled={!owlName.trim() || !owlPledged}
                onClick={() => void handleConfirmOwl()}
              >
                부엉이 입양 확정
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
