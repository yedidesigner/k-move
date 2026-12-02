import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClassroomManager } from "@/components/instructor/ClassroomManager";
import { SessionManager } from "@/components/instructor/SessionManager";
import type {
  Classroom,
  ClassroomContext,
  ClassroomInput,
  ClassroomLesson,
  ClassroomLessonInput,
} from "@/lib/classrooms";

const mocks = vi.hoisted(() => ({
  auth: { status: "instructor" },
  state: {
    loading: false,
    error: null as string | null,
    context: null as ClassroomContext | null,
    reload: vi.fn(),
  },
  lessons: vi.fn(),
  saveClass: vi.fn(),
  saveLesson: vi.fn(),
  deleteLesson: vi.fn(),
  members: vi.fn(),
  candidates: vi.fn(),
  assign: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/lib/classroom-context", () => ({ useClassroom: () => mocks.state }));
vi.mock("@/lib/classrooms", () => ({
  CLASSROOM_KIND_LABELS: {
    project: "PROJECT · 프로젝트 수업",
    tutoring: "TUTORING · 개인 수업",
    cohort: "COHORT · 기수 수업",
  },
  listClassroomLessons: mocks.lessons,
  saveClassroom: mocks.saveClass,
  saveClassroomLesson: mocks.saveLesson,
  deleteClassroomLesson: mocks.deleteLesson,
  listClassroomMembers: mocks.members,
  listClassroomCandidates: mocks.candidates,
  assignClassroomMember: mocks.assign,
}));
vi.mock("@/components/instructor/ContentManager", () => ({
  ContentManager: ({ initialKey }: { initialKey?: string }) => (
    <div>기존 K-MOVE 편집기 {initialKey}</div>
  ),
}));

function room(id: string, kind: Classroom["kind"], isTest: boolean): Classroom {
  return {
    id,
    slug: id,
    title: `${id} 교실`,
    kind,
    is_test: isTest,
    cohort_label: "",
    legacy_course: false,
    subject: "디자인",
    status: "active",
    created_at: "2026-12-02",
  };
}
function lesson(overrides: Partial<ClassroomLesson> = {}): ClassroomLesson {
  return {
    id: "lesson-1",
    class_id: "운영K",
    title: "첫 수업",
    lesson_date: "2026-12-02",
    body: "원래 내용",
    next_plan: "",
    homework: "",
    resource_urls: [],
    sort_order: 0,
    is_published: false,
    version: 7,
    updated_at: "2026-12-02",
    ...overrides,
  };
}
beforeEach(() => {
  mocks.auth.status = "instructor";
  mocks.state.loading = false;
  mocks.state.error = null;
  mocks.state.context = {
    managed: true,
    enabled: true,
    is_test: false,
    role: "instructor",
    classes: [
      room("운영K", "project", false),
      room("테스트T", "tutoring", true),
      room("테스트C", "cohort", true),
    ],
  };
  mocks.state.reload.mockReset().mockResolvedValue(undefined);
  mocks.lessons.mockReset().mockResolvedValue([]);
  mocks.members.mockReset().mockResolvedValue([]);
  mocks.candidates.mockReset().mockResolvedValue([]);
  mocks.assign.mockReset().mockResolvedValue(undefined);
  mocks.saveClass.mockReset().mockImplementation(async (input: ClassroomInput) => ({
    ...room("new-class", input.kind, input.is_test),
    ...input,
  }));
  mocks.saveLesson.mockReset().mockImplementation(async (input: ClassroomLessonInput) => ({
    ...input,
    id: "new-lesson",
    version: 1,
    updated_at: "2026-12-02",
  }));
  mocks.deleteLesson.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

async function chooseTutoring() {
  fireEvent.change(screen.getByLabelText("운영 구분"), { target: { value: "test" } });
  await waitFor(() => expect(screen.getByRole("button", { name: "수업 기록 추가" })).toBeEnabled());
}

describe("교실 관리", () => {
  it("separates production and test classrooms, then filters by teaching type", async () => {
    render(<ClassroomManager />);
    const list = screen.getByRole("region", { name: "관리할 교실 목록" });
    expect(within(list).getByRole("button", { name: /운영K 교실/ })).toBeInTheDocument();
    expect(within(list).queryByRole("button", { name: /테스트T 교실/ })).not.toBeInTheDocument();
    await chooseTutoring();
    expect(within(list).queryByRole("button", { name: /운영K 교실/ })).not.toBeInTheDocument();
    expect(within(list).getByRole("button", { name: /테스트T 교실/ })).toHaveTextContent("테스트");
    fireEvent.change(screen.getByLabelText("수업 유형"), { target: { value: "cohort" } });
    expect(within(list).getByRole("button", { name: /테스트C 교실/ })).toBeInTheDocument();
    expect(within(list).queryByRole("button", { name: /테스트T 교실/ })).not.toBeInTheDocument();
    await waitFor(() => expect(mocks.lessons).toHaveBeenCalledWith("테스트C"));
  });

  it("creates a classroom with the visible test scope and type", async () => {
    render(<ClassroomManager />);
    await chooseTutoring();
    fireEvent.change(screen.getByLabelText("수업 유형"), { target: { value: "cohort" } });
    fireEvent.click(screen.getByRole("button", { name: "새 교실" }));
    const form = screen.getByRole("form", { name: "새 교실 만들기" });
    fireEvent.change(within(form).getByLabelText("교실 이름"), {
      target: { value: "새 디자인 기수" },
    });
    fireEvent.change(within(form).getByLabelText("기수·반 표시 (선택)"), {
      target: { value: "2027년 1기" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "교실 저장" }));
    await waitFor(() =>
      expect(mocks.saveClass).toHaveBeenCalledWith(
        {
          title: "새 디자인 기수",
          kind: "cohort",
          is_test: true,
          subject: "",
          cohort_label: "2027년 1기",
          status: "active",
        },
        undefined,
      ),
    );
    expect(await screen.findByText("교실을 저장했습니다.")).toBeInTheDocument();
    expect(mocks.state.reload).toHaveBeenCalledOnce();
  });

  it("keeps an existing classroom's type and production/test boundary immutable", async () => {
    render(<ClassroomManager />);
    fireEvent.click(screen.getByRole("button", { name: "교실 정보 수정" }));
    const form = screen.getByRole("form", { name: "교실 정보 수정" });
    expect(within(form).getByLabelText("교실 유형")).toBeDisabled();
    expect(within(form).getByLabelText("교실 구분")).toBeDisabled();
    fireEvent.change(within(form).getByLabelText("교실 이름"), {
      target: { value: "새 프로젝트명" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "교실 저장" }));
    await waitFor(() =>
      expect(mocks.saveClass).toHaveBeenCalledWith(
        expect.objectContaining({ title: "새 프로젝트명", kind: "project", is_test: false }),
        "운영K",
      ),
    );
  });

  it("lets a tutoring teacher publish only a next-plan note without forced curriculum fields", async () => {
    render(<ClassroomManager />);
    await chooseTutoring();
    fireEvent.click(screen.getByRole("button", { name: "수업 기록 추가" }));
    const form = screen.getByRole("form", { name: "수업 작성" });
    expect(within(form).getByLabelText("수업 제목 (선택)")).not.toBeRequired();
    expect(within(form).getByLabelText("오늘 진행한 내용 (선택)")).not.toBeRequired();
    fireEvent.change(within(form).getByLabelText("다음에 할 내용 (선택)"), {
      target: { value: "다음에는 로고를 정리합니다." },
    });
    fireEvent.click(within(form).getByLabelText("학생에게 공개"));
    fireEvent.click(within(form).getByRole("button", { name: "저장하고 공개" }));
    await waitFor(() =>
      expect(mocks.saveLesson).toHaveBeenCalledWith(
        expect.objectContaining({
          class_id: "테스트T",
          title: "개인 수업 기록",
          lesson_date: null,
          body: "",
          next_plan: "다음에는 로고를 정리합니다.",
          is_published: true,
        }),
        undefined,
        undefined,
      ),
    );
    expect(await screen.findByText("수업을 저장하고 공개했습니다.")).toBeInTheDocument();
  });

  it("saves the expected lesson version and keeps edits when another editor has changed it", async () => {
    mocks.lessons.mockResolvedValue([lesson()]);
    mocks.saveLesson.mockRejectedValue(
      new Error("다른 화면에서 수업이 변경되었습니다. 새로 불러온 뒤 다시 저장해 주세요."),
    );
    render(<ClassroomManager />);
    fireEvent.click(await screen.findByRole("button", { name: "첫 수업 수정" }));
    const form = screen.getByRole("form", { name: "수업 수정" });
    fireEvent.change(within(form).getByLabelText("수업 내용 (선택)"), {
      target: { value: "내가 수정한 내용" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "비공개로 저장" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent(
      "다른 화면에서 수업이 변경되었습니다",
    );
    expect(within(form).getByLabelText("수업 내용 (선택)")).toHaveValue("내가 수정한 내용");
    expect(mocks.saveLesson).toHaveBeenCalledWith(
      expect.objectContaining({ class_id: "운영K", body: "내가 수정한 내용" }),
      "lesson-1",
      7,
    );
    expect(screen.queryByText("수업을 비공개로 저장했습니다.")).not.toBeInTheDocument();
  });

  it("validates resource links before saving and blocks duplicate requests while saving", async () => {
    render(<ClassroomManager />);
    await chooseTutoring();
    fireEvent.click(screen.getByRole("button", { name: "수업 기록 추가" }));
    const form = screen.getByRole("form", { name: "수업 작성" });
    fireEvent.click(within(form).getByRole("button", { name: "자료 링크 추가" }));
    fireEvent.change(within(form).getByLabelText("자료 주소 1"), {
      target: { value: "javascript:alert(1)" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "비공개로 저장" }));
    expect(within(form).getByRole("alert")).toHaveTextContent("올바른 주소");
    expect(mocks.saveLesson).not.toHaveBeenCalled();
    fireEvent.change(within(form).getByLabelText("자료 주소 1"), {
      target: { value: "https://example.com/lesson" },
    });
    mocks.saveLesson.mockReturnValue(new Promise(() => {}));
    fireEvent.click(within(form).getByRole("button", { name: "비공개로 저장" }));
    const save = within(form).getByRole("button", { name: "처리 중…" });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(mocks.saveLesson).toHaveBeenCalledOnce();
  });

  it("requires an explicit delete confirmation and sends the current version", async () => {
    mocks.lessons.mockResolvedValue([lesson()]);
    render(<ClassroomManager />);
    fireEvent.click(await screen.findByRole("button", { name: "첫 수업 수정" }));
    fireEvent.click(screen.getByRole("button", { name: "수업 삭제" }));
    expect(mocks.deleteLesson).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "삭제 확인" }));
    expect(await screen.findByText("수업을 삭제했습니다.")).toBeInTheDocument();
    expect(mocks.deleteLesson).toHaveBeenCalledExactlyOnceWith("lesson-1", 7);
    expect(screen.queryByRole("button", { name: "첫 수업 수정" })).not.toBeInTheDocument();
  });

  it("restricts disabled managed accounts and candidates from a different environment", async () => {
    mocks.candidates.mockResolvedValue([
      { id: "real", name: "실제 학생", is_test: false, enabled: true },
      { id: "test", name: "수강생T", is_test: true, enabled: true },
      { id: "disabled", name: "비활성 학생", is_test: true, enabled: false, managed: true },
      { id: "existing", name: "기존 테스트 학생", is_test: true, enabled: true },
    ]);
    mocks.members.mockImplementation(async (classId: string) =>
      classId === "테스트T"
        ? [{ class_id: "테스트T", user_id: "existing", status: "active", joined_at: "2026-12-02" }]
        : [],
    );
    render(<ClassroomManager />);
    await chooseTutoring();
    const select = await screen.findByLabelText("배정할 학생");
    await waitFor(() =>
      expect(within(select).getByRole("option", { name: "수강생T" })).toBeInTheDocument(),
    );
    expect(within(select).queryByRole("option", { name: "실제 학생" })).not.toBeInTheDocument();
    expect(within(select).getByRole("option", { name: "비활성 학생 · 비활성" })).toBeDisabled();
    expect(
      within(select).queryByRole("option", { name: "기존 테스트 학생" }),
    ).not.toBeInTheDocument();
    fireEvent.change(select, { target: { value: "disabled" } });
    expect(screen.getByRole("button", { name: "교실에 배정" })).toBeDisabled();
    expect(mocks.assign).not.toHaveBeenCalled();
    fireEvent.change(select, { target: { value: "test" } });
    fireEvent.click(screen.getByRole("button", { name: "교실에 배정" }));
    expect(await screen.findByText("학생을 이 교실에 배정했습니다.")).toBeInTheDocument();
    expect(mocks.assign).toHaveBeenCalledExactlyOnceWith("테스트T", "test");
  });

  it("allows a new unmanaged account only after the teacher explicitly assigns them", async () => {
    mocks.candidates.mockResolvedValue([
      { id: "new-student", name: "신규 수강생", is_test: false, enabled: false },
    ]);
    render(<ClassroomManager />);
    const select = await screen.findByLabelText("배정할 학생");
    const option = within(select).getByRole("option", { name: "신규 수강생" });
    expect(option).toBeEnabled();
    expect(mocks.assign).not.toHaveBeenCalled();
    fireEvent.change(select, { target: { value: "new-student" } });
    expect(mocks.assign).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "교실에 배정" }));
    expect(await screen.findByText("학생을 이 교실에 배정했습니다.")).toBeInTheDocument();
    expect(mocks.assign).toHaveBeenCalledExactlyOnceWith("운영K", "new-student");
  });

  it("preserves access to the existing course by blocking already-enrolled candidates", async () => {
    mocks.candidates.mockResolvedValue([
      {
        id: "legacy",
        name: "기존 수강생",
        is_test: false,
        enabled: false,
        managed: false,
        legacy_enrolled: true,
      },
    ]);
    render(<ClassroomManager />);
    const select = await screen.findByLabelText("배정할 학생");
    expect(
      within(select).getByRole("option", { name: "기존 수강생 · 기존 과정 유지" }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        "기존 과정에 등록된 학생은 이전 수업을 계속 이용하도록 기존 과정을 유지합니다.",
      ),
    ).toBeInTheDocument();
    fireEvent.change(select, { target: { value: "legacy" } });
    const assign = screen.getByRole("button", { name: "교실에 배정" });
    expect(assign).toBeDisabled();
    fireEvent.click(assign);
    expect(mocks.assign).not.toHaveBeenCalled();
  });

  it("shows an existing curriculum deep link directly and lets the instructor switch to classroom tools", async () => {
    render(
      <SessionManager
        initialKey="S03"
        testAccountTools={<button type="button">테스트 계정 도구</button>}
      />,
    );
    expect(screen.getByText("기존 K-MOVE 편집기 S03")).toBeInTheDocument();
    expect(mocks.lessons).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "교실 관리" }));
    expect(screen.getByRole("button", { name: "테스트 계정 도구" })).toBeInTheDocument();
    await waitFor(() => expect(mocks.lessons).toHaveBeenCalledWith("운영K"));
    fireEvent.click(screen.getByRole("button", { name: "K-MOVE 기존 커리큘럼" }));
    expect(screen.getByText("기존 K-MOVE 편집기 S03")).toBeInTheDocument();
  });
});
