import { useMemo, type CSSProperties } from "react";
import { Sprite } from "./art";
import { pct, state, todayKR, type Player, type Project } from "../lib/quest";
import { MONTHS, placeProjects, WINDOW_START, WINDOW_END } from "../lib/timeline";
import type { Panel } from "./panels";

const weeks = MONTHS.flatMap((m) => m.weeks);
const weekCuts = { 5: [0, 4, 8, 12, 16, 20], 7: [0, 2, 5, 8, 11, 14, 17, 20] };
type Open = (next: Panel) => void;
type Task = Project & { vacant?: boolean };
type Line = { player: Player; portfolio?: Project | undefined; tasks: Task[] };

function templates(player: Player): Task[] {
  const cuts = weekCuts[player.planSize];
  const items = player.projects.filter((t) => !t.portfolio);
  return cuts
    .slice(0, -1)
    .map((first, i) => {
      const start = weeks[first]!.start,
        due = weeks[cuts[i + 1]! - 1]!.due;
      return {
        id: "vacant-" + player.id + "-" + i,
        slot: i + 1,
        title: "프로젝트 " + (i + 1),
        start,
        due,
        history: [],
        vacant: true,
      };
    })
    .filter(
      (slot) =>
        !items.some((t) => t.slot === slot.slot || (t.start <= slot.due && t.due >= slot.start)),
    );
}
function courseLines(players: Player[], query: string, filter: string) {
  const normalize = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  const needle = normalize(query);
  return players.flatMap((player) => {
    const byName = normalize(player.name).includes(needle);
    const ok = (task: Task) =>
      (!filter || filter === state(task)) &&
      (byName ||
        normalize(task.title).includes(needle) ||
        (task.portfolio && ("portfolio".includes(needle) || "포트폴리오".includes(needle))));
    const portfolio = player.projects.find((t) => t.portfolio && ok(t));
    const tasks: Task[] = [
      ...player.projects.filter((t) => !t.portfolio),
      ...templates(player),
    ].filter(ok);
    return portfolio || tasks.length ? [{ player, portfolio, tasks }] : [];
  });
}
function CourseHeader() {
  const now = todayKR();
  return (
    <div className="schedule-head">
      <div className="pin-name heading-name">플레이어</div>
      <div className="scale">
        {MONTHS.map((m) => (
          <div className="scale-month" key={m.start}>
            <strong>{m.label}</strong>
            <div>
              {m.weeks.map((w) => (
                <span
                  className={now >= w.start && now <= w.due ? "current-week" : ""}
                  title={w.start + " ~ " + w.due}
                  key={w.start}
                >
                  {w.label}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
function ScheduleRow({ line, open, editable }: { line: Line; open: Open; editable: boolean }) {
  const { player: p, portfolio, tasks } = line;
  const lower = placeProjects(tasks);
  const upper = placeProjects(portfolio ? [portfolio] : []);
  const outside = [...upper.outside, ...lower.outside];
  const select = (t: Task) =>
    t.vacant
      ? open({ kind: "new", id: p.id, slot: t.slot, start: t.start, due: t.due })
      : open({ kind: "detail", id: p.id, project: t.id });
  const name = String(p.id + 1).padStart(2, "0") + ". " + p.name;
  const ink = (t: Task) => (t.portfolio ? "포트폴리오 (PORTFOLIO)" : t.title);
  const summary = (t: Task) =>
    [
      p.name,
      t.title,
      t.start + " ~ " + t.due,
      t.vacant
        ? editable
          ? "새 프로젝트 등록"
          : "계획 칸"
        : !t.history.length
          ? "기록 전"
          : state(t) + " " + pct(t) + "%",
    ].join(" · ");
  return (
    <div className="schedule-line">
      <button
        className={"pin-name name-cell" + (p.mine ? " mine" : "")}
        aria-label={name + " 플레이어 정보"}
        onClick={() => open({ kind: "detail", id: p.id })}
      >
        <Sprite player={p} small />
        <span>
          {name}
          {p.mine && <small className="mine-label">나</small>}
        </span>
      </button>
      <div className="schedule-body">
        <div className="week-grid" aria-hidden>
          {weeks.map((w) => (
            <i key={w.start} />
          ))}
        </div>
        {[...upper.bars, ...lower.bars].map((b) => {
          const t: Task = b.project;
          const palette = t.portfolio
            ? "portfolio"
            : "tone" + (((t.slot ?? b.colorIndex + 1) - 1) % 7);
          const style = {
            left: b.left + "%",
            width: b.width + "%",
            gridRow: b.lane + 1 + (t.portfolio ? 0 : upper.lanes),
          } as CSSProperties;
          const hasRecord = !!t.history.length;
          const label = t.portfolio && t.title !== "개인 포트폴리오" ? t.title : ink(t);
          const title = summary(t);
          return (
            <div
              key={t.id}
              className={
                "bar-spot " + palette + (b.width < 8 ? " short" : "") + (t.vacant ? " blank" : "")
              }
              style={style}
            >
              <button
                className="schedule-bar"
                disabled={!!t.vacant && !editable}
                aria-label={title}
                title={title}
                onClick={() => select(t)}
              >
                <span
                  data-default={t.portfolio && t.title === "개인 포트폴리오" ? "true" : undefined}
                >
                  {t.vacant && p.planSize === 7 ? "프" + t.slot : label}
                </span>
                {hasRecord && <b>{pct(t)}%</b>}
                {hasRecord && t.history[0]?.status === "피드백 요청" && (
                  <i aria-label="피드백 요청">!</i>
                )}
                {hasRecord && <em style={{ width: pct(t) + "%" }} />}
              </button>
            </div>
          );
        })}
        {!!outside.length && (
          <div className="outside-dates" style={{ gridRow: upper.lanes + lower.lanes + 1 }}>
            {outside.map((t) => (
              <button key={t.id} onClick={() => select(t)} title={summary(t)}>
                {t.title} ·{" "}
                {t.due < WINDOW_START
                  ? "기간 이전"
                  : t.start > WINDOW_END
                    ? "기간 이후"
                    : "날짜 확인"}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
function MobileSchedule({
  lines,
  open,
  canEdit,
}: {
  lines: Line[];
  open: Open;
  canEdit: (id: number) => boolean;
}) {
  const mineLine = lines.find((l) => l.player.mine);
  return (
    <div className="schedule-mobile" aria-label="모바일 프로젝트 일정">
      {mineLine && (
        <section className="mobile-mine-card" aria-label="내 일정 요약 카드">
          <div className="mobile-mine-head">
            <div className="mobile-who">
              <Sprite player={mineLine.player} small />
              <strong>
                내 일정 요약 · {mineLine.player.name}
              </strong>
            </div>
            {canEdit(mineLine.player.id) && (
              <button
                type="button"
                className="primary yellow"
                onClick={() => open({ kind: "log", id: mineLine.player.id })}
              >
                내 일정 기록
              </button>
            )}
          </div>
          <div className="mobile-task-list">
            {mineLine.portfolio && (
              <button
                type="button"
                className="mobile-task-item portfolio"
                aria-label={`모바일 내 일정 · ${mineLine.portfolio.title}`}
                onClick={() =>
                  open({
                    kind: "detail",
                    id: mineLine.player.id,
                    project: mineLine.portfolio!.id,
                  })
                }
              >
                <span>포트폴리오 · {mineLine.portfolio.title}</span>
                <b>{pct(mineLine.portfolio)}%</b>
              </button>
            )}
            {mineLine.tasks
              .filter((t) => !t.vacant)
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="mobile-task-item"
                  aria-label={`모바일 내 일정 · ${t.title}`}
                  onClick={() => open({ kind: "detail", id: mineLine.player.id, project: t.id })}
                >
                  <span>{t.title}</span>
                  <b>{pct(t)}%</b>
                </button>
              ))}
          </div>
        </section>
      )}
      <section className="mobile-class-accordion" aria-label="반 전체 진행 리스트">
        <h3>반 전체 진행 리스트</h3>
        {lines.map((line) => {
          const realTasks = [
            ...(line.portfolio ? [line.portfolio] : []),
            ...line.tasks.filter((t) => !t.vacant),
          ];
          const avgRate = realTasks.length
            ? Math.round(realTasks.reduce((sum, t) => sum + pct(t), 0) / realTasks.length)
            : 0;
          return (
            <details key={line.player.id} className="mobile-peer-item">
              <summary>
                <span className="mobile-who">
                  <Sprite player={line.player} small />
                  <span>
                    {line.player.name}
                    {line.player.mine && <small className="mine-label">나</small>}
                  </span>
                </span>
                <b>평균 {avgRate}%</b>
              </summary>
              <div className="mobile-task-list">
                {realTasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`mobile-task-item ${t.portfolio ? "portfolio" : ""}`}
                    aria-label={`모바일 반 일정 · ${line.player.name} · ${t.title}`}
                    onClick={() => open({ kind: "detail", id: line.player.id, project: t.id })}
                  >
                    <span>
                      {t.portfolio ? "[포트폴리오] " : ""}
                      {t.title}
                    </span>
                    <b>
                      {state(t)} {pct(t)}%
                    </b>
                  </button>
                ))}
                {!canEdit(line.player.id) && (
                  <p className="mobile-readonly-hint">읽기 전용 · 본인 프로젝트만 수정할 수 있어요.</p>
                )}
              </div>
            </details>
          );
        })}
      </section>
    </div>
  );
}
export function Schedule({
  players,
  query,
  filter,
  open,
  reset,
  canEdit,
}: {
  canEdit: (id: number) => boolean;
  players: Player[];
  query: string;
  filter: string;
  open: Open;
  reset: () => void;
}) {
  const lines = useMemo(() => courseLines(players, query, filter), [players, query, filter]);
  if (!lines.length)
    return (
      <div className="nothing">
        <strong>검색 결과가 없어요.</strong>
        <button className="secondary" onClick={reset}>
          필터 초기화
        </button>
      </div>
    );
  return (
    <>
      <MobileSchedule lines={lines} open={open} canEdit={canEdit} />
      <div
        className="schedule-board"
        tabIndex={0}
        role="region"
        aria-label="학생별 포트폴리오와 프로젝트 일정"
      >
        <div className="schedule-inner">
          <CourseHeader />
          {lines.map((line) => (
            <ScheduleRow
              key={line.player.id}
              line={line}
              open={open}
              editable={canEdit(line.player.id)}
            />
          ))}
        </div>
      </div>
      <p className="schedule-note">
        {players.some((p) => p.mine)
          ? "내 이름 옆의 빈 칸을 누르면 해당 기간에 프로젝트를 등록할 수 있어요."
          : players.some((p) => canEdit(p.id))
            ? "학생별 빈 칸을 눌러 프로젝트를 등록하세요."
            : "플레이어 이름을 누르면 프로젝트별 진행 상황을 볼 수 있어요."}
      </p>
    </>
  );
}
