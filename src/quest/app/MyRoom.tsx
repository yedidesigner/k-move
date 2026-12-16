import { useMemo, useState } from "react";
import { Modal } from "./panels";
import { BasicAvatar } from "./BasicAvatar";
import { useQuestV1 } from "../lib/quest-provider";
import {
  BOOK_COVER_INK,
  PET_CATALOG,
  PET_PLEDGE_CHECKBOX,
  PHASE1_ROOM_PROPS,
  READING_KING_KIT_ITEMS,
  ROOM_GRID_SIZE,
  canPlaceRect,
  petPledgeMessage,
  resolveBookCoverView,
  type OwnedBook,
  type PetSpecies,
  type Placement,
  type RoomId,
} from "../lib/engine";
import {
  PET_LEVEL_LABELS,
  PET_VARIANTS_BY_SPECIES,
  defaultVariantForSpecies,
  petAssetSrc,
  petVariantLabel,
  resolvePetVariant,
  type PetVariant,
} from "../lib/v2-assets";
import myRoomCSS from "./my-room.css?inline";

const ITEM_LABELS: Record<string, { name: string; tag: string; w: number; h: number }> = {
  base_bookshelf: { name: "기본 5단 책장", tag: "SHELF #1", w: 2, h: 1 },
  second_bookshelf: { name: "2번째 책장", tag: "SHELF #2", w: 2, h: 1 },
  third_bookshelf: { name: "3번째 서재 책장", tag: "SHELF #3", w: 2, h: 1 },
  portfolio_100_trophy: { name: "포트폴리오 100% 트로피", tag: "LIMITED · 100%", w: 1, h: 1 },
  ...Object.fromEntries(
    PHASE1_ROOM_PROPS.map((p) => [p.id, { name: p.name, tag: p.placeholderTag, w: p.w, h: p.h }]),
  ),
  ...Object.fromEntries(
    READING_KING_KIT_ITEMS.map((k) => [k.id, { name: k.name, tag: k.placeholderTag, w: k.w, h: k.h }]),
  ),
};

