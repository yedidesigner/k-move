/** Shared learning links; keep the session and Tools tutorial on the same source. */
export function aiStudioTutorialUrl(isStudentPreview = false) {
  const url = "/tutorials/google-ai-studio-v5.html?tools=7";
  return isStudentPreview ? url + "&preview=1" : url;
}

export const YEDI_DESIGN_LINKS = [
  {
    name: "AI ATLAS",
    url: "https://ai-atlas-yedi3.vercel.app/",
    desc: "AI 플랫폼별 특징·요금·용도를 비교하고 필요한 도구를 탐색",
  },
  {
    name: "YEJI DESIGN ARCHIVE",
    url: "/archive",
    desc: "디자인 스타일별 대표 이미지와 핀터레스트 검색어로 웹·UI 레퍼런스 찾기",
  },
] as const;
