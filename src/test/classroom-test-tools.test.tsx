import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClassroomTestTools } from "@/components/instructor/ClassroomTestTools";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), reload: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => ({ functions: { invoke: mocks.invoke } }) }));
vi.mock("@/lib/classroom-context", () => ({ useClassroom: () => ({ reload: mocks.reload }) }));

const accounts = [
  { name: "수강생K", user_id: "student-k", created: false, temporary_password: false },
  { name: "수강생T", user_id: "student-t", created: true, temporary_password: true },
  { name: "수강생C", user_id: "student-c", created: true, temporary_password: true },
];
function openTools() {
  render(<ClassroomTestTools />);
  fireEvent.click(screen.getByText("학생 테스트 계정 · K / T / C"));
}
function row(name: string) {
  return within(screen.getByRole("row", { name: new RegExp(name) }));
}
beforeEach(() => {
  mocks.invoke.mockReset().mockResolvedValue({ data: { accounts }, error: null });
  mocks.reload.mockReset().mockResolvedValue(undefined);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("제한된 K/T/C 테스트 계정 도구", () => {
  it("requests only prepare, with no arbitrary student input or setup credential", async () => {
    openTools();
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "테스트 계정 확인·준비" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "이미 설정한 비밀번호는 유지됩니다",
    );
    expect(mocks.invoke).toHaveBeenCalledExactlyOnceWith("kmove-classroom-tests", {
      body: { action: "prepare" },
    });
    expect(row("수강생K").getByText("개인이 설정한 비밀번호")).toBeInTheDocument();
    expect(row("수강생K").queryByText(/1234/)).not.toBeInTheDocument();
    expect(row("수강생T").getByText("1234 · 최초 설정 필요")).toBeInTheDocument();
    expect(mocks.reload).toHaveBeenCalledOnce();
  });

  it("does not invoke reset when the instructor cancels confirmation", () => {
    vi.mocked(window.confirm).mockReturnValue(false);
    openTools();
    fireEvent.click(screen.getByRole("button", { name: "테스트 비밀번호 초기화" }));
    expect(window.confirm).toHaveBeenCalledOnce();
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(mocks.reload).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("sends the fixed reset action after confirmation and reports returned password states", async () => {
    mocks.invoke.mockResolvedValue({
      data: { accounts: accounts.map((account) => ({ ...account, temporary_password: true })) },
      error: null,
    });
    openTools();
    fireEvent.click(screen.getByRole("button", { name: "테스트 비밀번호 초기화" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "세 테스트 계정의 비밀번호를 1234로 초기화했습니다",
    );
    expect(mocks.invoke).toHaveBeenCalledExactlyOnceWith("kmove-classroom-tests", {
      body: { action: "reset" },
    });
    expect(screen.getAllByText("1234 · 최초 설정 필요")).toHaveLength(3);
  });

  it("keeps completed rows from a partial failure and never announces that all accounts succeeded", async () => {
    mocks.invoke.mockResolvedValueOnce({
      data: null,
      error: {
        context: {
          json: async () => ({
            error: "수강생C 준비에 실패했습니다.",
            accounts: accounts.slice(0, 2),
          }),
        },
      },
    });
    openTools();
    fireEvent.click(screen.getByRole("button", { name: "테스트 계정 확인·준비" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("수강생C 준비에 실패했습니다");
    expect(row("수강생K").getByText("개인이 설정한 비밀번호")).toBeInTheDocument();
    expect(row("수강생T").getByText("1234 · 최초 설정 필요")).toBeInTheDocument();
    expect(row("수강생C").getByText("확인·준비 버튼으로 확인")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(mocks.reload).not.toHaveBeenCalled();
    mocks.invoke.mockResolvedValueOnce({
      data: null,
      error: {
        context: {
          json: async () => {
            throw new Error("unavailable response");
          },
        },
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "테스트 계정 확인·준비" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "테스트 계정 상태를 확인하지 못했습니다",
    );
    expect(row("수강생K").getByText("개인이 설정한 비밀번호")).toBeInTheDocument();
    expect(row("수강생T").getByText("1234 · 최초 설정 필요")).toBeInTheDocument();
  });

  it("reports an authorization rejection without marking any account ready", async () => {
    mocks.invoke.mockResolvedValue({
      data: null,
      error: { context: { json: async () => ({ error: "강사 계정으로 로그인해 주세요." }) } },
    });
    openTools();
    fireEvent.click(screen.getByRole("button", { name: "테스트 계정 확인·준비" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("강사 계정으로 로그인해 주세요");
    expect(screen.getAllByText("확인·준비 버튼으로 확인")).toHaveLength(3);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(mocks.reload).not.toHaveBeenCalled();
  });

  it("blocks repeated prepare and reset actions while the first request is pending", async () => {
    let finish!: (value: unknown) => void;
    mocks.invoke.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    openTools();
    fireEvent.click(screen.getByRole("button", { name: "테스트 계정 확인·준비" }));
    const preparing = screen.getByRole("button", { name: "처리 중…" });
    const reset = screen.getByRole("button", { name: "테스트 비밀번호 초기화" });
    expect(preparing).toBeDisabled();
    expect(reset).toBeDisabled();
    fireEvent.click(preparing);
    fireEvent.click(reset);
    expect(mocks.invoke).toHaveBeenCalledOnce();
    expect(window.confirm).not.toHaveBeenCalled();
    await act(async () => {
      finish({ data: { accounts }, error: null });
    });
    expect(await screen.findByRole("status")).toBeInTheDocument();
  });
});
