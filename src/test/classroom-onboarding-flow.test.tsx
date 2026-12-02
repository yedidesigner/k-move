import type { ComponentType, ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.profile }) }) }),
    rpc: mocks.rpc,
  }),
}));
vi.mock("@/lib/classrooms", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/classrooms")>()),
  listClassroomLessons: mocks.lessons,
}));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

const PasswordPage = PasswordRoute.options.component as ComponentType;
const account = {
  id: "20000000-0000-4000-8000-000000000001",
  email: "internal-test@login.kmove.local",
  app_metadata: { kmove_classroom_managed: true, kmove_classroom_test: true },
  user_metadata: { username: "수강생K" },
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
            id: "class-k",
            slug: "class-k",
            title: "K 프로젝트 테스트 교실",
            kind: "project",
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
function StudentFlow() {
  const auth = useAuth();
  if (auth.status === "loading") return <p>로그인 확인 중</p>;
  if (auth.status === "error") return <p role="alert">{auth.errorDetail}</p>;
  return auth.needsPinSetup ? (
    <PasswordPage />
  ) : (
    <ClassroomLearningGate variant="home">
      <p>기존 과정 홈</p>
    </ClassroomLearningGate>
  );
}
function renderFlow() {
  return render(
    <AuthProvider>
      <ClassroomProvider>
        <StudentFlow />
      </ClassroomProvider>
    </AuthProvider>,
  );
}
beforeEach(() => {
  mocks.needsPin = true;
  mocks.listener = null;
  mocks.getSession
    .mockReset()
    .mockResolvedValue({ data: { session: { user: account } }, error: null });
  mocks.profile.mockReset().mockResolvedValue({
    data: {
      role: "student",
      username: "수강생K",
      kmove_enrollments: [],
      kmove_classroom_accounts: [{ is_test: true, enabled: true }],
    },
    error: null,
  });
  mocks.rpc.mockReset().mockImplementation(async (name: string) => {
    if (name === "kmove_classroom_needs_pin") return { data: mocks.needsPin, error: null };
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
  it("reloads the classroom context after USER_UPDATED verifies the personal PIN", async () => {
    renderFlow();
    await screen.findByRole("heading", { name: "최초 비밀번호 설정" });
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith("kmove_classroom_context"));
    expect(mocks.lessons).not.toHaveBeenCalled();
    await setPersonalPin();
    expect(
      await screen.findByRole("heading", { name: "K 프로젝트 테스트 교실" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "HOME" })).toBeInTheDocument();
    expect(screen.queryByText("기존 과정 홈")).not.toBeInTheDocument();
    expect(mocks.updateUser).toHaveBeenCalledExactlyOnceWith({ password: "Kmove:2479" });
    expect(
      mocks.rpc.mock.calls.filter(([name]) => name === "kmove_classroom_needs_pin"),
    ).toHaveLength(2);
    expect(
      mocks.rpc.mock.calls.filter(([name]) => name === "kmove_classroom_context"),
    ).toHaveLength(2);
    expect(mocks.lessons).toHaveBeenCalledExactlyOnceWith("class-k");
  });

  it("ignores the old pre-setup response if it arrives after the enabled classroom", async () => {
    let finishOld!: (value: { data: ClassroomContext; error: null }) => void;
    let contextReads = 0;
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "kmove_classroom_needs_pin") return { data: mocks.needsPin, error: null };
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
      await screen.findByRole("heading", { name: "K 프로젝트 테스트 교실" }),
    ).toBeInTheDocument();
    await act(async () => {
      finishOld({ data: classroomContext(false), error: null });
    });
    expect(screen.getByRole("heading", { name: "HOME" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "K 프로젝트 테스트 교실" })).toBeInTheDocument();
    expect(screen.queryByText("교실 이용이 비활성화되어 있습니다.")).not.toBeInTheDocument();
  });
});
