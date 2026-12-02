import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getBookingChoices,
  submitBooking,
  type TutorBooking,
  type BookingChoice,
  type TutorCommand,
  type TutorDashboard,
} from "@/lib/tutoring-bookings";

const stamp = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "long",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hourCycle: "h12",
});
const local = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" });
const stateLabels = {
  scheduled: "예정",
  cancelled: "취소",
  completed: "완료",
  no_show: "노쇼",
  makeup: "무료 보충",
};
export type BookingPanel =
  | { kind: "list" }
  | { kind: "create"; choice: BookingChoice }
  | { kind: "move" | "cancel" | "settle"; booking: TutorBooking };
function monday(day: string) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export function TutoringBookings({
  data,
  teacher,
  actor,
  panel,
  change,
  close,
}: {
  data: TutorDashboard;
  teacher: boolean;
  actor: string;
  panel: BookingPanel;
  change: (p: BookingPanel) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lastRequest = useRef<{ key: string; body: string } | null>(null);
  const lock = useRef(false);
  const [student, setStudent] = useState(data.accounts[0]?.id ?? "");
  const account = data.accounts.find((a) => a.id === student);
  const [total, setTotal] = useState(account?.last_total ?? 0);
  const [cycle, setCycle] = useState(account?.last_cycle ?? 4);
  const record = "booking" in panel ? panel.booking : null;
  const [day, setDay] = useState(local.format(new Date(record?.start_at ?? Date.now())));
  const [slot, setSlot] = useState("");
  const [outcome, setOutcome] = useState<"completed" | "no_show" | "makeup">("completed");
  const [consume, setConsume] = useState(true);
  const choices = useQuery({
    queryKey: ["tutor-choices", actor, day, record?.id],
    queryFn: () => getBookingChoices(monday(day), record!.id),
    enabled: panel.kind === "move" && !!day && !!record,
    retry: false,
    gcTime: 0,
  });
  const options =
    (choices.isError ? undefined : choices.data)?.filter(
      (c) => local.format(new Date(c.start_at)) === day,
    ) ?? [];
  async function run(command: TutorCommand) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const body = JSON.stringify(command);
    if (lastRequest.current?.body !== body)
      lastRequest.current = { body, key: crypto.randomUUID() };
    try {
      if (data.mode === "google") await submitBooking(command, lastRequest.current.key, true);
      else await submitBooking(command, lastRequest.current.key);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["tutor-dashboard", actor] }),
        client.invalidateQueries({ queryKey: ["tutor-choices", actor] }),
        client.invalidateQueries({ queryKey: ["tutoring-calendar-week"] }),
      ]);
      if (panel.kind !== "list") change({ kind: "list" });
      else close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "예약 처리를 다시 시도해 주세요.");
      await client.invalidateQueries({ queryKey: ["tutor-dashboard", actor] });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const title = {
    list: teacher ? "전체 예약 관리" : "내 예약 일정",
    create: "3시간 수업 예약",
    move: "예약 시간 변경",
    cancel: "예약 취소",
    settle: "수업 결과 확정",
  }[panel.kind];
  const identity = record ? { p_booking: record.id, p_revision: record.revision } : {};
  return (
    <dialog
      className="tutor-booking-dialog"
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button disabled={busy} onClick={close}>
          닫기
        </button>
      </header>
      <p className="tutor-sandbox-note">
        {data.mode === "google" ? "Google Calendar · 한국 시간" : "개발용 가상 일정 · 한국 시간"}
      </p>
      <fieldset disabled={busy}>
        {panel.kind === "list" ? (
          <>
            {teacher && account ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run({
                    p_action: "baseline",
                    p_student: student,
                    p_total: total,
                    p_cycle: cycle,
                  });
                }}
              >
                <h3>학생별 회차 시작값</h3>
                <label>
                  학생{" "}
                  <select
                    value={student}
                    onChange={(e) => {
                      const a = data.accounts.find((x) => x.id === e.target.value)!;
                      setStudent(a.id);
                      setTotal(a.last_total);
                      setCycle(a.last_cycle);
                    }}
                  >
                    {data.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} · {a.test_scope ? "테스트" : "일반"}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  마지막 소모 누계{" "}
                  <input
                    type="number"
                    required
                    min="0"
                    max="1000000"
                    value={total}
                    onChange={(e) => setTotal(e.target.valueAsNumber)}
                  />
                </label>
                <label>
                  마지막 주기{" "}
                  <select value={cycle} onChange={(e) => setCycle(Number(e.target.value))}>
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n}/4
                      </option>
                    ))}
                  </select>
                </label>
                <button>시작값 저장</button>
              </form>
            ) : (
              account && (
                <p>
                  {account.name} · 이번 주기 수업 진행 {account.last_cycle % 4}/4{" "}
                  <progress
                    aria-label="이번 주기 수업 진행"
                    max={4}
                    value={account.last_cycle % 4}
                  />{" "}
                  · 누적 진행 {account.last_total}회 · {account.last_cycle}/4
                </p>
              )
            )}
            {!data.bookings.length && <p>예약 내역이 없습니다.</p>}
            {data.bookings.map((b) => (
              <article key={b.id}>
                <strong>
                  {b.name} / {b.total}회차 ({b.cycle}/4)
                </strong>
                <p>
                  {stamp.format(new Date(b.start_at))} – {stamp.format(new Date(b.end_at))}
                </p>
                <p>
                  {b.pending
                    ? { create: "예약 처리 중", move: "예약 변경 확인 중", cancel: "취소 처리 중" }[
                        b.pending
                      ]
                    : (b.sync === "confirmed" || b.acknowledged) && b.state === "scheduled"
                      ? "예약 확정"
                      : stateLabels[b.state]}{" "}
                  {b.consumed === null
                    ? "· 예정 회차"
                    : b.consumed
                      ? "· 수업 진행 반영"
                      : "· 진행 횟수 유지"}{" "}
                  {b.move_to && <span> · 변경 요청 {stamp.format(new Date(b.move_to))}</span>}
                  {b.provider_issue === "busy" ? (
                    <span>
                      {b.acknowledged
                        ? " · 외부 일정과 겹쳐 기존 시간을 유지했습니다."
                        : " · 외부 일정과 겹쳐 예약할 수 없습니다."}
                    </span>
                  ) : (
                    b.sync === "failed" && (
                      <span>
                        {b.pending === "move"
                          ? " · 변경 미확정. LMS에는 기존 예약 시간이 유지되며 요청한 시간도 확인 중입니다."
                          : " · 일정 확인 필요"}
                      </span>
                    )
                  )}
                  {b.invitation && (
                    <span>
                      {" "}
                      · 초대{" "}
                      {(
                        { accepted: "수락", declined: "거절", tentative: "미정" } as Record<
                          string,
                          string
                        >
                      )[b.invitation] ?? "응답 대기"}
                    </span>
                  )}
                  {b.conflict && (
                    <b>
                      {" "}
                      ·{" "}
                      {b.provider_issue === "attendees_changed"
                        ? "Google 참석자 불일치 · 참석자를 확인하세요."
                        : b.provider_issue === "external_change"
                          ? "Google 제목·시간·버전을 확인하세요."
                          : "운영 일정 충돌"}
                    </b>
                  )}
                </p>
                {b.state === "scheduled" && (
                  <div>
                    {b.can_change && (
                      <>
                        <button onClick={() => change({ kind: "move", booking: b })}>변경</button>
                        <button onClick={() => change({ kind: "cancel", booking: b })}>취소</button>
                      </>
                    )}
                    {teacher && b.can_settle && (
                      <button onClick={() => change({ kind: "settle", booking: b })}>
                        수업 결과 입력
                      </button>
                    )}
                  </div>
                )}
              </article>
            ))}
          </>
        ) : (
          <>
            {panel.kind === "create" ? (
              <>
                <strong>
                  {data.accounts[0]?.name} / {panel.choice.total}회차 ({panel.choice.cycle}/4) 예정
                </strong>
                <p>
                  {stamp.format(new Date(panel.choice.start_at))} –{" "}
                  {stamp.format(new Date(panel.choice.end_at))}
                </p>
                <button
                  className="tutor-confirm"
                  onClick={() => void run({ p_action: "create", p_start: panel.choice.start_at })}
                >
                  {data.mode === "google" ? "180분 예약 신청" : "180분 예약 확정"}
                </button>
              </>
            ) : (
              record && (
                <>
                  <p>
                    {record.name} / {record.total}회차 ({record.cycle}/4) ·{" "}
                    {stamp.format(new Date(record.start_at))}
                  </p>
                  {panel.kind === "move" && (
                    <>
                      <label>
                        변경 날짜{" "}
                        <input
                          type="date"
                          value={day}
                          onChange={(e) => {
                            setDay(e.target.value);
                            setSlot("");
                          }}
                        />
                      </label>
                      <label>
                        변경 시간{" "}
                        <select value={slot} onChange={(e) => setSlot(e.target.value)}>
                          <option value="">수업 시간 선택</option>
                          {options.map((c) => (
                            <option key={c.start_at} value={c.start_at}>
                              {stamp.format(new Date(c.start_at))} · {c.total}회차 ({c.cycle}/4)
                            </option>
                          ))}
                        </select>
                      </label>
                      {choices.isError ? (
                        <p role="alert">변경 가능 시간 조회 실패</p>
                      ) : choices.isFetching ? (
                        <p>시간 조회 중</p>
                      ) : (
                        !options.length && <p>변경 가능한 시간이 없습니다.</p>
                      )}
                      <button
                        disabled={!options.some((c) => c.start_at === slot)}
                        onClick={() => void run({ p_action: "move", ...identity, p_start: slot })}
                      >
                        변경 확정
                      </button>
                    </>
                  )}
                  {panel.kind === "cancel" && (
                    <button
                      className="tutor-confirm"
                      onClick={() => void run({ p_action: "cancel", ...identity })}
                    >
                      취소 확정
                    </button>
                  )}
                  {panel.kind === "settle" && (
                    <>
                      <label>
                        수업 결과{" "}
                        <select
                          value={outcome}
                          onChange={(e) => setOutcome(e.target.value as typeof outcome)}
                        >
                          {(["completed", "no_show", "makeup"] as const).map((v) => (
                            <option key={v} value={v}>
                              {stateLabels[v]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={outcome !== "makeup" && consume}
                          disabled={outcome === "makeup"}
                          onChange={(e) => setConsume(e.target.checked)}
                        />{" "}
                        회차 소모
                      </label>
                      <button
                        onClick={() =>
                          void run({
                            p_action: outcome,
                            ...identity,
                            p_consume: outcome !== "makeup" && consume,
                          })
                        }
                      >
                        결과 확정
                      </button>
                    </>
                  )}
                </>
              )
            )}
          </>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </dialog>
  );
}
