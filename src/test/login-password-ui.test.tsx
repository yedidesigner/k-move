import type { ComponentType, ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route as LoginRoute } from "@/routes/login";
import { Route as PasswordRoute } from "@/routes/_app/password";

const auth = vi.hoisted(() => ({
  status: "signedOut",
  user: { user_metadata: { username: "테스트 수강생" }, app_metadata: {} as Record<string, unknown> },
  needsPinSetup: false,
  isPasswordRecovery: false,
  signIn: vi.fn(),
  changePassword: vi.fn(),
}));
const db = vi.hoisted(() => ({ updateUser: vi.fn(), resetPasswordForEmail: vi.fn() }));
vi.mock("@/lib/auth", () => ({ useAuth: () => auth }));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({ auth: db }) }));
vi.mock("@tanstack/react-router", async importOriginal => ({
  ...await importOriginal<typeof import("@tanstack/react-router")>(),
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => <a href={to} className={className}>{children}</a>,
}));
vi.mock("@/components/AuthRedirect", async importOriginal => ({
  ...await importOriginal<typeof import("@/components/AuthRedirect")>(),
  AuthRedirect: ({ to }: { to: string }) => <div data-testid="auth-redirect">{to}</div>,
}));
const Login = LoginRoute.options.component as ComponentType;
const Password = PasswordRoute.options.component as ComponentType;
const search = vi.spyOn(LoginRoute, "useSearch");
vi.spyOn(PasswordRoute, "useSearch").mockReturnValue({});

beforeEach(() => {
  auth.status = "signedOut";
  auth.user.app_metadata = {};
  auth.needsPinSetup = false;
  auth.isPasswordRecovery = false;
  auth.signIn.mockReset().mockResolvedValue(undefined);
  auth.changePassword.mockReset().mockResolvedValue(undefined);
  db.updateUser.mockReset().mockResolvedValue({ error: null });
  db.resetPasswordForEmail.mockReset().mockResolvedValue({ error: null });
  search.mockReturnValue({});
});
afterEach(cleanup);

function fillPassword(current: string, next: string, confirm = next) {
  fireEvent.change(screen.getByLabelText("현재 비밀번호"), { target: { value: current } });
  fireEvent.change(screen.getByLabelText("새 비밀번호", { exact: true }), { target: { value: next } });
  fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), { target: { value: confirm } });
}

describe("Provisioned name login", () => {
  it("offers name login with temporary-PIN guidance and no public student roster", () => {
    const { container } = render(<Login />);
    expect(screen.getByLabelText("로그인 이름")).toHaveAttribute("autocomplete", "username");
    expect(screen.getByLabelText("비밀번호")).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByRole("button", { name: "로그인" })).toBeDisabled();
    expect(screen.queryByText("회원가입")).not.toBeInTheDocument();
    expect(container.querySelector("datalist")).toBeNull();
    expect(container.textContent).not.toContain("1111");
    expect(screen.getByText(/본명과 임시 비밀번호로 로그인한 뒤/)).toBeVisible();
    expect(screen.queryByLabelText("이메일")).not.toBeInTheDocument();
  });

  it("passes a legacy English login through and prevents repeated submission while busy", async () => {
    let finish!: () => void;
    auth.signIn.mockReturnValue(new Promise<void>(resolve => { finish = resolve; }));
    render(<Login />);
    fireEvent.change(screen.getByLabelText("로그인 이름"), { target: { value: "tomset" } });
    fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "2479" } });
    fireEvent.click(screen.getByRole("button", { name: "로그인" }));
    expect(auth.signIn).toHaveBeenCalledWith("tomset", "2479");
    expect(screen.getByRole("button", { name: "로그인 중…" })).toBeDisabled();
    expect(screen.getByLabelText("로그인 이름")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "로그인 중…" }));
    expect(auth.signIn).toHaveBeenCalledTimes(1);
    finish();
    await waitFor(() => expect(screen.getByRole("button", { name: "로그인" })).toBeEnabled());
  });

  it("shows the same error for an unknown name or incorrect password", async () => {
    auth.signIn.mockRejectedValue({ code: "invalid_credentials" });
    render(<Login />);
    fireEvent.change(screen.getByLabelText("로그인 이름"), { target: { value: "테스트 수강생" } });
    fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "2479" } });
    fireEvent.click(screen.getByRole("button", { name: "로그인" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("이름 또는 비밀번호가 올바르지 않습니다.");
  });

  it("submits 1234 as the student's password without opening email verification", async () => {
    render(<Login />);
    fireEvent.change(screen.getByLabelText("로그인 이름"), { target: { value: "홍길동" } });
    fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "1234" } });
    fireEvent.click(screen.getByRole("button", { name: "로그인" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "로그인" })).toBeEnabled());
    expect(auth.signIn).toHaveBeenCalledWith("홍길동", "1234");
    expect(screen.queryByLabelText("이메일")).not.toBeInTheDocument();
    expect(db.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it.each([[true, "/password"], [false, "/"]] as const)("routes authenticated students with setup=%s to %s", (required, destination) => {
    auth.status = "student";
    auth.needsPinSetup = required;
    render(<Login />);
    expect(screen.getByTestId("auth-redirect")).toHaveTextContent(destination);
    expect(screen.queryByLabelText("이메일")).not.toBeInTheDocument();
  });

  it("offers password recovery only on request and retains the existing login callback URL", async () => {
    render(<Login />);
    fireEvent.click(screen.getByRole("button", { name: "비밀번호를 잊으셨나요?" }));
    expect(screen.getByRole("heading", { name: "비밀번호 재설정" })).toBeVisible();
    fireEvent.change(screen.getByLabelText("이메일"), { target: { value: "STUDENT@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 재설정 링크 받기" }));
    expect(await screen.findByRole("status")).toHaveTextContent("비밀번호 재설정 링크");
    expect(db.resetPasswordForEmail).toHaveBeenCalledWith("student@example.com", {
      redirectTo: new URL("/login", window.location.origin).href,
    });
    expect(auth.signIn).not.toHaveBeenCalled();
  });
});