export function MyRoom({
  preview,
  onOpenShop,
}: {
  preview: boolean;
  onOpenShop: () => void;
}) {
  const quest = useQuestV1();
  const [roomId, setRoomId] = useState<RoomId>("my_room");
  const [shelfPage, setShelfPage] = useState<1 | 2>(1);
  const [zoomBookshelf, setZoomBookshelf] = useState(false);
  const [selectedBook, setSelectedBook] = useState<
    (OwnedBook & { categoryLabel: string; coverColor: string; inkColor: string; substituteCover: boolean }) | null
  >(null);

  // Pet adoption flow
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

  // Room placement editor
  const [placingItemId, setPlacingItemId] = useState<string | null>(null);
  const [draftPlacements, setDraftPlacements] = useState<Placement[] | null>(null);
  const [savingLayout, setSavingLayout] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const account = quest?.account;
  const settings = quest?.settings;
  const contentMeta = quest?.contentMeta ?? {};
  const shelfCapacity = settings ? settings.bookshelf_cols * settings.bookshelf_rows : 30;
  const currentRoomLayout = account?.layouts[roomId];
  const placements = draftPlacements ?? currentRoomLayout?.placements ?? [];

  const resolvedBooks = useMemo(() => {
    if (!account || !settings) return [];
    const nowMs = Date.now();
    return account.books.map((book) =>
      resolveBookCoverView(book, {
        metaOverride: contentMeta[`${book.contentKind}:${book.contentKey}`],
        hasActiveEnrollment: true,
        graceDays: settings.graduation_grace_days,
        nowMs,
      }),
    );
  }, [account, settings, contentMeta]);

  if (!quest || !account || !settings) {
    return (
      <section className="wrap myroom-wrap">
        <p>개인 작업실 정보를 불러오는 중이에요…</p>
      </section>
    );
  }

  const targetShelfNumber = roomId === "study_room" ? 3 : shelfPage;
  const shelfBooks = resolvedBooks.filter((b) => b.shelfNumber === targetShelfNumber);
  const shelfSlots = Array.from({ length: shelfCapacity }, (_, idx) => {
    const slotNo = idx + 1;
    return shelfBooks.find((b) => b.slotIndex === slotNo) ?? null;
  });

  const studyUnlocked = Boolean(account.studyRoomUnlockedAt);
  const hasOwlVoucher = Boolean(account.owlVoucherGrantedAt && !account.owlAdoptedAt);
  const canAdoptInitialPet = !account.petAdoptedAt;
  const placeableInventory = account.inventory.filter(
    (item) =>
      !item.itemId.endsWith("_bookshelf") &&
      !placements.some((p) => p.itemId === item.itemId),
  );

  function findPlacementAt(x: number, y: number): Placement | undefined {
    return placements.find(
      (p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h,
    );
  }

  function handleCellClick(x: number, y: number) {
    setError("");
    setNotice("");
    const existing = findPlacementAt(x, y);
    if (!placingItemId) {
      if (existing?.itemId === "kit_toggle_lamp") {
        // On/Off toggle for Reading King Kit stand
        const next = placements.map((p) =>
          p.id === existing.id ? { ...p, state: (p.state === "on" ? "off" : "on") as "on" | "off" } : p,
        );
        setDraftPlacements(next);
        setNotice(`독서왕 스탠드 전원을 ${existing.state === "on" ? "껐어요" : "켰어요"}. 저장을 눌러 반영하세요.`);
      } else if (existing?.locked) {
        setNotice("기본 책장은 삭제·보관·숨기기·완전 가리기를 할 수 없어요.");
      }
      return;
    }
    const spec = ITEM_LABELS[placingItemId] ?? { name: placingItemId, tag: "ITEM", w: 1, h: 1 };
    if (!canPlaceRect(placements, { x, y, w: spec.w, h: spec.h })) {
      setError("해당 칸은 다른 가구나 기본 책장과 겹쳐 배치할 수 없어요.");
      return;
    }
    const next: Placement[] = [
      ...placements,
      {
        id: `${placingItemId}-${Date.now()}`,
        itemId: placingItemId,
        x,
        y,
        w: spec.w,
        h: spec.h,
      },
    ];
    setDraftPlacements(next);
    setPlacingItemId(null);
    setNotice(`${spec.name}을(를) 임시 배치했어요. [배치 저장]을 눌러 확정해 주세요.`);
  }

  async function handleSaveLayout() {
    if (!draftPlacements || savingLayout || preview) return;
    setSavingLayout(true);
    setError("");
    setNotice("");
    try {
      const res = await quest.saveLayout(roomId, draftPlacements);
      if (!res.ok) {
        // Rollback to prior layout on failure (SPEC §4-3)
        setDraftPlacements(null);
        setError(res.error ?? "배치 저장에 실패해 원래 배치로 되돌렸어요.");
      } else {
        setDraftPlacements(null);
        setNotice("방 배치를 저장했어요!");
      }
    } finally {
      setSavingLayout(false);
    }
  }

  async function handleConfirmPet(defer: boolean) {
    setError("");
    setNotice("");
    const res = await quest.adoptPet({
      avatarStyle,
      species: defer ? undefined : petSpecies,
      variant: defer ? undefined : petVariant,
      name: defer ? undefined : petName,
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
    const res = await quest.adoptOwl({ name: owlName, pledged: owlPledged });
    if (!res.ok) {
      setError(res.error ?? "부엉이 입양에 실패했어요.");
      return;
    }
    setOwlModalOpen(false);
    setOwlPledged(false);
    setRoomId("study_room");
    setNotice(`독서왕 부엉이 ${owlName.trim()}(이)가 나만의 서재에 입주했어요!`);
  }

  const adoptedVariant = resolvePetVariant(account.petSpecies, account.petVariant);
  const adoptedVariantLabel = petVariantLabel(account.petSpecies, account.petVariant);
  const currentSpeciesVariants = PET_VARIANTS_BY_SPECIES[petSpecies];
  const petLevelLabel = PET_LEVEL_LABELS[account.petLevel];

  return (
    <section className="wrap myroom-wrap" aria-label="개인 작업실 및 서재">
      <style>{myRoomCSS}</style>
      <div className="myroom-header">
        <div className="myroom-tabs" role="group" aria-label="공간 선택">
          <button
            type="button"
            aria-pressed={roomId === "my_room"}
            onClick={() => {
              setRoomId("my_room");
              setDraftPlacements(null);
              setPlacingItemId(null);
            }}
          >
            내 작업실 (MY ROOM)
          </button>
          <button
            type="button"
            aria-pressed={roomId === "study_room"}
            disabled={!studyUnlocked}
            onClick={() => {
              setRoomId("study_room");
              setDraftPlacements(null);
              setPlacingItemId(null);
            }}
          >
            {studyUnlocked ? "나만의 서재 (해금됨)" : "나만의 서재 (60권 해금)"}
          </button>
        </div>
        <div className="myroom-stats">
          <span>보유 포인트 {account.pointsBalance}P</span>
          <span>누적 도서 {account.booksCount}권</span>
          {account.petName ? (
            <span>
              반려동물 {adoptedVariantLabel} · {account.petName} ({petLevelLabel})
            </span>
          ) : (
            <span>반려동물 미입양</span>
          )}
          {account.owlName && <span>둘째 부엉이 · {account.owlName} (서재)</span>}
        </div>
      </div>

      {notice && (
        <div className="room-notice" role="status">
          {notice}
        </div>
      )}
      {error && (
        <div className="room-error" role="alert">
          {error}
        </div>
      )}

      {hasOwlVoucher && (
        <div className="room-notice" role="status">
          <strong>독서왕 부엉이 입양권 보유 중!</strong> 누적 60권 달성 보상으로 기존 반려동물을 교체하지 않고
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

      <div className="myroom-layout">
        {/* Left: Room Floor & Pet/Avatar Card */}
        <div className="myroom-card">
          <h3>
            <span>
              {roomId === "my_room" ? "내 작업실 바닥 (8×8)" : "나만의 서재 (8×8)"}
            </span>
            <button type="button" className="secondary" onClick={onOpenShop}>
              방 소품 SHOP
            </button>
          </h3>

          <div className="room-companion-bar">
            <div style={{ width: 58, height: 78, flexShrink: 0 }}>
              <BasicAvatar shortHair={account.avatarStyle === "short"} />
            </div>
            <div style={{ flex: 1, minWidth: 160, fontSize: 13 }}>
              <strong>{account.displayName}의 작업실</strong>
              <p style={{ margin: "4px 0 8px", color: "#6b584b" }}>
                {account.petName
                  ? `${account.petName}(${adoptedVariantLabel})와 평생 함께하는 중 (변경 불가)`
                  : "아직 반려동물을 입양하지 않았어요."}
              </p>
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

            {roomId === "my_room" && adoptedVariant && account.petName && (
              <div className="room-companion-card" aria-label={`입양한 반려동물 ${account.petName}`}>
                <div className="pet-sprite-frame">
                  <img
                    src={petAssetSrc(adoptedVariant, account.petLevel)}
                    alt={`${adoptedVariantLabel} ${account.petName} (${petLevelLabel})`}
                    className="pet-sprite-img"
                  />
                </div>
                <div className="room-companion-meta">
                  <strong>{account.petName}</strong>
                  <span>{adoptedVariantLabel}</span>
                  <span className="room-companion-level">{petLevelLabel}</span>
                </div>
              </div>
            )}

            {roomId === "study_room" && account.owlName && (
              <div className="room-companion-card" aria-label={`독서왕 부엉이 ${account.owlName}`}>
                <div className="pet-sprite-frame">
                  <img
                    src={petAssetSrc("owl", account.petLevel)}
                    alt={`독서왕 부엉이 ${account.owlName} (${petLevelLabel})`}
                    className="pet-sprite-img"
                  />
                </div>
                <div className="room-companion-meta">
                  <strong>{account.owlName}</strong>
                  <span>독서왕 부엉이 (서재)</span>
                  <span className="room-companion-level">{petLevelLabel}</span>
                </div>
              </div>
            )}
          </div>

          {placingItemId && (
            <p className="room-notice" role="status">
              <strong>{ITEM_LABELS[placingItemId]?.name}</strong> 배치 중 · 초록 칸(배치 가능)을 클릭하세요. 빨간 칸은 배치 불가입니다.{" "}
              <button type="button" className="secondary" onClick={() => setPlacingItemId(null)}>
                배치 취소
              </button>
            </p>
          )}

          <div className="room-grid-8" role="grid" aria-label="방 배치 그리드">
            {Array.from({ length: ROOM_GRID_SIZE * ROOM_GRID_SIZE }, (_, idx) => {
              const x = idx % ROOM_GRID_SIZE;
              const y = Math.floor(idx / ROOM_GRID_SIZE);
              const existing = findPlacementAt(x, y);
              const placingSpec = placingItemId ? ITEM_LABELS[placingItemId] : null;
              const canDrop =
                placingSpec && canPlaceRect(placements, { x, y, w: placingSpec.w, h: placingSpec.h });
              const cls = [
                "room-cell",
                existing ? "occupied" : "",
                existing?.locked ? "locked" : "",
                placingItemId ? (canDrop ? "valid-drop" : "invalid-drop") : "",
              ]
                .filter(Boolean)
                .join(" ");
              const label = existing
                ? existing.itemId === "kit_toggle_lamp"
                  ? `스탠드(${existing.state === "on" ? "ON" : "OFF"})`
                  : (ITEM_LABELS[existing.itemId]?.tag ?? existing.itemId)
                : "";
              return (
                <button
                  key={`${x}-${y}`}
                  type="button"
                  className={cls}
                  aria-label={`${x + 1}열 ${y + 1}행 ${label || "빈 바닥"}`}
                  onClick={() => handleCellClick(x, y)}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <strong style={{ fontSize: 13 }}>보관함 소품:</strong>
            {placeableInventory.length === 0 ? (
              <span style={{ fontSize: 12, color: "#56617a" }}>배치 대기 중인 소품이 없어요.</span>
            ) : (
              placeableInventory.map((inv) => (
                <button
                  key={inv.itemId}
                  type="button"
                  disabled={preview}
                  className="secondary"
                  onClick={() => setPlacingItemId(inv.itemId)}
                >
                  {ITEM_LABELS[inv.itemId]?.name ?? inv.itemId} 배치
                </button>
              ))
            )}
          </div>

          {draftPlacements && !preview && (
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="primary yellow"
                disabled={savingLayout}
                onClick={() => void handleSaveLayout()}
              >
                {savingLayout ? "저장 중…" : "배치 저장"}
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setDraftPlacements(null);
                  setPlacingItemId(null);
                }}
              >
                원래 배치로 돌아가기
              </button>
            </div>
          )}
        </div>

        {/* Right: 5-tier Bookshelf (6x5 = 30) + Zoom View + Cover Rendering */}
        <div className="myroom-card">
          <h3>
            <span>
              {roomId === "study_room"
                ? "3번째 책장 (61권~ · 나만의 서재)"
                : `책장 #${shelfPage} (${(shelfPage - 1) * shelfCapacity + 1}~${shelfPage * shelfCapacity}권)`}
            </span>
            <button
              type="button"
              className="secondary"
              aria-pressed={zoomBookshelf}
              onClick={() => setZoomBookshelf((v) => !v)}
            >
              {zoomBookshelf ? "기본 보기" : "책장 확대 보기"}
            </button>
          </h3>

          {roomId === "my_room" && account.secondShelfUnlockedAt && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 12, color: "#56617a" }}>
                {account.secondShelfMode === "paged"
                  ? "방 바닥 여유 공간 부족 → 기본 책장에서 서가 넘기기로 자동 전환됨"
                  : "2번째 책장 해금됨"}
              </span>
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
          )}

          <div
            className={`bookshelf-grid ${zoomBookshelf ? "zoom-view" : ""}`}
            aria-label="5단 책장 (가로 6권 × 5단 = 30권)"
          >
            {shelfSlots.map((book, idx) =>
              book ? (
                <button
                  key={`${book.contentKind}:${book.contentKey}`}
                  type="button"
                  className={`book-slot ${book.substituteCover ? "substitute" : ""}`}
                  style={{
                    backgroundColor: book.coverColor,
                    color: BOOK_COVER_INK,
                  }}
                  onClick={() => setSelectedBook(book)}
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
          <p style={{ margin: 0, fontSize: 12, color: "#56617a" }}>
            공통 무지 표지 위에 대표 분류 배경색과 진한 잉크색(#25243A) 제목만 표시됩니다. 모바일 확대 보기에서도 실제 단·칸 위치는 유지돼요.
          </p>
        </div>
      </div>

      {/* Book Detail / Substitute Cover Modal */}
      {selectedBook && (
        <Modal title={selectedBook.title} busy={false} close={() => setSelectedBook(null)}>
          <div style={{ display: "grid", gap: 12 }}>
            <div
              style={{
                padding: 16,
                borderRadius: 12,
                border: "2px solid #3a0f08",
                backgroundColor: selectedBook.coverColor,
                color: BOOK_COVER_INK,
              }}
            >
              <strong>{selectedBook.title}</strong>
              <p style={{ margin: "6px 0 0", fontSize: 12 }}>
                분류: {selectedBook.categoryLabel} · {selectedBook.shelfNumber}번 책장 {selectedBook.slotIndex}번 칸
              </p>
            </div>
            <p style={{ margin: 0, fontSize: 13 }}>
              획득일: {selectedBook.acquiredAt.slice(0, 10)}
            </p>
            {selectedBook.copiedSentence && (
              <blockquote style={{ margin: 0, padding: "10px 12px", background: "#f9e4d3", borderRadius: 8 }}>
                내가 따라 쓴 핵심 문장: “{selectedBook.copiedSentence}”
              </blockquote>
            )}
            {selectedBook.substituteCover ? (
              <p className="room-notice" role="status">
                이 자료는 비공개 전환 또는 수료 후 열람 기간 종료로 원문 접근이 제한되어 대체 표지로 표시됩니다. 소장 기록과 누적 권수는 영구 보존됩니다.
              </p>
            ) : (
              <p style={{ margin: 0, fontSize: 13, color: "#56617a" }}>
                CLASS 모드에서 언제든 원문을 자유롭게 복습할 수 있어요.
              </p>
            )}
          </div>
        </Modal>
      )}

      {/* Initial Avatar & Immutable Pet Adoption 2-Step Modal */}
      {petModalOpen && (
        <Modal
          title={petStep2 ? "반려동물 입양 최종 확인" : "아바타 · 반려동물 입양"}
          busy={false}
          close={() => {
            setPetModalOpen(false);
            setPetStep2(false);
          }}
        >
          {!petStep2 ? (
            <div style={{ display: "grid", gap: 14 }}>
              <div>
                <strong style={{ fontSize: 13 }}>1. 기본 아바타 헤어</strong>
                <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
                  {(["bob", "short"] as const).map((style) => (
                    <button
                      key={style}
                      type="button"
                      className="pet-option"
                      aria-pressed={avatarStyle === style}
                      onClick={() => setAvatarStyle(style)}
                    >
                      <div style={{ width: 44, height: 60, margin: "0 auto" }}>
                        <BasicAvatar shortHair={style === "short"} />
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
                  <span style={{ color: "#6b584b" }}>Lv.1 아기로 내 작업실에 함께 입주합니다.</span>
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
                누적 60권 달성 보상이에요! 기존 반려동물을 교체하지 않고 <strong>둘째</strong>로 입양하며,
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
