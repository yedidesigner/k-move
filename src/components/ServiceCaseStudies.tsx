import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";
import { InstructorCaseImage } from "./InstructorCaseAssets";

const DIR = "/materials/service-cases/";
export const SERVICE_CASE_INDEX = "service-case-studies";

type Resource = { title: string; format: string; href: string };
const file = (title: string, format: string, name: string): Resource => ({
  title,
  format,
  href: DIR + name,
});
type CaseStudy = {
  id: string;
  title: string;
  kind: string;
  image: string;
  alt: string;
  question: string;
  summary: string;
  exercise: string;
  keywords: string;
  resources: Resource[];
};

export type InstructorCaseCatalog = {
  cases: CaseStudy[];
  sharedResources: Resource[];
  ticketResources: Resource[];
};

const ticket: CaseStudy = {
  id: "service-case-chroma",
  title: "Level 1 - 티켓예매",
  kind: "전시 예매",
  image: "Chroma_City_Artwork.jpg",
  alt: "도시의 색 전시에 사용하는 추상 색면 포스터",
  question: "관객이 예매한 표는 어떻게 입장권이 될까?",
  summary:
    "전시를 발견한 관객이 회차를 고르고 결제한 뒤 현장에서 표를 보여주기까지, 한 사람의 여정을 따라갑니다.",
  exercise:
    "결제는 끝났는데 표가 보이지 않는다면, 관객이 보는 화면과 운영자가 확인할 기록을 각각 그려 보세요.",
  keywords: "기초 도시의 색 티켓팅 티켓 예매",
  resources: [
    file("예매 서비스 제작 수업", "PDF", "KMOVE_Service_Lifecycle_Studio.pdf"),
    file("예매 서비스 블루프린트", "PDF", "KMOVE_Ticketing_Service_Blueprint.pdf"),
    file("예매로 배우는 개발 용어 107개", "PDF", "KMOVE_Ticketing_107_Terms.pdf"),
    file("모바일 예매 흐름 체험", "실습", "ticketing.html"),
    file("전시 포스터 보기", "JPG", "Chroma_City_Artwork.jpg"),
  ],
};

function visibleCases(catalog?: InstructorCaseCatalog) {
  return [ticket, ...(catalog?.cases ?? [])];
}

export function isServiceCaseGuide(id?: string, catalog?: InstructorCaseCatalog) {
  return id === SERVICE_CASE_INDEX || visibleCases(catalog).some((item) => item.id === id);
}

export function matchesServiceCase(query: string, catalog?: InstructorCaseCatalog) {
  const words = query.trim().toLowerCase().split(/\s+/);
  return visibleCases(catalog).some((item) => {
    const terms = `서비스 제작 사례 실습 ${item.title} ${item.kind} ${item.keywords}`.toLowerCase();
    return words.every((word) => terms.includes(word));
  });
}

function CaseImage({ item, className }: { item: CaseStudy; className: string }) {
  return item.id === ticket.id ? (
    <img src={DIR + item.image} alt={item.alt} className={className} />
  ) : (
    <InstructorCaseImage name={item.image} alt={item.alt} className={className} />
  );
}

type Navigate = (id: string | undefined) => void;
function GuideLink({
  id,
  navigate,
  className,
  children,
}: {
  id?: string;
  navigate: Navigate;
  className: string;
  children: ReactNode;
}) {
  return (
    <a
      href={id ? `/materials?guide=${id}` : "/materials"}
      className={className}
      onClick={(event) => {
        if (
          event.button === 0 &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.shiftKey &&
          !event.altKey
        ) {
          event.preventDefault();
          navigate(id);
        }
      }}
    >
      {children}
    </a>
  );
}

export function ServiceCaseShortcut({
  navigate,
  catalog,
}: {
  navigate: Navigate;
  catalog?: InstructorCaseCatalog | undefined;
}) {
  return (
    <GuideLink
      id={SERVICE_CASE_INDEX}
      navigate={navigate}
      className="mb-6 flex items-center justify-between gap-4 border border-border bg-card p-5 hover:bg-muted"
    >
      <div>
        <p className="text-xs font-semibold tracking-wider text-muted-foreground">
          VIBE CODING / CASE STUDIES
        </p>
        <h2 className="mt-2 text-lg font-semibold">서비스 제작 사례</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {visibleCases(catalog)
            .map((item) => item.title)
            .join(" → ")}
        </p>
      </div>
      <ArrowRight size={20} aria-hidden />
    </GuideLink>
  );
}

