import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "@/lib/auth";
import { ClassroomProvider } from "@/lib/classroom-context";
import { ClassroomLearningGate } from "@/components/ClassroomLearning";
import { Route as PasswordRoute } from "@/routes/_app/password";
import type { ClassroomContext } from "@/lib/classrooms";

const mocks = vi.hoisted(() => ({
  needsPin: true,
  getSession: vi.fn(),
  profile: vi.fn(),
  enrollment: vi.fn(),
  rpc: vi.fn(),
  updateUser: vi.fn(),
  lessons: vi.fn(),
  unsubscribe: vi.fn(),
  listener: null as null | ((event: string, session: { user: object } | null) => void),
}));
vi.mock("@/lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  signOutSupabase: vi.fn(),
  getSupabase: () => ({
    auth: {
      getSession: mocks.getSession,
      updateUser: mocks.updateUser,
      onAuthStateChange: (listener: NonNullable<typeof mocks.listener>) => {
        mocks.listener = listener;
        return { data: { subscription: { unsubscribe: mocks.unsubscribe } } };
      },
    },
    from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: table === "kmove_test_enrollments" ? mocks.enrollment : mocks.profile }) }) }),
    rpc: mocks.rpc,
  }),
}));
vi.mock("@/lib/classrooms", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/classrooms")>()),
  listClassroomLessons: mocks.lessons,
}));
const PasswordPage = PasswordRoute.options.component!;
const account = {
  id: "20000000-0000-4000-8000-000000000001",
  email: "internal-test@login.kmove.local",
  app_metadata: { kmove_classroom_managed: true, kmove_classroom_test: true },
  user_metadata: { username: "수강생C" },
};
function classroomContext(enabled: boolean): ClassroomContext {
  return {
    managed: true,
    enabled,
    is_test: true,
    role: "student",
    classes: enabled
      ? [
          {
            id: "class-c",
            slug: "class-c",
            title: "C 코호트 테스트 교실",
            kind: "cohort",
            is_test: true,
            cohort_label: "",
            legacy_course: false,
            subject: "디자인",
            status: "active",
            created_at: "2026-12-02",
          },
        ]
      : [],
  };
}
function AuthenticatedRoutes() {
  const auth = useAuth();
  if (auth.status === "loading") return <p>로그인 확인 중</p>;
  if (auth.status === "error") return <p role="alert">{auth.errorDetail}</p>;
  return <Outlet />;
}
function renderFlow() {
  const rootRoute = createRootRoute({
    component: () => (
      <AuthProvider>
        <ClassroomProvider>
          <AuthenticatedRoutes />
        </ClassroomProvider>
      </AuthProvider>
    ),
  });
  const passwordRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/password",
    component: PasswordPage,
  });
  const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => (
      <ClassroomLearningGate variant="home">
        <p>기존 과정 홈</p>
      </ClassroomLearningGate>
    ),
  });
  const history = createMemoryHistory({ initialEntries: ["/password"] });
  const router = createRouter({
    routeTree: rootRoute.addChildren([passwordRoute, homeRoute]),
    history,
    defaultPendingMinMs: 0,
  });
  return { ...render(<RouterProvider router={router} />), router, history };
}
beforeEach(() => {
  mocks.enrollment.mockReset().mockResolvedValue({ data: null, error: null });
  mocks.needsPin = true;
  mocks.listener = null;
  mocks.getSession
    .mockReset()
    .mockResolvedValue({ data: { session: { user: account } }, error: null });
  mocks.profile.mockReset().mockResolvedValue({
    data: {
      role: "student",
      username: "수강생C",
      kmove_enrollments: [],
      kmove_classroom_accounts: [{ is_test: true, enabled: true }],
    },
    error: null,
  });
  mocks.rpc.mockReset().mockImplementation(async (name: string) => {
    if (name === "kmove_classroom_needs_pin") return { data: mocks.needsPin, error: null };
    if (name === "kmove_can_use_daily_feed") return { data: true, error: null };
    if (name === "kmove_classroom_context")
      return { data: classroomContext(!mocks.needsPin), error: null };
    throw new Error(`Unexpected RPC: ${name}`);
  });
  mocks.updateUser.mockReset().mockImplementation(async () => {
    mocks.needsPin = false;
    mocks.listener?.("USER_UPDATED", { user: account });
    return { data: { user: account }, error: null };
  });
  mocks.lessons.mockReset().mockResolvedValue([]);
});
afterEach(cleanup);

async function setPersonalPin() {
  await screen.findByRole("heading", { name: "최초 비밀번호 설정" });
  fireEvent.change(screen.getByLabelText("새 비밀번호", { exact: true }), {
    target: { value: "2479" },
  });
  fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), { target: { value: "2479" } });
  fireEvent.click(screen.getByRole("button", { name: "비밀번호 설정" }));
}

