import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { Modal } from "./panels";
import { DetailIcon } from "./DetailIcon";
import { ExtraIcon } from "./ExtraIcon";
import { categories, items, bounds, type Item, type Kind } from "../lib/inventory";
import { PHASE1_ROOM_PROPS, type RoomPropItem } from "../lib/engine";
import { useQuestV1 } from "../lib/quest-provider";
import shopCSS from "./shop.css?inline";
import myRoomCSS from "./my-room.css?inline";

const kinds = Object.keys(categories) as Kind[];
const normalize = (s: string) => s.toLowerCase().replace(/\s/g, "");
function ShopSign() {
  return (
    <svg viewBox="0 0 40 37" shapeRendering="crispEdges" width="51" height="47" aria-hidden>
      <path fill="#25283f" d="M5 2h30v4h2v4h2v8h-2v15h2v3H1v-3h2V18H1v-8h2V6h2z" />
      <path fill="#ffc460" d="M5 17h30v16H5z" />
      <path fill="#e58c46" d="M5 17h30v6H5z" />
      <path fill="#37334b" d="M7 22h14v9H7zm17 0h9v11h-9z" />
      <path fill="#91dcff" d="M9 24h10v5H9z" />
      <path fill="#effbff" d="M11 24h3v1h-1v1h-1v1H9v-1h1v-1h1z" />
      <path fill="#96533d" d="M26 24h5v9h-5z" />
      <path fill="#ffdb58" d="M26 28h2v2h-2z" />
      <path
        fill="#ffebc9"
        d="M7 4h26v3h2v4h2v5h-2v2h-3v-2h-3v2h-4v-2h-3v2h-4v-2h-3v2h-4v-2H8v2H5v-2H3v-5h2V7h2z"
      />
      <path
        fill="#ef5549"
        d="M7 4h5v4h-1v3h-1v5H8v2H5v-2H3v-5h2V7h2zm10 0h6v12h-1v2h-4v-2h-1zm11 0h5v3h2v4h2v5h-2v2h-3v-2h-2v-5h-1V8h-1z"
      />
      <path fill="#fff" opacity=".45" d="M7 5h26v2H7z" />
    </svg>
  );
}
function ItemArt({ item }: { item: Item }) {
  const { kind, index } = item;
  if (kind === "face" || kind === "makeup") return <DetailIcon kind={kind} index={index} />;
  if (kind === "accessories" && index >= 16) return <ExtraIcon index={index - 16} />;
  const [x, y, w, h] = bounds[kind][index]!;
  // A nested viewport keeps neighboring items outside the crop even in non-square cards.
  return (
    <svg aria-hidden viewBox="0 0 320 320" className="item-sprite">
      <svg
        x={(320 - w) / 2 - 5}
        y={(320 - h) / 2 - 5}
        width={w + 10}
        height={h + 10}
        overflow="hidden"
        viewBox={[x - 5, y - 5, w + 10, h + 10].join(" ")}
      >
        <image href={"/quest/shop/" + kind + ".webp"} width="1254" height="1254" />
      </svg>
    </svg>
  );
}
export default function Shop({
  preview = false,
  onOpenRoom,
}: {
  preview?: boolean;
  onOpenRoom?: () => void;
} = {}) {
  const quest = useQuestV1();
  const [kind, selectKind] = useState<Kind | "all">("all");
  const [search, setSearch] = useState("");
  const [selected, select] = useState<number | null>(null);
  const [selectedProp, setSelectedProp] = useState<RoomPropItem | null>(null);
  const [buying, setBuying] = useState(false);
  const buyingLock = useRef(false);
  const [propMessage, setPropMessage] = useState("");
  const [propError, setPropError] = useState("");

  const balance = quest?.account.pointsBalance ?? 0;
  const ownedIds = new Set((quest?.account.inventory ?? []).map((i) => i.itemId));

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
        setSelectedProp(null);
      }
    } finally {
      setBuying(false);
      buyingLock.current = false;
    }
  }

  const filter = (k: Kind | "all") =>
    items.filter(
      (i) =>
        (k === "all" || k === i.kind) &&
        normalize(i.name + " " + categories[i.kind] + " " + i.description).includes(
          normalize(search),
        ),
    );
  const shown = filter(kind);
  const current = selected === null ? undefined : shown[selected];
  const move = (step: number) =>
    select((n) => (n === null ? null : (n + step + shown.length) % shown.length));
  return (
    <section
      onKeyDown={(e) => {
        if (!current) return;
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "ArrowRight") move(1);
      }}
      className="wrap shop"
      aria-label="SHOP 아이템 보관함"
    >
      <style>{shopCSS + "\n" + myRoomCSS}</style>
      <div className="shop-heading">
        <h2>
          <ShopSign />
          SHOP <span>아이템 보관함</span>
        </h2>
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            value={search}
            placeholder="아이템 검색"
            aria-label="아이템 검색"
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button aria-label="검색어 삭제" onClick={() => setSearch("")}>
              <X size={16} />
            </button>
          )}
        </label>
      </div>

      {quest && (
        <div className="prop-shop-section" aria-label="1차 방 소품 상점">
          <div className="prop-shop-head">
            <div>
              <strong>1차 방 소품 상점 (decor.png · Placeholder 5종)</strong>
              <p style={{ margin: "4px 0 0", fontSize: 12, color: "#56617a" }}>
                미리 보기에서 가격과 구매 후 잔액을 확인하고 구매한 뒤 내 작업실에 배치해 보세요.
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span className="placeholder-chip" style={{ background: "#FCD350", fontSize: 12, padding: "6px 10px" }}>
                내 포인트 {balance}P
              </span>
              {onOpenRoom && (
                <button type="button" className="secondary" onClick={onOpenRoom}>
                  내 작업실 배치
                </button>
              )}
            </div>
          </div>
          {propMessage && (
            <p className="room-notice" role="status" style={{ marginBottom: 12 }}>
              {propMessage}
            </p>
          )}
          {propError && (
            <p className="room-error" role="alert" style={{ marginBottom: 12 }}>
              {propError}
            </p>
          )}
          <div className="prop-shop-grid">
            {PHASE1_ROOM_PROPS.map((prop) => {
              const owned = ownedIds.has(prop.id);
              return (
                <button
                  key={prop.id}
                  type="button"
                  className="room-prop-card"
                  onClick={() => {
                    setPropError("");
                    setSelectedProp(prop);
                  }}
                >
                  <span className="room-prop-art" style={{ background: prop.accent }}>
                    {prop.placeholderTag}
                  </span>
                  <strong style={{ fontSize: 14, color: "#232941" }}>{prop.name}</strong>
                  <span style={{ fontSize: 12, color: "#56617a" }}>
                    {owned ? "보유 중 (보관함)" : `${prop.price}P`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="shop-filters" role="group" aria-label="아이템 분류">
        {(["all", ...kinds] as const).map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => selectKind(k)}>
            {k === "all" ? "전체" : categories[k]}
            <span>{filter(k).length}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className="nothing">
          <strong>조건에 맞는 아이템이 없어요.</strong>
          <button
            className="secondary"
            onClick={() => {
              selectKind("all");
              setSearch("");
            }}
          >
            전체 아이템 보기
          </button>
        </div>
      ) : (
        <div className="shop-grid">
          {shown.map((item, index) => (
            <button
              key={item.kind + item.index}
              className="shop-item"
              data-kind={item.kind}
              onClick={() => select(index)}
              aria-haspopup="dialog"
            >
              <span className="shop-stage">
                <small>{categories[item.kind]}</small>
                <span className="shop-art">
                  <ItemArt item={item} />
                </span>
              </span>
              <strong>{item.name}</strong>
            </button>
          ))}
        </div>
      )}
      <footer>
        <span>K-MOVE · DESIGN CLASS</span>
        <span aria-live="polite">
          {shown.length} / {items.length}
        </span>
      </footer>
      {current && selected !== null && (
        <Modal title={categories[current.kind]} busy={false} close={() => select(null)}>
          <div className="item-info" data-kind={current.kind}>
            <div className="item-view">
              <button
                className="iconbtn"
                aria-label="이전 아이템"
                onClick={() => move(-1)}
                disabled={shown.length === 1}
              >
                <ChevronLeft />
              </button>
              <span className="shop-art">
                <ItemArt item={current} />
              </span>
              <button
                className="iconbtn"
                aria-label="다음 아이템"
                onClick={() => move(1)}
                disabled={shown.length === 1}
              >
                <ChevronRight />
              </button>
            </div>
            <div aria-live="polite">
              <h3>{current.name}</h3>
              <p>{current.description}</p>
              <small>
                {selected + 1} / {shown.length}
              </small>
            </div>
          </div>
        </Modal>
      )}
      {selectedProp && (
        <Modal
          title="방 소품 미리 보기"
          busy={buying}
          close={() => {
            if (!buying) setSelectedProp(null);
          }}
        >
          <div style={{ display: "grid", gap: 14 }}>
            <div className="room-prop-art" style={{ background: selectedProp.accent, height: 110 }}>
              {selectedProp.placeholderTag}
            </div>
            <div>
              <h3 style={{ margin: 0 }}>{selectedProp.name}</h3>
              <p style={{ margin: "6px 0 0", fontSize: 13, color: "#56617a" }}>
                {selectedProp.description}
              </p>
            </div>
            <div className="room-notice">
              <div>가격: <strong>{selectedProp.price}P</strong></div>
              <div>현재 보유 포인트: <strong>{balance}P</strong></div>
              <div>
                구매 후 예상 잔액:{" "}
                <strong>{balance >= selectedProp.price ? `${balance - selectedProp.price}P` : "포인트 부족"}</strong>
              </div>
            </div>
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
                onClick={() => setSelectedProp(null)}
              >
                닫기
              </button>
              {ownedIds.has(selectedProp.id) ? (
                onOpenRoom && (
                  <button
                    type="button"
                    className="primary yellow"
                    onClick={() => {
                      setSelectedProp(null);
                      onOpenRoom();
                    }}
                  >
                    보관함에서 배치하기
                  </button>
                )
              ) : (
                <button
                  type="button"
                  className="primary yellow"
                  disabled={preview || buying || balance < selectedProp.price}
                  onClick={() => void handleBuyProp(selectedProp)}
                >
                  {buying ? "구매 처리 중…" : balance < selectedProp.price ? "포인트 부족" : `${selectedProp.price}P로 구매`}
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
