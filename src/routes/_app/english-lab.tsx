import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { PageTitle } from "@/components/lms";

const apps = {
  arcade: ["Grammar Arcade Lab", "조각을 눌러 영어 문장 만들기"],
  mew: ["mew · 매일 조금씩 영어 회화", "상대의 말에 어울리는 답 고르기"],
  giu: ["GIU English Studio", "빈칸을 채우며 문법 익히기"],
} as const;
type App = keyof typeof apps;
type Lesson = {
  id: string;
  app: App;
  title: string;
  prompt: string;
  options: string[];
  explanation: string;
  answer: string;
};
type Progress = { lesson_id: string; correct: boolean };
export const Route = createFileRoute("/_app/english-lab")({
  validateSearch: (s): { app?: App } => ({
    app: s.app === "arcade" || s.app === "mew" || s.app === "giu" ? s.app : undefined,
  }),
  head: () => ({ meta: [{ title: "영어 학습실 | K-MOVE" }] }),
  component: EnglishPage,
});
function EnglishPage() {
  const { user } = useAuth();
  const { app } = Route.useSearch();
  return user && <Workspace key={user.id} userId={user.id} app={app} />;
}
const control =
  "rounded-md border border-border px-4 py-2 text-sm hover:bg-muted focus-visible:outline-2 disabled:opacity-50";
