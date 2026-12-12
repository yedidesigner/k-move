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
    desc: "디자인 사조와 UX/UI·웹디자인 키워드 80개를 실제 사례로 탐색",
  },
] as const;
