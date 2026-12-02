import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortfolioManager } from "@/components/instructor/PortfolioManager";
import type { PortfolioInput, PortfolioStudent, PortfolioVersion } from "@/lib/instructor-api";

const ids = {
  instructor: "10000000-0000-4000-8000-000000000001",
  k: "20000000-0000-4000-8000-000000000001",
  t: "20000000-0000-4000-8000-000000000002",
  c: "20000000-0000-4000-8000-000000000003",
  real: "30000000-0000-4000-8000-000000000001",
};
const mocks = vi.hoisted(() => ({
  auth: { status: "student", user: { id: "" }, isStudentPreview: false, needsPinSetup: false },
  students: vi.fn(),
  versions: vi.fn(),
  append: vi.fn(),
  folders: vi.fn(),
  enrollments: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => mocks.auth }));
vi.mock("@tanstack/react-router", () => ({ useBlocker: vi.fn() }));
vi.mock("@/lib/instructor-api", () => ({
  listPortfolioStudents: mocks.students,
  listPortfolioVersions: mocks.versions,
  appendPortfolioVersion: mocks.append,
  listEnrollments: mocks.enrollments,
}));
vi.mock("@/lib/student-directory", async () => ({
  ...(await vi.importActual<typeof import("@/lib/student-directory")>("@/lib/student-directory")),
  loadStudentFolders: mocks.folders,
}));
vi.mock("@/components/StudentDriveFolders", () => ({
  StudentDriveFolders: () => <p>개인 폴더 연결 안내</p>,
}));

