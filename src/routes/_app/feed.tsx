import { createFileRoute } from "@tanstack/react-router";
import { PageTitle } from "@/components/lms";
import { useClassroom } from "@/lib/classroom-context";
import { canPreviewTestDailyFeed } from "@/lib/classrooms";
import { DailyFeed } from "@/components/DailyFeed";

export const Route = createFileRoute("/_app/feed")({
  head: () => ({
    meta: [{ title: "OUR SPACE · 우리의 일상 | K-Move LMS" }, { name: "robots", content: "noindex" }],
  }),
  component: FeedPage,
});

function FeedPage() {
  const { context } = useClassroom();
  if (canPreviewTestDailyFeed(context)) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="border-b border-border pb-5">
          <PageTitle title="OUR SPACE" description="우리의 일상" />
        </header>
        <p className="border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          테스트 계정 미리보기입니다. 실제 수강생의 사진과 댓글은 표시되지 않습니다.
        </p>
      </div>
    );
  }
  return <DailyFeed />;
}
