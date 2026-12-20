import { ArrowUpRight, BookOpen, ChartGantt, ChevronDown } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { LifecycleShortcut } from "@/components/LifecycleShortcut";

const sheet = "https://docs.google.com/spreadsheets/d/1v6q-W4TuYV9wd4_8JPQ9PKitBzG9veB53C88I9PXybI/edit";
const chartUrl = `${sheet}#gid=1325794504`;
const addUrl = `${sheet}#gid=753942012&range=F13`;
const scheduleUrl = `${sheet}#gid=673476839&range=U7`;
const stepLink =
  "inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4 hover:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2";

export function ProjectChartShortcut() {
  const { status, studentPreviewTrack, hasCourseEnrollment } = useAuth();
  const isKMove = studentPreviewTrack ? studentPreviewTrack === "K" : hasCourseEnrollment;
  if (status !== "instructor" && !isKMove) return <LifecycleShortcut />;

  return (
    <section
      aria-label="K-MOVE 프로젝트 차트"
      className="relative my-4 border border-border bg-card text-foreground"
    >
      <a
        href={chartUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex items-center gap-3 p-4 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 sm:mr-44 sm:p-5"
      >
        <ChartGantt className="size-6 shrink-0 self-start" aria-hidden />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wider text-muted-foreground">
            K-MOVE / PROJECTS
          </p>
          <h2 className="mt-1 flex items-center gap-2 text-lg font-semibold">
            프로젝트 차트 보기
            <ArrowUpRight className="size-5 shrink-0" aria-hidden />
            <span className="sr-only">Google Sheets에서 새 탭으로 열기</span>
          </h2>
          <p className="mt-1 break-keep text-sm leading-6 text-muted-foreground">
            반 전체의 일정을 보고 내 프로젝트의 진행 상황과 결과물을 업데이트하세요.
          </p>
        </div>
      </a>

      <details className="group/guide">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 border-t border-border px-4 text-sm font-semibold hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 sm:absolute sm:right-5 sm:top-9 sm:border [&::-webkit-details-marker]:hidden">
          <BookOpen className="size-4" aria-hidden />
          차트 사용법
          <ChevronDown className="size-4 group-open/guide:rotate-180" aria-hidden />
        </summary>
        <div className="border-t border-border p-4 text-sm leading-6 sm:p-5">
          <p className="break-keep">
            수업에 등록한 Google 계정으로 열어 주세요. 친구들의 작업은 볼 수 있고,
            내 작업은 나와 강사만 수정할 수 있어요.
          </p>
          <ol className="mt-4 grid divide-y divide-border border-y border-border lg:grid-cols-3 lg:divide-x lg:divide-y-0">
            <li className="py-4 lg:pr-5">
              <h3 className="font-semibold">01　새 프로젝트 추가</h3>
              <p className="mt-2 break-keep">
                간트차트 위쪽의 <strong>작업 추가</strong>를 누르고 내 이름 옆의 추가 링크를
                선택하세요. 다음 번호가 P3라면 <strong>＋ P3 추가</strong>로 보여요.
                이동한 <strong>D열</strong>에
                작업명을 쓰면 이름과 번호가 자동으로 붙어요.
              </p>
              <p className="mt-2 break-keep text-muted-foreground">
                예를 들어 ‘카페 리브랜딩’을 입력하고 E열에 시작일, F열에 목표 완료일을 쓰면
                차트에 기간이 표시돼요.
              </p>
              <a href={addUrl} target="_blank" rel="noopener noreferrer" className={stepLink}>
                내 작업 추가 목록 <ArrowUpRight className="size-4" aria-hidden />
              </a>
            </li>
            <li className="py-4 lg:px-5">
              <h3 className="font-semibold">02　진행률과 상태 수정</h3>
              <p className="mt-2 break-keep">
                <strong>간트차트</strong>에서 내 프로젝트를 찾아 <strong>C열</strong>에
                <strong> 65%</strong>처럼 %까지 입력하세요. <strong>D열</strong>에서는 현재
                상태를 선택하세요. 두 값은 ‘일정 입력’에도 자동으로 반영돼요.
              </p>
              <p className="mt-2 break-keep text-muted-foreground">
                예정 · 진행 중 · 피드백 · 수정 중 · 완료
              </p>
              <p className="mt-1 break-keep">P6부터는 내 이름을 누르면 편집 칸으로 이동해요.</p>
              <a href={chartUrl} target="_blank" rel="noopener noreferrer" className={stepLink}>
                간트차트 열기 <ArrowUpRight className="size-4" aria-hidden />
              </a>
            </li>
            <li className="py-4 lg:pl-5">
              <h3 className="font-semibold">03　결과물 링크 등록</h3>
              <p className="mt-2 break-keep">
                <strong>일정 입력</strong>에서 내 이름과 프로젝트 번호를 확인한 뒤 같은 행의
                <strong> U열 ‘결과물 링크’</strong>에 https://로 시작하는 공유 주소를 붙여
                넣으세요. 간트차트에서 프로젝트명을 눌러 확인하세요.
              </p>
              <p className="mt-2 break-keep text-muted-foreground">
                Figma나 Google Drive 자료는 강사가 열 수 있도록 보기 권한도 확인하세요.
              </p>
              <a href={scheduleUrl} target="_blank" rel="noopener noreferrer" className={stepLink}>
                결과물 링크 입력 칸 <ArrowUpRight className="size-4" aria-hidden />
              </a>
            </li>
          </ol>
          <div className="mt-4 space-y-1 break-keep">
            <p>
              <strong>수정본</strong>은 같은 번호의 결과물 링크만 바꿔 주세요. CHAT에서 이미 등록된
              작업도 새 번호를 만들 필요가 없어요.
            </p>
            <p>
              <strong>개인 포트폴리오(PF)</strong>는 간트차트의 ‘포트폴리오 사이트’를 누른 뒤
              내 이름 옆 노란 칸에 대표 주소를 넣어 주세요.
            </p>
          </div>
        </div>
      </details>
    </section>
  );
}