function Workspace({ userId, app }: { userId: string; app?: App }) {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [state, setState] = useState("loading");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      setState("loading");
      const db = getSupabase();
      const [catalog, history] = await Promise.all([
        db.from("kmove_english_lessons").select("*").order("id"),
        db.from("kmove_english_progress").select("lesson_id,correct").eq("user_id", userId),
      ]);
      if (!active) return;
      if (catalog.error || history.error) {
        setState("error");
        return;
      }
      setLessons(catalog.data as Lesson[]);
      setProgress(history.data);
      setState("ready");
    }
    load().catch(() => {
      if (active) setState("error");
    });
    return () => {
      active = false;
    };
  }, [userId, retry]);
  if (state === "loading") return <p role="status">내 학습 기록을 불러오는 중…</p>;
  if (state === "error")
    return (
      <p role="alert">
        학습 기록을 불러오지 못했습니다.{" "}
        <button className={control} onClick={() => setRetry(retry + 1)}>
          다시 불러오기
        </button>
      </p>
    );
  if (!lessons.length) return <p>현재 수강 중인 K-MOVE 학생 전용 학습실입니다.</p>;
  const completed = new Set(progress.filter((p) => p.correct).map((p) => p.lesson_id));
  if (!app)
    return (
      <>
        <PageTitle
          title="영어 학습실"
          description="연습을 선택하세요. 학습 결과는 내 LMS 계정에 저장됩니다."
        />
        <div className="mt-8 divide-y border-y">
          {(Object.keys(apps) as App[]).map((key) => (
            <Link
              key={key}
              to="/english-lab"
              search={{ app: key }}
              className="block py-5 hover:bg-muted"
            >
              <strong>{apps[key][0]}</strong>
              <p className="mt-1 text-sm text-muted-foreground">
                {apps[key][1]} · 완료{" "}
                {lessons.filter((l) => l.app === key && completed.has(l.id)).length}/
                {lessons.filter((l) => l.app === key).length}
              </p>
            </Link>
          ))}
        </div>
      </>
    );
  return (
    <section className="max-w-2xl">
      <Link to="/english-lab" search={{}} className="text-sm underline">
        영어 학습실로
      </Link>
      <div className="my-6">
        <PageTitle title={apps[app][0]} description={apps[app][1]} />
      </div>
      <Practice
        key={app}
        lessons={lessons.filter((l) => l.app === app)}
        completed={completed}
        progress={progress}
        record={(p) =>
          setProgress((previous) =>
            previous.some((row) => row.lesson_id === p.lesson_id && row.correct === p.correct)
              ? previous
              : [...previous, p],
          )
        }
      />
    </section>
  );
}
function Practice({
  lessons,
  completed,
  progress,
  record,
}: {
  lessons: Lesson[];
  completed: Set<string>;
  progress: Progress[];
  record: (p: Progress) => void;
}) {
  const [id, setId] = useState(() => (lessons.find((l) => !completed.has(l.id)) ?? lessons[0]).id);
  const lesson = lessons.find((l) => l.id === id)!;
  return (
    <>
      <nav aria-label="연습 목록" className="mb-7 grid gap-2 sm:grid-cols-2">
        {lessons.map((l) => (
          <button
            className={
              control + " text-left " + (id === l.id ? "border-foreground font-semibold" : "")
            }
            aria-current={id === l.id ? "step" : undefined}
            key={l.id}
            onClick={() => setId(l.id)}
          >
            {l.title}{" "}
            <small>
              {completed.has(l.id)
                ? "완료"
                : progress.some((p) => p.lesson_id === l.id)
                  ? "복습"
                  : "미완료"}
            </small>
          </button>
        ))}
      </nav>
      <Exercise key={id} lesson={lesson} record={record} />
    </>
  );
}
function Exercise({ lesson, record }: { lesson: Lesson; record: (p: Progress) => void }) {
  const [answer, setAnswer] = useState("");
  const [parts, setParts] = useState<string[]>([]);
  const [result, setResult] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const value = lesson.app === "arcade" ? parts.join(" ") : answer.trim();
  async function submit() {
    setBusy(true);
    setError(false);
    try {
      const response = await getSupabase().rpc("kmove_submit_english", {
        p_lesson: lesson.id,
        p_answer: value,
      });
      if (response.error || typeof response.data !== "boolean") throw new Error();
      record({ lesson_id: lesson.id, correct: response.data });
      setResult(response.data);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="space-y-5 rounded-lg border p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (value && !busy) void submit();
      }}
    >
      <h2 className="font-semibold">{lesson.title}</h2>
      <p>{lesson.prompt}</p>
      <fieldset disabled={busy} className="space-y-3">
        <legend className="sr-only">내 답</legend>
        {lesson.app === "arcade" ? (
          <>
            <p className="min-h-12 rounded-md bg-muted p-3" aria-live="polite">
              {value || "단어 조각을 순서대로 누르세요."}
            </p>
            <div className="flex flex-wrap gap-2">
              {lesson.options.map((word) => (
                <button
                  type="button"
                  className={control}
                  disabled={parts.includes(word)}
                  key={word}
                  onClick={() => {
                    setResult(null);
                    setParts([...parts, word]);
                  }}
                >
                  {word}
                </button>
              ))}
              <button
                type="button"
                className={control}
                disabled={!parts.length}
                onClick={() => {
                  setParts(parts.slice(0, -1));
                  setResult(null);
                }}
              >
                한 칸 지우기
              </button>
            </div>
          </>
        ) : lesson.app === "mew" ? (
          lesson.options.map((option) => (
            <label key={option} className="flex items-center gap-3 rounded-md border p-3">
              <input
                type="radio"
                name="reply"
                checked={option === answer}
                onChange={() => {
                  setAnswer(option);
                  setResult(null);
                }}
              />
              {option}
            </label>
          ))
        ) : (
          <label className="block text-sm">
            내 답
            <input
              autoComplete="off"
              className="mt-2 block w-full rounded-md border p-3"
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value);
                setResult(null);
              }}
            />
          </label>
        )}
      </fieldset>
      <button
        className="rounded-md bg-foreground px-5 py-2 text-background disabled:opacity-50"
        disabled={!value || busy}
      >
        {busy ? "저장 중…" : "답 확인"}
      </button>
      {result !== null && (
        <div role="status" className="space-y-1 border-t pt-4">
          <strong>{result ? "정답 · 완료 기록 저장됨" : "복습 기록 저장됨"}</strong>
          <p>{lesson.explanation}</p>
          {!result && <p lang="en">{lesson.answer}</p>}
        </div>
      )}
      {error && <p role="alert">저장하지 못했습니다. 답 확인을 다시 눌러 주세요.</p>}
    </form>
  );
}
