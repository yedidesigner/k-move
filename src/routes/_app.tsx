import { createFileRoute, Navigate, Outlet, useLocation, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { InstructorView } from "@/components/InstructorView";
import { AppShell } from "@/components/AppShell";
import { Spinner } from "@/components/lms";
import { AuthRedirect, englishDestination } from "@/components/AuthRedirect";
import { useAuth } from "@/lib/auth";
import { PublishedContentProvider } from "@/lib/published-content";
import { ClassroomProvider, useClassroom } from "@/lib/classroom-context";
import { questPreviewOnly } from "@/quest/lib/development-access";
import { QuestProvider } from "@/quest/lib/quest-provider";
import { PreviewDemoHelper } from "@/components/quest/PreviewDemoHelper";

export const Route = createFileRoute("/_app")({
  ssr: false,
  component: AppLayout,
});

function AppLayout() {
  const { status, user, canChooseView } = useAuth();
  if (status === "loading") return <Spinner />;
  if (canChooseView && user) {
    const session = user.id + ":" + (user.last_sign_in_at ?? "");
    return <InstructorView key={session} session={session}><ProtectedWorkspace /></InstructorView>;
  }
  return <ProtectedWorkspace />;
}

function ProtectedWorkspace() {
  const { status, user, canUseQuest, signOut, needsPinSetup, isStudentPreview, studentPreviewTrack, canUseDailyFeed, hasClassroomAccount } = useAuth();
  const location = useLocation();
  const activeRoute = useRouterState({ select: state => state.matches.at(-1)?.routeId });
  const path = location.pathname.replace(/\/+$/, "");
  if (status === "loading") return <Spinner />;
  // The authenticated Quest deployment never mounts LMS editors or live class providers.
  if (questPreviewOnly && (status === "student" || status === "instructor")) {
    const logout = <button type="button" className="px-3 py-2 underline" onClick={() => void signOut()}>로그아웃</button>;
    if (!canUseQuest) return (
      <main className="p-8 text-center">
        <p>개발 중인 Quest에 접근할 수 없습니다. 수업은 기존 LMS에서 이용해 주세요.</p>
        <a className="underline" href="https://k-move.vercel.app/">운영 LMS 열기</a> {logout}
      </main>
    );
    if (path !== "/project-quest") return <Navigate to="/project-quest" search={{ view: "village" }} replace />;
    if (activeRoute !== "/_app/project-quest") return <Spinner />;
    return (
      <QuestProvider key={`${user?.id}:${status}:${isStudentPreview}`}>
        <div className="flex flex-wrap items-center justify-center gap-2 bg-amber-50 px-3 text-sm text-stone-900">
          <strong>{isStudentPreview ? "학생용 K 체험" : status === "instructor" ? "강사용 테스트" : "수강생K 테스트 계정"}</strong>
          <span>{isStudentPreview ? "이 탭에서만 저장" : "이 브라우저에만 저장"} · 연습용 명단 · 운영 기록 미반영</span>
          {logout}
        </div>
        <Outlet />
      </QuestProvider>
    );
  }
  if (isStudentPreview) {
    if (["/admin", "/password"].includes(path) || (path === "/feed" && !canUseDailyFeed))
      return <AuthRedirect to="/" />;
    if (path === "/english-lab" && studentPreviewTrack === "C")
      return <AuthRedirect to="/sessions" />;
  }
  if (status === "student" && needsPinSetup && location.pathname.replace(/\/+$/, "") !== "/password") {
    return <AuthRedirect to="/password" />;
  }
  if (
    (status === "student" || status === "instructor") &&
    location.pathname === "/english-lab" &&
    ["arcade", "mew", "giu"].includes(new URLSearchParams(location.searchStr).get("app") ?? "")
  )
    return hasClassroomAccount ? (
      <ClassroomProvider key={user?.id}>
        <ClassroomRouteGuard><Outlet /></ClassroomRouteGuard>
      </ClassroomProvider>
    ) : <Outlet />;
  if (status === "student" || status === "instructor")
    return (
      <ClassroomProvider key={`${user?.id}:${status}:${isStudentPreview}`}>
      <PublishedContentProvider key={`${user?.id}:${status}`}>
      <QuestProvider key={`${user?.id}:${status}:${isStudentPreview}`}>
        <AppShell key={`${user?.id}:${status}`}>
            <ClassroomRouteGuard>
              <Outlet />
            </ClassroomRouteGuard>
        </AppShell>
        <PreviewDemoHelper />
      </QuestProvider>
      </PublishedContentProvider>
      </ClassroomProvider>
    );
  const english = location.pathname === "/english-lab"
    ? englishDestination(new URLSearchParams(location.searchStr).get("app")) ?? "all"
    : undefined;
  return <AuthRedirect to="/login" english={english} />;
}

function ClassroomRouteGuard({ children }: { children: ReactNode }) {
  const { status, needsPinSetup, hasCourseEnrollment } = useAuth();
  const { loading, error, context, reload } = useClassroom();
  const location = useLocation();
  // Password setup and recovery must remain reachable even while class access is disabled.
  if (location.pathname.replace(/\/+$/, "") === "/password") return <>{children}</>;
  if (loading) return <Spinner label="내 수업을 확인하는 중" />;
  if (error)
    return (
      <div role="alert" className="border p-6">
        <p>{error}</p>
        <button className="mt-4 min-h-11 border px-4" onClick={() => void reload()}>
          다시 시도
        </button>
      </div>
    );
  if (status === "student" && context?.managed) {
    if (needsPinSetup) return <AuthRedirect to="/password" />;
    if (!context.enabled)
      return (
        <div className="border p-6">
          <h1 className="text-xl font-bold">수업 이용 준비 중</h1>
          <p className="mt-3">
            강사가 수업 이용 상태를 확인하고 있습니다. 잠시 후 다시 접속해 주세요.
          </p>
        </div>
      );
    if (!hasCourseEnrollment && (/^\/sessions\/.+/.test(location.pathname) || (location.pathname === "/english-lab" && !context.classes.some((c) => c.kind === "tutoring"))))
      return <AuthRedirect to="/sessions" />;
  }
  return <>{children}</>;
}
