import { useEffect, useRef, useState, type FormEvent } from "react";
import { useBlocker } from "@tanstack/react-router";
import { FileText, Paperclip, RefreshCw, Send, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useClassroom } from "@/lib/classroom-context";
import { PageTitle, Spinner } from "./lms";
import { FEEDBACK_UPLOAD_ACCEPT, feedbackFileSize } from "@/lib/feedback-attachments";
import { practiceDisplayBody, type PracticeAttachment } from "@/lib/practice";
import {
  classroomFileUrl,
  createClassroomPost,
  deleteClassroomPost,
  discardClassroomPostDraft,
  editClassroomPost,
  listClassroomPosts,
  type ClassroomPost,
  type ClassroomPostDraft,
} from "@/lib/classrooms";

const input = "min-h-11 w-full border border-neutral-300 bg-white px-3 py-2 text-sm";
const button =
  "inline-flex min-h-11 items-center justify-center gap-2 border border-neutral-300 px-4 text-sm font-medium disabled:opacity-40";
const label = (kind: string) =>
  kind === "project" ? "K / 프로젝트" : kind === "tutoring" ? "T / TUTORING" : "C / COHORT";
export function ClassroomCommunity({ feedbackOnly = false, courseTab = false }: {
  feedbackOnly?: boolean;
  courseTab?: boolean;
}) {
  const { user, status, isStudentPreview, hasCourseEnrollment } = useAuth();
  const { context, reload: reloadContext } = useClassroom();
  const instructor = status === "instructor" && !isStudentPreview;
  // Course accounts have no managed classroom activity in this tab. The test
  // membership identifies the track and must not add cohort-only controls here.
  const emptyCourseTab = !!(courseTab && hasCourseEnrollment && context?.is_test && !instructor);
  const classes = emptyCourseTab ? [] : context?.classes.filter((item) => item.status === "active") ?? [];
  const firstClassId = classes[0]?.id ?? "";
  const [posts, setPosts] = useState<ClassroomPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [view, setView] = useState<"all" | "class" | "mine">(feedbackOnly ? "mine" : "all");
  const [scope, setScope] = useState("all");
  const [type, setType] = useState("all");
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<"homework" | "message">("homework");
  const [files, setFiles] = useState<File[]>([]);
  const [parent, setParent] = useState<ClassroomPost | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const draft = useRef<ClassroomPostDraft | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const dirty = !!body.trim() || files.length > 0 || editId !== null;
  useBlocker({
    disabled: !dirty,
    enableBeforeUnload: dirty,
    shouldBlockFn: () =>
      dirty && !window.confirm("작성 중인 내용이 있습니다. 저장하지 않고 이동할까요?"),
  });
  useEffect(() => {
    if (!classId && firstClassId) setClassId(firstClassId);
  }, [classId, firstClassId]);
  useEffect(() => {
    if (emptyCourseTab || isStudentPreview) {
      setPosts([]);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    void listClassroomPosts()
      .then((data) => {
        if (active) setPosts(data);
      })
      .catch((reason) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "게시물을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [emptyCourseTab, isStudentPreview, refresh, user?.id]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isStudentPreview || !user || !classId || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      draft.current ??= {
        id: crypto.randomUUID(),
        classId,
        userId: user.id,
        uploaded: [],
        attemptedInsert: false,
      };
      await createClassroomPost(draft.current, {
        body,
        files,
        kind: parent ? "message" : kind,
        parentId: parent?.id ?? null,
      });
      draft.current = null;
      setBody("");
      setFiles([]);
      setParent(null);
      if (fileInput.current) fileInput.current.value = "";
      setNotice("게시물을 등록했습니다.");
      setRefresh((value) => value + 1);
    } catch (reason) {
      if (draft.current && draft.current.uploaded.length === 0 && !draft.current.attemptedInsert) {
        draft.current = null;
      }
      setError(
        reason instanceof Error ? reason.message : "등록하지 못했습니다. 다시 시도해 주세요.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function resetDraft() {
    if (busy) return;
    if (dirty && !window.confirm("작성 중인 내용을 비울까요?")) return;
    setBusy(true);
    setError("");
    try {
      if (draft.current) await discardClassroomPostDraft(draft.current);
      draft.current = null;
      setBody("");
      setFiles([]);
      setParent(null);
      if (fileInput.current) fileInput.current.value = "";
    } catch {
      setError("이전 전송 결과를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }
  async function remove(post: ClassroomPost) {
    if (!window.confirm("이 게시물을 삭제할까요?")) return;
    setBusy(true);
    setError("");
    try {
      await deleteClassroomPost(post);
      setRefresh((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "삭제하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }
  async function saveEdit(post: ClassroomPost) {
    setBusy(true);
    setError("");
    try {
      await editClassroomPost(post.id, editBody);
      setEditId(null);
      setRefresh((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "수정하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }
  const ownClassIds = new Set(classes.map((item) => item.id));
  const visible = posts.filter(
    (post) =>
      !post.deleted_at &&
      (view !== "all" || post.kind === "homework") &&
      (view !== "mine" ||
        post.author_id === user?.id ||
        (post.parent_id &&
          posts.some(
            (parentPost) => parentPost.id === post.parent_id && parentPost.author_id === user?.id,
          ))) &&
      (view !== "class" ||
        (classId ? post.class_id === classId : ownClassIds.has(post.class_id))) &&
      (type === "all" || post.class_kind === type) &&
      (scope === "all" || post.is_test === (scope === "test")),
  );
  const roots = visible.filter((post) => !post.parent_id);
  const pendingAttempt = !!draft.current;
  const composerDisabled = busy || isStudentPreview;
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageTitle
        title={feedbackOnly ? "FEEDBACK" : "CHAT"}
        description={
          feedbackOnly
            ? "내가 제출한 과제와 강사의 답글을 확인합니다."
            : "내 교실에서 이야기하고, 서로 다른 수업의 과제와 작업물을 함께 봅니다."
        }
      />
      {isStudentPreview ? (
        <p className="border border-neutral-300 p-4 text-sm">학생용 미리보기에서는 개인 제출물과 대화를 표시하지 않습니다.</p>
      ) : context?.is_test && (
        <p className="border border-neutral-400 bg-neutral-50 p-4 text-sm">
          테스트 공간입니다. 수강생K·수강생T·수강생C의 공유 과제만 함께 표시됩니다.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-y border-neutral-300 py-3">
        {(
          [
            ["all", "전체 과제"],
            ["class", "내 교실"],
            ["mine", "내 제출"],
          ] as const
        ).map(([key, title]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => setView(key)}
            className={`${button} ${view === key ? "border-black bg-black text-white" : "bg-white"}`}
          >
            {title}
          </button>
        ))}
        <select
          aria-label="수업 유형 필터"
          className={`${input} w-auto`}
          value={type}
          onChange={(event) => setType(event.target.value)}
        >
          <option value="all">모든 수업 유형</option>
          <option value="project">K / 프로젝트</option>
          <option value="tutoring">T / TUTORING</option>
          <option value="cohort">C / COHORT</option>
        </select>
        {instructor && (
          <select
            aria-label="운영·테스트 구분"
            className={`${input} w-auto`}
            value={scope}
            onChange={(event) => setScope(event.target.value)}
          >
            <option value="all">운영 + 테스트</option>
            <option value="live">운영</option>
            <option value="test">테스트</option>
          </select>
        )}
        <button
          type="button"
          aria-label="게시물 새로고침"
          className={button}
          onClick={() => {
            setRefresh((value) => value + 1);
            void reloadContext();
          }}
        >
          <RefreshCw className="size-4" />
        </button>
      </div>
      {classes.length > 0 && (
        <form
          className="space-y-3 border border-neutral-300 bg-white p-5"
          onSubmit={(event) => void submit(event)}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              수업
              <select
                aria-label="게시할 수업"
                className={`${input} mt-2`}
                value={classId}
                disabled={composerDisabled || pendingAttempt || !!parent}
                onChange={(event) => setClassId(event.target.value)}
              >
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.is_test ? "[테스트] " : ""}
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              공개 범위
              <select
                className={`${input} mt-2`}
                value={parent ? "message" : kind}
                disabled={composerDisabled || pendingAttempt || !!parent}
                onChange={(event) => setKind(event.target.value as typeof kind)}
              >
                <option value="homework">과제·작업 공유 · 전체 수강생</option>
                <option value="message">교실 대화 · 이 수업만</option>
              </select>
            </label>
          </div>
          {parent && (
            <p className="text-sm">
              {parent.author_name}님의 글에 답글 작성 중{" "}
              <button
                type="button"
                disabled={pendingAttempt}
                className="ml-2 underline"
                onClick={() => setParent(null)}
              >
                취소
              </button>
            </p>
          )}
          <label className="block text-sm font-semibold">
            내용
            <textarea
              className={`${input} mt-2 min-h-32 resize-y font-normal`}
              value={body}
              maxLength={20000}
              disabled={composerDisabled || pendingAttempt}
              onChange={(event) => setBody(event.target.value)}
              placeholder="작업 설명을 적어 주세요. 과제 파일이나 Drive 링크를 함께 올릴 수 있습니다."
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className={`${button} cursor-pointer`}>
              <Paperclip className="size-4" />
              파일 첨부
              <input
                ref={fileInput}
                type="file"
                multiple
                accept={FEEDBACK_UPLOAD_ACCEPT}
                className="sr-only"
                disabled={composerDisabled || pendingAttempt}
                onChange={(event) => {
                  const selected = Array.from(event.target.files ?? []);
                  if (selected.length > 5) {
                    setError("파일은 5개까지 첨부할 수 있습니다.");
                    event.target.value = "";
                    return;
                  }
                  setFiles(selected);
                }}
              />
            </label>
            <span className="text-xs text-neutral-500">파일당 10MB · 최대 5개</span>
            <button
              type="submit"
              className={`${button} ml-auto border-black bg-black text-white`}
              disabled={composerDisabled || !classId || (!body.trim() && !files.length)}
            >
              <Send className="size-4" />
              {busy ? "처리 중…" : pendingAttempt ? "다시 전송" : "등록"}
            </button>
            {(dirty || pendingAttempt) && (
              <button
                type="button"
                className={button}
                disabled={composerDisabled}
                onClick={() => void resetDraft()}
              >
                작성 비우기
              </button>
            )}
          </div>
          {files.length > 0 && (
            <ul className="space-y-1 text-sm">
              {files.map((file, index) => (
                <li key={`${file.name}:${index}`}>
                  {file.name} · {feedbackFileSize(file.size)}
                </li>
              ))}
            </ul>
          )}
        </form>
      )}
      {error && (
        <p role="alert" className="border border-red-700 p-4 text-sm text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {loading ? (
        <Spinner />
      ) : roots.length === 0 ? (
        <p className="border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">
          아직 표시할 게시물이 없습니다.
        </p>
      ) : (
        <div className="space-y-5">
          {roots.map((post) => (
            <article key={post.id} className="border border-neutral-300 bg-white p-5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                <span className="border px-2 py-1">{label(post.class_kind)}</span>
                {post.is_test && (
                  <span className="border border-black px-2 py-1 text-black">테스트</span>
                )}
                <span>
                  {post.class_title}
                  {post.cohort_label ? ` · ${post.cohort_label}` : ""}
                </span>
                <span className="ml-auto">
                  {new Date(post.created_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}
                </span>
              </div>
              <h2 className="mt-4 text-base font-semibold">
                {post.author_name}{" "}
                <span className="ml-2 text-xs font-normal text-neutral-500">
                  {post.kind === "homework" ? "공유 과제" : "교실 대화"}
                </span>
              </h2>
              {editId === post.id ? (
                <div className="mt-3 space-y-2">
                  <textarea
                    aria-label="게시물 수정 내용"
                    className={`${input} min-h-28`}
                    value={editBody}
                    onChange={(event) => setEditBody(event.target.value)}
                  />
                  <button className={button} disabled={busy} onClick={() => void saveEdit(post)}>
                    수정 저장
                  </button>
                  <button className={`${button} ml-2`} onClick={() => setEditId(null)}>
                    취소
                  </button>
                </div>
              ) : (
                <PostContent post={post} />
              )}
              <div className="mt-4 flex flex-wrap gap-3 text-xs">
                {(instructor || ownClassIds.has(post.class_id)) && (
                  <button
                    className="min-h-9 underline"
                    disabled={dirty || busy || pendingAttempt}
                    onClick={() => {
                      setParent(post);
                      setClassId(post.class_id);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    답글·피드백 작성
                  </button>
                )}
                {(instructor || post.author_id === user?.id) && (
                  <>
                    <button
                      className="min-h-9 underline"
                      disabled={busy}
                      onClick={() => {
                        setEditId(post.id);
                        setEditBody(post.body);
                      }}
                    >
                      수정
                    </button>
                    <button
                      className="inline-flex min-h-9 items-center gap-1 underline"
                      disabled={busy}
                      onClick={() => void remove(post)}
                    >
                      <Trash2 className="size-3" />
                      삭제
                    </button>
                  </>
                )}
              </div>
              {posts
                .filter((reply) => reply.parent_id === post.id && !reply.deleted_at)
                .map((reply) => (
                  <section
                    key={reply.id}
                    className="mt-4 border-l-2 border-black bg-neutral-50 p-4"
                  >
                    <h3 className="text-sm font-semibold">{reply.author_name}님의 답글</h3>
                    <PostContent post={reply} />
                    {(instructor || reply.author_id === user?.id) && (
                      <button
                        className="mt-2 min-h-9 text-xs underline"
                        disabled={busy}
                        onClick={() => void remove(reply)}
                      >
                        답글 삭제
                      </button>
                    )}
                  </section>
                ))}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
function PostContent({ post }: { post: ClassroomPost }) {
  return (
    <>
      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7">
        {practiceDisplayBody(post.body, post.links ?? [])}
      </p>
      {!!post.links?.length && (
        <ul className="mt-3 space-y-2">
          {post.links.map((link) => (
            <li key={link.url}>
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block break-all border border-neutral-200 p-3 text-sm underline"
              >
                {link.title || link.url}
              </a>
            </li>
          ))}
        </ul>
      )}
      {!!post.attachments?.length && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {post.attachments.map((file) => (
            <ClassroomFile key={file.id} file={file} />
          ))}
        </div>
      )}
    </>
  );
}
function ClassroomFile({ file }: { file: PracticeAttachment }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setUrl("");
    setError(false);
    void classroomFileUrl(file)
      .then((value) => {
        if (active) setUrl(value);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [file, revision]);
  if (error)
    return (
      <button
        className="min-h-11 border p-3 text-sm"
        onClick={() => setRevision((value) => value + 1)}
      >
        파일 다시 불러오기 · {file.name}
      </button>
    );
  if (!url) return <p className="border p-3 text-sm">파일 확인 중…</p>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="block overflow-hidden border border-neutral-200"
    >
      {file.kind === "image" ? (
        <img src={url} alt={file.name} className="max-h-80 w-full object-contain" loading="lazy" />
      ) : (
        <FileText className="m-4 size-8" />
      )}
      <span className="block break-all border-t px-3 py-2 text-xs">
        {file.name} · {feedbackFileSize(file.size)}
      </span>
    </a>
  );
}
