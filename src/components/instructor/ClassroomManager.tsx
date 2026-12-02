import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { ClassroomTestBadge } from "@/components/ClassroomLearning";
import { Spinner } from "@/components/lms";
import { useAuth } from "@/lib/auth";
import { useClassroom } from "@/lib/classroom-context";
import {
  CLASSROOM_KIND_LABELS,
  assignClassroomMember,
  deleteClassroomLesson,
  listClassroomCandidates,
  listClassroomLessons,
  listClassroomMembers,
  saveClassroom,
  saveClassroomLesson,
  type Classroom,
  type ClassroomInput,
  type ClassroomLesson,
  type ClassroomLessonInput,
} from "@/lib/classrooms";
import { safeExternalUrl } from "@/lib/student-operations";
import { cn } from "@/lib/utils";

const fieldClass =
  "min-h-11 w-full border border-border bg-background px-3 py-2 text-sm disabled:bg-muted disabled:text-muted-foreground";
const actionClass =
  "inline-flex min-h-11 items-center justify-center gap-2 border border-border px-4 text-sm disabled:cursor-not-allowed disabled:opacity-50";
const kinds = ["project", "tutoring", "cohort"] as const;

function errorMessage(reason: unknown, fallback: string) {
  return reason instanceof Error ? reason.message : fallback;
}

