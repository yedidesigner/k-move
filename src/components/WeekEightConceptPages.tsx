import {
  ArrowDown,
  ArrowDownUp,
  ArrowLeftRight,
  ArrowRight,
  Database,
  ExternalLink,
  GitBranch,
  Globe,
  MonitorSmartphone,
  PenTool,
  type LucideIcon,
} from "lucide-react";

const services = [
  {
    name: "GitHub",
    korean: "깃허브",
    url: "https://github.com/",
    role: "소스코드와 수정 이력 관리",
    analogy: "설계도 보관실",
    objects: "코드, 파일, 변경 내역",
    features: "버전 관리, 비교, 협업",
    intro: "앱을 만든 소스코드를 저장하고, 누가 무엇을 왜 바꿨는지 기록하는 플랫폼입니다.",
    story:
      "포토샵 작업을 하다 보면 ‘디자인_최종.psd’, ‘디자인_최종수정.psd’, ‘디자인_진짜최종.psd’가 생기죠. GitHub에서는 한 프로젝트에 변경 내용을 설명과 함께 차례로 남길 수 있어요.",
    familiar: "Figma의 버전 기록과 Google Drive의 파일 관리·공동 작업을 떠올려 보세요.",
    example: "코드를 모아 둔 공간을 ‘저장소’, 바꾼 내용을 한 번에 기록한 단위를 ‘커밋’이라고 해요.",
    items: [
      "메인 화면의 디자인과 버튼 애니메이션을 저장해요.",
      "오픽 말하기 연습과 토익 문제 채점 기능을 추가한 이유를 기록해요.",
      "오답 버튼이 사라지면 이전 버전과 비교해 필요한 코드를 되돌려요.",
    ],
  },
  {
    name: "Supabase",
    korean: "슈퍼베이스",
    url: "https://supabase.com/",
    role: "데이터와 사용자 계정 관리",
    analogy: "고객 정보 관리실",
    objects: "회원 정보, 학습 기록, 파일",
    features: "데이터베이스, 로그인, 파일 저장",
    intro:
      "앱의 뒤에서 회원을 확인하고 데이터를 저장하고 불러오는 기능을 제공합니다. 이런 역할을 맡는 부분을 백엔드라고 해요.",
    story:
      "영어학원에서 학생별로 이름, 수강 과목, 출석, 시험 점수와 진도를 관리하는 모습을 떠올려 보세요. 앱에서도 학습자마다 다른 기록을 표에 나눠 저장할 수 있어요.",
    familiar: "Google Sheets의 표에 회원 관리와 클라우드 파일 저장 기능을 더한 모습입니다.",
    example:
      "로그인과 개인별 기록 저장을 연결하면 기기를 바꿔도 자신의 진도와 오답 노트를 다시 볼 수 있어요.",
    items: [
      "녹음 기능을 만들면 오픽 음성 파일도 저장할 수 있어요. 각자 자신의 기록과 녹음만 볼 수 있도록 권한을 설정해야 합니다.",
    ],
  },
  {
    name: "Vercel",
    korean: "버셀",
    url: "https://vercel.com/",
    role: "웹앱 배포와 운영",
    analogy: "손님을 맞이하는 매장",
    objects: "배포 버전, 접속 주소, 도메인",
    features: "웹 호스팅, 자동 배포, 도메인 연결",
    intro:
      "완성한 웹사이트나 웹앱을 인터넷에 배포하고, 사람들이 주소로 찾아와 사용할 수 있도록 운영하는 플랫폼입니다.",
    story:
      "건물을 설계하고 인테리어를 마친 다음 매장을 열고 주소를 알려 주는 과정과 비슷해요. 웹앱을 사람들이 접속해 쓸 수 있게 올리는 일을 ‘배포’라고 합니다.",
    familiar: "Framer나 Webflow에서 Publish를 눌러 사이트를 게시하는 과정과 비슷해요.",
    example: "영어학습 앱을 배포한 뒤 친구에게 주소를 보내 휴대폰에서 직접 문제를 풀어 보게 해요.",
    items: [
      "컴퓨터와 휴대폰에서 같은 주소를 열어 화면을 확인해요.",
      "원하는 도메인을 연결할 수 있어요.",
      "GitHub를 연동하면 새 코드를 올릴 때 자동으로 다시 배포할 수 있어요.",
    ],
  },
] as const;

const paragraph = "text-base leading-relaxed text-neutral-700 lg:text-lg";
const sectionTitle = "mb-2 text-lg font-bold lg:text-xl";
const note =
  "border-l-2 border-neutral-900 bg-neutral-50 px-4 py-3 text-sm leading-relaxed text-neutral-700 lg:text-base";

