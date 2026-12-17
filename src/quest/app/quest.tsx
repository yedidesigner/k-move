"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Plus,
  Search,
  X,
  Pencil,
  Download,
  UsersRound,
  Check,
  Info,
  CalendarDays,
} from "lucide-react";
import {
  sections,
  statuses,
  avg,
  pct,
  state,
  activity,
  flatten,
  dayDisplay,
  logDay,
  clock,
  todayKR,
  type Player,
  type Project,
  type Row,
  tint,
} from "../lib/quest";
import { loadBoard, saveChange, NoQuestAccess } from "../lib/api";
import { useQuestV1 } from "../lib/quest-provider";
import Shop from "./Shop";
import { Village } from "./Village";
import { QuestLibrary } from "./QuestLibrary";
import { usePublishedContent } from "@/lib/published-content";
import { indexLibrary } from "../lib/resource-library";
import { MyRoom } from "./MyRoom";
import { Schedule } from "./gantt";
import { Icon, Sprite, Meter, Badge } from "./art";
import { Editor, HistoryItem, Modal, PlayerDetails, type Panel } from "./panels";
function play(notes: number[]) {
  try {
    const ctx = new AudioContext();
    notes.forEach((n, i) => {
      const a = ctx.createOscillator(),
        g = ctx.createGain(),
        t = ctx.currentTime + 0.075 * i;
      a.type = "square";
      a.frequency.value = n;
      g.gain.setValueAtTime(0.022, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      a.connect(g).connect(ctx.destination);
      a.start(t);
      a.stop(t + 0.13);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1000);
  } catch {
    /* Web Audio may be unavailable in this browser. */
  }
}
function exportCSV(rows: Row[]) {
  const enc = (data: (string | number)[]) =>
    data
      .map((n) => {
        const s = String(n);
        return '"' + (/^[\s=+@-]/.test(s) ? "'" : "") + s.replace(/"/g, '""') + '"';
      })
      .join(",");
  const data = [
    enc([
      "플레이어",
      "프로젝트",
      "시작일",
      "마감일",
      "기록일 (한국 시간)",
      "상태",
      "진행률",
      "작업 기록",
      "링크",
    ]),
    ...activity(rows).map(({ project: p, player, entry: e }) =>
      enc([
        player.name,
        p.title,
        p.start,
        p.due,
        logDay(e.time) + " " + clock(e.time),
        e.status,
        e.progress + "%",
        e.note,
        e.link,
      ]),
    ),
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff" + data.join("\r\n")], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "K-MOVE_프로젝트_" + todayKR() + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function Hero({ players, rows }: { players: Player[]; rows: Row[] }) {
  const progress = avg(rows.map((r) => r.project));
  const ready = rows.filter(({ project }) => pct(project) === 100).length;
  return (
    <section className="hero" aria-label="학급 프로젝트 요약">
      <div className="scenery" />
      <div className="wrap hero-inner">
        <div className="headline">
          <h1>
            <img alt="Project Quest" src="/quest/title.svg" />
            <Icon name="sparkle" cn="p1" size={30} />
            <Icon name="sparkle" cn="p2" size={20} />
            <Icon name="sparkle" cn="p3" size={25} />
          </h1>
          <div className="hud">
            <div className="stats">
              <span>
                <Icon name="players" />
                플레이어 <b>{players.length}명</b>
              </span>
              <span>
                <Icon name="flag" />
                프로젝트 <b>{rows.length}개</b>
              </span>
              <span>
                <Icon name="trophy" />
                완료 <b>{ready}개</b>
              </span>
            </div>
            <div className="total" title="전체 프로젝트 진행률의 평균">
              전체 진행률
              <Meter value={progress} variant="green" big />
              <strong>{progress}%</strong>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
function Card({
  player,
  project,
  onClick,
}: {
  player: Player;
  project?: Project | undefined;
  onClick: () => void;
}) {
  const progress = project ? pct(project) : 0;
  const status = project ? state(project) : "시작 전";
  return (
    <button className={"player-card" + (player.mine ? " own-card" : "")} onClick={onClick}>
      <div className="who">
        <div className="portrait">
          <Sprite player={player} />
        </div>
        <div className="identity">
          <h3>
            {player.name}
            {player.mine && <span className="mine-label">나</span>}
          </h3>
          <span title={project?.title} className="project-title">
            {project?.title || "프로젝트 추가"}
          </span>
          <Badge status={status} />
        </div>
      </div>
      <div className="score">
        <Meter value={progress} variant={tint(status)} />
        <b>{progress}%</b>
      </div>
    </button>
  );
}
function Rows({
  rows,
  show,
}: {
  rows: { player: Player; project?: Project | undefined }[];
  show: (p: Player, project?: Project) => void;
}) {
  return (
    <div className="table list">
      <div className="listrow thead">
        <span>플레이어</span>
        <span>프로젝트</span>
        <span>상태</span>
        <span>진행률</span>
        <span>마감일</span>
      </div>
      {rows.map(({ player, project }) => (
        <button
          className="listrow"
          key={project?.id ?? player.id}
          onClick={() => show(player, project)}
        >
          <span className="mini-name">
            <Sprite player={player} small />
            {player.name}
          </span>
          <span>{project?.title || "프로젝트 추가"}</span>
          <span>
            <Badge status={project ? state(project) : "시작 전"} />
          </span>
          <span className="score">
            <Meter
              value={project ? pct(project) : 0}
              variant={project ? tint(state(project)) : "gray"}
            />
            <b>{project ? pct(project) : 0}%</b>
          </span>
          <span>{project ? dayDisplay(project.due) : "—"}</span>
        </button>
      ))}
    </div>
  );
}
type QuestProps = {
  initial: Player[];
  initialTab: number;
  onTabChange?: ((n: number) => void) | undefined;
  onExitToClass?: (() => void) | undefined;
  demoHome?: string | undefined;
  preview: boolean;
  sandbox?: string | undefined;
  instructor: boolean;
  denied: () => void;
};
function presentation(team: Player[], preview: boolean) {
  if (!preview) return team;
  return team.map((p) => ({
    ...p,
    mine: false,
    projects: p.projects.map((t) => ({
      ...t,
      history: t.history.map((e) => ({ ...e, note: "", link: "" })),
    })),
  }));
}
export default function Quest({
  initial,
  initialTab,
  preview,
  sandbox,
  instructor,
  denied,
  onTabChange,
  onExitToClass,
  demoHome,
}: QuestProps) {
  const questV1 = useQuestV1();
  const [players, setPlayers] = useState(() => presentation(initial, preview));
  const teacher = instructor && !preview;
  const mine = players.find((p) => p.mine);
  const profile = teacher ? "강예지" : preview ? "수강생 K" : (mine?.name ?? "수강생");
  const canEdit = (id: number) =>
    !preview && players.some((p) => p.id === id && (teacher || p.mine));
  const [tab, setTab] = useState(initialTab),
    [term, setTerm] = useState(""),
    [filter, setFilter] = useState(""),
    [list, setList] = useState(false);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const [menu, setMenu] = useState(false),
    [sound, setSound] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null),
    [toast, setToast] = useState(""),
    [working, setWorking] = useState(false),
    [error, setError] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false),
    hasOpened = useRef(false);
  const rows = flatten(players);
  const search = term.trim().toLowerCase().replace(/\s+/g, "");
  const match = (s: string) => s.toLowerCase().replace(/\s+/g, "").includes(search);
  const visible = rows.filter(
    ({ project: t, player: p }) =>
      (match(p.name) || match(t.title)) && (!filter || state(t) === filter),
  );
  const defaultId = teacher ? (visible[0]?.player.id ?? players[0]?.id) : mine?.id;
  const writable = defaultId !== undefined && canEdit(defaultId);
  const cards = players
    .map((player) => ({ player, project: visible.find((r) => r.player.id === player.id)?.project }))
    .filter(
      ({ player, project }) =>
        project ||
        (!player.projects.length && match(player.name) && (!filter || filter === "시작 전")),
    );
  const events = activity(rows).filter(
    ({ player: p, project: t, entry: e }) =>
      (match(p.name) || match(t.title) || match(e.note)) && (!filter || filter === e.status),
  );
  function ding(success = false) {
    if (sound) play(success ? [523, 659, 784] : [620, 828]);
  }
  function open(next: Panel | null) {
    if (working) return;
    if (next && (next.kind === "roster" || next.kind === "rename") && !teacher) return;
    if (next && "id" in next && next.kind !== "detail" && !canEdit(next.id)) return;
    setError("");
    setMenu(false);
    setPanel(next);
    if (next) ding();
  }
  function show(p: Player, t?: Project) {
    open({ kind: "detail", id: p.id, project: t?.id });
  }
  function clear() {
    setFilter("");
    setTerm("");
  }
  const { glossary, guides, error: catalogError } = usePublishedContent();
  const index = useMemo(
    () =>
      indexLibrary(
        sandbox && !catalogError ? glossary : [],
        sandbox && !catalogError ? guides : [],
        questV1?.contentMeta ?? {},
      ),
    [sandbox, catalogError, glossary, guides, questV1?.contentMeta],
  );
  const [bookPage, setBookPage] = useState(0);
  const [reviewId, setReviewId] = useState("");
  function nav(n: number, page = 0, review = "") {
    setBookPage(page);
    setReviewId(review);
    clear();
    if (n !== tab) setList(false);
    setTab(n);
    onTabChange?.(n);
    setMenu(false);
    ding();
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    try {
      setSound(localStorage.getItem("quest-sound") === "1");
    } catch {
      /* The sound preference is optional in private browsing. */
    }
    const handle = (e: Event) => {
      if (menuRef.current && !e.composedPath().includes(menuRef.current)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    document.addEventListener("pointerdown", handle);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", handle);
      window.removeEventListener("keydown", esc);
    };
  }, []);
  useEffect(() => {
    if (panel) {
      hasOpened.current = true;
      return;
    }
    let disposed = false,
      checking = false;
    const update = async () => {
      if (document.visibilityState !== "visible" || busy.current || checking) return;
      checking = true;
      try {
        const data = await loadBoard(sandbox);
        if (disposed || busy.current) return;
        if (data.teacher !== (instructor || preview)) return denied();
        setPlayers(presentation(data.players, preview));
      } catch (e) {
        if (disposed) return;
        if (e instanceof NoQuestAccess) return denied();
        setToast("최신 일정을 불러오지 못했어요. 잠시 후 다시 시도합니다.");
      } finally {
        checking = false;
      }
    };
    const interval = setInterval(update, 30000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    if (hasOpened.current) void update();
    return () => {
      disposed = true;
      clearInterval(interval);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [panel, preview, instructor, denied, sandbox]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(t);
  }, [toast]);
  async function save(id: number, change: Record<string, unknown>) {
    const owner = players.find((p) => p.id === id);
    const kind = change["kind"];
    if (!owner || busy.current || !canEdit(id) || (kind === "rename" && !teacher)) return;
    setError("");
    busy.current = true;
    setWorking(true);
    try {
      const data = await saveChange(owner, change, sandbox);
      if (data.teacher !== teacher) return denied();
      const p = data.players.find((v) => v.key === owner.key);
      if (!p || (!teacher && !p.mine)) return denied();
      setPlayers(data.players);
      const savedProjectId = kind === "edit" || kind === "log"
        ? String(change["project"])
        : kind === "new"
          ? p.projects.find(next => !owner.projects.some(old => old.id === next.id))?.id
          : p.projects[0]?.id;
      const savedProject = p.projects.find((item) => item.id === savedProjectId);
      let rewardSuffix = "";
      if (
        questV1 &&
        !preview && !teacher && p.mine &&
        savedProject?.portfolio &&
        (kind === "log" || kind === "new")
      ) {
        const progressVal = Number(change["progress"] ?? 0);
        const linkVal = String(change["link"] ?? "").trim();
        const reward = await questV1.rewardPortfolio({
          projectKey: savedProject.id,
          progress: progressVal,
          hasDeliverable: linkVal.length > 0,
          teacherConfirmed: false,
        });
        if (reward.granted && reward.pointsAwarded > 0) {
          rewardSuffix = ` (+${reward.pointsAwarded}P 보상)`;
        }
      }
      setPanel({
        kind: "detail",
        id: p.id,
        project: savedProjectId,
      });
      setToast(
        (kind === "log"
          ? "진행 기록을 저장했어요."
          : kind === "new"
            ? "프로젝트를 추가했어요."
            : "변경사항을 저장했어요.") + rewardSuffix,
      );
      ding(true);
    } catch (e) {
      if (e instanceof NoQuestAccess) return denied();
      setError(
        e instanceof Error && /[가-힣]/.test(e.message)
          ? e.message
          : "저장에 실패했어요. 연결을 확인하고 다시 시도해 주세요.",
      );
    } finally {
      setWorking(false);
      busy.current = false;
    }
  }
  const count = tab === 0 ? cards.length : tab === 1 ? visible.length : events.length;
  const person = panel && "id" in panel ? players.find((p) => p.id === panel.id) : null;
  const changeList = (to: boolean) => {
    setList(to);
    ding();
  };
  return (
    <>
      <header className="top">
        <div className="wrap top-inner">
          <div className="brand-area">
            <button className="brand" aria-label="K-MOVE 홈" onClick={() => nav(sandbox ? 5 : 0)}>
              <img alt="" src="/quest/favicon.svg" />
              <img alt="K-MOVE" src="/quest/brand.svg" />
            </button>
            {onExitToClass ? (
              <button type="button" className="lms-exit" onClick={onExitToClass}>
                ← CLASS 모드
              </button>
            ) : (
              <a className="lms-exit" href={demoHome ?? "/"}>
                {demoHome ? "← 체험 홈" : "← LMS 홈"}
              </a>
            )}
          </div>
          <nav aria-label="프로젝트 메뉴">
            {sandbox && (
              <button
                aria-current={tab === 5 || tab === 6 ? "page" : undefined}
                onClick={() => nav(5)}
              >
                마을
              </button>
            )}
            {sections.map((s, i) => (
              <button aria-current={tab === i ? "page" : undefined} key={s} onClick={() => nav(i)}>
                <Icon name={["home", "folder", "book", "shop", "home"][i]!} />
                {s}
              </button>
            ))}
          </nav>
          <div className="actions">
            <button
              title={sound ? "효과음 끄기" : "효과음 켜기"}
              aria-label={sound ? "효과음 끄기" : "효과음 켜기"}
              className="mute"
              aria-pressed={sound}
              onClick={() => {
                try {
                  localStorage.setItem("quest-sound", sound ? "0" : "1");
                } catch {
                  /* The sound preference is optional in private browsing. */
                }
                if (!sound) play([440, 660]);
                setSound(!sound);
                setToast(sound ? "효과음을 껐어요." : "효과음을 켰어요.");
              }}
            >
              <Icon name={sound ? "sound" : "mute"} size={23} />
            </button>
            {writable && tab < 3 && (
              <button
                className="primary yellow write"
                onClick={() => open({ kind: "log", id: defaultId })}
              >
                <Plus size={19} strokeWidth={3} />
                기록하기
              </button>
            )}
            <div ref={menuRef} className="account">
              <button
                className="profile"
                aria-expanded={menu}
                aria-label={profile + " 메뉴"}
                onClick={() => setMenu(!menu)}
              >
                <span>{tab === 3 ? profile.slice(0, 1) : <Sprite player={mine} small />}</span>
                <b>{profile}</b>
                <ChevronDown size={16} strokeWidth={2.6} />
              </button>
              {menu && (
                <div className="dropdown">
                  <strong>
                    {profile} · {teacher ? "강사" : preview ? "미리보기" : "수강생"}
                  </strong>
                  {mine && (
                    <button onClick={() => show(mine)}>
                      <UsersRound size={17} />내 프로젝트
                    </button>
                  )}
                  {teacher && (
                    <>
                      <button onClick={() => open({ kind: "roster" })}>
                        <UsersRound size={17} />
                        플레이어 관리
                      </button>
                      <button
                        onClick={() => {
                          exportCSV(rows);
                          setMenu(false);
                        }}
                      >
                        <Download size={17} />
                        기록 내려받기 (CSV)
                      </button>
                    </>
                  )}
                  <button onClick={() => open({ kind: "guide" })}>
                    <Info size={17} />
                    사용 안내
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
      <main>
        {!!questV1?.pendingRecoveryCount && (
          <p className="preview-note" role="status">
            서버 확인을 기다리는 보상이 {questV1.pendingRecoveryCount}건 있어요. 연결이 복구되면 다시 확인합니다.
          </p>
        )}
        {preview && (
          <p className="preview-note">
            학생 화면 미리보기 · 모든 프로젝트를 읽기 전용으로 표시합니다.
          </p>
        )}
        {tab === 0 && <Hero players={players} rows={rows} />}
        {tab === 6 && sandbox ? (
          <QuestLibrary
            index={index}
            initialId={reviewId}
            onVillage={() => nav(5)}
            onShelf={(page) => nav(4, page)}
            error={catalogError}
          />
        ) : tab === 5 && sandbox ? (
          <Village
            key={sandbox}
            players={players}
            scope={sandbox}
            nav={(n, library) => nav(library ? 6 : n)}
          />
        ) : tab === 3 ? (
          <Shop preview={preview} onOpenRoom={() => nav(4)} />
        ) : tab === 4 ? (
          <MyRoom
            bookPage={bookPage}
            preview={preview}
            onOpenShop={() => nav(3)}
            library={sandbox ? index : undefined}
            onReview={(id) => nav(6, 0, id)}
          />
        ) : (
          <section className={"wrap content tab" + tab}>
            <div className="toolbar">
              <h2>
                <Icon name={["players", "flag", "book"][tab]!} size={31} />
                {["플레이어 현황", "프로젝트 일정", "활동 기록"][tab]}
                {tab === 1 ? (
                  <span className="course-dates">(2026.10 ~ 2027.02)</span>
                ) : (
                  <span className="counter">{count}</span>
                )}
              </h2>
              <div className="filters">
                <label className="search">
                  <Search size={18} strokeWidth={2.3} />
                  <input
                    type="search"
                    placeholder={tab === 2 ? "이름, 프로젝트, 기록 검색" : "이름, 프로젝트 검색"}
                    value={term}
                    aria-label="검색"
                    onChange={(e) => setTerm(e.target.value)}
                  />
                  {term && (
                    <button aria-label="검색어 삭제" onClick={() => setTerm("")}>
                      <X size={16} />
                    </button>
                  )}
                </label>
                <div className="select">
                  <select
                    aria-label="상태 필터"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option value="">전체 상태</option>
                    {statuses.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <ChevronDown size={16} strokeWidth={2.6} />
                </div>
                {tab !== 2 ? (
                  <div className="view-toggle">
                    <button
                      aria-pressed={!list}
                      title={tab ? "간트 차트" : "카드 보기"}
                      aria-label={tab ? "간트 차트" : "카드 보기"}
                      onClick={() => changeList(false)}
                    >
                      {tab ? <CalendarDays size={19} /> : <Icon name="grid" size={17} />}
                    </button>
                    <button
                      aria-pressed={list}
                      title="목록 보기"
                      aria-label="목록 보기"
                      onClick={() => changeList(true)}
                    >
                      <Icon name="list" size={18} />
                    </button>
                  </div>
                ) : (
                  teacher && (
                    <button
                      className="secondary download"
                      title="전체 기록 내려받기"
                      aria-label="전체 기록 내려받기"
                      onClick={() => exportCSV(rows)}
                    >
                      <Download size={18} />
                    </button>
                  )
                )}
                {tab === 1 && writable && (
                  <button
                    className="primary blueBtn course-add"
                    onClick={() => open({ kind: "new", id: defaultId })}
                  >
                    <Plus size={18} />
                    프로젝트 추가
                  </button>
                )}
              </div>
            </div>
            {tab === 1 && !list ? (
              <Schedule
                canEdit={canEdit}
                players={players}
                query={term}
                filter={filter}
                open={open}
                reset={clear}
              />
            ) : count === 0 ? (
              <div className="nothing">
                <Icon name="folder" size={36} />
                <strong>
                  {filter || term ? "검색 결과가 없어요." : "아직 등록된 내용이 없어요."}
                </strong>
                {filter || term ? (
                  <button className="secondary" onClick={clear}>
                    필터 초기화
                  </button>
                ) : (
                  writable && (
                    <button
                      className="primary yellow"
                      onClick={() => open({ kind: tab === 2 ? "log" : "new", id: defaultId })}
                    >
                      {tab === 2 ? "첫 기록 남기기" : "프로젝트 추가"}
                    </button>
                  )
                )}
              </div>
            ) : tab === 0 && !list ? (
              <div className="cards">
                {cards.map(({ player: p, project: t }) => (
                  <Card key={p.id} player={p} project={t} onClick={() => show(p, t)} />
                ))}
              </div>
            ) : tab !== 2 ? (
              <Rows rows={tab ? visible : cards} show={show} />
            ) : (
              <div className="feed">
                {events.map(({ entry: e, player: p, project: t }, i) => (
                  <div key={e.id}>
                    {(!i || logDay(e.time) !== logDay(events[i - 1]!.entry.time)) && (
                      <h3>{logDay(e.time).replace(/-/g, ". ")}</h3>
                    )}
                    <div className="post">
                      <button className="post-player" onClick={() => show(p, t)}>
                        <Sprite player={p} small />
                        <span>
                          <b>{p.name}</b>
                          <small>{t.title}</small>
                        </span>
                      </button>
                      <HistoryItem entry={e} feed />
                    </div>
                  </div>
                ))}
              </div>
            )}
            <footer>
              <span>K-MOVE · DESIGN CLASS</span>
              <button onClick={() => open({ kind: "guide" })}>
                <Info size={15} />
                사용 안내
              </button>
            </footer>
          </section>
        )}
      </main>
      {panel && (
        <Modal
          close={() => open(null)}
          busy={working}
          title={
            {
              detail: "플레이어 정보",
              log: "진행 기록하기",
              new: "프로젝트 추가",
              edit: "프로젝트 수정",
              guide: "사용 안내",
              rename: "프로젝트 계획 설정",
              roster: "플레이어 관리",
            }[panel.kind]
          }
        >
          {panel.kind === "guide" ? (
            <div className="guide">
              <h3>우리 반의 프로젝트를 기록해요</h3>
              <p>
                K-MOVE 수강생은 반 전체의 프로젝트 일정과 진행률을 볼 수 있어요. 본인 이름 옆에
                ‘나’가 표시되며, 내 프로젝트만 추가하고 수정할 수 있습니다. 강사는 모든 학생의
                프로젝트를 관리할 수 있어요.
              </p>
              <h4>프로젝트 일정</h4>
              <p>
                파란 막대는 개인 포트폴리오입니다. 아래의 색상은 개별 프로젝트를 구분합니다. 번호가
                적힌 빈 칸은 계획용이며 등록하기 전에는 통계에 포함되지 않습니다. 프로젝트가 겹치면
                줄을 나누어 표시합니다.
              </p>
              <p>매월 W1은 1~7일, W2는 8~14일, W3은 15~21일, W4는 22일부터 말일까지입니다.</p>
              <h4>플레이어 카드</h4>
              <p>
                카드는 가장 최근에 기록한 프로젝트를 보여줍니다. 검색하거나 필터를 적용하면 조건에
                맞는 프로젝트 중 최신 항목을 보여줍니다. 카드를 눌러 다른 프로젝트도 열어 보세요.
              </p>
              <h4>진행률과 피드백</h4>
              <p>
                전체 진행률은 등록된 모든 프로젝트의 평균입니다. 기록할 때 피드백을 요청할 수 있고,
                진행률을 100%로 저장하면 완료로 바뀝니다.
              </p>
              <h4>SHOP</h4>
              <p>
                헤어, 메이크업, 얼굴, 의상, 액세서리를 모아 둔 보관함입니다. 아이템을 누르면 크게 볼
                수 있어요.
              </p>
              <h4>플레이어 관리</h4>
              <p>
                수강생 이름은 LMS 명단과 연동됩니다. 작업 메모와 결과물 링크는 본인과 강사에게만
                보여요. 강사는 프로젝트 계획 칸 수를 조정하고 전체 기록을 CSV로 내려받을 수
                있습니다.
              </p>
            </div>
          ) : panel.kind === "roster" ? (
            <div className="roster">
              {players.map((p) => (
                <button key={p.id} onClick={() => open({ kind: "rename", id: p.id })}>
                  <Sprite player={p} small />
                  {p.name}
                  <Pencil size={15} />
                </button>
              ))}
            </div>
          ) : panel.kind === "detail" && person ? (
            <PlayerDetails
              teacher={teacher}
              canEdit={canEdit}
              player={person}
              selected={panel.project}
              open={open}
            />
          ) : (
            <Editor
              teacher={teacher}
              canEdit={canEdit}
              key={panel.kind}
              panel={panel}
              players={players}
              save={save}
              open={open}
              error={error}
              working={working}
            />
          )}
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={19} strokeWidth={3} />
          {toast}
        </div>
      )}
    </>
  );
}
