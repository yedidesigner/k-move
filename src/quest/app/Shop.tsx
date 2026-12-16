import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search, ShoppingBag, X } from "lucide-react";
import { Modal } from "./panels";
import { V2AssetImage } from "./V2AssetImage";
import { V2_SHOP_ITEMS, type RoomPropItem } from "../lib/engine";
import { itemAssetSrc } from "../lib/v2-assets";
import { useQuestV1 } from "../lib/quest-provider";
import shopCSS from "./shop.css?inline";
import myRoomCSS from "./my-room.css?inline";

type ShopCategoryFilter = "all" | "furniture" | "prop";

const CATEGORY_LABELS: Record<ShopCategoryFilter, string> = {
  all: "전체",
  furniture: "가구",
  prop: "소품",
};

const normalize = (s: string) => s.toLowerCase().replace(/\s/g, "");

function placementHint(item: RoomPropItem): string {
  if (item.layer === 3) {
    return item.slotSize === "tabletop-l"
      ? "탁상 대형 슬롯 (책상 중앙)"
      : "탁상 소형 슬롯 (책상 좌우 · 협탁)";
  }
  return `바닥 배치 (${item.w}×${item.h})`;
}

/**
 * K-MOVE Project Quest v2.0 SHOP (ART_DIRECTION_V2.md §2.4):
 * - Phase 1 exposes ONLY the 6 v2.0 illustrated room furniture & prop items.
 * - Legacy 64 pixel avatar parts remain preserved in src/quest/lib/inventory.ts
 *   for Phase 2 illustration replacement and are intentionally hidden from Phase 1 UI.
 */
