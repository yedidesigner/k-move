import { useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, MessageCircle } from "lucide-react";
import { getCourseData } from "@/lib/course-data";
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
  const [pendingLike, setPendingLike] = useState<boolean | null>(null);
  const locked = useRef(false),
    draftId = useRef("");
  const summary = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await getCourseData()
        .from("kmove_photo_likes")
        .select("user_id")
        .eq("post_id", id);
      if (error) throw error;
      return { liked: data.some((row) => row.user_id === viewer), likes: data.length };
    },
  });
  const commentCount = useQuery({
    queryKey: [...key, "count"],
    queryFn: async () => {
      const { count, error } = await getCourseData()
        .from("kmove_photo_comments")
        .select("id", { count: "exact", head: true })
        .eq("post_id", id);
      if (error) throw error;
      return count ?? 0;
    },
  });
  const liked = pendingLike ?? summary.data?.liked ?? false;
  const thread = useQuery({
    queryKey: [...key, "comments", limit],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await getCourseData()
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
    if (locked.current || !viewer) return;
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
    const t = getCourseData().from("kmove_photo_likes");
    const { error } = summary.data?.liked
      ? await t.delete().eq("post_id", id).eq("user_id", viewer)
      : await t.insert({ post_id: id });
    if (error && error.code !== "23505") throw error;
  }
  async function comment() {
    if (!draft.trim()) return;
    draftId.current ||= crypto.randomUUID();
    const { error } = await getCourseData()
      .from("kmove_photo_comments")
      .insert({ id: draftId.current, post_id: id, body: draft.trim() });
    if (error && error.code !== "23505") throw error;
    setOpen(true);
    setDraft("");
    draftId.current = "";
    setLimit(Math.max(limit, (commentCount.data ?? 0) + 1));
  }
  return (
    <div className="px-3 pb-4 text-sm">
      <div className="relative flex min-h-12 items-center gap-1">
        <button
          type="button"
          className="grid size-10 place-items-center"
          disabled={!viewer || busy || !summary.data}
          aria-label={liked ? "좋아요 취소" : "좋아요"}
          aria-pressed={liked}
          onClick={() => {
            if (locked.current) return;
            setPendingLike(!liked);
            void act(like).finally(() => setPendingLike(null));
          }}
        >
          <Heart size={26} className={liked ? "fill-red-500 stroke-red-500" : ""} />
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
      {!!commentCount.data && !open && (
        <button className="mt-2 text-muted-foreground" onClick={() => setOpen(true)}>
          댓글 {commentCount.data}개 모두 보기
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
                {(viewer === c.user_id || (!isStudentPreview && status === "instructor")) && (
                  <button
                    className="ml-2 text-xs text-muted-foreground"
                    disabled={busy}
                    onClick={() =>
                      void act(async () => {
                        const { error } = await getCourseData()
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
        </section>
      )}
      {viewer && (
        <form
          className="mt-3 flex gap-2"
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
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
