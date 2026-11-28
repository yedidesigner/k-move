# K-MOVE 디자인 LMS

학생용 수업·워크북·시트 제출과 강사용 피드백을 제공하는 LMS입니다. 맥북과 그램에서 이어서 개발하는 작업 브랜치는 `design/liquid-glass-v3`입니다. `main`은 운영 및 Lovable 연결 브랜치입니다.

## 새 컴퓨터에서 시작하기

Git과 Node.js 24를 설치한 뒤 macOS 터미널 또는 Windows PowerShell에서 실행합니다.

```sh
git clone --branch design/liquid-glass-v3 https://github.com/yedidesigner/k-move.git
cd k-move
npm ci
npm run design:review
```

학생·강사 예시 화면과 42개 캡처를 살펴볼 수 있습니다. [v3 로컬 비교 페이지](http://127.0.0.1:4178/__design/)

## 작업물과 기록

| 경로 | 내용 |
| --- | --- |
| [design-review/v3](design-review/v3) | v3.1 리딩, v3.2 보드, v3.3 포커스의 데스크톱·모바일 캡처와 탭 드래그 녹화 |
| [design-review/legacy](design-review/legacy) | 6주차 261127 수정 전후, Apple 및 Liquid Glass 테마의 기존 비교 화면과 캡처 |
| [AGENTS.md](AGENTS.md) · [프로젝트 스킬](.agents/skills) | Codex·Cursor에서 참조할 프로젝트 규칙과 디자인 스킬 16개 |
| [docs](docs) · [기기 간 작업 가이드](docs/cross-device.md) | 수업·연동·운영 문서, 로컬 환경 설정과 작업 인수인계 방법 |
| [src](src) · [supabase](supabase) | TanStack Start, React, TypeScript, Tailwind CSS 기반 앱과 백엔드 소스 |

이전 비교 화면은 `npm run design:legacy`로 실행합니다. [6주차 전후 비교](http://127.0.0.1:4177/compare.html) · [테마별 비교](http://127.0.0.1:4177/themes.html)

## 작업 이어가기

작업을 시작할 때 `git pull --ff-only`로 최신 커밋을 받고, 기기를 바꾸기 전에 변경 사항을 커밋하고 `git push`로 올립니다. Codex나 Cursor에서 열 폴더는 이 README와 `AGENTS.md`가 있는 `k-move`입니다. 운영 변경은 기존 [Lovable](https://lovable.dev) 연결을 통해 반영됩니다.
