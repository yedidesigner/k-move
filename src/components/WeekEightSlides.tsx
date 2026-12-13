import { useEffect, useRef, useState } from "react";
import { getSupabase } from "@/lib/supabase";

const descriptions = [
  "세 가지 역할. GitHub는 코드와 수정 이력을, Supabase는 로그인과 학습 기록을 관리합니다. Vercel은 웹앱을 배포합니다.",
  "개발과 사용. 제작자는 AI와 만든 코드를 GitHub에 올리고 Vercel로 배포합니다. 학생은 앱에서 Supabase에 점수를 저장하고 다시 확인합니다.",
  "코드와 데이터. 검정 버튼을 파란색으로 바꿔 배포해도 데이터베이스의 8점은 그대로입니다.",
  "오픽 녹음 연습. GitHub에서 코드 이력을 확인하고 Supabase에서 본인 녹음에만 접근하도록 설정한 뒤 Vercel로 배포합니다.",
];
const control = "min-h-11 rounded-md border border-neutral-300 px-3 text-sm font-medium hover:bg-neutral-100 disabled:opacity-35 focus-visible:outline-2";

export function WeekEightSlides() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [attempt, retry] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const abort = new AbortController();
    const target = canvas.current;
    setStatus("loading");
    viewport.current?.scrollTo(0, 0);
    async function paint() {
      const { data, error } = await getSupabase()
        .from("kmove_session_slides")
        .select("webp_base64")
        .eq("session_key", "S08")
        .eq("page_number", index + 1)
        .abortSignal(abort.signal)
        .single();
      if (abort.signal.aborted) return;
      if (error || !data?.webp_base64 || !target) throw new Error("Slide unavailable");
      const image = new Image();
      image.src = "data:image/webp;base64," + data.webp_base64;
      await image.decode();
      if (abort.signal.aborted) return;
      target.width = image.naturalWidth;
      target.height = image.naturalHeight;
      const ctx = target.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.drawImage(image, 0, 0);
      setStatus("ready");
    }
    void paint().catch(() => { if (!abort.signal.aborted) setStatus("error"); });
    return () => abort.abort();
  }, [index, attempt, expanded]);

  function move(delta: number) {
    setIndex((n) => Math.min(descriptions.length - 1, Math.max(0, n + delta)));
  }

  const viewer = (
    <div className="flex min-h-0 flex-1 flex-col bg-white text-neutral-950"
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        if (e.altKey || e.metaKey || e.ctrlKey || zoom > 1) return;
        e.preventDefault();
        move(e.key === "ArrowLeft" ? -1 : 1);
      }}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 p-3">
        <div className="flex items-center gap-2">
          <button type="button" className={control} onClick={() => move(-1)} disabled={index === 0}>이전</button>
          <span className="min-w-12 text-center text-sm tabular-nums" aria-live="polite">{index + 1} / {descriptions.length}</span>
          <button type="button" className={control} onClick={() => move(1)} disabled={index === descriptions.length - 1}>다음</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={control} onClick={() => setZoom(zoom === 1 ? 2 : zoom === 2 ? 3 : 1)}>
            {zoom === 1 ? "2배 확대" : zoom === 2 ? "3배 확대" : "화면 맞춤"}
          </button>
          <button type="button" className={control} onClick={() => {
            if (expanded) dialog.current?.close();
            else { dialog.current?.showModal(); setExpanded(true); }
          }}>{expanded ? "닫기" : "전체 화면"}</button>
        </div>
      </div>
      <div ref={viewport} className="relative min-h-0 flex-1 overflow-auto overscroll-contain bg-neutral-100"
        style={expanded ? { containerType: "size" } : { flex: "none", aspectRatio: "1979/1399" }}
        onContextMenu={(e) => e.preventDefault()}>
        <canvas ref={canvas} role="img" aria-label={descriptions[index]}
          className="mx-auto block h-auto select-none"
          style={{ width: expanded ? `min(${zoom * 100}cqw, ${zoom * 141.46}cqh)` : `${zoom * 100}%`,
            maxWidth: "none", visibility: status === "ready" ? "visible" : "hidden" }} />
        {status !== "ready" && <div role="status" className="absolute inset-0 grid place-content-center gap-3 text-center text-sm">
          {status === "error" ? <>슬라이드를 불러오지 못했습니다.<button type="button" className={control} onClick={() => retry(n => n + 1)}>다시 시도</button></> : "슬라이드를 불러오는 중…"}
        </div>}
      </div>
    </div>
  );

  return (
    <section id="week-eight-slides" aria-labelledby="week-eight-slides-title" className="mt-8 scroll-mt-16 print:hidden">
      <p className="mb-1 text-xs font-medium text-neutral-600">8회차 슬라이드 · 열람 전용</p>
      <h2 id="week-eight-slides-title" className="mb-3 break-keep text-lg font-semibold">바이브 코딩 입문 · 영어 학습 앱을 만드는 세 가지 도구</h2>
      {!expanded && <div className="border border-neutral-200">{viewer}</div>}
      <dialog ref={dialog} aria-label="바이브 코딩 입문 슬라이드" onClose={() => { setExpanded(false); setZoom(1); }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-white p-0 open:flex open:flex-col print:hidden">
        {expanded && viewer}
      </dialog>
    </section>
  );
}