describe("Tutoring first-login password setup", () => {
  beforeEach(() => {
    auth.status = "student";
    auth.user.app_metadata = { kmove_external_type: "private" };
    auth.needsPinSetup = true;
  });

  function fillNewPin(pin: string) {
    fireEvent.change(screen.getByLabelText("새 비밀번호", { exact: true }), { target: { value: pin } });
    fireEvent.change(screen.getByLabelText("새 비밀번호 확인"), { target: { value: pin } });
  }

  it("requires a new PIN distinct from 1234 before allowing LMS access", () => {
    render(<Password />);
    expect(screen.getByRole("heading", { name: "최초 비밀번호 설정" })).toBeVisible();
    expect(screen.queryByRole("link", { name: "LMS 시작하기" })).not.toBeInTheDocument();
    fillNewPin("1234");
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 설정" }));
    expect(screen.getByRole("alert")).toHaveTextContent("임시 비밀번호 1234와 다른 숫자 4자리");
    expect(db.updateUser).not.toHaveBeenCalled();
    expect(screen.queryByTestId("auth-redirect")).not.toBeInTheDocument();
  });

  it("automatically opens HOME only after the saved PIN is verified, without another form or start button", async () => {
    const { rerender } = render(<Password />);
    fillNewPin("0248");
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 설정" }));
    expect(await screen.findByRole("status")).toHaveTextContent("비밀번호를 설정했습니다");
    expect(db.updateUser).toHaveBeenCalledWith({ password: "Kmove:0248" });
    expect(screen.queryByTestId("auth-redirect")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "LMS 시작하기" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("새 비밀번호", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("새 비밀번호 확인")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "비밀번호 설정" })).not.toBeInTheDocument();

    auth.needsPinSetup = false;
    rerender(<Password />);
    expect(await screen.findByTestId("auth-redirect")).toHaveTextContent(/^\/$/);
    expect(screen.queryByRole("link", { name: "LMS 시작하기" })).not.toBeInTheDocument();
    expect(db.updateUser).toHaveBeenCalledTimes(1);
    expect(auth.signIn).not.toHaveBeenCalled();
    expect(db.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("does not redirect an existing student who opens password settings without saving", () => {
    auth.needsPinSetup = false;
    render(<Password />);
    expect(screen.getByLabelText("새 비밀번호", { exact: true })).toBeVisible();
    expect(screen.queryByTestId("auth-redirect")).not.toBeInTheDocument();
    expect(db.updateUser).not.toHaveBeenCalled();
  });

  it("waits for the password save to finish even if Auth verifies the PIN first", async () => {
    let finish!: (value: { error: null }) => void;
    db.updateUser.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { rerender } = render(<Password />);
    fillNewPin("0248");
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 설정" }));

    auth.needsPinSetup = false;
    rerender(<Password />);
    expect(screen.queryByTestId("auth-redirect")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "설정 중…" })).toBeDisabled();

    await act(async () => {
      finish({ error: null });
    });
    expect(await screen.findByTestId("auth-redirect")).toHaveTextContent(/^\/$/);
    expect(screen.queryByLabelText("새 비밀번호", { exact: true })).not.toBeInTheDocument();
  });

  it("waits until the recovery session is cleared before automatically opening HOME", async () => {
    auth.isPasswordRecovery = true;
    auth.needsPinSetup = false;
    const { rerender } = render(<Password />);
    fillNewPin("0248");
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 설정" }));
    await screen.findByRole("status");
    expect(screen.queryByTestId("auth-redirect")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("새 비밀번호", { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "비밀번호 설정" })).not.toBeInTheDocument();

    auth.isPasswordRecovery = false;
    rerender(<Password />);
    expect(await screen.findByTestId("auth-redirect")).toHaveTextContent(/^\/$/);
  });

  it.each(["loading", "error"])(
    "does not redirect while Auth status is %s after saving",
    async (status) => {
      const { rerender } = render(<Password />);
      fillNewPin("0248");
      fireEvent.click(screen.getByRole("button", { name: "비밀번호 설정" }));
      await screen.findByRole("status");

      auth.needsPinSetup = false;
      auth.status = status;
      rerender(<Password />);
      expect(screen.queryByTestId("auth-redirect")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("새 비밀번호", { exact: true })).not.toBeInTheDocument();

      auth.status = "student";
      rerender(<Password />);
      expect(await screen.findByTestId("auth-redirect")).toHaveTextContent(/^\/$/);
    },
  );

  it("labels an established student's recovery session as password reset", () => {
    auth.isPasswordRecovery = true;
    render(<Password />);
    expect(screen.getByRole("heading", { name: "비밀번호 재설정" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "최초 비밀번호 설정" })).not.toBeInTheDocument();
  });

  it("keeps setup required and reports a password-update failure", async () => {
    db.updateUser.mockResolvedValue({ error: new Error("unavailable") });
    const { rerender } = render(<Password />);
    fillNewPin("0248");
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 설정" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("비밀번호를 설정하지 못했습니다");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "LMS 시작하기" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("auth-redirect")).not.toBeInTheDocument();
    expect(screen.getByLabelText("새 비밀번호", { exact: true })).toHaveValue("0248");
    expect(screen.getByLabelText("새 비밀번호 확인")).toHaveValue("0248");
    expect(screen.getByRole("button", { name: "비밀번호 설정" })).toBeEnabled();
    expect(auth.needsPinSetup).toBe(true);

    auth.needsPinSetup = false;
    rerender(<Password />);
    expect(screen.queryByTestId("auth-redirect")).not.toBeInTheDocument();
  });
});

