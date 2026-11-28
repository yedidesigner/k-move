import { EnglishProjectLinks } from "@/components/EnglishProjectLinks";
import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { PageTitle } from "@/components/lms";
import { YEDI_DESIGN_LINKS } from "@/data/yedi-learning-links";

export const Route = createFileRoute("/_app/design-by-yedi")({
  head: () => ({
    meta: [
      { title: "Design by YEDI | K-Move LMS" },
      { name: "description", content: "강사가 직접 제작한 AI·디자인 학습 사이트" },
      { property: "og:title", content: "Design by YEDI" },
      { property: "og:description", content: "강사가 직접 제작한 AI·디자인 학습 사이트" },
    ],
  }),
  component: DesignByYedi,
});

function DesignByYedi() {
  return (
    <>
      <header className="mb-7 border-b border-border pb-5">
        <PageTitle
          title="Design by YEDI"
          description="강사가 직접 제작한 AI·디자인 학습 사이트를 모아둔 공간입니다."
        />
      </header>
      <div className="divide-y divide-border border-y border-border bg-card">
        {YEDI_DESIGN_LINKS.map((item) => (
          <a
            key={item.url}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-28 items-center justify-between gap-5 px-5 py-6 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 sm:px-7"
          >
            <span className="min-w-0">
              <span className="block break-words text-lg font-semibold">{item.name}</span>
              <span className="mt-1 block break-keep text-sm text-muted-foreground">
                {item.desc}
              </span>
            </span>
            <ExternalLink
              className="h-5 w-5 shrink-0 text-foreground"
              aria-label="새 탭에서 열기"
            />
          </a>
        ))}
      </div>
      <section className="mt-12">
        <h2 className="mb-3 text-lg font-semibold">영어 학습 프로젝트</h2>
        <EnglishProjectLinks />
      </section>
    </>
  );
}
