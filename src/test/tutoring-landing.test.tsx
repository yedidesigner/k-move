import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route as Layout } from "@/routes/_app";
import { Route as Home } from "@/routes/_app/index";
import { Route as Login } from "@/routes/login";
import { Route as Password } from "@/routes/_app/password";

const { auth, role, updatePassword } = vi.hoisted(() => ({
  auth: {
    status: "student",
    needsPinSetup: false,
    isPasswordRecovery: false,
    isStudentPreview: false,
    user: null as { id: string; app_metadata: Record<string, unknown> } | null,
  },
  role: vi.fn(),
  updatePassword: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => auth }));
vi.mock("@/lib/supabase", () => ({
  getSupabase: () => ({ auth: { updateUser: updatePassword } }),
}));
vi.mock("@/lib/tutoring-availability", () => ({ getTutoringRole: role }));
vi.mock("@/lib/classroom-context", () => ({
  ClassroomProvider: ({ children }: { children: ReactNode }) => children,
  useClassroom: () => ({ loading: false, context: { managed: true, enabled: true } }),
}));
vi.mock("@/lib/published-content", () => ({
  PublishedContentProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/components/ClassroomLearning", () => ({
  ClassroomLearningGate: () => <p>학생 HOME</p>,
}));
vi.mock("@/components/instructor/InstructorHome", () => ({
  InstructorHome: () => <p>강사 HOME</p>,
}));

function openApp(path: string) {
  const root = createRootRoute();
  const layout = createRoute({
    getParentRoute: () => root,
    id: "_app",
    component: Layout.options.component!,
  });
  const home = createRoute({
    getParentRoute: () => layout,
    path: "/",
    validateSearch: Home.options.validateSearch,
    component: Home.options.component!,
  });
  const password = createRoute({
    getParentRoute: () => layout,
    path: "password",
    validateSearch: Password.options.validateSearch,
    component: Password.options.component!,
  });
  const sessions = createRoute({
    getParentRoute: () => layout,
    path: "sessions",
    component: () => <p>보호된 수업 목록</p>,
  });
  const login = createRoute({
    getParentRoute: () => root,
    path: "login",
    validateSearch: Login.options.validateSearch,
    component: Login.options.component!,
  });
  const tutoring = createRoute({
    getParentRoute: () => root,
    path: "tutoring",
    component: () => <h1>공개 주간 일정</h1>,
  });
  const router = createRouter({
    routeTree: root.addChildren([layout.addChildren([home, password, sessions]), login, tutoring]),
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultPendingMinMs: 0,
  });
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  auth.status = "student";
  auth.needsPinSetup = false;
  auth.isPasswordRecovery = false;
  auth.isStudentPreview = false;
  auth.user = { id: "t-student", app_metadata: {} };
  role.mockReset();
  updatePassword.mockReset();
});
afterEach(cleanup);

describe("공개 일정과 기존 LMS 진입", () => {
  it("opens the public calendar for anonymous visitors at the site's root", async () => {
    auth.status = "signedOut";
    auth.user = null;
    openApp("/");
    expect(await screen.findByText("공개 주간 일정")).toBeVisible();
    expect(role).not.toHaveBeenCalled();
  });
  it("continues to send anonymous private routes to login", async () => {
    auth.status = "signedOut";
    auth.user = null;
    openApp("/sessions?returnTo=tutoring");
    expect(await screen.findByRole("button", { name: "로그인" })).toBeVisible();
    expect(screen.queryByText("보호된 수업 목록")).toBeNull();
    expect(role).not.toHaveBeenCalled();
  });
  it("leads an eligible T student from HOME to the weekly calendar", async () => {
    role.mockResolvedValue("student");
    openApp("/");
    expect(await screen.findByText("공개 주간 일정")).toBeVisible();
    expect(role).toHaveBeenCalledTimes(1);
  });
  it.each(["수강생K", "수강생C", "종료된 T"])("retains the LMS for %s", async (account) => {
    auth.user!.id = account;
    role.mockResolvedValue("ineligible");
    openApp("/login?returnTo=tutoring");
    expect(await screen.findByText("학생 HOME")).toBeVisible();
    expect(screen.queryByText("공개 주간 일정")).toBeNull();
  });
  it("preserves the existing student HOME if the role RPC is unavailable", async () => {
    role.mockRejectedValue(new Error("RPC unavailable"));
    openApp("/");
    expect(await screen.findByText("학생 HOME")).toBeVisible();
    expect(screen.queryByText("공개 주간 일정")).toBeNull();
  });
  it("lets T deliberately open the original HOME from the calendar", async () => {
    role.mockResolvedValue("student");
    openApp("/?view=lms");
    expect(await screen.findByText("학생 HOME")).toBeVisible();
    expect(await screen.findByRole("link", { name: "TUTORING 예약 캘린더" })).toBeVisible();
  });
  it("keeps the instructor's ordinary landing page", async () => {
    auth.status = "instructor";
    openApp("/");
    expect(await screen.findByText("강사 HOME")).toBeVisible();
    expect(role).not.toHaveBeenCalled();
  });
  it("keeps instructor student preview on the original HOME", async () => {
    auth.isStudentPreview = true;
    openApp("/");
    expect(await screen.findByText("학생 HOME")).toBeVisible();
    expect(role).not.toHaveBeenCalled();
  });
  it("returns a T student to the calendar only after PIN setup is verified", async () => {
    auth.needsPinSetup = true;
    role.mockResolvedValue("student");
    updatePassword.mockImplementation(async () => {
      auth.needsPinSetup = false;
      return { error: null };
    });
    const router = openApp("/login?returnTo=tutoring");
    await screen.findByRole("heading", { name: "최초 비밀번호 설정" });
    expect(router.state.location.search).toMatchObject({ returnTo: "tutoring" });
    expect(role).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("새 비밀번호", { exact: true }), {
      target: { value: "8527" },
    });
    fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), { target: { value: "8527" } });
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 설정" }));
    await waitFor(() => expect(screen.getByText("공개 주간 일정")).toBeVisible());
    expect(role).toHaveBeenCalledTimes(1);
  });
  it("ignores arbitrary login return locations", async () => {
    auth.status = "instructor";
    openApp("/login?returnTo=https://example.com/");
    expect(await screen.findByText("강사 HOME")).toBeVisible();
  });
});
