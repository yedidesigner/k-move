import { ArrowUpRight, ChevronRight } from "lucide-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { PageTitle } from "@/components/lms";
import { LifecycleShortcut } from "@/components/LifecycleShortcut";
import { InstructorHome } from "@/components/instructor/InstructorHome";
import { ClassroomLearningGate } from "@/components/ClassroomLearning";
import { TutoringLanding, TutoringShortcut } from "@/components/TutoringLanding";
import { PublishedAnnouncements, usePublishedSessions } from "@/lib/published-content";
import { CLASS_END, CLASS_START, formatDateKo } from "@/data/schedule";

export const Route = createFileRoute("/_app/")({
  validateSearch: (search): { view?: "lms" } => (search["view"] === "lms" ? { view: "lms" } : {}),
  head: () => ({
    meta: [
      { title: "HOME | K-Move 미국 디자인 실무 취업 연수과정" },
      { name: "description", content: "오늘의 수업, 공지, 디자인 용어와 학습자료를 확인하세요." },
      { property: "og:title", content: "K-Move 미국 디자인 실무 취업 연수과정" },
      { property: "og:description", content: "Google AI를 활용한 포트폴리오 제작 수강생 포털" },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const { status, user, isStudentPreview } = useAuth();
  const { view } = Route.useSearch();
  if (view !== "lms" && status === "student" && user && !isStudentPreview)
    return (
      <TutoringLanding userId={user.id}>
        <RoleHome key={user.id} />
      </TutoringLanding>
    );
  return (
    <>
      {status === "student" && user && !isStudentPreview && view === "lms" && (
        <TutoringShortcut userId={user.id} />
      )}
      {status === "instructor" && !isStudentPreview && (
        <Link className="underline" to="/tutoring">
          TUTORING 예약 관리
        </Link>
      )}
      <RoleHome key={`${user?.id}:${status}`} />
    </>
  );
}

function RoleHome() {
  const { status, canChooseView } = useAuth();
  const [preview, setPreview] = useState(false);
  if (status === "instructor" && !preview)
    return <InstructorHome {...(canChooseView ? {} : { onPreview: () => setPreview(true) })} />;
  return (
    <>
      {preview && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-neutral-300 bg-white p-4">
          <div>
            <p className="text-sm font-semibold">학생 홈 미리보기 · 읽기 전용</p>
            <p className="mt-1 text-xs text-neutral-500">
              학생에게 공개된 홈 화면을 확인합니다. 계정과 권한은 변경되지 않습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPreview(false)}
            className="min-h-10 bg-black px-4 text-xs text-white"
          >
            강사 홈으로 돌아가기
          </button>
        </div>
      )}
      <div
        onClickCapture={
          preview
            ? (event) => {
                if ((event.target as HTMLElement).closest("a,button")) {
                  event.preventDefault();
                  event.stopPropagation();
                }
              }
            : undefined
        }
      >
        <ClassroomLearningGate variant="home">
          <StudentHome />
        </ClassroomLearningGate>
      </div>
    </>
  );
}

function StudentHome() {
  const sessions = usePublishedSessions();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
  const next = [...sessions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .find((session) => session.date >= today);
  const cur = next ? { session: next, isToday: next.date === today } : null;
  return (
    <>
      <header className="mb-7 border-b border-border pb-5">
        <PageTitle
          title="HOME"
          description="Google AI를 활용한 포트폴리오 제작과 K-MOVE 학습 현황을 한눈에 확인합니다."
        />
      </header>
      <PublishedAnnouncements />
      <LifecycleShortcut />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="@container border-y border-border bg-card px-6 py-7 text-foreground sm:px-8 sm:py-8">
          {cur ? (
            <>
              <p className="text-xs font-semibold tracking-wide">
                {cur.isToday ? "오늘의 수업" : "다음 수업"}
              </p>
              <div className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-4 @min-[28rem]:grid-cols-[auto_minmax(0,1fr)_auto] @min-[28rem]:gap-x-6">
                <span
                  aria-label={`${cur.session.number}회차`}
                  className="text-6xl font-semibold leading-none tracking-[-0.0325em] tabular-nums sm:text-7xl"
                >
                  {String(cur.session.number).padStart(2, "0")}
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold">{cur.session.title}</h2>
                  <div className="mt-2 text-sm">
                    <p>{formatDateKo(cur.session.date)}</p>
                    <p className="mt-1">
                      {cur.session.startTime ?? CLASS_START} ~ {cur.session.endTime ?? CLASS_END}{" "}
                      (한국 시간)
                    </p>
                  </div>
                </div>
                <Link
                  to="/sessions/$id"
                  params={{ id: cur.session.id }}
                  className="relative -left-[6px] col-start-2 inline-flex min-h-11 w-fit items-center gap-8 whitespace-nowrap border border-foreground/50 px-4 text-sm font-semibold transition-colors hover:bg-foreground hover:text-card focus-visible:outline-foreground @min-[28rem]:col-start-auto"
                >
                  회차 보기 <ChevronRight aria-hidden className="size-4" />
                </Link>
              </div>
            </>
          ) : (
            <p>모든 회차가 종료되었습니다.</p>
          )}
        </section>
        <div className="grid divide-y divide-border border-y border-border bg-card">
          <Link
            to="/feedback"
            className="group flex min-h-28 items-center justify-between gap-4 px-6 py-6 transition-colors hover:bg-muted"
          >
            <span>
              <span className="block text-xs text-muted-foreground">피드백 · 과제 제출과 확인</span>
              <span className="mt-2 block text-lg font-semibold">FEEDBACK</span>
            </span>
            <ArrowUpRight aria-hidden className="size-5 shrink-0" />
          </Link>
          <Link
            to="/materials"
            className="group flex min-h-28 items-center justify-between gap-4 px-6 py-6 transition-colors hover:bg-muted"
          >
            <span>
              <span className="block text-xs text-muted-foreground">
                자료실 · 주제별 학습 콘텐츠
              </span>
              <span className="mt-2 block text-lg font-semibold">RESOURCES</span>
            </span>
            <ArrowUpRight aria-hidden className="size-5 shrink-0" />
          </Link>
          <Link
            to="/glossary"
            className="group flex min-h-28 items-center justify-between gap-4 px-6 py-6 transition-colors hover:bg-muted"
          >
            <span>
              <span className="block text-xs text-muted-foreground">용어집 · 개념·예시·실습</span>
              <span className="mt-2 block text-lg font-semibold">GLOSSARY</span>
            </span>
            <ArrowUpRight aria-hidden className="size-5 shrink-0" />
          </Link>
        </div>
      </div>
    </>
  );
}
