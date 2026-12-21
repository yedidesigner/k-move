import { useEffect, useState, type MouseEvent } from "react";
import { ImagePlus, Replace, Trash2 } from "lucide-react";
import { getCourseData } from "@/lib/course-data";
import { FeedbackAttachments } from "@/components/FeedbackAttachments";
import {
  FEEDBACK_IMAGE_BUCKET as BUCKET,
  FEEDBACK_IMAGE_ACCEPT,
  FEEDBACK_IMAGE_LIMIT,
  validateFeedbackUpload,
} from "@/lib/feedback-attachments";

type ImageRow = {
  id: string;
  student_id: string;
  week: number;
  object_path: string;
  created_by: string;
  created_at: string;
};
type Pin = {
  id: string;
  image_id: string;
  x: number;
  y: number;
  content: string;
  created_at: string;
};
type Draft = { imageId: string; x: number; y: number } | null;
type Props = {
  studentId: string;
  studentName: string;
  week: number;
  userId: string;
  instructor: boolean;
  readOnly?: boolean;
  imagesOnly?: boolean;
  testFeedback?: boolean;
  lockedAssetIds?: readonly string[];
  onAssetsChanged?: () => void;
  onUploadBusyChange?: (busy: boolean) => void;
};

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function FeedbackWorkspace(props: Props) {
  return (
    <FeedbackWorkspaceContent
      key={`${props.studentId}:${props.week}:${props.userId}:${props.instructor}:${props.testFeedback}`}
      {...props}
    />
  );
}

