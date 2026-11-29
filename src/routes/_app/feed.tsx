import { createFileRoute } from "@tanstack/react-router";
import { DailyFeed } from "@/components/DailyFeed";

export const Route = createFileRoute("/_app/feed")({
  head: () => ({
    meta: [{ title: "일상 사진 | K-Move LMS" }, { name: "robots", content: "noindex" }],
  }),
  component: DailyFeed,
});
