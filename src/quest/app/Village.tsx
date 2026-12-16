import { useEffect, useRef, useState } from "react";
import { Images, Minus, Plus, Palette, Check, House } from "lucide-react";
import {
  facilities,
  homeWidth,
  homes,
  residents,
  roofPreference,
  roofs,
  tintRoof,
} from "../lib/village";
import { villageAssets, avatarAssetSrc, roomAssetSrc, roomSprite } from "../lib/v2-assets";
import { pct, type Player } from "../lib/quest";
import { Modal } from "./panels";
import css from "./village.css?inline";

function Cottage({ color = 0, mirrored = false }: { color?: number; mirrored?: boolean }) {
  const image = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  function paint() {
    if (image.current && canvas.current) tintRoof(canvas.current, image.current, color);
  }
  useEffect(() => {
    if (image.current?.complete && canvas.current) tintRoof(canvas.current, image.current, color);
  }, [color]);
  return (
    <div className={mirrored ? "v-cottage mirrored" : "v-cottage"}>
      <img
        ref={image}
        src={villageAssets.cottage}
        alt=""
        width={440}
        height={361}
        draggable={false}
        onLoad={paint}
      />
      {color !== 0 && <canvas ref={canvas} aria-hidden="true" />}
    </div>
  );
}

function Visit({ short }: { short: boolean }) {
  return (
    <div className="v-visit">
      <img src={roomAssetSrc("my_room")} alt="관람용 예시 작업실" />
      {(
        [
          ["base_bookshelf", 52, 41, 11],
          ["desk-basic-set", 33, 54, 17],
          ["bed-basic", 73, 59, 17],
        ] as const
      ).map(([id, x, y, w]) => {
        const sprite = roomSprite(id);
        return (
          sprite.src && (
            <img
              alt=""
              key={id}
              src={sprite.src}
              style={{
                left: x + "%",
                top: y + "%",
                width: w + "%",
                transform: "translate(-50%,-50%) " + sprite.transform,
              }}
            />
          )
        );
      })}
      <img
        alt=""
        style={{ left: "41%", top: "49%", width: "13%" }}
        src={avatarAssetSrc(short ? "short" : "bob")}
      />
    </div>
  );
}