function ResourceList({ resources }: { resources: Resource[] }) {
  return (
    <ul className="divide-y divide-border border-y border-border">
      {resources.map((resource) => (
        <li key={resource.href}>
          <a
            href={resource.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-12 items-center justify-between gap-3 py-3 text-sm font-medium hover:underline"
          >
            {resource.title}
            <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
              {resource.format}
              <ArrowUpRight size={15} aria-hidden />
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function ServiceCaseStudies({
  id,
  navigate,
  catalog,
}: {
  id: string;
  navigate: Navigate;
  catalog?: InstructorCaseCatalog | undefined;
}) {
  const cases = visibleCases(catalog);
  const selected = cases.find((item) => item.id === id);
  const next = selected ? cases[cases.indexOf(selected) + 1] : undefined;
  return (
    <section className="study-shared study-page" aria-labelledby="service-cases-title">
      <nav aria-label="학습자료 위치" className="mb-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <GuideLink
          navigate={navigate}
          className="inline-flex min-h-11 items-center gap-2 hover:underline"
        >
          <ArrowLeft size={16} aria-hidden />
          학습자료 목록
        </GuideLink>
        {selected && (
          <GuideLink
            id={SERVICE_CASE_INDEX}
            navigate={navigate}
            className="inline-flex min-h-11 items-center hover:underline"
          >
            서비스 제작 사례 전체
          </GuideLink>
        )}
      </nav>
      <header className="mb-7 border-t-2 border-foreground pt-6">
        <p className="text-xs font-semibold tracking-wider text-muted-foreground">
          {selected
            ? `${selected.kind}${selected.id === ticket.id ? "" : " · 비공개"}`
            : "VIBE CODING / CASE STUDIES"}
        </p>
        <h1
          id="service-cases-title"
          className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl"
        >
          {selected?.title ?? "서비스 제작 사례"}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-7 text-muted-foreground">
          {selected?.summary ??
            "사용자가 누른 버튼 하나가 기획·디자인·개발·출시·마케팅·운영 팀의 어떤 일과 연결되는지 살펴봅니다."}
        </p>
      </header>
      {selected ? (
        <>
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div>
              <CaseImage item={selected} className="aspect-[4/3] w-full object-cover" />
              <h2 className="mt-4 text-xl font-semibold">{selected.question}</h2>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">{selected.exercise}</p>
            </div>
            <div>
              <h2 className="mb-3 text-lg font-semibold">수업 자료·실습</h2>
              <ResourceList
                resources={
                  selected.id === ticket.id && catalog
                    ? [...selected.resources, ...catalog.ticketResources]
                    : selected.resources
                }
              />
            </div>
          </div>
          <nav aria-label="다음 학습" className="mt-8 border-t border-border pt-3">
            <GuideLink
              id={next?.id ?? SERVICE_CASE_INDEX}
              navigate={navigate}
              className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold hover:underline"
            >
              {next
                ? `다음 수업 · ${next.title}`
                : catalog
                  ? "세 사례 비교 실습으로"
                  : "서비스 제작 사례로 돌아가기"}
              <ArrowRight size={16} aria-hidden />
            </GuideLink>
          </nav>
        </>
      ) : (
        <>
          <ol
            aria-label="서비스 제작 사례 학습 순서"
            className={catalog ? "grid gap-4 sm:grid-cols-3" : "max-w-lg"}
          >
            {cases.map((item) => (
              <li key={item.id}>
                <GuideLink
                  id={item.id}
                  navigate={navigate}
                  className="group block h-full border border-border bg-card hover:bg-muted"
                >
                  <CaseImage item={item} className="aspect-[16/10] w-full object-cover" />
                  <div className="p-4">
                    <p className="text-xs font-semibold text-muted-foreground">
                      {item.kind}
                      {item.id !== ticket.id && " · 비공개"}
                    </p>
                    <h2 className="mt-1 flex items-center justify-between gap-2 text-xl font-semibold">
                      {item.title}
                      <ArrowRight size={17} aria-hidden />
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.question}</p>
                  </div>
                </GuideLink>
              </li>
            ))}
          </ol>
          {catalog && (
            <section className="mt-8 max-w-3xl" aria-label="세 사례 비교 실습">
              <h2 className="mb-2 text-xl font-semibold">세 사례 비교 실습</h2>
              <p className="mb-3 text-sm leading-7 text-muted-foreground">
                각 사례에서 어떤 기록을 확인하고 사용자에게 무엇을 보여 줄지 적은 뒤 해설과
                비교하세요.
              </p>
              <ResourceList resources={catalog.sharedResources} />
            </section>
          )}
        </>
      )}
    </section>
  );
}