function FeedbackWorkspaceContent({
  studentId,
  studentName,
  week,
  userId,
  instructor,
  readOnly = false,
  imagesOnly = false,
  testFeedback = false,
  lockedAssetIds = [],
  onAssetsChanged,
  onUploadBusyChange,
}: Props) {
  const [images, setImages] = useState<ImageRow[]>([]);
  const [pins, setPins] = useState<Pin[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Draft>(null);
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [imageAction, setImageAction] = useState<{ id: string; label: string } | null>(null);
  const [imageMessage, setImageMessage] = useState<{ id: string; text: string; failed: boolean } | null>(null);
  const isBusy = busy || uploading || imageAction !== null;
  const reload = () => setRevision((n) => n + 1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setDraft(null);
    setNote("");
    setError("");
    setImages([]);
    setPins([]);
    setUrls({});
    (async () => {
      try {
        const db = getCourseData(testFeedback);
        const im = await db
          .from("kmove_feedback_images")
          .select("id,student_id,week,object_path,created_by,created_at")
          .eq("student_id", studentId)
          .eq("week", week)
          .order("created_at", { ascending: true });
        if (im.error) throw im.error;
        const rows = (im.data || []) as ImageRow[];
        const pinResult = rows.length
          ? await db
              .from("kmove_feedback_pins")
              .select("id,image_id,x,y,content,created_at")
              .in(
                "image_id",
                rows.map((row) => row.id),
              )
              .order("created_at", { ascending: true })
          : { data: [], error: null };
        if (pinResult.error) throw pinResult.error;
        const signed = await Promise.all(
          rows.map(async (row) => {
            const result = await db.storage.from(BUCKET).createSignedUrl(row.object_path, 3600);
            if (result.error) throw result.error;
            return [row.id, result.data.signedUrl] as const;
          }),
        );
        if (active) {
          setImages(rows);
          setPins((pinResult.data || []) as Pin[]);
          setUrls(Object.fromEntries(signed));
        }
      } catch (e) {
        if (active) setError("자료를 불러오지 못했습니다: " + errText(e));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [studentId, week, revision, testFeedback]);

  function place(e: MouseEvent<HTMLImageElement>, imageId: string) {
    if (readOnly || !instructor || isBusy) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setDraft({ imageId, x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) });
    setNote("");
  }

  async function insertPin() {
    if (readOnly || !instructor || !draft || !note.trim() || isBusy) return;
    setBusy(true);
    setError("");
    try {
      const result = await getCourseData(testFeedback).from("kmove_feedback_pins").insert({
        image_id: draft.imageId,
        x: draft.x,
        y: draft.y,
        content: note.trim(),
        created_by: userId,
      });
      if (result.error) throw result.error;
      setDraft(null);
      setNote("");
      reload();
    } catch (e) {
      setError("저장 실패: " + errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(id: string) {
    if (readOnly || !instructor || !editingText.trim() || isBusy) return;
    setBusy(true);
    setError("");
    try {
      const result = await getCourseData(testFeedback)
        .from("kmove_feedback_pins")
        .update({ content: editingText.trim() })
        .eq("id", id);
      if (result.error) throw result.error;
      setEditing(null);
      reload();
    } catch (e) {
      setError("수정 실패: " + errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function removePin(id: string) {
    if (readOnly || !instructor || isBusy || !window.confirm("피드백을 삭제할까요?")) return;
    setBusy(true);
    setError("");
    try {
      const result = await getCourseData(testFeedback).from("kmove_feedback_pins").delete().eq("id", id);
      if (result.error) throw result.error;
      reload();
    } catch (e) {
      setError("삭제 실패: " + errText(e));
    } finally {
      setBusy(false);
    }
  }

  function canManage(image: ImageRow) {
    return !readOnly && image.created_by === userId && !lockedAssetIds.includes(image.id);
  }

  async function changeImage(image: ImageRow, file?: File) {
    if (!canManage(image) || isBusy) return;
    const originalPath = image.object_path;
    const action = file ? "교체" : "삭제";
    const message = (text: string, failed = true) =>
      setImageMessage({ id: image.id, text, failed });
    setImageMessage(null);
    let replacement: { extension: string; mimeType: string } | undefined;
    if (file) {
      try {
        if (file.size > FEEDBACK_IMAGE_LIMIT) throw new Error("10MB 이하의 이미지를 선택해 주세요.");
        const info = validateFeedbackUpload(file);
        if (info.kind !== "image") throw new Error("JPG, PNG, WebP 이미지만 선택해 주세요.");
        replacement = info;
      } catch (e) {
        message(errText(e));
        return;
      }
    }
    const prompt = file
      ? "이 이미지를 교체할까요? 기존 피드백과 표시 위치는 유지되며 이전 이미지는 삭제됩니다."
      : "이 이미지와 연결된 피드백을 모두 삭제할까요? 삭제한 내용은 복구할 수 없습니다.";
    if (!window.confirm(prompt)) return;

    setImageAction({ id: image.id, label: action + " 중…" });
    onUploadBusyChange?.(true);
    const db = getCourseData(testFeedback);
    const storage = db.storage.from(BUCKET);
    let uploadedPath = "";
    let committed = false;
    try {
      let newUrl = "";
      if (file && replacement) {
        const path = `${studentId}/${String(week).padStart(2, "0")}/${crypto.randomUUID()}.${replacement.extension}`;
        const upload = await storage.upload(path, file, {
          upsert: false,
          contentType: replacement.mimeType,
        });
        if (upload.error) throw upload.error;
        uploadedPath = path;
        const signed = await storage.createSignedUrl(path, 3600);
        if (signed.error) throw signed.error;
        newUrl = signed.data.signedUrl;
      }

      // Compare the old path so a stale tab cannot overwrite a newer replacement.
      const table = db.from("kmove_feedback_images");
      const mutation = uploadedPath ? table.update({ object_path: uploadedPath }) : table.delete();
      const result = await mutation
        .eq("id", image.id)
        .eq("created_by", userId)
        .eq("object_path", originalPath)
        .select("id");
      if (result.error) throw result.error;
      if (result.data?.length !== 1)
        throw new Error("이미 변경되었거나 제출된 이미지입니다. 새로고침 후 확인해 주세요.");
      committed = true;

      if (uploadedPath) {
        setImages((rows) => rows.map((row) =>
          row.id === image.id ? { ...row, object_path: uploadedPath } : row,
        ));
        setUrls((previous) => ({ ...previous, [image.id]: newUrl }));
        message("이미지를 교체했습니다.", false);
      } else {
        setImages((rows) => rows.filter((row) => row.id !== image.id));
        setPins((rows) => rows.filter((pin) => pin.image_id !== image.id));
        setUrls((previous) => {
          const updated = { ...previous };
          delete updated[image.id];
          return updated;
        });
      }
      setDraft((previous) => (previous?.imageId === image.id ? null : previous));
      onAssetsChanged?.();
      const removed = await storage.remove([originalPath]);
      if (removed.error || !removed.data?.length)
        throw new Error("이전 이미지 파일을 정리하지 못했습니다.");
    } catch (e) {
      if (committed) {
        setError("이미지 " + action + "은 완료했지만 이전 파일 정리에 실패했습니다.");
      } else {
        message("이미지 " + action + " 실패 · " + errText(e));
        if (uploadedPath) {
          try {
            const cleanup = await storage.remove([uploadedPath]);
            if (cleanup.error) throw cleanup.error;
          } catch {
            setError("임시 이미지 파일을 정리하지 못했습니다. 강사에게 문의해 주세요.");
          }
        }
      }
    } finally {
      setImageAction(null);
      onUploadBusyChange?.(false);
    }
  }

  return (
    <div className="space-y-8 pb-14">
      <FeedbackAttachments
        studentId={studentId}
        week={week}
        userId={userId}
        instructor={instructor}
        readOnly={readOnly}
        imagesOnly={imagesOnly}
        testFeedback={testFeedback}
        lockedAssetIds={lockedAssetIds}
        {...(onAssetsChanged ? { onAssetsChanged } : {})}
        onImagesUploaded={reload}
        uploadDisabled={busy || imageAction !== null}
        onUploadBusyChange={(value) => {
          setUploading(value);
          onUploadBusyChange?.(value);
        }}
      />
      <div>
        <h4 className="text-sm font-semibold">이미지 피드백</h4>
        <p className="mt-1 text-xs text-neutral-500">
          {instructor
            ? "이미지의 원하는 위치를 클릭해 피드백을 작성하세요."
            : "업로드한 이미지에서 강사의 위치별 피드백을 확인하세요."}
        </p>
      </div>
      {error && (
        <p role="alert" className="border border-red-400 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {loading && <p className="text-sm text-neutral-500">불러오는 중…</p>}
      {!loading && images.length === 0 && !error && (
        <div className="flex min-h-24 flex-col items-center justify-center border border-dashed border-neutral-300 py-5">
          <ImagePlus className="mb-2 size-5 text-neutral-400" aria-hidden="true" />
          <p className="text-sm text-neutral-500">업로드한 이미지가 없습니다.</p>
          {!readOnly && !imagesOnly && (
            <p className="mt-1 text-xs text-neutral-400">
              위의 ‘자료 업로드’에서 이미지를 선택해 주세요.
            </p>
          )}
        </div>
      )}
      {images.map((image, index) => {
        const notes = pins.filter((pin) => pin.image_id === image.id);
        const current = draft?.imageId === image.id ? draft : null;
        return (
          <section key={image.id} className="border-b border-neutral-200 pb-10">
            <div className="mb-4 flex flex-wrap items-center justify-start gap-3">
              <h4 className="shrink-0 text-xs font-bold tracking-widest">
                IMAGE {String(index + 1).padStart(2, "0")}
              </h4>
              {!readOnly && (
                <span className="text-xs text-neutral-500">
                  {image.created_by === userId ? "내가 올린 이미지" : imagesOnly || instructor ? "학생이 올린 이미지" : "강사가 올린 이미지"}
                </span>
              )}
              {lockedAssetIds.includes(image.id) && (
                <span className="text-xs text-neutral-500">제출된 원본 · 이력 보존</span>
              )}
              {canManage(image) && (
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <label className="relative flex min-h-10 cursor-pointer items-center gap-1.5 border border-neutral-300 px-3 text-xs font-medium hover:border-black focus-within:ring-2 has-[:disabled]:opacity-50">
                    <Replace className="size-3.5" aria-hidden="true" />
                    이미지 교체
                    <input
                      type="file"
                      className="absolute inset-0 size-full cursor-pointer opacity-0"
                      accept={FEEDBACK_IMAGE_ACCEPT}
                      aria-label={studentName + " " + week + "주차 " + (index + 1) + "번째 이미지 교체"}
                      disabled={isBusy}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (file) void changeImage(image, file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void changeImage(image)}
                    aria-label={studentName + " " + week + "주차 " + (index + 1) + "번째 이미지 삭제"}
                    className="flex min-h-10 items-center gap-1.5 border border-neutral-300 px-3 text-xs font-medium text-red-700 hover:border-red-700 disabled:opacity-50"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" /> 이미지 삭제
                  </button>
                </div>
              )}
            </div>
            {imageAction?.id === image.id && <p role="status" className="mb-3 text-sm">{imageAction.label}</p>}
            {imageMessage?.id === image.id && (
              <p role={imageMessage.failed ? "alert" : "status"}
                className={"mb-3 text-sm " + (imageMessage.failed ? "text-red-700" : "text-neutral-600")}>
                {imageMessage.text}
              </p>
            )}
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(185px,1fr)]">
              <div className="min-w-0">
                <div className="relative border border-neutral-200 bg-neutral-100">
                  {urls[image.id] ? (
                    <>
                      <img
                        src={urls[image.id]}
                        alt={studentName + " " + week + "주차 이미지 " + (index + 1)}
                        onClick={(e) => place(e, image.id)}
                        className={"block h-auto w-full " + (instructor ? "cursor-crosshair" : "")}
                      />
                      {notes.map((pin, n) => (
                        <span
                          key={pin.id}
                          aria-label={"피드백 위치 " + (n + 1)}
                          style={{ left: pin.x + "%", top: pin.y + "%" }}
                          className="pointer-events-none absolute grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-black text-xs font-bold text-white shadow"
                        >
                          {n + 1}
                        </span>
                      ))}
                      {current && (
                        <span
                          style={{ left: current.x + "%", top: current.y + "%" }}
                          className="pointer-events-none absolute grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-black bg-yellow-300 text-xs font-bold"
                        >
                          +
                        </span>
                      )}
                    </>
                  ) : (
                    <p className="p-3 text-xs text-neutral-500">이미지 URL을 가져올 수 없습니다.</p>
                  )}
                </div>
              </div>
              <div className="min-w-0 space-y-4">
                {notes.map((pin, n) => (
                  <article key={pin.id} className="border-b border-neutral-200 pb-4">
                    <div className="mb-2 flex items-center gap-2">
                      <span className="grid size-6 place-items-center rounded-full bg-black text-xs text-white">
                        {n + 1}
                      </span>
                      <strong className="flex-1 text-xs">
                        피드백 {String(n + 1).padStart(2, "0")}
                      </strong>
                      {instructor && !readOnly && (
                        <button
                          type="button"
                          className="text-xs underline"
                          onClick={() => {
                            setEditing(pin.id);
                            setEditingText(pin.content);
                          }}
                        >
                          수정
                        </button>
                      )}
                      {instructor && !readOnly && (
                        <button
                          type="button"
                          className="text-xs underline"
                          onClick={() => void removePin(pin.id)}
                        >
                          삭제
                        </button>
                      )}
                    </div>
                    {editing === pin.id ? (
                      <div className="space-y-2">
                        <textarea
                          value={editingText}
                          maxLength={3000}
                          rows={3}
                          aria-label="피드백 수정"
                          onChange={(e) => setEditingText(e.target.value)}
                          className="w-full border border-neutral-400 p-2 text-sm"
                        />
                        <div className="flex gap-3 text-xs">
                          <button
                            type="button"
                            disabled={isBusy || !editingText.trim()}
                            onClick={() => void saveEdit(pin.id)}
                          >
                            저장
                          </button>
                          <button type="button" onClick={() => setEditing(null)}>
                            취소
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap break-words text-sm leading-6">
                        {pin.content}
                      </p>
                    )}
                  </article>
                ))}
                {current && instructor && (
                  <div className="space-y-3 border-2 border-black p-3">
                    <p className="text-xs font-semibold">선택한 위치에 피드백 작성</p>
                    <textarea
                      rows={4}
                      maxLength={3000}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      aria-label="새 피드백"
                      placeholder="수정할 부분과 개선 방향을 작성하세요."
                      className="w-full border border-neutral-300 p-2 text-sm"
                    />
                    <div className="flex gap-2 text-xs">
                      <button
                        type="button"
                        disabled={isBusy || !note.trim()}
                        onClick={() => void insertPin()}
                        className="min-h-9 bg-black px-3 text-white disabled:opacity-40"
                      >
                        저장
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraft(null)}
                        className="min-h-9 border px-3"
                      >
                        취소
                      </button>
                    </div>
                  </div>
                )}
                {notes.length === 0 && !current && (
                  <p className="text-xs text-neutral-400">등록된 위치별 피드백이 없습니다.</p>
                )}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
