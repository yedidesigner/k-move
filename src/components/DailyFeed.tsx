import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Grid3X3, ImagePlus, Images, PanelsTopLeft, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { PageTitle, Spinner } from "@/components/lms";
import { useAuth } from "@/lib/auth";
import {
  deletePhoto,
  downloadPhoto,
  loadPhotoPage,
  MAX_CAPTION,
  PHOTO_TYPES,
  preparePhoto,
  publishPhoto,
  type DailyPhoto,
  type DraftPhoto,
} from "@/lib/daily-feed";

const dateLabel = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "long",
  day: "numeric",
});

function useObjectUrl(blob: Blob | null | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) {
      setUrl(undefined);
      return;
    }
    const local = URL.createObjectURL(blob);
    setUrl(local);
    return () => URL.revokeObjectURL(local);
  }, [blob]);
  return blob ? url : undefined;
}

function PhotoImage({
  photo,
  viewer,
  thumbnail = false,
}: {
  photo: DailyPhoto;
  viewer: string;
  thumbnail?: boolean;
}) {
  const { data, isError, refetch } = useQuery({
    queryKey: ["daily-photo", viewer, photo.path],
    queryFn: () => downloadPhoto(photo.path),
    staleTime: Infinity,
    retry: 1,
  });
  const url = useObjectUrl(data);
  if (!url)
    return (
      <div className="grid aspect-square place-content-center bg-muted text-center text-sm text-muted-foreground">
        {isError ? (
          thumbnail ? (
            "사진을 열어 다시 시도"
          ) : (
            <Button variant="outline" onClick={() => void refetch()}>
              사진 다시 불러오기
            </Button>
          )
        ) : (
          <span role="status">사진 불러오는 중…</span>
        )}
      </div>
    );
  return (
    <img
      src={url}
      alt={photo.caption || `${photo.author_name}님의 일상 사진`}
      className={
        thumbnail
          ? "aspect-square w-full object-cover"
          : "block max-h-[76dvh] w-full object-contain"
      }
    />
  );
}

