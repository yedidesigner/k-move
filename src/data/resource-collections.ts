import type { StudyGuide } from "./study-materials";

export const LIFECYCLE_GUIDE_ID = "service-development-lifecycle";
export const RESOURCE_COLLECTIONS = [
  { id: "vibe", english: "VIBE CODING", korean: "바이브 코딩", summary: "서비스 개발 지도, 웹·앱 제작 흐름, 기술 간 관계와 실습 경로" },
  { id: "design", english: "DESIGN THEORY", korean: "디자인 이론", summary: "시각 디자인, 타이포그래피, 색채·레이아웃, 브랜딩·제작" },
  { id: "ux", english: "UX/UI DESIGN", korean: "UX/UI 디자인", summary: "사용자 경험, 리서치, 정보 구조, 인터랙션, 디자인 시스템과 접근성" },
  { id: "ai", english: "AI KNOWLEDGE", korean: "AI 핵심 개념", summary: "AI 모델, 프롬프트·컨텍스트, AI 결과 검토와 활용" },
  { id: "practice", english: "PRACTICAL GUIDE", korean: "실무 가이드", summary: "제품 전략, 검증, 협업, 포트폴리오, 배포·운영과 수익화" },
] as const;
export type ResourceCollectionId = (typeof RESOURCE_COLLECTIONS)[number]["id"];

export function getResourceCollection(guide: Pick<StudyGuide, "id" | "topic">): ResourceCollectionId {
  if (guide.id === LIFECYCLE_GUIDE_ID || guide.topic === "vibe-coding") return "vibe";
  if (guide.topic === "ai-knowledge" || (guide.topic === "strategy" && guide.id.startsWith("ai-"))) return "ai";
  if (["visual", "production", "branding"].includes(guide.topic)) return "design";
  if (["foundations", "research", "interaction", "systems", "accessibility"].includes(guide.topic)) return "ux";
  return "practice";
}
