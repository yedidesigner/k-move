import { useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUp, ArrowDown, X, Plus, Trash2, Pencil } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { type Category, type Video, categoryIds, inGroup, reviewVideos } from "@/lib/video-library";

export const button =
  "inline-flex min-h-10 items-center justify-center gap-1.5 border px-3 py-2 text-sm hover:border-foreground disabled:opacity-40";
export const choice = (active: boolean) =>
  button + (active ? " border-primary bg-primary text-primary-foreground" : " bg-card");
function Panel({
  title,
  description,
  children,
  busy,
  close,
}: {
  title: string;
  description: string;
  children: ReactNode;
  busy: boolean;
  close: () => void;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/45" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[81] flex max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col bg-background shadow-xl">
          <div className="flex items-center justify-between border-b px-5 py-3">
            <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
            <Dialog.Close className="p-2" aria-label="닫기" disabled={busy}>
              <X size={20} />
            </Dialog.Close>
          </div>
          <Dialog.Description className="px-5 pt-4 text-sm text-muted-foreground">
            {description}
          </Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function CategoryManager({
  categories,
  videos,
  refresh,
  close,
}: {
  categories: Category[];
  videos: Video[];
  refresh: () => Promise<void>;
  close: () => void;
}) {
  const [editing, setEditing] = useState("");
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const roots = categories.filter((c) => !c.parent_id);
  const children = (id: string) => categories.filter((c) => c.parent_id === id);
  const current = categories.find((c) => c.id === editing);
  const fixed = !!current && children(current.id).length > 0;
  function edit(c?: Category, under = "") {
    setEditing(c?.id ?? "");
    setName(c?.name ?? "");
    setParent(c?.parent_id ?? under);
    setMessage("");
  }
  async function run(
    fn: () => PromiseLike<{ error: { code: string } | null }>,
    success: string,
    reset = false,
  ) {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await fn();
      if (error) {
        setMessage(
          error.code === "23505"
            ? "같은 위치에 이 이름이 이미 있습니다."
            : error.code === "23503"
              ? "연결된 영상이나 소분류를 먼저 옮겨 주세요."
              : "저장하지 못했습니다. 새로고침 후 다시 시도해 주세요.",
        );
        return;
      }
      await refresh();
      if (reset) edit();
      setMessage(success);
    } catch {
      setMessage("변경 결과를 불러오지 못했습니다. 새로고침해 주세요.");
    } finally {
      setBusy(false);
    }
  }
  function submit() {
    const parent_id = parent || null;
    const siblings = categories.filter((c) => c.parent_id === parent_id);
    const position =
      current && current.parent_id === parent_id
        ? current.position
        : Math.max(0, ...siblings.map((c) => c.position)) + 1;
    const payload = { name: name.trim(), parent_id, position };
    void run(
      () => {
        const table = getSupabase().from("kmove_video_categories");
        return (current ? table.update(payload).eq("id", current.id) : table.insert(payload))
          .select("id")
          .single();
      },
      current ? "수정했습니다." : "추가했습니다.",
      true,
    );
  }
  function row(c: Category, siblings: Category[], index: number) {
    const used = videos.filter((v) => inGroup(v, c.id, categories)).length;
    const locked = used > 0 || children(c.id).length > 0;
    function move(direction: number) {
      const ids = siblings.map((item) => item.id);
      ids.splice(index, 1);
      ids.splice(index + direction, 0, c.id);
      void run(
        () => getSupabase().rpc("kmove_order_video_categories", { p_ids: ids }),
        "순서를 변경했습니다.",
      );
    }
    const icon = "grid size-9 shrink-0 place-items-center hover:bg-muted disabled:opacity-25";
    return (
      <div
        key={c.id}
        className={
          "flex items-center gap-0.5 border-b py-1 " +
          (c.parent_id ? "pl-4" : "bg-muted/60 pl-2 font-semibold")
        }
      >
        <div className="min-w-0 flex-1 break-all text-sm">
          {c.name} <span className="text-xs font-normal text-muted-foreground">{used}개</span>
        </div>
        {!c.parent_id && (
          <button
            className={icon}
            aria-label={c.name + " 소분류 추가"}
            title="소분류 추가"
            onClick={() => edit(undefined, c.id)}
          >
            <Plus size={16} />
          </button>
        )}
        <button
          className={icon}
          aria-label={c.name + " 위로"}
          disabled={!index}
          onClick={() => move(-1)}
        >
          <ArrowUp size={15} />
        </button>
        <button
          className={icon}
          aria-label={c.name + " 아래로"}
          disabled={index === siblings.length - 1}
          onClick={() => move(1)}
        >
          <ArrowDown size={15} />
        </button>
        <button
          className={icon}
          aria-label={c.name + " 수정"}
          title="이름·위치 수정"
          onClick={() => edit(c)}
        >
          <Pencil size={15} />
        </button>
        <button
          className={icon}
          aria-label={c.name + " 삭제"}
          disabled={locked}
          title={locked ? "영상과 소분류를 먼저 옮겨 주세요" : "삭제"}
          onClick={() => {
            if (window.confirm("‘" + c.name + "’ 카테고리를 삭제할까요?"))
              void run(
                () =>
                  getSupabase()
                    .from("kmove_video_categories")
                    .delete()
                    .eq("id", c.id)
                    .select("id")
                    .single(),
                "삭제했습니다.",
                editing === c.id || parent === c.id,
              );
          }}
        >
          <Trash2 size={15} />
        </button>
      </div>
    );
  }
  return (
    <Panel
      title="카테고리 관리"
      description="대분류 옆 + 로 소분류를 만드세요. 영상이나 소분류가 있는 항목은 먼저 내용을 옮긴 뒤 삭제할 수 있습니다."
      busy={busy}
      close={close}
    >
      <form
        className="mx-5 my-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && name.trim()) submit();
        }}
      >
        <fieldset disabled={busy} className="flex flex-wrap gap-2">
          <select
            className={button + " max-w-full bg-card"}
            value={parent}
            disabled={fixed}
            onChange={(e) => setParent(e.target.value)}
            aria-label="상위 카테고리"
          >
            <option value="">대분류</option>
            {roots
              .filter((c) => c.id !== editing)
              .map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name} 하위
                </option>
              ))}
          </select>
          <input
            className="min-h-10 min-w-28 flex-1 border bg-background px-3 text-sm"
            value={name}
            required
            placeholder={parent ? "소분류 이름" : "대분류 이름"}
            aria-label="카테고리 이름"
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
          />
          <button className={choice(true)} disabled={!name.trim()}>
            {current ? "변경 저장" : "추가"}
          </button>
          {current && (
            <button type="button" className={button} onClick={() => edit()}>
              취소
            </button>
          )}
        </fieldset>
      </form>
      {message && (
        <p role="status" className="px-5 pb-3 text-sm">
          {message}
        </p>
      )}
      <fieldset disabled={busy} className="min-h-0 overflow-y-auto px-5 pb-5">
        {roots.map((c, i) => (
          <div key={c.id}>
            {row(c, roots, i)}
            {children(c.id).map((s, j, a) => row(s, a, j))}
          </div>
        ))}
      </fieldset>
    </Panel>
  );
}

