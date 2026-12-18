import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { ArrowLeft, ArrowRight, Maximize, Minimize, Minus, Plus, RotateCcw } from "lucide-react";
import basicSvg from "@/data/maps/g.svg?url";
import detailSvg from "@/data/maps/e.svg?url";
import data from "@/data/maps/lifecycle.json";
import type { StudyGuide } from "@/data/study-materials";
import { usePublishedContent } from "@/lib/published-content";
import "./lifecycle-map.css";

type Bounds = { x: number; y: number; w: number; h: number };
type Focus = Bounds & { title: string; text: string[] };
type Region = Focus & { details: Focus[]; focus?: Bounds; outputFocus?: Bounds };
type MapInfo = { w: number; h: number; regions: Region[]; src: string };
type Camera = { x: number; y: number; scale: number };
type Size = { w: number; h: number };
const MAPS: Record<"basic" | "detail", MapInfo> = {
  basic: { ...data.basic, src: basicSvg },
  detail: { ...data.detail, src: detailSvg },
};
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
function cameraFit(map: MapInfo, area: Bounds, size: Size): Camera {
  const pad = 22;
  const scale = Math.max(
    0.02,
    Math.min(Math.max(1, size.w - pad * 2) / area.w, Math.max(1, size.h - pad * 2) / area.h),
  );
  return {
    scale,
    x: (size.w - area.w * scale) / 2 - area.x * scale,
    y: (size.h - area.h * scale) / 2 - area.y * scale,
  };
}
function getSteps(map: MapInfo, detail: boolean, deep: boolean) {
  const overview: Focus & { stage: number } = {
    title: "전체 지도",
    x: 0,
    y: 0,
    w: map.w,
    h: map.h,
    text: [],
    stage: -1,
  };
  const gHeights = [620, 610, 1190, 900, 480, 425, 580, 500, 330];
  return [
    overview,
    ...map.regions.flatMap((region, index) => {
      const area =
        region.focus ??
        (detail
          ? index < 8
            ? { x: region.x - 8, y: 298, w: region.w + 16, h: 1515 }
            : region
          : index < 8
            ? { x: region.x - 12, y: 195, w: region.w + 24, h: gHeights[index] ?? region.h }
            : region);
      const stage = { ...region, ...area, stage: index };
      if (!detail || !deep || !region.details.length) return [stage];
      return [
        stage,
        ...region.details.map((group) => ({
          ...group,
          title: region.title + " / " + group.title,
          stage: index,
        })),
        {
          title: region.title + " / 플랫폼·산출물",
          ...(region.outputFocus ?? { x: region.x, y: region.y + 1100, w: region.w, h: 262 }),
          stage: index,
          text: region.text.slice(-5),
        },
      ];
    }),
  ];
}
export default function LifecycleMap({
  guide,
  onTerm,
}: {
  guide: StudyGuide;
  onTerm?: (id: string) => void;
}) {
  const { glossary } = usePublishedContent();
  const [version, setVersion] = useState<"basic" | "detail">("basic");
  const [deep, setDeep] = useState(false);
  const [step, setStep] = useState(0);
  const [presentation, setPresentation] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [size, setSize] = useState<Size>({ w: 960, h: 550 });
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, scale: 0.2 });
  const [dragging, setDragging] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const wrapper = useRef<HTMLElement>(null);
  const pointer = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const map = MAPS[version];
  const steps = useMemo(() => getSteps(map, version === "detail", deep), [map, version, deep]);
  // getSteps always includes the overview, even for a map without regions.
  const current = steps[Math.min(step, steps.length - 1)] ?? steps[0]!;
  const currentStage = current.stage;
  const fit = () => setCamera(cameraFit(map, current, size));
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const dialog = el.closest("dialog");
    const measure = () => {
      // A scaled, closed book illustration is not a new viewing position.
      if (dialog && !dialog.open) return;
      const bounds = el.getBoundingClientRect();
      if (bounds.width && bounds.height) {
        setSize((last) =>
          last.w === bounds.width && last.h === bounds.height
            ? last
            : { w: bounds.width, h: bounds.height },
        );
      }
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    dialog?.addEventListener("toggle", measure);
    return () => {
      observer.disconnect();
      dialog?.removeEventListener("toggle", measure);
    };
  }, []);
  useEffect(() => setCamera(cameraFit(map, current, size)), [map, current, size]);
  const minScale = cameraFit(map, { x: 0, y: 0, w: map.w, h: map.h }, size).scale * 0.65;
  const zoomAt = (factor: number, px = size.w / 2, py = size.h / 2) => {
    setCamera((c) => {
      const scale = clamp(c.scale * factor, minScale, 5);
      const ratio = scale / c.scale;
      return { scale, x: px - (px - c.x) * ratio, y: py - (py - c.y) * ratio };
    });
  };
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(
        Math.exp(clamp(-event.deltaY * 0.0018, -0.5, 0.5)),
        event.clientX - r.left,
        event.clientY - r.top,
      );
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [size, minScale]);
  useEffect(() => {
    const listener = () => setFullscreen(wrapper.current?.matches(":fullscreen") ?? false);
    document.addEventListener("fullscreenchange", listener);
    return () => document.removeEventListener("fullscreenchange", listener);
  }, []);
  useEffect(() => {
    if (!fullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [fullscreen]);
  const toggleFullscreen = async () => {
    if (fullscreen) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      setFullscreen(false);
      return;
    }
    if (wrapper.current?.requestFullscreen) {
      try {
        await wrapper.current.requestFullscreen();
        setFullscreen(true);
        return;
      } catch {
        /* fallback */
      }
    }
    setFullscreen(true);
  };
  const moveStep = (delta: number) => setStep((s) => clamp(s + delta, 0, steps.length - 1));
  const jump = (i: number) => {
    const target = steps.findIndex((s) => s.stage === i);
    setStep(Math.max(0, target));
  };
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const path = event.composedPath();
      if (!fullscreen && (!wrapper.current || !path.includes(wrapper.current))) return;
      const target = path[0];
      if (
        target instanceof HTMLElement &&
        target.closest("input,select,textarea,button,a") &&
        !fullscreen
      )
        return;
      if (event.key === "Escape") {
        if (fullscreen && !document.fullscreenElement) setFullscreen(false);
        return;
      }
      if (event.key === "ArrowRight" || event.key === "PageDown") {
        event.preventDefault();
        moveStep(1);
      }
      if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        moveStep(-1);
      }
      if (event.key === "Home") {
        event.preventDefault();
        setStep(0);
      }
      if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        zoomAt(1.22);
      }
      if (event.key === "-") {
        event.preventDefault();
        zoomAt(1 / 1.22);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [fullscreen, steps.length, size, minScale]);
  function startDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    pointer.current = { x: event.clientX, y: event.clientY, cx: camera.x, cy: camera.y };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }
  function moveDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointer.current) return;
    const p = pointer.current;
    setCamera((c) => ({ ...c, x: p.cx + event.clientX - p.x, y: p.cy + event.clientY - p.y }));
  }
  function stopDrag() {
    pointer.current = null;
    setDragging(false);
  }
  const selectedTerms = guide.relatedTerms.filter((t) => {
    if (!glossary.some((entry) => entry.id === t.id)) return false;
    if (current.stage === -1)
      return [
        "vibe-api",
        "vibe-mcp",
        "vibe-github",
        "vibe-supabase",
        "vibe-frontend",
        "vibe-backend",
      ].includes(t.id);
    const body = current.text.join(" ").toLowerCase();
    return body.includes(t.english.toLowerCase()) || body.includes(t.korean.toLowerCase());
  });
  const miniW = 200,
    miniH = (miniW * map.h) / map.w;
  const vw = Math.min(map.w, size.w / camera.scale),
    vh = Math.min(map.h, size.h / camera.scale);
  const vx = clamp(-camera.x / camera.scale, 0, map.w - vw),
    vy = clamp(-camera.y / camera.scale, 0, map.h - vh);
  const changeVersion = (v: "basic" | "detail") => {
    setVersion(v);
    setStep(0);
    setDeep(false);
  };
  return (
    <section
      ref={wrapper}
      className={"lifecycle-viewer" + (fullscreen ? " lifecycle-fullscreen" : "")}
      aria-label="서비스 개발 전체 과정 지도"
    >
      <header className="lifecycle-heading">
        <div>
          <p className="text-xs font-semibold tracking-widest text-muted-foreground">
            VIBE CODING / KNOWLEDGE MAP
          </p>
          <h2 className="mt-1 text-xl font-semibold">{guide.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{guide.summary}</p>
        </div>
        <button type="button" className="lifecycle-button" onClick={() => void toggleFullscreen()}>
          {fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
          {fullscreen ? "전체화면 종료" : "전체화면"}
        </button>
      </header>
      <div className="lifecycle-controls">
        <div className="lifecycle-segments" aria-label="지도 버전">
          <button
            type="button"
            aria-pressed={version === "basic"}
            onClick={() => changeVersion("basic")}
          >
            기본 개념
          </button>
          <button
            type="button"
            aria-pressed={version === "detail"}
            onClick={() => changeVersion("detail")}
          >
            상세 개념
          </button>
        </div>
        <div className="lifecycle-segments" aria-label="보기 방식">
          <button type="button" aria-pressed={!presentation} onClick={() => setPresentation(false)}>
            자유 탐색
          </button>
          <button
            type="button"
            aria-pressed={presentation}
            onClick={() => {
              setPresentation(true);
              setStep(0);
              viewport.current?.focus();
            }}
          >
            발표 모드
          </button>
        </div>
        {version === "detail" && (
          <button
            type="button"
            className="lifecycle-button"
            aria-pressed={deep}
            onClick={() => {
              setDeep(!deep);
              setStep(0);
            }}
          >
            세부 영역 이동 {deep ? "켜짐" : "꺼짐"}
          </button>
        )}
      </div>
      <nav className="lifecycle-stage-nav" aria-label="지도에서 이동할 영역">
        <button
          type="button"
          aria-pressed={currentStage === -1}
          onClick={() => {
            setStep(0);
            if (step === 0) fit();
          }}
        >
          전체
        </button>
        {map.regions.map((r, i) => (
          <button
            type="button"
            key={r.title}
            aria-pressed={currentStage === i}
            onClick={() => jump(i)}
          >
            {r.title}
          </button>
        ))}
      </nav>
      <div
        ref={viewport}
        className={"lifecycle-viewport" + (dragging ? " is-dragging" : "")}
        tabIndex={0}
        aria-label="지도 캔버스. 마우스 휠 확대 및 축소, 드래그 이동, 방향키로 단계 이동."
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
        onLostPointerCapture={stopDrag}
      >
        <div
          className="lifecycle-canvas"
          style={{
            width: map.w,
            height: map.h,
            transform:
              "translate(" + camera.x + "px," + camera.y + "px) scale(" + camera.scale + ")",
            transition: dragging ? "none" : undefined,
          }}
        >
          <img
            src={map.src}
            alt={
              version === "basic"
                ? "기본 개념 지도: 서비스 개발 전체 과정"
                : "상세 개념 지도: 개념, 비유, 플랫폼과 검증 기준"
            }
            width={map.w}
            height={map.h}
            draggable={false}
          />
        </div>
      </div>
      <div className="lifecycle-toolbar">
        <div className="lifecycle-controls">
          <button
            type="button"
            className="lifecycle-button"
            onClick={() => zoomAt(1 / 1.25)}
            aria-label="축소"
          >
            <Minus size={16} />
          </button>
          <span className="text-xs tabular-nums">{Math.round(camera.scale * 100)}%</span>
          <button
            type="button"
            className="lifecycle-button"
            onClick={() => zoomAt(1.25)}
            aria-label="확대"
          >
            <Plus size={16} />
          </button>
          <button type="button" className="lifecycle-button" onClick={fit}>
            <RotateCcw size={15} /> 영역 맞춤
          </button>
        </div>
        <div className="lifecycle-position" aria-live="polite">
          <span>
            {step + 1}/{steps.length}
          </span>
          <strong>{current.title}</strong>
        </div>
        <div className="lifecycle-controls">
          <button
            type="button"
            className="lifecycle-button"
            disabled={step === 0}
            onClick={() => moveStep(-1)}
          >
            <ArrowLeft size={15} /> 이전
          </button>
          <button
            type="button"
            className="lifecycle-button lifecycle-next"
            disabled={step === steps.length - 1}
            onClick={() => moveStep(1)}
          >
            다음 <ArrowRight size={15} />
          </button>
        </div>
      </div>
      {!presentation && (
        <div className="lifecycle-support">
          <div className="lifecycle-minimap" style={{ width: miniW }}>
            <span className="text-[10px] font-semibold tracking-wide text-muted-foreground">
              MINIMAP · 현재 위치
            </span>
            <button
              type="button"
              aria-label="전체 지도 위치 초기화"
              className="relative block border border-border bg-white"
              style={{ width: miniW, height: miniH }}
              onClick={() => {
                setStep(0);
                setCamera(cameraFit(map, { x: 0, y: 0, w: map.w, h: map.h }, size));
              }}
            >
              <img src={map.src} alt="" width={miniW} height={miniH} draggable={false} />
              <span
                className="pointer-events-none absolute border-2 border-blue-600"
                style={{
                  left: (vx / map.w) * miniW,
                  top: (vy / map.h) * miniH,
                  width: (vw / map.w) * miniW,
                  height: (vh / map.h) * miniH,
                }}
              />
            </button>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">
              휠로 확대·축소, 드래그로 이동 · 방향키로 단계 이동 · Home으로 전체 지도
            </p>
            <p className="mt-3 text-xs font-semibold">함께 보기</p>
            {onTerm ? (
              <div className="ql-actions">
                {selectedTerms.map((t) => (
                  <button
                    type="button"
                    key={t.id}
                    onClick={async () => {
                      if (fullscreen) await toggleFullscreen();
                      onTerm(t.id);
                    }}
                  >
                    {t.english}
                  </button>
                ))}
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {selectedTerms.map((t) => (
                  <a
                    key={t.id}
                    className="border border-border px-2 py-1 text-xs hover:bg-muted"
                    href={"/glossary?term=" + encodeURIComponent(t.english)}
                  >
                    {t.english}
                  </a>
                ))}
                <a href="/tools" className="border border-border px-2 py-1 text-xs hover:bg-muted">
                  APPS · 도구 모음 ↗
                </a>
                <a
                  href="/glossary"
                  className="border border-border px-2 py-1 text-xs hover:bg-muted"
                >
                  GLOSSARY · 전체 용어집 ↗
                </a>
              </div>
            )}
            {current.text.length > 0 && (
              <details className="mt-3 border-t border-border pt-3">
                <summary className="cursor-pointer text-sm font-medium">
                  현재 영역의 텍스트로 읽기
                </summary>
                <div className="mt-2 space-y-1 text-sm leading-6">
                  {current.text.map((line, i) => (
                    <p key={i} className="whitespace-pre-wrap">
                      {line}
                    </p>
                  ))}
                </div>
              </details>
            )}
          </div>
        </div>
      )}
      <p className="lifecycle-note">
        지도 최종 반영:{" "}
        {new Intl.DateTimeFormat("ko-KR", {
          timeZone: "Asia/Seoul",
          dateStyle: "medium",
          timeStyle: "short",
        }).format(new Date(data.lastSyncedAt))}{" "}
        · 기획·개발 흐름은 교육용 예시이며 실제 프로젝트에서는 단계가 반복되거나 생략될 수 있습니다.
        원본: K-MOVE Figma.
      </p>
    </section>
  );
}
