import { useEffect, useRef, useState, type ReactNode, type FormEvent } from "react";
import {
  Check,
  ChevronDown,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  X,
  AlertCircle,
} from "lucide-react";
import {
  dayOffset,
  pct,
  state,
  logDay,
  clock,
  statusFor,
  tint,
  todayKR,
  isUrl,
  type Entry,
  type Player,
  type Project,
} from "../lib/quest";
import { Sprite, Meter, Badge } from "./art";

export type Panel =
  | { kind: "roster" | "guide" }
  | {
      kind: "detail" | "rename" | "edit" | "log" | "new";
      id: number;
      project?: string | undefined;
      slot?: number | undefined;
      start?: string;
      due?: string;
    };
type Open = (p: Panel | null) => void;
type Permissions = { teacher: boolean; canEdit: (id: number) => boolean };
export function Modal({
  busy,
  close,
  title,
  children,
}: {
  busy: boolean;
  close: () => void;
  title: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = box.current?.getRootNode() as ShadowRoot | Document;
    const last = root?.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = scroll;
      last?.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    body.current?.scrollTo?.(0, 0);
    box.current?.focus({ preventScroll: true });
  }, [title]);
  return (
    <div
      className="backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-label={title}
        aria-modal
        tabIndex={-1}
        ref={box}
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
          if (e.key === "Tab") {
            const a = box.current?.querySelectorAll<HTMLElement>(
              "button:not([disabled]),select:not([disabled]),input:not([disabled]),textarea,a[href]",
            );
            if (!a?.length) return;
            const focused = (e.currentTarget.getRootNode() as ShadowRoot | Document).activeElement;
            if (e.shiftKey && (focused === a[0] || focused === box.current)) {
              e.preventDefault();
              a[a.length - 1]?.focus();
            }
            if (!e.shiftKey && focused === a[a.length - 1]) {
              e.preventDefault();
              a[0]?.focus();
            }
          }
        }}
      >
        <div className="modal-header">
          <h2>{title}</h2>
          <button
            className="iconbtn"
            title="닫기"
            aria-label="닫기"
            disabled={busy}
            onClick={close}
          >
            <X strokeWidth={2.5} />
          </button>
        </div>
        <div className="modal-body" ref={body}>
          {children}
        </div>
      </div>
    </div>
  );
}
export function HistoryItem({ entry: e, feed = false }: { entry: Entry; feed?: boolean }) {
  return (
    <div className="history-item">
      <div>
        <Badge status={e.status} />
        <b>{e.progress}%</b>
        {e.byTeacher && <small>강사 기록</small>}
        <time dateTime={e.time}>
          {!feed && logDay(e.time).replace(/-/g, ".") + " "}
          {clock(e.time)}
        </time>
      </div>
      {e.note && <p>{e.note}</p>}
      {e.link && isUrl(e.link) && (
        <a href={e.link} rel="noreferrer noopener" target="_blank">
          <ExternalLink size={15} />
          결과물 보기
        </a>
      )}
    </div>
  );
}
export function PlayerDetails({
  player: p,
  selected,
  open,
  canEdit,
  teacher,
}: Permissions & { player: Player; selected?: string | undefined; open: Open }) {
  if (!p) return <p role="alert">플레이어를 찾을 수 없어요.</p>;
  const editable = canEdit(p.id);
  const project =
    selected === undefined ? p.projects[0] : p.projects.find((t) => t.id === selected);
  return (
    <div>
      <div className="person-line">
        <div className="portrait">
          <Sprite player={p} />
        </div>
        <span>
          <h3>{p.name}</h3>프로젝트 {p.projects.length}개 · 완료{" "}
          {p.projects.filter((t) => pct(t) === 100).length}개
        </span>
        {teacher && editable && (
          <button
            className="iconbtn"
            title="프로젝트 계획 설정"
            aria-label="프로젝트 계획 설정"
            onClick={() => open({ kind: "rename", id: p.id, project: project?.id })}
          >
            <Pencil size={17} />
          </button>
        )}
      </div>
      {!editable && (
        <p className="readonly">읽기 전용 · 프로젝트 일정과 진행 상황을 볼 수 있어요.</p>
      )}
      <div className="project-tabs">
        {(p.projects.length > 1 || !project) &&
          p.projects.map((t) => (
            <button
              key={t.id}
              className={t === project ? "active" : ""}
              onClick={() => open({ kind: "detail", id: p.id, project: t.id })}
            >
              {t.title}
            </button>
          ))}
        {editable && (
          <button
            className="add"
            onClick={() => open({ kind: "new", id: p.id, project: project?.id })}
          >
            <Plus size={16} />
            프로젝트 추가
          </button>
        )}
      </div>
      {!project && (
        <p className="no-history">
          {p.projects.length ? "프로젝트를 선택해 주세요." : "아직 등록된 프로젝트가 없어요."}
        </p>
      )}
      {project && (
        <>
          <div className="quest-box">
            <div className="box-line">
              <h3>{project.title}</h3>
              {editable && (
                <button
                  className="iconbtn"
                  aria-label="프로젝트 수정"
                  title="프로젝트 수정"
                  onClick={() => open({ kind: "edit", id: p.id, project: project.id })}
                >
                  <Pencil size={16} />
                </button>
              )}
            </div>
            <p>
              {project.start.replace(/-/g, ".")} – {project.due.replace(/-/g, ".")}
            </p>
            <div className="score">
              <Badge status={state(project)} />
              <Meter value={pct(project)} variant={tint(state(project))} />
              <b>{pct(project)}%</b>
            </div>
          </div>
          <div className="history-title">
            <h3>
              진행 기록 <span>{project.history.length}</span>
            </h3>
            {editable && (
              <button
                className="primary yellow"
                onClick={() => open({ kind: "log", id: p.id, project: project.id })}
              >
                <Plus size={16} strokeWidth={3} />
                기록하기
              </button>
            )}
          </div>
          <div className="history" key={project.id}>
            {!project.history.length && <p className="no-history">아직 작성된 기록이 없어요.</p>}
            {project.history.map((e) => (
              <HistoryItem key={e.id} entry={e} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
type EditorProps = Permissions & {
  panel: Panel;
  players: Player[];
  save: (id: number, c: Record<string, unknown>) => Promise<void>;
  open: Open;
  working: boolean;
  error: string;
};
function Unavailable() {
  return (
    <p className="warning" role="alert">
      수정할 수 있는 대상이 아니에요. 창을 닫고 프로젝트를 다시 확인해 주세요.
    </p>
  );
}
export function Editor(props: EditorProps) {
  const { panel, players, teacher, canEdit } = props;
  if (
    !("id" in panel) ||
    !["edit", "log", "new", "rename"].includes(panel.kind) ||
    (panel.kind === "rename" && !teacher)
  )
    return <Unavailable />;
  const editable = players.filter((p) => canEdit(p.id));
  const initial = editable.find((p) => p.id === panel.id);
  if (!initial) return <Unavailable />;
  const source =
    panel.project === undefined
      ? initial.projects[0]
      : initial.projects.find((t) => t.id === panel.project);
  if (
    (panel.kind === "edit" && panel.project === undefined) ||
    (panel.project !== undefined && !source)
  )
    return <Unavailable />;
  return (
    <ProjectForm
      key={[panel.kind, panel.id, panel.project, panel.slot].join(":")}
      {...props}
      players={editable}
      initial={initial}
      source={source}
    />
  );
}
function ProjectForm({
  panel,
  players,
  save,
  open,
  working,
  error,
  teacher,
  canEdit,
  initial,
  source,
}: EditorProps & { initial: Player; source: Project | undefined }) {
  const [id, setId] = useState(initial.id);
  const [projectId, setProject] = useState<string | undefined>(source?.id);
  const p = players.find((q) => q.id === id),
    t = p?.projects.find((t) => t.id === projectId);
  const preset = panel.kind === "new" && panel.slot !== undefined ? panel : null;
  const edit = panel.kind === "edit",
    adding = panel.kind === "new",
    rename = panel.kind === "rename";
  const [progress, setProgress] = useState<number | "">(adding ? 0 : t ? pct(t) : 0),
    [review, setReview] = useState(!adding && !!t && state(t) === "피드백 요청");
  const [note, setNote] = useState(""),
    [link, setLink] = useState(""),
    [warning, setWarning] = useState("");
  if (
    !p ||
    !canEdit(id) ||
    (rename && !teacher) ||
    (edit && !t) ||
    (panel.kind === "log" && !t && p.projects.length > 0)
  )
    return <Unavailable />;
  function target(player?: Player, project?: Project) {
    if (
      !player ||
      !canEdit(player.id) ||
      !!preset ||
      edit ||
      rename ||
      (!adding && !project && player.projects.length)
    )
      return;
    setId(player.id);
    setProject(project?.id);
    setProgress(project ? pct(project) : 0);
    setReview(!!project && state(project) === "피드백 요청");
    setNote("");
    setLink("");
    setWarning("");
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (working || !canEdit(id) || (rename && !teacher) || (!adding && !rename && !t)) return;
    const d = new FormData(e.currentTarget);
    const val = (key: string) => String(d.get(key) || "").trim();
    setWarning("");
    if (rename) {
      const planSize = Number(val("planSize"));
      if (planSize !== 5 && planSize !== 7) return setWarning("계획 칸 수를 선택해 주세요.");
      return void save(id, { kind: "rename", planSize });
    }
    const meta = { title: val("title"), start: val("start"), due: val("due") };
    if (adding || edit) {
      if (!meta.title) return setWarning("프로젝트 이름을 입력해 주세요.");
      if (meta.due < meta.start) return setWarning("마감일이 시작일보다 빨라요.");
    }
    if (edit) return void save(id, { kind: "edit", project: projectId, ...meta });
    if (!note.trim() && (!adding || progress !== 0 || review || link.trim()))
      return setWarning("작업한 내용을 입력해 주세요.");
    if (link.trim() && !isUrl(link.trim()))
      return setWarning("http 또는 https로 시작하는 링크를 입력해 주세요.");
    if (progress === "") return setWarning("진행률을 입력해 주세요.");
    void save(id, {
      kind: adding ? "new" : "log",
      ...(adding ? { ...meta, slot: preset?.slot } : { project: projectId }),
      progress,
      review,
      note,
      link,
    });
  }
  const back = () => open({ kind: "detail", id, project: projectId });
  const valid = adding || rename || !!t;
  return (
    <form className="editor" onSubmit={submit}>
      {rename ? (
        <>
          <div className="pick">
            <Sprite player={p} small />
            <strong>{p.name}</strong>
          </div>
          <label>
            개별 프로젝트 계획 칸
            <div className="select">
              <select name="planSize" defaultValue={p.planSize}>
                <option value="5">5개 · 한 달에 한 칸</option>
                <option value="7">7개 · 2~3주에 한 칸</option>
              </select>
              <ChevronDown size={18} />
            </div>
          </label>
          <p className="form-tip">계획 칸 수를 바꿔도 등록한 프로젝트와 기록은 유지됩니다.</p>
        </>
      ) : !edit && teacher && !preset && players.length > 1 ? (
        <label>
          플레이어
          <div className="pick">
            <Sprite player={p} small />
            <div className="select">
              <select
                value={id}
                disabled={working}
                onChange={(e) => {
                  const q = players.find((item) => String(item.id) === e.currentTarget.value);
                  target(q, adding ? undefined : q?.projects[0]);
                }}
              >
                {players.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={18} />
            </div>
          </div>
        </label>
      ) : (
        <div className="pick">
          <Sprite player={p} small />
          <strong>{p.name}</strong>
        </div>
      )}
      {adding || edit ? (
        <>
          <label>
            프로젝트 이름
            <input
              required
              name="title"
              maxLength={50}
              placeholder={
                preset ? "프로젝트 " + preset.slot + " 이름을 입력하세요" : "예) 영어 학습 앱"
              }
              defaultValue={edit ? t?.title : ""}
            />
          </label>
          <div className="dates">
            <label>
              시작일
              <input
                name="start"
                type="date"
                required
                defaultValue={edit ? t?.start : (preset?.start ?? todayKR())}
                min="2000-01-01"
                max="2099-12-31"
              />
            </label>
            <label>
              마감일
              <input
                name="due"
                type="date"
                required
                defaultValue={edit ? t?.due : (preset?.due ?? dayOffset(todayKR(), 21))}
                min="2000-01-01"
                max="2099-12-31"
              />
            </label>
          </div>
        </>
      ) : !rename ? (
        <div className="field">
          <div className="box-line">
            프로젝트
            <button type="button" className="linkbtn" onClick={() => open({ kind: "new", id })}>
              <Plus size={15} />새 프로젝트
            </button>
          </div>
          {t ? (
            <div className="select">
              <select
                aria-label="프로젝트"
                value={projectId}
                onChange={(e) =>
                  target(
                    p,
                    p.projects.find((a) => a.id === e.target.value),
                  )
                }
              >
                {p.projects.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.title}
                  </option>
                ))}
              </select>
              <ChevronDown size={18} />
            </div>
          ) : (
            <p>새 프로젝트를 먼저 추가해 주세요.</p>
          )}
        </div>
      ) : null}
      {valid && !edit && !rename && (
        <>
          <div className="progress-input">
            <div className="box-line">
              <label htmlFor="rate">진행률</label>
              <Badge status={statusFor(+progress, review)} />
            </div>
            <div className="range">
              <input
                aria-label="진행률 슬라이더"
                type="range"
                min="0"
                max="100"
                step="1"
                value={progress || 0}
                onChange={(e) => setProgress(+e.target.value)}
              />
              <span>
                <input
                  id="rate"
                  type="number"
                  min="0"
                  max="100"
                  required
                  value={progress}
                  onChange={(e) =>
                    setProgress(
                      e.target.value === "" ? "" : Math.min(100, Math.max(0, +e.target.value)),
                    )
                  }
                />
                %
              </span>
            </div>
          </div>
          <label>
            작업 기록{adding && progress === 0 && !review && !link.trim() ? " (선택)" : ""}
            <textarea
              value={note}
              maxLength={1200}
              required={!adding || progress !== 0 || review || !!link.trim()}
              placeholder={
                adding && progress === 0
                  ? "일정만 등록하려면 비워 두세요."
                  : "이번에 작업한 내용과 다음 할 일을 남겨 보세요."
              }
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <label>
            결과물 링크 (선택)
            <div className="link-input">
              <Link2 size={18} />
              <input
                type="url"
                value={link}
                maxLength={1800}
                placeholder="https://"
                onChange={(e) => setLink(e.target.value)}
              />
            </div>
          </label>
          <label className="check">
            <input
              type="checkbox"
              disabled={progress === 100}
              checked={progress !== 100 && review}
              onChange={(e) => setReview(e.target.checked)}
            />
            피드백 요청하기
          </label>
        </>
      )}
      {!rename && (
        <p className="quest-sharing">
          프로젝트 이름과 일정, 진행률은 반 전체에 표시돼요. 작업 기록의 내용과 결과물 링크는 본인과
          강사만 볼 수 있어요.
        </p>
      )}
      {(warning || error) && (
        <div className="warning" role="alert">
          <AlertCircle size={16} />
          {warning || error}
        </div>
      )}
      <div className="buttons">
        <button type="button" className="secondary" disabled={working} onClick={back}>
          취소
        </button>
        <button className="primary yellow" type="submit" disabled={!valid || working}>
          <Check size={18} strokeWidth={3} />
          {working
            ? "저장 중…"
            : adding
              ? "프로젝트 추가"
              : panel.kind === "log"
                ? "기록 저장"
                : "변경 저장"}
        </button>
      </div>
    </form>
  );
}
