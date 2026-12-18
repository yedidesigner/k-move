# PROJECT QUEST · STEP 11 따라쓰기 노트

2026년 12월 18일 · K-MOVE 개발 인수인계

## 먼저 확인할 화면

[따라쓰기 바로 체험](https://k-move-q5nphi88c-yedi3.vercel.app/?notebook) · [학생 도서관](https://k-move-q5nphi88c-yedi3.vercel.app/?library) · [강사 체험](https://k-move-q5nphi88c-yedi3.vercel.app/?teacher&library) · [학습자료](https://k-move-q5nphi88c-yedi3.vercel.app/?resources) · [410권 소장 체험](https://k-move-q5nphi88c-yedi3.vercel.app/?collection)

[Google Drive 개발 폴더](https://drive.google.com/drive/folders/19hWeLM0SkXkl8LNofUanhTSrobY3Szt9)에 [PROJECT_QUEST_STEP11_QA.zip](https://drive.google.com/file/d/1hC13nOsydPEM_Qxu3DXUKz2w-p2BL-Zq/view?usp=drivesdk)과 이 문서를 함께 보관한다. 오프라인 테스트는 ZIP을 모두 풀고 폴더 안의 `index.html`을 열어 ‘따라쓰기 바로 체험’을 누른다. 이미지와 글꼴 폴더를 HTML과 같은 위치에 둔다.

### 바로 체험

‘Grid of cards layout’이 첫 책이다. 가상 계정에는 열람을 마친 410권의 기본 목록과 1,500P를 준비했다. 처음에는 소장 도서가 없다. 일반 학생 체험, 강사 편집 목록, 전체 소장 체험과 분리된다. 같은 브라우저에서 이미 보상을 받은 책을 다시 열면 소장 안내가 나온다. 다음 책으로 바꿔 다른 문장을 체험할 수 있다.

1. ‘카트’를 입력해 첫 글자만 초록색으로 남는지 확인한다. ‘트’를 지우고 ‘드’를 입력하면 강조가 다시 진행된다.
2. 문장을 이어 쓰면 다음 글자 밑줄과 진행률이 이동한다. 여러 문장을 한 입력란에서 이어 쓸 수 있다. 가운뎃점이 필요한 위치에는 기호 버튼이 나타난다. 잘못 지운 내용은 다음 입력 전 ‘되돌리기’로 복원한다.
3. 입력 도중 다른 책을 열었다가 원래 책으로 돌아오거나 같은 탭에서 새로고침한다. 확정한 초안이 남는다.
4. 마지막 글자까지 맞으면 ‘적용 퀴즈 풀기’가 열린다. 한글 조합이 아직 진행 중이라면 띄어쓰기 키로 마지막 글자를 확정한다. 오답 후 ‘따라 쓴 문장 다시 보기’로 입력 내용을 확인할 수 있다. 정답을 맞히면 해당 가상 계정에 보상이 한 번 지급된다.

### 일반 학생 흐름

학생 도서관에서 ‘도서 검색’으로 책을 연다. 마지막 쪽의 ‘다 읽었어요’ 또는 책 모서리 넘김으로 노트를 연다. 기본 활성 열람 시간은 용어집 25초, 학습자료 60초다. 읽기 시간이 부족할 때는 안내 문구가 표시된다. 기존 퀴즈와 보상 규칙을 그대로 사용한다. 강사 편집의 반영 여부는 이 일반 학생 화면에서 확인한다.

## 구현 체크리스트

| 단계 | 구현 및 검증 |
| --- | --- |
| 11-1 | 독서 완료 후 노트로 전환한다. 책으로 돌아갔다가 노트나 퀴즈를 다시 열 수 있다. |
| 11-2 | Soft Ivory 줄노트 위에 원문을 놓고 아래에는 같은 글자 크기와 줄 간격의 입력란을 뒀다. 부엉이는 기존 에셋을 사용한다. |
| 11-3 | 처음부터 일치한 부분에 초록색 밑줄을 채우고 다음 글자에 표시를 둔다. 틀린 글자 뒤에 더 입력해도 진행률이 올라가지 않는다. |
| 11-4 | 한글 조합 중 오류와 완료 처리를 유보한다. 기존 공백·영문 대소문자·유니코드 정규화 규칙을 유지한다. |
| 11-5 | 현재 문장 번호, 전체 문장 수, 글자 진행률, 완료 안내를 표시한다. 지우기와 직전 삭제 되돌리기를 제공한다. |
| 11-6 | 키보드로 보이는 높이가 줄면 원문과 입력란을 함께 줄이고 현재 글자를 따라간다. 입력 글꼴은 최소 16px이다. |
| 11-7 | 탭·프로필·자료 유형·도서별 초안, 퀴즈, 보상, 소장 중복 방지에 기존 모듈을 연결했다. |
| 11-8 | 용어집 380권과 학습자료 30권의 원문, 입력 판정, 퀴즈 진입을 두 화면 폭에서 검사했다. |

## 테스트 결과

| 검사 | 결과 |
| --- | --- |
| 단위 테스트 | Quest 9개 파일 62건 통과. 이 중 노트 전용 6건 |
| 기본 원문 | 총 410권, 공백 제외 30,617자. 가장 긴 원문은 공백 포함 126자로 기존 140자 제한 안에 모두 들어간다. |
| 노트 전체 검사 | 320×568과 1366×840 각각 410권. 오타·복구·완료·퀴즈 보기 3개·가로 넘침 통과. 가운뎃점 포함 150권에서 기호 버튼도 확인했다. |
| 한글 입력 | Chromium 조합 이벤트로 자모 입력, 잘못된 받침, 오타 수정, 마지막 글자 확정 전 완료 차단, 초안 복원과 자료별 분리 확인 |
| 좁은 화면 | 320×304로 표시 영역을 줄인 상태에서 현재 원문 표시와 입력란이 함께 보이는지 확인 |
| 보상 | 실제 시간으로 용어집 ‘Call-to-action’ 25초·10P, 학습자료 ‘질문부터 줄이는 폼 설계’ 60초·30P 확인. 오답, 재열람, 재시도, 책 한 권 지급, 새로고침 후 기록 유지와 별도 체험 계정 분리 확인 |
| 독서 회귀 검사 | ZIP 재압축 해제 후 모바일 4,194쪽, PC 2,926쪽. 빈 쪽·범위 초과·이미지 오류 0건. 책장 7개 너비, B01, 가상 프로필 15개, 410번째 책 복습, 지도 2종, AI 강의 20장 통과 |
| 코드 검사 | 프리뷰 의존 소스와 노트 모듈의 TypeScript 검사 통과. 변경 TS·TSX ESLint 오류 0건, React Fast Refresh 관련 경고 14건 |
| 온라인 확인 | 정적 프리뷰 5개 주소 HTTP 200. 바로 체험 응답은 로컬 HTML 전체와 일치하고 뒤에 Vercel 도구 스크립트 태그가 추가됐다. 연결 차단 CSP와 백엔드 주소 미포함 확인 |

상호작용은 로컬 Chromium에서 검증했다. 모든 도서는 퀴즈 진입까지 확인했고 정답 채점과 보상은 대표 도서로 확인했다. 실제 iOS Safari와 Android 키보드, 하드웨어 키보드별 조합 확정 동작은 추가 확인 대상이다.

## 개발 연결과 재현

- [Draft PR #61](https://github.com/yedidesigner/k-move/pull/61)의 `f22f84c9abab8e9c27ddf256f209113929b46f88`에서 시작했다. [STEP 11 개발 브랜치](https://github.com/yedidesigner/k-move/tree/feature/quest-notebook-step11)는 `feature/quest-book-step10`을 기준으로 한다.
- [테스트 포함 기능 커밋](https://github.com/yedidesigner/k-move/commit/b463fa3ae790c9754a59f793b47e9fe81d7e9d09)과 [정적 프리뷰 전용 설정](https://github.com/yedidesigner/k-move/commit/e616550cfd74129e4df03728d83aaa20ac882949)을 구분했다. `preview/quest-notebook-step11`에서만 정적 전용 설정을 쓴다. 운영 빌드를 차단하고 백엔드·인증을 오프라인 모듈로 대체했다.
- 판정은 `src/quest/lib/notebook.ts`, 화면은 `src/quest/app/TypingNotebook.tsx`와 `typing-notebook.css`, 전환과 보상은 `LibraryMissionPanel.tsx`와 `LibraryLesson.tsx`에 있다. 바로 체험 계정은 `scripts/quest-preview/notebook-fixture.ts`에서만 생성한다.
- 임시 입력은 현재 탭의 세션 저장소를 사용한다. 탭을 닫거나 프리뷰 주소가 달라지면 초안이 이어지지 않을 수 있다. 포인트와 소장 정보는 해당 브라우저의 가상 계정에 귀속된다. 운영 학생 데이터 변경, main 병합, 운영 배포와 DB 변경은 없다.
- `node scripts/quest-preview/build.mjs`로 정적 앱을 만든다. Playwright Chromium에서 `node scripts/quest-preview/notebook-smoke.cjs`와 `node scripts/quest-preview/notebook-audit.cjs`를 실행한다. 별도 Chromium을 쓰면 `CHROMIUM_PATH`를 지정한다. 기본 경로 대신 압축을 푼 HTML 경로를 첫 인자로 줄 수 있다.
- ZIP SHA-256 `eca03e1d5d0c499981ac2c9625b33d02ce3005632d85f8b81b638794a70695eb`

## 다음 검토

실기기에서 한글을 연속으로 입력하며 다음 글자와 키보드 사이의 간격을 확인한다. 초록색 강조와 오타 안내의 대비, 긴 문장 전환 시 원문 스크롤 속도도 함께 검토한다. 신규 디자인이나 보상 변경은 확정하지 않았다.
