import type { ReactNode } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react";

const DIR = "/materials/service-cases/";
const FIGMA = "https://www.figma.com/design/04jIsupw7lTp2beJOzmpks/K-MOVE-Vibe-Coding-Atlas";
const figma = (node: string) => `${FIGMA}?node-id=${node}`;
export const SERVICE_CASE_INDEX = "service-case-studies";
const indexGuide = `${DIR}KMOVE_Service_Case_Guide.pdf`;

type Resource = { title: string; format: string; href: string };
const file = (title: string, format: string, name: string): Resource => ({
  title,
  format,
  href: DIR + name,
});
const design = (title: string, node: string): Resource => ({
  title,
  format: "FIGMA",
  href: figma(node),
});

const cases = [
  {
    id: "service-case-chroma",
    level: "01 · 기초",
    name: "도시의 색",
    kind: "전시 예매",
    image: "Chroma_City_Artwork.jpg",
    alt: "도시의 색 전시에 사용하는 추상 색면 포스터",
    question: "관객이 예매한 표는 어떻게 입장권이 될까?",
    summary:
      "전시를 발견한 관객이 회차를 고르고 결제한 뒤 현장에서 표를 보여주기까지, 한 사람의 여정을 따라갑니다.",
    exercise:
      "결제는 끝났는데 표가 보이지 않는다면, 관객이 보는 화면과 운영자가 확인할 기록을 각각 그려 보세요.",
    resources: [
      file("예매 서비스 제작 수업", "PDF", "KMOVE_Service_Lifecycle_Studio.pdf"),
      file("예매 서비스 블루프린트", "PDF", "KMOVE_Ticketing_Service_Blueprint.pdf"),
      file("예매로 배우는 개발 용어 107개", "PDF", "KMOVE_Ticketing_107_Terms.pdf"),
      {
        title: "모바일 예매 흐름 체험",
        format: "FIGMA",
        href: "https://www.figma.com/proto/04jIsupw7lTp2beJOzmpks/K-MOVE-Vibe-Coding-Atlas?page-id=45%3A2&node-id=45-623&starting-point-node-id=45%3A623&scaling=scale-down",
      },
      design("수업 편집 원본", "45-3"),
      file("전시 포스터 보기", "JPG", "Chroma_City_Artwork.jpg"),
    ],
  },
  {
    id: "service-case-airbnb",
    level: "02 · 중급",
    name: "Airbnb",
    kind: "숙소 예약",
    image: "London_Flat.jpg",
    alt: "교육용 예시 숙소인 런던 아파트 실내",
    question: "호스트가 연 날짜는 어떻게 게스트의 예약이 될까?",
    summary:
      "호스트가 등록한 숙소를 게스트가 검색하고 예약합니다. 두 화면이 같은 날짜와 가격을 보여 주려면 무엇을 주고받아야 할지 살펴봅니다.",
    exercise:
      "게스트 두 명이 같은 날짜를 선택했을 때 먼저 확정한 사람, 뒤늦게 확정을 누른 사람, 호스트에게 각각 무엇을 보여 줄지 정해 보세요.",
    resources: [
      file("숙소 등록부터 예약까지", "PDF", "KMOVE_Airbnb_Studio.pdf"),
      file("숙소 예약 서비스 블루프린트", "PDF", "KMOVE_Airbnb_Blueprint.pdf"),
      file("예약 흐름 실습", "실습", "airbnb.html"),
      design("수업 편집 원본", "53-4"),
      file("숙소 사진 보기", "JPG", "London_Flat.jpg"),
    ],
  },
  {
    id: "service-case-uber-eats",
    level: "03 · 심화",
    name: "Uber Eats",
    kind: "음식 배달",
    image: "Field_Kitchen_Mushroom_Bowl.jpg",
    alt: "교육용 예시 식당에서 주문하는 버섯 덮밥",
    question: "주문 한 건은 세 사람의 화면에서 어떻게 움직일까?",
    summary:
      "고객·매장·배달 파트너가 같은 주문을 서로 다른 화면에서 봅니다. 조리나 픽업이 늦어질 때 세 화면과 운영 지표를 함께 읽어 봅니다.",
    exercise:
      "조리가 늦어지는 상황에서 세 사람에게 필요한 다음 행동을 적고, 예상 도착 시간을 갱신한 뒤 확인할 지표를 골라 보세요.",
    resources: [
      file("주문에서 배달까지", "PDF", "KMOVE_Uber_Eats_Studio.pdf"),
      file("배달 서비스 블루프린트", "PDF", "KMOVE_Uber_Eats_Blueprint.pdf"),
      file("주문 관제 실습", "실습", "uber-eats.html"),
      design("수업 편집 원본", "53-17"),
      file("메뉴 사진 보기", "JPG", "Field_Kitchen_Mushroom_Bowl.jpg"),
    ],
  },
];

