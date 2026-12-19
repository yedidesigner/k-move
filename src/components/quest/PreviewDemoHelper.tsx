import { useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { Beaker, ChevronDown, ChevronUp, RotateCcw } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useQuestV1 } from "@/quest/lib/quest-provider";
import {
  demoHelperAddBooks,
  demoHelperAddPoints,
  demoHelperBoostReading,
  demoHelperJumpBooks,
  demoHelperSetPetLevel,
  demoHelperToggleFullFloor,
  isPreviewDemoActive,
  PREVIEW_DEMO_ACCOUNTS,
  resetAllPreviewDemoData,
  type PreviewDemoPersona,
} from "@/lib/preview-demo";
import { PET_LEVEL_LABELS, type PetLevel } from "@/quest/lib/v2-assets";

/**
 * Floating Preview-Only Test Helper Panel.
 * Strictly hidden whenever Supabase env vars are configured (production LMS).
 */
export function PreviewDemoHelper() {
  const { isPreviewDemo, previewDemoPersona, enterPreviewDemo } = useAuth();
  const quest = useQuestV1();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState("");

  if (!isPreviewDemo || !isPreviewDemoActive() || !quest) return null;

  const ownerId = quest.account.ownerId;
  const displayName = quest.account.displayName;
  const isFloorFull = quest.account.layouts.my_room.placements.length >= 60;

  async function runAction(label: string, fn: () => void) {
    fn();
    await quest!.refresh();
    setFeedback(label);
  }

  function boostCurrentGuide() {
    const params = new URLSearchParams(location.searchStr);
    const guideId = params.get("guide");
    if (!guideId) {
      setFeedback("학습자료(/materials)에서 문서를 연 뒤 눌러 주세요.");
      return;
    }
    void runAction(`현재 자료(${guideId}) 열람 60초 충족 완료! 이제 따라 쓰기를 눌러 보세요.`, () => {
      demoHelperBoostReading(ownerId, displayName, "guide", guideId);
    });
  }

  return (
    <aside
      aria-label="프리뷰 전용 테스트 도우미"
      className="fixed bottom-20 right-3 z-50 w-[min(92vw,320px)] border-2 border-neutral-900 bg-white text-xs text-neutral-900 shadow-lg md:bottom-4"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 bg-neutral-900 px-3 py-2 font-semibold text-white"
      >
        <span className="inline-flex items-center gap-1.5">
          <Beaker className="size-3.5" aria-hidden />
          프리뷰 테스트 도우미
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-normal text-neutral-300">
          {quest.account.booksCount}권 · {quest.account.pointsBalance}P
          {open ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
        </span>
      </button>

      {open && (
        <div className="space-y-3 p-3">
          {quest.preview ? (
            <p className="border border-amber-400 bg-amber-50 p-2 text-[11px] text-amber-950">
              강사 학생용 미리보기(샌드박스) 중입니다. 도우미 액션은 실제 학생 모드에서 테스트하세요.
            </p>
          ) : (
            <>
              <div className="space-y-1.5">
                <p className="font-semibold text-neutral-700">책장 · 서재 · 부엉이 빠른 검증</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void runAction("도서 +10권 추가 완료!", () =>
                        demoHelperAddBooks(ownerId, displayName, 10),
                      )
                    }
                    className="min-h-8 border border-neutral-300 bg-neutral-50 px-2 font-medium hover:bg-neutral-100"
                  >
                    +10권
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction("도서 +1권 획득 완료!", () =>
                        demoHelperAddBooks(ownerId, displayName, 1),
                      )
                    }
                    className="min-h-8 border border-neutral-300 bg-neutral-50 px-2 font-medium hover:bg-neutral-100"
                  >
                    +1권 즉시 획득
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction("29권으로 점프! +1권 누르면 30권(2번째 책장)이 열려요.", () =>
                        demoHelperJumpBooks(ownerId, displayName, 29),
                      )
                    }
                    className="min-h-8 border border-neutral-300 bg-neutral-50 px-2 font-medium hover:bg-neutral-100"
                  >
                    29권 점프
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction("59권으로 점프! +1권 누르면 60권(서재·키트·부엉이)이 열려요.", () =>
                        demoHelperJumpBooks(ownerId, displayName, 59),
                      )
                    }
                    className="min-h-8 border border-neutral-300 bg-neutral-50 px-2 font-medium hover:bg-neutral-100"
                  >
                    59권 점프
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void runAction("포인트 +500P 지급 완료!", () =>
                        demoHelperAddPoints(ownerId, displayName, 500),
                      )
                    }
                    className="min-h-8 border border-amber-500 bg-amber-50 px-2 font-semibold text-amber-950 hover:bg-amber-100"
                  >
                    포인트 +500P
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        isFloorFull
                          ? "작업실 바닥을 비웠어요."
                          : "바닥을 가득 채웠어요 (29→30권 서가 넘기기 확인용).",
                        () => demoHelperToggleFullFloor(ownerId, displayName),
                      )
                    }
                    className="min-h-8 border border-neutral-300 bg-neutral-50 px-2 font-medium hover:bg-neutral-100"
                  >
                    {isFloorFull ? "바닥 비우기" : "바닥 가득 채우기"}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={boostCurrentGuide}
                  className="min-h-8 w-full border border-indigo-300 bg-indigo-50 px-2 font-medium text-indigo-950 hover:bg-indigo-100"
                >
                  현재 열린 자료 열람 60초 채우기
                </button>
              </div>
              <div className="space-y-1.5 border-t border-neutral-200 pt-2.5">
                <p className="font-semibold text-neutral-700">
                  반려동물 성장 단계 미리 보기 ({PET_LEVEL_LABELS[quest.account.petLevel]})
                </p>
                <div className="grid grid-cols-3 gap-1">
                  {([1, 2, 3] as PetLevel[]).map((lvl) => {
                    const active = quest.account.petLevel === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          void runAction(
                            `반려동물 표시 단계를 ${PET_LEVEL_LABELS[lvl]}(으)로 전환했어요.`,
                            () => demoHelperSetPetLevel(ownerId, displayName, lvl),
                          )
                        }
                        className={`min-h-8 border px-1.5 text-[11px] font-semibold ${
                          active
                            ? "border-neutral-900 bg-neutral-900 text-white"
                            : "border-neutral-300 bg-white hover:bg-neutral-100"
                        }`}
                      >
                        {PET_LEVEL_LABELS[lvl]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <div className="space-y-1.5 border-t border-neutral-200 pt-2.5">
            <p className="font-semibold text-neutral-700">체험 계정 전환</p>
            <div className="grid grid-cols-3 gap-1">
              {(["kmove_student", "multi_student", "instructor"] as PreviewDemoPersona[]).map(
                (key) => {
                  const active = previewDemoPersona === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        enterPreviewDemo(key);
                        setFeedback(`${PREVIEW_DEMO_ACCOUNTS[key].badge} 계정으로 전환했어요.`);
                      }}
                      className={`min-h-8 border px-1.5 text-[11px] font-semibold ${
                        active
                          ? "border-neutral-900 bg-neutral-900 text-white"
                          : "border-neutral-300 bg-white hover:bg-neutral-100"
                      }`}
                    >
                      {PREVIEW_DEMO_ACCOUNTS[key].badge}
                    </button>
                  );
                },
              )}
            </div>
          </div>

          {feedback && (
            <p role="status" className="border border-emerald-300 bg-emerald-50 p-2 text-[11px] text-emerald-950">
              {feedback}
            </p>
          )}

          <div className="flex items-center justify-between border-t border-neutral-200 pt-2">
            <span className="text-[10px] text-neutral-500">로컬 저장소 전용 · 운영 DB 무연결</span>
            <button
              type="button"
              onClick={() => {
                resetAllPreviewDemoData();
                if (previewDemoPersona) enterPreviewDemo(previewDemoPersona);
                void quest.refresh();
                setFeedback("체험 데이터를 초기화했어요.");
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-600 underline hover:text-neutral-900"
            >
              <RotateCcw className="size-3" aria-hidden />
              초기화
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
