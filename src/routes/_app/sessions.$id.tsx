import { lazy, Suspense } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { SESSIONS, formatDateKo } from "@/data/schedule";
import { EmptyState, PageHeader, Panel, StatusBadge } from "@/components/lms";
import { SessionCurriculum } from "@/components/SessionCurriculum";
import { usePublishedContent, PublishedAnnouncements } from "@/lib/published-content";
import { useAuth } from "@/lib/auth";
import { WeekTwoResources } from "@/components/WeekTwoResources";
import { WeekThreeResources } from "@/components/WeekThreeResources";
import { WeekFourResources, WEEK_FOUR_DOWNLOADS } from "@/components/WeekFourResources";
import { LifecycleShortcut } from "@/components/LifecycleShortcut";
import { WeekSixResources } from "@/components/WeekSixResources";
import { WeekSevenResources } from "@/components/WeekSevenResources";

const WeekEightResources = lazy(() => import("@/components/WeekEightResources"));

export const Route = createFileRoute("/_app/sessions/$id")({
  loader: ({ params }) => {
    const s = SESSIONS.find((x) => x.id === params.id);
    if (!s) throw notFound();
    return s;
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.number}회차 · ${loaderData.title} | K-Move LMS`
          : "회차 | K-Move LMS",
      },
      {
        name: "description",
        content: loaderData?.curriculum?.topics.join(" · ") ?? "회차 상세 정보",
      },
      {
        property: "og:title",
        content: loaderData ? `${loaderData.number}회차 · ${loaderData.title}` : "회차",
      },
      {
        property: "og:description",
        content: loaderData?.curriculum?.goalOutput ?? "회차 상세 정보",
      },
    ],
  }),
  component: Detail,
});

function Detail() {
  const { status } = useAuth();
  const base = Route.useLoaderData();
  const { sessions, guides, glossary } = usePublishedContent();
  const s = sessions.find((session) => session.id === base.id)!;
  const lesson = s.detailsPublished ? s.curriculum : null;
  const hasWorkbook = s.id === "S06" || s.id === "S07" || s.id === "S08";
  const previous = sessions.find((session) => session.number === s.number - 1);
  const next = sessions.find((session) => session.number === s.number + 1);
  // Session 04 has a slide-only viewer; published PPTX/PDF/ZIP items must not
  // reintroduce presentation downloads. Avoid duplicating the two handouts.
  const materials = (s.materials ?? []).filter(
    (material) =>
      s.id !== "S04" ||
      (/\.(html?|txt)$/i.test(material.fileName) &&
        !WEEK_FOUR_DOWNLOADS.some((file) => file.fileName === material.fileName)),
  );
  return (
    <div className={`mx-auto ${hasWorkbook ? "max-w-5xl" : "max-w-4xl"}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link to="/sessions" className="inline-block text-sm text-primary">
          ← 전체 수업
        </Link>
        {status === "instructor" && (
          <div className="flex flex-wrap gap-2">
            {s.id === "S06" && s.detailsPublished && (
              <Link
                to="/feedback"
                search={{ week: 6, view: "materials" }}
                className="inline-flex min-h-11 items-center border border-black px-4 text-sm font-semibold hover:bg-neutral-100"
              >
                학생별 조사 시트 확인
              </Link>
            )}
            <Link
              to="/admin"
              search={{ tab: "sessions", session: s.id }}
              className="inline-flex min-h-11 items-center border border-neutral-300 px-4 text-sm font-semibold hover:bg-neutral-100"
            >
              이 수업 내용 편집
            </Link>
          </div>
        )}
      </div>
      {lesson ? (
        <header className={hasWorkbook ? "mb-3" : "mb-6"}>
          <p className="text-xs font-semibold leading-relaxed text-muted-foreground">
            {s.id === "S06" ? "개인 리디자인 프로젝트" : hasWorkbook ? `CLASS ${s.id.slice(1)} · 단계별 실습 워크북` : `${s.number}회차 · ${lesson.cycle}`}
          </p>
          <h1 className="mt-2 break-keep text-2xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-3xl">
            {hasWorkbook ? `${s.number}회차 · ` : ""}
            {s.managed ? s.title : lesson.project}
          </h1>
          {s.managed && lesson.project.trim() && lesson.project.trim() !== s.title.trim() && (
            <p className="mt-2 break-keep text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
              프로젝트 · {lesson.project}
            </p>
          )}
          {lesson.stage && (
            <p className="mt-3 break-keep text-lg font-medium leading-relaxed [overflow-wrap:anywhere]">
              {lesson.stage}
            </p>
          )}
        </header>
      ) : (
        <PageHeader title={`${s.number}회차`} description={s.title} />
      )}
      <Panel
        className={`flex flex-wrap items-center justify-between gap-4 ${hasWorkbook ? "border-0 bg-transparent p-0 sm:p-0" : ""}`}
      >
        <div className={hasWorkbook ? "flex flex-wrap items-center gap-x-4 gap-y-1" : undefined}>
          <p className={hasWorkbook ? "text-sm text-muted-foreground" : "text-lg"}>
            {formatDateKo(s.date)}
          </p>
          <p className={`${hasWorkbook ? "" : "mt-1 "}text-sm text-muted-foreground`}>
            {s.startTime} ~ {s.endTime} (한국 시간)
          </p>
        </div>
        <StatusBadge tone="neutral">
          {s.progress === "completed"
            ? "진행 완료"
            : s.detailsPublished
              ? "수업 내용 공개"
              : "준비 중"}
        </StatusBadge>
      </Panel>
      <div className="mt-5">
        <PublishedAnnouncements sessionNumber={s.number} />
      </div>
      {s.detailsPublished && <WeekFourResources sessionId={s.id} />}
      {s.detailsPublished && s.id === "S06" && <WeekSixResources />}
      {s.detailsPublished && s.id === "S06" && <LifecycleShortcut context="class" />}
      {s.detailsPublished && <WeekSevenResources sessionId={s.id} />}
      {s.detailsPublished && s.id === "S08" && (
        <Suspense fallback={<p role="status" className="py-6">8회차 실습을 불러오는 중…</p>}>
          <WeekEightResources />
        </Suspense>
      )}
      {!!materials.length && (
        <section className="mt-6" aria-labelledby="session-materials-title">
          <h2 id="session-materials-title" className="mb-3 text-lg font-semibold">
            수업 자료
          </h2>
          <ul className="divide-y divide-neutral-200 border border-neutral-200 bg-white">
            {materials.map((material) => (
              <li
                key={material.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{material.title}</p>
                  <p className="mt-1 break-all text-sm text-neutral-500">
                    {material.fileName}
                    {material.sizeBytes !== undefined &&
                      ` · ${(material.sizeBytes / 1_000_000).toFixed(1)} MB`}
                  </p>
                </div>
                <a
                  href={material.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${material.title} 다운로드 (${material.fileName})`}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center border border-black bg-black px-5 text-sm font-semibold text-white hover:bg-neutral-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
                >
                  다운로드
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {s.detailsPublished && (
        <WeekTwoResources
          sessionId={s.id}
          showPracticeDownload={
            !s.materials?.some((material) => material.id === "week-02-class-materials")
          }
        />
      )}
      {s.detailsPublished && <WeekThreeResources sessionId={s.id} />}
      {s.body && (
        <section className="mt-6 border-y border-neutral-200 py-6">
          <h2 className="mb-3 text-lg font-semibold">수업 안내</h2>
          <p className="whitespace-pre-wrap text-sm leading-8">{s.body}</p>
        </section>
      )}
      {!!s.objectives?.length && (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-semibold">오늘의 학습 목표</h2>
          <ul className="list-inside list-disc space-y-2 text-sm leading-7">
            {s.objectives.map((goal, index) => (
              <li key={index}>{goal}</li>
            ))}
          </ul>
        </section>
      )}
      {!!s.guideIds?.length && (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-semibold">연결 학습자료</h2>
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
            {s.guideIds.flatMap((id) => {
              const guide = guides.find((item) => item.id === id);
              return guide
                ? [
                    <li key={id}>
                      <a
                        href={`/materials?guide=${encodeURIComponent(id)}`}
                        className="block py-4 text-sm hover:underline"
                      >
                        {guide.title} →
                      </a>
                    </li>,
                  ]
                : [];
            })}
          </ul>
        </section>
      )}
      {!!s.termIds?.length && (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-semibold">함께 볼 용어</h2>
          <div className="flex flex-wrap gap-2">
            {s.termIds.flatMap((id) => {
              const term = glossary.find((item) => item.id === id);
              return term
                ? [
                    <a
                      key={id}
                      href={`/glossary?term=${encodeURIComponent(term.english)}`}
                      className="border border-neutral-200 px-3 py-2 text-sm hover:bg-neutral-50"
                    >
                      {term.english}
                    </a>,
                  ]
                : [];
            })}
          </div>
        </section>
      )}
      {lesson && !hasWorkbook ? (
        <SessionCurriculum lesson={lesson} />
      ) : !s.detailsPublished ? (
        <div className="mt-5">
          <EmptyState
            title="세부 커리큘럼과 자료가 아직 공개되지 않았습니다"
            reason="강사가 내용을 확정해 공개하면 이곳에 표시됩니다."
          />
        </div>
      ) : null}
      <nav
        aria-label="수업 회차 이동"
        className="mt-8 grid grid-cols-2 gap-4 border-t border-border pt-5"
      >
        {previous ? (
          <Link
            to="/sessions/$id"
            params={{ id: previous.id }}
            className="min-w-0 py-2 text-sm leading-relaxed hover:underline"
          >
            <span className="block text-xs text-muted-foreground">← 이전 회차</span>
            <span className="mt-1 block font-medium">
              {previous.number}회차 · {previous.curriculum?.project ?? previous.title}
            </span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            to="/sessions/$id"
            params={{ id: next.id }}
            className="min-w-0 py-2 text-right text-sm leading-relaxed hover:underline"
          >
            <span className="block text-xs text-muted-foreground">다음 회차 →</span>
            <span className="mt-1 block font-medium">
              {next.number}회차 · {next.curriculum?.project ?? next.title}
            </span>
          </Link>
        )}
      </nav>
    </div>
  );
}
