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
import { TutorGoogleSettings } from "./instructor/TutorGoogleSettings";
import { AuthRedirect } from "./AuthRedirect";
import { getBookingChoices, getBookingDashboard, type TutorBooking } from "@/lib/tutoring-bookings";
import { TutoringBookings, type BookingPanel } from "./TutoringBookings";
import "./tutoring-week.css";

const defaultStart = 10 * 60;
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
    const start = Math.max(0, (Date.parse(slot.start_at) - midnight) / 60_000);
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

export function TutoringWeekPage() {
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
  if (status === "loading") return <p role="status">로그인 확인 중</p>;
  if (needsPinSetup || isPasswordRecovery)
    return <AuthRedirect to="/password" returnTo="tutoring" />;
  if (preview) return <AuthRedirect to="/" />;
  if (!user) return <Calendar role="public" actor="" />;
  if (!enabled || role === "ineligible") return <AuthRedirect to="/" />;
  if (isError)
    return (
      <p role="alert">
        개인과외 수강 자격을 확인하지 못했습니다.{" "}
        <button onClick={() => void refetch()}>다시 확인</button>
      </p>
    );
  if (role === "instructor" || role === "student")
    return <Calendar key={user.id + role} role={role} actor={user.id} />;
  return <p role="status">개인과외 수강 자격 확인 중</p>;
}

function shiftMonth(month: string, offset: number) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

