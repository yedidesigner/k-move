import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { googleAdmin, googleRequest, setGoogleStudent } from "@/lib/tutor-google";
import { getBookingChoices, submitBooking } from "@/lib/tutoring-bookings";

const jobIssues: Record<string, string> = {
  busy: "외부 일정 충돌",
  busy_uncertain: "외부 일정 점유 확인 필요",
  attendees_changed: "참석자 불일치 · 초대 중지",
  recipient_changed: "초대 이메일 변경 · 기존 예약 대조 필요",
  permission_revoked: "학생 예약 권한 해제 · 기존 예약 대조 필요",
  external_change: "Google 제목 또는 시간 변경 · 대조 필요",
  version_ahead: "Google 버전이 앞섬 · 변경 이력 대조 필요",
  event_identity: "Google 이벤트 식별자 불일치",
  test_recipient: "테스트 수신처 또는 캘린더 설정 확인",
  event_missing: "Google 이벤트를 찾을 수 없음",
};
export function TutorGoogleSettings({ actor, close }: { actor: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  const qc = useQueryClient();
  const admin = useQuery({
    queryKey: ["tutor-google", actor],
    queryFn: googleAdmin,
    retry: false,
    refetchInterval: 15000,
    gcTime: 0,
  });
  const data = admin.data;
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [id, setId] = useState(""),
    [day, setDay] = useState(""),
    [start, setStart] = useState("");
  const student = data?.students.find((s) => s.id === id) ?? data?.students[0];
  const retryKey = useRef({ body: "", key: "" });
  const date = new Date(day + "T00:00:00Z");
  if (day) date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  const options = useQuery({
    queryKey: ["tutor-proxy", actor, student?.id, day],
    queryFn: () => getBookingChoices(date.toISOString().slice(0, 10), null, student!.id),
    enabled: !!day && !!student?.enabled && !!data?.open,
    retry: false,
    refetchInterval: 15000,
    gcTime: 0,
  });
  const times = (options.isError ? [] : (options.data ?? [])).filter(
    (c) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(c.start_at)) ===
      day,
  );
  async function run(fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await fn();
      await Promise.all([
        admin.refetch(),
        qc.invalidateQueries({ queryKey: ["tutor-dashboard", actor] }),
        qc.invalidateQueries({ queryKey: ["tutor-proxy", actor] }),
        qc.invalidateQueries({ queryKey: ["tutoring-calendar-week"] }),
      ]);
      setMessage("처리했습니다.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      className="tutor-booking-dialog tutor-google-dialog"
      ref={dialog}
      aria-label="Google 캘린더 관리"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2>Google 캘린더 관리</h2>
        <button onClick={close} disabled={busy}>
          닫기
        </button>
      </header>
      {admin.isError ? (
        <p role="alert">
          연결 상태 조회 실패 <button onClick={() => void admin.refetch()}>다시 조회</button>
        </p>
      ) : !data ? (
        <p>조회 중</p>
      ) : (
        <fieldset disabled={busy}>
          <section>
            <h3>강사 캘린더 연결</h3>
            {data.calendar && <p className="break-all">예약 전용 캘린더 ID · {data.calendar}</p>}
            <p>
              {data.connected ? "연결됨" : "연결 해제됨"} · 운영 예약{" "}
              {data.open ? "활성" : "비활성"}
            </p>
            <p>
              최근 바쁜 시간 조회 ·{" "}
              {data.checked
                ? new Date(data.checked).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })
                : "확인 전"}
            </p>
            {data.issue && (
              <p role="alert">바쁜 시간 조회 실패 · 연결과 선택한 캘린더를 확인하세요.</p>
            )}
            <button
              onClick={() =>
                void run(async () => {
                  const { url } = await googleRequest("start");
                  if (url) window.location.assign(url);
                })
              }
            >
              {data.connected ? "다시 연결" : "Google 계정 연결"}
            </button>
            {data.connected && (
              <button onClick={() => void run(() => googleRequest("disconnect"))}>연결 해제</button>
            )}
          </section>
          {data.connected && (
            <form
              key={data.sources.join(",")}
              onSubmit={(e) => {
                e.preventDefault();
                const ids = String(new FormData(e.currentTarget).get("sources"))
                  .split(/\n/)
                  .map((x) => x.trim())
                  .filter(Boolean);
                void run(() => googleRequest("sources", { sources: ids }));
              }}
            >
              <label>
                바쁜 시간에 반영할 캘린더 ID
                <textarea name="sources" required defaultValue={data.sources.join("\n")} rows={3} />
              </label>
              <small>
                한 줄에 하나씩 입력하세요. 기본 캘린더는 primary입니다. 예약 전용 캘린더는 자동
                관리됩니다.
              </small>
              <button>선택 저장</button>
              <button type="button" onClick={() => void run(() => googleRequest("refresh"))}>
                지금 조회
              </button>
            </form>
          )}
          {!data.fixture && student && (
            <section>
              <h3>학생별 예약 권한</h3>
              <label>
                수강생{" "}
                <select
                  value={student.id}
                  onChange={(e) => {
                    setId(e.target.value);
                    setStart("");
                  }}
                >
                  {data.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <form
                key={student.id + student.email + student.enabled}
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run(() =>
                    setGoogleStudent(
                      student.id,
                      String(f.get("email")),
                      f.has("enabled"),
                      f.has("verified"),
                    ),
                  );
                }}
              >
                <label>
                  초대 수신 이메일
                  <input type="email" name="email" defaultValue={student.email ?? ""} />
                </label>
                <label>
                  <input type="checkbox" name="verified" /> 학생과 초대 수신 주소를 확인했습니다
                </label>
                <label>
                  <input type="checkbox" name="enabled" defaultChecked={student.enabled} /> 이
                  학생의 예약 허용
                </label>
                <button>학생 설정 저장</button>
              </form>
              {student.enabled && data.open && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const selected = times.find((c) => c.start_at === start);
                    if (!selected) return;
                    const body = student.id + start;
                    if (retryKey.current.body !== body)
                      retryKey.current = { body, key: crypto.randomUUID() };
                    void run(async () => {
                      await submitBooking(
                        { p_action: "create", p_student: student.id, p_start: start },
                        retryKey.current.key,
                        true,
                      );
                      setStart("");
                      retryKey.current = { body: "", key: "" };
                    });
                  }}
                >
                  <h3>학생 대신 예약</h3>
                  <label>
                    수업 날짜
                    <input
                      type="date"
                      required
                      value={day}
                      onChange={(e) => {
                        setDay(e.target.value);
                        setStart("");
                      }}
                    />
                  </label>
                  <label>
                    180분 수업{" "}
                    <select required value={start} onChange={(e) => setStart(e.target.value)}>
                      <option value="">가능한 시간 선택</option>
                      {times.map((c) => (
                        <option key={c.start_at} value={c.start_at}>
                          {new Date(c.start_at).toLocaleTimeString("ko-KR", {
                            hour: "numeric",
                            minute: "2-digit",
                            timeZone: "Asia/Seoul",
                          })}{" "}
                          · {c.total}회차 ({c.cycle}/4)
                        </option>
                      ))}
                    </select>
                  </label>
                  <button disabled={!times.some((c) => c.start_at === start)}>
                    {student.name} 예약 신청
                  </button>
                </form>
              )}
            </section>
          )}
          {data.failures.length > 0 && (
            <section>
              <h3>동기화 확인 필요</h3>
              {data.failures.map((j) => (
                <p key={j.id}>
                  {j.name} · {jobIssues[j.issue ?? ""] ?? "동기화 실패"} · 시도 {j.attempts}회{" "}
                  {j.retryable !== false && (
                    <button onClick={() => void run(() => googleRequest("retry", { id: j.id }))}>
                      재시도
                    </button>
                  )}
                </p>
              ))}
            </section>
          )}
        </fieldset>
      )}
      {message && <p role="status">{message}</p>}
    </dialog>
  );
}
