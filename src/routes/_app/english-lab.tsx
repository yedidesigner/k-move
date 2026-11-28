import { createFileRoute } from "@tanstack/react-router";
import { EnglishProjectLinks } from "@/components/EnglishProjectLinks";
import { PageTitle } from "@/components/lms";

export const Route = createFileRoute("/_app/english-lab")({
  validateSearch: (s): { app?: string } => ({ app: typeof s.app === "string" ? s.app : undefined }),
  head: () => ({ meta: [{ title: "영어 학습 프로젝트 | K-MOVE" }] }),
  component: EnglishLab,
});
function EnglishLab() {
  const { app } = Route.useSearch();
  return (
    <>
      <PageTitle title="영어 학습 프로젝트" />
      <div className="mt-6">
        <EnglishProjectLinks selected={app} />
      </div>
    </>
  );
}
