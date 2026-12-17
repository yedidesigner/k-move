import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, within, cleanup, waitFor } from "@testing-library/react";
import { Route } from "@/routes/_app/videos";
import { readLibrary, reviewVideos, type Video } from "@/lib/video-library";
const mock = vi.hoisted(() => ({ instructor: false, insert: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ status: mock.instructor ? "instructor" : "student" }),
}));
vi.mock("@/components/VideoConnection", () => ({ VideoConnection: () => null }));
vi.mock("@/lib/supabase", () => ({
  getSupabase: () => ({ from: () => ({ insert: mock.insert }), rpc: mock.rpc }),
}));
vi.mock("@/lib/video-library", async (original) => ({
  ...(await original<typeof import("@/lib/video-library")>()),
  readLibrary: vi.fn(),
  reviewVideos: vi.fn(),
}));
const Page = Route.options.component!;
const categories = [
  { id: "a", name: "AI", position: 1, parent_id: null },
  { id: "b", name: "디자인", position: 2, parent_id: null },
  { id: "c", name: "Claude", position: 1, parent_id: "a" },
  { id: "d", name: "ChatGPT", position: 2, parent_id: "a" },
];
const first: Video = {
  video_id: "abcdefghi01",
  is_short: true,
  title: "도구 비교",
  channel_name: "Channel1",
  category: "c",
  extra: [{ category_id: "d" }, { category_id: "b" }],
  marks: [],
  published_at: "2026-10-01",
  youtube_published_at: "2026-01-10",
  youtube_view_count: 100,
  review_version: 0,
  pinned: false,
  instructor_note: "",
};
const next = {
  ...first,
  video_id: "abcdefghi02",
  is_short: false,
  title: "다큐",
  channel_name: "Channel2",
  category: "a",
  extra: [],
  youtube_published_at: "2026-04-10",
  youtube_view_count: null,
};
const pending = {
  ...next,
  video_id: "abcdefghi03",
  title: "미공개",
  category: null,
  published_at: null,
};
beforeEach(() => {
  mock.instructor = false;
  vi.mocked(readLibrary).mockImplementation(async (instructor) => ({
    categories,
    videos: instructor ? [first, next, pending] : [first, next],
  }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
describe("추천 영상", () => {
  it("학생 화면에서 중복 없이 대분류와 소분류를 필터링한다", async () => {
    render(<Page />);
    fireEvent.click(await screen.findByRole("button", { name: "AI 2" }));
    expect(readLibrary).toHaveBeenCalledWith(false);
    expect(screen.queryByText("카테고리 관리")).toBeNull();
    expect(screen.queryByText("검토 대기")).toBeNull();
    expect(screen.getAllByRole("article")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Claude 1" }));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByText("도구 비교")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "디자인 1" }));
    expect(screen.queryByRole("button", { name: "Claude 1" })).toBeNull();
    expect(screen.getByText("도구 비교")).toBeInTheDocument();
  });
  it("업로드일과 조회수 정렬을 전환하고 채널을 검색한다", async () => {
    render(<Page />);
    await screen.findByText("다큐");
    expect(screen.getAllByRole("article")[0]).toHaveTextContent("다큐");
    fireEvent.change(screen.getByLabelText("정렬"), { target: { value: "views" } });
    expect(screen.getAllByRole("article")[0]).toHaveTextContent("도구 비교");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "channel1" } });
    expect(screen.getAllByRole("article")).toHaveLength(1);
  });
  it("분류 없는 게시를 막고 복수 카테고리를 비공개로 저장한다", async () => {
    mock.instructor = true;
    render(<Page />);
    fireEvent.click(await screen.findByText("분류 및 게시"));
    const panel = within(screen.getByRole("dialog"));
    expect(panel.getByText("게시")).toBeDisabled();
    fireEvent.click(panel.getByText("디자인"));
    fireEvent.click(panel.getByText("Claude"));
    fireEvent.click(panel.getByText("비공개 저장"));
    await waitFor(() =>
      expect(reviewVideos).toHaveBeenCalledWith([pending], ["b", "c"], false, "", false, false),
    );
  });
  it("강사가 대분류 밑에 소분류를 추가하고 사용 중인 항목은 삭제할 수 없다", async () => {
    mock.instructor = true;
    mock.insert.mockReturnValue({ select: () => ({ single: async () => ({ error: null }) }) });
    render(<Page />);
    await screen.findByText("분류 및 게시");
    fireEvent.click(screen.getByText("카테고리 관리"));
    const panel = within(screen.getByRole("dialog"));
    expect(panel.getByLabelText("Claude 삭제")).toBeDisabled();
    fireEvent.click(panel.getByLabelText("AI 소분류 추가"));
    fireEvent.change(panel.getByLabelText("카테고리 이름"), { target: { value: "새 도구" } });
    fireEvent.click(panel.getByText("추가"));
    await panel.findByText("추가했습니다.");
    expect(mock.insert).toHaveBeenCalledWith({ name: "새 도구", parent_id: "a", position: 3 });
  });
  it("쇼츠와 주제를 함께 필터링하고 영상 형식에 맞는 링크로 연다", async () => {
    render(<Page />);
    fireEvent.click(await screen.findByRole("button", { name: "쇼츠 1" }));
    fireEvent.click(screen.getByRole("button", { name: "AI 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Claude 1" }));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "https://www.youtube.com/shorts/abcdefghi01",
    );
    expect(screen.getByRole("link").querySelector("img")).toHaveClass("aspect-[9/16]");
    fireEvent.click(screen.getByRole("button", { name: "일반 영상 0" }));
    expect(screen.queryByRole("article")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "하위 전체 1" }));
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=abcdefghi02",
    );
  });
  it("강사는 쇼츠 형식을 지정하고 주제를 골라 게시할 수 있다", async () => {
    mock.instructor = true;
    render(<Page />);
    fireEvent.click(await screen.findByText("분류 및 게시"));
    const panel = within(screen.getByRole("dialog"));
    fireEvent.click(panel.getByText("쇼츠"));
    expect(panel.getByText("게시")).toBeDisabled();
    fireEvent.click(panel.getByText("디자인"));
    fireEvent.click(panel.getByText("게시"));
    await waitFor(() =>
      expect(reviewVideos).toHaveBeenCalledWith([pending], ["b"], true, "", false, true),
    );
  });
  it("여러 영상의 공개 상태와 카테고리를 유지하면서 형식만 바꾼다", async () => {
    mock.instructor = true;
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<Page />);
    fireEvent.click(await screen.findByRole("button", { name: "게시 중 2" }));
    fireEvent.click(screen.getByLabelText("이 페이지 전체 선택"));
    fireEvent.click(screen.getByText("2개 선택 · 일괄 분류"));
    const panel = within(screen.getByRole("dialog"));
    expect(panel.getByText("형식만 변경")).toBeDisabled();
    fireEvent.click(panel.getByText("쇼츠"));
    fireEvent.click(panel.getByText("형식만 변경"));
    await waitFor(() =>
      expect(reviewVideos).toHaveBeenCalledWith([next, first], null, null, null, null, true),
    );
  });
});
