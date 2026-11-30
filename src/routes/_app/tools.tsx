import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { LifecycleShortcut } from "@/components/LifecycleShortcut";
import { PageTitle } from "@/components/lms";
import { useAuth } from "@/lib/auth";
import { aiStudioTutorialUrl } from "@/data/yedi-learning-links";

export const Route = createFileRoute("/_app/tools")({
  head: () => ({
    meta: [
      { title: "APPS · 도구 모음 | K-Move LMS" },
      { name: "description", content: "Gemini, Google AI Studio 및 한국어 튜토리얼 등 수업·실습용 도구 모음" },
      { property: "og:title", content: "APPS · 도구 모음" },
      { property: "og:description", content: "Gemini, Google AI Studio 및 한국어 튜토리얼 등 수업·실습용 도구 모음" },
    ],
  }),
  component: Tools,
});

const TOOLS = [
  { name: "Figma", url: "https://www.figma.com/", desc: "화면·프로토타입·디자인 시스템 설계" },
  { name: "Stitch", url: "https://stitch.withgoogle.com/", desc: "AI를 활용한 화면 디자인 초안" },
  { name: "GitHub", url: "https://github.com/", desc: "Git 저장소 및 소스코드 변경 이력 관리" },
  { name: "Supabase", url: "https://supabase.com/", desc: "데이터베이스·인증·파일 저장 기능" },
  { name: "Vercel", url: "https://vercel.com/", desc: "웹 서비스 배포·미리보기·운영" },
  { name: "Gemini", url: "https://gemini.google.com/", desc: "프로젝트 설명과 소개문 초안 작성" },
  {
    name: "Google AI Studio",
    url: "https://aistudio.google.com/",
    desc: "프롬프트 실험과 웹 포트폴리오 제작",
  },
];

function Tools() {
  const { isStudentPreview } = useAuth();
  const toolLinks = [
    ...TOOLS,
    {
      name: "Google AI Studio · 인터랙티브 한국어 튜토리얼",
      url: aiStudioTutorialUrl(isStudentPreview),
      desc: "Design by YEDI · 모델, Thinking level, Tools 등 설정을 직접 체험하는 실습용 모의 사이트",
    },
  ];
  return (
    <>
      <header className="mb-7 border-b border-border pb-5">
        <PageTitle title="APPS" description="도구 모음 · 수업과 실습에 사용하는 AI·디자인 도구를 빠르게 열고 활용합니다." />
      </header>
      <LifecycleShortcut context="reference" />
      <div className="divide-y divide-border border-y border-border bg-card">
        {toolLinks.map((t) => (
          <a
            key={t.name}
            href={t.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-28 items-center justify-between gap-5 px-5 py-6 transition-colors hover:bg-muted sm:px-7"
          >
            <span>
              <span className="block text-lg font-semibold">{t.name}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{t.desc}</span>
            </span>
            <ExternalLink
              className="h-5 w-5 shrink-0 text-foreground"
              aria-label="새 탭에서 열기"
            />
          </a>
        ))}
      </div>
    </>
  );
}
