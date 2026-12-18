import { useRef, useLayoutEffect, type ReactNode } from "react";
import { Maximize2, X } from "lucide-react";

// Keep a single live instance of an illustration or lab. A modal dialog can leave
// the column formatting context without unmounting the exercise or losing input.
export function BookPlate({ children, label }: { children: ReactNode; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const host = frame.current!,
      panel = dialog.current!,
      source = live.current!;
    const flow = host.closest<HTMLElement>(".qr-content")!;
    function fit() {
      if (panel.open || !host.clientWidth || !flow.clientHeight) return;
      const natural = source.offsetHeight;
      const note = flow.querySelector<HTMLElement>(".gl-essential");
      const instruction = host.previousElementSibling;
      const briefing = instruction?.matches(".gp-instruction")
        ? instruction.getBoundingClientRect().height +
          (instruction.previousElementSibling?.getBoundingClientRect().height ?? 0) +
          14
        : 0;
      const reserved = flow.hasAttribute("data-wide")
        ? 52
        : flow.dataset["leaf"] === "structure"
          ? 104 + Math.min(110, note?.offsetHeight ?? 0)
          : 103 + (flow.clientHeight - briefing >= 243 ? briefing : 0);
      const available = Math.max(80, flow.clientHeight - reserved);
      const scale = Math.min(
        1,
        available / Math.max(1, natural),
        host.clientWidth / Math.max(1, source.scrollWidth),
      );
      host.style.setProperty("--scale", String(scale));
      host.style.setProperty("--picture", Math.ceil(natural * scale) + "px");
    }
    fit();
    const observer = new ResizeObserver(fit);
    [source, flow, host].forEach((el) => observer.observe(el));
    const close = () => {
      source.inert = true;
      fit();
    };
    panel.addEventListener("close", close);
    return () => {
      observer.disconnect();
      panel.removeEventListener("close", close);
    };
  }, []);
  return (
    <div className="qr-plate" ref={frame}>
      <dialog aria-label={label} ref={dialog} className="qr-enlarged">
        <div className="qr-plate-bar">
          <b>{label}</b>
          <button onClick={() => dialog.current?.close()} aria-label="확대 화면 닫기">
            <X size={20} />
          </button>
        </div>
        <div className="qr-live" inert ref={live}>
          {children}
        </div>
      </dialog>
      <button
        className="qr-magnify"
        type="button"
        onClick={() => {
          live.current!.inert = false;
          dialog.current!.showModal();
        }}
      >
        <span>
          <Maximize2 size={14} aria-hidden />
          {label}
        </span>
      </button>
    </div>
  );
}
