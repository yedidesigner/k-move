import { useEffect, useMemo, useState } from "react";
import {
  createInitialAccountState,
  defaultGameSettings,
  previewGameSettingsImpact,
  type GameSettingsConfig,
  type QuestAccountState,
  type RaisePolicy,
} from "@/quest/lib/engine";
import {
  applyGameSettingsApi,
  fetchGameSettingsHistory,
  previewGameSettingsApi,
  type SettingsAuditRecord,
} from "@/quest/lib/v1-api";
import { isPreviewDemoActive } from "@/lib/preview-demo";

export function GameSettingsPanel({
  sampleAccounts = [],
}: {
  sampleAccounts?: QuestAccountState[];
}) {
  const effectiveSampleAccounts = useMemo<QuestAccountState[]>(() => {
    if (sampleAccounts.length > 0 || !isPreviewDemoActive()) return sampleAccounts;
    return [
      {
        ...createInitialAccountState("demo-qa7-150", "체험학생(150권)"),
        booksCount: 150,
        unlockedSpaces: ["space_120"],
      },
      {
        ...createInitialAccountState("demo-qa7-250", "체험학생(250권)"),
        booksCount: 250,
        unlockedSpaces: ["space_120"],
      },
      {
        ...createInitialAccountState("demo-qa7-350", "체험학생(350권)"),
        booksCount: 350,
        unlockedSpaces: ["space_120", "space_300"],
      },
    ];
  }, [sampleAccounts]);
  const initial = useMemo(() => ({version: 1, config: defaultGameSettings()}), []);
  const [version, setVersion] = useState(initial.version);
  const [currentConfig, setCurrentConfig] = useState<GameSettingsConfig>(initial.config);
  const [draft, setDraft] = useState<GameSettingsConfig>(initial.config);
  const [scopeKey, setScopeKey] = useState<"global" | "kmove-default">("global");
  const [raisePolicy, setRaisePolicy] = useState<RaisePolicy>("existing_included");
  const [previewResult, setPreviewResult] = useState<ReturnType<
    typeof previewGameSettingsImpact
  > | null>(null);
  const [history, setHistory] = useState<SettingsAuditRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const [ready, setReady] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    setReady(false);
    setMessage("");
    void fetchGameSettingsHistory().then(snapshot => {
      if (!active) return;
      setVersion(snapshot.version);
      setDraft(snapshot.config);
      setCurrentConfig(snapshot.config);
      setHistory(snapshot.history);
      setPreviewResult(null);
      setReady(true);
    }).catch(() => {
      if (active) setMessage("최신 설정을 확인하지 못했습니다. 다시 불러와 주세요.");
    });
    return () => { active = false; };
  }, [reload]);

  const currentCapacity = currentConfig.bookshelf_cols * currentConfig.bookshelf_rows;
  const draftCapacity = draft.bookshelf_cols * draft.bookshelf_rows;
  const capacityMismatch = draftCapacity !== currentCapacity;

  const diffRows = useMemo(() => {
    const rows: { label: string; before: string; after: string }[] = [];
    const add = (label: string, before: string | number | boolean, after: string | number | boolean) => {
      if (String(before) !== String(after)) {
        rows.push({ label, before: String(before), after: String(after) });
      }
    };
    add("자료(RESOURCES) 열람 시간(초)", currentConfig.resource_read_seconds, draft.resource_read_seconds);
    add("용어집(GLOSSARY) 열람 시간(초)", currentConfig.glossary_read_seconds, draft.glossary_read_seconds);
    add("자료 포인트(P)", currentConfig.resource_points, draft.resource_points);
    add("용어집 포인트(P)", currentConfig.glossary_points, draft.glossary_points);
    add("과제 최초 제출 포인트(P)", currentConfig.assignment_points, draft.assignment_points);
    add(
      "선택형 최초 제출 보너스(100P)",
      currentConfig.assignment_first_bonus_enabled ? "켜짐" : "꺼짐",
      draft.assignment_first_bonus_enabled ? "켜짐" : "꺼짐",
    );
    add(
      "책장 규격(정원)",
      `${currentConfig.bookshelf_cols}×${currentConfig.bookshelf_rows} (${currentCapacity}권)`,
      `${draft.bookshelf_cols}×${draft.bookshelf_rows} (${draftCapacity}권)`,
    );
    add("수료 후 원문 열람 기간(일)", currentConfig.graduation_grace_days, draft.graduation_grace_days);
    draft.future_spaces.forEach((space, idx) => {
      const prev = currentConfig.future_spaces[idx];
      if (!prev) return;
      add(
        `${space.label} 활성화`,
        prev.enabled ? "켜짐" : "꺼짐",
        space.enabled ? "켜짐" : "꺼짐",
      );
      add(`${space.label} 기준 권수`, prev.threshold, space.threshold);
    });
    draft.portfolio_milestones.forEach((m, idx) => {
      const prev = currentConfig.portfolio_milestones[idx];
      if (!prev) return;
      add(`포트폴리오 ${m.percent}% 포인트`, prev.points, m.points);
      if (m.percent === 100) {
        add(
          "포트폴리오 100% 강사 확인 필수",
          prev.require_teacher_confirm ? "켜짐" : "꺼짐",
          m.require_teacher_confirm ? "켜짐" : "꺼짐",
        );
      }
    });
    return rows;
  }, [currentConfig, draft, currentCapacity, draftCapacity]);

  async function handlePreview() {
    setBusy(true);
    setMessage("");
    try {
      const result = await previewGameSettingsApi(
        currentConfig,
        draft,
        raisePolicy,
        effectiveSampleAccounts,
        scopeKey,
      );
      setPreviewResult(result);
    } catch {
      setPreviewResult(null);
      setMessage("변경 대상 확인에 실패했습니다. 연결을 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function handleApply() {
    if (!previewResult) return;
    setBusy(true);
    setMessage("");
    try {
      const applied = await applyGameSettingsApi({
        scopeKey,
        current: currentConfig,
        next: draft,
        raisePolicy,
        expectedVersion: version,
        sampleAccounts: effectiveSampleAccounts,
      });
      setVersion(applied.version);
      setCurrentConfig(applied.config);
      setPreviewResult(null);
      setHistory((prev) => [applied.record, ...prev]);
      setMessage(
        `GAME SETTINGS v${applied.version}이 적용되었습니다. (기득권 보존 · 즉시 소급 개방 ${applied.record.impact.appliedImmediateGrants}건)`,
      );
    } catch {
      setPreviewResult(null);
      setReady(false);
      setMessage("저장 결과를 확인할 수 없습니다. 최신 설정을 다시 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return (
    <section aria-label="GAME SETTINGS 운영 설정">
      <p role="status">{message || "최신 설정을 확인하고 있습니다."}</p>
      {message && <button type="button" onClick={() => setReload(v => v+1)}>다시 불러오기</button>}
    </section>
  );

  return (
    <section
      aria-label="GAME SETTINGS 운영 설정"
      className="space-y-5 border border-neutral-300 bg-white p-5"
    >
      <fieldset disabled={busy} className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">GAME SETTINGS (PROJECT QUEST 보상·공간 기준)</h2>
          <p className="mt-1 text-xs leading-5 text-neutral-600">
            현재값과 변경값을 비교하고 영향 인원을 미리 본 뒤 적용합니다. 기준을 높여도 이미 획득한
            책·포인트·가구·공간은 절대 회수되지 않습니다.
          </p>
        </div>
        <button
          type="button"
          className="min-h-9 border border-neutral-300 px-3 text-xs"
          onClick={() => {
            setDraft(defaultGameSettings());
            setPreviewResult(null);
          }}
        >
          초기값으로 되돌리기
        </button>
      </div>

      {/* 1. Tunable Controls */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <label className="grid gap-1 text-xs font-medium">
          자료(RESOURCES) 열람 시간 (초)
          <input
            type="number"
            min={10}
            max={600}
            value={draft.resource_read_seconds}
            onChange={(e) => {
              setDraft({ ...draft, resource_read_seconds: Math.max(10, Number(e.target.value) || 60) });
              setPreviewResult(null);
            }}
            className="min-h-10 border border-neutral-300 px-3 text-sm"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          용어집(GLOSSARY) 열람 시간 (초 · 권장 20~30)
          <input
            type="number"
            min={5}
            max={300}
            value={draft.glossary_read_seconds}
            onChange={(e) => {
              setDraft({ ...draft, glossary_read_seconds: Math.max(5, Number(e.target.value) || 25) });
              setPreviewResult(null);
            }}
            className="min-h-10 border border-neutral-300 px-3 text-sm"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          자료 완료 포인트 (P)
          <input
            type="number"
            min={0}
            value={draft.resource_points}
            onChange={(e) => {
              setDraft({ ...draft, resource_points: Math.max(0, Number(e.target.value) || 0) });
              setPreviewResult(null);
            }}
            className="min-h-10 border border-neutral-300 px-3 text-sm"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          용어집 완료 포인트 (P)
          <input
            type="number"
            min={0}
            value={draft.glossary_points}
            onChange={(e) => {
              setDraft({ ...draft, glossary_points: Math.max(0, Number(e.target.value) || 0) });
              setPreviewResult(null);
            }}
            className="min-h-10 border border-neutral-300 px-3 text-sm"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          과제 최초 유효 제출 포인트 (P)
          <input
            type="number"
            min={0}
            value={draft.assignment_points}
            onChange={(e) => {
              setDraft({ ...draft, assignment_points: Math.max(0, Number(e.target.value) || 0) });
              setPreviewResult(null);
            }}
            className="min-h-10 border border-neutral-300 px-3 text-sm"
          />
        </label>
        <label className="flex items-center gap-2 pt-5 text-xs font-medium">
          <input
            type="checkbox"
            checked={draft.assignment_first_bonus_enabled}
            onChange={(e) => {
              setDraft({ ...draft, assignment_first_bonus_enabled: e.target.checked });
              setPreviewResult(null);
            }}
          />
          선택형 최초 제출 보너스 (100P) 활성화
        </label>
      </div>

      {/* Portfolio milestones & Bookshelf grid */}
      <div className="grid gap-4 border-t border-neutral-200 pt-4 md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">개인 포트폴리오 구간 보상</h3>
          <div className="grid grid-cols-2 gap-2">
            {draft.portfolio_milestones.map((m, idx) => (
              <label key={m.percent} className="grid gap-1 text-xs">
                {m.percent}% 구간 (P)
                <input
                  type="number"
                  min={0}
                  value={m.points}
                  onChange={(e) => {
                    const nextMs = draft.portfolio_milestones.map((item, i) =>
                      i === idx ? { ...item, points: Math.max(0, Number(e.target.value) || 0) } : item,
                    );
                    setDraft({ ...draft, portfolio_milestones: nextMs });
                    setPreviewResult(null);
                  }}
                  className="min-h-9 border border-neutral-300 px-2 text-sm"
                />
              </label>
            ))}
          </div>
          <label className="flex items-center gap-2 pt-1 text-xs">
            <input
              type="checkbox"
              checked={Boolean(draft.portfolio_milestones.find((m) => m.percent === 100)?.require_teacher_confirm)}
              onChange={(e) => {
                const nextMs = draft.portfolio_milestones.map((m) =>
                  m.percent === 100 ? { ...m, require_teacher_confirm: e.target.checked } : m,
                );
                setDraft({ ...draft, portfolio_milestones: nextMs });
                setPreviewResult(null);
              }}
            />
            100% 최종 구간만 강사 확인 후 지급
          </label>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">책장 규격 & 수료 후 열람 기간</h3>
          <div className="grid grid-cols-3 gap-2">
            <label className="grid gap-1 text-xs">
              가로 칸수
              <input
                type="number"
                min={3}
                max={10}
                value={draft.bookshelf_cols}
                onChange={(e) => {
                  setDraft({ ...draft, bookshelf_cols: Math.max(3, Number(e.target.value) || 6) });
                  setPreviewResult(null);
                }}
                className="min-h-9 border border-neutral-300 px-2 text-sm"
              />
            </label>
            <label className="grid gap-1 text-xs">
              단 수
              <input
                type="number"
                min={2}
                max={8}
                value={draft.bookshelf_rows}
                onChange={(e) => {
                  setDraft({ ...draft, bookshelf_rows: Math.max(2, Number(e.target.value) || 5) });
                  setPreviewResult(null);
                }}
                className="min-h-9 border border-neutral-300 px-2 text-sm"
              />
            </label>
            <label className="grid gap-1 text-xs">
              수료 후 열람(일)
              <input
                type="number"
                min={0}
                max={365}
                value={draft.graduation_grace_days}
                onChange={(e) => {
                  setDraft({ ...draft, graduation_grace_days: Math.max(0, Number(e.target.value) || 90) });
                  setPreviewResult(null);
                }}
                className="min-h-9 border border-neutral-300 px-2 text-sm"
              />
            </label>
          </div>
          {capacityMismatch && (
            <p role="alert" className="border border-amber-400 bg-amber-50 p-2 text-xs text-amber-950">
              경고: 책장 정원이 {currentCapacity}권에서 {draftCapacity}권으로 변경됩니다. 기존 책장의
              도서 배치 기준과 불일치가 발생할 수 있습니다.
            </p>
          )}
        </div>
      </div>

      {/* Future spaces (120 / 300 / 600) */}
      <div className="space-y-2 border-t border-neutral-200 pt-4">
        <h3 className="text-sm font-semibold">후속 공간 확장 기준 (120 / 300 / 600권)</h3>
        <div className="grid gap-3 md:grid-cols-3">
          {draft.future_spaces.map((space, idx) => (
            <div key={space.id} className="space-y-2 border border-neutral-200 p-3 text-xs">
              <label className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={space.enabled}
                  onChange={(e) => {
                    const nextSpaces = draft.future_spaces.map((s, i) =>
                      i === idx ? { ...s, enabled: e.target.checked } : s,
                    );
                    setDraft({ ...draft, future_spaces: nextSpaces });
                    setPreviewResult(null);
                  }}
                />
                {space.label}
              </label>
              <label className="grid gap-1">
                기준 권수
                <input
                  type="number"
                  min={61}
                  max={2000}
                  aria-label={`${space.label} 기준 권수`}
                  value={space.threshold}
                  onChange={(e) => {
                    const nextSpaces = draft.future_spaces.map((s, i) =>
                      i === idx
                        ? { ...s, threshold: Math.max(61, Number(e.target.value) || s.threshold) }
                        : s,
                    );
                    setDraft({ ...draft, future_spaces: nextSpaces });
                    setPreviewResult(null);
                  }}
                  className="min-h-9 border border-neutral-300 px-2 text-sm"
                />
              </label>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Target Scope & Grandfathering Raise Policy */}
      <div className="grid gap-4 border-t border-neutral-200 pt-4 md:grid-cols-2">
        <label className="grid gap-1 text-xs font-semibold">
          적용 대상 선택
          <select
            aria-label="GAME SETTINGS 적용 대상"
            value={scopeKey}
            onChange={(e) => {
              setScopeKey(e.target.value as "global" | "kmove-default");
              setPreviewResult(null);
            }}
            className="min-h-10 border border-neutral-300 bg-white px-3 text-sm font-normal"
          >
            <option value="global">전체 과정 (기본값)</option>
            <option value="kmove-default" disabled>K-MOVE 한 반만 적용 (반별 분리 검증 전)</option>
          </select>
        </label>
        <div className="space-y-1 text-xs">
          <span className="font-semibold">기준 상향 시 미달성 기존 학생 적용 방식</span>
          <div className="flex flex-wrap gap-3 pt-1">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="radio"
                name="raise-policy"
                checked={raisePolicy === "existing_included"}
                onChange={() => {
                  setRaisePolicy("existing_included");
                  setPreviewResult(null);
                }}
              />
              기존 학생 포함
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="radio"
                name="raise-policy"
                checked={raisePolicy === "new_only"}
                onChange={() => {
                  setRaisePolicy("new_only");
                  setPreviewResult(null);
                }}
              />
              신규 학생부터 적용
            </label>
          </div>
          <p className="text-neutral-500">
            이미 조건을 달성해 획득한 책·포인트·가구·공간은 어떤 옵션을 선택해도 자동 회수되지 않습니다.
          </p>
        </div>
      </div>

      {/* 3. Current vs Next Diff */}
      <div className="border-t border-neutral-200 pt-4">
        <h3 className="text-sm font-semibold">현재값 vs 변경값 비교 ({diffRows.length}건 변경)</h3>
        {diffRows.length === 0 ? (
          <p className="mt-2 text-xs text-neutral-500">변경된 항목이 없습니다.</p>
        ) : (
          <ul className="mt-2 divide-y divide-neutral-200 border border-neutral-200 text-xs">
            {diffRows.map((row) => (
              <li key={row.label} className="flex flex-wrap justify-between gap-2 px-3 py-2">
                <span className="font-medium">{row.label}</span>
                <span>
                  {row.before} → <strong>{row.after}</strong>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 4. Dry-run Impact Preview & Apply */}
      <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-4">
        <button
          type="button"
          disabled={busy || diffRows.length === 0}
          onClick={() => void handlePreview()}
          className="min-h-10 border border-neutral-900 px-4 text-xs font-semibold disabled:opacity-40"
        >
          영향 인원 미리 보기 (실제 지급 없음)
        </button>
        <button
          type="button"
          disabled={busy || !previewResult}
          onClick={() => void handleApply()}
          className="min-h-10 bg-black px-4 text-xs font-semibold text-white disabled:opacity-40"
        >
          변경사항 적용
        </button>
      </div>

      {previewResult && (
        <div role="status" className="space-y-1 border border-blue-300 bg-blue-50 p-3 text-xs text-blue-950">
          <p className="font-semibold">영향 인원 미리 보기 결과 (드라이런 · 실제 변경 없음)</p>
          <p>기준 완화로 즉시 1회 개방 대상: {previewResult.relaxedGrantCount}명</p>
          <p>기득권 유지(이미 달성자 보호): {previewResult.grandfatheredKeptCount}명</p>
          <p>
            기준 상향 미달성 학생({previewResult.raisedUnmetCount}명):{" "}
            {previewResult.raisePolicy === "existing_included"
              ? "상향 기준이 적용됩니다."
              : "기존 목표 기준이 유지되며 신규 학생부터 상향 기준이 적용됩니다."}
          </p>
        </div>
      )}

      {message && (
        <p role="status" className="border border-emerald-400 bg-emerald-50 p-3 text-xs font-medium text-emerald-950">
          {message}
        </p>
      )}

      </fieldset>
      {/* 5. Audit History */}
      {history.length > 0 && (
        <div className="border-t border-neutral-200 pt-4">
          <h3 className="text-sm font-semibold">GAME SETTINGS 변경 이력</h3>
          <ul className="mt-2 divide-y divide-neutral-200 text-xs">
            {history.slice(0, 8).map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>
                  v{item.version} ·{" "}
                  {item.raisePolicy === "existing_included" ? "기존 학생 포함" : "신규 학생부터"} ·
                  즉시 개방 {item.impact.appliedImmediateGrants}건
                </span>
                <time className="text-neutral-500">{item.changedAt.slice(0, 16).replace("T", " ")}</time>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
