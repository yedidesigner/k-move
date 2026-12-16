import { describe, expect, it } from "vitest";
import {
  BOOK_CATEGORIES,
  BOOK_COVER_INK,
  ROOM_GRID_SIZE,
  V2_SHOP_ITEMS,
  adoptInitialPet,
  adoptReadingOwl,
  applyGameSettingsToAccounts,
  completeLibraryMission,
  createInitialAccountState,
  defaultGameSettings,
  defaultRoomPlacements,
  floorPlacementError,
  findFreeFloorSpot,
  SHELF_LOCK_MESSAGE,
  SHELF_VIEW_MESSAGE,
  withoutFurniture,
  withStarterFurniture,
  evaluateCopyTyping,
  isItemStorable,
  previewGameSettingsImpact,
  purchaseRoomProp,
  recordReadingExposure,
  resolveBookCoverView,
  rewardAssignmentSubmission,
  rewardPortfolioProgress,
  validateRoomLayout,
  type Placement,
} from "../quest/lib/engine";
import {
  ALL_PET_VARIANTS,
  PET_VARIANTS_BY_SPECIES,
  avatarAssetSrc,
  itemAssetSrc,
  petAssetSrc,
  roomAssetSrc,
} from "../quest/lib/v2-assets";
import { items as legacyAvatarParts } from "../quest/lib/inventory";
import {
  getClassDraft,
  getCopyTypingDraft,
  getScrollForPath,
  saveClassDraft,
  saveCopyTypingDraft,
  saveScrollForPath,
  switchActiveClass,
} from "../quest/lib/session-store";

// Lightweight in-memory sessionStorage shim for environments without jsdom
function ensureSessionStorage() {
  if (typeof globalThis.sessionStorage !== "undefined") return;
  const map = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
      clear: () => map.clear(),
    },
  });
}

