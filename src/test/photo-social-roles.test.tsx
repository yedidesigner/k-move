import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { test, vi, expect } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PhotoSocial } from "@/components/PhotoSocial";
const state = vi.hoisted(() => ({
  status: "student",
  preview: false,
  like: false,
  comments: [] as any[],
}));
vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ user: { id: "me" }, status: state.status, isStudentPreview: state.preview }),
}));
vi.mock("@/lib/supabase", () => ({
  getSupabase: () => ({
    from: (name: string) => {
      const likes = name.endsWith("likes");
      return {
        select: (_s: string, opts: any) => ({
          eq: () =>
            opts
              ? { count: state.comments.length, error: null }
              : likes
                ? { data: state.like ? [{ user_id: "me" }] : [], error: null }
                : {
                    order: () => ({
                      order: () => ({ limit: () => ({ data: state.comments, error: null }) }),
                    }),
                  },
        }),
        insert: (v: any) => {
          if (likes) state.like = true;
          else state.comments.push({ ...v, user_id: "me", author_name: "작성자" });
          return { error: null };
        },
        delete: () => ({
          eq: () => ({
            eq: () => {
              state.like = false;
              return { error: null };
            },
          }),
        }),
      };
    },
  }),
}));
test.each([
  ["student", false],
  ["instructor", false],
  ["student", true],
] as const)("like, unlike and comment as %s (preview %s)", async (role, preview) => {
  cleanup();
  state.like = false;
  state.comments = [];
  state.status = role;
  state.preview = preview;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PhotoSocial id="p" author="학생" caption="사진" dots={null} />
    </QueryClientProvider>,
  );
  await screen.findByText("좋아요 0개");
  fireEvent.click(screen.getByRole("button", { name: "좋아요" }));
  await screen.findByText("좋아요 1개");
  await waitFor(() => expect(screen.getByRole("button", { name: "좋아요 취소" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "좋아요 취소" }));
  await screen.findByText("좋아요 0개");
  fireEvent.click(screen.getByRole("button", { name: "댓글" }));
  await screen.findByText("아직 댓글이 없습니다.");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "반가워요" } });
  fireEvent.click(screen.getByRole("button", { name: "게시" }));
  await screen.findByText(/반가워요/);
});
