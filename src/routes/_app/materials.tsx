import { useEffect, useState } from "react";
import { getInstructorCaseCatalog, InstructorCaseFile } from "@/components/InstructorCaseAssets";
import type { InstructorCaseCatalog } from "@/components/ServiceCaseStudies";
import { createFileRoute } from "@tanstack/react-router";
import { StudyMaterials } from "@/components/StudyMaterials";
import { AI_CORE_ID } from "@/data/ai-core-guide";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_app/materials")({
  validateSearch: (search: Record<string, unknown>): { guide?: string; caseFile?: string } => {
    const guide = search["guide"];
    const caseFile = search["caseFile"];
    return {
      ...(typeof guide === "string" && /^[a-z0-9-]{1,100}$/.test(guide) ? { guide } : {}),
      ...(typeof caseFile === "string" &&
      /^[a-zA-Z0-9_-]{1,100}\.(pdf|html|jpg|zip)$/.test(caseFile)
        ? { caseFile }
        : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "RESOURCES | K-Move LMS" },
      {
        name: "description",
        content: "디자인 이론을 주제별로 연결하고 설계 판단과 자신의 작업에 적용하는 학습자료",
      },
    ],
  }),
  component: MaterialsPage,
});

function MaterialsPage() {
  const { status, isStudentPreview } = useAuth();
  const instructor = status === "instructor" && !isStudentPreview;
  const { guide, caseFile } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [catalog, setCatalog] = useState<InstructorCaseCatalog>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setCatalog(undefined);
    setFailed(false);
    if (instructor && !caseFile) {
      getInstructorCaseCatalog(controller.signal)
        .then((value) => {
          if (!controller.signal.aborted) setCatalog(value);
        })
        .catch(() => {
          if (!controller.signal.aborted) setFailed(true);
        });
    }
    return () => controller.abort();
  }, [instructor, caseFile, attempt]);
  if (caseFile && instructor) return <InstructorCaseFile key={caseFile} name={caseFile} />;
  if (instructor && guide?.startsWith("service-case-") && !catalog && !failed)
    return <p role="status">수업 자료를 불러오는 중…</p>;
  return (
    <>
      {instructor && (
        <div className="mb-5 flex flex-wrap justify-end gap-2">
          {guide === AI_CORE_ID && (
            <a
              href="https://www.figma.com/design/04jIsupw7lTp2beJOzmpks/?node-id=80-2"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center border border-neutral-300 px-4 text-sm font-medium"
            >
              Figma 강의 원본 열기
            </a>
          )}
          <a
            href="/admin?tab=content&type=guide"
            className="inline-flex min-h-11 items-center border border-neutral-300 px-4 text-sm font-medium"
          >
            학습자료 편집
          </a>
          <a
            href="/admin?tab=content&type=path"
            className="inline-flex min-h-11 items-center border border-neutral-300 px-4 text-sm font-medium"
          >
            학습 순서 관리
          </a>
        </div>
      )}
      {instructor && failed && (
        <p role="alert" className="mb-4 text-sm">
          강사용 사례를 불러오지 못했습니다.{" "}
          <button type="button" className="underline" onClick={() => setAttempt((n) => n + 1)}>
            다시 시도
          </button>
        </p>
      )}
      <StudyMaterials
        caseCatalog={instructor ? catalog : undefined}
        guideId={caseFile ? "unavailable" : guide}
        onGuideChange={(id) => {
          void navigate({ search: id ? { guide: id } : {} });
        }}
      />
    </>
  );
}
