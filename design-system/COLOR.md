<!-- prettier-ignore-start -->

# 색과 서체 · v1.0.0

방은 따뜻한 목재와 밝은 벽을 크게 잡는다. 작은 별, 조명, 쿠션 등 시선을 모을 곳에만 노란색을 쓴다. 각 HEX 값은 재질별 기준 색이다. 하이라이트와 음영은 같은 재질 안에서 조절한다.

| 아트 토큰 | 용도 | sRGB |
| --- | --- | --- |
| espresso | 외곽선 | #3A0F08 |
| chestnut | 원목 음영 | #894A3A |
| maple | 원목 | #F8AB64 |
| cream | 벽 | #F9E4D3 |
| blue | 패브릭 | #778ECE |
| butter | 별과 조명 | #FCD350 |
| leaf | 잎 | #93B64D |
| highlight | 빛 | #FAF7F1 |

## 현재 운영 UI

[Quest 스타일](../src/quest/app/globals.css)의 :host 변수를 우선 사용한다. [폰트](../src/quest/app/fonts.css)는 제목·버튼에 Galmuri11(QuestPixel), 본문·검색·긴 설명에는 Pretendard(QuestSans)를 쓴다. 테두리는 2~3px, 키보드 포커스는 3px 외곽선과 3px 간격을 유지한다. 작은 아이콘 버튼에도 접근 가능한 이름을 둔다.

| 토큰 | 값 |
| --- | --- |
| --ink | #232941 |
| --soft | #56617A |
| --stroke | #303650 |
| --sky | #EDF5FF |
| --link | #265BC6 |
| --pixel | QuestPixel |
| --base | QuestSans |
| 포트폴리오 | #386FE6 |
| 프로젝트 1~7 | #FF796B · #FFB657 · #FFDA54 · #65D6A2 · #48C5CD · #70A5F0 · #BD91EE |

진행 상태는 색과 문구를 함께 쓴다. 기존 차트와 SHOP이 같은 색을 다른 의미로 사용하지 않게 점검한다. 방의 목재색은 UI 글자색과 분리한다.

원본은 [tokens.json](tokens.json)이다. 이 표는 kit.mjs로 갱신한다.

<!-- prettier-ignore-end -->
