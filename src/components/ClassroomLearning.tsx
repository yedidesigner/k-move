import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { PageTitle, Spinner } from "@/components/lms";
import { formatDateKo, seoulToday } from "@/data/schedule";
import { useAuth } from "@/lib/auth";
import { useClassroom } from "@/lib/classroom-context";
import {
  CLASSROOM_KIND_LABELS,
  listClassroomLessons,
  type Classroom,
  type ClassroomLesson,
} from "@/lib/classrooms";
import { safeExternalUrl } from "@/lib/student-operations";
import { cn } from "@/lib/utils";

type LearningView = "home" | "classes";

export function ClassroomTestBadge() {
  return (
    <span className="inline-flex border border-foreground/30 px-2 py-0.5 text-xs font-semibold">
      테스트
    </span>
  );
}

/** Existing students and the instructor's UI preview retain the original curriculum. */
export function ClassroomLearningGate({
  variant,
  children,
}: {
  variant: LearningView;
  children: ReactNode;
}) {
  const auth = useAuth();
  const { loading, error, context, reload } = useClassroom();
  if (auth.status !== "student" || auth.isStudentPreview) return <>{children}</>;
  if (loading) return <Spinner label="내 교실을 불러오는 중" />;
  if (error || !context) {
    return (
      <div role="alert" className="border border-border bg-card p-6">
        <p className="font-semibold">내 교실 정보를 불러오지 못했습니다.</p>
        <p className="mt-2 text-sm text-muted-foreground">잠시 후 다시 시도해 주세요.</p>
        <button
          type="button"
          onClick={() => void reload()}
          className="mt-4 min-h-11 border border-border px-4 text-sm"
        >
          다시 시도
        </button>
      </div>
    );
  }
  if (!context.managed) return <>{children}</>;
  if (!context.enabled) {
    return (
      <section className="border border-border bg-card p-6">
        <h1 className="text-xl font-semibold">교실 이용이 비활성화되어 있습니다.</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          수업 참여가 필요하면 강사에게 문의해 주세요.
        </p>
      </section>
    );
  }
  if (auth.hasCourseEnrollment) return <>{children}</>;
  return <ClassroomLearning variant={variant} classes={context.classes} isTest={context.is_test} />;
}