describe("최초 PIN 설정 후 교실 HOME 연결", () => {
  it.each(["regular", "private"])("opens the current course home after PIN verification for a %s test enrollment", async (student_type) => {
    mocks.enrollment.mockResolvedValue({ data: { student_type, status: "active" }, error: null });
    const { router } = renderFlow();
    await setPersonalPin();
    expect(await screen.findByText("기존 과정 홈")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    expect(mocks.lessons).not.toHaveBeenCalled();
  });

  it("automatically replaces /password with HOME after USER_UPDATED verifies the personal PIN", async () => {
    const { router, history } = renderFlow();
    await screen.findByRole("heading", { name: "최초 비밀번호 설정" });
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith("kmove_classroom_context"));
    expect(mocks.lessons).not.toHaveBeenCalled();
    await setPersonalPin();
    expect(
      await screen.findByRole("heading", { name: "C 코호트 테스트 교실" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "HOME" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    expect(history.location.pathname).toBe("/");
    expect(history.length).toBe(1);
    expect(screen.queryByLabelText("새 비밀번호", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "LMS 시작하기" })).not.toBeInTheDocument();
    expect(screen.queryByText("기존 과정 홈")).not.toBeInTheDocument();
    expect(mocks.updateUser).toHaveBeenCalledExactlyOnceWith({ password: "Kmove:2479" });
    expect(
      mocks.rpc.mock.calls.filter(([name]) => name === "kmove_classroom_needs_pin"),
    ).toHaveLength(2);
    expect(
      mocks.rpc.mock.calls.filter(([name]) => name === "kmove_classroom_context"),
    ).toHaveLength(2);
    expect(mocks.lessons).toHaveBeenCalledExactlyOnceWith("class-c", true);
  });

  it("stays on /password without a repeated form until the server confirms the saved PIN", async () => {
    let finishVerification!: (value: { data: boolean; error: null }) => void;
    let pinReads = 0;
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "kmove_classroom_needs_pin") {
        pinReads++;
        if (pinReads === 1) return { data: true, error: null };
        return new Promise((resolve) => {
          finishVerification = resolve;
        });
      }
      if (name === "kmove_can_use_daily_feed") return { data: true, error: null };
    if (name === "kmove_classroom_context")
        return { data: classroomContext(!mocks.needsPin), error: null };
      throw new Error(`Unexpected RPC: ${name}`);
    });
    const { router, history } = renderFlow();
    await setPersonalPin();
    await waitFor(() => expect(pinReads).toBe(2));
    expect(screen.getByRole("status")).toHaveTextContent("비밀번호를 설정했습니다");
    expect(router.state.location.pathname).toBe("/password");
    expect(screen.queryByRole("heading", { name: "HOME" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("새 비밀번호", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("새 비밀번호 확인")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "비밀번호 설정" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "LMS 시작하기" })).not.toBeInTheDocument();
    expect(mocks.lessons).not.toHaveBeenCalled();

    await act(async () => {
      finishVerification({ data: false, error: null });
    });
    expect(await screen.findByRole("heading", { name: "HOME" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    expect(history.length).toBe(1);
    expect(mocks.updateUser).toHaveBeenCalledTimes(1);
  });

  it("does not open HOME when the post-save PIN verification fails", async () => {
    let pinReads = 0;
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "kmove_classroom_needs_pin") {
        pinReads++;
        return pinReads === 1
          ? { data: true, error: null }
          : { data: null, error: new Error("verification unavailable") };
      }
      if (name === "kmove_can_use_daily_feed") return { data: true, error: null };
    if (name === "kmove_classroom_context") return { data: classroomContext(false), error: null };
      throw new Error(`Unexpected RPC: ${name}`);
    });
    const { router } = renderFlow();
    await setPersonalPin();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "비밀번호 설정 상태를 확인하지 못했습니다",
    );
    expect(router.state.location.pathname).toBe("/password");
    expect(screen.queryByRole("heading", { name: "HOME" })).not.toBeInTheDocument();
    expect(mocks.lessons).not.toHaveBeenCalled();
  });

  it("ignores the old pre-setup response if it arrives after the enabled classroom", async () => {
    let finishOld!: (value: { data: ClassroomContext; error: null }) => void;
    let contextReads = 0;
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "kmove_classroom_needs_pin") return { data: mocks.needsPin, error: null };
      if (name === "kmove_can_use_daily_feed") return { data: true, error: null };
    if (name === "kmove_classroom_context") {
        contextReads++;
        if (contextReads === 1)
          return new Promise((resolve) => {
            finishOld = resolve;
          });
        return { data: classroomContext(true), error: null };
      }
      throw new Error(`Unexpected RPC: ${name}`);
    });
    renderFlow();
    await waitFor(() => expect(contextReads).toBe(1));
    await setPersonalPin();
    expect(
      await screen.findByRole("heading", { name: "C 코호트 테스트 교실" }),
    ).toBeInTheDocument();
    await act(async () => {
      finishOld({ data: classroomContext(false), error: null });
    });
    expect(screen.getByRole("heading", { name: "HOME" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "C 코호트 테스트 교실" })).toBeInTheDocument();
    expect(screen.queryByText("교실 이용이 비활성화되어 있습니다.")).not.toBeInTheDocument();
  });
});
