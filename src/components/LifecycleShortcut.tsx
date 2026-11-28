import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Network } from "lucide-react";
import { usePublishedContent } from "@/lib/published-content";
import { LIFECYCLE_GUIDE_ID } from "@/data/resource-collections";

export function LifecycleShortcut({ context = "home" }: { context?: "home" | "class" | "reference" }) {
  const { guides } = usePublishedContent();
  const guide = guides.find((item) => item.id === LIFECYCLE_GUIDE_ID);
  if (!guide) return null;
  return (
    <Link to="/materials" search={{ guide: guide.id }} className="my-4 flex min-h-20 items-center justify-between gap-4 border border-border bg-card p-4 text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <Network className="mt-1 size-5 shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wider text-muted-foreground">RESOURCES / VIBE CODING {context === "class" ? "· 공통 학습자료" : ""}</p>
          <p className="mt-1 text-base font-semibold">{guide.title}</p>
          <p className="mt-1 text-xs leading-6 text-muted-foreground">기본·상세 개념 지도 · 발표 모드 · 자유 탐색</p>
        </div>
      </div>
      <ArrowUpRight className="size-5 shrink-0" aria-hidden />
    </Link>
  );
}
