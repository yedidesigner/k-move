import { createFileRoute } from "@tanstack/react-router";
import { EnglishProjectLinks } from "@/components/EnglishProjectLinks";
import { StudentEnglishProject } from "@/components/StudentEnglishProject";
import { PageTitle } from "@/components/lms";

export const Route = createFileRoute("/_app/english-lab")({
  validateSearch: (s): { app?: string } => (typeof s["app"] === "string" ? { app: s["app"] } : {}),
  head: () => ({ meta: [{ title: "영어 학습 프로젝트 | K-MOVE" }] }),
  component: EnglishLab,
});
function EnglishLab() {
  const { app } = Route.useSearch();
  if (app === "arcade" || app === "mew" || app === "giu")
    return <StudentEnglishProject key={app} app={app} />;
  return (
    <>
      <PageTitle title="영어 학습 프로젝트" />
      <div className="mt-6">
        <EnglishProjectLinks selected={app} />
      </div>
    </>
  );
}
