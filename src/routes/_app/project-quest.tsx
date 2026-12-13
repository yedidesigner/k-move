import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { lazy, Suspense } from "react";
import { Spinner } from "@/components/lms";
const ProjectQuest = lazy(() => import("@/quest/app/Workspace"));

export const Route = createFileRoute("/_app/project-quest")({
  head: () => ({
    meta: [
      { title: "PROJECT QUEST · 프로젝트 일정 | K-MOVE LMS" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: QuestRoute,
});

function QuestRoute() {
  const { user, status, isStudentPreview, canUseQuest } = useAuth();
  if (!user || !canUseQuest)
    return (
      <div className="p-8 text-center">
        <p>이 페이지는 K-MOVE 정규 수강생과 강사만 이용할 수 있습니다.</p>
        <Link className="underline" to="/">
          LMS 홈
        </Link>
      </div>
    );
  return (
    <Suspense fallback={<Spinner label="프로젝트를 불러오는 중" />}>
      <ProjectQuest
        key={user.id + ":" + status + ":" + String(isStudentPreview)}
        preview={isStudentPreview}
        instructor={status === "instructor"}
      />
    </Suspense>
  );
}