export function ReviewPanel({
  rows,
  categories,
  done,
  close,
}: {
  rows: Video[];
  categories: Category[];
  done: (message: string) => void;
  close: () => void;
}) {
  const first = rows[0]!;
  const batch = rows.length > 1;
  const published = !!first.published_at;
  const [ids, setIds] = useState(batch ? [] : categoryIds(first));
  const [note, setNote] = useState(first.instructor_note);
  const [pinned, setPinned] = useState(first.pinned);
  const [isShort, setIsShort] = useState<boolean | null>(batch ? null : first.is_short);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const chip = (c: Category) => (
    <button
      key={c.id}
      className={choice(ids.includes(c.id)) + " max-w-full break-all"}
      aria-pressed={ids.includes(c.id)}
      onClick={() =>
        setIds((prev) => (prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]))
      }
    >
      {c.name}
    </button>
  );
  async function save(publish: boolean | null) {
    const formatOnly = publish === null;
    if (
      batch &&
      !window.confirm(
        formatOnly
          ? rows.length + "개 영상의 형식만 " + (isShort ? "쇼츠" : "일반 영상") + "로 변경할까요?"
          : rows.length +
              "개 영상의 기존 분류를 선택한 분류로 교체하고 " +
              (publish && !published ? "게시" : "저장") +
              "할까요?",
      )
    )
      return;
    setBusy(true);
    try {
      await reviewVideos(
        rows,
        formatOnly ? null : ids,
        publish,
        batch ? null : note.trim(),
        batch ? null : pinned,
        isShort,
      );
      if (formatOnly) {
        done(rows.length + "개 영상의 형식을 변경했습니다.");
        return;
      }
      done(
        rows.length +
          "개 영상을 " +
          (publish && !published
            ? "게시했습니다."
            : !publish && published
              ? "비공개로 전환했습니다."
              : "저장했습니다."),
      );
    } catch {
      setError("저장하지 못했습니다. 창을 닫고 목록을 새로고침한 뒤 다시 시도해 주세요.");
      setBusy(false);
    }
  }
  return (
    <Panel
      title={batch ? rows.length + "개 영상 일괄 분류" : "영상 분류 및 게시"}
      description={
        batch
          ? "형식만 변경하면 기존 카테고리와 공개 상태가 유지됩니다. 일괄 분류 시 선택한 카테고리로 교체됩니다."
          : first.title
      }
      busy={busy}
      close={close}
    >
      <fieldset disabled={busy} className="min-h-0 overflow-y-auto p-5">
        <div role="group" aria-label="영상 형식" className="mb-5">
          <h3 className="mb-2 text-sm font-semibold">영상 형식</h3>
          <div className="flex flex-wrap gap-2">
            {batch && (
              <button
                className={choice(isShort === null)}
                aria-pressed={isShort === null}
                onClick={() => setIsShort(null)}
              >
                기존 형식 유지
              </button>
            )}
            <button
              className={choice(isShort === false)}
              aria-pressed={isShort === false}
              onClick={() => setIsShort(false)}
            >
              일반 영상
            </button>
            <button
              className={choice(isShort === true)}
              aria-pressed={isShort === true}
              onClick={() => setIsShort(true)}
            >
              쇼츠
            </button>
            {batch && (
              <button
                className={button + " ml-auto"}
                disabled={busy || isShort === null}
                onClick={() => save(null)}
              >
                형식만 변경
              </button>
            )}
          </div>
        </div>
        <h3 className="mb-1 text-sm font-semibold">카테고리</h3>
        <p className="mb-3 text-sm">
          여러 개를 선택할 수 있습니다. 소분류를 선택하면 대분류에도 표시됩니다.
        </p>
        {categories
          .filter((c) => !c.parent_id)
          .map((root) => (
            <div key={root.id} className="flex flex-wrap items-start gap-2 border-t py-3">
              <div className="min-w-24 font-semibold">{chip(root)}</div>
              <div className="flex flex-1 flex-wrap gap-1.5">
                {categories.filter((c) => c.parent_id === root.id).map(chip)}
              </div>
            </div>
          ))}
        {!categories.length && <p>카테고리 관리에서 대분류를 먼저 추가해 주세요.</p>}
        {!batch && (
          <>
            <label className="mt-3 block text-sm">
              강사 추천 글 (선택)
              <textarea
                value={note}
                maxLength={300}
                onChange={(e) => setNote(e.target.value)}
                placeholder="학생에게 추천하는 이유를 적어 주세요."
                className="mt-2 block w-full border bg-background p-3"
              />
            </label>
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
              />
              추천 영상 상단에 고정
            </label>
          </>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="px-5 text-sm">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2 border-t p-4">
        {!published && (
          <button
            disabled={busy || (!ids.length && batch)}
            className={button}
            onClick={() => save(false)}
          >
            비공개 저장
          </button>
        )}
        {published && !batch && (
          <button disabled={busy} className={button} onClick={() => save(false)}>
            비공개로 전환
          </button>
        )}
        <button disabled={busy || !ids.length} className={choice(true)} onClick={() => save(true)}>
          {published ? "변경 저장" : "게시"}
        </button>
      </div>
    </Panel>
  );
}
