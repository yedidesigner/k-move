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

## 4. 준비 완료된 v2.0 원본 에셋 10종 (Google Drive `ASSETS` 폴더 보관 중)
> 주의: 아래 10개 파일(총 62.2MB)은 파일명 정리까지 끝났으나, GitHub 웹 업로드 용량 제한으로 아직 저장소(`design-system/drafts/v2-raw/`)에 올라가지 않은 상태입니다.
> 검은 배경 테스트 시안 2장(`image_fe7421.jpg`, `image_fe7427.jpg`)은 최종 폐기했습니다.

| 원본 파일명 (`v2-raw/`) | 용도 및 최종 배치 경로 (`public/quest/v2/`) | 규격 및 비고 |
| :--- | :--- | :--- |
| `room-basic.png` | `rooms/room-basic.png` (기본 빈 작업실) | `1600×1200px`, 캐릭터 제거 완료본 |
| `room-study.png` | `rooms/room-study.png` (나만의 서재) | `1600×1200px`, 60권 해금 공간 |
| `avatar-bob.png` | `avatars/avatar-bob.png` (여성형 기본 아바타) | `512×512px` |
| `avatar-short.png` | `avatars/avatar-short.png` (남성형 기본 아바타) | `512×512px` |
| `book-cover-blank.png` | `books/book-cover-blank.png` (무지 도서 표지) | `360×480px`, 5대 분류색 + `#25243A` 제목 합성용 |
| `bookshelf-5tier.png` | `furniture/bookshelf-5tier.png` (5단 빈 원목 책장) | `768×768px`, 칸이 넓은 5단 빈 책장 단독본 (시트의 4칸 책장 사용 금지) |
| `sheet-furniture-12.png` | 가구 12종 시트에서 분리:<br>- 1행 1열 침대 → `furniture/bed-basic.png` (`1024×1024px`)<br>- 1행 3열 책상 + 1행 4열 블루 의자 합성 → `furniture/desk-basic-set.png` (`768×768px`, 상판 슬롯 비움)<br>- 1행 2열 소파 → `shop/shop-sofa.png`<br>- 2행 1열 협탁 → `shop/shop-nightstand.png` | 개별 투명 PNG(RGBA) 분할 필요 |
| `sheet-decor-16.png` | 소품 16종 시트에서 분리:<br>- 머그컵 → `shop/shop-mug.png`<br>- 몬스테라 화분 → `shop/shop-plant.png`<br>- 일체형 데스크탑 → `shop/shop-desktop.png`<br>- 노트북/스케치북 → `kit/kit-notebook.png` | 개별 투명 PNG(RGBA) 분할 필요 |
| `sheet-kit-extra-4.png` | 보완 4종 시트에서 분리:<br>- 반려동물 쿠션 → `shop/shop-pet-cushion.png`<br>- 고급 원목 책상 세트 → `kit/kit-desk-premium-set.png`<br>- 스탠드 Off/On → `kit/kit-lamp-off.png`, `kit/kit-lamp-on.png` | 개별 투명 PNG(RGBA) 분할 필요 |
| `ref-room-scale.png` | 배치 제외 (비율 참고용) | 방-아바타 크기 비율 참고용으로만 보관 |

## 5. 다음 작업 목록 (미완료)
1. **원본 10종 업로드 및 런타임 에셋 배치:**
   - 10개 원본 PNG를 `design-system/drafts/v2-raw/`에 올린 뒤, 시트 분할·바깥쪽 투명 배경(RGBA) 정리·`ART_DIRECTION_V2.md` 규격 리사이징을 거쳐 `public/quest/v2/`에 배치합니다.
   - `v2-assets.ts` 기준 누락 파일이 0건인지 확인합니다.
2. **기본 지급 가구 커스텀 정책 반영 (`engine.ts`, `MyRoom.tsx`):**
   - `bed-basic`(침대), `desk-basic-set`(책상·의자 세트)는 최초 기본 지급하되 **숨기기(보관함 회수) · 위치 이동 · 다른 가구로 커스텀 교체**를 모두 허용합니다.
   - 침대·책상을 모두 숨긴 상태에서도 저장/불러오기가 정상 동작하고, 기본 배치 초기화 시 원래 좌표로 복귀해야 합니다.
3. **5단 빈 책장 필수 보호 규칙 반영 (`bookshelf-5tier`):**
   - **숨기기 불가 · 삭제 불가:** 클라이언트 UI와 상태 저장 검증 양쪽에서 방 안 최소 1개 책장을 강제 유지합니다. 꾸미기 서랍 카드에 잠금 배지를 표시하고 시도 시 `"학습 도서 보관을 위해 책장은 숨기거나 삭제할 수 없어요"` 안내를 띄웁니다.
   - **다른 가구에 가려지기 불가:** 책장 본체 타일(`2×1`)을 뒷벽에 밀착 배치하고, 정면 앞쪽 1~2칸 버퍼 타일을 **전면 시야 보호 구역(No-Occlude Zone)**으로 지정해 다른 바닥 가구 배치·이동 시도 시 `"책장이 가려지는 위치에는 배치할 수 없어요"` 안내와 함께 차단합니다.
4. **전체 검증 및 프리뷰 확인:**
   - 위 정책 테스트 케이스를 `src/test/project-quest-v1-qa.test.ts`에 추가합니다.
   - `node design-system/kit.mjs --check`, `bun test`, `npm test`, `npm run build`, `node scripts/quest-permissions/run.mjs` 통과 및 Vercel 프리뷰 시각 검수를 완료합니다.

## 6. 확인이 필요한 항목
- 작성된 SQL 마이그레이션 2종이 실제 운영 Supabase DB에 적용되었는지 여부 (미적용 상태일 가능성 높음 — `main` 병합 전 확인 필요).
- 책장 위치 정책 최종 선택: 뒷벽 고정 좌표 잠금(이동 불가) vs 뒷벽을 따라 좌우 이동 허용(보호 구역 연동).
- 오프라인 VM 환경에서 미실행했던 `npm test`(React Testing Library 전체 스위트), `npm run build`(Vite 프로덕션 빌드), `node scripts/quest-permissions/run.mjs`(DB 권한 검증) 실행 여부.
