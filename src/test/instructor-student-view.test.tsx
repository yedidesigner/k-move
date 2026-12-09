import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { InstructorView } from "@/components/InstructorView";
import { AuthProvider, instructorViewKey, useAuth } from "@/lib/auth";
import { requestEditorExit } from "@/lib/editor-exit-guard";

vi.mock("@tanstack/react-router", () => ({
  useLocation: () => ({ pathname: "/" }),
  useNavigate: () => vi.fn(),
}));
vi.mock("@/lib/editor-exit-guard", () => ({ requestEditorExit: vi.fn() }));
vi.mock("@/lib/supabase", () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    rpc: async () => ({ data: true, error: null }),
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "teacher" } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { role: "instructor", username: "강예지" } }),
        }),
      }),
    }),
  }),
}));

function Workspace() {
  const auth = useAuth();
  return (
    <output>
      {[
        auth.user?.id,
        auth.status,
        auth.studentPreviewTrack,
        auth.canUseDailyFeed && "feed",
        auth.hasCourseEnrollment && "course",
        auth.hasClassroomAccount && "classroom",
      ]
        .filter(Boolean)
        .join("/")}
    </output>
  );
}
function Screen() {
  const auth = useAuth();
  return (
    auth.canChooseView && (
      <InstructorView session="session">
        <Workspace />
      </InstructorView>
    )
  );
}
const mount = () =>
  render(
    <AuthProvider>
      <Screen />
    </AuthProvider>,
  );
const selector = () => screen.getByRole("combobox", { name: "수강생 테마" });

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(requestEditorExit).mockReset().mockResolvedValue(true);
});
afterEach(cleanup);

it("starts in K, switches the same verified teacher between tracks and restores this tab on reload", async () => {
  const page = mount();
  fireEvent.click(await screen.findByRole("button", { name: /학생용/ }));
  expect(selector()).toHaveValue("K");
  expect(screen.getByText("teacher/student/K/feed/course")).toBeInTheDocument();
  fireEvent.change(selector(), { target: { value: "T" } });
  await screen.findByText("teacher/student/T/feed/course");
  fireEvent.change(selector(), { target: { value: "C" } });
  await screen.findByText("teacher/student/C/feed/classroom");
  page.unmount();
  mount();
  await screen.findByText("teacher/student/C/feed/classroom");
  expect(selector()).toHaveValue("C");
  fireEvent.click(screen.getByRole("button", { name: "화면 전환" }));
  fireEvent.click(await screen.findByRole("button", { name: /강사용/ }));
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(screen.getByText("teacher/instructor/feed")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "화면 전환" }));
  fireEvent.click(await screen.findByRole("button", { name: /학생용/ }));
  expect(selector()).toHaveValue("K");
});

it("upgrades an existing student preview to K and respects a cancelled switch", async () => {
  sessionStorage.setItem(
    instructorViewKey,
    JSON.stringify({ session: "session", view: "student" }),
  );
  vi.mocked(requestEditorExit).mockResolvedValue(false);
  mount();
  await screen.findByText("teacher/student/K/feed/course");
  fireEvent.change(selector(), { target: { value: "C" } });
  await waitFor(() => expect(requestEditorExit).toHaveBeenCalledOnce());
  expect(selector()).toHaveValue("K");
  expect(screen.getByText("teacher/student/K/feed/course")).toBeInTheDocument();
});

it("ignores a different sign-in session's saved track", async () => {
  sessionStorage.setItem(
    instructorViewKey,
    JSON.stringify({ session: "older", view: "student", track: "C" }),
  );
  mount();
  expect(await screen.findByRole("button", { name: /학생용/ })).toBeInTheDocument();
  expect(screen.queryByRole("combobox")).toBeNull();
});
