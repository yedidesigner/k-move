import { createRoot } from "react-dom/client";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { WeekSixWorkbook } from "@/components/WeekSixResources";
import { FeedbackAttachments } from "@/components/FeedbackAttachments";
import { ThemeSelect } from "@/components/ThemeSelect";
import {
  AFTER_THEME,
  LIQUID_GLASS_BASIC_THEME,
  LIQUID_GLASS_COLOR_THEME,
  LIQUID_GLASS_V2_THEME,
  setTheme,
  syncStoredTheme,
} from "@/lib/theme";
import "@/styles.css";

syncStoredTheme();
const previewUrl = new URL(window.location.href);
const requestedTheme = previewUrl.searchParams.get("theme");
if (
  requestedTheme &&
  [
    AFTER_THEME,
    LIQUID_GLASS_BASIC_THEME,
    LIQUID_GLASS_COLOR_THEME,
    LIQUID_GLASS_V2_THEME,
    "Liquid Class_basic",
    "Liquid Class_color",
    "LiquidGlass_261127",
  ].includes(requestedTheme)
) {
  setTheme(requestedTheme);
  previewUrl.searchParams.delete("theme");
  window.history.replaceState(window.history.state, "", previewUrl);
}

const root = createRootRoute({
  component: () => (
    <div data-lms-shell className="min-h-screen">
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <p className="mb-4 text-xs text-neutral-600">
          로컬 미리보기 · 실제 계정과 제출 데이터에 연결되지 않습니다.
        </p>
        <div className="mb-4 flex flex-wrap items-center gap-4">
          <ThemeSelect />
          <a href="/themes.html" className="text-sm text-primary underline">
            전체 화면 테마 비교
          </a>
        </div>
        <Outlet />
      </main>
    </div>
  ),
});
const index = createRoute({
  getParentRoute: () => root,
  path: "/",
  beforeLoad: () => {},
  component: () => <Link to="/sessions/S06">6주차 열기</Link>,
});
const workbook = createRoute({
  getParentRoute: () => root,
  path: "/sessions/S06",
  component: () => (
    <>
      <p className="text-xs font-semibold text-neutral-600">CLASS 06 · 단계별 실습 워크북</p>
      <h1 className="mt-2 text-2xl font-bold sm:text-3xl">6회차 · 개인 프로젝트</h1>
      <WeekSixWorkbook userId={null} />
    </>
  ),
});
const feedback = createRoute({
  getParentRoute: () => root,
  path: "/feedback",
  component: () => (
    <>
      <Link to="/sessions/S06" className="text-sm underline">
        6주차 워크북으로 돌아가기
      </Link>
      <h1 className="my-4 text-2xl font-bold">6회차 과제와 피드백</h1>
      <section id="feedback-materials-title" className="pt-4">
        <h2 className="mb-4 text-lg font-semibold">과제와 피드백 자료 업로드</h2>
        <FeedbackAttachments
          studentId="local-preview"
          week={6}
          userId="local-preview"
          instructor={false}
          uploadDisabled
        />
      </section>
    </>
  ),
});
const router = createRouter({ routeTree: root.addChildren([index, workbook, feedback]) });
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
