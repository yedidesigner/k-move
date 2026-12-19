export const statuses = ["진행 중", "피드백 요청", "완료", "시작 전"] as const;
export type Status = (typeof statuses)[number];
export type Entry = {
  id: string;
  time: string;
  progress: number;
  status: Status;
  note: string;
  link: string;
  byTeacher?: boolean | undefined;
};
export type Project = {
  id: string;
  title: string;
  start: string;
  due: string;
  portfolio?: boolean | undefined;
  slot?: number | undefined;
  history: Entry[];
};
export type Player = {
  key: string;
  mine: boolean;
  shortHair?: boolean;
  id: number;
  name: string;
  revision: number;
  planSize: 5 | 7;
  projects: Project[];
};
export type Row = { player: Player; project: Project };
export type Log = Row & { entry: Entry };
export const dayMs = 86400000;
export function todayKR() {
  return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
}
export function dayOffset(iso: string, n: number) {
  return new Date(Date.parse(iso) + n * dayMs).toISOString().slice(0, 10);
}
export const pct = (p: Project) => p.history[0]?.progress ?? 0;
export const state = (p: Project) => p.history[0]?.status ?? "시작 전";
export const avg = (projects: Project[]) =>
  projects.length ? Math.round(projects.reduce((n, p) => n + pct(p), 0) / projects.length) : 0;
export const dayDisplay = (day: string) => day.slice(5, 10).replace("-", ".");
export const logDay = (iso: string) =>
  new Date(Date.parse(iso) + 9 * 3600000).toISOString().slice(0, 10);
export const clock = (iso: string) =>
  new Date(Date.parse(iso) + 9 * 3600000).toISOString().slice(11, 16).replace("Z", "");
export const isUrl = (s: string) => {
  try {
    return ["http:", "https:"].includes(new URL(s).protocol);
  } catch {
    return false;
  }
};
export const statusFor = (n: number, review: boolean): Status =>
  n === 100 ? "완료" : review ? "피드백 요청" : !n ? "시작 전" : "진행 중";
export const sections = ["대시보드", "프로젝트", "활동 기록", "SHOP", "내 작업실"] as const;
export function flatten(players: Player[]): Row[] {
  return players.flatMap((player) => player.projects.map((project) => ({ player, project })));
}
export function activity(rows: Row[]): Log[] {
  return rows
    .flatMap((r) => r.project.history.map((entry) => ({ ...r, entry })))
    .sort((a, b) => b.entry.time.localeCompare(a.entry.time));
}

export const tint = (s: Status) =>
  ["blue", "orange", "green", "gray"][statuses.indexOf(s)] ?? "gray";
