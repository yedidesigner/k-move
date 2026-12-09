import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DailyFeed } from "@/components/DailyFeed";
import type { DailyPhoto } from "@/lib/daily-feed";

const mock = vi.hoisted(() => ({
  auth: { user: { id: "me" }, status: "student", isStudentPreview: false, canUseDailyFeed: true },
  photos: [] as DailyPhoto[],
  publish: vi.fn(),
  remove: vi.fn(),
  load: vi.fn(),
  prepare: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => mock.auth }));
vi.mock("@/lib/daily-feed", () => ({
  PHOTO_TYPES: ["image/jpeg", "image/png", "image/webp"],
  MAX_CAPTION: 1000,
  publishPhoto: mock.publish,
  deletePhoto: mock.remove,
  preparePhoto: mock.prepare,
  downloadPhoto: mock.download,
  loadPhotoPage: mock.load,
}));
const myPhoto = {
  id: "post-1",
  path: "me/photo.jpg",
  paths: ["me/photo.jpg"],
  version: 1,
  author_id: "me",
  author_name: "작성자",
  created_at: "2026-11-29T08:00:00Z",
  caption: "오늘의 사진",
};
const peerPhoto = { ...myPhoto, id: "post-2", author_name: "반 친구", author_id: "peer" };
const imageBlob = new Blob(["photo"], { type: "image/jpeg" });
beforeEach(() => {
  vi.resetAllMocks();
  Object.assign(mock.auth, { status: "student", isStudentPreview: false, canUseDailyFeed: true });
  mock.photos = [];
  mock.load.mockImplementation(async () => ({ photos: [...mock.photos], next: null }));
  mock.prepare.mockResolvedValue(imageBlob);
  mock.download.mockResolvedValue(imageBlob);
  vi.stubGlobal(
    "URL",
    class extends URL {
      static override createObjectURL() {
        return "blob:test";
      }
      static override revokeObjectURL() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <DailyFeed />
    </QueryClientProvider>,
  );
}

it("publishes one photo and preserves the draft path across a failed request", async () => {
  mock.publish.mockRejectedValueOnce(new Error("offline")).mockImplementationOnce(async () => {
    mock.photos = [myPhoto];
  });
  show();
  await screen.findByText("아직 올라온 사진이 없어요");
  fireEvent.click(screen.getByRole("button", { name: "사진 올리기" }));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByRole("button", { name: "게시하기" })).toBeDisabled();
  fireEvent.change(dialog.getByLabelText("사진 선택"), {
    target: { files: [new File(["x"], "photo.png", { type: "image/png" })] },
  });
  fireEvent.change(dialog.getByRole("textbox"), { target: { value: "오늘의 사진" } });
  await waitFor(() => expect(dialog.getByRole("button", { name: "게시하기" })).toBeEnabled());
  fireEvent.click(dialog.getByRole("button", { name: "게시하기" }));
  await dialog.findByRole("alert");
  fireEvent.click(dialog.getByRole("button", { name: "게시하기" }));
  expect(await screen.findByRole("article", { name: "작성자님의 게시물" })).toBeInTheDocument();
  expect(mock.publish.mock.calls[0]).toEqual(mock.publish.mock.calls[1]);
  expect(mock.publish).toHaveBeenCalledWith(
    expect.any(String),
    [expect.objectContaining({ blob: imageBlob })],
    "오늘의 사진",
    undefined,
  );
});

it("opens a grid photo and removes only the student's own post after confirmation", async () => {
  mock.photos = [myPhoto, peerPhoto];
  mock.remove.mockImplementation(async () => {
    mock.photos = [peerPhoto];
  });
  show();
  await screen.findByRole("article", { name: "반 친구님의 게시물" });
  expect(screen.getAllByRole("button", { name: "게시물 삭제" })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "모아보기" }));
  fireEvent.click(screen.getByRole("button", { name: "작성자님의 사진 보기" }));
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "게시물 삭제" }));
  expect(mock.remove).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "삭제하기" }));
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "작성자님의 사진 보기" })).not.toBeInTheDocument(),
  );
  expect(mock.remove).toHaveBeenCalledWith(myPhoto);
});

it("keeps the instructor's student preview read-only", async () => {
  mock.auth.isStudentPreview = true;
  mock.photos = [myPhoto];
  show();
  await screen.findByRole("article");
  expect(screen.queryByRole("button", { name: "사진 올리기" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "게시물 삭제" })).not.toBeInTheDocument();
});

it("does not request photos for accounts outside the class", () => {
  mock.auth.canUseDailyFeed = false;
  show();
  expect(
    screen.getByText("OUR SPACE는 K-MOVE 수강생과 강사가 이용할 수 있습니다."),
  ).toBeInTheDocument();
  expect(mock.load).not.toHaveBeenCalled();
});

it("edits an existing album's photos and mention without changing the post id", async () => {
  mock.photos = [{ ...myPhoto, paths: [myPhoto.path, "me/extra.jpg"] }, peerPhoto];
  show();
  await screen.findByText("1 / 2");
  fireEvent.click(screen.getByRole("button", { name: "다음 사진" }));
  expect(screen.getByText("2 / 2")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "수정" })).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "수정" }));
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.click(dialog.getByRole("button", { name: "1번째 사진 빼기" }));
  fireEvent.change(dialog.getByLabelText("사진 선택"), {
    target: { files: ["1", "2"].map((n) => new File(["x"], n + ".png", { type: "image/png" })) },
  });
  await dialog.findByRole("button", { name: "3번째 사진 빼기" });
  fireEvent.change(dialog.getByRole("textbox"), { target: { value: "@반친구 함께 찍은 사진" } });
  fireEvent.click(dialog.getByRole("button", { name: "수정 저장" }));
  await waitFor(() =>
    expect(mock.publish).toHaveBeenCalledWith(
      myPhoto.id,
      [
        { path: "me/extra.jpg" },
        expect.objectContaining({ blob: imageBlob }),
        expect.objectContaining({ blob: imageBlob }),
      ],
      "@반친구 함께 찍은 사진",
      mock.photos[0],
    ),
  );
});
