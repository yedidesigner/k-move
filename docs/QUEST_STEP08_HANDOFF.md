# PROJECT QUEST · STEP 08 마을 도서관

2026년 12월 17일 · K-MOVE 개발 인수인계

[학생 도서관](https://k-move-6xg36xjfx-yedi3.vercel.app/?library) · [410권 소장](https://k-move-6xg36xjfx-yedi3.vercel.app/?collection) · [강사 체험](https://k-move-6xg36xjfx-yedi3.vercel.app/?teacher&library) · [자료 검색](https://k-move-6xg36xjfx-yedi3.vercel.app/?resources)

[Google Drive 폴더](https://drive.google.com/drive/folders/1Q0vOP3btjXglBAHPbGeFfxgj6Vo9y0gf)에 [PROJECT_QUEST_STEP08_QA.zip](https://drive.google.com/file/d/1L3KT8OU9hSuHJo6KyoXy_Vr_ViWxvImV/view?usp=drivesdk)과 이 문서를 보관한다. 오프라인에서는 압축을 모두 풀고 index.html을 연 다음 상단 ‘도서관 바로가기’를 선택한다. 테스트 기록은 열어 본 주소와 브라우저 프로필에만 저장된다. STEP 07 프리뷰, 새 주소와 ZIP 사이에 가상 학생 기록은 자동으로 전송되지 않는다.

## 책을 고르는 방법

1. 가운데 파란 책장의 두 번째 칸인 B02 ‘리서치·인터랙션’을 누른다. 기본 발행본에서 09번은 ‘질문부터 줄이는 폼 설계’, 14번은 ‘Call-to-action (CTA)’다. 작은 화면에서는 책등을 좌우로 밀거나 표지 옆 화살표를 누른다.
2. 책등을 선택한 뒤 표지 또는 ‘펼쳐 읽기’를 누른다. ‘← 책 고르기’로 돌아와 선택이 유지되는지 확인한다. ‘전체 서가’를 누르면 세 책장이 다시 나온다.
3. ‘도서 검색’에서 제목이나 용어를 입력한다. 검색 결과의 작은 표지는 서가 코드와 칸 안의 순번을 표시한다. 소장 여부와 분류, 실습 여부로 좁힐 수 있다.
4. 소장 체험에서 ‘다시 읽기’와 ‘내 책장’을 확인한다. 강사 체험은 학생 체험과 같은 브라우저의 별도 탭에서 열어 테스트 자료를 수정한다. 공유되는 테스트 발행 목록을 바꾸면 책 수와 위치가 달라질 수 있다.

## 구현 체크리스트

- [x] STEP 07의 공개 자료 인덱스에서 410권을 읽는다. 가상 기본 목록은 학습자료 30권과 용어집 380권이다.
- [x] A 디자인과 포트폴리오 135권, B UX·UI와 기술 137권, C 리서치와 실무 138권을 기본 6단씩 배치한다. 주제에 따라 색을 묶고 각 칸에 코드와 한글 분류명을 함께 표시한다. 한 칸에 30권을 넘길 경우 단을 추가하고 미분류 자료는 C의 별도 칸에 둔다.
- [x] 책등의 높이, 기준선, 장식선을 공통 스타일로 고정한다. 확대 후 선택한 책은 위치를 유지하며 번호와 테두리로 구분한다. 칸별 권수에 따라 폭을 조정하며 적은 수량은 가운데 정렬한다.
- [x] 기존 QuestSans, 소프트 아이보리 배경, 코코아 윤곽선, 독서왕 부엉이와 공용 표지 원본을 사용한다. 추가 생성 이미지와 신규 결제는 없다.
- [x] 독서 화면, 관련 자료 이동, 필사, 퀴즈, 보상, 강사 공개 설정은 기존 로직을 사용한다. 마을 서가의 순번은 표시용이다. 학습 기록과 소장 키는 종류 및 원본 ID로 유지한다. 개인 책장, 작업실 가구, 아바타, 포인트 규칙을 변경하지 않았다.

## 실행 검증

| 검사 | 최종 결과 |
| --- | --- |
| TypeScript, 변경 TS·TSX ESLint, Vitest | 타입과 린트 오류 0건. 관련 테스트 18개 파일 188건 통과 |
| 서가 정렬 | Chromium 320×568, 390×844, 768×1024, 1024×768, 1366×768, 1440×900, 1920×1080에서 각각 책등 높이 한 종류, 410개 고유 키, 세 책장 동일 단의 상·하단 일치 |
| 확대·복귀 | 각 크기에서 7개 칸과 끝 책, 방향키, B02의 학습자료와 용어, 검색 위치, 복귀 확인 |
| 전체 열람 검사 | 320px에서 자료 30권 90탭과 용어 380권 1,140탭 확인. 빈 본문, 누락 이미지, 문서 가로 넘침 0건 |
| 학습과 보상 | 가상 계정으로 용어 25초와 학습자료 60초 열람, 필사, 오답·정답, 최초 10P·30P 및 각 1권, 복습과 소장 유지 확인 |
| 계정·기능 | 가상 학생 15명 전환, 410권·6,200P 보존, 개인 14번 책장, 91권 서재, 상점과 작업실 저장·복원, 강사 수정·비공개·재공개 확인 |
| 프리뷰 | 학생·강사·소장 주소 응답 200. 최종 웹 화면에서 세 책장과 CTA 약어 중복 제거 확인. 운영 백엔드 연결을 차단한 개발 전용 빌드 |

압축 해제본에서 scripts/quest-preview 아래의 shelves-smoke, library-audit, library-smoke, resources-audit, resources-smoke, collection-smoke, smoke 총 7개 .cjs 검사가 통과했다. ZIP SHA-256은 a0ac35a410ea676459a45c0ec3c6183b6eeab2e57e23248099df67d9a20d9b18 이다.

## 다음 개발자를 위한 메모

- 기준은 [STEP 07 PR #56](https://github.com/yedidesigner/k-move/pull/56)의 6cc951a다. 개발 브랜치는 feature/quest-library-shelves, 정적 프리뷰는 preview/quest-library-shelves다. 프리뷰 전용 vercel.json은 개발 PR에 포함하지 않는다.
- src/quest/lib/library-shelves.ts가 배치를 계산하고 src/quest/app/QuestLibrary.tsx가 검색, 선택, 본문 전환을 맡는다. 같은 폴더의 LibraryShelves.tsx와 library-shelves.css에서 책장 표현을 수정할 수 있다. 공용 이미지 경로는 src/quest/lib/v2-assets.ts에서 가져온다.
- 재검증 시 node scripts/quest-preview/build.mjs를 실행하고 Playwright와 Chromium이 설치된 환경에서 node scripts/quest-preview/shelves-smoke.cjs를 실행한다. 별도 브라우저 경로는 CHROMIUM_PATH로 지정할 수 있다.
- 검토할 디자인은 분류별 색 농도, 권수가 적은 C05의 양쪽 여백, 모바일 서가 라벨 크기다. 320px처럼 화면 높이가 짧은 경우 세로 스크롤이 필요하다. 확대 화면에서 긴 제목은 줄이고 선택 영역에 전체 제목을 표시한다.
- 실제 iPhone Safari와 Android 기기, 운영 계정 연동은 검증하지 않았다. main 병합, 운영 배포, 운영 DB 변경은 진행하지 않았다.
