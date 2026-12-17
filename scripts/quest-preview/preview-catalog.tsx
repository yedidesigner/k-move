import { useMemo, useSyncExternalStore, useState } from "react";
import {
  mergeGlossary,
  mergeGuides,
  type ManagedTerm,
  type PublishedContentRow,
} from "../../src/lib/content-model";
import { getGlossaryDepth } from "../../src/data/glossary-depth";
import type { StudyGuide } from "../../src/data/study-materials";
import { TOPICS } from "../../src/data/design-sources";

const storageKey = "quest-step06:qa:glossary:v1";
function subscribe(refresh: () => void) {
  const sync = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) refresh();
  };
  window.addEventListener("storage", sync);
  window.addEventListener(storageKey, refresh);
  window.addEventListener("focus", refresh);
  return () => {
    window.removeEventListener("storage", sync);
    window.removeEventListener(storageKey, refresh);
    window.removeEventListener("focus", refresh);
  };
}
function snapshot() {
  try {
    return localStorage.getItem(storageKey) ?? "[]";
  } catch {
    return "[]";
  }
}
function parse(raw: string): PublishedContentRow[] {
  const result = JSON.parse(raw);
  if (
    !Array.isArray(result) ||
    !result.every(
      (r) =>
        (r?.kind === "glossary" || r?.kind === "guide") &&
        r.document &&
        typeof r.content_key === "string" &&
        typeof r.hidden === "boolean",
    )
  )
    throw Error("Bad publication");
  return result;
}
export function usePublishedContent() {
  const value = useSyncExternalStore(subscribe, snapshot);
  return useMemo(() => {
    try {
      const rows = parse(value);
      const glossary = mergeGlossary(rows);
      return { rows, glossary, guides: mergeGuides(rows, glossary), error: null };
    } catch {
      return { rows: [], glossary: [], guides: [], error: "테스트 자료를 읽을 수 없습니다." };
    }
  }, [value]);
}

