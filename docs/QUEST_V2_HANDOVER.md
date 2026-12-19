# K-MOVE · Project Quest v2.0 작업 인수인계서

## 1. 저장소 및 브랜치 현황
- **저장소:** `yedidesigner/k-move`
- **작업 브랜치:** `feature/quest-v2-integration` (Draft PR #53 오픈 상태, `main` 미병합)
- **Vercel 프리뷰:** `https://k-move-git-feature-quest-v2-integration-yedi3.vercel.app`
- **주요 커밋 이력:**
  - `e222058` (Step A): R5 반려동물 30종(`512×512`, `(56, 85)px` 오프셋 패딩) 배치, `petVariant` 선택·저장, `Lv.1 / Lv.2 / Lv.3` 프리뷰 토글 추가
  - `12a0ff9` (Step B): 디자인 시스템 v2.0(`tokens.json`, `kit.mjs`) 전환, 중앙 2.5D 아이소메트릭 디오라마 `MyRoom.tsx`(4계층·책장 모달 분리·하단 서랍), 1차 6종 `Shop.tsx` 개편
  - `02be4c4` (Step C): v2 QA #9~10 테스트 추가(10/10 통과, 113 assertions), 프리뷰 체험 모드 스모크 테스트(19 assertions), `kit.mjs --check` 및 `bun build` 통과
  - `1783a11` (Bugfix): `5단 원목 책장` 모달 위로 아바타·반려동물이 뚫고 나오던 `z-index` 버그 수정 (`.diorama-shell`/`.diorama-viewport` `isolation: isolate`, `.backdrop` `z-index: 1000`, `.modal` `z-index: 1001`)

## 2. 절대 보존 원칙 (작업 시 필수 준수)
1. **`main` 브랜치 자동 병합 금지:** 최종 검수 전까지 `feature/quest-v2-integration` 브랜치에서만 작업합니다.
2. **기존 v1 픽셀 파일 삭제 금지:** `public/quest/` 내 기존 v1 파일, 픽셀 아바타 64종 코드·데이터, `.woff2` 파일은 삭제하지 않고 보존합니다. (UI에서만 비노출)
3. **기존 LMS·DB·학생 데이터 보존:** `CLASS ↔ GAME` 전환, 간트차트(`.portfolio`, `.tone0~6`), 강사 설정, 기존 학생 학습 이력을 훼손하지 않습니다.
4. **외형 하드코딩 금지:** 반려동물·아바타·가구·공간 이미지는 모두 `v2-assets.ts`의 선언적 경로 매핑(`public/quest/v2/...`)과 `petVariant` 구조로만 연결해, 추후 같은 파일명으로 덮어쓰면 코드 수정 없이 즉시 반영되게 유지합니다.

## 3. 완료된 구현 내역
- **디자인 시스템 v2.0:** `#4A3528` 코코아 브라운 외곽선, `#FBF7F0`/`#FFFDF9` 크림 톤, `Pretendard` 서체 단일화(`Galmuri11` 런타임 로딩 제거), `node design-system/kit.mjs --write`로 파생 문서 동기화 완료.
- **반려동물 R5 30종:** 원본은 `design-system/drafts/pets-r5/`(69개 파일)에 보존, 런타임 PNG 30종은 `public/quest/v2/pets/pet-{variant}-lv{1|2|3}.png`에 배치 완료. 고양이 3종·강아지 2종 세부 외형(`petVariant`) 저장 및 `Lv.1` 기본 표시 + `PreviewDemoHelper.tsx` `Lv.1~3` 전환 토글 완료.
- **마이룸 및 샵 구조:** `V2AssetImage.tsx` 도입(미배치 PNG는 v2 SVG 폴백 표시 후 파일 추가 시 자동 전환), 4계층 배치(Layer 0 공간 스킨, Layer 1 러그, Layer 2 바닥 가구, Layer 3 탁상 슬롯), 1차 SHOP 6종(`shop-mug 30P`, `shop-plant 80P`, `shop-nightstand 120P`, `shop-pet-cushion 150P`, `shop-sofa 250P`, `shop-desktop 400P`) 정리 완료.
- **DB 마이그레이션 초안 작성:**
  - `20261216010000_kmove_project_quest_v2_pet_variant.sql`
  - `20261216020000_kmove_project_quest_v2_shop_and_layers.sql`

## 4. v2.0 에셋 10종과 런타임 파일
> 2026-12-17 기준 원본은 Google Drive `ASSETS`에 보관 중이다. 저장소의 `design-system/drafts/v2-raw/`에는 원본이 없어 Drive 파일을 사용했다. 비율 참고용 1종을 제외한 원본 9종에서 RGBA PNG 18개를 만들어 `public/quest/v2/`에 배치했다.
> 검은 배경 테스트 시안 2장(`image_fe7421.jpg`, `image_fe7427.jpg`)은 최종 폐기했습니다.

| 원본 파일명 (Drive) | 용도 및 최종 배치 경로 (`public/quest/v2/`) | 규격 및 비고 |
| :--- | :--- | :--- |
| `room-basic.png` | `rooms/room-basic.png` (기본 빈 작업실) | `1600×1200px`, 캐릭터 제거 완료본 |
| `room-study.png` | `rooms/room-study.png` (나만의 서재) | `1600×1200px`, 60권 해금 공간 |
| `avatar-bob.png` | `avatars/avatar-bob.png` (여성형 기본 아바타) | `512×512px` |
| `avatar-short.png` | `avatars/avatar-short.png` (남성형 기본 아바타) | `512×512px` |
| `book-cover-blank.png` | `books/book-cover-blank.png` (무지 도서 표지) | `360×480px`, 5대 분류색 + `#25243A` 제목 합성용 |
| `bookshelf-5tier.png` | `furniture/bookshelf-5tier.png` (5단 빈 원목 책장) | `768×768px`, 칸이 넓은 5단 빈 책장 단독본 (시트의 4칸 책장 사용 금지) |
| `sheet-furniture-12.png` | 가구 12종 시트에서 분리:<br>- 1행 1열 침대 → `furniture/bed-basic.png` (`1024×1024px`)<br>- 1행 3열 책상 + 1행 4열 블루 의자 합성 → `furniture/desk-basic-set.png` (`768×768px`, 상판 슬롯 비움)<br>- 1행 2열 소파 → `shop/shop-sofa.png`<br>- 2행 1열 협탁 → `shop/shop-nightstand.png` | 개별 투명 PNG 분할 완료 |
| `sheet-decor-16.png` | 소품 16종 시트에서 분리:<br>- 머그컵 → `shop/shop-mug.png`<br>- 몬스테라 화분 → `shop/shop-plant.png`<br>- 일체형 데스크탑 → `shop/shop-desktop.png`<br>- 노트북/스케치북 → `kit/kit-notebook.png` | 개별 투명 PNG 분할 완료 |
| `sheet-kit-extra-4.png` | 보완 4종 시트에서 분리:<br>- 반려동물 쿠션 → `shop/shop-pet-cushion.png`<br>- 고급 원목 책상 세트 → `kit/kit-desk-premium-set.png`<br>- 스탠드 Off/On → `kit/kit-lamp-off.png`, `kit/kit-lamp-on.png` | 개별 투명 PNG 분할 완료 |
| `ref-room-scale.png` | 배치 제외 (비율 참고용) | 방-아바타 크기 비율 참고용으로만 보관 |

## 5. 작업실 배치 규칙 (2026-12-17)

- **5단 원목 책장**은 두 공간의 모든 바닥 칸에 배치하고 90도씩 회전할 수 있다. 방향에 따라 2×1 또는 1×2를 사용하며 다른 가구와 같은 경계·충돌 규칙을 따른다. 앞줄은 비워 둘 필요가 없다. 숨기기와 삭제는 불가하다.
- 책장은 보관함에서 잠금 상태로 표시된다. 기본 침대와 책상은 숨기거나 이동할 수 있다. 배치된 가구를 선택하고 보관함에서 다른 가구의 교체 카드를 누르면 같은 위치에 교체된다. 기존 상판 소품은 보관함으로 돌아간다.
- 기본 배치로 초기화하면 추가 책장을 유지하고 나머지 소품은 보관한다. 저장 전까지 되돌릴 수 있다. 한 번 저장한 방은 침대와 책상을 모두 숨겨도 다시 지급하지 않는다.
- 책상은 원본 시트의 책상과 파란 의자를 참고해 AI로 합성했다. 상판 중앙에 대형 슬롯 한 개, 양옆에 소형 슬롯 두 개를 사용한다. 이미지 경로는 `v2-assets.ts`에서 관리하며 기존 펫 30종은 유지했다.

## 6. 검증 및 다음 확인 항목

| 확인 항목 | 결과 |
| --- | --- |
| `node design-system/kit.mjs --check`, `npm run build` | 통과 |
| `bun test src/test/project-quest-v1-qa.test.ts` | 13개 통과 |
| `npx vitest run src/test/project-quest*.test.*` | 4개 파일 28개 통과 |
| `node scripts/quest-permissions/verify-v2-layout.mjs` | 로컬 메모리 DB에서 저장, 재조회, 책장 누락, 버전 충돌, 계정 분리 확인 |
| 로컬 Chromium 모의 계정 | 1100px 및 390px에서 책장 이동과 보호 구역, 숨기기, 초기화, 교체, 상판 배치, 서재 전환 확인 |
| `npm test` | 703개 통과, 28개 실패. 남은 실패는 수정 전에도 실패한 Quest 외부 항목 |
| `npx tsc --noEmit` | Quest 외부 타입 오류 24건 |
| `node scripts/quest-permissions/run.mjs` | 기존 v1 학습 보상 함수에서 `reward_type` 이름 충돌로 중단 (42702) |

운영 Supabase와 학생 데이터는 변경하지 않았다. 개발 미리보기에서는 강사용과 수강생K 테스트 계정은 브라우저별로, 강사 학생용 K 체험은 탭별로 분리해 저장한다.

### Design Village · 연습 마을 2차

- Quest 연습 모드의 기본 진입은 `/project-quest?view=village`. 기존 일정은 `?view=projects`. 비연습 모드에서는 기존 프로젝트 첫 화면을 유지한다.
- 배경에는 중앙 산책로만 남기고 좌우 잔디에 같은 집을 8채와 7채씩 배치한다. `src/quest/lib/village.ts`의 위치는 지도 너비와 높이에 대한 중심점 백분율이다. 오른쪽은 집과 지붕을 함께 좌우 반전한다. 지붕 마스크는 `cottage.webp` 원본 440×361 기준이다. 집과 시설 4종을 투명 WebP로 관리하고 경로는 `v2-assets.ts`에 등록한다.
- 아카데미는 프로젝트, 분수 공원은 활동 기록, 도서관은 내 책장, 상점은 SHOP을 연다. 갤러리는 연습 포트폴리오 제목과 진행률을 보여 준다.
- 학생 보기에서 MY만 본인 작업실로 연결한다. 연습 보드 6명과 이름 없는 이웃 9채를 표시하며 타인의 방은 공통 관람 예시다. 강사용 보기는 수강생 집을 소유하지 않는다.
- 지붕 12색은 무료다. 수강생K는 브라우저, 강사 학생용 K는 탭에 저장한다. 실제 명단, 운영 DB, 타인 기록을 읽거나 쓰는 기능을 추가하지 않았다. 실시간 마을 공유와 개인별 방 방문은 미구현이다.
