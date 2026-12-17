# PROJECT QUEST · STEP 09 펼쳐 읽는 마을 도서관

2026년 12월 17일 · K-MOVE 개발 인수인계

[학생 도서관](https://k-move-82l39lypx-yedi3.vercel.app/?library) · [410권 소장 체험](https://k-move-82l39lypx-yedi3.vercel.app/?collection) · [강사 체험](https://k-move-82l39lypx-yedi3.vercel.app/?teacher&library) · [학습자료 검색](https://k-move-82l39lypx-yedi3.vercel.app/?resources)

[Google Drive](https://drive.google.com/drive/folders/1NFQh2KnMfE0nDzU2_XcUYnfUcDJYdvCq)에 [PROJECT_QUEST_STEP09_QA.zip](https://drive.google.com/file/d/1J6HFd3pvV86245GyadsGvewPrJJar7wZ/view?usp=drivesdk), [PROJECT_QUEST_STEP09_Reader.png](https://drive.google.com/file/d/1BLkujDb2sxfxyBJ5oyyeu5zXOiCu21Qw/view?usp=drivesdk)와 이 문서를 함께 보관했다. 오프라인에서는 ZIP을 전부 풀고 index.html을 열어 ‘도서관 바로가기’를 누른다.

## B01 서가 변경 · 최신 수정본

- [B01 수정본 폴더](https://drive.google.com/drive/folders/1Bk5c9uqCf2Q_t4tmgvMkVttKzOq3pyzf)에 [PROJECT_QUEST_STEP09_B01_QA.zip](https://drive.google.com/file/d/10TiR0hHCDgqnwW0_QAJpdbdoG6djtmVQ/view?usp=drivesdk)과 수정한 인수인계 문서를 보관했다. 위의 기존 ZIP과 화면은 변경 전 기록이다.
- 기본 공개 목록에서 가운데 B 책장의 첫째 칸 B01은 바이브 코딩·AI 25권, 여섯째 칸 B06은 UX·UI 개념 24권이다. B02~B05와 A·C 책장, 칸별 도서 순서는 유지했다.
- 서가 순서만 바꿨다. 서가 확대 화면과 검색 결과는 같은 배치 정보를 사용한다. 도서 ID와 소장, 포인트, 책갈피 저장 방식은 그대로다. 새 프리뷰 주소와 이전 주소의 브라우저 저장 공간은 따로 관리된다.
- 수정 후 TypeScript 검사, 변경 파일 린트와 Quest 테스트 84건을 통과했다. Chromium 7개 화면 너비에서 410권의 정렬과 B01 확대, API 및 AI 핵심 검색 결과의 위치를 확인했다. 독서와 가상 학생 15명 소장 체험 검사도 통과했다.
- 수정본 ZIP SHA-256은 `e663695b17303c3a8a4b6f343f423e7723e9fcb9d56f1b9b0e583a75cf51caef`이다. [Draft PR #58](https://github.com/yedidesigner/k-move/pull/58)의 변경이며 전용 프리뷰 커밋은 `cc04036`이다.

## 첫 독서와 복습

1. 가운데 파란 책장의 B02 ‘리서치·인터랙션’ 칸에서 09번 《질문부터 줄이는 폼 설계》를 선택하고 ‘펼쳐 읽기’를 누른다. 첫 화면 왼쪽은 제목과 도입, 오른쪽은 첫 번째 학습 단원이다. 작은 화면에서는 한 쪽씩 보인다.
2. 2쪽 상단 리본을 눌러 빨간색으로 바꾼다. 몇 쪽 더 읽고 ‘목차 → 책갈피로 이동 · 2쪽’을 누른다. 다시 누르면 리본을 뺄 수 있다. 한 권당 한 쪽에 표시할 수 있다.
3. 책갈피를 둔 채 다른 쪽에서 ‘← 책 고르기’로 돌아간다. 같은 책을 열면 읽던 쪽부터 시작한다. 다른 가상 학생에게는 내 책갈피와 읽던 위치가 보이지 않는다.
4. 같은 칸의 14번 《Call-to-action (CTA)》를 연다. 핵심 구조와 예시, 해설을 살펴보고 ‘학습 미션’으로 이동한다. 소장 체험에서는 같은 자리에 ‘복습 기록’이 표시된다.
5. PC는 아래 화살표와 키보드 좌우 키, 휴대폰은 화살표와 본문을 좌우로 미는 동작을 지원한다. 작은 화면에서 목록 모양은 목차, T 모양은 큰 글씨다. 강의·지도·입력창 안에서는 해당 도구의 조작을 우선한다.

## 구현 체크리스트

- [x] 기존 서가 세 개와 분류색, Soft Ivory, 코코아 선, 독서왕 부엉이를 재사용했다. 본문과 컨트롤은 실제 HTML이다. 새 이미지 에셋을 생성하지 않았다.
- [x] 가로 900px 이상에서는 두 쪽, 899px 이하나 큰 글씨 모드에서는 한 쪽을 기본으로 한다. 제본선, 종이 가장자리, 쪽 번호와 짧은 넘김 효과를 적용했다. 동작 줄이기 설정에서는 효과를 끈다.
- [x] 학습자료는 도입, 단원, 시각 예시가 있는 경우 해당 예시, 설계 판단, 적용과 참고 자료 순으로 구성했다. AI 핵심 강의와 서비스 개발 지도는 넓은 면을 단독으로 사용한다.
- [x] 용어집은 정의, 핵심 구조, 예시·실습, 해설 순서다. 실무 해설 원문이 없는 바이브 코딩 21권은 기존 예시와 질문을 ‘실무에서 생각해 보기’에 표시한다.
- [x] 마지막 열람 위치와 수동 책갈피를 각각 저장한다. 관련 책을 열었다 돌아오면 열어 둔 책과 스크롤, 실습이나 강의 상태를 유지한다.
- [x] 테스트 발행본과 기존 미션, 포인트, 보유 책, 방 배치 로직을 재사용했다. 쪽 넘김과 책갈피에 보상을 부여하지 않는다.

## 최초 STEP 09 검증 기록

| 항목 | 결과 |
| --- | --- |
| 자동 검사 | TypeScript 통과, Vitest 20개 파일 201건 통과. 이번 변경으로 추가된 린트 오류는 없다. 기존 StudyMaterials.tsx의 서식 지적 24건은 STEP 08과 일치한다. |
| 전권 열람 | Chromium 320px와 900px 각각에서 용어집 380권과 학습자료 30권의 전 쪽을 검사했다. 빈 본문, 이미지 디코딩 실패, 문서와 쪽의 가로 넘침은 0건이다. |
| 자료 구성 | 본문 134단원, 시각 예시 28개, 참고 자료 83개, 관련 용어 연결 224개가 표시됐다. 외부 참고 사이트 방문은 검사에 포함하지 않았다. |
| 독서 | 키보드와 터치, 목차 열기·닫기, 첫 쪽과 끝 쪽, 큰 글씨, 동작 줄이기, 책갈피 설정·복귀·해제, 새로고침 후 이어 읽기, 미션 초점 이동을 확인했다. |
| 실습 | 강의 슬라이드 20면, 지도 2종, 확대·전체화면, 관련 책에서 돌아왔을 때 위치와 슬라이드 복원을 확인했다. |
| 학습과 소장 | 용어 25초와 학습자료 60초를 실제로 기다렸다. 따라 쓰기, 오답·정답, 최초 10P·30P와 책 한 권, 복습과 기존 소장 유지를 확인했다. |
| 회귀 검사 | 320~1920px 7개 너비에서 기존 서가를 확인했다. 가상 학생 15명 전환, 91권 서재, 410권 소장, 강사 자료 30개 편집 양식, 테스트 발행·숨김·재공개, 상점과 작업실 저장·복원을 검사했다. |
| 개발 웹 | 학생·소장·강사 체험 주소 응답 200. 실제 웹 프리뷰에서 B02 09번을 열고 2쪽에 책갈피를 꽂은 뒤 3–4쪽에서 목차로 2쪽에 복귀했다. |
| 보관본 | ZIP 무결성 검사와 빌드 폴더 대조, 압축 해제본의 브라우저 검사 8종을 통과했다. Drive에 올린 ZIP과 PNG의 MD5가 로컬 원본과 일치한다. |

ZIP SHA-256은 `000eef3a8ab486d2a04f5abaf6146c848ffc9ee52b69f47cd949a68ae4302ce9`이다.

## 개발을 이어갈 때

- [STEP 08 Draft PR #57](https://github.com/yedidesigner/k-move/pull/57)의 `5ab77b5`에서 분기했다. 기능 브랜치는 `feature/quest-reading-step09`이며 검토 기준은 `feature/quest-library-shelves`다. 프리뷰 브랜치는 `preview/quest-reading-step09`이며 최초 커밋은 `467259a`다. 프리뷰 전용 vercel.json은 기능 변경에 포함하지 않았다.
- `src/quest/app/BookPages.tsx`에서 쪽 구성, `BookReader.tsx`에서 조작과 이동, `Frontispiece.tsx`와 `book-reader.css`에서 첫 면과 종이 표현을 담당한다. `LibraryLesson.tsx`는 기존 미션과 본문을 연결한다. 공용 StudyMaterials와 GlossaryLearningLesson의 기본 LMS 동작은 유지했다.
- `src/quest/lib/reader.ts`는 시험 환경 식별자와 자료 종류·ID를 조합해 `quest:reader:v1:` 아래 `last`와 `bookmark`만 기록한다. 오프라인 체험은 브라우저 로컬 저장소, tab 환경은 탭 저장소를 사용한다. 학생 학습 기록과 소장품의 저장 구조는 바꾸지 않았다. 이미지 교체 시 자료 ID와 단원 ID를 유지한다.
- 전용 정적 빌드는 `node scripts/quest-preview/build.mjs`로 생성한다. Playwright와 Chromium이 있는 환경에서 `node scripts/quest-preview/reader-smoke.cjs`를 실행한다. 같은 폴더의 library-audit, resources-audit, library-smoke, resources-smoke, collection-smoke, shelves-smoke, smoke도 각각 .cjs로 실행한다. 두 audit 검사의 인수는 index.html 경로와 화면 너비다. 기본 너비는 320px이다.
- 프리뷰에서 외부 API 연결을 차단했다. 운영 LMS 로그인과 DB를 사용하지 않는다. main 병합, 운영 배포, 실제 학생 데이터 변경, 유료 결제를 진행하지 않았다.

## 다음 검토 사항

- PC의 제본 음영과 본문 여백, 휴대폰의 글자 크기와 하단 조작부, 넘김 속도를 디자인 검토 대상으로 남긴다. 실제 iPhone Safari와 Android 기기에서는 아직 확인하지 않았다.
- 페이지 단위는 내용의 단원이다. 긴 단원과 실습은 세로로 스크롤한다. 문장별 위치나 실습 입력을 새로고침 이후까지 복원하지 않는다. 단원 순서를 바꾸면 같은 번호가 다른 내용을 가리킬 수 있어 대규모 원고 개편 전에는 고정 단원 ID를 검토한다.
- 다른 주소, ZIP, 기기 간에는 기록을 동기화하지 않는다. 저장소를 사용할 수 없으면 읽던 위치가 저장되지 않는다는 안내를 표시한다. 가상 강사 편집 테스트에는 실제 학생 정보를 입력하지 않는다.