function MonthGrid({
  reservations,
  month,
  first,
  last,
  today,
  open,
}: {
  reservations: TutorBooking[];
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
      refetchInterval: 15000,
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
          const midnight = Date.parse(day + "T00:00:00+09:00");
          const intersects = (slot: TutoringSlot) =>
            Date.parse(slot.start_at) < midnight + 86400000 && Date.parse(slot.end_at) > midnight;
          const booked = reservations.filter(intersects);
          const hasSlots =
            (!result.data?.valid_until || Date.parse(result.data.valid_until) > Date.now()) &&
            result.data?.slots.some(intersects);
          return (
            <button
              key={day}
              aria-label={formatDateKo(day)}
              aria-current={day === today ? "date" : undefined}
              disabled={!active}
              onClick={() => open(day)}
            >
              <b>{Number(day.slice(8))}</b>
              {booked.length > 0 && <small>수업 {booked.length}건</small>}
              {active && (
                <small>
                  {result.isError
                    ? "조회 오류"
                    : result.isPending
                      ? "조회 중"
                      : hasSlots
                        ? result.data?.valid_until
                          ? "예약 가능"
                          : "운영 후보"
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

function Calendar({ role, actor }: { role: "public" | "student" | "instructor"; actor: string }) {
  const today = seoulToday();
  const currentWeek = mondayOf(today);
  const [week, setWeek] = useState(currentWeek);
  const [selection, setSelection] = useState<DaySelection | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const details = useRef<HTMLElement>(null);
  const { data, isError, isPending, refetch } = useQuery({
    queryKey: ["tutoring-calendar-week", week],
    queryFn: () => getTutoringCalendarWeek(week),
    refetchInterval: 15000,
    retry: false,
  });

  const [googleSettings, setGoogleSettings] = useState(false);
  const [, refreshClock] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => refreshClock((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const [panel, setPanel] = useState<BookingPanel | null>(null);
  const dashboard = useQuery({
    queryKey: ["tutor-dashboard", actor],
    queryFn: getBookingDashboard,
    refetchInterval: 10000,
    enabled: role !== "public",
    retry: false,
    gcTime: 0,
  });
  const privateData = role !== "public" && !dashboard.isError ? dashboard.data : undefined;
  const live = !!data?.valid_until;
  const fresh = !data?.valid_until || Date.parse(data.valid_until) > Date.now();
  const canBook = role === "student" && !!privateData?.enabled && privateData.can_book !== false;
  const choices = useQuery({
    queryKey: ["tutor-choices", actor, week, null],
    queryFn: () => getBookingChoices(week, null),
    refetchInterval: 15000,
    enabled: canBook,
    retry: false,
    gcTime: 0,
  });
  const offers = canBook && !choices.isError ? (choices.data ?? []) : [];
  const reservations = privateData?.bookings.filter((b) => b.state !== "cancelled") ?? [];
  const bounds =
    !isError && data ? { first_week: data.first_week, last_week: data.last_week } : undefined;
  if (bounds && role === "instructor") {
    for (const b of reservations) {
      const from = mondayOf(localDate.format(new Date(b.start_at)));
      const to = mondayOf(localDate.format(Date.parse(b.end_at) - 1));
      if (from < bounds.first_week) bounds.first_week = from;
      if (to > bounds.last_week) bounds.last_week = to;
    }
  }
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
  const timesKnown = available && (!canBook || choices.isSuccess);
  const slots =
    available && (fresh || privateData?.mode === "fixture") ? (canBook ? offers : data.slots) : [];
  const days = weekdays.map((weekday, i) => {
    const day = shiftDate(week, i);
    const midnight = Date.parse(day + "T00:00:00+09:00");
    return {
      day,
      weekday,
      midnight,
      ranges: dayRanges(slots, midnight),
      reservations: reservations.flatMap((booking) =>
        dayRanges([booking], midnight).map((time) => ({ booking, time })),
      ),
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
      : Date.parse(slot.start_at) < midnight + 86400000 && Date.parse(slot.end_at) > midnight,
  );
  const axisStart = days.reduce(
    (min, d) =>
      [...d.ranges, ...d.reservations.map((r) => r.time)].reduce(
        (start, r) => Math.min(start, 60 * Math.floor(r.start / 60)),
        min,
      ),
    defaultStart,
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
            {role === "student" && <span>TUTORING 수강생으로 로그인했습니다. </span>}
            {role === "instructor" && (
              <span>
                강사로 로그인했습니다. <Link to="/sessions">CLASSES에서 운영 시간 설정</Link>{" "}
              </span>
            )}
            {role === "instructor" && (
              <button className="tutor-manage" onClick={() => setGoogleSettings(true)}>
                Google 캘린더 관리
              </button>
            )}
            {privateData?.enabled && (
              <button className="tutor-manage" onClick={() => setPanel({ kind: "list" })}>
                {role === "instructor" ? "전체 예약 관리" : "내 예약 일정"}
              </button>
            )}
            {role !== "public" && !privateData?.enabled && (
              <span>
                {dashboard.isError
                  ? "예약 정보 조회 실패"
                  : dashboard.isPending
                    ? "예약 권한 확인 중"
                    : "운영 예약 비활성 · 시간표 조회 전용"}
              </span>
            )}
            {canBook && choices.isError && (
              <button onClick={() => void choices.refetch()}>예약 가능 시간 다시 조회</button>
            )}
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
                    disabled={!available || week <= bounds!.first_week}
                    onClick={() => navigate(shiftDate(week, -7))}
                  >
                    <ChevronLeft aria-hidden />
                  </button>
                  <span className="tutor-period" aria-live="polite">
                    {shortDate(week)} – {shortDate(last)}
                  </span>
                  <button
                    aria-label="다음 주"
                    disabled={!available || week >= bounds!.last_week}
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
                    navigate(currentWeek);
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
              reservations={reservations}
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
                {days.map(({ day, midnight, ranges: blocks, reservations: booked }) => (
                  <div key={day} className={"tutor-column" + (timesKnown ? "" : " tutor-unknown")}>
                    {timesKnown &&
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
                    {booked.map(({ booking, time }) => (
                      <button
                        key={booking.id}
                        className="tutor-reserved"
                        style={{
                          ...rangePosition(time, axisStart, span),
                          ...(role === "instructor" &&
                          booked.some(
                            (r) =>
                              r.booking.id !== booking.id &&
                              r.time.start < time.end &&
                              time.start < r.time.end,
                          )
                            ? {
                                width: "48%",
                                left: privateData?.accounts.find((a) => a.id === booking.student)
                                  ?.test_scope
                                  ? "51%"
                                  : "1%",
                              }
                            : {}),
                        }}
                        title={booking.name + " / " + booking.total + "회차"}
                        onClick={() => setPanel({ kind: "list" })}
                      >
                        {booking.name} / {booking.total}회차 ({booking.cycle}/4)
                        {booking.conflict ? " · 운영 충돌" : ""}
                      </button>
                    ))}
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
                          {block.end - block.start >= 45 && (
                            <strong>{canBook || live ? "예약 가능" : "운영 후보"}</strong>
                          )}
                          {block.end - block.start >= 100 && <span>{label}</span>}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
          {timesKnown && !month && (
            <section
              className={"tutor-detail" + (selection ? " tutor-detail-open" : "")}
              aria-label="선택한 날짜의 수업 시간"
              ref={details}
              tabIndex={-1}
            >
              <p>
                {live && privateData?.mode !== "fixture"
                  ? "예약 가능 시간 · 180분"
                  : canBook
                    ? "개발용 예약 가능 시간 · 180분"
                    : "운영 시간 기준 후보 · 조회 전용"}
              </p>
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
                      {canBook && (
                        <button
                          onClick={() => {
                            const choice = offers.find((c) => c.start_at === slot.start_at);
                            if (choice) setPanel({ kind: "create", choice });
                          }}
                        >
                          예약하기
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{live ? "현재 예약 불가" : "가능한 시간대가 없습니다."}</p>
              )}
            </section>
          )}
        </section>
        {googleSettings && role === "instructor" && (
          <TutorGoogleSettings actor={actor} close={() => setGoogleSettings(false)} />
        )}
        {panel && privateData?.enabled && (
          <TutoringBookings
            key={panel.kind + ("booking" in panel ? panel.booking.id : "")}
            panel={panel}
            data={privateData}
            teacher={role === "instructor"}
            actor={actor}
            change={setPanel}
            close={() => setPanel(null)}
          />
        )}
        <footer className="tutor-footnote">
          {live && privateData?.mode !== "fixture"
            ? "공개 일정에는 예약 가능 시간만 표시합니다."
            : month || !canBook
              ? "운영 시간 기준 후보 · 공개 일정에는 시간대만 표시합니다."
              : "개발용 예약 가능 시간 · 확정 시 서버에서 다시 확인합니다."}
        </footer>
      </div>
    </main>
  );
}
