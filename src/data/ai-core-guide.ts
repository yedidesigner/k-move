import lecture from "./ai-core-lecture.json";

export const AI_CORE_ID = lecture.id;
export const aiCoreGuide = {
  id: AI_CORE_ID,
  topic: "ai-knowledge" as const,
  category: "AI 핵심 개념",
  title: lecture.title,
  summary:
    "프롬프트부터 커넥터까지, 네이티 영상의 15개 용어를 도식과 디자인 실습으로 익히는 강의입니다.",
  keywords: lecture.terms.flatMap((term) => [term.title, term.en]),
  intro: lecture.subtitle,
  objectives: [
    "영상의 15개 용어를 원래 순서로 설명한다.",
    "캐시, 컨텍스트 윈도우, 메모리, 지침의 역할을 구분한다.",
    "작업에 필요한 자료와 기능을 선택하고 결과를 근거와 대조한다.",
  ],
  sections: lecture.groups.map((title, group) => ({
    title,
    body: lecture.terms
      .filter((term) => term.group === group)
      .map((term) => term.title)
      .join(" · "),
  })),
  decision: {
    context: lecture.checks[0]![0]!,
    choice: "주최 측의 최신 공지를 확인합니다.",
    why: "날짜가 바뀌면 모델이 이전에 학습한 지식만으로 답하기 어렵습니다.",
    alternatives: "공지를 직접 읽거나, 관련 문단을 찾아 모델의 입력에 넣습니다.",
    validation: lecture.checks[0]![1]!,
  },
  exercise: {
    brief: lecture.checks[2]![0]!,
    deliverable: "보고서의 작업 순서와 외부 일정 자료를 확인하는 방법을 설명한 한 문단",
    criteria: ["스킬의 역할", "커넥터의 역할", "필요한 권한"],
  },
  pitfalls: [
    "답변의 문체만으로 사실 여부를 판단하기",
    "현재 대화의 맥락과 새 대화에 쓰는 메모리 혼동하기",
  ],
  relatedTermIds: ["vibe-prompt", "vibe-llm", "vibe-rag", "vibe-mcp"],
  references: [
    {
      title: lecture.source.title,
      location: `${lecture.source.creator} · 00:00–${lecture.source.duration}`,
    },
  ],
  sourceRefs: [],
};