export function Village({
  players,
  scope,
  nav,
}: {
  players: Player[];
  scope: string;
  nav: (tab: number, books?: boolean) => void;
}) {
  const people = residents(players);
  const mine = people.findIndex((p) => p?.mine);
  const owner = people[mine];
  const pref = roofPreference(scope, owner?.key ?? "");
  const [saved, setSaved] = useState(() => pref.read());
  const [draft, setDraft] = useState(saved);
  const [panel, setPanel] = useState<number | "gallery" | null>(null);
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState(1);
  const scroll = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(
    null,
  );
  const own = !!owner && panel === mine;
  const color = own ? draft : saved;
  useEffect(() => {
    const box = scroll.current;
    if (box) {
      box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
      box.scrollTop = (box.scrollHeight - box.clientHeight) / 2;
    }
  }, [zoom]);
  const label = (i: number) => people[i]?.name ?? "이웃 " + String(i + 1).padStart(2, "0");
  function open(i: number) {
    setDraft(saved);
    setError(false);
    setPanel(i);
  }
  const close = () => setPanel(null);
  const portfolios = players.flatMap((p) =>
    p.projects.filter((q) => q.portfolio).map((q) => ({ p, q })),
  );
  return (
    <section className="wrap village" aria-label="디자인 마을">
      <style>{css}</style>
      <div className="v-tools">
        <div>
          <small>PROJECT QUEST</small>
          <h1>Design Village</h1>
        </div>
        <div className="v-buttons">
          <button onClick={() => setPanel("gallery")}>
            <Images size={17} />
            갤러리
          </button>
          {owner && (
            <button onClick={() => open(mine)}>
              <Palette size={17} />
              지붕 색상
            </button>
          )}
          <button
            aria-label="축소"
            disabled={zoom <= 1 && (zoom === 0 || (scroll.current?.clientWidth ?? 0) >= 820)}
            onClick={() => setZoom(zoom === 1 ? 0 : zoom - 0.5)}
          >
            <Minus size={16} />
          </button>
          <button
            aria-label="확대"
            disabled={zoom >= 2}
            onClick={() => setZoom(zoom === 0 ? 1 : zoom + 0.5)}
          >
            <Plus size={16} />
          </button>
        </div>
      </div>
      <div
        className="v-window"
        ref={scroll}
        onPointerDown={(e) => {
          drag.current =
            e.pointerType === "mouse" && e.button === 0
              ? {
                  x: e.clientX,
                  y: e.clientY,
                  left: e.currentTarget.scrollLeft,
                  top: e.currentTarget.scrollTop,
                  moved: false,
                }
              : null;
        }}
        onPointerMove={(e) => {
          const start = drag.current;
          if (!start || e.buttons !== 1) return;
          const box = e.currentTarget;
          if (box.scrollWidth <= box.clientWidth && box.scrollHeight <= box.clientHeight) return;
          const dx = e.clientX - start.x,
            dy = e.clientY - start.y;
          if (!start.moved && Math.hypot(dx, dy) < 6) return;
          start.moved = true;
          box.setPointerCapture(e.pointerId);
          box.scrollTo(start.left - dx, start.top - dy);
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onClickCapture={(e) => {
          if (e.detail && drag.current?.moved) e.stopPropagation();
          drag.current = null;
        }}
      >
        <div
          className={zoom ? "v-world" : "v-world overview"}
          style={{ width: (zoom || 1) * 100 + "%", minWidth: zoom * 820 + "px" }}
        >
          <img className="v-land" alt="" src={villageAssets.map} draggable={false} />
          {homes.map(([x, y], i) => (
            <button
              key={i}
              className="v-home"
              aria-label={i === mine ? "내 작업실" : label(i) + " 작업실 관람"}
              style={{ left: x + "%", top: y + "%", width: homeWidth + "%" }}
              onClick={() => (i === mine ? nav(4) : open(i))}
            >
              <Cottage color={i === mine ? color : 0} mirrored={x > 50} />
              <span className={i === mine ? "v-my" : ""}>
                {i === mine ? (
                  <>
                    <House size={13} /> MY
                  </>
                ) : (
                  label(i)
                )}
              </span>
            </button>
          ))}
          {facilities.map(([id, name, x, y, w, tab]) => (
            <button
              key={id}
              className="v-site"
              style={{ left: x + "%", top: y + "%", width: w + "%" }}
              onClick={() => nav(tab, id === "library")}
            >
              <img alt="" draggable={false} src={villageAssets[id]} />
              <span>{name}</span>
            </button>
          ))}
        </div>
      </div>
      <p className="v-hint">
        연습 마을 · 집 15채 · <span>지도를 밀어 둘러보세요. </span>이웃집은 예시 작업실로 열려요.
      </p>
      {panel === "gallery" && (
        <Modal title="포트폴리오 갤러리" busy={false} close={close}>
          <div className="v-gallery">
            {portfolios.map(({ p, q }) => (
              <article key={p.key + q.id}>
                <small>{p.name}</small>
                <strong>{q.title}</strong>
                <progress max={100} value={pct(q)} />
                {pct(q)}%
              </article>
            ))}
            {!portfolios.length && <p>등록된 포트폴리오가 없어요.</p>}
          </div>
        </Modal>
      )}
      {typeof panel === "number" && (
        <Modal
          title={own ? "내 집 지붕 색상" : label(panel) + "의 작업실"}
          busy={false}
          close={close}
        >
          {own ? (
            <div className="v-custom">
              <div className="v-sample">
                <Cottage color={draft} mirrored={homes[mine]![0] > 50} />
              </div>
              <strong>{roofs[draft]?.[0]}</strong>
              <div className="v-palette">
                {roofs.map(([title, hex], i) => (
                  <button
                    key={title}
                    aria-label={title}
                    title={title}
                    aria-pressed={draft === i}
                    style={{ backgroundColor: hex }}
                    onClick={() => setDraft(i)}
                  >
                    {draft === i && <Check size={20} />}
                  </button>
                ))}
              </div>
              <p>무료 · {scope.startsWith("tab:") ? "현재 탭" : "이 브라우저"}에만 저장돼요.</p>
              {error && (
                <p role="alert">저장 공간을 사용할 수 없어요. 브라우저 설정을 확인해 주세요.</p>
              )}
              <button
                className="primary yellow"
                onClick={() => {
                  if (!pref.save(draft)) {
                    setError(true);
                    return;
                  }
                  setSaved(draft);
                  close();
                }}
              >
                색상 저장
              </button>
            </div>
          ) : (
            <>
              <Visit short={!!people[panel]?.shortHair} />
              <p className="v-hint">예시 작업실 · 관람 전용</p>
            </>
          )}
        </Modal>
      )}
    </section>
  );
}
