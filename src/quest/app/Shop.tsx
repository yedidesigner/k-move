import { useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { Modal } from "./panels";
import { DetailIcon } from "./DetailIcon";
import { ExtraIcon } from "./ExtraIcon";
import { categories, items, bounds, type Item, type Kind } from "../lib/inventory";
import shopCSS from "./shop.css?inline";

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
export default function Shop() {
  const [kind, selectKind] = useState<Kind | "all">("all");
  const [search, setSearch] = useState("");
  const [selected, select] = useState<number | null>(null);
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
      <style>{shopCSS}</style>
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
    </section>
  );
}