export function PreviewEditor() {
  return (
    <>
      <PublicationEditor kind="guide" />
      <PublicationEditor kind="glossary" />
    </>
  );
}
function PublicationEditor({ kind }: { kind: "guide" | "glossary" }) {
  const isGuide = kind === "guide";
  const label = isGuide ? "학습자료" : "용어집";
  const noun = isGuide ? "학습자료" : "용어";
  const { rows, error } = usePublishedContent();
  const full = useMemo(() => rows.map((r) => ({ ...r, hidden: false })), [rows]);
  const terms = useMemo(() => mergeGlossary(full), [full]);
  const guides = useMemo(() => mergeGuides(full, terms), [full, terms]);
  const all = isGuide ? guides : terms;
  const [id, select] = useState(all[0]?.id ?? "");
  const [notice, setNotice] = useState("");

  const previous = rows.find((r) => r.kind === kind && r.content_key === id);
  if (error) return <p role="alert">{error}</p>;
  function save(document: Record<string, unknown>, hidden: boolean) {
    const key = id || "qa-" + crypto.randomUUID();
    try {
      const latest = parse(snapshot());
      if (
        latest.find((r) => r.kind === kind && r.content_key === key)?.published_at !==
        previous?.published_at
      ) {
        setNotice("다른 탭에서 변경됐어요. 내용을 확인한 후 다시 시도하세요.");
        return;
      }
      const next = [
        ...latest.filter((r) => r.kind !== kind || r.content_key !== key),
        {
          kind,
          content_key: key,
          document,
          hidden,
          published_at: new Date().toISOString(),
        },
      ];
      localStorage.setItem(storageKey, JSON.stringify(next));
      window.dispatchEvent(new Event(storageKey));
      select(key);
      setNotice(
        hidden
          ? "비공개로 저장했습니다. 기존 책과 포인트는 유지됩니다."
          : `테스트 ${label}에 공개했습니다.`,
      );
    } catch {
      setNotice("브라우저 저장소에 기록할 수 없습니다. 이전 공개 상태를 유지합니다.");
    }
  }
  return (
    <details className="qa-editor">
      <summary>강사 · {label} 수정 테스트</summary>
      <p>같은 브라우저에서 연 학생 체험에만 반영됩니다. 실제 LMS에는 저장되지 않습니다.</p>
      <label>
        편집할 {noun}
        <select
          value={id}
          onChange={(e) => {
            select(e.target.value);
            setNotice("");
          }}
        >
          <option value="">＋ 새 {noun}</option>
          {all.map((t) => (
            <option key={t.id} value={t.id}>
              {rows.some((r) => r.kind === kind && r.content_key === t.id && r.hidden)
                ? "[비공개] "
                : ""}
              {"title" in t ? t.title : t.english + " · " + t.korean}
            </option>
          ))}
        </select>
      </label>
      {isGuide ? (
        <GuideForm
          key={id + previous?.published_at}
          guide={guides.find((g) => g.id === id)}
          terms={terms}
          save={save}
          hidden={!!previous?.hidden}
        />
      ) : (
        <TermForm
          term={terms.find((t) => t.id === id)}
          key={id + previous?.published_at}
          save={save}
          hidden={!!previous?.hidden}
        />
      )}
      <p role="status">{notice}</p>
    </details>
  );
}
function TermForm({
  term,
  save,
  hidden,
}: {
  term: ManagedTerm | undefined;
  save: (doc: Record<string, string>, hidden: boolean) => void;
  hidden: boolean;
}) {
  const topic =
    term?.topic ||
    (term?.id.startsWith("vibe-") ? "vibe-coding" : getGlossaryDepth(term?.id ?? "")?.topic);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const doc = Object.fromEntries(
          Array.from(new FormData(form), ([k, v]) => [k, String(v).trim()]),
        );
        for (const item of form.querySelectorAll<HTMLInputElement>("[required]")) {
          if (!doc[item.name]) {
            item.focus();
            return;
          }
        }
        save(doc, (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "hide");
      }}
    >
      <label>
        영어 이름
        <input required maxLength={160} name="english" defaultValue={term?.english} />
      </label>
      <label>
        한국어 뜻<input required maxLength={160} name="korean" defaultValue={term?.korean} />
      </label>
      <label>
        발음
        <input maxLength={160} name="pronunciation" defaultValue={term?.pronunciation} />
      </label>
      <label>
        용어 분류
        <select name="topic" defaultValue={topic ?? ""}>
          <option value="">자동 분류</option>
          {TOPICS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        설명
        <textarea
          required
          rows={3}
          maxLength={3000}
          name="description"
          defaultValue={term?.description}
        />
      </label>
      <label>
        적용 예시
        <textarea required rows={2} maxLength={2000} name="example" defaultValue={term?.example} />
      </label>
      <button type="submit" value="show">
        {hidden ? "다시 공개" : "공개 저장"}
      </button>
      {term && !hidden && (
        <button type="submit" value="hide">
          비공개 전환
        </button>
      )}
    </form>
  );
}
function GuideForm({
  guide,
  terms,
  save,
  hidden,
}: {
  guide: StudyGuide | undefined;
  terms: ManagedTerm[];
  hidden: boolean;
  save: (doc: Record<string, unknown>, hidden: boolean) => void;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        const text = (name: string) => String(data.get(name) ?? "").trim();
        for (const field of form.querySelectorAll<HTMLInputElement>("[required]")) {
          if (!text(field.name)) {
            field.focus();
            return;
          }
        }
        const topic = text("topic");
        const document = {
          title: text("title"),
          summary: text("summary"),
          intro: text("intro"),
          topic,
          category: TOPICS.find((t) => t.id === topic)?.label,
          objectives: guide?.objectives.length ? guide.objectives : [text("summary")],
          sections: [
            {
              title: text("section"),
              body: text("body"),
              bullets: guide?.sections[0]?.bullets ?? [],
            },
            ...(guide?.sections.slice(1) ?? []),
          ],
          decision: {
            context: text("context"),
            choice: text("choice"),
            why: text("why"),
            alternatives: guide?.decision.alternatives ?? "",
            validation: guide?.decision.validation ?? "",
          },
          exercise: {
            brief: text("brief"),
            deliverable: text("deliverable"),
            criteria: guide?.exercise.criteria ?? [],
          },
          relatedTermIds: data.getAll("related").map(String),
        };
        save(document, (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "hide");
      }}
    >
      <label>
        학습자료 제목
        <input required name="title" maxLength={180} defaultValue={guide?.title} />
      </label>
      <label>
        학습자료 분류
        <select name="topic" defaultValue={guide?.topic ?? "foundations"}>
          {TOPICS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        핵심 요약
        <textarea required rows={2} maxLength={900} name="summary" defaultValue={guide?.summary} />
      </label>
      <label>
        학습자료 소개
        <textarea required rows={3} name="intro" defaultValue={guide?.intro} />
      </label>
      <label>
        첫 단락 제목
        <input name="section" required defaultValue={guide?.sections[0]?.title ?? "핵심 개념"} />
      </label>
      <label>
        첫 단락 본문
        <textarea required rows={3} name="body" defaultValue={guide?.sections[0]?.body} />
      </label>
      <label>
        설계 상황
        <textarea required rows={2} name="context" defaultValue={guide?.decision.context} />
      </label>
      <label>
        선택한 방법
        <input required name="choice" defaultValue={guide?.decision.choice} />
      </label>
      <label>
        선택 이유
        <input required name="why" defaultValue={guide?.decision.why} />
      </label>
      <label>
        실습 내용
        <input required name="brief" defaultValue={guide?.exercise.brief} />
      </label>
      <label>
        결과물
        <input required name="deliverable" defaultValue={guide?.exercise.deliverable} />
      </label>
      <label>
        연결 용어 선택
        <select
          multiple
          size={6}
          name="related"
          defaultValue={guide?.relatedTerms.map((t) => t.id) ?? []}
        >
          {terms.map((t) => (
            <option key={t.id} value={t.id}>
              {t.english} · {t.korean}
            </option>
          ))}
        </select>
      </label>
      <p>연결 용어는 여러 개를 선택할 수 있어요. 비공개 용어는 학생에게 표시되지 않습니다.</p>
      <button type="submit" value="show">
        {hidden ? "다시 공개" : "공개 저장"}
      </button>
      {guide && !hidden && (
        <button type="submit" value="hide">
          비공개 전환
        </button>
      )}
    </form>
  );
}