export function ClassroomManager({
  onLegacyCurriculum,
  testAccountTools,
}: {
  onLegacyCurriculum?: () => void;
  testAccountTools?: ReactNode;
}) {
  const { status } = useAuth();
  const { context, loading, error, reload } = useClassroom();
  const [scope, setScope] = useState<"production" | "test" | "all">("production");
  const [kind, setKind] = useState<Classroom["kind"] | "all">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editor, setEditor] = useState<Classroom | "new" | null>(null);
  const [notice, setNotice] = useState("");
  const visibleClasses = (context?.classes ?? []).filter(
    (room) =>
      (scope === "all" || room.is_test === (scope === "test")) &&
      (kind === "all" || room.kind === kind),
  );
  const selected = visibleClasses.find((room) => room.id === selectedId) ?? visibleClasses[0];

  if (status !== "instructor") return null;
  if (loading) return <Spinner label="교실 목록을 불러오는 중" />;
  if (error || !context)
    return (
      <div role="alert" className="border border-border bg-card p-5">
        <p>교실 목록을 불러오지 못했습니다.</p>
        <button type="button" onClick={() => void reload()} className={`${actionClass} mt-4`}>
          다시 시도
        </button>
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-3">
          <label className="grid gap-1.5 text-xs font-semibold">
            운영 구분
            <select
              value={scope}
              onChange={(event) => {
                setScope(event.target.value as typeof scope);
                setEditor(null);
              }}
              className={fieldClass}
            >
              <option value="production">운영 교실</option>
              <option value="test">테스트 교실</option>
              <option value="all">전체 교실</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-xs font-semibold">
            수업 유형
            <select
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as typeof kind);
                setEditor(null);
              }}
              className={fieldClass}
            >
              <option value="all">모든 유형</option>
              {kinds.map((value) => (
                <option key={value} value={value}>
                  {CLASSROOM_KIND_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditor("new");
            setNotice("");
          }}
          className={`${actionClass} bg-foreground text-background`}
        >
          <Plus className="size-4" aria-hidden />새 교실
        </button>
      </div>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {editor && (
        <ClassroomEditor
          key={editor === "new" ? `new-${scope}-${kind}` : editor.id}
          classroom={editor === "new" ? null : editor}
          defaultKind={kind === "all" ? "project" : kind}
          defaultIsTest={scope === "test"}
          onCancel={() => setEditor(null)}
          onSaved={async (room) => {
            setEditor(null);
            setScope(room.is_test ? "test" : "production");
            setKind("all");
            setSelectedId(room.id);
            setNotice("교실을 저장했습니다.");
            await reload();
          }}
        />
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(13rem,1fr)_minmax(0,3fr)]">
        <section aria-label="관리할 교실 목록">
          <h2 className="mb-3 text-sm font-semibold">교실 · {visibleClasses.length}</h2>
          {visibleClasses.length ? (
            <ul className="divide-y divide-border border-y border-border">
              {visibleClasses.map((room) => (
                <li key={room.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(room.id);
                      setEditor(null);
                      setNotice("");
                    }}
                    aria-pressed={selected?.id === room.id}
                    className={cn(
                      "w-full p-4 text-left",
                      selected?.id === room.id
                        ? "bg-foreground text-background"
                        : "bg-card hover:bg-muted",
                    )}
                  >
                    <span className="flex flex-wrap items-center gap-2 text-xs opacity-80">
                      {room.kind.toUpperCase()}
                      {room.is_test && <ClassroomTestBadge />}
                      {room.status === "archived" && <span>종료</span>}
                    </span>
                    <span className="mt-2 block break-words text-sm font-semibold">
                      {room.title}
                    </span>
                    {room.cohort_label && (
                      <span className="mt-1 block text-xs opacity-75">{room.cohort_label}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-y border-border p-4 text-sm text-muted-foreground">
              이 조건에 맞는 교실이 없습니다. 새 교실을 만들어 주세요.
            </p>
          )}
        </section>
        {selected && (
          <section className="min-w-0 space-y-6" aria-label="선택한 교실 관리">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  {CLASSROOM_KIND_LABELS[selected.kind]}
                  {selected.status === "archived" ? " · 종료된 교실" : ""}
                </p>
                <h2 className="mt-2 break-words text-xl font-semibold">{selected.title}</h2>
                {selected.subject && (
                  <p className="mt-1 text-sm text-muted-foreground">{selected.subject}</p>
                )}
              </div>
              <button
                type="button"
                className={actionClass}
                onClick={() => {
                  setEditor(selected);
                  setNotice("");
                }}
              >
                교실 정보 수정
              </button>
            </header>
            {selected.legacy_course && onLegacyCurriculum ? (
              <div className="border border-border p-5">
                <p className="text-sm">
                  이 교실의 수업 내용은 기존 K-MOVE 커리큘럼에서 관리합니다.
                </p>
                <button
                  type="button"
                  className={`${actionClass} mt-3`}
                  onClick={onLegacyCurriculum}
                >
                  기존 커리큘럼 열기
                </button>
              </div>
            ) : (
              <ClassroomLessonManager key={`lessons-${selected.id}`} classroom={selected} />
            )}
            <ClassroomMembers key={`members-${selected.id}`} classroom={selected} />
          </section>
        )}
      </div>
      <section className="border-t border-border pt-5" aria-label="테스트 계정 준비">
        <h2 className="text-sm font-semibold">테스트 계정 준비</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          수강생K · 수강생T · 수강생C는 테스트 교실에서 각각 프로젝트·개인·그룹 수업을 확인합니다.
        </p>
        {testAccountTools ? (
          <div className="mt-4">{testAccountTools}</div>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">
            테스트 학생 준비 도구가 연결되면 이곳에 표시됩니다.
          </p>
        )}
      </section>
    </div>
  );
}

function ClassroomEditor({
  classroom,
  defaultKind,
  defaultIsTest,
  onCancel,
  onSaved,
}: {
  classroom: Classroom | null;
  defaultKind: Classroom["kind"];
  defaultIsTest: boolean;
  onCancel: () => void;
  onSaved: (classroom: Classroom) => Promise<void>;
}) {
  const [form, setForm] = useState<ClassroomInput>(() => ({
    title: classroom?.title ?? "",
    kind: classroom?.kind ?? defaultKind,
    is_test: classroom?.is_test ?? defaultIsTest,
    subject: classroom?.subject ?? "",
    cohort_label: classroom?.cohort_label ?? "",
    status: classroom?.status ?? "active",
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    if (!form.title.trim()) {
      setError("교실 이름을 입력해 주세요.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await onSaved(await saveClassroom(form, classroom?.id));
    } catch (reason) {
      setError(errorMessage(reason, "교실을 저장하지 못했습니다."));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="space-y-4 border border-border bg-card p-5"
      aria-label={classroom ? "교실 정보 수정" : "새 교실 만들기"}
    >
      <h2 className="font-semibold">{classroom ? "교실 정보 수정" : "새 교실 만들기"}</h2>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm sm:col-span-2">
          교실 이름
          <input
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
            maxLength={200}
            required
            className={fieldClass}
            placeholder="예: K-MOVE 디자인 프로젝트"
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          교실 유형
          <select
            disabled={!!classroom}
            value={form.kind}
            onChange={(event) =>
              setForm({ ...form, kind: event.target.value as Classroom["kind"] })
            }
            className={fieldClass}
          >
            {kinds.map((value) => (
              <option key={value} value={value}>
                {CLASSROOM_KIND_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          교실 구분
          <select
            disabled={!!classroom}
            value={form.is_test ? "test" : "production"}
            onChange={(event) => setForm({ ...form, is_test: event.target.value === "test" })}
            className={fieldClass}
          >
            <option value="production">운영 교실</option>
            <option value="test">테스트 교실</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm">
          학습 분야 (선택)
          <input
            value={form.subject}
            onChange={(event) => setForm({ ...form, subject: event.target.value })}
            maxLength={100}
            className={fieldClass}
            placeholder="예: 그래픽 디자인"
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          기수·반 표시 (선택)
          <input
            value={form.cohort_label ?? ""}
            onChange={(event) => setForm({ ...form, cohort_label: event.target.value })}
            maxLength={100}
            className={fieldClass}
            placeholder="예: 2027년 1기"
          />
        </label>
        {classroom && (
          <label className="grid gap-1.5 text-sm">
            교실 상태
            <select
              value={form.status}
              onChange={(event) =>
                setForm({ ...form, status: event.target.value as Classroom["status"] })
              }
              className={fieldClass}
            >
              <option value="active">진행 중</option>
              <option value="archived">종료</option>
            </select>
          </label>
        )}
      </fieldset>
      {classroom && (
        <p className="text-xs text-muted-foreground">
          교실 유형과 운영·테스트 구분은 생성 후 변경할 수 없습니다.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className={`${actionClass} bg-foreground text-background`}
        >
          {busy ? "저장 중…" : "교실 저장"}
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className={actionClass}>
          취소
        </button>
      </div>
    </form>
  );
}

function ClassroomLessonManager({ classroom }: { classroom: Classroom }) {
  const [lessons, setLessons] = useState<ClassroomLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [editor, setEditor] = useState<ClassroomLesson | "new" | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    listClassroomLessons(classroom.id)
      .then((rows) => {
        if (active) setLessons(rows.filter((row) => row.class_id === classroom.id));
      })
      .catch((reason) => {
        if (active) setError(errorMessage(reason, "수업을 불러오지 못했습니다."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [classroom.id, attempt]);
  const tutoring = classroom.kind === "tutoring";
  return (
    <section aria-label="교실 수업 관리" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">{tutoring ? "개인 수업 기록" : "공통 커리큘럼"}</h3>
        <button
          type="button"
          disabled={loading || !!error}
          onClick={() => {
            setEditor("new");
            setNotice("");
          }}
          className={actionClass}
        >
          <Plus aria-hidden className="size-4" />
          {tutoring ? "수업 기록 추가" : "수업 추가"}
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        {tutoring
          ? "필요할 때 날짜, 오늘 진행한 내용, 다음 계획을 자유롭게 남깁니다. 공개한 기록만 학생에게 표시됩니다."
          : "이 교실의 학생들이 같은 커리큘럼을 봅니다. 공개한 수업만 학생에게 표시됩니다."}
      </p>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {editor && (
        <ClassroomLessonEditor
          key={editor === "new" ? "new" : `${editor.id}-${editor.version}`}
          classroom={classroom}
          lesson={editor === "new" ? null : editor}
          nextOrder={Math.max(-1, ...lessons.map((lesson) => lesson.sort_order)) + 1}
          onCancel={() => setEditor(null)}
          onSaved={(lesson) => {
            setLessons((rows) =>
              [...rows.filter((row) => row.id !== lesson.id), lesson].sort(
                (a, b) => a.sort_order - b.sort_order,
              ),
            );
            setEditor(null);
            setNotice(
              lesson.is_published
                ? "수업을 저장하고 공개했습니다."
                : "수업을 비공개로 저장했습니다.",
            );
          }}
          onDeleted={(id) => {
            setLessons((rows) => rows.filter((row) => row.id !== id));
            setEditor(null);
            setNotice("수업을 삭제했습니다.");
          }}
        />
      )}
      {loading ? (
        <Spinner label="수업 목록을 불러오는 중" />
      ) : error ? (
        <div role="alert" className="border border-border p-4">
          <p className="text-sm">{error}</p>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className={`${actionClass} mt-3`}
          >
            다시 시도
          </button>
        </div>
      ) : lessons.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {lessons.map((lesson) => (
            <li
              key={lesson.id}
              className="flex flex-wrap items-center justify-between gap-3 bg-card p-4"
            >
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold">{lesson.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {lesson.lesson_date || "날짜 미정"} ·{" "}
                  {lesson.is_published ? "공개" : "비공개 초안"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditor(lesson);
                  setNotice("");
                }}
                className={actionClass}
                aria-label={`${lesson.title} 수정`}
              >
                수정
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-y border-border p-5 text-sm text-muted-foreground">
          {tutoring ? "등록한 수업 기록이 없습니다." : "등록한 수업이 없습니다."}
        </p>
      )}
    </section>
  );
}

function ClassroomLessonEditor({
  classroom,
  lesson,
  nextOrder,
  onCancel,
  onSaved,
  onDeleted,
}: {
  classroom: Classroom;
  lesson: ClassroomLesson | null;
  nextOrder: number;
  onCancel: () => void;
  onSaved: (lesson: ClassroomLesson) => void;
  onDeleted: (id: string) => void;
}) {
  const [form, setForm] = useState<ClassroomLessonInput>(() => ({
    class_id: classroom.id,
    title: lesson?.title ?? "",
    lesson_date: lesson?.lesson_date ?? null,
    body: lesson?.body ?? "",
    next_plan: lesson?.next_plan ?? "",
    homework: lesson?.homework ?? "",
    resource_urls: lesson?.resource_urls ?? [],
    sort_order: lesson?.sort_order ?? nextOrder,
    is_published: lesson?.is_published ?? false,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const inFlight = useRef(false);
  const tutoring = classroom.kind === "tutoring";
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    const title =
      form.title.trim() ||
      (tutoring ? `${form.lesson_date ? `${form.lesson_date} ` : ""}개인 수업 기록` : "");
    if (!title) {
      setError("수업 제목을 입력해 주세요.");
      return;
    }
    const resources = form.resource_urls.filter(
      (resource) => resource.url.trim() || resource.title?.trim(),
    );
    if (resources.some((resource) => !safeExternalUrl(resource.url))) {
      setError("자료 링크는 http:// 또는 https://로 시작하는 올바른 주소를 입력해 주세요.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      onSaved(
        await saveClassroomLesson(
          { ...form, title, resource_urls: resources },
          lesson?.id,
          lesson?.version,
        ),
      );
    } catch (reason) {
      setError(errorMessage(reason, "수업을 저장하지 못했습니다."));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function remove() {
    if (!lesson || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await deleteClassroomLesson(lesson.id, lesson.version);
      onDeleted(lesson.id);
    } catch (reason) {
      setError(errorMessage(reason, "수업을 삭제하지 못했습니다."));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <form
      aria-label={lesson ? "수업 수정" : "수업 작성"}
      onSubmit={(event) => void submit(event)}
      className="space-y-4 border border-border bg-card p-5"
    >
      <h4 className="font-semibold">
        {lesson ? "수업 수정" : tutoring ? "새 수업 기록" : "새 수업"}
      </h4>
      <fieldset disabled={busy} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm sm:col-span-2">
            수업 제목{tutoring ? " (선택)" : ""}
            <input
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              required={!tutoring}
              maxLength={200}
              className={fieldClass}
              placeholder={
                tutoring ? "비워 두면 개인 수업 기록으로 저장됩니다" : "수업 제목을 입력하세요"
              }
            />
          </label>
          <label className="grid gap-1.5 text-sm">
            수업 날짜 (선택)
            <input
              type="date"
              value={form.lesson_date ?? ""}
              onChange={(event) => setForm({ ...form, lesson_date: event.target.value || null })}
              className={fieldClass}
            />
          </label>
          <label className="grid gap-1.5 text-sm">
            표시 순서
            <input
              type="number"
              min={0}
              step={1}
              value={form.sort_order}
              onChange={(event) =>
                setForm({ ...form, sort_order: Math.max(0, Number(event.target.value) || 0) })
              }
              className={fieldClass}
            />
          </label>
        </div>
        <label className="grid gap-1.5 text-sm">
          {tutoring ? "오늘 진행한 내용 (선택)" : "수업 내용 (선택)"}
          <textarea
            value={form.body}
            onChange={(event) => setForm({ ...form, body: event.target.value })}
            rows={5}
            maxLength={20000}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          다음에 할 내용 (선택)
          <textarea
            value={form.next_plan}
            onChange={(event) => setForm({ ...form, next_plan: event.target.value })}
            rows={3}
            maxLength={10000}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          과제 (선택)
          <textarea
            value={form.homework}
            onChange={(event) => setForm({ ...form, homework: event.target.value })}
            rows={3}
            maxLength={10000}
            className={fieldClass}
          />
        </label>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h5 className="text-sm font-semibold">수업 자료 (선택)</h5>
            <button
              type="button"
              disabled={form.resource_urls.length >= 30}
              onClick={() =>
                setForm({ ...form, resource_urls: [...form.resource_urls, { title: "", url: "" }] })
              }
              className={actionClass}
            >
              자료 링크 추가
            </button>
          </div>
          {form.resource_urls.map((resource, index) => (
            <div
              key={index}
              className="grid gap-2 border border-border p-3 sm:grid-cols-[1fr_2fr_auto]"
            >
              <label className="grid gap-1 text-xs">
                자료 이름 {index + 1}
                <input
                  value={resource.title ?? ""}
                  maxLength={240}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      resource_urls: form.resource_urls.map((item, i) =>
                        i === index ? { ...item, title: event.target.value } : item,
                      ),
                    })
                  }
                  className={fieldClass}
                />
              </label>
              <label className="grid gap-1 text-xs">
                자료 주소 {index + 1}
                <input
                  value={resource.url}
                  maxLength={2048}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      resource_urls: form.resource_urls.map((item, i) =>
                        i === index ? { ...item, url: event.target.value } : item,
                      ),
                    })
                  }
                  className={fieldClass}
                  placeholder="https://"
                />
              </label>
              <button
                type="button"
                aria-label={`자료 링크 ${index + 1} 제거`}
                onClick={() =>
                  setForm({
                    ...form,
                    resource_urls: form.resource_urls.filter((_, i) => i !== index),
                  })
                }
                className={`${actionClass} self-end`}
              >
                제거
              </button>
            </div>
          ))}
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={form.is_published}
            onChange={(event) => setForm({ ...form, is_published: event.target.checked })}
            className="size-4"
          />
          학생에게 공개
        </label>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className={`${actionClass} bg-foreground text-background`}
        >
          {busy ? "처리 중…" : form.is_published ? "저장하고 공개" : "비공개로 저장"}
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className={actionClass}>
          취소
        </button>
        {lesson && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmDelete(true)}
            className={`${actionClass} ml-auto text-destructive`}
          >
            수업 삭제
          </button>
        )}
      </div>
      {confirmDelete && (
        <div role="alert" className="border border-border p-4">
          <p className="text-sm">이 수업 기록을 삭제할까요? 삭제한 내용은 복구할 수 없습니다.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              className={`${actionClass} text-destructive`}
              onClick={() => void remove()}
            >
              삭제 확인
            </button>
            <button
              type="button"
              disabled={busy}
              className={actionClass}
              onClick={() => setConfirmDelete(false)}
            >
              삭제 취소
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

function ClassroomMembers({ classroom }: { classroom: Classroom }) {
  const [members, setMembers] = useState<Awaited<ReturnType<typeof listClassroomMembers>>>([]);
  const [candidates, setCandidates] = useState<
    (Awaited<ReturnType<typeof listClassroomCandidates>>[number] & {
      managed?: boolean;
      legacy_enrolled?: boolean;
    })[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([listClassroomMembers(classroom.id), listClassroomCandidates()])
      .then(([nextMembers, nextCandidates]) => {
        if (active) {
          setMembers(nextMembers);
          setCandidates(nextCandidates);
        }
      })
      .catch((reason) => {
        if (active) setError(errorMessage(reason, "등록 학생을 불러오지 못했습니다."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [classroom.id, attempt]);
  const sameScopeCandidates = candidates.filter(
    (student) =>
      student.is_test === classroom.is_test &&
      !members.some((member) => member.user_id === student.id && member.status === "active"),
  );
  const available = sameScopeCandidates.filter(
    (student) => !student.legacy_enrolled && (!student.managed || student.enabled),
  );
  const selectedCandidate = available.find((student) => student.id === selectedId);
  async function assign(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || !available.some((candidate) => candidate.id === selectedId)) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await assignClassroomMember(classroom.id, selectedId);
      setSelectedId("");
      setNotice("학생을 이 교실에 배정했습니다.");
      setAttempt((n) => n + 1);
    } catch (reason) {
      setError(errorMessage(reason, "학생을 배정하지 못했습니다."));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <section aria-label="교실 학생 관리" className="space-y-4 border-t border-border pt-5">
      <h3 className="font-semibold">
        등록 학생 · {members.filter((member) => member.status === "active").length}
      </h3>
      {loading ? (
        <Spinner label="등록 학생을 불러오는 중" />
      ) : (
        <>
          {members.length ? (
            <ul className="divide-y divide-border border-y border-border">
              {members.map((member) => (
                <li
                  key={member.user_id}
                  className="flex items-center justify-between gap-3 p-3 text-sm"
                >
                  <span>
                    {candidates.find((candidate) => candidate.id === member.user_id)?.name ??
                      member.name ??
                      "학생"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {member.status === "active" ? "참여 중" : "수강 완료"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">아직 배정된 학생이 없습니다.</p>
          )}
          <form onSubmit={(event) => void assign(event)} className="flex flex-wrap items-end gap-3">
            <label className="grid min-w-0 flex-1 gap-1.5 text-sm">
              배정할 학생
              <select
                disabled={busy || !!error}
                value={selectedId}
                onChange={(event) => setSelectedId(event.target.value)}
                className={fieldClass}
              >
                <option value="">학생 선택</option>
                {sameScopeCandidates.map((student) => (
                  <option
                    key={student.id}
                    value={student.id}
                    disabled={!!student.legacy_enrolled || (!!student.managed && !student.enabled)}
                  >
                    {student.name}
                    {student.legacy_enrolled
                      ? " · 기존 과정 유지"
                      : student.managed && !student.enabled
                        ? " · 비활성"
                        : ""}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              disabled={busy || !!error || !selectedCandidate}
              className={actionClass}
            >
              {busy ? "배정 중…" : "교실에 배정"}
            </button>
          </form>
          {sameScopeCandidates.some((student) => student.legacy_enrolled) && (
            <p className="text-xs leading-5 text-muted-foreground">
              기존 과정에 등록된 학생은 이전 수업을 계속 이용하도록 기존 과정을 유지합니다.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {classroom.is_test
              ? "테스트 학생만 배정할 수 있습니다."
              : "운영 학생만 배정할 수 있습니다."}{" "}
            학생 계정은 STUDENTS에서 등록합니다. 비활성 학생은 배정할 수 없습니다.
          </p>
        </>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {error && (
        <div role="alert">
          <p className="text-sm text-destructive">{error}</p>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className={`${actionClass} mt-3`}
          >
            다시 불러오기
          </button>
        </div>
      )}
    </section>
  );
}
