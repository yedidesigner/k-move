# K-MOVE　/　Project Quest 디자인 시스템

**제작할 물건을 하나 고른 뒤 필요한 기준 이미지만 사용하세요.** 빈 방은 구조, 두 시트는 가구와 소품의 형태, 현재 아바타는 캐릭터 비율의 기준입니다. 학습자 자료나 LMS 전체를 이미지 생성 도구에 올릴 필요가 없습니다.

| [기본형](references/room-basic.png) | [복층형](references/room-loft.png) | [가구 12종](references/furniture.png) | [소품 16종](references/decor.png) | [기본 아바타](../public/quest/base-smile.webp) |
| ----------------------------------- | ---------------------------------- | ------------------------------------- | --------------------------------- | ---------------------------------------------- |
| ![단층](references/room-basic.png)  | ![복층](references/room-loft.png)  | ![가구](references/furniture.png)     | ![소품](references/decor.png)     | ![아바타](../public/quest/base-smile.webp)     |

## Gemini에서 바로 시작하기

**일반 채팅**　[프롬프트 모음](PROMPTS.md)의 원하는 블록 하나를 복사합니다. 대상 한 줄만 바꾸고 해당 블록 위의 이미지 링크에서 원본을 내려받아 함께 첨부합니다. 예를 들어 책상은 가구 시트, 빈 기본형, 캐릭터 3장을 씁니다. 채팅을 바꾸거나 기준이 갱신되면 최신 파일을 다시 첨부합니다.

**등록된 설정으로 작업**　[Gemini 사용자 설정](https://gemini.google.com/customize/skills)에서 `k-move-project-quest`를 열고 **기능 작업 → 지금 사용**을 선택합니다. 채팅 입력창에 이름이 표시되면 “왼쪽 벽에 걸 원목 창문 한 점을 만들어 줘”처럼 요청하세요. 다른 계정에 등록하거나 버전을 교체할 때는 [웹 설정 원본](GEMINI_WEB.md)과 [제작 지침](GEM.txt), 기준 이미지 5장을 사용합니다. 웹에 첨부한 파일은 별도 사본입니다.

**Gemini CLI**　저장소 루트에서 세션을 열면 [GEMINI.md](../GEMINI.md)가 기존 [AGENTS.md](../AGENTS.md)를 가져옵니다. 아래 명령은 필요한 이미지와 공통 규격을 읽어 생성용 프롬프트를 작성합니다. 자동 결제, 이미지 API 호출, 커밋, 배포는 포함하지 않습니다.

```text
/quest:furniture 원목 책상 한 점, 앞면은 왼쪽 아래, 3×2칸
/quest:decor 레몬색 데스크 조명
/quest:wall 오른쪽 벽에 달 4칸 창문
/quest:finish 옅은 세로줄 벽지
/quest:basic 크림색 벽을 연한 민트로
/quest:loft 계단과 난간 유지, 밝은 참나무로
/quest:review furniture design-system/drafts/furniture-maple-desk-sw-v01/furniture-maple-desk-sw-v01.png
```

명령이 보이지 않으면 세션에서 `/commands reload` 뒤 `/commands list`를 실행합니다. 마지막 명령은 시안을 만든 후 실제 파일 경로로 바꿔 사용합니다. [CLI 문맥](https://geminicli.com/docs/cli/gemini-md/) · [사용자 명령](https://geminicli.com/docs/cli/custom-commands/) · [웹의 GitHub 가져오기 제한](https://support.google.com/gemini/answer/16176929?hl=ko)

## 공통 기준

| 작업                           | 먼저 볼 자료                     |
| ------------------------------ | -------------------------------- |
| 그림체, 조명, 캐릭터           | [아트 디렉션](ART_DIRECTION.md)  |
| 컬러, UI, 글꼴                 | [색과 서체](COLOR.md)            |
| 그리드, 방향, 가구 비율        | [공간 규격](ISOMETRIC.md)        |
| 파일 이름, 검수, 레이어        | [에셋 전달 규격](ASSET_RULES.md) |
| 숫자, 프롬프트 유형, 원본 경로 | [토큰과 제작 유형](tokens.json)  |

## 관리와 내보내기

Node.js 22 이상에서 저장소 루트 기준으로 실행합니다. 외부 패키지, 계정, 환경 변수는 필요 없습니다.

```sh
node design-system/kit.mjs --check
node design-system/kit.mjs --export
```

`dist/K-MOVE_Gemini/`에 `START.html`과 원본 5장, Gemini 지침, 복사용 프롬프트가 생성됩니다. 폴더를 유지한 채 START.html을 브라우저에서 열면 됩니다. 이미지와 체크 결과는 외부로 전송되지 않습니다.

**수정 원본**은 `tokens.json`, `ART_DIRECTION.md`, `kit.mjs`와 원본 이미지입니다. 변경 시 버전을 올리고 공간·전달 문서도 대조합니다. `node design-system/kit.mjs --write`로 COLOR.md, PROMPTS.md, GEMINI_WEB.md, GEM.txt, 제작 명령 6개를 함께 갱신합니다. 검수 명령 review.toml은 수동 관리합니다. `--check`는 생성본 차이, 참조 경로·해상도, 기존 화면 색상·폰트 연결을 검사합니다.

시안은 최신 main을 기준으로 에셋 전용 브랜치에서 작업하고, 다른 작업과 분리해 PR로 검토합니다. 새 구조와 시험 시안을 런타임에 자동 연결하지 않습니다. 운영 자산은 기존 ID와 경로를 유지합니다.
