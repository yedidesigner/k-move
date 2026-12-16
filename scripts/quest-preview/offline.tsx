export const isStudy = location.search === "?study";
export const isInstructor = location.search === "?teacher";
export const useAuth = () => ({
  user: {
    id: isStudy ? "offline-study-01" : "offline-quest-01",
    user_metadata: { username: isInstructor ? "테스트 강사" : "수강생K" },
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