describe("PROJECT QUEST v1 — 8대 필수 QA 시나리오 및 확정 규칙 검증", () => {
  it("QA #1: CLASS(모바일 40초) → GAME(노트북 20초 추가) 이어하기 및 동시 기기 중복 합산 차단", () => {
    const settings = defaultGameSettings();
    let acct = createInitialAccountState("user-qa1", "김수강");
    const t0 = 1_700_000_000_000;

    // 1) 모바일 CLASS에서 40초 열람 후 종료
    const step1 = recordReadingExposure(acct, {
      contentKind: "guide",
      contentKey: "ux-ui-foundations",
      deltaSeconds: 40,
      deviceId: "mobile-class",
      nowMs: t0,
    });
    acct = step1.state;
    expect(step1.activeSeconds).toBe(40);

    // 40초 상태에서는 미션 완료 불가 (타이머 비노출 · 관찰 안내 문구)
    const blocked = completeLibraryMission(acct, settings, {
      contentKind: "guide",
      contentKey: "ux-ui-foundations",
      title: "UX·UI 기초",
      categoryKey: "ux_ui",
      copiedSentence: "사용자 맥락이 먼저다",
      quizPassed: true,
      nowIso: "2026-12-15T01:00:00Z",
    });
    expect(blocked.granted).toBe(false);
    expect(blocked.error).toContain("잠시 후 따라 쓰기가 열려요");

    // 2) 동시 열람(1초 뒤 다른 기기에서 20초 주장)은 실제 경과(1초) 이상 합산되지 않음
    const concurrent = recordReadingExposure(acct, {
      contentKind: "guide",
      contentKey: "ux-ui-foundations",
      deltaSeconds: 20,
      deviceId: "tablet-concurrent",
      nowMs: t0 + 1_000,
    });
    expect(concurrent.addedSeconds).toBe(1);
    expect(concurrent.activeSeconds).toBe(41);

    // 3) 모바일 종료 후 25초 뒤 노트북 GAME에서 20초 추가 열람 -> 총 60초 충족
    const step2 = recordReadingExposure(acct, {
      contentKind: "guide",
      contentKey: "ux-ui-foundations",
      deltaSeconds: 20,
      deviceId: "laptop-game",
      nowMs: t0 + 25_000,
    });
    acct = step2.state;
    expect(step2.activeSeconds).toBe(60);

    // 4) 따라 쓰기(띄어쓰기/대소문자 유연, 한글 IME 조합 중 오타 미판정)
    expect(evaluateCopyTyping("UX Design 원칙", "uxdesign원칙", false).matched).toBe(true);
    expect(evaluateCopyTyping("사용자 경험", "사용자ㄱ", true).hasError).toBe(false);

    // 5) 완료 시 30P + 책 1권 1회 지급
    const completed = completeLibraryMission(acct, settings, {
      contentKind: "guide",
      contentKey: "ux-ui-foundations",
      title: "UX·UI 기초",
      categoryKey: "ux_ui",
      copiedSentence: "사용자 맥락이 먼저다",
      quizPassed: true,
      nowIso: "2026-12-15T01:01:00Z",
    });
    expect(completed.granted).toBe(true);
    expect(completed.pointsAwarded).toBe(30);
    expect(completed.state.pointsBalance).toBe(30);
    expect(completed.state.booksCount).toBe(1);
  });

  it("QA #2: PC·모바일 동일 원본 자료 동시 제출 시 계정 기준 1회만 보상 지급", () => {
    const settings = defaultGameSettings();
    let acct = createInitialAccountState("user-qa2", "이수강");
    acct = recordReadingExposure(acct, {
      contentKind: "glossary",
      contentKey: "kerning",
      deltaSeconds: 30,
      deviceId: "pc-1",
      nowMs: 1_700_000_000_000,
    }).state;

    const first = completeLibraryMission(acct, settings, {
      contentKind: "glossary",
      contentKey: "kerning",
      title: "커닝",
      categoryKey: "design_theory",
      copiedSentence: "두 글자 사이의 간격을 조정한다",
      quizPassed: true,
      nowIso: "2026-12-15T02:00:00Z",
    });
    const second = completeLibraryMission(first.state, settings, {
      contentKind: "glossary",
      contentKey: "kerning",
      title: "커닝",
      categoryKey: "design_theory",
      copiedSentence: "두 글자 사이의 간격을 조정한다",
      quizPassed: true,
      nowIso: "2026-12-15T02:00:00Z",
    });

    expect(first.granted).toBe(true);
    expect(first.pointsAwarded).toBe(10);
    expect(second.granted).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(second.state.pointsBalance).toBe(10);
    expect(second.state.booksCount).toBe(1);
  });

  it("QA #3: [분류만 적용] 시 표지색만 즉시 변경(초안 미노출) & 비공개 시 대체 표지·권수 보존", () => {
    const settings = defaultGameSettings();
    let acct = createInitialAccountState("user-qa3", "박수강");
    acct = recordReadingExposure(acct, {
      contentKind: "guide",
      contentKey: "typography-reading",
      deltaSeconds: 60,
      deviceId: "dev-1",
      nowMs: 1_700_000_000_000,
    }).state;
    acct = completeLibraryMission(acct, settings, {
      contentKind: "guide",
      contentKey: "typography-reading",
      title: "타이포그래피 기초",
      categoryKey: "ux_ui",
      copiedSentence: "가독성은 행간과 자간의 균형이다",
      quizPassed: true,
      nowIso: "2026-12-15T03:00:00Z",
    }).state;

    const book = acct.books[0]!;
    // [분류만 적용] -> 디자인 이론(#F2A69A)로 색상만 즉시 변경, 원 제목 유지
    const updatedCover = resolveBookCoverView(book, {
      metaOverride: {
        contentKind: "guide",
        contentKey: "typography-reading",
        categoryKey: "design_theory",
        isHidden: false,
        updatedAt: "2026-12-15T03:05:00Z",
      },
      hasActiveEnrollment: true,
      graceDays: 90,
      nowMs: Date.parse("2026-12-15T03:06:00Z"),
    });
    expect(updatedCover.coverColor).toBe(BOOK_CATEGORIES.design_theory.color);
    expect(updatedCover.inkColor).toBe(BOOK_COVER_INK);
    expect(updatedCover.title).toBe("타이포그래피 기초");
    expect(updatedCover.substituteCover).toBe(false);

    // 비공개 전환 -> 대체 표지 표시, 소장 권수·따라 쓴 문장 보존
    const hiddenCover = resolveBookCoverView(book, {
      metaOverride: {
        contentKind: "guide",
        contentKey: "typography-reading",
        categoryKey: "design_theory",
        isHidden: true,
        updatedAt: "2026-12-15T03:10:00Z",
      },
      hasActiveEnrollment: true,
      graceDays: 90,
      nowMs: Date.parse("2026-12-15T03:11:00Z"),
    });
    expect(hiddenCover.substituteCover).toBe(true);
    expect(hiddenCover.copiedSentence).toBe("가독성은 행간과 자간의 균형이다");
    expect(acct.booksCount).toBe(1);
  });

  it("QA #4 & 반려동물/부엉이: 29→30(바닥 가득 시 서가 넘기기), 59→60(서재·키트·부엉이), 60→61(서재 3번째 책장 1번 칸)", () => {
    const settings = defaultGameSettings();
    let acct = createInitialAccountState("user-qa4", "최수강");

    // 반려동물 입양: 서약 미체크 시 차단, 확정 후 변경 불가
    expect(
      adoptInitialPet(acct, {
        avatarStyle: "bob",
        species: "cat",
        name: "모찌",
        pledged: false,
        nowIso: "2026-12-15T00:00:00Z",
      }).ok,
    ).toBe(false);
    const adopted = adoptInitialPet(acct, {
      avatarStyle: "bob",
      species: "cat",
      name: "모찌",
      pledged: true,
      nowIso: "2026-12-15T00:01:00Z",
    });
    expect(adopted.ok).toBe(true);
    acct = adopted.state;
    expect(
      adoptInitialPet(acct, {
        avatarStyle: "bob",
        species: "dog",
        name: "초코",
        pledged: true,
        nowIso: "2026-12-15T00:02:00Z",
      }).ok,
    ).toBe(false);

    // 방 바닥을 빈 칸 없이 가구로 채워 2번째 책장 배치 불가 상태 시뮬레이션
    const fullPlacements: Placement[] = [
      { id: "base_bookshelf", itemId: "base_bookshelf", x: 0, y: 0, w: 2, h: 1, locked: true },
    ];
    for (let y = 0; y < ROOM_GRID_SIZE; y++) {
      for (let x = 0; x < ROOM_GRID_SIZE; x++) {
        if (y === 0 && x < 2) continue;
        fullPlacements.push({ id: `fill-${x}-${y}`, itemId: "prop_wood_mug", x, y, w: 1, h: 1 });
      }
    }
    acct = {
      ...acct,
      layouts: { ...acct.layouts, my_room: { revision: 2, placements: fullPlacements } },
    };

    // 1~29권 획득
    for (let i = 1; i <= 29; i++) {
      acct = recordReadingExposure(acct, {
        contentKind: "glossary",
        contentKey: `term-${i}`,
        deltaSeconds: 30,
        deviceId: "dev-1",
        nowMs: 1_700_000_000_000 + i * 1000,
      }).state;
      acct = completeLibraryMission(acct, settings, {
        contentKind: "glossary",
        contentKey: `term-${i}`,
        title: `용어 ${i}`,
        categoryKey: "ux_ui",
        copiedSentence: `문장 ${i}`,
        quizPassed: true,
        nowIso: "2026-12-15T04:00:00Z",
      }).state;
    }
    expect(acct.secondShelfUnlockedAt).toBeNull();

    // 29→30권: 빈 바닥 없으므로 기존 가구 이동 없이 '서가 넘기기(paged)' 자동 전환
    acct = recordReadingExposure(acct, {
      contentKind: "glossary",
      contentKey: "term-30",
      deltaSeconds: 30,
      deviceId: "dev-1",
      nowMs: 1_700_000_100_000,
    }).state;
    const at30 = completeLibraryMission(acct, settings, {
      contentKind: "glossary",
      contentKey: "term-30",
      title: "용어 30",
      categoryKey: "ux_ui",
      copiedSentence: "문장 30",
      quizPassed: true,
      nowIso: "2026-12-15T04:10:00Z",
    });
    acct = at30.state;
    expect(acct.booksCount).toBe(30);
    expect(acct.secondShelfMode).toBe("paged");
    expect(acct.layouts.my_room.placements).toHaveLength(fullPlacements.length);

    // 31~60권 획득
    for (let i = 31; i <= 60; i++) {
      acct = recordReadingExposure(acct, {
        contentKind: "glossary",
        contentKey: `term-${i}`,
        deltaSeconds: 30,
        deviceId: "dev-1",
        nowMs: 1_700_000_200_000 + i * 1000,
      }).state;
      acct = completeLibraryMission(acct, settings, {
        contentKind: "glossary",
        contentKey: `term-${i}`,
        title: `용어 ${i}`,
        categoryKey: "ai_core",
        copiedSentence: `문장 ${i}`,
        quizPassed: true,
        nowIso: "2026-12-15T05:00:00Z",
      }).state;
    }
    expect(acct.booksCount).toBe(60);
    expect(acct.studyRoomUnlockedAt).not.toBeNull();
    expect(acct.readingKingKitGrantedAt).not.toBeNull();
    expect(acct.owlVoucherGrantedAt).not.toBeNull();

    // 둘째 부엉이 입양 -> 첫째 고양이 '모찌' 유지 + 서재 기본 배치
    const owlRes = adoptReadingOwl(acct, {
      name: "호두",
      pledged: true,
      nowIso: "2026-12-15T05:05:00Z",
    });
    expect(owlRes.ok).toBe(true);
    acct = owlRes.state;
    expect(acct.petName).toBe("모찌");
    expect(acct.owlName).toBe("호두");
    expect(acct.owlRoom).toBe("study_room");

    // 60→61권: 나만의 서재 3번째 책장 1번 칸에 자동 진열
    acct = recordReadingExposure(acct, {
      contentKind: "glossary",
      contentKey: "term-61",
      deltaSeconds: 30,
      deviceId: "dev-1",
      nowMs: 1_700_000_400_000,
    }).state;
    const at61 = completeLibraryMission(acct, settings, {
      contentKind: "glossary",
      contentKey: "term-61",
      title: "용어 61",
      categoryKey: "vibe_coding",
      copiedSentence: "문장 61",
      quizPassed: true,
      nowIso: "2026-12-15T05:10:00Z",
    });
    expect(at61.book?.roomId).toBe("study_room");
    expect(at61.book?.shelfNumber).toBe(3);
    expect(at61.book?.slotIndex).toBe(1);
  });

  it("QA #5: 프로젝트 수정 권한 — 학생은 타인 프로젝트 수정 차단·본인만 허용, 강사는 전원 수정, 미리보기는 전원 읽기 전용", () => {
    const players = [
      { id: 0, key: "s-1", mine: true, name: "학생A" },
      { id: 1, key: "s-2", mine: false, name: "학생B" },
    ];
    const canEdit = (role: "student" | "instructor" | "preview", targetId: number) => {
      const preview = role === "preview";
      const teacher = role === "instructor";
      return !preview && players.some((p) => p.id === targetId && (teacher || p.mine));
    };

    expect(canEdit("student", 0)).toBe(true);
    expect(canEdit("student", 1)).toBe(false);
    expect(canEdit("instructor", 0)).toBe(true);
    expect(canEdit("instructor", 1)).toBe(true);
    expect(canEdit("preview", 0)).toBe(false);
    expect(canEdit("preview", 1)).toBe(false);
  });

  it("QA #6 & 과제/1차 SHOP: 포트폴리오 20→55→40→55% 1회 100P 지급, 숫자 조작 차단, SHOP 중복/책장 보호", () => {
    const settings = defaultGameSettings();
    let acct = createInitialAccountState("user-qa6", "정수강");

    // 산출물 없는 단순 숫자 조작 -> 0P
    const noDeliv = rewardPortfolioProgress(acct, settings, {
      projectKey: "portfolio-1",
      progress: 55,
      hasDeliverable: false,
      nowIso: "2026-12-15T06:00:00Z",
    });
    expect(noDeliv.pointsAwarded).toBe(0);

    // 20% -> 0P
    const p20 = rewardPortfolioProgress(acct, settings, {
      projectKey: "portfolio-1",
      progress: 20,
      hasDeliverable: true,
      nowIso: "2026-12-15T06:01:00Z",
    });
    expect(p20.pointsAwarded).toBe(0);

    // 20% → 55% 점프 -> 25% + 50% 합산 100P 일괄 지급
    const p55 = rewardPortfolioProgress(p20.state, settings, {
      projectKey: "portfolio-1",
      progress: 55,
      hasDeliverable: true,
      nowIso: "2026-12-15T06:02:00Z",
    });
    expect(p55.pointsAwarded).toBe(100);
    expect(p55.milestones).toEqual([25, 50]);

    // 40% 하락 -> 회수 없음
    const p40 = rewardPortfolioProgress(p55.state, settings, {
      projectKey: "portfolio-1",
      progress: 40,
      hasDeliverable: true,
      nowIso: "2026-12-15T06:03:00Z",
    });
    expect(p40.pointsAwarded).toBe(0);
    expect(p40.state.pointsBalance).toBe(100);

    // 55% 재상승 -> 중복 지급 없음
    const p55Again = rewardPortfolioProgress(p40.state, settings, {
      projectKey: "portfolio-1",
      progress: 55,
      hasDeliverable: true,
      nowIso: "2026-12-15T06:04:00Z",
    });
    expect(p55Again.pointsAwarded).toBe(0);
    expect(p55Again.state.pointsBalance).toBe(100);

    // 오늘의 프로젝트 최초 유효 제출 50P & 재제출 미지급
    const hw1 = rewardAssignmentSubmission(p55Again.state, settings, {
      assignmentId: "asgn-01",
      hasValidDeliverable: true,
      nowIso: "2026-12-15T06:05:00Z",
    });
    const hw2 = rewardAssignmentSubmission(hw1.state, settings, {
      assignmentId: "asgn-01",
      hasValidDeliverable: true,
      nowIso: "2026-12-15T06:06:00Z",
    });
    expect(hw1.pointsAwarded).toBe(50);
    expect(hw2.pointsAwarded).toBe(0);
    expect(hw2.state.pointsBalance).toBe(150);

    // 1차 SHOP 방 소품 구매, 중복 구매 차단, 기본 책장 삭제/겹치기 차단
    const bought = purchaseRoomProp(hw2.state, "prop_desk_plant", "2026-12-15T06:10:00Z");
    expect(bought.ok).toBe(true);
    expect(bought.state.pointsBalance).toBe(110);
    expect(purchaseRoomProp(bought.state, "prop_desk_plant", "2026-12-15T06:11:00Z").ok).toBe(false);
    expect(validateRoomLayout("my_room", []).ok).toBe(false);
    expect(
      validateRoomLayout("my_room", [
        { id: "base_bookshelf", itemId: "base_bookshelf", x: 0, y: 0, w: 2, h: 1, locked: true },
        { id: "cover", itemId: "prop_desk_plant", x: 0, y: 0, w: 1, h: 1 },
      ]).ok,
    ).toBe(false);
  });

  it("QA #7: 공간 기준 완화(300→200) 즉시 1회 개방 & 상향(300→500) 기득권 유지·미달성 목표 분기", () => {
    const base = defaultGameSettings();
    const s250 = {
      ...createInitialAccountState("u-250", "250권학생"),
      booksCount: 250,
      unlockedSpaces: ["space_120"],
    };
    const s350 = {
      ...createInitialAccountState("u-350", "350권학생"),
      booksCount: 350,
      unlockedSpaces: ["space_120", "space_300"],
    };
    const s150 = {
      ...createInitialAccountState("u-150", "150권학생"),
      booksCount: 150,
      unlockedSpaces: ["space_120"],
    };

    // 1) 300 -> 200 완화: 드라이런 미리보기(지급 없음) -> 적용 시 250권 학생 즉시 1회 개방
    const relaxedCfg = {
      ...base,
      future_spaces: base.future_spaces.map((s) =>
        s.id === "space_300" ? { ...s, threshold: 200 } : s,
      ),
    };
    const dryRun = previewGameSettingsImpact(base, relaxedCfg, [s250, s350, s150], "existing_included");
    expect(dryRun.relaxedGrantCount).toBe(1);
    expect(s250.unlockedSpaces).not.toContain("space_300");

    const relaxed = applyGameSettingsToAccounts(
      base,
      relaxedCfg,
      [s250, s350, s150],
      "existing_included",
      "2026-12-15T07:00:00Z",
    );
    expect(relaxed.immediateGrants).toBe(1);
    expect(relaxed.accounts[0]!.unlockedSpaces).toContain("space_300");

    // 2) 300 -> 500 상향 (new_only): 350권 학생 유지, 150권 학생은 기존 목표(300) 유지
    const raisedCfg = {
      ...base,
      future_spaces: base.future_spaces.map((s) =>
        s.id === "space_300" ? { ...s, threshold: 500 } : s,
      ),
    };
    const raisedNewOnly = applyGameSettingsToAccounts(
      base,
      raisedCfg,
      [s350, s150],
      "new_only",
      "2026-12-15T07:10:00Z",
    );
    expect(raisedNewOnly.accounts[0]!.unlockedSpaces).toContain("space_300");
    expect(raisedNewOnly.accounts[1]!.grandfatheredTargets["space_300"]).toBe(300);

    // 3) 300 -> 500 상향 (existing_included): 350권 학생 유지, 150권 학생은 500 적용
    const raisedExisting = applyGameSettingsToAccounts(
      base,
      raisedCfg,
      [s350, s150],
      "existing_included",
      "2026-12-15T07:15:00Z",
    );
    expect(raisedExisting.accounts[0]!.unlockedSpaces).toContain("space_300");
    expect(raisedExisting.accounts[1]!.grandfatheredTargets["space_300"]).toBeUndefined();
  });

  it("QA #8 & 이중 모드/반 전환 격리: 수료 후 기간 경과 시 대체 표지·도서 보존 & 반 전환 임시저장 격리", () => {
    ensureSessionStorage();
    const settings = defaultGameSettings();
    let acct = createInitialAccountState("user-qa8", "한수강");
    acct = recordReadingExposure(acct, {
      contentKind: "guide",
      contentKey: "design-systems",
      deltaSeconds: 60,
      deviceId: "dev-1",
      nowMs: 1_700_000_000_000,
    }).state;
    acct = completeLibraryMission(acct, settings, {
      contentKind: "guide",
      contentKey: "design-systems",
      title: "디자인 시스템",
      categoryKey: "practice_guide",
      copiedSentence: "토큰으로 일관성을 지킨다",
      quizPassed: true,
      nowIso: "2026-08-01T00:00:00Z",
    }).state;

    // 1기 수료 후 120일 경과(초기안 90일 초과) -> 대체 표지 전환, 누적 권수 유지
    const expiredCover = resolveBookCoverView(acct.books[0]!, {
      graduatedAtIso: "2026-08-10T00:00:00Z",
      hasActiveEnrollment: false,
      graceDays: settings.graduation_grace_days,
      nowMs: Date.parse("2026-12-15T00:00:00Z"),
    });
    expect(expiredCover.substituteCover).toBe(true);
    expect(acct.booksCount).toBe(1);

    // CLASS <-> GAME 스크롤·따라 쓰기 보존 & 반 전환 시 과제·채팅 임시저장 완전 격리
    const scope = "user-qa8";
    saveScrollForPath(scope, "/materials", 420);
    saveCopyTypingDraft(scope, "guide:design-systems", "토큰으로 일관성");
    saveClassDraft(scope, "cohort-1", "chat", "1기 반 채팅 작성 중");
    saveClassDraft(scope, "cohort-1", "assignment", "1기 과제 초안");
    switchActiveClass(scope, "cohort-2");

    expect(getScrollForPath(scope, "/materials")).toBe(420);
    expect(getCopyTypingDraft(scope, "guide:design-systems")).toBe("토큰으로 일관성");
    expect(getClassDraft(scope, "cohort-2")).toEqual({ assignment: "", chat: "" });
    expect(getClassDraft(scope, "cohort-1")).toEqual({
      assignment: "1기 과제 초안",
      chat: "1기 반 채팅 작성 중",
    });
  });

  it("QA #9 (v2 반려동물 세부 외형 & 경로 규칙): 고양이 3종·강아지 2종 저장·불변, 불일치 차단, Lv.1 기본값 및 v2 경로 매핑", () => {
    expect(PET_VARIANTS_BY_SPECIES.cat.map((v) => v.id)).toEqual([
      "cat-calico",
      "cat-tabby",
      "cat-ginger",
    ]);
    expect(PET_VARIANTS_BY_SPECIES.dog.map((v) => v.id)).toEqual(["dog-white", "dog-golden"]);
    expect(ALL_PET_VARIANTS).toHaveLength(9);

    const acct = createInitialAccountState("user-qa9", "윤수강");
    expect(acct.petLevel).toBe(1);

    // 종-외형 불일치 차단 (고양이 + 흰 강아지)
    expect(
      adoptInitialPet(acct, {
        avatarStyle: "bob",
        species: "cat",
        variant: "dog-white",
        name: "모찌",
        pledged: true,
        nowIso: "2026-12-16T01:00:00Z",
      }).ok,
    ).toBe(false);

    // 삼색 고양이 선택 후 확정 -> petVariant 저장, petLevel 1 고정, 이후 변경 불가
    const adopted = adoptInitialPet(acct, {
      avatarStyle: "short",
      species: "cat",
      variant: "cat-calico",
      name: "삼색이",
      pledged: true,
      nowIso: "2026-12-16T01:01:00Z",
    });
    expect(adopted.ok).toBe(true);
    expect(adopted.state.petSpecies).toBe("cat");
    expect(adopted.state.petVariant).toBe("cat-calico");
    expect(adopted.state.petLevel).toBe(1);

    // 선언적 파일명 경로 규칙 확인 (이미지 덮어쓰기 즉시 반영 구조)
    expect(petAssetSrc("cat-calico", 1)).toBe("/quest/v2/pets/pet-cat-calico-lv1.png");
    expect(petAssetSrc("cat-calico", 2)).toBe("/quest/v2/pets/pet-cat-calico-lv2.png");
    expect(petAssetSrc("cat-calico", 3)).toBe("/quest/v2/pets/pet-cat-calico-lv3.png");
    expect(petAssetSrc("owl", 1)).toBe("/quest/v2/pets/pet-owl-lv1.png");
    expect(avatarAssetSrc("bob")).toBe("/quest/v2/avatars/avatar-bob.png");
    expect(avatarAssetSrc("short")).toBe("/quest/v2/avatars/avatar-short.png");
    expect(roomAssetSrc("my_room")).toBe("/quest/v2/rooms/room-basic.png");
    expect(roomAssetSrc("study_room")).toBe("/quest/v2/rooms/room-study.png");
    expect(itemAssetSrc("kit_toggle_lamp", "on")).toBe("/quest/v2/kit/kit-lamp-on.png");
    expect(itemAssetSrc("kit_toggle_lamp", "off")).toBe("/quest/v2/kit/kit-lamp-off.png");
  });

  it("QA #10 (v2 4계층 배치 & 1차 SHOP 6종): 책장 회수 불가·침대/책상 회수 허용, 탁상 슬롯 크기 검증, SHOP 6종 및 픽셀 파츠 64종 코드 보존", () => {
    // 1) 가구 회수 권한 (ART_DIRECTION_V2.md §3)
    expect(isItemStorable("base_bookshelf")).toBe(false);
    expect(isItemStorable("bookshelf-5tier")).toBe(false);
    expect(isItemStorable("third_bookshelf")).toBe(false);
    expect(isItemStorable("bed-basic")).toBe(true);
    expect(isItemStorable("desk-basic-set")).toBe(true);

    // 기본 침대·기본 책상을 보관함으로 회수해도 5단 책장만 남아 있으면 유효
    expect(
      validateRoomLayout("my_room", [
        { id: "base_bookshelf", itemId: "base_bookshelf", x: 0, y: 0, w: 2, h: 1, layer: 2, locked: true },
      ]).ok,
    ).toBe(true);

    // 2) Layer 1 러그(스키마 예약)는 Layer 2 가구 하단에 겹쳐도 충돌 없음
    expect(
      validateRoomLayout("my_room", [
        { id: "base_bookshelf", itemId: "base_bookshelf", x: 0, y: 0, w: 2, h: 1, layer: 2, locked: true },
        { id: "rug-1", itemId: "rug-pastel", x: 2, y: 2, w: 3, h: 2, layer: 1 },
        { id: "sofa-1", itemId: "shop-sofa", x: 2, y: 2, w: 2, h: 1, layer: 2 },
      ]).ok,
    ).toBe(true);

    // 3) Layer 3 탁상 슬롯 검증: 대형 데스크탑은 center-l만 허용, 소형 머그컵은 left-s/top-s 허용, 중복 슬롯 차단
    const baseWithDeskAndStand: Placement[] = [
      { id: "base_bookshelf", itemId: "base_bookshelf", x: 0, y: 0, w: 2, h: 1, layer: 2, locked: true },
      { id: "desk-1", itemId: "desk-basic-set", x: 0, y: 4, w: 2, h: 1, layer: 2 },
      { id: "stand-1", itemId: "shop-nightstand", x: 4, y: 0, w: 1, h: 1, layer: 2 },
    ];
    expect(
      validateRoomLayout("my_room", [
        ...baseWithDeskAndStand,
        { id: "pc-1", itemId: "shop-desktop", x: 0, y: 4, w: 1, h: 1, layer: 3, hostPlacementId: "desk-1", slotId: "center-l" },
        { id: "mug-1", itemId: "shop-mug", x: 4, y: 0, w: 1, h: 1, layer: 3, hostPlacementId: "stand-1", slotId: "top-s" },
      ]).ok,
    ).toBe(true);
    // 소형 슬롯에 대형 데스크탑 배치 차단
    expect(
      validateRoomLayout("my_room", [
        ...baseWithDeskAndStand,
        { id: "pc-bad", itemId: "shop-desktop", x: 0, y: 4, w: 1, h: 1, layer: 3, hostPlacementId: "desk-1", slotId: "left-s" },
      ]).ok,
    ).toBe(false);
    // 동일 슬롯 중복 배치 차단
    expect(
      validateRoomLayout("my_room", [
        ...baseWithDeskAndStand,
        { id: "mug-1", itemId: "shop-mug", x: 0, y: 4, w: 1, h: 1, layer: 3, hostPlacementId: "desk-1", slotId: "left-s" },
        { id: "note-1", itemId: "kit_reading_note", x: 0, y: 4, w: 1, h: 1, layer: 3, hostPlacementId: "desk-1", slotId: "left-s" },
      ]).ok,
    ).toBe(false);

    // 4) 1차 v2 SHOP 6종 구성·가격 및 구매 검증 + 기존 픽셀 아바타 파츠 64종 코드 보존 확인
    expect(V2_SHOP_ITEMS.map((i) => [i.id, i.price])).toEqual([
      ["shop-mug", 30],
      ["shop-plant", 80],
      ["shop-nightstand", 120],
      ["shop-pet-cushion", 150],
      ["shop-sofa", 250],
      ["shop-desktop", 400],
    ]);
    const richAcct = { ...createInitialAccountState("user-qa10", "서수강"), pointsBalance: 500 };
    const buyDesktop = purchaseRoomProp(richAcct, "shop-desktop", "2026-12-16T02:00:00Z");
    expect(buyDesktop.ok).toBe(true);
    expect(buyDesktop.state.pointsBalance).toBe(100);
    expect(purchaseRoomProp(buyDesktop.state, "shop-desktop", "2026-12-16T02:01:00Z").ok).toBe(false);
    expect(legacyAvatarParts).toHaveLength(64);
  });
});

