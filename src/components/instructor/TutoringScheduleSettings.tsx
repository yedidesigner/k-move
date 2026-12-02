import { useEffect, useState, type FormEvent } from "react";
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
const inputClass = "min-h-10 rounded border border-input bg-background px-3 text-base";
const buttonClass =
  "min-h-10 rounded border border-input px-3 text-sm hover:bg-muted disabled:opacity-50";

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
  };
}

type Draft = ReturnType<typeof createDraft>;

function validateDraft(draft: Draft): TutoringSettings {
  for (const { name, label, min, max } of policyFields) {
    const value = draft[name];
    if (!Number.isInteger(value) || value < min || value > max)
      throw new Error(`${label}은 ${min}~${max} 사이 정수로 입력해 주세요.`);
  }
  const windows = draft.windows
    .map(({ weekday, start, end }) => ({
      weekday,
      start_minute: readMinute(start, false),
      end_minute: readMinute(end, true),
    }))
    .sort((a, b) => a.weekday - b.weekday || a.start_minute - b.start_minute);
  for (const [i, window] of windows.entries()) {
    const previous = windows[i - 1];
    if (window.end_minute <= window.start_minute)
      throw new Error(`${weekdays[window.weekday]} 종료 시각은 시작 시각보다 늦어야 합니다.`);
    if (previous?.weekday === window.weekday && previous.end_minute > window.start_minute)
      throw new Error(`${weekdays[window.weekday]} 수업 가능 시간이 겹칩니다.`);
  }
  if (draft.holidays.some((date) => !date)) throw new Error("휴무일 날짜를 입력해 주세요.");
  if (new Set(draft.holidays).size !== draft.holidays.length)
    throw new Error("같은 휴무일이 두 번 등록되어 있습니다.");
  return { ...draft, windows, holidays: [...draft.holidays].sort() };
}

export function TutoringScheduleSettings() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);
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
    <section aria-labelledby="tutoring-settings-heading" className="max-w-4xl space-y-5">
      <h2 id="tutoring-settings-heading" className="text-xl font-semibold">
        TUTORING 일정 설정
      </h2>
      <p className="text-sm text-muted-foreground">
        한국 시간 기준으로 수업 가능한 시간을 엽니다. 한 수업은 180분입니다.
      </p>
      {loading && <p role="status">설정을 불러오는 중…</p>}
      {error && <p role="alert">{error}</p>}
      {(!draft || conflict) && !loading && (
        <button type="button" className={buttonClass} onClick={() => setReload((n) => n + 1)}>
          {draft ? "내 입력을 버리고 최신 설정 불러오기" : "다시 불러오기"}
        </button>
      )}
      {draft && (
        <form onSubmit={save}>
          <fieldset disabled={loading || saving} className="space-y-7">
            <section className="space-y-3">
              <h3 className="font-semibold">요일별 수업 가능 시간</h3>
              {draft.windows.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  등록된 시간이 없어 모든 요일이 닫혀 있습니다.
                </p>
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
                    className="flex flex-wrap items-end gap-2"
                  >
                    <label className="grid gap-1 text-sm">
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
                    <label className="grid gap-1 text-sm">
                      시작 시각
                      <input
                        className={inputClass + " w-24"}
                        required
                        placeholder="09:00"
                        maxLength={5}
                        value={row.start}
                        onChange={(e) => update({ start: e.target.value })}
                      />
                    </label>
                    <label className="grid gap-1 text-sm">
                      종료 시각
                      <input
                        className={inputClass + " w-24"}
                        required
                        placeholder="24:00"
                        maxLength={5}
                        value={row.end}
                        onChange={(e) => update({ end: e.target.value })}
                      />
                    </label>
                    <button
                      className={buttonClass}
                      type="button"
                      aria-label={`${label} 삭제`}
                      onClick={() =>
                        edit({ ...draft, windows: draft.windows.filter((_, index) => i !== index) })
                      }
                    >
                      삭제
                    </button>
                  </div>
                );
              })}
              <button
                className={buttonClass}
                type="button"
                disabled={draft.windows.length >= 168}
                onClick={() =>
                  edit({
                    ...draft,
                    windows: [...draft.windows, { weekday: 1, start: "", end: "" }],
                  })
                }
              >
                시간대 추가
              </button>
            </section>
            <section className="space-y-3">
              <h3 className="font-semibold">종일 휴무일</h3>
              {draft.holidays.map((date, i) => (
                <div className="flex items-center gap-2" key={i}>
                  <input
                    className={inputClass}
                    type="date"
                    aria-label={`휴무일 ${i + 1}`}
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
                  <button
                    className={buttonClass}
                    type="button"
                    aria-label={`휴무일 ${i + 1} 삭제`}
                    onClick={() =>
                      edit({ ...draft, holidays: draft.holidays.filter((_, index) => i !== index) })
                    }
                  >
                    삭제
                  </button>
                </div>
              ))}
              <button
                className={buttonClass}
                type="button"
                disabled={draft.holidays.length >= 3660}
                onClick={() => edit({ ...draft, holidays: [...draft.holidays, ""] })}
              >
                휴무일 추가
              </button>
            </section>
            <section className="space-y-3">
              <h3 className="font-semibold">예약 운영 기준</h3>
              <p className="text-sm text-muted-foreground">
                변경·취소 마감, 수업 사이 여유 시간, 학생별 예약 한도는 예약 접수를 시작할 때 적용됩니다.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {policyFields.map(({ name, label, min, max }) => (
                  <label key={name} className="grid gap-1 text-sm">
                    {label}
                    <input
                      className={inputClass}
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
            <button
              className="min-h-11 rounded bg-foreground px-5 text-sm text-background disabled:opacity-50"
              type="submit"
              disabled={conflict}
            >
              {saving ? "저장 중…" : "일정 설정 저장"}
            </button>
            {saved && <p role="status">일정 설정을 저장했습니다.</p>}
          </fieldset>
        </form>
      )}
    </section>
  );
}
