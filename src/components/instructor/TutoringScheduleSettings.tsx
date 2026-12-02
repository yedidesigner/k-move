import { useEffect, useState, type FormEvent } from "react";
import { getBookingDashboard } from "@/lib/tutoring-bookings";
import { Plus, Trash2 } from "lucide-react";
import {
  getTutoringSettings,
  saveTutoringSettings,
  type TutoringSettings,
} from "@/lib/tutoring-availability";

const weekdays = ["일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일"];
const policyFields = [
  { name: "step_minutes", label: "시작 시각 간격 (분)", min: 1, max: 180 },
  { name: "horizon_days", label: "예약을 여는 기간 (일)", min: 1, max: 365 },
  { name: "notice_hours", label: "예약 마감 (수업 전 시간)", min: 0, max: 8760 },
  { name: "change_notice_hours", label: "변경·취소 마감 (수업 전 시간)", min: 0, max: 8760 },
  { name: "buffer_minutes", label: "수업 사이 여유 시간 (분)", min: 0, max: 1440 },
  { name: "max_future", label: "학생별 최대 예정 수업 수", min: 1, max: 100 },
] as const;
const inputClass =
  "min-h-10 min-w-0 w-full rounded-md border border-neutral-300 bg-white px-2.5 text-sm font-medium text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-900";
const labelClass = "grid min-w-0 gap-1 text-xs font-medium text-neutral-600";
const buttonClass =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md border border-neutral-300 bg-white px-3 text-sm font-medium hover:bg-neutral-100 disabled:opacity-50";
const sectionClass = "min-w-0 border-t border-neutral-300 pt-4";

function formatMinute(minute: number) {
  return [Math.floor(minute / 60), minute % 60].map((v) => String(v).padStart(2, "0")).join(":");
}

function readMinute(text: string, allowMidnight: boolean) {
  if (text === "24:00" && allowMidnight) return 1440;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(text))
    throw new Error("시각을 HH:MM 형식으로 입력해 주세요.");
  const [h, m] = text.split(":").map(Number);
  return h! * 60 + m!;
}

function createDraft(settings: TutoringSettings) {
  return {
    ...settings,
    windows: settings.windows.map((w) => ({
      weekday: w.weekday,
      start: formatMinute(w.start_minute),
      end: formatMinute(w.end_minute),
    })),
    holidays: [...settings.holidays],
    exceptions: settings.exceptions.map((row) => ({
      date: row.date,
      kind: row.kind,
      start: formatMinute(row.start_minute),
      end: formatMinute(row.end_minute),
    })),
  };
}

type Draft = ReturnType<typeof createDraft>;

function isDate(value: string) {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value + "T");
}

function minuteRange(start: string, end: string) {
  const start_minute = readMinute(start, false);
  const end_minute = readMinute(end, true);
  if (end_minute <= start_minute) throw new Error("종료 시각은 시작 시각보다 늦어야 합니다.");
  return { start_minute, end_minute };
}

function validateDraft(draft: Draft): TutoringSettings {
  for (const { name, label, min, max } of policyFields) {
    const value = draft[name];
    if (!Number.isInteger(value) || value < min || value > max)
      throw new Error(`${label}은 ${min}~${max} 사이 정수로 입력해 주세요.`);
  }
  const windows = draft.windows
    .map(({ weekday, start, end }) => ({
      weekday,
      ...minuteRange(start, end),
    }))
    .sort((a, b) => a.weekday - b.weekday || a.start_minute - b.start_minute);
  for (const [i, window] of windows.entries()) {
    const previous = windows[i - 1];
    if (previous?.weekday === window.weekday && previous.end_minute > window.start_minute)
      throw new Error(`${weekdays[window.weekday]} 수업 가능 시간이 겹칩니다.`);
  }
  if (!draft.holidays.every(isDate)) throw new Error("유효한 휴무일 날짜를 입력해 주세요.");
  if (new Set(draft.holidays).size !== draft.holidays.length)
    throw new Error("같은 휴무일이 두 번 등록되어 있습니다.");
  const exceptions = draft.exceptions
    .map(({ date, kind, start, end }) => {
      if (!isDate(date)) throw new Error("날짜별 조정의 날짜를 확인해 주세요.");
      return { date, kind, ...minuteRange(start, end) };
    })
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.kind.localeCompare(b.kind) ||
        a.start_minute - b.start_minute,
    );
  for (const [i, row] of exceptions.entries()) {
    const previous = exceptions[i - 1];
    if (
      previous?.date === row.date &&
      previous.kind === row.kind &&
      previous.end_minute > row.start_minute
    )
      throw new Error(`${row.date}에 같은 종류의 조정 시간이 겹칩니다.`);
  }
  return { ...draft, windows, holidays: [...draft.holidays].sort(), exceptions };
}