function PhotoCard({
  photo,
  viewer,
  canDelete,
  onDelete,
  onEdit,
}: {
  photo: DailyPhoto;
  viewer: string;
  canDelete: boolean;
  onEdit?: ((photo: DailyPhoto) => void) | undefined;
  onDelete: (photo: DailyPhoto) => void;
}) {
  const [index, setIndex] = useState(0);
  const active = Math.min(index, photo.paths.length - 1);
  return (
    <article
      aria-label={`${photo.author_name}님의 게시물`}
      className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground"
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold"
        >
          {photo.author_name.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{photo.author_name}</p>
          <time className="text-xs text-muted-foreground" dateTime={photo.created_at}>
            {dateLabel.format(new Date(photo.created_at))}
          </time>
        </div>
        {onEdit && photo.author_id === viewer && (
          <Button variant="ghost" onClick={() => onEdit(photo)}>
            수정
          </Button>
        )}
        {canDelete && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="게시물 삭제"
            onClick={() => onDelete(photo)}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      <div className="bg-muted">
        <PhotoImage photo={{ ...photo, path: photo.paths[active]! }} viewer={viewer} />
        {photo.paths.length > 1 && (
          <div className="flex items-center justify-center gap-4 py-2">
            <Button variant="ghost" disabled={!active} onClick={() => setIndex(active - 1)}>
              이전 사진
            </Button>
            <span>
              {active + 1} / {photo.paths.length}
            </span>
            <Button
              variant="ghost"
              disabled={active === photo.paths.length - 1}
              onClick={() => setIndex(active + 1)}
            >
              다음 사진
            </Button>
          </div>
        )}
      </div>
      {photo.caption && (
        <p className="whitespace-pre-wrap break-words px-4 py-4 text-base leading-relaxed [overflow-wrap:anywhere]">
          {photo.caption}
        </p>
      )}
    </article>
  );
}

function Preview({ item, viewer }: { item: DraftPhoto; viewer: string }) {
  const local = useObjectUrl(item.blob);
  const remote = useQuery({
    queryKey: ["daily-photo", viewer, item.path],
    queryFn: () => downloadPhoto(item.path),
    enabled: !item.blob,
    staleTime: Infinity,
  });
  const saved = useObjectUrl(remote.data);
  return (
    <img
      alt="사진 미리보기"
      src={local ?? saved}
      className="aspect-square w-full rounded object-cover"
    />
  );
}
function Composer({
  userId,
  onPublish,
  original,
  onClose,
}: {
  userId: string;
  onPublish: () => void;
  original?: DailyPhoto;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState(!!original);
  const [id, setId] = useState(() => original?.id ?? crypto.randomUUID());
  const [items, setItems] = useState<DraftPhoto[]>(
    () => original?.paths.map((path) => ({ path })) ?? [],
  );
  const [caption, setCaption] = useState(original?.caption ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  function close() {
    setOpen(false);
    setItems([]);
    setCaption("");
    setError("");
    setId(crypto.randomUUID());
    onClose?.();
  }
  async function choose(files: File[]) {
    if (!files.length || lock.current) return;
    if (items.length + files.length > 10) {
      setError("사진은 10장까지 올릴 수 있습니다.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const added: DraftPhoto[] = [];
      for (const file of files)
        added.push({
          path: `${userId}/${id}/${crypto.randomUUID()}.jpg`,
          blob: await preparePhoto(file),
        });
      setItems((old) => [...old, ...added]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "사진을 준비하지 못했습니다.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function save() {
    if (!items.length || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await publishPhoto(id, items, caption, original);
      close();
      onPublish();
    } catch {
      setError("저장하지 못했습니다. 연결 상태와 게시물의 최신 내용을 확인해 주세요.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!lock.current) {
          if (next) setOpen(true);
          else close();
        }
      }}
    >
      {!original && (
        <DialogTrigger asChild>
          <Button className="min-h-11">
            <Plus />
            사진 올리기
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[92dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl">
        <DialogTitle>{original ? "게시물 수정" : "새 게시물"}</DialogTitle>
        <DialogDescription>사진 1~10장 · JPG, PNG, WebP · 장당 최대 20MB</DialogDescription>
        <div className="grid grid-cols-3 gap-2">
          {items.map((item, i) => (
            <div key={item.path}>
              <Preview item={item} viewer={userId} />
              <Button
                variant="ghost"
                disabled={busy}
                aria-label={`${i + 1}번째 사진 빼기`}
                onClick={() => setItems(items.filter((x) => x !== item))}
              >
                빼기
              </Button>
            </div>
          ))}
        </div>
        <label className="relative flex min-h-12 items-center justify-center gap-2 rounded border border-dashed">
          <ImagePlus />
          사진 추가 ({items.length}/10)
          <input
            aria-label="사진 선택"
            type="file"
            multiple
            accept={PHOTO_TYPES.join(",")}
            disabled={busy || items.length === 10}
            className="absolute inset-0 w-full cursor-pointer opacity-0"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              void choose(files);
            }}
          />
        </label>
        <label className="grid gap-2">
          멘션 · 사진 설명
          <textarea
            className="rounded border p-3"
            rows={3}
            maxLength={MAX_CAPTION}
            value={caption}
            disabled={busy}
            onChange={(e) => setCaption(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy || !items.length} onClick={() => void save()}>
          {busy ? "처리 중…" : original ? "수정 저장" : "게시하기"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function DailyFeed() {
  const { user, status, isStudentPreview, canUseDailyFeed } = useAuth();
  const viewer = user?.id ?? "";
  const queryClient = useQueryClient();
  const feedKey = ["daily-feed", viewer];
  const feed = useInfiniteQuery({
    queryKey: feedKey,
    queryFn: ({ pageParam }) => loadPhotoPage(pageParam),
    initialPageParam: null as Pick<DailyPhoto, "id" | "created_at"> | null,
    getNextPageParam: (page) => page.next,
    enabled: !!viewer && canUseDailyFeed,
  });
  const [view, setView] = useState<"feed" | "grid">("feed");
  const [editing, setEditing] = useState<DailyPhoto | null>(null);
  const [detail, setDetail] = useState<DailyPhoto | null>(null);
  const [removing, setRemoving] = useState<DailyPhoto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [notice, setNotice] = useState("");
  const canDelete = (photo: DailyPhoto) =>
    !isStudentPreview && (status === "instructor" || photo.author_id === viewer);
  function confirmDelete(photo: DailyPhoto) {
    setDetail(null);
    setRemoving(photo);
    setDeleteError(false);
  }
  async function remove() {
    if (!removing || deleting || !canDelete(removing)) return;
    setDeleting(true);
    setDeleteError(false);
    try {
      await deletePhoto(removing);
      const id = removing.id;
      queryClient.setQueryData<typeof feed.data>(
        feedKey,
        (old) =>
          old && {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              photos: page.photos.filter((photo) => photo.id !== id),
            })),
          },
      );
      queryClient.removeQueries({ queryKey: ["daily-photo", viewer, id], exact: true });
      setRemoving(null);
      setNotice("게시물을 삭제했습니다.");
      void feed.refetch();
    } catch {
      setDeleteError(true);
    } finally {
      setDeleting(false);
    }
  }
  const posts = feed.data?.pages.flatMap((page) => page.photos) ?? [];
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {editing && (
        <Composer
          key={editing.id}
          original={editing}
          userId={viewer}
          onClose={() => setEditing(null)}
          onPublish={() => {
            setNotice("게시물을 수정했습니다.");
            void feed.refetch();
          }}
        />
      )}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <PageTitle title="일상 사진" description="K-MOVE 반에서 함께 보는 사진 피드" />
        {canUseDailyFeed && !isStudentPreview && (
          <Composer
            userId={viewer}
            onPublish={() => {
              setNotice("사진을 게시했습니다.");
              void feed.refetch();
            }}
          />
        )}
      </header>
      <p role="status" className={notice ? "text-sm text-muted-foreground" : "sr-only"}>
        {notice}
      </p>
      {!canUseDailyFeed ? (
        <p>이 피드는 K-MOVE 수강생과 강사가 이용할 수 있습니다.</p>
      ) : feed.isPending ? (
        <Spinner label="피드를 불러오는 중" />
      ) : (
        <>
          {feed.isError && (
            <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
              사진 목록을 불러오지 못했습니다.
              <Button
                variant="outline"
                onClick={() =>
                  void (feed.isFetchNextPageError ? feed.fetchNextPage() : feed.refetch())
                }
              >
                다시 시도
              </Button>
            </div>
          )}
          {!posts.length && !feed.isError && (
            <section className="grid min-h-72 place-content-center justify-items-center gap-3 rounded-xl border border-dashed border-border bg-muted/25 px-6 text-center">
              <span className="grid size-14 place-items-center rounded-full border border-border bg-card">
                <Camera aria-hidden className="size-6" />
              </span>
              <h2 className="text-lg font-semibold">아직 올라온 사진이 없어요</h2>
              {!isStudentPreview && (
                <p className="text-sm text-muted-foreground">
                  오늘 남기고 싶은 한 장을 올려 보세요.
                </p>
              )}
            </section>
          )}
          {posts.length > 0 && (
            <>
              <div role="group" aria-label="사진 보기 방식" className="flex justify-end gap-1">
                <Button
                  variant={view === "feed" ? "secondary" : "ghost"}
                  aria-pressed={view === "feed"}
                  onClick={() => setView("feed")}
                >
                  <PanelsTopLeft aria-hidden />
                  피드
                </Button>
                <Button
                  variant={view === "grid" ? "secondary" : "ghost"}
                  aria-pressed={view === "grid"}
                  onClick={() => setView("grid")}
                >
                  <Grid3X3 aria-hidden />
                  모아보기
                </Button>
              </div>
              {view === "feed" ? (
                <div className="mx-auto grid max-w-xl gap-6">
                  {posts.map((photo) => (
                    <PhotoCard
                      key={photo.id}
                      photo={photo}
                      viewer={viewer}
                      canDelete={canDelete(photo)}
                      onDelete={confirmDelete}
                      onEdit={
                        isStudentPreview
                          ? undefined
                          : (photo) => {
                              setDetail(null);
                              setEditing(photo);
                            }
                      }
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1 sm:gap-2">
                  {posts.map((photo) => (
                    <button
                      key={photo.id}
                      className="overflow-hidden rounded-sm bg-muted focus-visible:outline-2"
                      aria-label={`${photo.author_name}님의 사진 보기`}
                      onClick={() => setDetail(photo)}
                    >
                      <PhotoImage photo={photo} viewer={viewer} thumbnail />
                    </button>
                  ))}
                </div>
              )}
              {feed.hasNextPage && (
                <Button
                  variant="outline"
                  className="mx-auto flex"
                  disabled={feed.isFetching}
                  onClick={() => void feed.fetchNextPage()}
                >
                  <Images aria-hidden />
                  {feed.isFetchingNextPage ? "불러오는 중…" : "이전 사진 더 보기"}
                </Button>
              )}
            </>
          )}
        </>
      )}
      <Dialog
        open={!!detail}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
      >
        <DialogContent
          aria-describedby={undefined}
          className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-xl p-3 pt-10"
        >
          <DialogTitle className="sr-only">사진 상세</DialogTitle>
          {detail && (
            <PhotoCard
              photo={detail}
              viewer={viewer}
              canDelete={canDelete(detail)}
              onDelete={confirmDelete}
              onEdit={
                isStudentPreview
                  ? undefined
                  : (photo) => {
                      setDetail(null);
                      setEditing(photo);
                    }
              }
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open && !deleting) setRemoving(null);
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] rounded-xl">
          <DialogTitle>게시물을 삭제할까요?</DialogTitle>
          <DialogDescription>피드에서 사진과 설명이 함께 삭제됩니다.</DialogDescription>
          {deleteError && (
            <p role="alert" className="text-sm text-destructive">
              삭제를 확인하지 못했습니다. 피드를 다시 확인해 주세요.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={deleting} onClick={() => setRemoving(null)}>
              취소
            </Button>
            <Button variant="destructive" disabled={deleting} onClick={() => void remove()}>
              {deleting ? "삭제 중…" : "삭제하기"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
