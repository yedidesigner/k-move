import { useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, MessageCircle } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

export function PhotoSocial({
  id,
  caption,
  author,
  dots,
}: {
  id: string;
  caption: string;
  author: string;
  dots: ReactNode;
}) {
  const { user, isStudentPreview, status } = useAuth();
  const viewer = user?.id;
  const key = ["photo-social", viewer, id];
  const client = useQueryClient();
  const [open, setOpen] = useState(false),
    [draft, setDraft] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [limit, setLimit] = useState(20);
  const locked = useRef(false),
    draftId = useRef("");
  const summary = useQuery({
    queryKey: key,
    queryFn: async () => {
      const db = getSupabase();
      const [likes, comments] = await Promise.all([
        db.from("kmove_photo_likes").select("user_id").eq("post_id", id),
        db
          .from("kmove_photo_comments")
          .select("id", { count: "exact", head: true })
          .eq("post_id", id),
      ]);
      if (likes.error || comments.error) throw likes.error ?? comments.error;
      return {
        liked: likes.data.some((r) => r.user_id === viewer),
        likes: likes.data.length,
        comments: comments.count ?? 0,
      };
    },
  });
  const thread = useQuery({
    queryKey: [...key, "comments", limit],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from("kmove_photo_comments")
        .select("id,user_id,author_name,body")
        .eq("post_id", id)
        .order("created_at")
        .order("id")
        .limit(limit + 1);
      if (error) throw error;
      return data;
    },
  });
  async function act(fn: () => Promise<void>) {
    if (locked.current || isStudentPreview) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
      await client.invalidateQueries({ queryKey: key });
    } catch {
      setError("저장하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  async function like() {
    const t = getSupabase().from("kmove_photo_likes");
    const { error } = summary.data?.liked
      ? await t.delete().eq("post_id", id).eq("user_id", viewer)
      : await t.insert({ post_id: id });
    if (error && error.code !== "23505") throw error;
  }
  async function comment() {
    if (!draft.trim()) return;
    draftId.current ||= crypto.randomUUID();
    const { error } = await getSupabase()
      .from("kmove_photo_comments")
      .insert({ id: draftId.current, post_id: id, body: draft.trim() });
    if (error && error.code !== "23505") throw error;
    setDraft("");
    draftId.current = "";
    setLimit(Math.max(limit, (summary.data?.comments ?? 0) + 1));
  }
  return (
    <div className="px-3 pb-4 text-sm">
      <div className="relative flex min-h-12 items-center gap-1">
        <button
          type="button"
          className="grid size-10 place-items-center"
          disabled={isStudentPreview || busy || !summary.data}
          aria-label={summary.data?.liked ? "좋아요 취소" : "좋아요"}
          aria-pressed={!!summary.data?.liked}
          onClick={() => void act(like)}
        >
          <Heart size={26} className={summary.data?.liked ? "fill-red-500 stroke-red-500" : ""} />
        </button>
        <button
          type="button"
          className="grid size-10 place-items-center"
          aria-label="댓글"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <MessageCircle size={25} />
        </button>
        {dots}
      </div>
      {summary.data && <p className="mb-1 font-semibold">좋아요 {summary.data.likes}개</p>}
      {summary.isError && (
        <button onClick={() => void summary.refetch()}>반응 다시 불러오기</button>
      )}
      {caption && (
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
          <strong>{author}</strong> {caption}
        </p>
      )}
      {!!summary.data?.comments && !open && (
        <button className="mt-2 text-muted-foreground" onClick={() => setOpen(true)}>
          댓글 {summary.data.comments}개 모두 보기
        </button>
      )}
      {open && (
        <section aria-label="댓글 목록" className="mt-3 space-y-3 border-t pt-3">
          {thread.isPending ? (
            "댓글 불러오는 중…"
          ) : thread.isError ? (
            <button onClick={() => void thread.refetch()}>댓글 다시 불러오기</button>
          ) : thread.data.length === 0 ? (
            "아직 댓글이 없습니다."
          ) : (
            thread.data.slice(0, limit).map((c) => (
              <p key={c.id} className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                <strong>{c.author_name}</strong> {c.body}{" "}
                {!isStudentPreview && (viewer === c.user_id || status === "instructor") && (
                  <button
                    className="ml-2 text-xs text-muted-foreground"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        const { error } = await getSupabase()
                          .from("kmove_photo_comments")
                          .delete()
                          .eq("id", c.id);
                        if (error) throw error;
                      })
                    }
                  >
                    삭제
                  </button>
                )}
              </p>
            ))
          )}
          {(thread.data?.length ?? 0) > limit && (
            <button onClick={() => setLimit(limit + 20)}>댓글 더 보기</button>
          )}
          {!isStudentPreview && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void act(comment);
              }}
            >
              <input
                aria-label="댓글 입력"
                placeholder="댓글 달기…"
                maxLength={1000}
                disabled={busy}
                className="min-w-0 flex-1 rounded border px-3 py-2"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  draftId.current = "";
                }}
              />
              <button
                disabled={busy || !draft.trim()}
                className="px-2 font-semibold text-blue-600 disabled:opacity-40"
              >
                게시
              </button>
            </form>
          )}
        </section>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