function TimeFields({
  start,
  end,
  onChange,
}: {
  start: string;
  end: string;
  onChange: (patch: { start?: string; end?: string }) => void;
}) {
  return (
    <>
      <label className={labelClass}>
        시작 시각
        <input
          className={inputClass + " tabular-nums"}
          required
          placeholder="09:00"
          maxLength={5}
          value={start}
          onChange={(e) => onChange({ start: e.target.value })}
        />
      </label>
      <label className={labelClass}>
        종료 시각
        <input
          className={inputClass + " tabular-nums"}
          required
          placeholder="24:00"
          maxLength={5}
          value={end}
          onChange={(e) => onChange({ end: e.target.value })}
        />
      </label>
    </>
  );
}

function RemoveRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex size-10 items-center justify-center justify-self-end rounded-md text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
    >
      <Trash2 size={16} aria-hidden="true" />
    </button>
  );
}

function AddRow({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button className={buttonClass} type="button" disabled={disabled} onClick={onClick}>
      <Plus size={15} aria-hidden="true" />
      {label}
    </button>
  );
}

export function TutoringScheduleSettings() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [bookingWarning, setBookingWarning] = useState("");
  useEffect(() => {
    if (!saved) {
      setBookingWarning("");
      return;
    }
    let active = true;
    getBookingDashboard().then(
      (result) => {
        if (!active) return;
        const count = result.bookings.filter((b) => b.conflict).length;
        setBookingWarning(count ? `기존 예약 ${count}건이 새 운영 설정과 충돌합니다.` : "");
      },
      () => {
        if (active) setBookingWarning("기존 예약과의 충돌 여부를 확인할 수 없습니다.");
      },
    );
    return () => {
      active = false;
    };
  }, [saved]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getTutoringSettings().then(
      (result) => {
        if (!active) return;
        setDraft(createDraft(result));
        setConflict(false);
        setSaved(false);
        setLoading(false);
      },
      () => {
        if (!active) return;
        setError("설정을 불러오지 못했습니다.");
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [reload]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving || loading || conflict) return;
    setError("");
    setSaved(false);
    let settings: TutoringSettings;
    try {
      settings = validateDraft(draft);
    } catch (err) {
      setError(err instanceof Error ? err.message : "입력을 확인해 주세요.");
      return;
    }
    setSaving(true);
    try {
      const result = await saveTutoringSettings(settings);
      setDraft(createDraft(result));
      setSaved(true);
    } catch (err) {
      const stale =
        typeof err === "object" && err !== null && "code" in err && err.code === "40001";
      setConflict(stale);
      setError(
        stale
          ? "다른 창에서 설정이 변경되었습니다. 입력 내용을 확인한 뒤 최신 설정을 불러오세요."
          : "설정을 저장하지 못했습니다. 입력 내용은 유지됩니다.",
      );
    } finally {
      setSaving(false);
    }
  }

  function edit(next: Draft) {
    setDraft(next);
    setSaved(false);
    if (!conflict) setError("");
  }

  return (
    <section
      aria-labelledby="tutoring-settings-heading"
      className="mx-auto max-w-5xl bg-white text-neutral-950"
      style={{ fontFamily: "var(--lms-sans)" }}
    >
      <header className="flex flex-wrap items-end justify-between gap-3 pb-5">
        <div>
          <h2 id="tutoring-settings-heading" className="text-2xl font-bold tracking-tight">
            TUTORING 일정 설정
          </h2>
          <p className="mt-1 text-sm text-neutral-600">한국 시간 (KST) 기준 · 한 수업 180분</p>
        </div>
        {draft && (
          <button
            className="min-h-11 rounded-md bg-neutral-950 px-5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-50"
            type="submit"
            form="tutoring-settings-form"
            disabled={conflict || loading || saving}
          >
            {saving ? "저장 중…" : "일정 설정 저장"}
          </button>
        )}
      </header>
      {loading && <p role="status">설정을 불러오는 중…</p>}
      {error && (
        <p role="alert" className="mb-3 border-l-2 border-neutral-950 bg-neutral-100 p-3 text-sm">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="mb-3 text-sm">
          일정 설정을 저장했습니다.
          {bookingWarning && (
            <span>
              {" "}
              {bookingWarning}{" "}
              <a href="/tutoring" className="underline">
                전체 예약 확인
              </a>
            </span>
          )}
        </p>
      )}
      {(!draft || conflict) && !loading && (
        <button type="button" className={buttonClass} onClick={() => setReload((n) => n + 1)}>
          {draft ? "내 입력을 버리고 최신 설정 불러오기" : "다시 불러오기"}
        </button>
      )}
      {draft && (
        <form id="tutoring-settings-form" onSubmit={save}>
          <fieldset disabled={loading || saving} className="min-w-0 space-y-6">
            <div className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
              <section className={sectionClass}>
                <h3 className="mb-3 font-semibold">요일별 수업 가능 시간</h3>
                {draft.windows.length === 0 && (
                  <p className="mb-3 text-sm text-neutral-600">등록된 주간 시간대가 없습니다.</p>
                )}
                {draft.windows.map((row, i) => {
                  const label = `시간대 ${i + 1}`;
                  function update(patch: Partial<typeof row>) {
                    if (draft)
                      edit({
                        ...draft,
                        windows: draft.windows.map((w, index) =>
                          index === i ? { ...w, ...patch } : w,
                        ),
                      });
                  }
                  return (
                    <div
                      key={i}
                      role="group"
                      aria-label={label}
                      className="mb-3 grid grid-cols-[1.1fr_1fr_1fr_auto] items-end gap-1.5 sm:gap-2"
                    >
                      <label className={labelClass}>
                        요일
                        <select
                          className={inputClass}
                          value={row.weekday}
                          onChange={(e) => update({ weekday: Number(e.target.value) })}
                        >
                          {weekdays.map((day, index) => (
                            <option key={day} value={index}>
                              {day}
                            </option>
                          ))}
                        </select>
                      </label>
                      <TimeFields start={row.start} end={row.end} onChange={update} />
                      <RemoveRow
                        label={`${label} 삭제`}
                        onClick={() =>
                          edit({
                            ...draft,
                            windows: draft.windows.filter((_, index) => i !== index),
                          })
                        }
                      />
                    </div>
                  );
                })}
                <AddRow
                  label="시간대 추가"
                  disabled={draft.windows.length >= 168}
                  onClick={() =>
                    edit({
                      ...draft,
                      windows: [...draft.windows, { weekday: 1, start: "", end: "" }],
                    })
                  }
                />
              </section>
              <section className={sectionClass}>
                <h3 className="mb-3 font-semibold">종일 휴무일</h3>
                {!draft.holidays.length && (
                  <p className="mb-3 text-sm text-neutral-600">등록된 휴무일이 없습니다.</p>
                )}
                {draft.holidays.map((date, i) => (
                  <div className="mb-3 flex items-end gap-2" key={i}>
                    <label className={labelClass + " flex-1"}>
                      날짜
                      <input
                        className={inputClass}
                        type="date"
                        aria-label={`휴무일 ${i + 1}`}
                        min="0001-01-01"
                        max="9999-12-31"
                        required
                        value={date}
                        onChange={(e) =>
                          edit({
                            ...draft,
                            holidays: draft.holidays.map((d, index) =>
                              index === i ? e.target.value : d,
                            ),
                          })
                        }
                      />
                    </label>
                    <RemoveRow
                      label={`휴무일 ${i + 1} 삭제`}
                      onClick={() =>
                        edit({
                          ...draft,
                          holidays: draft.holidays.filter((_, index) => i !== index),
                        })
                      }
                    />
                  </div>
                ))}
                <AddRow
                  label="휴무일 추가"
                  disabled={draft.holidays.length >= 3660}
                  onClick={() => edit({ ...draft, holidays: [...draft.holidays, ""] })}
                />
              </section>
            </div>
            <section className={sectionClass}>
              <h3 className="font-semibold">날짜별 시간 조정</h3>
              <p className="mb-3 mt-1 text-sm leading-6 text-neutral-600">
                지정한 날짜의 시간을 추가하거나 차단합니다. 차단은 열린 시간보다 우선하며, 종일
                휴무일에는 모든 시간이 닫힙니다.
              </p>
              {draft.exceptions.map((row, i) => {
                const label = `날짜별 조정 ${i + 1}`;
                function update(patch: Partial<typeof row>) {
                  if (draft)
                    edit({
                      ...draft,
                      exceptions: draft.exceptions.map((value, index) =>
                        index === i ? { ...value, ...patch } : value,
                      ),
                    });
                }
                return (
                  <div
                    role="group"
                    aria-label={label}
                    key={i}
                    className="mb-3 grid grid-cols-2 items-end gap-2 rounded-lg bg-neutral-50 p-3 sm:grid-cols-[1.4fr_1.1fr_1fr_1fr_auto]"
                  >
                    <label className={labelClass}>
                      날짜
                      <input
                        className={inputClass}
                        type="date"
                        min="0001-01-01"
                        max="9999-12-31"
                        required
                        value={row.date}
                        onChange={(e) => update({ date: e.target.value })}
                      />
                    </label>
                    <label className={labelClass}>
                      조정 방식
                      <select
                        className={inputClass}
                        value={row.kind}
                        onChange={(e) =>
                          update({ kind: e.target.value === "open" ? "open" : "closed" })
                        }
                      >
                        <option value="closed">시간 차단</option>
                        <option value="open">추가 오픈</option>
                      </select>
                    </label>
                    <TimeFields start={row.start} end={row.end} onChange={update} />
                    <div className="col-span-2 justify-self-end sm:col-span-1">
                      <RemoveRow
                        label={`${label} 삭제`}
                        onClick={() =>
                          edit({
                            ...draft,
                            exceptions: draft.exceptions.filter((_, index) => i !== index),
                          })
                        }
                      />
                    </div>
                  </div>
                );
              })}
              <AddRow
                label="날짜별 조정 추가"
                disabled={draft.exceptions.length >= 3660}
                onClick={() =>
                  edit({
                    ...draft,
                    exceptions: [
                      ...draft.exceptions,
                      { date: "", kind: "closed", start: "", end: "" },
                    ],
                  })
                }
              />
            </section>
            <section className={sectionClass}>
              <h3 className="font-semibold">예약 운영 기준</h3>
              <label>
                <input
                  type="checkbox"
                  checked={draft.allow_overnight ?? false}
                  onChange={(e) => edit({ ...draft, allow_overnight: e.target.checked })}
                />{" "}
                다음 날 운영 시간까지 이어지는 수업 허용
              </label>
              <p className="mb-4 mt-1 text-sm leading-6 text-neutral-600">
                변경된 정책은 이후 예약 요청부터 적용됩니다. 기존 확정 예약은 유지됩니다.
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-3">
                {policyFields.map(({ name, label, min, max }) => (
                  <label key={name} className={labelClass}>
                    {label}
                    <input
                      className={inputClass + " tabular-nums"}
                      type="number"
                      required
                      min={min}
                      max={max}
                      step={1}
                      value={Number.isFinite(draft[name]) ? draft[name] : ""}
                      onChange={(e) => edit({ ...draft, [name]: e.target.valueAsNumber })}
                    />
                  </label>
                ))}
              </div>
            </section>
          </fieldset>
        </form>
      )}
    </section>
  );
}