export function ClassroomLearning({
  variant,
  classes,
  isTest,
}: {
  variant: LearningView;
  classes: Classroom[];
  isTest: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    classes.find((room) => room.id === selectedId) ??
    classes.find((room) => room.status === "active") ??
    classes[0];
  return (
    <div>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <PageTitle
          title={variant === "home" ? "HOME" : "CLASSES"}
          description={
            variant === "home"
              ? "내 교실의 수업과 다음 학습을 확인합니다."
              : "내가 참여하는 교실의 수업 내용과 학습 기록을 확인합니다."
          }
        />
        {isTest && <ClassroomTestBadge />}
      </header>
      {classes.length > 1 && (
        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="내 교실 선택">
          {classes.map((room) => (
            <button
              type="button"
              key={room.id}
              aria-pressed={room.id === selected?.id}
              onClick={() => setSelectedId(room.id)}
              className={cn(
                "min-h-11 border border-border px-4 text-sm",
                room.id === selected?.id
                  ? "bg-foreground text-background"
                  : "bg-card hover:bg-muted",
              )}
            >
              {room.title}
            </button>
          ))}
        </div>
      )}
      {selected ? (
        <>
          <section className="mb-6 border-y border-border bg-card p-5 sm:p-6" aria-label="내 교실">
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span>{CLASSROOM_KIND_LABELS[selected.kind]}</span>
              {selected.cohort_label && <span>{selected.cohort_label}</span>}
              {selected.status === "archived" && <span>종료된 교실</span>}
            </div>
            <h2 className="mt-3 break-words text-2xl font-semibold">{selected.title}</h2>
            {selected.subject && (
              <p className="mt-2 text-sm text-muted-foreground">{selected.subject}</p>
            )}
          </section>
          <ClassroomLessons key={selected.id} classroom={selected} variant={variant} />
        </>
      ) : (
        <div className="border-y border-border bg-card p-6">
          <h2 className="font-semibold">아직 배정된 교실이 없습니다.</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            강사가 교실에 배정하면 이곳에서 수업을 확인할 수 있습니다.
          </p>
        </div>
      )}
      {variant === "home" && (
        <nav
          aria-label="학습 바로가기"
          className="mt-6 grid divide-y divide-border border-y border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0"
        >
          {(
            [
              { to: "/feedback", label: "FEEDBACK", description: "내 과제와 피드백" },
              { to: "/portfolio", label: "PORTFOLIO", description: "내 포트폴리오" },
              { to: "/materials", label: "RESOURCES", description: "함께 사용하는 학습 자료" },
            ] as const
          ).map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex min-h-24 items-center justify-between gap-4 bg-card p-5 hover:bg-muted"
            >
              <span>
                <span className="block text-xs text-muted-foreground">{item.description}</span>
                <span className="mt-2 block font-semibold">{item.label}</span>
              </span>
              <ArrowUpRight className="size-4 shrink-0" aria-hidden />
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

function ClassroomLessons({ classroom, variant }: { classroom: Classroom; variant: LearningView }) {
  const [lessons, setLessons] = useState<ClassroomLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    listClassroomLessons(classroom.id)
      .then((rows) => {
        if (active)
          setLessons(rows.filter((row) => row.class_id === classroom.id && row.is_published));
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [classroom.id, attempt]);

  if (loading) return <Spinner label="수업 내용을 불러오는 중" />;
  if (error)
    return (
      <div role="alert" className="border border-border p-5">
        <p>수업 내용을 불러오지 못했습니다.</p>
        <button
          type="button"
          onClick={() => setAttempt((n) => n + 1)}
          className="mt-3 min-h-11 border border-border px-4 text-sm"
        >
          다시 시도
        </button>
      </div>
    );
  if (!lessons.length)
    return (
      <section className="border-y border-border bg-card p-6">
        <h2 className="font-semibold">
          {classroom.kind === "tutoring"
            ? "아직 공개된 수업 기록이 없습니다."
            : "아직 공개된 수업이 없습니다."}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {classroom.kind === "tutoring"
            ? "강사가 수업 내용이나 다음 학습 계획을 남기면 이곳에서 확인할 수 있습니다."
            : "강사가 커리큘럼을 공개하면 이곳에서 확인할 수 있습니다."}
        </p>
      </section>
    );

  const today = seoulToday();
  const chronological = [...lessons].sort(
    (a, b) =>
      (a.lesson_date ?? "").localeCompare(b.lesson_date ?? "") || a.sort_order - b.sort_order,
  );
  const upcoming = chronological.find(
    (lesson) => lesson.lesson_date && lesson.lesson_date >= today,
  );
  const featured =
    classroom.kind === "tutoring" ? chronological.at(-1)! : (upcoming ?? chronological.at(-1)!);
  const selected = lessons.find((lesson) => lesson.id === selectedId) ?? featured;

  if (variant === "home")
    return (
      <section className="border-y border-border bg-card p-5 sm:p-6">
        <p className="text-xs font-semibold text-muted-foreground">
          {classroom.kind === "tutoring"
            ? "최근 수업 기록"
            : featured.lesson_date === today
              ? "오늘의 수업"
              : featured === upcoming
                ? "다음 수업"
                : "최근 수업"}
        </p>
        <h2 className="mt-3 text-xl font-semibold">{featured.title}</h2>
        <LessonDate date={featured.lesson_date} />
        {featured.body && (
          <p className="mt-4 line-clamp-4 whitespace-pre-wrap break-words text-sm leading-7">
            {featured.body}
          </p>
        )}
        {featured.next_plan && (
          <div className="mt-4 border-t border-border pt-4">
            <h3 className="text-xs font-semibold text-muted-foreground">다음에 할 내용</h3>
            <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words text-sm leading-7">
              {featured.next_plan}
            </p>
          </div>
        )}
        <Link
          to="/sessions"
          className="mt-5 inline-flex min-h-11 items-center gap-5 border border-border px-4 text-sm font-semibold"
        >
          수업 전체 보기 <ChevronRight className="size-4" aria-hidden />
        </Link>
      </section>
    );

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(14rem,1fr)_minmax(0,2fr)]">
      <section aria-label="수업 목록">
        <h2 className="mb-3 text-sm font-semibold">
          {classroom.kind === "tutoring" ? "수업 기록" : "커리큘럼"} · {lessons.length}
        </h2>
        <ul className="divide-y divide-border border-y border-border">
          {lessons.map((lesson) => (
            <li key={lesson.id}>
              <button
                type="button"
                aria-pressed={selected.id === lesson.id}
                onClick={() => setSelectedId(lesson.id)}
                className={cn(
                  "w-full px-4 py-4 text-left",
                  selected.id === lesson.id
                    ? "bg-foreground text-background"
                    : "bg-card hover:bg-muted",
                )}
              >
                <span className="block break-words text-sm font-semibold">{lesson.title}</span>
                {lesson.lesson_date && (
                  <time className="mt-2 block text-xs opacity-75" dateTime={lesson.lesson_date}>
                    {formatDateKo(lesson.lesson_date)}
                  </time>
                )}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <LessonDetail
        key={selected.id}
        lesson={selected}
        isTutoring={classroom.kind === "tutoring"}
      />
    </div>
  );
}

function LessonDate({ date }: { date: string | null }) {
  return date ? (
    <time dateTime={date} className="mt-2 block text-sm text-muted-foreground">
      {formatDateKo(date)} · 한국 시간
    </time>
  ) : null;
}

function LessonDetail({ lesson, isTutoring }: { lesson: ClassroomLesson; isTutoring: boolean }) {
  const resources = lesson.resource_urls.flatMap((resource) => {
    const url = safeExternalUrl(resource.url);
    return url ? [{ ...resource, url }] : [];
  });
  return (
    <article
      className="min-w-0 border border-border bg-card p-5 sm:p-7"
      aria-label="선택한 수업 내용"
    >
      <h2 className="break-words text-xl font-semibold">{lesson.title}</h2>
      <LessonDate date={lesson.lesson_date} />
      {[
        { title: isTutoring ? "오늘 진행한 내용" : "수업 내용", body: lesson.body },
        { title: "다음에 할 내용", body: lesson.next_plan },
        { title: "과제", body: lesson.homework },
      ]
        .filter((section) => section.body)
        .map((section) => (
          <section key={section.title} className="mt-6 border-t border-border pt-5">
            <h3 className="text-sm font-semibold">{section.title}</h3>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7">{section.body}</p>
          </section>
        ))}
      {resources.length > 0 && (
        <section className="mt-6 border-t border-border pt-5">
          <h3 className="text-sm font-semibold">수업 자료</h3>
          <ul className="mt-3 space-y-2">
            {resources.map((resource, index) => (
              <li key={`${resource.url}-${index}`}>
                <a
                  href={resource.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-2 break-all text-sm underline underline-offset-4"
                >
                  {resource.title || resource.url}
                  <ArrowUpRight aria-hidden className="size-3.5 shrink-0" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
