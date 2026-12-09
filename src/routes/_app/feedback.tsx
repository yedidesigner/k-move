import { useAuth } from "@/lib/auth";
import { createFileRoute } from "@tanstack/react-router";
import { AssignmentWorkspace } from "@/components/instructor/AssignmentWorkspace";
import { ClassroomCommunity } from "@/components/ClassroomCommunity";
import { useClassroom } from "@/lib/classroom-context";

export const Route = createFileRoute("/_app/feedback")({
  head: () => ({
    meta: [{ title: "FEEDBACK | K-Move LMS" }, { name: "robots", content: "noindex" }],
  }),
  component: FeedbackPage,
});

function FeedbackPage() {
  const { context } = useClassroom();
  const { hasCourseEnrollment } = useAuth();
  if (context?.role === "student" && context.managed && !hasCourseEnrollment) return <ClassroomCommunity feedbackOnly />;
  return <AssignmentWorkspace presentation="feedback" />;
}