export default function Shop({
  preview = false,
  onOpenRoom,
}: {
  preview?: boolean;
  onOpenRoom?: () => void;
} = {}) {
  const quest = useQuestV1();
  const [category, setCategory] = useState<ShopCategoryFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [buying, setBuying] = useState(false);
  const buyingLock = useRef(false);
  const [propMessage, setPropMessage] = useState("");
  const [propError, setPropError] = useState("");

  const balance = quest?.account.pointsBalance ?? 0;
  const ownedIds = new Set((quest?.account.inventory ?? []).map((i) => i.itemId));

  const filterItems = (cat: ShopCategoryFilter) =>
    V2_SHOP_ITEMS.filter(
      (item) =>
        (cat === "all" || item.category === cat) &&
        normalize(
          `${item.name} ${CATEGORY_LABELS[item.category as ShopCategoryFilter] ?? ""} ${item.description}`,
        ).includes(normalize(search)),
    );

  const shown = filterItems(category);
  const selectedProp = selectedIndex === null ? null : (shown[selectedIndex] ?? null);
  const move = (step: number) =>
    setSelectedIndex((n) => (n === null || shown.length === 0 ? null : (n + step + shown.length) % shown.length));

  async function handleBuyProp(prop: RoomPropItem) {
    if (!quest || preview || buyingLock.current) return;
    buyingLock.current = true;
    setBuying(true);
    setPropError("");
    setPropMessage("");
    try {
      const res = await quest.buyProp(prop.id);
      if (!res.ok) {
        setPropError(res.error ?? "구매하지 못했어요.");
      } else {
        setPropMessage(`${prop.name}을(를) 구매해 보관함에 담았어요!`);
        setSelectedIndex(null);
      }
    } finally {
      setBuying(false);
      buyingLock.current = false;
    }
  }

  return (
    <section
      onKeyDown={(e) => {
        if (!selectedProp) return;
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "ArrowRight") move(1);
      }}
      className="wrap shop"
      aria-label="방 가구·소품 SHOP"
    >
      <style>{shopCSS + "\n" + myRoomCSS}</style>
      <div className="shop-heading">
        <h2>
          <ShoppingBag size={26} aria-hidden />
          SHOP <span>작업실 가구 · 소품 (1차 6종)</span>
        </h2>
        <div className="shop-top-tools">
          {quest && <span className="shop-points-pill">보유 포인트 {balance}P</span>}
          {onOpenRoom && (
            <button type="button" className="secondary" onClick={onOpenRoom}>
              내 작업실 배치
            </button>
          )}
          <label className="search">
            <Search size={18} />
            <input
              type="search"
              value={search}
              placeholder="아이템 검색"
              aria-label="아이템 검색"
              onChange={(e) => {
                setSearch(e.target.value);
                setSelectedIndex(null);
              }}
            />
            {search && (
              <button
                type="button"
                aria-label="검색어 삭제"
                onClick={() => {
                  setSearch("");
                  setSelectedIndex(null);
                }}
              >
                <X size={16} />
              </button>
            )}
          </label>
        </div>
      </div>

      {propMessage && (
        <p className="room-notice" role="status" style={{ marginBottom: 14 }}>
          {propMessage}
        </p>
      )}
      {propError && (
        <p className="room-error" role="alert" style={{ marginBottom: 14 }}>
          {propError}
        </p>
      )}

      <div className="shop-filters" role="group" aria-label="아이템 분류">
        {(["all", "furniture", "prop"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={category === k}
            onClick={() => {
              setCategory(k);
              setSelectedIndex(null);
            }}
          >
            {CATEGORY_LABELS[k]}
            <span>{filterItems(k).length}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="nothing">
          <strong>조건에 맞는 아이템이 없어요.</strong>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setCategory("all");
              setSearch("");
              setSelectedIndex(null);
            }}
          >
            전체 아이템 보기
          </button>
        </div>
      ) : (
        <div className="shop-grid">
          {shown.map((prop, index) => {
            const owned = ownedIds.has(prop.id);
            const src = itemAssetSrc(prop.id) ?? `/quest/v2/shop/${prop.id}.png`;
            return (
              <button
                key={prop.id}
                type="button"
                className="shop-item"
                data-kind={prop.category}
                onClick={() => {
                  setPropError("");
                  setSelectedIndex(index);
                }}
                aria-haspopup="dialog"
              >
                <span className="shop-stage">
                  <small>{CATEGORY_LABELS[prop.category as ShopCategoryFilter]}</small>
                  {owned && <span className="shop-owned-badge">보유 중</span>}
                  <span className="shop-art-box">
                    <V2AssetImage src={src} alt={prop.name} fallbackHint={prop.id} />
                  </span>
                </span>
                <span className="shop-card-body">
                  <span className="shop-card-row">
                    <strong>{prop.name}</strong>
                    <span className="shop-price">{owned ? "보관함" : `${prop.price}P`}</span>
                  </span>
                  <p className="shop-card-desc">{prop.description}</p>
                  <span className="shop-card-spec">{placementHint(prop)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <p className="shop-phase2-note">
        1차 SHOP에서는 v2.0 일러스트 화풍의 작업실 가구·소품 6종을 제공합니다. 아바타 꾸미기 파츠는 2차 일러스트 교체 후 순차 공개될 예정입니다.
      </p>

      <footer>
        <span>K-MOVE · PROJECT QUEST v2.0</span>
        <span aria-live="polite">
          {shown.length} / {V2_SHOP_ITEMS.length}
        </span>
      </footer>

      {selectedProp && selectedIndex !== null && (
        <Modal
          title="방 가구 · 소품 미리 보기"
          busy={buying}
          close={() => {
            if (!buying) setSelectedIndex(null);
          }}
        >
          <div style={{ display: "grid", gap: 14 }}>
            <div className="item-view">
              <button
                type="button"
                className="iconbtn"
                aria-label="이전 아이템"
                onClick={() => move(-1)}
                disabled={shown.length === 1}
              >
                <ChevronLeft />
              </button>
              <span className="shop-preview-art">
                <V2AssetImage
                  src={itemAssetSrc(selectedProp.id) ?? `/quest/v2/shop/${selectedProp.id}.png`}
                  alt={selectedProp.name}
                  fallbackHint={selectedProp.id}
                />
              </span>
              <button
                type="button"
                className="iconbtn"
                aria-label="다음 아이템"
                onClick={() => move(1)}
                disabled={shown.length === 1}
              >
                <ChevronRight />
              </button>
            </div>
            <div>
              <h3 style={{ margin: 0 }}>{selectedProp.name}</h3>
              <p style={{ margin: "6px 0 4px", fontSize: 13, color: "#7a6355" }}>
                {selectedProp.description}
              </p>
              <small style={{ color: "#9e6f49", fontWeight: 700 }}>
                {placementHint(selectedProp)} · {selectedIndex + 1} / {shown.length}
              </small>
            </div>
            {quest && (
              <div className="room-notice">
                <div>
                  가격: <strong>{selectedProp.price}P</strong>
                </div>
                <div>
                  현재 보유 포인트: <strong>{balance}P</strong>
                </div>
                <div>
                  구매 후 예상 잔액:{" "}
                  <strong>
                    {balance >= selectedProp.price ? `${balance - selectedProp.price}P` : "포인트 부족"}
                  </strong>
                </div>
              </div>
            )}
            {propError && (
              <p className="room-error" role="alert">
                {propError}
              </p>
            )}
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button
                type="button"
                className="secondary"
                disabled={buying}
                onClick={() => setSelectedIndex(null)}
              >
                닫기
              </button>
              {quest && ownedIds.has(selectedProp.id) ? (
                onOpenRoom && (
                  <button
                    type="button"
                    className="primary yellow"
                    onClick={() => {
                      setSelectedIndex(null);
                      onOpenRoom();
                    }}
                  >
                    보관함에서 배치하기
                  </button>
                )
              ) : quest ? (
                <button
                  type="button"
                  className="primary yellow"
                  disabled={preview || buying || balance < selectedProp.price}
                  onClick={() => void handleBuyProp(selectedProp)}
                >
                  {buying
                    ? "구매 처리 중…"
                    : balance < selectedProp.price
                      ? "포인트 부족"
                      : `${selectedProp.price}P로 구매`}
                </button>
              ) : null}
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