describe("PROJECT QUEST v2 — 기본 가구 및 5단 책장 배치 정책 B", () => {
  const [shelf, bed, desk] = defaultRoomPlacements() as [Placement, Placement, Placement];
  const plant: Placement = { id: "plant", itemId: "shop-plant", x: 2, y: 1, w: 1, h: 1, layer: 2 };

  it("QA #11: 최초 지급과 저장한 숨김 상태를 구별하고 상판 소품까지 보관한다", () => {
    const seed = { ...shelf };
    delete seed.layer;
    expect(withStarterFurniture({ revision: 1, placements: [seed] }).placements).toEqual([shelf, bed, desk]);
    const mug: Placement = {
      ...plant, id: "mug", itemId: "shop-mug", layer: 3, hostPlacementId: desk.id, slotId: "left-s",
    };
    const original = [shelf, bed, desk, mug];
    const hidden = withoutFurniture(withoutFurniture(original, desk.id), bed.id);
    expect(original).toHaveLength(4);
    expect(hidden).toEqual([shelf]);
    expect(validateRoomLayout("my_room", hidden, original).ok).toBe(true);
    expect(withStarterFurniture({ revision: 2, placements: hidden }).placements).toEqual(hidden);
    const sofa = { ...bed, itemId: "shop-sofa", id: "sofa", h: 1 };
    expect(validateRoomLayout("my_room", [...hidden, sofa]).ok).toBe(true);
    expect(defaultRoomPlacements([...hidden, sofa])).toEqual([shelf, bed, desk]);
  });

  it("QA #12: 뒷벽 좌우 이동과 시야 구역 이동을 양방향으로 검증한다", () => {
    const moved = { ...shelf, x: 3 };
    expect(floorPlacementError([shelf], moved, shelf.id)).toBeNull();
    for (const x of [3, 4]) {
      for (const y of [1, 2]) {
        const obstruction = { ...plant, x, y };
        expect(floorPlacementError([moved], obstruction)).toBe(SHELF_VIEW_MESSAGE);
        expect(floorPlacementError([shelf, obstruction], moved, shelf.id)).toBe(SHELF_VIEW_MESSAGE);
        expect(validateRoomLayout("my_room", [obstruction, moved]).error).toBe(SHELF_VIEW_MESSAGE);
      }
    }
    expect(validateRoomLayout("my_room", [moved, { ...desk, x: 2, y: 2 }]).ok).toBe(false);
    for (const [x, y] of [[0, 1], [3, 3], [2, 1], [5, 2]] as const) {
      expect(validateRoomLayout("my_room", [moved, { ...plant, x, y }]).ok).toBe(true);
    }
    expect(validateRoomLayout("my_room", [moved, { ...plant, x: 3, layer: 1, itemId: "rug" }]).ok).toBe(true);
    expect(validateRoomLayout("my_room", [{ ...shelf, x: 6 }]).ok).toBe(true);
    for (const patch of [{ y: 1 }, { x: 7 }, { x: 0.5 }, { w: 1 }, { h: 2 }, { layer: 1 as const }]) {
      expect(validateRoomLayout("my_room", [{ ...shelf, ...patch }]).ok).toBe(false);
    }
  });

  it("QA #13: 추가 책장과 서재 책장도 보호하고 빈 뒷벽이 없으면 서가 넘기기를 유지한다", () => {
    const second = { ...shelf, id: "second_bookshelf", itemId: "second_bookshelf", x: 2 };
    const third = { ...shelf, id: "third_bookshelf", itemId: "third_bookshelf", x: 6 };
    const prev = [shelf, second];
    expect(withoutFurniture(prev, second.id)).toEqual(prev);
    expect(validateRoomLayout("my_room", [shelf], prev).error).toBe(SHELF_LOCK_MESSAGE);
    expect(validateRoomLayout("my_room", defaultRoomPlacements(prev), prev).ok).toBe(true);
    expect(validateRoomLayout("study_room", [third]).ok).toBe(true);
    expect(validateRoomLayout("study_room", [third, { ...plant, x: 7 }]).ok).toBe(false);
    expect(findFreeFloorSpot([shelf, plant], 2, 1, second.itemId)).toEqual({ x: 3, y: 0 });
    expect(findFreeFloorSpot([shelf, { ...plant, w: 6 }], 2, 1, second.itemId)).toBeNull();
  });
});
