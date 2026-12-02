import { Link } from "@tanstack/react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { TIME_ZONE, formatDateKo, seoulToday } from "@/data/schedule";
import { useAuth } from "@/lib/auth";
import { savedInstructorView } from "./InstructorView";
import {
  getTutoringRole,
  getTutoringCalendarWeek,
  type TutoringSlot,
} from "@/lib/tutoring-availability";
import "./tutoring-week.css";

const axisStart = 10 * 60;
const axisEnd = 24 * 60;
const weekdays = ["월", "화", "수", "목", "금", "토", "일"];
const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE });
const clock = new Intl.DateTimeFormat("ko-KR", {
  timeZone: TIME_ZONE,
  hourCycle: "h12",
  hour: "numeric",
  minute: "2-digit",
});

function shiftDate(day: string, offset: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function mondayOf(day: string) {
  return shiftDate(day, -((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7));
}

function shortDate(day: string) {
  return day.slice(5).replace("-", ".");
}

interface TimeRange {
  start: number;
  end: number;
}
interface DaySelection {
  day: string;
  range?: TimeRange;
}

// Clip each candidate to the visible day before merging its occupied minutes.
// The exact three-hour choices remain separate in the day detail.
function dayRanges(slots: TutoringSlot[], midnight: number): TimeRange[] {
  const ranges: TimeRange[] = [];
  for (const slot of slots) {
    const start = Math.max(axisStart, (Date.parse(slot.start_at) - midnight) / 60_000);
    const end = Math.min(axisEnd, (Date.parse(slot.end_at) - midnight) / 60_000);
    if (start < end) ranges.push({ start, end });
  }
  ranges.sort((a, b) => a.start - b.start);
  const merged: TimeRange[] = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push(range);
  }
  return merged;
}

function unavailableRanges(blocks: TimeRange[], start: number, end: number) {
  const gaps: TimeRange[] = [];
  let cursor = start;
  for (const block of blocks) {
    if (block.start > cursor) gaps.push({ start: cursor, end: block.start });
    cursor = block.end;
  }
  if (end > cursor) gaps.push({ start: cursor, end });
  return gaps;
}

function rangePosition(range: TimeRange, axisStart: number, span: number): CSSProperties {
  return {
    top: (100 * (range.start - axisStart)) / span + "%",
    height: (100 * (range.end - range.start)) / span + "%",
  };
}

function relativeTime(instant: string | number, selectedDay: string) {
  const date = new Date(instant);
  const day = localDate.format(date);
  const prefix = day < selectedDay ? "전날 " : day > selectedDay ? "다음 날 " : "";
  return prefix + clock.format(date);
}

function AccountLink() {
  const { user, status, needsPinSetup, isPasswordRecovery } = useAuth();
  if (status === "loading") return null;
  if (user && (needsPinSetup || isPasswordRecovery)) {
    return (
      <Link className="tutor-link" to="/password" search={{ returnTo: "tutoring" }}>
        비밀번호 설정
      </Link>
    );
  }
  return user ? (
    <Link className="tutor-link" to="/" search={{ view: "lms" }}>
      LMS 홈
    </Link>
  ) : (
    <Link className="tutor-link tutor-login" to="/login" search={{ returnTo: "tutoring" }}>
      로그인하기 <ArrowRight aria-hidden size={20} />
    </Link>
  );
}

function AccountNotice() {
  const { status, user, needsPinSetup, isPasswordRecovery, isStudentPreview, canChooseView } =
    useAuth();
  const preview =
    isStudentPreview ||
    (canChooseView &&
      user &&
      savedInstructorView(user.id + ":" + (user.last_sign_in_at ?? "")) === "student");
  const enabled =
    Boolean(user) &&
    (status === "student" || status === "instructor") &&
    !needsPinSetup &&
    !isPasswordRecovery &&
    !preview;
  const {
    data: role,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["tutoring-access", user?.id],
    queryFn: getTutoringRole,
    enabled,
    retry: false,
    gcTime: 0,
  });
  if (needsPinSetup || isPasswordRecovery)
    return <p>개인과외 수강 자격을 확인하려면 비밀번호를 먼저 설정해 주세요.</p>;
  if (!enabled) return null;
  if (isError)
    return (
      <p role="alert">
        개인과외 수강 자격을 확인하지 못했습니다.{" "}
        <button onClick={() => void refetch()}>다시 확인</button>
      </p>
    );
  if (role === "student") return <p>TUTORING 수강생으로 로그인했습니다.</p>;
  if (role === "instructor")
    return (
      <p>
        강사로 로그인했습니다.{" "}
        <Link className="underline" to="/sessions">
          CLASSES에서 운영 시간 설정
        </Link>
      </p>
    );
  if (role === "ineligible")
    return <p>개인과외 수강 대상이 아닌 계정입니다. 공개 일정만 조회할 수 있습니다.</p>;
  return <p role="status">개인과외 수강 자격을 확인하고 있습니다.</p>;
}