describe("Self-service password change", () => {
  it("rejects confirmation mismatch without calling the authentication service", () => {
    render(<Password />);
    fillPassword("1111", "2479", "2480");
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));
    expect(screen.getByRole("alert")).toHaveTextContent("새 비밀번호와 확인란이 일치하지 않습니다.");
    expect(auth.changePassword).not.toHaveBeenCalled();
  });

  it("rejects the unchanged password before making a request", () => {
    render(<Password />);
    fillPassword("1111", "1111");
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));
    expect(screen.getByRole("alert")).toHaveTextContent("현재 비밀번호와 다른 비밀번호를 선택해 주세요.");
    expect(auth.changePassword).not.toHaveBeenCalled();
  });

  it("explains an incorrect current password without showing success", async () => {
    auth.changePassword.mockRejectedValue(new Error("auth/current-password-incorrect"));
    render(<Password />);
    fillPassword("1111", "2479");
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("현재 비밀번호가 일치하지 않습니다.");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("changes the password and clears every password input on success", async () => {
    render(<Password />);
    fillPassword("1111", "2479");
    fireEvent.click(screen.getByRole("button", { name: "비밀번호 변경" }));
    await screen.findByRole("status");
    expect(auth.changePassword).toHaveBeenCalledWith("1111", "2479");
    for (const name of ["현재 비밀번호", "새 비밀번호", "새 비밀번호 확인"]) {
      expect(screen.getByLabelText(name, { exact: true })).toHaveValue("");
    }
    expect(screen.getByRole("status")).toHaveTextContent("다음 로그인부터 새 비밀번호를 사용하세요.");
    expect(screen.queryByTestId("auth-redirect")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "비밀번호 변경" })).toBeEnabled();
  });
});
