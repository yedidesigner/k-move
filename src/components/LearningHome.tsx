import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Files,
  MessageSquareText,
} from "lucide-react";
import { CLASS_END, CLASS_START, formatDateKo, weekdayKo } from "@/data/schedule";
import type { ManagedSession } from "@/lib/content-model";
import { PublishedAnnouncements } from "@/lib/published-content";
import "./v3-learning.css";

const destinations = [
  {
    to: "/feedback",
    label: "과제와 피드백",
    detail: "시트 제출 · 피드백 확인",
    icon: MessageSquareText,
  },
  { to: "/materials", label: "학습자료", detail: "주제별 가이드와 실습 자료", icon: Files },
  { to: "/glossary", label: "디자인 용어집", detail: "개념 · 예시 · 실습", icon: BookOpen },
] as const;

function LearningLinks() {
  return (
    <nav aria-label="학습 바로가기" className="v3-learning-links">
      {destinations.map(({ to, label, detail, icon: Icon }) => (
        <Link key={to} to={to} className="v3-learning-link">
          <Icon className="v3-link-icon" aria-hidden size={21} />
          <span>
            <strong>{label}</strong>
            <small>{detail}</small>
          </span>
          <ArrowUpRight size={16} aria-hidden />
        </Link>
      ))}
    </nav>
  );
}

function SchedulePreview({
  sessions,
  upcoming,
}: {
  sessions: ManagedSession[];
  upcoming: boolean;
}) {
  return (
    <section aria-labelledby="v3-schedule-title" className="v3-schedule-preview">
      <header className="v3-section-heading">
        <h2 id="v3-schedule-title">{upcoming ? "이후 수업 일정" : "지난 수업"}</h2>
        <Link to="/sessions">
          전체 수업 <ArrowRight size={15} aria-hidden />
        </Link>
      </header>
      {sessions.length > 0 ? (
        <ul className="v3-schedule-items">
          {sessions.map((session) => (
            <li key={session.id}>
              <Link to="/sessions/$id" params={{ id: session.id }}>
                <time dateTime={session.date}>
                  {Number(session.date.slice(5, 7))}.{session.date.slice(8)}
                </time>
                <span>
                  <small>
                    {session.number}회차 · {weekdayKo(session.date)}요일
                  </small>
                  <strong>{session.title}</strong>
                </span>
                <ArrowUpRight size={15} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="v3-schedule-empty">표시할 수업 일정이 없습니다.</p>
      )}
    </section>
  );
}

export function LearningHome({
  sessions,
  today,
  theme,
}: {
  sessions: ManagedSession[];
  today: string;
  theme: string;
}) {
  const nextIndex = sessions.findIndex((session) => session.date >= today);
  const current = nextIndex >= 0 ? sessions[nextIndex] : sessions.at(-1);
  const following = nextIndex >= 0 ? sessions.slice(nextIndex + 1, nextIndex + 4) : [];
  const upcoming = following.length > 0;
  const previewSessions = upcoming
    ? following
    : sessions
        .filter((session) => session.date < today && session !== current)
        .slice(-3)
        .reverse();
  const links = <LearningLinks />;
  const schedule = <SchedulePreview sessions={previewSessions} upcoming={upcoming} />;
  const spotlight = (
    <section className="v3-course-feature" aria-labelledby="v3-course-title">
      <div className="v3-course-art" aria-hidden="true" />
      <div className="v3-course-copy">
        {current && (
          <p className="v3-course-meta">
            <span>
              {nextIndex < 0 ? "지난 수업" : current.date === today ? "오늘의 수업" : "다음 수업"}
            </span>
            <span>{current.number}회차</span>
          </p>
        )}
        <h2 id="v3-course-title">{current?.title ?? "공개된 수업이 없습니다"}</h2>
        {current && (
          <p className="v3-course-time">
            <CalendarDays size={16} aria-hidden />
            <span>
              <time dateTime={current.date}>{formatDateKo(current.date)}</time>
              <br />
              {current.startTime ?? CLASS_START}–{current.endTime ?? CLASS_END} · 한국 시간
            </span>
          </p>
        )}
        {current && (
          <Link
            to="/sessions/$id"
            params={{ id: current.id }}
            data-v3-glass-control
            className="v3-course-action"
          >
            {nextIndex < 0 ? "수업 다시 보기" : "수업 열기"} <ArrowRight size={17} aria-hidden />
          </Link>
        )}
      </div>
    </section>
  );

  return (
    <div className="v3-learning-home">
      <header className="v3-home-mast">
        <h1 data-v3-glass-text>학습 홈</h1>
        <time dateTime={today}>{formatDateKo(today)}</time>
      </header>
      <PublishedAnnouncements />
      {theme === "v3.2" ? (
        <>
          <div className="v3-home-columns">
            {spotlight}
            {schedule}
          </div>
          {links}
        </>
      ) : theme === "v3.3" ? (
        <>
          <div className="v3-home-columns">
            {spotlight}
            {links}
          </div>
          {schedule}
        </>
      ) : (
        <>
          {spotlight}
          {links}
          {schedule}
        </>
      )}
    </div>
  );
}
