<!-- prettier-ignore-start -->

# 색과 서체 · v2.0.0

v2.0은 따뜻한 크림·아이보리 배경과 내추럴 우드, 진한 코코아 브라운 외곽선, 저채도 파스텔 포인트를 사용한다. 픽셀 폰트(Galmuri11)는 UI에서 제거하고 Pretendard(QuestSans)로 통일한다.

| 아트 토큰 | 용도 | sRGB |
| --- | --- | --- |
| outline | 코코아 브라운 외곽선 | #4A3528 |
| woodDark | 딥우드 · 음영 | #9E6F49 |
| woodLight | 내추럴 우드 | #D6A87C |
| cream | 크림 · 아이보리 배경 | #FBF7F0 |
| card | 크림 카드 배경 | #FFFDF9 |
| peach | 파스텔 피치 | #F2A69A |
| sage | 파스텔 세이지 | #9DD8C4 |
| sky | 파스텔 스카이 | #A6C9F4 |
| butter | 버터 옐로우 | #F5D782 |
| bookInk | 도서 표지 제목 잉크 | #25243A |

## 현재 운영 UI (v2.0)

[Quest 스타일](../src/quest/app/globals.css)의 :host 변수를 우선 사용한다. [폰트](../src/quest/app/fonts.css)는 CLASS LMS와 동일한 가독성을 위해 Pretendard(QuestSans)를 사용한다. 테두리는 1.5~2px 브라운/샌드 톤과 둥근 모서리(16~24px), 활성·비활성 버튼의 충분한 명도 대비를 유지한다.

| 토큰 | 값 |
| --- | --- |
| --ink | #4A3528 |
| --soft | #7A6355 |
| --stroke | #4A3528 |
| --card-border | #D8C7B4 |
| --bg | #FBF7F0 |
| --card | #FFFDF9 |
| --sky | #F4EFE6 |
| --link | #9E6F49 |
| --base | QuestSans |
| 포트폴리오 (간트차트 유지) | #386FE6 |
| 프로젝트 1~7 (간트차트 유지) | #FF796B · #FFB657 · #FFDA54 · #65D6A2 · #48C5CD · #70A5F0 · #BD91EE |

진행 상태는 색과 문구를 함께 쓴다. 기존 간트차트 팔레트(.portfolio, .tone0~6)는 v2.0에서도 그대로 보존한다.

원본은 [tokens.json](tokens.json)과 [ART_DIRECTION_V2.md](ART_DIRECTION_V2.md)이다. 이 표는 kit.mjs로 갱신한다.

<!-- prettier-ignore-end -->
