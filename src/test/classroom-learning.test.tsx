import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ClassroomLearningGate } from "@/components/ClassroomLearning";
import type { Classroom, ClassroomContext, ClassroomLesson } from "@/lib/classrooms";

const mocks = vi.hoisted(() => ({
  auth: { status: "student", hasCourseEnrollment: false },
  state: {
    loading: false,
    error: null as string | null,
    context: null as ClassroomContext | null,
    reload: vi.fn(),
  },
  list: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/lib/classroom-context", () => ({ useClassroom: () => mocks.state }));
vi.mock("@/lib/classrooms", () => ({
  listClassroomLessons: mocks.list,
  CLASSROOM_KIND_LABELS: {
    project: "PROJECT · 프로젝트 수업",
    tutoring: "TUTORING · 개인 수업",
    cohort: "COHORT · 기수 수업",
  },
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: { children: ReactNode; to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

function room(id: string, kind: Classroom["kind"] = "project"): Classroom {
  return {
    id,
    slug: id,
    title: `교실 ${id}`,
    kind,
    is_test: true,
    cohort_label: null,
    legacy_course: false,
    subject: "디자인",
    status: "active",
    created_at: "2026-12-02",
  };
}
function lesson(overrides: Partial<ClassroomLesson> = {}): ClassroomLesson {
  return {
    id: "lesson-a",
    class_id: "A",
    title: "공개 수업",
    lesson_date: null,
    body: "학생에게 공개된 내용",
    next_plan: "",
    homework: "",
    resource_urls: [],
    sort_order: 0,
    is_published: true,
    version: 1,
    updated_at: "2026-12-02",
    ...overrides,
  };
}
function gate(variant: "home" | "classes" = "classes") {
  return (
    <ClassroomLearningGate variant={variant}>
      <div>기존 K-MOVE 커리큘럼</div>
    </ClassroomLearningGate>
  );
}
beforeEach(() => {
  mocks.auth.status = "student";
  mocks.auth.hasCourseEnrollment = false;
  mocks.state.loading = false;
  mocks.state.error = null;
  mocks.state.context = {
    managed: true,
    enabled: true,
    is_test: true,
    role: "student",
    classes: [room("A")],
  };
  mocks.state.reload.mockReset().mockResolvedValue(undefined);
  mocks.list.mockReset().mockResolvedValue([]);
});
afterEach(cleanup);

describe("학생 교실 화면", () => {
  it("uses the course curriculum for unmanaged students and course enrollments", () => {
    mocks.state.context!.managed = false;
    const view = render(gate());
    expect(screen.getByText("기존 K-MOVE 커리큘럼")).toBeInTheDocument();
    mocks.state.context!.managed = true;
    mocks.auth.hasCourseEnrollment = true;
    view.rerender(gate());
    expect(screen.getByText("기존 K-MOVE 커리큘럼")).toBeInTheDocument();
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("fails closed when classroom lookup fails, with an explicit retry", () => {
    mocks.state.error = "network unavailable";
    render(gate());
    expect(screen.getByRole("alert")).toHaveTextContent("내 교실 정보를 불러오지 못했습니다");
    expect(screen.queryByText("기존 K-MOVE 커리큘럼")).not.toBeInTheDocument();
    expect(mocks.list).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(mocks.state.reload).toHaveBeenCalledOnce();
  });

  it("does not render either curriculum until the membership lookup resolves", () => {
    mocks.state.loading = true;
    render(gate());
    expect(screen.getByRole("status")).toHaveTextContent("내 교실을 불러오는 중");
    expect(screen.queryByText("기존 K-MOVE 커리큘럼")).not.toBeInTheDocument();
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("blocks disabled accounts before reading any lesson", () => {
    mocks.state.context!.enabled = false;
    render(gate());
    expect(
      screen.getByRole("heading", { name: "교실 이용이 비활성화되어 있습니다." }),
    ).toBeInTheDocument();
    expect(screen.queryByText("기존 K-MOVE 커리큘럼")).not.toBeInTheDocument();
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("does not fall back to global lessons when a managed student has no classroom", () => {
    mocks.state.context!.classes = [];
    render(gate());
    expect(screen.getByText("아직 배정된 교실이 없습니다.")).toBeInTheDocument();
    expect(screen.queryByText("기존 K-MOVE 커리큘럼")).not.toBeInTheDocument();
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("renders only this classroom's published lessons and safe resource links", async () => {
    mocks.list.mockResolvedValue([
      lesson({
        resource_urls: [
          { title: "수업 자료", url: "https://example.com/design" },
          { title: "위험 링크", url: "javascript:alert(1)" },
        ],
      }),
      lesson({ id: "draft", title: "비공개 초안", is_published: false }),
      lesson({ id: "other", class_id: "B", title: "다른 학생 수업" }),
    ]);
    render(gate());
    expect(await screen.findByText("학생에게 공개된 내용")).toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledExactlyOnceWith("A", true);
    expect(screen.queryByText("비공개 초안")).not.toBeInTheDocument();
    expect(screen.queryByText("다른 학생 수업")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "수업 자료" })).toHaveAttribute(
      "href",
      "https://example.com/design",
    );
    expect(screen.queryByRole("link", { name: "위험 링크" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "내 교실 선택" })).not.toBeInTheDocument();
  });

  it("ignores a late response from a classroom that the student has left", async () => {
    mocks.state.context!.classes = [room("A"), room("B", "cohort")];
    let resolveFirst!: (rows: ClassroomLesson[]) => void;
    mocks.list.mockImplementation((id: string) =>
      id === "A"
        ? new Promise((resolve) => {
            resolveFirst = resolve;
          })
        : Promise.resolve([lesson({ id: "b", class_id: "B", body: "B 교실의 내용" })]),
    );
    render(gate());
    fireEvent.click(
      within(screen.getByRole("group", { name: "내 교실 선택" })).getByRole("button", {
        name: "교실 B",
      }),
    );
    expect(await screen.findByText("B 교실의 내용")).toBeInTheDocument();
    await act(async () => {
      resolveFirst([lesson({ body: "A 교실의 늦은 응답" })]);
    });
    expect(screen.queryByText("A 교실의 늦은 응답")).not.toBeInTheDocument();
    expect(screen.getByText("B 교실의 내용")).toBeInTheDocument();
  });

  it("shows optional tutoring notes without requiring a date, body, or fixed curriculum", async () => {
    mocks.state.context!.classes = [room("A", "tutoring")];
    mocks.list.mockResolvedValue([
      lesson({
        title: "개인 수업 기록",
        body: "",
        next_plan: "다음에는 로고 스케치를 정리합니다.",
      }),
    ]);
    render(gate("home"));
    expect(await screen.findByText("다음에는 로고 스케치를 정리합니다.")).toBeInTheDocument();
    expect(screen.getByText("최근 수업 기록")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "수업 전체 보기" })).toHaveAttribute(
      "href",
      "/sessions",
    );
    expect(screen.queryByText("기존 K-MOVE 커리큘럼")).not.toBeInTheDocument();
    expect(screen.queryByText(/24회차/)).not.toBeInTheDocument();
  });

  it("retries a lesson failure without substituting the global curriculum", async () => {
    mocks.list
      .mockRejectedValueOnce(new Error("temporary error"))
      .mockResolvedValueOnce([lesson()]);
    render(gate());
    expect(await screen.findByRole("alert")).toHaveTextContent("수업 내용을 불러오지 못했습니다");
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(screen.getByText("학생에게 공개된 내용")).toBeInTheDocument());
    expect(mocks.list).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("기존 K-MOVE 커리큘럼")).not.toBeInTheDocument();
  });
});
