import { createFileRoute } from "@tanstack/react-router";
import { DailyFeed } from "@/components/DailyFeed";

export const Route = createFileRoute("/_app/feed")({
  head: () => ({
    meta: [{ title: "OUR SPACE · 우리의 일상 | K-Move LMS" }, { name: "robots", content: "noindex" }],
  }),
  component: DailyFeed,
});