function shiftMonth(month: string, offset: number) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

function MonthGrid({
  month,
  first,
  last,
  today,
  open,
}: {
  month: string;
  first: string | undefined;
  last: string | undefined;
  today: string;
  open: (day: string) => void;
}) {
  const start = mondayOf(month + "-01");
  const next = shiftMonth(month, 1) + "-01";
  const weeks: string[] = [];
  for (let w = start; w < next; w = shiftDate(w, 7)) weeks.push(w);
  const queries = useQueries({
    queries: weeks.map((w) => ({
      queryKey: ["tutoring-calendar-week", w],
      queryFn: () => getTutoringCalendarWeek(w),
      enabled: !!first && !!last && w >= first && w <= last,
      retry: false,
    })),
  });
  return (
    <section className="tutor-month" aria-label="월간 시간표">
      {weekdays.map((d) => (
        <strong key={d}>{d}</strong>
      ))}
      {weeks.map((w, i) =>
        weekdays.map((_, j) => {
          const day = shiftDate(w, j);
          const result = queries[i]!;
          const active = day.startsWith(month) && !!first && !!last && w >= first && w <= last;
          const hasSlots = result.data?.slots.some(
            (slot) => localDate.format(new Date(slot.start_at)) === day,
          );
          return (
            <button
              key={day}
              aria-label={formatDateKo(day)}
              aria-current={day === today ? "date" : undefined}
              disabled={!active}
              onClick={() => open(day)}
            >
              <b>{Number(day.slice(8))}</b>
              {active && (
                <small>
                  {result.isError
                    ? "조회 오류"
                    : result.isPending
                      ? "조회 중"
                      : hasSlots
                        ? "수업 가능"
                        : "불가"}
                </small>
              )}
            </button>
          );
        }),
      )}
    </section>
  );
}

