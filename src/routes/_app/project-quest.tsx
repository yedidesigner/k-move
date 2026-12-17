import { createFileRoute, Link } from "@tanstack/react-router";
import { questPreviewOnly } from "@/quest/lib/development-access";
import { useAuth } from "@/lib/auth";
import { lazy, Suspense } from "react";
import { Spinner } from "@/components/lms";
import { useQuestV1 } from "@/quest/lib/quest-provider";
import { loadModeSnapshot } from "@/quest/lib/session-store";
const ProjectQuest = lazy(() => import("@/quest/app/Workspace"));

export const Route = createFileRoute("/_app/project-quest")({
  validateSearch: (input: Record<string, unknown>): { view?: string } => {
    const view = input["view"];
    return typeof view === "string" &&
      ["village", "projects", "shop", "dashboard", "activity", "room", "library"].includes(view)
      ? { view }
      : {};
  },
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
  const quest = useQuestV1();
  const { view } = Route.useSearch();
  const navigate = Route.useNavigate();
  const tabs = ["dashboard", "projects", "activity", "shop", "room", "village", "library"];
  const index = tabs.indexOf(
    quest?.sandbox
      ? (view ?? "village")
      : view === "village" || view === "library"
        ? "projects"
        : (view ?? "projects"),
  );
  if (!user || !canUseQuest || (questPreviewOnly && !quest?.sandbox))
    return (
      <div className="p-8 text-center">
        <p>개발 중인 Project Quest는 강사와 수강생K 테스트 계정만 이용할 수 있습니다.</p>
        <Link className="underline" to="/">
          LMS 홈
        </Link>
      </div>
    );
  return (
    <Suspense fallback={<Spinner label="프로젝트를 불러오는 중" />}>
      <ProjectQuest
        key={user.id + ":" + status + ":" + String(isStudentPreview)}
        initialTab={index === -1 ? 1 : index}
        onTabChange={(n) => {
          const next = tabs[n];
          void navigate({ search: next ? { view: next } : {}, replace: true });
        }}
        onExitToClass={
          questPreviewOnly
            ? undefined
            : () => {
                const lastPath = quest
                  ? loadModeSnapshot(quest.sessionScope).lastClassPath || "/"
                  : "/";
                void navigate({ to: lastPath as "/" });
              }
        }
        sandbox={quest?.sandbox}
        preview={isStudentPreview && !quest?.sandbox}
        instructor={status === "instructor"}
      />
    </Suspense>
  );
}
