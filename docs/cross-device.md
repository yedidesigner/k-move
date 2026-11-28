# 맥북과 그램에서 K-MOVE 작업 이어가기

두 컴퓨터 모두 각자의 로컬 폴더에서 같은 GitHub 브랜치 `design/liquid-glass-v3`를 사용합니다. 처음 설치하는 명령은 [프로젝트 README](../README.md)에 있습니다. GitHub에 변경 사항을 올릴 때는 해당 저장소에 쓰기 권한이 있는 계정으로 기기별 Git 인증을 마칩니다.

## 작업을 넘길 때

1. 기기에서 작업을 시작할 때 `git status -sb`로 브랜치와 저장하지 않은 변경을 확인하고 `git pull --ff-only`를 실행합니다.
2. `package-lock.json`이 바뀌었거나 처음 내려받은 기기라면 `npm ci`를 실행합니다. 각 운영체제에 맞는 의존성이 설치됩니다.
3. 작업을 마치면 `git diff`를 검토하고 변경한 파일만 `git add`로 선택한 다음 `git commit`과 `git push`를 실행합니다.
4. 다른 기기에서 1단계로 이어갑니다. 양쪽에 각자 저장한 변경이 있어 fast-forward가 거절되면 각 변경을 보관한 뒤 병합합니다. 작업 이력은 `git log --oneline --decorate`로 볼 수 있습니다.

## 실행할 화면

| 작업 | 명령 | 열 위치 |
| --- | --- | --- |
| v3 디자인 검토 | `npm run design:review` | [시안 비교](http://127.0.0.1:4178/__design/)에서 학생·강사 예시 화면을 엽니다. 예시 데이터는 읽기 전용입니다. |
| 이전 디자인 비교 | `npm run design:legacy` | [6주차 수정 전후](http://127.0.0.1:4177/compare.html) 또는 [테마별 비교](http://127.0.0.1:4177/themes.html)를 엽니다. |
| 실제 LMS 개발 | `npm run dev` | 터미널에 표시된 주소를 엽니다. 실제 인증·제출은 소유자의 Supabase 프로젝트와 연동됩니다. |
| 앱 빌드·테스트 | `npm run build`, `npm test` | macOS와 Windows에서 같은 npm 스크립트를 사용합니다. |

디자인 검토용 두 서버는 별도 운영 키 없이 실행됩니다. 실제 LMS 연동에는 기기별 `.env.local`에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`를 설정합니다. 브라우저용 키는 publishable 키를 사용합니다. 로그인 세션·워크북에 입력 중인 브라우저 초안은 기기별로 보관되며, 실제 제출 자료는 Supabase에서 관리합니다.

## AI 도구에서 이어가기

체크아웃한 저장소 루트를 Codex 또는 Cursor로 엽니다. [AGENTS.md](../AGENTS.md)에 운영 브랜치, 인증, 권한, 수업 데이터 규칙이 있습니다. 새 채팅에는 현재 브랜치와 작업 목표를 알려주면 파일과 커밋을 기준으로 이어갈 수 있습니다.

> AGENTS.md와 현재 브랜치의 최근 커밋을 확인해 줘. design-review/v3에 저장한 세 시안이 최신 검토본이야. 작업 트리의 변경을 확인하고 여기서 이어가 줘.

[프로젝트 스킬 16개](../.agents/skills)는 `jakubkrehel/skills`의 커밋 `672ae44`에서 가져온 버전입니다. [원본](https://github.com/jakubkrehel/skills/tree/672ae44ace6aaed65b86cbb1e2fd6fbea0e79578) · [MIT 라이선스](licenses/jakubkrehel-skills-MIT.txt)

## 디자인 작업 내역

- **261127** — 6주차 워크북의 시트 제출 바로가기, 유형별 프롬프트 복사, 조사 상태 선택 문구를 개선했습니다.
- **Apple 및 Liquid Glass** — 초기 Apple 테마, 색상형·기본형, 탭 드래그와 글꼴을 적용한 `LiquidGlass_v2`를 이전 비교 페이지에서 확인할 수 있습니다.
- **v3.1 리딩 · v3.2 보드 · v3.3 포커스** — 로그인, 탐색 구조, 학생·강사 홈, 수업 목록과 워크북을 세 가지 레이아웃으로 구현했습니다. 7개 장면의 데스크톱·모바일 캡처와 드래그 녹화를 v3 폴더에 보관했습니다. 첫 방문 기본 검토본은 v3.3입니다.
