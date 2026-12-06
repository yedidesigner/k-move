import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { VideoConnection } from "@/components/VideoConnection";

export const Route = createFileRoute("/_app/videos")({
  head: () => ({
    meta: [
      { title: "VIDEOS · 추천 영상 | YEJI'S DESIGN CLASS" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Videos,
});

const categories = ["AI", "멘탈", "디자인"] as const;
type Category = (typeof categories)[number];
type Video = {
  video_id: string;
  title: string;
  channel_name: string;
  category: Category | null;
  youtube_published_at: string | null;
  youtube_view_count: number | null;
  published_at: string | null;
};
const pageSize = 24;
const button = "min-h-10 border px-3 py-2 text-sm disabled:opacity-50";
const choice = (active: boolean) =>
  button + (active ? " border-primary bg-primary text-primary-foreground" : " bg-card");
function Videos() {
  const { status } = useAuth();
  return <VideoLibrary key={status} instructor={status === "instructor"} />;
}

function VideoLibrary({ instructor }: { instructor: boolean }) {
  const [pending, setPending] = useState(instructor);
  const [filter, setFilter] = useState<Category | null>(null);
  const [sort, setSort] = useState<"latest" | "views">("latest");
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<{ rows: Video[]; more: boolean } | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setResult(null);
    setError("");
    let query = getSupabase()
      .from("kmove_videos")
      .select(
        "video_id,title,channel_name,category,published_at,youtube_published_at,youtube_view_count",
      );
    query = pending ? query.is("published_at", null) : query.not("published_at", "is", null);
    if (!pending && filter) query = query.eq("category", filter);
    if (sort === "views")
      query = query.order("youtube_view_count", { ascending: false, nullsFirst: false });
    query
      .order("youtube_published_at", { ascending: false, nullsFirst: false })
      .order("video_id")
      .range(page * pageSize, (page + 1) * pageSize)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError("영상을 불러오지 못했습니다. 다시 시도해 주세요.");
        else if (!data?.length && page > 0) setPage(page - 1);
        else
          setResult({
            rows: (data ?? []).slice(0, pageSize),
            more: (data?.length ?? 0) > pageSize,
          });
      });
    return () => {
      active = false;
    };
  }, [pending, filter, sort, page, version]);
  function switchTab(next: boolean) {
    setPending(next);
    setFilter(null);
    setPage(0);
  }
  return (
    <section className="mx-auto max-w-6xl p-4 md:p-8">
      <header className="mb-6 border-b pb-5">
        <p className="text-xs font-semibold tracking-widest text-muted-foreground">자료와 도구</p>
        <h1 className="mt-2 text-3xl font-bold">
          VIDEOS <span className="text-lg font-medium">추천 영상</span>
        </h1>
      </header>
      {instructor && (
        <>
          <VideoConnection />
          <div className="mb-5 flex gap-2">
            <button
              className={choice(pending)}
              aria-pressed={pending}
              onClick={() => switchTab(true)}
            >
              검토 대기
            </button>
            <button
              className={choice(!pending)}
              aria-pressed={!pending}
              onClick={() => switchTab(false)}
            >
              게시 중
            </button>
          </div>
        </>
      )}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        {!pending && (
          <div aria-label="영상 카테고리" className="flex flex-wrap gap-2">
            {([null, ...categories] as const).map((value) => (
              <button
                key={value ?? "all"}
                aria-pressed={filter === value}
                className={choice(filter === value)}
                onClick={() => {
                  setFilter(value);
                  setPage(0);
                }}
              >
                {value ?? "전체"}
              </button>
            ))}
          </div>
        )}
        <label className="ml-auto flex items-center gap-2 text-sm">
          <span>정렬</span>
          <select
            className={button + " bg-card"}
            value={sort}
            onChange={(e) => {
              setSort(e.target.value === "views" ? "views" : "latest");
              setPage(0);
            }}
          >
            <option value="latest">YouTube 최신순</option>
            <option value="views">YouTube 조회수순</option>
          </select>
        </label>
      </div>
      {error ? (
        <div role="alert">
          {error}{" "}
          <button className={button} onClick={() => setVersion((v) => v + 1)}>
            다시 시도
          </button>
        </div>
      ) : !result ? (
        <p role="status">영상을 불러오는 중입니다.</p>
      ) : result.rows.length === 0 ? (
        <p className="border-y py-12 text-center text-muted-foreground">
          {pending ? "검토 대기 중인 영상이 없습니다." : "아직 게시된 추천 영상이 없습니다."}
        </p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {result.rows.map((video) => (
            <VideoCard
              key={video.video_id}
              video={video}
              instructor={instructor}
              onChange={() => setVersion((v) => v + 1)}
            />
          ))}
        </div>
      )}
      {result && (page > 0 || result.more) && (
        <div className="mt-5 flex items-center gap-3">
          <button className={button} disabled={!page} onClick={() => setPage(page - 1)}>
            이전
          </button>
          <span>{page + 1}</span>
          <button className={button} disabled={!result.more} onClick={() => setPage(page + 1)}>
            다음
          </button>
        </div>
      )}
    </section>
  );
}

function VideoCard({
  video,
  instructor,
  onChange,
}: {
  video: Video;
  instructor: boolean;
  onChange: () => void;
}) {
  const [category, setCategory] = useState<Category | "">(video.category ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function review(publish: boolean) {
    if (publish && !category) return;
    setBusy(true);
    setError("");
    try {
      let query = getSupabase()
        .from("kmove_videos")
        .update({
          category: category || null,
          published_at: publish ? (video.published_at ?? new Date().toISOString()) : null,
        })
        .eq("video_id", video.video_id);
      query = video.published_at
        ? query.eq("published_at", video.published_at)
        : query.is("published_at", null);
      const { data, error } = await query.select("video_id").maybeSingle();
      if (error || !data) throw new Error();
      onChange();
    } catch {
      setError("변경을 저장하지 못했습니다. 새로 고친 뒤 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="flex flex-col border bg-card">
      <a
        href={"https://www.youtube.com/watch?v=" + video.video_id}
        target="_blank"
        rel="noreferrer"
        className="block"
      >
        <img
          loading="lazy"
          referrerPolicy="no-referrer"
          alt=""
          className="aspect-video w-full bg-muted object-cover"
          src={"https://i.ytimg.com/vi/" + video.video_id + "/hqdefault.jpg"}
        />
        <div className="p-4">
          <h2 className="font-semibold leading-snug">{video.title}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {video.channel_name}
            {video.category && " · " + video.category}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {[
              video.youtube_published_at &&
                new Date(video.youtube_published_at).toLocaleDateString("ko-KR", {
                  timeZone: "Asia/Seoul",
                }),
              video.youtube_view_count != null &&
                "조회 " + video.youtube_view_count.toLocaleString("ko-KR") + "회",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </a>
      {instructor && (
        <div className="mt-auto flex flex-wrap items-center gap-2 border-t p-3">
          <select
            aria-label={video.title + " 카테고리"}
            value={category}
            onChange={(e) => setCategory(e.target.value as Category | "")}
            className={button}
          >
            <option value="">카테고리 선택</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button
            disabled={!category || busy || (!!video.published_at && video.category === category)}
            className={button}
            onClick={() => review(true)}
          >
            {video.published_at ? "분류 저장" : "게시"}
          </button>
          {video.published_at && (
            <button disabled={busy} className={button} onClick={() => review(false)}>
              비공개로 전환
            </button>
          )}
          {error && (
            <p role="alert" className="w-full text-sm">
              {error}
            </p>
          )}
        </div>
      )}
    </article>
  );
}
