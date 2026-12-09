import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClassroomCommunity } from "@/components/ClassroomCommunity";
import type {
  Classroom,
  ClassroomContext,
  ClassroomPost,
  ClassroomPostDraft,
} from "@/lib/classrooms";

const mocks = vi.hoisted(() => ({
  auth: { status: "student", isStudentPreview: false, user: { id: "student-k" } },
  context: { current: null as ClassroomContext | null },
  reload: vi.fn(),
  blocker: vi.fn(),
  uuid: vi.fn(),
  list: vi.fn(),
  create: vi.fn(),
  remove: vi.fn(),
  edit: vi.fn(),
  discard: vi.fn(),
  fileUrl: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/lib/classroom-context", () => ({
  useClassroom: () => ({ context: mocks.context.current, reload: mocks.reload }),
}));
vi.mock("@tanstack/react-router", () => ({ useBlocker: mocks.blocker }));
vi.mock("@/lib/classrooms", () => ({
  listClassroomPosts: mocks.list,
  createClassroomPost: mocks.create,
  deleteClassroomPost: mocks.remove,
  editClassroomPost: mocks.edit,
  discardClassroomPostDraft: mocks.discard,
  classroomFileUrl: mocks.fileUrl,
}));

function room(id: string, kind: Classroom["kind"]): Classroom {
  return {
    id,
    kind,
    title: `${id} 수업`,
    slug: id,
    is_test: true,
    cohort_label: "",
    legacy_course: false,
    subject: "디자인",
    status: "active",
    created_at: "2026-12-02",
  };
}
function post(overrides: Partial<ClassroomPost> = {}): ClassroomPost {
  return {
    id: "post-k",
    class_id: "class-k",
    lesson_id: null,
    author_id: "student-k",
    author_name: "수강생K",
    kind: "homework",
    body: "K 학생의 디자인 과제",
    links: [],
    attachments: [],
    parent_id: null,
    created_at: "2026-12-02T09:00:00Z",
    updated_at: "2026-12-02T09:00:00Z",
    deleted_at: null,
    class_title: "K 프로젝트",
    class_kind: "project",
    cohort_label: "",
    is_test: true,
    ...overrides,
  };
}
function sharedPosts() {
  return [
    post(),
    post({
      id: "post-t",
      class_id: "class-t",
      author_id: "student-t",
      author_name: "수강생T",
      body: "T 학생의 로고 과제",
      class_title: "T 개인 수업",
      class_kind: "tutoring",
    }),
    post({
      id: "post-c",
      class_id: "class-c",
      author_id: "student-c",
      author_name: "수강생C",
      body: "C 학생의 그룹 과제",
      class_title: "C 그룹 수업",
      class_kind: "cohort",
    }),
  ];
}
function article(body: string) {
  return screen.getByText(body).closest("article")!;
}
beforeEach(() => {
  mocks.auth.status = "student";
  mocks.auth.isStudentPreview = false;
  mocks.auth.user = { id: "student-k" };
  mocks.context.current = {
    managed: true,
    enabled: true,
    is_test: true,
    role: "student",
    classes: [room("class-k", "project")],
  };
  mocks.list.mockReset().mockResolvedValue(sharedPosts());
  mocks.create.mockReset().mockResolvedValue(undefined);
  mocks.remove.mockReset().mockResolvedValue(undefined);
  mocks.edit.mockReset().mockResolvedValue(undefined);
  mocks.discard.mockReset().mockResolvedValue(undefined);
  mocks.fileUrl.mockReset().mockResolvedValue("https://example.com/signed-file");
  mocks.reload.mockReset().mockResolvedValue(undefined);
  mocks.blocker.mockReset();
  mocks.uuid.mockReset().mockReturnValue("new-post-uuid");
  vi.stubGlobal("crypto", { randomUUID: mocks.uuid });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("공통 교실 CHAT", () => {
  it("previews the cohort composer without querying or changing student activity as the instructor", () => {
    mocks.auth.isStudentPreview = true;
    mocks.auth.user = { id: "teacher" };
    mocks.context.current!.classes = [room("class-c", "cohort")];
    render(<ClassroomCommunity />);
    const send = screen.getByRole("button", { name: "등록" });
    expect(send).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "게시할 수업" })).toBeDisabled();
    fireEvent.submit(send.closest("form")!);
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("shows shared K/T/C homework together while excluding classroom messages and deleted posts", async () => {
    mocks.list.mockResolvedValue([
      ...sharedPosts(),
      post({ id: "chat", kind: "message", body: "우리 교실에서만 나누는 질문" }),
      post({ id: "deleted", deleted_at: "2026-12-02T10:00:00Z", body: "삭제한 과제" }),
    ]);
    render(<ClassroomCommunity />);
    expect(await screen.findByText("K 학생의 디자인 과제")).toBeInTheDocument();
    expect(screen.getByText("T 학생의 로고 과제")).toBeInTheDocument();
    expect(screen.getByText("C 학생의 그룹 과제")).toBeInTheDocument();
    expect(screen.queryByText("우리 교실에서만 나누는 질문")).not.toBeInTheDocument();
    expect(screen.queryByText("삭제한 과제")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("운영·테스트 구분")).not.toBeInTheDocument();
    expect(screen.getByText(/테스트 공간입니다/)).toBeInTheDocument();
    expect(mocks.list).toHaveBeenCalledOnce();
  });

  it("filters to the student's classroom and reveals its classroom conversation", async () => {
    mocks.list.mockResolvedValue([
      ...sharedPosts(),
      post({ id: "chat", kind: "message", body: "우리 교실에서만 나누는 질문" }),
    ]);
    render(<ClassroomCommunity />);
    await screen.findByText("T 학생의 로고 과제");
    fireEvent.click(screen.getByRole("button", { name: "내 교실" }));
    expect(screen.getByText("K 학생의 디자인 과제")).toBeInTheDocument();
    expect(screen.getByText("우리 교실에서만 나누는 질문")).toBeInTheDocument();
    expect(screen.queryByText("T 학생의 로고 과제")).not.toBeInTheDocument();
    expect(screen.queryByText("C 학생의 그룹 과제")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "전체 과제" }));
    fireEvent.change(screen.getByLabelText("수업 유형 필터"), { target: { value: "cohort" } });
    expect(screen.getByText("C 학생의 그룹 과제")).toBeInTheDocument();
    expect(screen.queryByText("K 학생의 디자인 과제")).not.toBeInTheDocument();
  });

  it("offers student editing/deletion only on their own posts, with replies limited to their classroom", async () => {
    render(<ClassroomCommunity />);
    await screen.findByText("K 학생의 디자인 과제");
    const own = within(article("K 학생의 디자인 과제"));
    expect(own.getByRole("button", { name: "수정" })).toBeInTheDocument();
    expect(own.getByRole("button", { name: "삭제" })).toBeInTheDocument();
    expect(own.getByRole("button", { name: "답글·피드백 작성" })).toBeInTheDocument();
    for (const body of ["T 학생의 로고 과제", "C 학생의 그룹 과제"]) {
      const other = within(article(body));
      expect(other.queryByRole("button", { name: "수정" })).not.toBeInTheDocument();
      expect(other.queryByRole("button", { name: "삭제" })).not.toBeInTheDocument();
      expect(other.queryByRole("button", { name: "답글·피드백 작성" })).not.toBeInTheDocument();
    }
  });

  it("opens FEEDBACK on the student's own work with the instructor's reply", async () => {
    mocks.list.mockResolvedValue([
      ...sharedPosts(),
      post({
        id: "reply",
        parent_id: "post-k",
        kind: "message",
        author_id: "teacher",
        author_name: "강사",
        body: "여백을 조금 더 넓혀 주세요.",
      }),
    ]);
    render(<ClassroomCommunity feedbackOnly />);
    expect(await screen.findByText("K 학생의 디자인 과제")).toBeInTheDocument();
    expect(screen.getByText("여백을 조금 더 넓혀 주세요.")).toBeInTheDocument();
    expect(screen.queryByText("T 학생의 로고 과제")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "내 제출" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "답글 삭제" })).not.toBeInTheDocument();
  });

  it("preserves failed text/files and reuses the exact draft UUID and upload state on retry", async () => {
    mocks.list.mockResolvedValue([]);
    mocks.create
      .mockImplementationOnce(async (draft: ClassroomPostDraft) => {
        draft.attemptedInsert = true;
        draft.uploaded.push({
          id: "upload-1",
          name: "work.pdf",
          path: "class-k/student-k/new-post-uuid/file.pdf",
          size: 3,
          mime: "application/pdf",
          kind: "file",
        });
        throw new Error("전송 결과를 확인하지 못했습니다.");
      })
      .mockResolvedValueOnce(undefined);
    render(<ClassroomCommunity />);
    await screen.findByText("아직 표시할 게시물이 없습니다.");
    const contents = screen.getByLabelText("내용");
    fireEvent.change(contents, { target: { value: "보존해야 할 과제 설명" } });
    const file = new File(["pdf"], "work.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("파일 첨부"), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "등록" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("전송 결과를 확인하지 못했습니다");
    expect(contents).toHaveValue("보존해야 할 과제 설명");
    expect(contents).toBeDisabled();
    expect(screen.getByText(/work.pdf/)).toBeInTheDocument();
    expect(screen.getByLabelText("게시할 수업")).toBeDisabled();
    const firstDraft = mocks.create.mock.calls[0]![0];
    fireEvent.click(screen.getByRole("button", { name: "다시 전송" }));
    expect(await screen.findByText("게시물을 등록했습니다.")).toBeInTheDocument();
    expect(mocks.create.mock.calls[1]![0]).toBe(firstDraft);
    expect(mocks.create.mock.calls[1]![0]).toMatchObject({
      id: "new-post-uuid",
      classId: "class-k",
      userId: "student-k",
      attemptedInsert: true,
      uploaded: [{ id: "upload-1" }],
    });
    expect(mocks.create.mock.calls[1]![1]).toMatchObject({
      body: "보존해야 할 과제 설명",
      files: [file],
      kind: "homework",
      parentId: null,
    });
    expect(mocks.uuid).toHaveBeenCalledOnce();
    expect(contents).toHaveValue("");
    expect(contents).toBeEnabled();
    expect(screen.queryByText(/work.pdf/)).not.toBeInTheDocument();
  });

  it("does not clear an uncertain draft when cleanup cannot confirm the previous request", async () => {
    mocks.list.mockResolvedValue([]);
    mocks.create.mockImplementation(async (draft: ClassroomPostDraft) => {
      draft.attemptedInsert = true;
      throw new Error("응답 실패");
    });
    mocks.discard.mockRejectedValueOnce(new Error("조회 실패")).mockResolvedValueOnce(undefined);
    render(<ClassroomCommunity />);
    await screen.findByText("아직 표시할 게시물이 없습니다.");
    fireEvent.change(screen.getByLabelText("내용"), {
      target: { value: "복구할 수 있어야 하는 글" },
    });
    fireEvent.click(screen.getByRole("button", { name: "등록" }));
    await screen.findByRole("button", { name: "다시 전송" });
    fireEvent.click(screen.getByRole("button", { name: "작성 비우기" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "이전 전송 결과를 확인하지 못했습니다",
    );
    expect(screen.getByLabelText("내용")).toHaveValue("복구할 수 있어야 하는 글");
    expect(screen.getByRole("button", { name: "다시 전송" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "작성 비우기" }));
    await waitFor(() => expect(screen.getByLabelText("내용")).toHaveValue(""));
    expect(screen.getByLabelText("내용")).toBeEnabled();
  });

  it("unlocks text and files after a validation failure without discarding either", async () => {
    mocks.list.mockResolvedValue([]);
    mocks.create
      .mockRejectedValueOnce(new Error("지원하지 않는 파일입니다."))
      .mockResolvedValueOnce(undefined);
    render(<ClassroomCommunity />);
    await screen.findByText("아직 표시할 게시물이 없습니다.");
    fireEvent.change(screen.getByLabelText("내용"), {
      target: { value: "남아 있어야 하는 작업 설명" },
    });
    const unsupported = new File(["<svg />"], "work.svg", { type: "image/svg+xml" });
    fireEvent.change(screen.getByLabelText("파일 첨부"), { target: { files: [unsupported] } });
    fireEvent.click(screen.getByRole("button", { name: "등록" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("지원하지 않는 파일");
    expect(screen.getByLabelText("내용")).toHaveValue("남아 있어야 하는 작업 설명");
    expect(screen.getByLabelText("내용")).toBeEnabled();
    expect(screen.getByLabelText("파일 첨부")).toBeEnabled();
    expect(screen.getByLabelText("게시할 수업")).toBeEnabled();
    expect(screen.getByText(/work.svg/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "다시 전송" })).not.toBeInTheDocument();
    const corrected = new File(["pdf"], "corrected.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("파일 첨부"), { target: { files: [corrected] } });
    fireEvent.change(screen.getByLabelText("내용"), { target: { value: "수정한 작업 설명" } });
    fireEvent.click(screen.getByRole("button", { name: "등록" }));
    expect(await screen.findByText("게시물을 등록했습니다.")).toBeInTheDocument();
    expect(mocks.create.mock.calls[1]![0]).not.toBe(mocks.create.mock.calls[0]![0]);
    expect(mocks.create.mock.calls[1]![1]).toMatchObject({
      body: "수정한 작업 설명",
      files: [corrected],
    });
    expect(mocks.discard).not.toHaveBeenCalled();
  });

  it("retains a partially uploaded draft even before the post insert was attempted", async () => {
    mocks.list.mockResolvedValue([]);
    mocks.create.mockImplementationOnce(async (draft: ClassroomPostDraft) => {
      draft.uploaded.push({
        id: "partial-upload",
        name: "first.pdf",
        path: "class-k/student-k/new-post-uuid/first.pdf",
        size: 3,
        mime: "application/pdf",
        kind: "file",
      });
      throw new Error("다음 파일 업로드가 실패했습니다.");
    });
    render(<ClassroomCommunity />);
    await screen.findByText("아직 표시할 게시물이 없습니다.");
    fireEvent.change(screen.getByLabelText("내용"), { target: { value: "첨부가 있는 과제" } });
    fireEvent.click(screen.getByRole("button", { name: "등록" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("다음 파일 업로드가 실패");
    expect(screen.getByLabelText("내용")).toHaveValue("첨부가 있는 과제");
    expect(screen.getByLabelText("내용")).toBeDisabled();
    expect(screen.getByLabelText("파일 첨부")).toBeDisabled();
    expect(screen.getByRole("button", { name: "다시 전송" })).toBeEnabled();
    expect(mocks.create.mock.calls[0]![0].attemptedInsert).toBe(false);
  });

  it("blocks duplicate submits and sends a classroom conversation with its selected visibility", async () => {
    mocks.list.mockResolvedValue([]);
    let finish!: () => void;
    mocks.create.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    render(<ClassroomCommunity />);
    await screen.findByText("아직 표시할 게시물이 없습니다.");
    fireEvent.change(screen.getByLabelText("공개 범위"), { target: { value: "message" } });
    fireEvent.change(screen.getByLabelText("내용"), { target: { value: "수업 질문입니다." } });
    fireEvent.click(screen.getByRole("button", { name: "등록" }));
    const busyButton = screen.getByRole("button", { name: "처리 중…" });
    expect(busyButton).toBeDisabled();
    fireEvent.click(busyButton);
    expect(mocks.create).toHaveBeenCalledOnce();
    expect(mocks.create.mock.calls[0]![1]).toMatchObject({
      body: "수업 질문입니다.",
      kind: "message",
      parentId: null,
    });
    await act(async () => {
      finish();
    });
    expect(await screen.findByText("게시물을 등록했습니다.")).toBeInTheDocument();
  });

  it("keeps post edits after a rejected save", async () => {
    mocks.edit.mockRejectedValue(new Error("수정 실패"));
    render(<ClassroomCommunity />);
    await screen.findByText("K 학생의 디자인 과제");
    fireEvent.click(within(article("K 학생의 디자인 과제")).getByRole("button", { name: "수정" }));
    fireEvent.change(screen.getByLabelText("게시물 수정 내용"), {
      target: { value: "수정한 작업 설명" },
    });
    fireEvent.click(screen.getByRole("button", { name: "수정 저장" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("수정 실패");
    expect(screen.getByLabelText("게시물 수정 내용")).toHaveValue("수정한 작업 설명");
    expect(mocks.edit).toHaveBeenCalledExactlyOnceWith("post-k", "수정한 작업 설명");
  });

  it("retries a failed feed read without creating any post", async () => {
    mocks.list
      .mockRejectedValueOnce(new Error("게시물 조회 실패"))
      .mockResolvedValueOnce(sharedPosts());
    render(<ClassroomCommunity />);
    expect(await screen.findByRole("alert")).toHaveTextContent("게시물 조회 실패");
    fireEvent.click(screen.getByRole("button", { name: "게시물 새로고침" }));
    expect(await screen.findByText("T 학생의 로고 과제")).toBeInTheDocument();
    expect(mocks.reload).toHaveBeenCalledOnce();
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
