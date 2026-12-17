import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { VideoConnection } from "@/components/VideoConnection";

import { Settings2, Bookmark, CheckCircle, Pin, Search } from "lucide-react";
import { CategoryManager, ReviewPanel, button, choice } from "@/components/VideoCategories";
import {
  type Video,
  categoryIds,
  categoryPath,
  compareVideos,
  inGroup,
  readLibrary,
  saveMark,
} from "@/lib/video-library";
export const Route = createFileRoute("/_app/videos")({
  head: () => ({
    meta: [
      { title: "VIDEOS · 추천 영상 | YEJI'S DESIGN CLASS" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Videos,
});

const formats = [
  { value: "all", label: "전체" },
  { value: "video", label: "일반 영상" },
  { value: "shorts", label: "쇼츠" },
] as const;
type Format = (typeof formats)[number]["value"];
function matchesFormat(video: Video, format: Format) {
  return format === "all" || video.is_short === (format === "shorts");
}
function Videos() {
  const { status, user } = useAuth();
  return <VideoLibrary key={status + user?.id} instructor={status === "instructor"} />;
}
function VideoLibrary({ instructor }: { instructor: boolean }) {
  const [pending, setPending] = useState(instructor);
  const [format, setFormat] = useState<Format>("all");
  const shortsView = format === "shorts";
  const pageSize = shortsView ? 20 : 24;
  const [root, setRoot] = useState("");
  const [sub, setSub] = useState("");
  const [query, setQuery] = useState("");
  const [marks, setMarks] = useState("");
  const [sort, setSort] = useState("latest");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [review, setReview] = useState<Video[]>([]);
  const [manage, setManage] = useState(false);
  const [library, setLibrary] = useState<Awaited<ReturnType<typeof readLibrary>> | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    readLibrary(instructor)
      .then((data) => {
        if (active) setLibrary(data);
      })
      .catch(() => {
        if (active) setError("영상을 불러오지 못했습니다.");
      });
    return () => {
      active = false;
    };
  }, [instructor]);
  function reset() {
    setPage(0);
    setSelected([]);
    setMessage("");
  }
  async function refresh() {
    setBusy(true);
    setSelected([]);
    setError("");
    try {
      setLibrary(await readLibrary(instructor));
    } catch {
      setError("최신 목록을 불러오지 못했습니다.");
      throw new Error();
    } finally {
      setBusy(false);
    }
  }
  const { categories = [], videos = [] } = library ?? {};
  const roots = categories.filter((c) => !c.parent_id);
  const activeRoot = roots.find((c) => c.id === root)?.id ?? "";
  const children = categories.filter((c) => c.parent_id === activeRoot);
  const activeSub = children.find((c) => c.id === sub)?.id ?? "";
  const candidates = videos.filter(
    (v) =>
      !v.published_at === pending &&
      (v.title + " " + v.channel_name).toLowerCase().includes(query.trim().toLowerCase()) &&
      (marks === "saved"
        ? v.marks[0]?.saved
        : marks === "watched"
          ? v.marks[0]?.watched
          : marks === "unwatched"
            ? !v.marks[0]?.watched
            : marks === "unassigned"
              ? !v.category
              : true),
  );
  const base = candidates.filter((v) => matchesFormat(v, format));
  const filterId = activeSub || activeRoot;
  const topicMatches = candidates.filter((v) => !filterId || inGroup(v, filterId, categories));
  const matches = topicMatches
    .filter((v) => matchesFormat(v, format))
    .sort(
      (a, b) =>
        Number(!pending && b.pinned) - Number(!pending && a.pinned) ||
        compareVideos(a, b, sort === "views"),
    );
  const last = Math.max(0, Math.ceil(matches.length / pageSize) - 1);
  const current = Math.min(page, last);
  const rows = matches.slice(current * pageSize, (current + 1) * pageSize);
  const picked = rows.filter((v) => selected.includes(v.video_id));
  function filterButton(id: string, label: string, child = false) {
    const active = child ? activeSub === id : activeRoot === id;
    const key = id || (child ? activeRoot : "");
    const count = key ? base.filter((v) => inGroup(v, key, categories)).length : base.length;
    return (
      <button
        key={id}
        aria-pressed={active}
        className={choice(active) + " max-w-full break-all"}
        onClick={() => {
          if (child) setSub(id);
          else {
            setRoot(id);
            setSub("");
          }
          reset();
        }}
      >
        {label} <span className="text-xs tabular-nums opacity-75">{count}</span>
      </button>
    );
  }
  return (
    <section className="mx-auto max-w-6xl p-4 md:p-8">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b pb-5">
        <div>
          <p className="text-xs font-semibold tracking-widest text-muted-foreground">자료와 도구</p>
          <h1 className="mt-2 text-3xl font-bold">
            VIDEOS <span className="text-lg font-medium">추천 영상</span>
          </h1>
        </div>
        {instructor && (
          <button className={button} disabled={!library || busy} onClick={() => setManage(true)}>
            <Settings2 size={16} />
            카테고리 관리
          </button>
        )}
      </header>
      {instructor && (
        <>
          <VideoConnection />
          <div className="mb-5 flex flex-wrap gap-2">
            {[true, false].map((value) => (
              <button
                key={String(value)}
                className={choice(pending === value)}
                aria-pressed={pending === value}
                onClick={() => {
                  setPending(value);
                  setFormat("all");
                  setRoot("");
                  setSub("");
                  setQuery("");
                  setMarks("");
                  reset();
                }}
              >
                {value ? "검토 대기" : "게시 중"}{" "}
                {library && videos.filter((v) => !v.published_at === value).length}
              </button>
            ))}
            <button
              className={button + " ml-auto"}
              disabled={busy}
              onClick={() => void refresh().catch(() => {})}
            >
              새로고침
            </button>
          </div>
        </>
      )}
      {error ? (
        <p role="alert">
          {error}{" "}
          <button className={button} onClick={() => void refresh().catch(() => {})}>
            다시 시도
          </button>
        </p>
      ) : !library ? (
        <p role="status">영상을 불러오는 중입니다.</p>
      ) : (
        <>
          {instructor && pending && (
            <p className="mb-3 text-sm text-muted-foreground">
              ‘LMS-보기자료’에 저장한 영상은 일반 영상으로 들어옵니다. 쇼츠는 ‘분류 및 게시’에서
              형식을 바꾸세요.
            </p>
          )}
          <div role="group" aria-label="영상 형식" className="mb-4 flex gap-4 border-b sm:gap-7">
            {formats.map((f) => {
              const active = f.value === format;
              return (
                <button
                  key={f.value}
                  className={
                    "inline-flex min-h-11 items-center gap-1.5 border-b-2 px-0.5 text-sm sm:text-base " +
                    (active
                      ? "border-foreground font-semibold"
                      : "border-transparent text-muted-foreground hover:text-foreground")
                  }
                  aria-pressed={active}
                  onClick={() => {
                    setFormat(f.value);
                    reset();
                  }}
                >
                  {f.label}
                  <span className="text-xs tabular-nums">
                    {topicMatches.filter((v) => matchesFormat(v, f.value)).length}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2" aria-label="대분류">
            {filterButton("", "전체 주제")}
            {roots.map((c) => filterButton(c.id, c.name))}
          </div>
          {!!children.length && (
            <div className="mt-2 flex flex-wrap gap-1.5 bg-muted/60 p-3" aria-label="소분류">
              {filterButton("", "하위 전체", true)}
              {children.map((c) => filterButton(c.id, c.name, true))}
            </div>
          )}
          <div className="my-5 flex flex-wrap items-center gap-2">
            <label className="flex min-h-10 min-w-44 flex-1 items-center gap-2 border bg-card px-3">
              <Search size={16} />
              <input
                type="search"
                aria-label="영상 제목 또는 채널 검색"
                className="w-full min-w-0 bg-transparent py-2 text-sm"
                placeholder="영상 제목 또는 채널 검색"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  reset();
                }}
              />
            </label>
            {(!instructor || pending) && (
              <select
                className={button + " bg-card"}
                aria-label="영상 상태"
                value={marks}
                onChange={(e) => {
                  setMarks(e.target.value);
                  reset();
                }}
              >
                <option value="">모든 영상</option>
                {pending ? (
                  <option value="unassigned">미분류</option>
                ) : (
                  <>
                    <option value="saved">북마크</option>
                    <option value="watched">시청 완료</option>
                    <option value="unwatched">미시청</option>
                  </>
                )}
              </select>
            )}
            <select
              aria-label="정렬"
              className={button + " bg-card"}
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                reset();
              }}
            >
              <option value="latest">YouTube 최신순</option>
              <option value="views">YouTube 조회수순</option>
            </select>
          </div>
          {message && (
            <p role="status" className="mb-3 text-sm">
              {message}
            </p>
          )}
          {instructor && !!rows.length && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={picked.length === rows.length}
                  onChange={(e) => setSelected(e.target.checked ? rows.map((v) => v.video_id) : [])}
                />
                이 페이지 전체 선택
              </label>
              <button
                className={choice(!!picked.length)}
                disabled={!picked.length || busy}
                onClick={() => setReview(picked)}
              >
                {picked.length}개 선택 · 일괄 분류
              </button>
            </div>
          )}
          {!rows.length ? (
            <p className="border-y py-12 text-center text-muted-foreground">
              {query || filterId || marks || format !== "all"
                ? "조건에 맞는 영상이 없습니다."
                : pending
                  ? "검토 대기 중인 영상이 없습니다."
                  : "아직 게시된 추천 영상이 없습니다."}
            </p>
          ) : (
            <div
              className={
                shortsView
                  ? "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
                  : "grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
              }
            >
              {rows.map((v) => (
                <article key={v.video_id} className="flex min-w-0 flex-col border bg-card">
                  <a
                    href={
                      (v.is_short
                        ? "https://www.youtube.com/shorts/"
                        : "https://www.youtube.com/watch?v=") + v.video_id
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="block"
                  >
                    <div className="relative">
                      <img
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        alt=""
                        className={
                          "w-full bg-muted " +
                          (shortsView
                            ? "aspect-[9/16] object-cover"
                            : v.is_short
                              ? "aspect-video object-contain bg-black"
                              : "aspect-video object-cover")
                        }
                        src={"https://i.ytimg.com/vi/" + v.video_id + "/hqdefault.jpg"}
                      />
                      {v.is_short && (
                        <span className="absolute bottom-2 left-2 bg-black/80 px-2 py-1 text-xs font-semibold tracking-wide text-white">
                          SHORTS
                        </span>
                      )}
                    </div>
                    <div className={shortsView ? "p-2.5" : "p-4"}>
                      <div className="mb-2 flex flex-wrap items-center gap-1 text-xs">
                        {v.pinned && (
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Pin size={13} />
                            고정
                          </span>
                        )}
                        {categoryIds(v).map((id) => (
                          <span key={id} className="break-all bg-muted px-2 py-1">
                            {categoryPath(categories, id)}
                          </span>
                        ))}
                      </div>
                      <h2
                        className={
                          "break-words font-semibold leading-snug" + (shortsView ? " text-sm" : "")
                        }
                      >
                        {v.title}
                      </h2>
                      <p className="mt-2 text-sm text-muted-foreground">{v.channel_name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {[
                          v.youtube_published_at &&
                            new Date(v.youtube_published_at).toLocaleDateString("ko-KR", {
                              timeZone: "Asia/Seoul",
                            }),
                          v.youtube_view_count != null &&
                            "조회 " + v.youtube_view_count.toLocaleString("ko-KR") + "회",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {v.instructor_note && (
                        <p className="mt-3 whitespace-pre-line break-words border-l-2 pl-3 text-sm">
                          {v.instructor_note}
                        </p>
                      )}
                    </div>
                  </a>
                  {instructor ? (
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t p-3">
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          aria-label={v.title + " 선택"}
                          type="checkbox"
                          checked={selected.includes(v.video_id)}
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, v.video_id]
                                : selected.filter((id) => id !== v.video_id),
                            )
                          }
                        />
                        선택
                      </label>
                      <button className={button} disabled={busy} onClick={() => setReview([v])}>
                        {pending ? "분류 및 게시" : "분류 및 공개 설정"}
                      </button>
                    </div>
                  ) : (
                    <MarkButtons
                      video={v}
                      update={(updated) =>
                        setLibrary(
                          (prev) =>
                            prev && {
                              ...prev,
                              videos: prev.videos.map((item) =>
                                item.video_id === updated.video_id ? updated : item,
                              ),
                            },
                        )
                      }
                    />
                  )}
                </article>
              ))}
            </div>
          )}
          {last > 0 && (
            <div className="mt-5 flex items-center justify-center gap-4">
              <button
                className={button}
                disabled={!current}
                onClick={() => {
                  setPage(current - 1);
                  setSelected([]);
                }}
              >
                이전
              </button>
              <span>
                {current + 1} / {last + 1}
              </span>
              <button
                className={button}
                disabled={current === last}
                onClick={() => {
                  setPage(current + 1);
                  setSelected([]);
                }}
              >
                다음
              </button>
            </div>
          )}
        </>
      )}
      {manage && (
        <CategoryManager
          categories={categories}
          videos={videos}
          refresh={refresh}
          close={() => {
            setManage(false);
            setRoot("");
            setSub("");
            reset();
          }}
        />
      )}
      {!!review.length && (
        <ReviewPanel
          rows={review}
          categories={categories}
          close={() => setReview([])}
          done={(msg) => {
            setReview([]);
            setMessage(msg);
            void refresh().catch(() => {});
          }}
        />
      )}
    </section>
  );
}
function MarkButtons({ video, update }: { video: Video; update: (v: Video) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function toggle(key: "saved" | "watched") {
    setBusy(true);
    setError(false);
    try {
      update({ ...video, marks: [await saveMark(video, key)] });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-auto flex flex-wrap gap-2 border-t p-3">
      <button
        className={choice(!!video.marks[0]?.saved)}
        aria-pressed={!!video.marks[0]?.saved}
        disabled={busy}
        onClick={() => toggle("saved")}
      >
        <Bookmark size={15} />
        북마크
      </button>
      <button
        className={choice(!!video.marks[0]?.watched)}
        aria-pressed={!!video.marks[0]?.watched}
        disabled={busy}
        onClick={() => toggle("watched")}
      >
        <CheckCircle size={15} />
        시청 완료
      </button>
      {error && (
        <p role="alert" className="text-sm">
          저장하지 못했습니다. 다시 시도해 주세요.
        </p>
      )}
    </div>
  );
}
