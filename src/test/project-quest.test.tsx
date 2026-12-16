import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import Quest from "@/quest/app/quest";
import { NoQuestAccess, parseBoard } from "@/quest/lib/api";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ isSupabaseConfigured: () => true, getSupabase: () => ({ rpc }) }));

const scrollTo = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollTo");
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value: vi.fn() });
});
afterAll(() => {
  if (scrollTo) Object.defineProperty(HTMLElement.prototype, "scrollTo", scrollTo);
  else Reflect.deleteProperty(HTMLElement.prototype, "scrollTo");
});
afterEach(() => {
  cleanup();
  rpc.mockReset();
});

// The owner is deliberately neither the first nor the last row.
const roster = Array.from({ length: 15 }, (_, index) => ({
  key: "00000000-0000-4000-8000-" + String(index + 1).padStart(12, "0"),
  mine: index === 7,
  name: "학습자" + String(index + 1).padStart(2, "0"),
  revision: index + 3,
  planSize: 5,
  projects: [
    {
      id: "portfolio-" + index,
      title: "개인 포트폴리오",
      portfolio: true,
      start: "2026-10-01",
      due: "2027-02-28",
      history: [
        {
          id: "entry-" + index,
          progress: 35,
          status: "진행 중",
          time: "2026-12-01T01:00:00Z",
          note: "",
          link: "",
        },
      ],
    },
  ],
}));
const owner = roster[7]!;
const dialog = () => within(screen.getByRole("dialog"));

function mount(role: "student" | "instructor" | "preview") {
  const board = parseBoard({
    teacher: role !== "student",
    players: role === "student" ? roster : roster.map((p) => ({ ...p, mine: false })),
  });
  rpc.mockResolvedValue({ data: board, error: null });
  const denied = vi.fn();
  render(
    <Quest
      initial={board.players}
      initialTab={1}
      preview={role === "preview"}
      instructor={role === "instructor"}
      denied={denied}
    />,
  );
  return denied;
}

it("shows the full class but makes peers' work read-only", () => {
  mount("student");
  expect(screen.getAllByLabelText(/플레이어 정보/)).toHaveLength(15);
  expect(screen.getByLabelText(/학습자01.*프로젝트 1/)).toBeDisabled();
  expect(screen.getByLabelText(/학습자08.*프로젝트 1/)).toBeEnabled();
  fireEvent.click(screen.getByLabelText(/^학습자01.*개인 포트폴리오/));
  expect(dialog().getByRole("progressbar")).toHaveAttribute("aria-valuenow", "35");
  expect(
    dialog().queryByRole("button", { name: /프로젝트 수정|프로젝트 추가|기록하기|계획 설정/ }),
  ).toBeNull();
});

it("creates a project for the current student even when only a peer matches the search", async () => {
  mount("student");
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "학습자01" } });
  fireEvent.click(screen.getByRole("button", { name: /프로젝트 추가/ }));
  expect(dialog().getByText(owner.name)).toBeVisible();
  expect(dialog().queryByRole("combobox")).toBeNull();
  fireEvent.change(dialog().getByLabelText(/프로젝트 이름/), { target: { value: "브랜드 연구" } });
  fireEvent.click(dialog().getByRole("button", { name: /프로젝트 추가/ }));
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("kmove_quest_save", {
      p_student: owner.key,
      p_revision: owner.revision,
      p_change: expect.objectContaining({ kind: "new", title: "브랜드 연구" }),
    }),
  );
});

it("logs only the signed-in student's own project", async () => {
  mount("student");
  fireEvent.click(screen.getByRole("button", { name: /기록하기/ }));
  expect(dialog().getByText(owner.name)).toBeVisible();
  expect(dialog().getAllByRole("combobox")).toHaveLength(1);
  fireEvent.change(dialog().getByRole("textbox", { name: /작업 기록/ }), {
    target: { value: "초안 검토" },
  });
  fireEvent.click(dialog().getByRole("button", { name: /기록 저장/ }));
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("kmove_quest_save", {
      p_student: owner.key,
      p_revision: owner.revision,
      p_change: expect.objectContaining({
        kind: "log",
        project: owner.projects[0]!.id,
        note: "초안 검토",
      }),
    }),
  );
});

it("stops editing when the server revokes a student's access", async () => {
  const denied = mount("student");
  fireEvent.click(screen.getByLabelText(/^학습자08.*개인 포트폴리오/));
  fireEvent.click(dialog().getByRole("button", { name: "프로젝트 수정" }));
  fireEvent.change(dialog().getByLabelText(/프로젝트 이름/), { target: { value: "새 제목" } });
  rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "quest_forbidden" } });
  fireEvent.click(dialog().getByRole("button", { name: /변경 저장/ }));
  await waitFor(() => expect(denied).toHaveBeenCalledOnce());
  expect(rpc).toHaveBeenCalledWith("kmove_quest_save", {
    p_student: owner.key,
    p_revision: owner.revision,
    p_change: expect.objectContaining({
      kind: "edit",
      project: owner.projects[0]!.id,
      title: "새 제목",
    }),
  });
});

it("lets instructors choose every student and edit a selected portfolio", async () => {
  mount("instructor");
  fireEvent.click(screen.getByRole("button", { name: /프로젝트 추가/ }));
  expect(dialog().getAllByRole("option")).toHaveLength(15);
  fireEvent.click(dialog().getByRole("button", { name: "닫기" }));
  fireEvent.click(screen.getByLabelText(/^학습자15.*개인 포트폴리오/));
  fireEvent.click(dialog().getByRole("button", { name: "프로젝트 수정" }));
  fireEvent.change(dialog().getByLabelText(/프로젝트 이름/), {
    target: { value: "최종 포트폴리오" },
  });
  fireEvent.click(dialog().getByRole("button", { name: /변경 저장/ }));
  const selected = roster[14]!;
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("kmove_quest_save", {
      p_student: selected.key,
      p_revision: selected.revision,
      p_change: expect.objectContaining({
        kind: "edit",
        project: selected.projects[0]!.id,
        title: "최종 포트폴리오",
      }),
    }),
  );
});

it("keeps the instructor's student preview read-only", () => {
  mount("preview");
  expect(screen.queryByRole("button", { name: /프로젝트 추가|기록하기/ })).toBeNull();
  expect(screen.getAllByLabelText(/프로젝트 1/).every((b) => b.hasAttribute("disabled"))).toBe(
    true,
  );
  fireEvent.click(screen.getByLabelText(/학습자08.*플레이어 정보/));
  expect(
    dialog().queryByRole("button", { name: /프로젝트 수정|프로젝트 추가|기록하기|계획 설정/ }),
  ).toBeNull();
});

it("rejects a student payload with a missing or ambiguous owner", () => {
  for (const mine of [false, true]) {
    expect(() =>
      parseBoard({ teacher: false, players: roster.map((p) => ({ ...p, mine })) }),
    ).toThrow(NoQuestAccess);
  }
});