export function TutoringWeekPage() {
  const today = seoulToday();
  const currentWeek = mondayOf(today);
  const [week, setWeek] = useState(currentWeek);
  const [selection, setSelection] = useState<DaySelection | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const details = useRef<HTMLElement>(null);
  const { data, isError, isPending, refetch } = useQuery({
    queryKey: ["tutoring-calendar-week", week],
    queryFn: () => getTutoringCalendarWeek(week),
    retry: false,
  });

  const bounds = !isError ? data : undefined;
  const clamped =
    bounds &&
    (week < bounds.first_week
      ? bounds.first_week
      : week > bounds.last_week
        ? bounds.last_week
        : week);
  useEffect(() => {
    if (clamped && clamped !== week) {
      setSelection(null);
      setWeek(clamped);
    }
  }, [week, clamped]);

  const available = !!data && !isError && clamped === week;
  const slots = available ? data.slots : [];
  const days = weekdays.map((weekday, i) => {
    const day = shiftDate(week, i);
    const midnight = Date.parse(day + "T00:00:00+09:00");
    return {
      day,
      weekday,
      midnight,
      ranges: dayRanges(slots, midnight),
    };
  });
  const last = days[6]!.day;
  const firstInWeek = slots.find(
    (slot) =>
      Date.parse(slot.start_at) >= days[0]!.midnight &&
      Date.parse(slot.start_at) < days[6]!.midnight + 86_400_000,
  );
  const firstCandidateDay = firstInWeek && localDate.format(new Date(firstInWeek.start_at));
  const selectedDay =
    selection?.day ?? firstCandidateDay ?? (today >= week && today <= last ? today : week);
  const range = selection?.range;
  const midnight = Date.parse(selectedDay + "T00:00:00+09:00");
  const exactSlots = slots.filter((slot) =>
    range
      ? Date.parse(slot.start_at) < midnight + range.end * 60_000 &&
        Date.parse(slot.end_at) > midnight + range.start * 60_000
      : localDate.format(new Date(slot.start_at)) === selectedDay,
  );
  const span = axisEnd - axisStart;
  const ticks = Array.from({ length: span / 60 }, (_, index) => axisStart + index * 60);

  function navigate(day: string) {
    if (!bounds) return;
    setWeek(
      day < bounds.first_week ? bounds.first_week : day > bounds.last_week ? bounds.last_week : day,
    );
    setSelection(null);
  }

  function openDay(day: string, range?: TimeRange) {
    setSelection(range ? { day, range } : { day });
    requestAnimationFrame(() => details.current?.focus());
  }

  return (
    <main className="tutor-page">
      <header className="tutor-masthead">
        <div className="tutor-wordmark">YEJI&apos;S DESIGN CLASS</div>
        <AccountLink />
      </header>
      <div className="tutor-content">
        <header className="tutor-intro">
          <h1>수업일정을 먼저 확인하세요.</h1>
          <div className="tutor-account">
            <AccountNotice />
          </div>
        </header>
        <section className="tutor-calendar" aria-label="주간 수업 일정">
          <div className="tutor-weekbar">
            <div className="tutor-week-nav">
              <h2>
                {Number((month ?? week).slice(0, 4))}년 {Number((month ?? week).slice(5, 7))}월
              </h2>
              {month ? (
                <nav aria-label="월간 일정 탐색">
                  <button
                    aria-label="이전 달"
                    disabled={!bounds || month <= bounds.first_week.slice(0, 7)}
                    onClick={() => setMonth(shiftMonth(month, -1))}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    aria-label="다음 달"
                    disabled={!bounds || month >= shiftDate(bounds.last_week, 6).slice(0, 7)}
                    onClick={() => setMonth(shiftMonth(month, 1))}
                  >
                    <ChevronRight />
                  </button>
                </nav>
              ) : (
                <nav aria-label="주간 일정 탐색">
                  <button
                    aria-label="이전 주"
                    disabled={!available || week <= data.first_week}
                    onClick={() => navigate(shiftDate(week, -7))}
                  >
                    <ChevronLeft aria-hidden />
                  </button>
                  <span className="tutor-period" aria-live="polite">
                    {shortDate(week)} – {shortDate(last)}
                  </span>
                  <button
                    aria-label="다음 주"
                    disabled={!available || week >= data.last_week}
                    onClick={() => navigate(shiftDate(week, 7))}
                  >
                    <ChevronRight aria-hidden />
                  </button>
                </nav>
              )}
            </div>
            <div className="tutor-week-options">
              <div className="tutor-legend">
                <span>가능</span>
                <span>불가</span>
              </div>
              <button
                className="tutor-current"
                disabled={!available}
                onClick={() => {
                  if (bounds) {
                    navigate(bounds.first_week);
                    if (month) setMonth(today.slice(0, 7));
                  }
                }}
              >
                {month ? "이번 달" : "이번 주"}
              </button>
              <select
                aria-label="캘린더 보기"
                value={month ? "month" : "week"}
                onChange={(e) => {
                  if (e.target.value === "month")
                    setMonth(
                      (selection?.day ?? (today >= week && today <= last ? today : week)).slice(
                        0,
                        7,
                      ),
                    );
                  else {
                    if (month && bounds && !days.some((d) => d.day.startsWith(month)))
                      navigate(mondayOf(month + "-01"));
                    setMonth(null);
                  }
                }}
              >
                <option value="week">주간</option>
                <option value="month">월간</option>
              </select>
              <span className="tutor-zone">
                KST <span>(한국 시간)</span>
              </span>
            </div>
          </div>

          {isError && (
            <div className="tutor-feedback" role="alert">
              일정을 불러오지 못했습니다. <button onClick={() => void refetch()}>다시 시도</button>
            </div>
          )}
          {(isPending || (!!clamped && clamped !== week)) && (
            <p className="tutor-feedback" role="status">
              운영 시간을 불러오는 중입니다.
            </p>
          )}

          {month ? (
            <MonthGrid
              month={month}
              first={bounds?.first_week}
              last={bounds?.last_week}
              today={today}
              open={(day) => {
                navigate(mondayOf(day));
                setSelection({ day });
                setMonth(null);
              }}
            />
          ) : (
            <div className="tutor-week-view">
              <div className="tutor-dates" role="group" aria-label="날짜 선택">
                <span className="tutor-axis-heading">시간</span>
                {days.map(({ day, weekday }) => (
                  <button
                    key={day}
                    aria-label={formatDateKo(day)}
                    aria-pressed={selectedDay === day}
                    aria-current={day === today ? "date" : undefined}
                    onClick={() => openDay(day)}
                  >
                    <span>{weekday}</span>{" "}
                    <time dateTime={day}>
                      <span className={day.endsWith("-01") ? "" : "tutor-month-prefix"}>
                        {Number(day.slice(5, 7))}.
                      </span>
                      {Number(day.slice(8))}
                    </time>
                  </button>
                ))}
              </div>
              <div
                className="tutor-grid"
                role="region"
                aria-label="주간 시간표"
                style={{ "--tutor-rows": ticks.length } as CSSProperties}
              >
                <div className="tutor-axis">
                  {ticks.map((t) => (
                    <span key={t}>{clock.format(days[0]!.midnight + t * 60_000)}</span>
                  ))}
                  <span className="tutor-axis-end">자정 12시</span>
                </div>
                {days.map(({ day, midnight, ranges: blocks }) => (
                  <div key={day} className={"tutor-column" + (available ? "" : " tutor-unknown")}>
                    {available &&
                      unavailableRanges(blocks, axisStart, axisEnd).map(
                        (gap) =>
                          gap.end - gap.start >= 90 && (
                            <span
                              aria-hidden
                              className="tutor-closed"
                              key={gap.start}
                              style={rangePosition(gap, axisStart, span)}
                            >
                              <span>예약 불가</span>
                            </span>
                          ),
                      )}
                    {blocks.map((block) => {
                      const from = relativeTime(midnight + block.start * 60_000, day);
                      const to = relativeTime(midnight + block.end * 60_000, day);
                      const label = `${from} – ${to}`;
                      return (
                        <button
                          key={block.start}
                          aria-label={`${formatDateKo(day)} ${label} 수업 시간 확인`}
                          title={label}
                          className="tutor-open"
                          style={rangePosition(block, axisStart, span)}
                          onClick={() => openDay(day, block)}
                        >
                          {block.end - block.start >= 45 && <strong>수업 가능</strong>}
                          {block.end - block.start >= 100 && <span>{label}</span>}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
          {available && !month && (
            <section
              className={"tutor-detail" + (selection ? " tutor-detail-open" : "")}
              aria-label="선택한 날짜의 수업 시간"
              ref={details}
              tabIndex={-1}
            >
              <p>운영 시간 기준의 3시간 수업 후보입니다. 현재는 일정 조회만 가능합니다.</p>
              <div className="tutor-detail-heading">
                <h3>{formatDateKo(selectedDay)}</h3>
                <span>수업 180분</span>
              </div>
              {exactSlots.length ? (
                <ul>
                  {exactSlots.map((slot) => (
                    <li key={slot.start_at}>
                      <time dateTime={slot.start_at}>
                        {relativeTime(slot.start_at, selectedDay)}
                      </time>{" "}
                      – <time dateTime={slot.end_at}>{relativeTime(slot.end_at, selectedDay)}</time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>가능한 시간대가 없습니다.</p>
              )}
            </section>
          )}
        </section>
        <footer className="tutor-footnote">
          공개 일정에는 수업 가능 여부와 시간대만 표시합니다.
        </footer>
      </div>
    </main>
  );
}
