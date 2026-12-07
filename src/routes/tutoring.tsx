import { createFileRoute } from "@tanstack/react-router";
import { TutoringWeekPage } from "@/components/TutoringWeekPage";

export const Route = createFileRoute("/tutoring")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "TUTORING 수업 일정 | K-Move LMS" },
      { name: "description", content: "개인과외의 주간 운영 시간과 3시간 수업 일정을 확인하세요." },
    ],
  }),
  component: TutoringWeekPage,
});