// Keep the column headings beside their values on a phone, including in landscape zoom.
function Comparison({
  label,
  columns,
  rows,
}: {
  label: string;
  columns: string[];
  rows: string[][];
}) {
  return (
    <table
      aria-label={label}
      className="block w-full border-collapse border-y border-neutral-300 text-left text-sm leading-relaxed sm:table lg:text-base"
    >
      <thead className="sr-only bg-neutral-100 sm:not-sr-only sm:table-header-group">
        <tr>
          {columns.map((heading) => (
            <th scope="col" key={heading} className="px-3 py-3 font-semibold">
              {heading}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="block divide-y divide-neutral-200 sm:table-row-group">
        {rows.map(([first, ...rest]) => (
          <tr key={first} className="block py-2 sm:table-row">
            <th scope="row" className="block py-1 font-bold sm:table-cell sm:px-3 sm:py-3">
              {first}
            </th>
            {rest.map((cell, i) => (
              <td
                key={columns[i + 1]}
                className="grid grid-cols-[32%_1fr] gap-2 py-1 text-neutral-700 sm:table-cell sm:px-3 sm:py-3"
              >
                <span aria-hidden="true" className="text-xs leading-6 text-neutral-500 sm:hidden">
                  {columns[i + 1]}
                </span>
                <span>{cell}</span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Overview() {
  return (
    <>
      <p className={paragraph}>
        Meta Muse로 만든 영어학습 앱의 코드는 어디에 보관할까요? 학생별 오답은 어디에 저장하고,
        친구에게는 어떤 주소를 보내면 될까요?
      </p>
      <Comparison
        label="서비스별 역할과 기능"
        columns={["서비스", "역할", "비유", "관리 대상", "대표 기능"]}
        rows={services.map((s) => [
          s.name + " · " + s.korean,
          s.role,
          s.analogy,
          s.objects,
          s.features,
        ])}
      />
      <p className={note}>
        토익 채점 방법을 바꾸면 코드가 바뀌어요. 학습자가 답을 고르면 학습 기록이 생겨요. 새 화면을
        친구가 볼 수 있게 하려면 변경한 코드를 배포해야 해요.
      </p>
    </>
  );
}

function Service({ service }: { service: (typeof services)[number] }) {
  return (
    <>
      <p className={paragraph}>{service.intro}</p>
      <div className="grid gap-6 md:grid-cols-2 md:gap-9">
        <section>
          <h4 className={sectionTitle}>{service.analogy}</h4>
          <p className={paragraph}>{service.story}</p>
          <p className={"mt-4 " + note}>{service.familiar}</p>
        </section>
        <section>
          <h4 className={sectionTitle}>영어학습 앱에서는?</h4>
          <p className={paragraph}>{service.example}</p>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-relaxed text-neutral-700">
            {service.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {service.name === "Vercel" && (
            <p className="mt-4 bg-neutral-100 p-3 text-sm">
              배포 주소 예시 <code className="break-all">english-study.vercel.app</code>
            </p>
          )}
        </section>
      </div>
      {service.name === "Supabase" && (
        <>
          <Comparison
            label="개인별 학습 데이터 예시"
            columns={["가상 사용자", "오픽 목표", "토익 목표", "오늘 학습량", "누적 오답"]}
            rows={[
              ["학생 A", "IM3", "800점", "30분", "12개"],
              ["학생 B", "IH", "900점", "45분", "8개"],
              ["학생 C", "AL", "950점", "60분", "5개"],
            ]}
          />
          <p className="text-sm leading-relaxed text-neutral-600">
            위 표는 기능을 확장했을 때의 예시입니다. 이번 실습에서는 공개 문항 9개만 읽고, 메모와
            오답은 새로고침하면 초기화됩니다.
          </p>
        </>
      )}
      <a
        className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4"
        href={service.url}
        rel="noopener noreferrer"
        target="_blank"
      >
        {service.name} 홈페이지 <ExternalLink size={15} aria-hidden="true" />
      </a>
    </>
  );
}

function Flow({ title, parts }: { title: string; parts: [LucideIcon, string, string][] }) {
  return (
    <section>
      <h4 className={sectionTitle}>{title}</h4>
      <ol className="flex flex-col items-stretch gap-2 sm:flex-row sm:gap-3">
        {parts.map(([Icon, name, detail], i) => {
          const both = name === "Supabase";
          const Across = both ? ArrowLeftRight : ArrowRight;
          const Down = both ? ArrowDownUp : ArrowDown;
          return (
            <li
              key={name}
              className="flex min-w-0 flex-col items-center gap-2 sm:basis-9 sm:grow sm:flex-row sm:gap-3 sm:first:basis-0"
            >
              {i > 0 && (
                <>
                  <Across className="hidden shrink-0 sm:block" aria-hidden="true" size={24} />
                  <Down className="shrink-0 sm:hidden" aria-hidden="true" size={20} />
                </>
              )}
              <div className="flex w-full sm:flex-1 flex-col items-start justify-center self-stretch border border-neutral-300 bg-neutral-50 p-4 sm:min-h-36">
                <Icon size={23} aria-hidden="true" className="mb-3" />
                <strong className="text-lg">{name}</strong>
                <p className="mt-1 text-sm leading-relaxed text-neutral-600 lg:text-base">
                  {detail}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Connections() {
  return (
    <>
      <Flow
        title="제작자가 앱을 배포할 때"
        parts={[
          [PenTool, "Meta Muse", "화면을 설계하고 코드를 만듭니다."],
          [GitBranch, "GitHub", "코드를 올리고 변경 이력을 남깁니다."],
          [Globe, "Vercel", "연결한 코드를 빌드해 웹 주소로 배포합니다."],
        ]}
      />
      <Flow
        title="학습자가 앱을 사용할 때"
        parts={[
          [MonitorSmartphone, "학습자", "휴대폰이나 PC에서 배포 주소를 엽니다."],
          [Globe, "배포된 웹앱", "브라우저에서 문항을 요청하고 받은 문제를 보여 줍니다."],
          [Database, "Supabase", "앱의 요청에 따라 공개된 문항을 돌려줍니다."],
        ]}
      />
      <p className={note}>
        두 흐름은 배포된 앱에서 만나요. 사용자가 문제를 풀 때마다 코드를 다시 배포할 필요는 없어요.
        저장 기능을 연결한 앱은 오답을 보내고 이전 기록을 다시 불러올 수 있습니다.
      </p>
    </>
  );
}

function Example() {
  return (
    <>
      <p className={paragraph}>
        토익 문제를 풀고 오답을 복습하는 상황입니다. 로그인과 개인별 저장 기능까지 연결한 앱을
        가정합니다.
      </p>
      <Comparison
        label="토익 학습부터 앱 개선까지"
        columns={["순서", "어떤 일이 일어날까요?", "관련 서비스"]}
        rows={[
          ["01", "학습자가 웹 주소로 영어학습 앱을 엽니다.", "Vercel"],
          ["02", "회원가입 후 자신의 계정으로 로그인합니다.", "Supabase"],
          ["03", "토익 연습문제를 불러옵니다.", "Supabase"],
          ["04", "답을 고르면 정답과 비교해 결과를 보여 줍니다.", "앱의 채점 코드"],
          ["05", "틀린 문제를 개인 오답 노트에 저장합니다.", "Supabase"],
          ["06", "제작자가 오답 버튼을 더 잘 보이게 바꾸고 코드를 저장합니다.", "GitHub"],
          ["07", "새 버전이 배포되면 같은 주소에서 바뀐 디자인을 볼 수 있습니다.", "Vercel"],
        ]}
      />
      <p className={note}>
        오답 버튼의 색을 바꾸는 일과 학생의 오답 한 건을 저장하는 일은 서로 다른 과정입니다.
      </p>
    </>
  );
}

function Choices() {
  return (
    <>
      <p className={paragraph}>
        세 가지를 모두 쓸 필요는 없어요. 방문자가 화면만 보는지, 로그인하고 개인 기록까지 다시
        불러와야 하는지 먼저 살펴보세요.
      </p>
      <Comparison
        label="프로젝트별 예시 조합"
        columns={["제작하는 서비스", "GitHub", "Supabase", "Vercel"]}
        rows={[
          "개인 포트폴리오 사이트",
          "브랜드 소개 홈페이지",
          "간단한 이벤트 페이지",
          "회원가입이 있는 영어학습 앱",
          "개인별 학습 기록이 있는 LMS",
          "실시간 예약 서비스",
        ].map((s, i) => [
          s,
          "코드 관리",
          i < 3 ? "생략 가능" : ["회원 인증", "학습 기록", "예약 정보"][i - 3]!,
          "배포",
        ])}
      />
      <p className={note}>
        이번 수업에서 고른 조합입니다. 같은 역할을 하는 다른 서비스도 쓸 수 있어요. 예를 들어 소개
        페이지에 예약 기능이 생기면, 누가 언제 예약했는지 저장할 방법도 함께 설계해야 합니다.
      </p>
    </>
  );
}

function Summary() {
  return (
    <>
      <Comparison
        label="네 가지 도구 핵심 정리"
        columns={["서비스", "핵심 키워드", "기억해야 할 질문"]}
        rows={[
          ["Meta Muse", "제작", "무엇을 만들까?"],
          ["GitHub", "관리", "만든 코드를 어디에 보관할까?"],
          ["Supabase", "데이터", "사용자의 정보를 어디에 저장할까?"],
          ["Vercel", "배포", "어떻게 다른 사람에게 보여 줄까?"],
        ]}
      />
      <p className="bg-neutral-950 p-6 text-xl font-semibold leading-relaxed text-white sm:p-8 lg:text-2xl">
        Meta Muse로 만들고, GitHub로 코드를 관리하고, Supabase에 데이터를 저장하고, Vercel로 세상에
        공개합니다.
      </p>
    </>
  );
}

export function ConceptPage({ index }: { index: number }) {
  if (index === 0) return <Overview />;
  const service = services[index - 1];
  if (service) return <Service service={service} />;
  if (index === 4) return <Connections />;
  if (index === 5) return <Example />;
  if (index === 6) return <Choices />;
  return <Summary />;
}
