import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Clock3 } from "lucide-react";
import { useState } from "react";
import { TIME_ZONE, formatDateKo, seoulToday } from "@/data/schedule";
import { useAuth } from "@/lib/auth";
import { savedInstructorView } from "./InstructorView";
import { getTutoringRole, getTutoringWeek, type TutoringSlot } from "@/lib/tutoring-availability";
import "./tutoring-week.css";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE });
const clock = new Intl.DateTimeFormat("ko-KR", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
});

function shiftDate(day: string, offset: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function sundayOf(day: string) {
  return shiftDate(day, -new Date(day + "T00:00:00Z").getUTCDay());
}

function weekLabel(first: string, last: string) {
  const [year, month, day] = first.split("-").map(Number);
  const [endYear, endMonth, endDay] = last.split("-").map(Number);
  const endPrefix = year !== endYear ? endYear + "년 " : "";
  return (
    year + "년 " + month + "월 " + day + "일 – " + endPrefix + endMonth + "월 " + endDay + "일"
  );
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
    <Link className="tutor-link" to="/login" search={{ returnTo: "tutoring" }}>
      로그인하기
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
  if (role === "student")
    return <p>TUTORING 수강생으로 로그인했습니다. 현재는 일정 조회만 가능합니다.</p>;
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

export function TutoringWeekPage() {
  const today = seoulToday();
  const currentWeek = sundayOf(today);
  const [week, setWeek] = useState(currentWeek);
  const lastWeek = sundayOf(shiftDate(today, 365));
  const days = weekdays.map((_, index) => shiftDate(week, index));
  const { data, isError, isPending, refetch } = useQuery({
    queryKey: ["tutoring-week", week],
    queryFn: () => getTutoringWeek(week),
    retry: false,
  });

  const slotsByDay = new Map<string, TutoringSlot[]>();
  if (!isError && data) {
    for (const slot of data) {
      const day = localDate.format(new Date(slot.start_at));
      const slots = slotsByDay.get(day);
      if (slots) slots.push(slot);
      else slotsByDay.set(day, [slot]);
    }
  }

  return (
    <main className="tutor-page">
      <header className="tutor-heading">
        <div>
          <p className="tutor-brand">K-MOVE LMS</p>
          <h1>
            TUTORING <span>수업 일정</span>
          </h1>
        </div>
        <AccountLink />
      </header>

      <div className="tutor-account">
        <AccountNotice />
      </div>
      <section className="tutor-schedule" aria-labelledby="tutor-week-label">
        <div className="tutor-weekbar">
          <div>
            <p className="tutor-timezone">
              <Clock3 size={15} aria-hidden /> 한국 시간 · 수업당 180분
            </p>
            <h2 id="tutor-week-label" aria-live="polite">
              {weekLabel(week, days[6]!)}
            </h2>
          </div>
          <nav aria-label="주간 일정 탐색">
            <button
              disabled={week <= currentWeek}
              aria-label="이전 주"
              onClick={() => setWeek(shiftDate(week, -7))}
            >
              <ChevronLeft size={18} />
            </button>
            <button onClick={() => setWeek(currentWeek)}>이번 주</button>
            <button
              disabled={week >= lastWeek}
              aria-label="다음 주"
              onClick={() => setWeek(shiftDate(week, 7))}
            >
              <ChevronRight size={18} />
            </button>
          </nav>
        </div>
        <p className="tutor-caption">
          운영 시간 기준으로 표시한 수업 시간대입니다. 예약 접수는 아직 시작하지 않았습니다.
        </p>
        {isError && (
          <div className="tutor-feedback" role="alert">
            일정을 불러오지 못했습니다. <button onClick={() => void refetch()}>다시 시도</button>
          </div>
        )}
        {isPending && (
          <p className="tutor-feedback" role="status">
            운영 시간을 불러오는 중입니다.
          </p>
        )}
        <div className="tutor-days">
          {days.map((day, index) => {
            const slots = slotsByDay.get(day) ?? [];
            return (
              <section className="tutor-day" key={day} aria-label={formatDateKo(day)}>
                <h3>
                  <span>{weekdays[index]}요일</span>
                  <time dateTime={day} aria-current={today === day ? "date" : undefined}>
                    {day.slice(-2)}
                  </time>
                  {today === day && <small>오늘</small>}
                </h3>
                {slots.length > 0 ? (
                  <ul>
                    {slots.map((slot) => (
                      <li key={slot.start_at}>
                        <time dateTime={slot.start_at}>
                          {clock.format(new Date(slot.start_at))}
                        </time>
                        {" – "}
                        <time dateTime={slot.end_at}>
                          {localDate.format(new Date(slot.end_at)) !== day && "다음 날 "}
                          {clock.format(new Date(slot.end_at))}
                        </time>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="tutor-no-slots">{isError || isPending ? "—" : "시간대 없음"}</p>
                )}
              </section>
            );
          })}
        </div>
      </section>
    </main>
  );
}
