import { isNotebook, notebookUser } from "./notebook-fixture";
const params = new URLSearchParams(location.search);
export const isInstructor = params.has("teacher");
export const isStudy = !isInstructor && params.has("study");
export const isCollection = !isStudy && !isInstructor && params.has("collection");

export const isLibrary = params.has("library") || params.has("resources") || isCollection;
export const PageTitle = () => null;
export const isServiceCaseGuide = () => false;
export const matchesServiceCase = () => false;
export const ServiceCaseShortcut = () => null;
export const ServiceCaseStudies = () => null;
const n = Number(params.get("student"));
export const student = (
  !isStudy && !isInstructor && Number.isInteger(n) && n > 0 && n <= 15 ? n : 1
)
  .toString()
  .padStart(2, "0");
export const RelatedDesignGuides = () => null;
export const useNavigate = () => () => {
  location.href = "./index.html";
};
export const useAuth = () => ({
  user: {
    id: isNotebook
      ? notebookUser
      : isCollection
        ? "offline-collection-07"
        : isStudy
          ? "offline-study-01"
          : "offline-quest-" + student,
    user_metadata: {
      username: isInstructor
        ? "테스트 강사"
        : student === "01"
          ? "수강생K"
          : "가상 학생 " + student,
    },
  },
  status: isInstructor ? "instructor" : "student",
  hasCourseEnrollment: true,
  canUseQuest: true,
  isStudentPreview: false,
  isPreviewDemo: false,
});
export const useClassroom = () => ({ context: null });
export const getSupabase = () => {
  throw Error("오프라인 프리뷰에서는 서버를 사용할 수 없습니다.");
};
export const isSupabaseConfigured = () => false;
export const Spinner = ({ label }: { label: string }) => <p>{label}</p>;
export const Link = () => <a href="./index.html">테스트 홈</a>;