function student(userId: string, name: string, isTest = true): PortfolioStudent {
  return {
    user_id: userId,
    name,
    status: "active",
    managed: isTest,
    is_test: isTest,
    can_append: true,
  };
}
function version(
  userId: string,
  title: string,
  overrides: Partial<PortfolioVersion> = {},
): PortfolioVersion {
  return {
    id: `version-${userId}`,
    user_id: userId,
    project_key: `project-${userId}`,
    title,
    target_role: "디자이너",
    next_goal: "수정본 정리",
    label: "첫 시안",
    stage: "visual",
    url: `https://example.com/${userId}/v1`,
    notes: `${title} 작업 기록`,
    version: 1,
    created_at: "2026-12-02T09:00:00Z",
    created_by: userId,
    ...overrides,
  };
}
beforeEach(() => {
  Object.assign(mocks.auth, {
    status: "student",
    user: { id: ids.k },
    isStudentPreview: false,
    needsPinSetup: false,
  });
  mocks.students
    .mockReset()
    .mockResolvedValue([
      student(ids.real, "운영 학생", false),
      student(ids.k, "수강생K"),
      student(ids.t, "수강생T"),
      student(ids.c, "수강생C"),
    ]);
  mocks.versions
    .mockReset()
    .mockResolvedValue([
      version(ids.real, "운영 학생 비공개 작업"),
      version(ids.k, "K 개인 포트폴리오"),
      version(ids.t, "T 개인 포트폴리오"),
    ]);
  mocks.folders.mockReset().mockResolvedValue([]);
  mocks.enrollments.mockReset().mockResolvedValue([]);
  mocks.append.mockReset().mockImplementation(async (input: PortfolioInput) => ({
    ...input,
    id: "saved-version",
    version: 2,
    created_at: "2026-12-02T10:00:00Z",
    created_by: mocks.auth.user.id,
  }));
  vi.spyOn(window, "confirm").mockReturnValue(true);
  vi.stubGlobal("crypto", { randomUUID: () => "new-project-id" });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("새 교실 학생의 기존 포트폴리오 기능", () => {
  it("uses the authenticated student's real ID without requiring a legacy enrollment and hides peers", async () => {
    render(<PortfolioManager />);
    expect(await screen.findByRole("heading", { name: "K 개인 포트폴리오" })).toBeInTheDocument();
    expect(screen.queryByText("운영 학생 비공개 작업")).not.toBeInTheDocument();
    expect(screen.queryByText("T 개인 포트폴리오")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("포트폴리오 학생 선택")).not.toBeInTheDocument();
    expect(screen.getByText("테스트")).toBeInTheDocument();
    expect(mocks.enrollments).not.toHaveBeenCalled();
    expect(mocks.folders).toHaveBeenCalledExactlyOnceWith(ids.k);
    fireEvent.click(screen.getByRole("button", { name: "수정본 기록" }));
    fireEvent.change(screen.getByLabelText("버전 이름"), { target: { value: "두 번째 시안" } });
    fireEvent.change(screen.getByLabelText(/작업 링크/), {
      target: { value: "https://example.com/k/v2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "새 버전 저장" }));
    expect(await screen.findByRole("status")).toHaveTextContent("이전 버전은 그대로 유지됩니다");
    expect(mocks.append).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: ids.k,
        project_key: `project-${ids.k}`,
        url: "https://example.com/k/v2",
      }),
    );
    expect(within(screen.getByLabelText("확인할 버전")).getAllByRole("option")).toHaveLength(2);
  });

  it("can start a portfolio for a classroom account with no previous project or Drive mapping", async () => {
    mocks.students.mockResolvedValue([student(ids.c, "수강생C")]);
    mocks.auth.user = { id: ids.c };
    mocks.versions.mockResolvedValue([]);
    render(<PortfolioManager />);
    fireEvent.click(await screen.findByRole("button", { name: "첫 프로젝트 등록" }));
    fireEvent.change(screen.getByLabelText("프로젝트명"), {
      target: { value: "새 그룹 프로젝트" },
    });
    fireEvent.change(screen.getByLabelText("버전 이름"), { target: { value: "첫 시안" } });
    fireEvent.change(screen.getByLabelText(/작업 링크/), {
      target: { value: "https://example.com/c/first" },
    });
    fireEvent.click(screen.getByRole("button", { name: "새 버전 저장" }));
    await screen.findByRole("status");
    expect(mocks.append).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: ids.c,
        project_key: "new-project-id",
        title: "새 그룹 프로젝트",
      }),
    );
    expect(mocks.enrollments).not.toHaveBeenCalled();
  });

  it("does not load any portfolio records before required PIN setup is complete", () => {
    mocks.auth.needsPinSetup = true;
    render(<PortfolioManager />);
    expect(screen.getByRole("alert")).toHaveTextContent("비밀번호 설정을 완료한 뒤");
    expect(mocks.students).not.toHaveBeenCalled();
    expect(mocks.versions).not.toHaveBeenCalled();
    expect(mocks.folders).not.toHaveBeenCalled();
    expect(mocks.append).not.toHaveBeenCalled();
  });

  it("does not offer writing when the server reports an inactive classroom permission", async () => {
    mocks.students.mockResolvedValue([{ ...student(ids.k, "수강생K"), can_append: false }]);
    render(<PortfolioManager />);
    expect(
      await screen.findByText("수업 활성화와 비밀번호 설정을 확인해 주세요."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "프로젝트 추가" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "수정본 기록" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "프로젝트 추가" }));
    expect(screen.queryByRole("heading", { name: "첫 작업 버전 등록" })).not.toBeInTheDocument();
    expect(mocks.append).not.toHaveBeenCalled();
  });

  it("keeps completed students' existing versions readable without adding new versions", async () => {
    mocks.students.mockResolvedValue([
      { ...student(ids.k, "수강생K"), status: "completed", can_append: false },
    ]);
    render(<PortfolioManager />);
    expect(await screen.findByRole("heading", { name: "K 개인 포트폴리오" })).toBeInTheDocument();
    expect(screen.getByText(/수강 종료된 학생의 기록입니다/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "수정본 기록" })).toBeDisabled();
    expect(
      screen.queryByText("수업 활성화와 비밀번호 설정을 확인해 주세요."),
    ).not.toBeInTheDocument();
  });

  it("separates the instructor's production/test roster and appends to the selected student's actual ID", async () => {
    mocks.auth.status = "instructor";
    mocks.auth.user = { id: ids.instructor };
    render(<PortfolioManager />);
    expect(
      await screen.findByRole("heading", { name: "운영 학생 비공개 작업" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("K 개인 포트폴리오")).not.toBeInTheDocument();
    expect(
      within(screen.getByLabelText("포트폴리오 학생 선택")).queryByRole("option", {
        name: /수강생K/,
      }),
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("포트폴리오 운영 구분"), { target: { value: "test" } });
    const students = screen.getByLabelText("포트폴리오 학생 선택");
    expect(within(students).getAllByRole("option")).toHaveLength(3);
    expect(within(students).queryByRole("option", { name: "운영 학생" })).not.toBeInTheDocument();
    fireEvent.change(students, { target: { value: ids.t } });
    expect(screen.getByRole("heading", { name: "T 개인 포트폴리오" })).toBeInTheDocument();
    expect(screen.queryByText("K 개인 포트폴리오")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "수정본 기록" }));
    fireEvent.change(screen.getByLabelText("버전 이름"), {
      target: { value: "강사와 검토한 수정본" },
    });
    fireEvent.click(screen.getByRole("button", { name: "새 버전 저장" }));
    await screen.findByRole("status");
    expect(mocks.append).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: ids.t, project_key: `project-${ids.t}` }),
    );
  });

  it("keeps the prior snapshot and current edits when a portfolio append is rejected", async () => {
    mocks.append.mockRejectedValue(new Error("포트폴리오 저장 권한을 확인해 주세요."));
    render(<PortfolioManager />);
    await screen.findByRole("heading", { name: "K 개인 포트폴리오" });
    fireEvent.click(screen.getByRole("button", { name: "수정본 기록" }));
    fireEvent.change(screen.getByLabelText("버전 이름"), {
      target: { value: "아직 저장하지 못한 시안" },
    });
    fireEvent.click(screen.getByRole("button", { name: "새 버전 저장" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("저장 권한을 확인");
    expect(screen.getByLabelText("버전 이름")).toHaveValue("아직 저장하지 못한 시안");
    expect(within(screen.getByLabelText("확인할 버전")).getAllByRole("option")).toHaveLength(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
