import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExternalStudentInvite } from "@/components/instructor/ExternalStudentInvite";

const auth = vi.hoisted(() => ({ status: "instructor" }));
const db = vi.hoisted(() => ({ invoke: vi.fn(), writeText: vi.fn() }));
vi.mock("@/lib/auth", () => ({ useAuth: () => auth }));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({ functions: { invoke: db.invoke } }) }));

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
beforeEach(() => {
  auth.status = "instructor";
  db.invoke.mockReset().mockResolvedValue({ data: {
    created: true, login_ready: true, temporary_password: true, email_sent: false,
  }, error: null });
  db.writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: db.writeText } });
});
afterEach(() => {
  cleanup();
  if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
  else Reflect.deleteProperty(navigator, "clipboard");
});

function fillRegistration() {
  fireEvent.change(screen.getByLabelText("학생 이름"), { target: { value: " 홍길동 " } });
  fireEvent.change(screen.getByLabelText("이메일"), { target: { value: "STUDENT@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "학생 등록" }));
}

describe("Tutoring student registration", () => {
  it("registers name and email once and supplies immediate login instructions without an email link", async () => {
    const onCreated = vi.fn();
    render(<ExternalStudentInvite onCreated={onCreated} />);
    fillRegistration();
    expect(await screen.findByRole("status")).toHaveTextContent("본명과 임시 비밀번호 1234로 바로 로그인");
    expect(screen.getByRole("status")).not.toHaveTextContent("이메일 발송 실패");
    expect(db.invoke).toHaveBeenCalledExactlyOnceWith("kmove-invite-student", {
      body: { name: "홍길동", email: "student@example.com", student_type: "private" },
    });
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("학생 이름")).toHaveValue("");
    expect(screen.getByLabelText("이메일")).toHaveValue("");
    expect(screen.queryByRole("button", { name: "일회용 로그인 링크 복사" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "로그인 안내 복사" }));
    await screen.findByRole("button", { name: "복사 완료" });
    const instructions = db.writeText.mock.calls[0]?.[0];
    expect(instructions).toContain(`로그인: ${new URL("/login", window.location.origin).href}`);
    expect(instructions).toContain("이름: 홍길동");
    expect(instructions).toContain("임시 비밀번호: 1234");
    expect(instructions).not.toContain("token");
  });

  it("explains that a previously established password and learning records were preserved", async () => {
    db.invoke.mockResolvedValue({ data: {
      created: true, login_ready: true, temporary_password: false, already_registered: true, email_sent: false,
    }, error: null });
    render(<ExternalStudentInvite onCreated={vi.fn()} />);
    fillRegistration();
    expect(await screen.findByRole("status")).toHaveTextContent("기존 계정과 학습 기록을 유지했습니다");
    expect(screen.getByRole("status")).toHaveTextContent("기존 비밀번호를 유지했습니다");
    expect(screen.getByRole("status")).not.toHaveTextContent("1234");
    fireEvent.click(screen.getByRole("button", { name: "로그인 안내 복사" }));
    await screen.findByRole("button", { name: "복사 완료" });
    expect(db.writeText.mock.calls[0]?.[0]).toContain("본인이 설정한 기존 숫자 4자리 비밀번호");
    expect(db.writeText.mock.calls[0]?.[0]).not.toContain("1234");
  });

  it("keeps temporary-PIN guidance for a student who has not completed first login", async () => {
    db.invoke.mockResolvedValue({ data: {
      created: true, login_ready: true, temporary_password: true, already_registered: true, email_sent: false,
    }, error: null });
    render(<ExternalStudentInvite onCreated={vi.fn()} />);
    fillRegistration();
    expect(await screen.findByRole("status")).toHaveTextContent("이미 등록된 학생");
    expect(screen.getByRole("status")).toHaveTextContent("임시 비밀번호 1234로 바로 로그인");
  });

  it("does not claim success when the server has not confirmed login readiness", async () => {
    const onCreated = vi.fn();
    db.invoke.mockResolvedValue({ data: { created: true, email_sent: false }, error: null });
    render(<ExternalStudentInvite onCreated={onCreated} />);
    fillRegistration();
    expect(await screen.findByRole("alert")).toHaveTextContent("로그인 준비 상태를 확인하지 못했습니다");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "로그인 안내 복사" })).not.toBeInTheDocument();
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByLabelText("학생 이름")).toHaveValue(" 홍길동 ");
  });

  it("blocks duplicate requests while registration is in progress", async () => {
    let finish!: (response: unknown) => void;
    db.invoke.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(<ExternalStudentInvite onCreated={vi.fn()} />);
    fillRegistration();
    expect(screen.getByRole("button", { name: "등록 중…" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "등록 중…" }));
    expect(db.invoke).toHaveBeenCalledTimes(1);
    finish({ data: { created: true, login_ready: true, temporary_password: true }, error: null });
    await waitFor(() => expect(screen.getByRole("button", { name: "학생 등록" })).toBeDisabled());
  });

  it("hides registration from student views", () => {
    auth.status = "student";
    const { container } = render(<ExternalStudentInvite onCreated={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
    expect(db.invoke).not.toHaveBeenCalled();
  });
});
