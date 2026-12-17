import { useMemo, useSyncExternalStore, useState } from "react";
import {
  mergeGlossary,
  mergeGuides,
  type ManagedTerm,
  type PublishedContentRow,
} from "../../src/lib/content-model";
import { getGlossaryDepth } from "../../src/data/glossary-depth";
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
      return { rows: [], glossary: [], guides: [], error: "테스트 용어집을 읽을 수 없습니다." };
    }
  }, [value]);
}

export function PreviewEditor() {
  const { rows, error } = usePublishedContent();
  const all = useMemo(() => mergeGlossary(rows.map((r) => ({ ...r, hidden: false }))), [rows]);
  const [id, select] = useState(all[0]?.id ?? "");
  const [notice, setNotice] = useState("");
  const current = all.find((t) => t.id === id);
  const previous = rows.find((r) => r.kind === "glossary" && r.content_key === id);
  if (error) return <p role="alert">{error}</p>;
  function save(document: Record<string, string>, hidden: boolean) {
    const key = id || "qa-" + crypto.randomUUID();
    try {
      const latest = parse(snapshot());
      if (
        latest.find((r) => r.kind === "glossary" && r.content_key === key)?.published_at !==
        previous?.published_at
      ) {
        setNotice("다른 탭에서 변경됐어요. 내용을 확인한 후 다시 시도하세요.");
        return;
      }
      const next = [
        ...latest.filter((r) => r.kind !== "glossary" || r.content_key !== key),
        {
          kind: "glossary",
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
          : "테스트 용어집에 공개했습니다.",
      );
    } catch {
      setNotice("브라우저 저장소에 기록할 수 없습니다. 이전 공개 상태를 유지합니다.");
    }
  }
  return (
    <details className="qa-editor">
      <summary>강사 · 용어집 수정 테스트</summary>
      <p>같은 브라우저에서 연 학생 체험에만 반영됩니다. 실제 LMS에는 저장되지 않습니다.</p>
      <label>
        편집할 용어
        <select
          value={id}
          onChange={(e) => {
            select(e.target.value);
            setNotice("");
          }}
        >
          <option value="">＋ 새 용어</option>
          {all.map((t) => (
            <option key={t.id} value={t.id}>
              {rows.some((r) => r.kind === "glossary" && r.content_key === t.id && r.hidden)
                ? "[비공개] "
                : ""}
              {t.english} · {t.korean}
            </option>
          ))}
        </select>
      </label>
      <TermForm
        term={current}
        key={id + previous?.published_at}
        save={save}
        hidden={!!previous?.hidden}
      />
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
