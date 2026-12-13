/** Dates are local calendar days in YYYY-MM-DD form, inclusive at both ends. */
export type Scheduled = { id: string; start: string; due: string };
export type Placement<T extends Scheduled> = {
  project: T;
  left: number;
  width: number;
  lane: number;
  colorIndex: number;
  clippedStart: boolean;
  clippedEnd: boolean;
};

export const MONTHS = (
  [
    ["2026-10", "26년 10월 (OCT)", 31],
    ["2026-11", "26년 11월 (NOV)", 30],
    ["2026-12", "26년 12월 (DEC)", 31],
    ["2027-01", "27년 1월 (JAN)", 31],
    ["2027-02", "27년 2월 (FEB)", 28],
  ] as const
).map(([key, label, days]) => {
  const day = (n: number) => String(key) + "-" + String(n).padStart(2, "0");
  return {
    label,
    start: day(1),
    due: day(days),
    weeks: [1, 2, 3, 4].map((n) => ({
      label: "W" + n,
      start: day(7 * n - 6),
      due: day(n === 4 ? days : n * 7),
    })),
  };
});

export const WINDOW_START = MONTHS[0]!.start;
export const WINDOW_END = MONTHS[MONTHS.length - 1]!.due;

/** Each week occupies 5% of the chart. W4 absorbs days 22 through month end. */
export function datePosition(iso: string, afterDay = false): number {
  if (iso < WINDOW_START) return 0;
  if (iso > WINDOW_END) return 100;
  const m = MONTHS.findIndex((month) => month.due >= iso);
  const day = Number(iso.slice(-2));
  const week = Math.min(3, Math.floor((day - 1) / 7));
  const length = week === 3 ? Number(MONTHS[m]!.due.slice(-2)) - 21 : 7;
  return 20 * m + 5 * week + (5 * (day - 1 - 7 * week + Number(afterDay))) / length;
}

function validDay(iso: string): boolean {
  const timestamp = Date.parse(iso);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === iso;
}

/** A same-day project occupies exactly one day. Clip its label separately in the UI. */
export function placeProjects<T extends Scheduled>(projects: readonly T[]) {
  const bars: Placement<T>[] = [];
  const outside: T[] = [];
  const ends: string[] = [];
  const ordered = [...projects].sort((a, b) =>
    a.start < b.start ? -1 : a.start > b.start ? 1 : 0,
  );
  for (const project of ordered) {
    const { start, due } = project;
    if (
      due < WINDOW_START ||
      start > WINDOW_END ||
      due < start ||
      !validDay(start) ||
      !validDay(due)
    ) {
      outside.push(project);
      continue;
    }
    const free = ends.findIndex((end) => end < start);
    const lane = free === -1 ? ends.length : free;
    ends[lane] = due;
    const left = datePosition(start);
    bars.push({
      project,
      left,
      width: datePosition(due, true) - left,
      lane,
      colorIndex: bars.length % 7,
      clippedStart: start < WINDOW_START,
      clippedEnd: due > WINDOW_END,
    });
  }
  return { bars, lanes: ends.length, outside };
}