export function isServiceCaseGuide(id?: string) {
  return id === SERVICE_CASE_INDEX || cases.some((item) => item.id === id);
}

export function matchesServiceCase(query: string) {
  const words = query.trim().toLowerCase().split(/\s+/);
  const terms =
    "서비스 제작 사례 기초 중급 심화 도시의 색 티켓팅 예매 airbnb 에어비앤비 숙소 예약 uber eats 우버이츠 우버 이츠 배달 실습";
  return words.every((word) => terms.includes(word));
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

export function ServiceCaseShortcut({ navigate }: { navigate: Navigate }) {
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
          기초 《도시의 색》 → 중급 Airbnb → 심화 Uber Eats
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

export function ServiceCaseStudies({ id, navigate }: { id: string; navigate: Navigate }) {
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
          {selected ? `${selected.level} / ${selected.kind}` : "VIBE CODING / CASE STUDIES"}
        </p>
        <h1
          id="service-cases-title"
          className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl"
        >
          {selected?.name ?? "서비스 제작 사례"}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-7 text-muted-foreground">
          {selected?.summary ??
            "전시 예매에서 숙소 예약, 음식 배달까지. 사용자가 누른 버튼 하나가 기획·디자인·개발·출시·마케팅·운영 팀의 어떤 일과 연결되는지 세 사례로 따라갑니다."}
        </p>
      </header>
      {selected ? (
        <>
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div>
              <img
                src={DIR + selected.image}
                alt={selected.alt}
                className="aspect-[4/3] w-full object-cover"
              />
              <h2 className="mt-4 text-xl font-semibold">{selected.question}</h2>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">{selected.exercise}</p>
            </div>
            <div>
              <h2 className="mb-3 text-lg font-semibold">수업 자료·실습</h2>
              <ResourceList resources={selected.resources} />
            </div>
          </div>
          <nav aria-label="다음 학습" className="mt-8 border-t border-border pt-3">
            <GuideLink
              id={next?.id ?? SERVICE_CASE_INDEX}
              navigate={navigate}
              className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold hover:underline"
            >
              {next ? `다음 수업 · ${next.level} ${next.name}` : "세 사례 비교 실습으로"}
              <ArrowRight size={16} aria-hidden />
            </GuideLink>
          </nav>
        </>
      ) : (
        <>
          <ol aria-label="서비스 제작 사례 학습 순서" className="grid gap-4 sm:grid-cols-3">
            {cases.map((item) => (
              <li key={item.id}>
                <GuideLink
                  id={item.id}
                  navigate={navigate}
                  className="group block h-full border border-border bg-card hover:bg-muted"
                >
                  <img
                    src={DIR + item.image}
                    alt={item.alt}
                    className="aspect-[16/10] w-full object-cover"
                  />
                  <div className="p-4">
                    <p className="text-xs font-semibold text-muted-foreground">
                      {item.level} / {item.kind}
                    </p>
                    <h2 className="mt-1 flex items-center justify-between gap-2 text-xl font-semibold">
                      {item.name}
                      <ArrowRight size={17} aria-hidden />
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.question}</p>
                  </div>
                </GuideLink>
              </li>
            ))}
          </ol>
          <section className="mt-8 max-w-3xl" aria-label="세 사례 비교 실습">
            <h2 className="mb-2 text-xl font-semibold">세 사례 비교 실습</h2>
            <p className="mb-3 text-sm leading-7 text-muted-foreground">
              티켓이 보이지 않을 때, 예약 중 날짜가 막혔을 때, 음식만 먼저 준비됐을 때 어떤 기록과
              화면을 확인할지 적고 해설과 비교하세요.
            </p>
            <ResourceList
              resources={[
                { title: "세 단계 학습 지도·비교 실습·해설", format: "PDF", href: indexGuide },
                design("비교 실습 편집 원본", "53-31"),
                file(
                  "수업에 사용한 원본 이미지 4장",
                  "ZIP · 11 MB",
                  "KMOVE_Service_Case_Images.zip",
                ),
              ]}
            />
          </section>
        </>
      )}
    </section>
  );
}
