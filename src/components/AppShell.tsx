import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Menu,
  ChevronDown,
  CircleUserRound,
  Home,
  CalendarDays,
  BookOpen,
  Library,
  SquarePlay,
  Briefcase,
  Gamepad2,
  MessageSquareText,
  MessagesSquare,
  Camera,
  Wrench,
  Palette,
  LogOut,
  KeyRound,
  Handshake,
  Users,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useClassroom } from "@/lib/classroom-context";
import { canChangeTheme, syncStoredTheme } from "@/lib/theme";
import { requestEditorExit } from "@/lib/editor-exit-guard";
import { ThemeSelect } from "@/components/ThemeSelect";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MobileDock } from "@/components/MobileDock";
import { useQuestV1 } from "@/quest/lib/quest-provider";
import { getScrollForPath } from "@/quest/lib/session-store";

const STUDENT_NAV = [
  { to: "/", label: "HOME", icon: Home },
  { to: "/sessions", label: "CLASSES", icon: CalendarDays, group: "내 학습" },
  { to: "/feedback", label: "FEEDBACK", icon: MessageSquareText, group: "내 학습" },
  { to: "/portfolio", label: "PORTFOLIO", icon: Briefcase, group: "내 학습" },
  { to: "/project-quest", label: "PROJECT QUEST", icon: Gamepad2, group: "내 학습" },
  { to: "/practice", label: "CHAT", icon: MessagesSquare, group: "함께 배우고 나누기" },
  { to: "/glossary", label: "GLOSSARY", icon: BookOpen, group: "자료와 도구" },
  { to: "/materials", label: "RESOURCES", icon: Library, group: "자료와 도구" },
  { to: "/videos", label: "VIDEOS", icon: SquarePlay, group: "자료와 도구" },
  { to: "/tools", label: "APPS", icon: Wrench, group: "자료와 도구" },
  { to: "/feed", label: "OUR SPACE", icon: Camera, group: "우리의 공간" },
  { to: "/promises", label: "OUR PROMISE", icon: Handshake, group: "우리의 공간" },
  { to: "/design-by-yedi", label: "Design by YEDI", icon: Palette, group: "우리의 공간" },
] as const;
const INSTRUCTOR_NAV = [
  ...STUDENT_NAV,
  { to: "/admin", label: "STUDENTS", icon: Users, group: "운영 관리" },
] as const;

const NAV_KOREAN = {
  HOME: "홈",
  CLASSES: "전체 수업",
  CHAT: "수업 채팅",
  "OUR SPACE": "우리의 일상",
  GLOSSARY: "용어집",
  RESOURCES: "학습자료",
  VIDEOS: "추천 영상",
  PORTFOLIO: "포트폴리오",
  "PROJECT QUEST": "프로젝트 일정",
  FEEDBACK: "과제&피드백",
  APPS: "도구 모음",
  "Design by YEDI": "제작 사이트",
  "OUR PROMISE": "우리의 약속",
  STUDENTS: "수강생 관리",
  SETTINGS: "설정",
} as const;

function NavLabel({
  label,
  stacked = false,
  hidden = false,
}: {
  label: keyof typeof NAV_KOREAN;
  stacked?: boolean;
  hidden?: boolean;
}) {
  return (
    <span className={hidden ? "sr-only" : stacked ? "flex flex-col items-center gap-0.5" : "inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5"}>
      <span lang="en">{label}</span>
      <span className={`whitespace-nowrap font-normal opacity-80 ${stacked ? "text-[11px]" : "text-xs"}`}>{NAV_KOREAN[label]}</span>
    </span>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const { context: classroom } = useClassroom();
  const quest = useQuestV1();
  const navigate = useNavigate();
  const { status, user, signOut, isStudentPreview } = auth;
  const instructor = status === "instructor";
  const themeEditable = canChangeTheme(auth);
  useLayoutEffect(() => syncStoredTheme(themeEditable), [themeEditable]);
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const currentPath = location.pathname.replace(/\/+$/, "") || "/";

  useEffect(() => {
    if (!quest || currentPath === "/project-quest") return;
    const savedY = getScrollForPath(quest.sessionScope, currentPath);
    if (savedY > 0) {
      window.scrollTo?.(0, savedY);
    }
  }, [currentPath, quest]);

  function enterGameMode() {
    if (quest) quest.saveCurrentScroll(currentPath);
    void navigate({ to: "/project-quest" });
  }
  useLayoutEffect(() => {
    if (!menuOpen && !accountOpen) return;
    const desktop = window.matchMedia("(min-width: 48rem)");
    const closeHiddenMenu = () => {
      if (desktop.matches) setMenuOpen(false);
      else setAccountOpen(false);
    };
    desktop.addEventListener("change", closeHiddenMenu);
    return () => desktop.removeEventListener("change", closeHiddenMenu);
  }, [menuOpen, accountOpen]);
  const [logoutError, setLogoutError] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const logoutInFlight = useRef(false);
  const feedback = location.pathname.replace(/\/+$/, "") === "/feedback";
  const practice = location.pathname.replace(/\/+$/, "") === "/practice";
  const nav = (instructor ? INSTRUCTOR_NAV : STUDENT_NAV).filter(
    (item) =>
      (item.to !== "/feed" || auth.canUseDailyFeed) &&
      (item.to !== "/project-quest" || auth.canUseQuest),
  );
  const mobilePaths = instructor
    ? ["/", "/practice", "/feedback", "/sessions", "/admin"]
    : ["/", "/sessions", "/practice", "/materials", "/feedback"];
  const linkCls =
    "flex min-h-11 items-center gap-3 border-l-2 border-transparent px-3 text-sm font-medium transition-colors hover:bg-sidebar-accent data-[nav-active=true]:border-sidebar-primary data-[nav-active=true]:bg-sidebar-primary data-[nav-active=true]:text-sidebar-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2";
  const mobileLinkCls =
    "flex min-h-11 items-center gap-3 px-3 text-sm font-medium hover:bg-muted data-[nav-active=true]:bg-primary data-[nav-active=true]:text-primary-foreground";
  const activeTab = (location.search as Record<string, unknown>)["tab"] ?? "students";
  const navActive = (path: string) =>
    path === "/"
      ? location.pathname === "/"
      : instructor && path === "/admin"
        ? location.pathname === "/admin" && activeTab !== "settings"
        : location.pathname === path || location.pathname.startsWith(path + "/");
  const accountName = isStudentPreview ? `수강생 ${auth.studentPreviewTrack}` : user?.user_metadata?.["username"] ?? user?.email;
  const testClassKind = classroom?.is_test ? classroom.classes?.[0]?.kind : undefined;
  const testTrackName = testClassKind && { project: "K-MOVE", tutoring: "TUTORING", cohort: "COHORT" }[testClassKind];
  const testBadge = status === "student" && !isStudentPreview && classroom?.is_test &&
    typeof accountName === "string" && ["수강생K", "수강생T", "수강생C"].includes(accountName) ? (
      <span className="shrink-0 whitespace-nowrap border border-sidebar-border px-2 py-1 text-xs font-semibold">
        {accountName}
      </span>
    ) : null;
  async function logout() {
    if (logoutInFlight.current) return;
    logoutInFlight.current = true;
    setLoggingOut(true);
    setLogoutError(false);
    try {
      if (!(await requestEditorExit())) return;
      await signOut();
    } catch {
      setLogoutError(true);
    } finally {
      logoutInFlight.current = false;
      setLoggingOut(false);
    }
  }
  if (location.pathname.replace(/\/+$/, "") === "/project-quest") return <>{children}</>;
  return (
    <div data-lms-shell className="min-h-screen bg-background md:flex">
      <a
        href="#lms-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-white focus:p-3 focus:text-black"
      >
        본문 바로가기
      </a>
      {classroom?.is_test && !isStudentPreview && (
        <div
          className="fixed bottom-3 right-3 z-40 border border-black bg-white px-3 py-2 text-xs font-semibold shadow-sm"
          role="status"
        >
          {testTrackName ? testTrackName + " 수강생 화면" : "수강생 화면"} · 테스트 기록
        </div>
      )}
      <aside
        data-lms-sidebar
        className={`hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:sticky md:top-0 md:flex md:h-screen ${instructor ? (collapsed ? "md:w-[68px]" : "md:w-56") : feedback ? "md:w-80" : "md:w-72"}`}
      >
        <div
          className={`shrink-0 border-b border-sidebar-border py-5 ${instructor ? "px-4" : "px-6"}`}
        >
          <div className="flex items-start justify-between gap-2">
            {!collapsed || !instructor ? (
              <p
                className={`font-bold leading-[1.2] tracking-tight ${instructor ? "text-xl" : "text-2xl"}`}
              >
                <span className="block">YEJI&apos;S</span>
                <span className="block">DESIGN CLASS</span>
              </p>
            ) : (
              <span className="text-lg font-bold">Y</span>
            )}
            {testBadge && <div className="self-end">{testBadge}</div>}
            {instructor && (
              <button
                type="button"
                onClick={() => setCollapsed((value) => !value)}
                className="flex min-h-8 min-w-8 items-center justify-center hover:bg-muted"
                aria-label={collapsed ? "메뉴 펼치기" : "메뉴 접기"}
              >
                {collapsed ? (
                  <PanelLeftOpen className="size-4" />
                ) : (
                  <PanelLeftClose className="size-4" />
                )}
              </button>
            )}
          </div>
        </div>
        <nav
          aria-label={instructor ? "강사 주요 메뉴" : "주요 메뉴"}
          className="flex-1 space-y-1 overflow-y-auto px-2 py-2"
        >
          {nav.map((item, index) => {
            const Icon = item.icon;
            const group = "group" in item ? item.group : null;
            const previous = nav[index - 1];
            const previousGroup = previous && "group" in previous ? previous.group : null;
            return (
              <div
                key={item.to}
                className={group && group !== previousGroup ? "mt-3 border-t border-sidebar-border pt-3" : undefined}
              >
                {group && group !== previousGroup && !(collapsed && instructor) && (
                  <h2
                    className="px-3 pb-1 text-sm font-semibold text-muted-foreground"
                  >
                    {group}
                  </h2>
                )}
                <Link
                  to={item.to}
                  data-nav-active={navActive(item.to)}
                  className={linkCls}
                  activeOptions={{ exact: item.to === "/" }}
                  title={collapsed && instructor ? `${item.label} · ${NAV_KOREAN[item.label]}` : undefined}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />{" "}
                  <NavLabel label={item.label} hidden={collapsed && instructor} />
                </Link>
              </div>
            );
          })}
          {instructor && (
            <Link
              to="/admin"
              search={{ tab: "settings" }}
              data-nav-active={location.pathname === "/admin" && activeTab === "settings"}
              className={`${linkCls} mt-3`}
              title={collapsed ? "SETTINGS · 설정" : undefined}
            >
              <Settings className="size-4 shrink-0" aria-hidden />
              <NavLabel label="SETTINGS" hidden={collapsed} />
            </Link>
          )}
        </nav>
        <div className="shrink-0 border-t border-sidebar-border p-2">
          <Popover open={accountOpen} onOpenChange={setAccountOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={`${accountName || "내 계정"} 계정 메뉴`}
                className="group flex min-h-11 w-full items-center justify-center gap-2 px-3 text-sm hover:bg-sidebar-accent focus-visible:outline-2"
              >
                {collapsed && instructor ? (
                  <CircleUserRound className="size-5" aria-hidden />
                ) : (
                  <>
                    <span className="truncate">{accountName || "내 계정"}</span>
                    {instructor && (
                      <span className="shrink-0 border border-border px-1.5 py-0.5 text-[10px] font-semibold">강사</span>
                    )}
                    <ChevronDown className="ml-auto size-4 shrink-0 group-data-[state=open]:rotate-180" aria-hidden />
                  </>
                )}
              </button>
            </PopoverTrigger>
            <PopoverContent side="top" align="start" aria-label="계정 메뉴" className="w-60 p-2">
              {themeEditable && <ThemeSelect />}
              {!isStudentPreview && (
                <Link
                  to="/password"
                  onClick={() => setAccountOpen(false)}
                  className="flex min-h-11 items-center gap-2 px-2 text-sm hover:bg-muted"
                >
                  <KeyRound className="size-4" aria-hidden /> 비밀번호 변경
                </Link>
              )}
              <button
                type="button"
                onClick={() => void logout()}
                disabled={loggingOut}
                aria-busy={loggingOut}
                className="flex min-h-11 w-full items-center gap-2 px-2 text-sm hover:bg-muted"
              >
                <LogOut className="size-4" aria-hidden /> {loggingOut ? "로그아웃 중…" : "로그아웃"}
              </button>
            </PopoverContent>
          </Popover>
          {logoutError && (
            <p role="alert" className="text-xs text-destructive">
              로그아웃에 실패했습니다. 다시 시도해 주세요.
            </p>
          )}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header data-lms-header className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-1 md:hidden">
          <div className="flex flex-wrap items-center gap-2"><p className="font-bold">YEJI&apos;S DESIGN CLASS</p>{testBadge}</div>
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <button type="button" className="inline-flex min-h-11 items-center gap-2 px-2 text-sm font-medium">
                <Menu className="size-5" aria-hidden /> 메뉴
              </button>
            </SheetTrigger>
            <SheetContent side="right" aria-describedby={undefined} className="flex w-[min(86vw,22rem)] flex-col gap-0 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] [&>button:first-child]:flex [&>button:first-child]:size-11 [&>button:first-child]:items-center [&>button:first-child]:justify-center">
              <SheetTitle className="px-3 pr-12">전체 메뉴</SheetTitle>
              {instructor && <p className="px-3 text-xs text-muted-foreground">{accountName} · 강사</p>}
              <nav aria-label="모바일 전체 메뉴" className="mt-4 grid gap-1">
                {nav.map((item, index) => {
                  const group = "group" in item ? item.group : null;
                  const previous = nav[index - 1];
                  const previousGroup = previous && "group" in previous ? previous.group : null;
                  return (
                    <div
                      key={item.to}
                      className={group && group !== previousGroup ? "mt-3 border-t border-border pt-3" : undefined}
                    >
                      {group && group !== previousGroup && (
                        <h2 className="px-3 pb-1 text-sm font-semibold text-muted-foreground">
                          {group}
                        </h2>
                      )}
                      <SheetClose asChild>
                        <Link to={item.to} className={mobileLinkCls} data-nav-active={navActive(item.to)} activeOptions={{ exact: item.to === "/" }}>
                          <item.icon className="size-4 shrink-0" aria-hidden />
                          <span>{NAV_KOREAN[item.label]}</span>
                          <span lang="en" className="ml-auto text-xs font-normal opacity-75">{item.label}</span>
                        </Link>
                      </SheetClose>
                    </div>
                  );
                })}
                {instructor && (
                  <SheetClose asChild>
                    <Link to="/admin" search={{ tab: "settings" }} className={mobileLinkCls} data-nav-active={location.pathname === "/admin" && activeTab === "settings"}>
                      <Settings className="size-4" aria-hidden /> 설정
                    </Link>
                  </SheetClose>
                )}
              </nav>
              <div className="mt-4 grid gap-1 border-t border-border px-3 pt-3">
                {themeEditable && <ThemeSelect />}
                {!isStudentPreview && (
                  <SheetClose asChild>
                    <Link to="/password" className="flex min-h-11 items-center gap-3 text-sm">
                      <KeyRound className="size-4" aria-hidden /> 비밀번호 변경
                    </Link>
                  </SheetClose>
                )}
                <button type="button" onClick={() => void logout()} disabled={loggingOut} aria-busy={loggingOut} className="flex min-h-11 items-center gap-3 text-sm">
                  <LogOut className="size-4" aria-hidden /> {loggingOut ? "로그아웃 중…" : "로그아웃"}
                </button>
                {logoutError && <p role="alert" className="text-xs text-destructive">로그아웃에 실패했습니다. 다시 시도해 주세요.</p>}
              </div>
            </SheetContent>
          </Sheet>
        </header>
        {quest && (
          <div
            data-quest-mode-bar
            className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2 text-xs md:px-7"
          >
            <div className="flex flex-wrap items-center gap-2">
              {quest.classes.length > 1 ? (
                <label className="inline-flex items-center gap-2">
                  <span className="font-semibold text-muted-foreground">수강 반</span>
                  <select
                    aria-label="수강 반 전환"
                    value={quest.activeClass.key}
                    onChange={(event) => quest.selectClass(event.target.value)}
                    className="min-h-8 border border-border bg-background px-2 font-medium"
                  >
                    {quest.classes.map((cls) => (
                      <option key={cls.key} value={cls.key}>
                        {cls.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : quest.activeClass.kind === "tutoring" ? (
                <span className="border border-border bg-background px-2 py-1 font-semibold">
                  1:1 개인 스튜디오
                </span>
              ) : (
                <span className="text-muted-foreground">{quest.activeClass.label}</span>
              )}
              {quest.pendingRecoveryCount > 0 && (
                <span
                  role="status"
                  className="border border-amber-400 bg-amber-50 px-2 py-0.5 font-medium text-amber-900"
                >
                  학습 완료 · 보상 반영 중
                </span>
              )}
            </div>
            <div className="ml-auto flex items-center gap-3">
              <span
                className="hidden text-muted-foreground sm:inline"
                aria-label="내 누적 보상 요약"
              >
                책 <strong className="text-foreground">{quest.account.booksCount}권</strong> ·{" "}
                <strong className="text-foreground">{quest.account.pointsBalance}P</strong>
              </span>
              {auth.canUseQuest && quest.activeClass.kind !== "tutoring" && (
                <div
                  role="group"
                  aria-label="학습 모드 전환"
                  className="inline-flex overflow-hidden border border-border bg-background"
                >
                  <button
                    type="button"
                    aria-pressed="true"
                    className="min-h-8 bg-primary px-3 font-semibold text-primary-foreground"
                  >
                    CLASS
                  </button>
                  <button
                    type="button"
                    aria-pressed="false"
                    onClick={enterGameMode}
                    className="min-h-8 px-3 font-semibold text-foreground hover:bg-muted"
                  >
                    GAME
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        <main
          id="lms-main"
          tabIndex={-1}
          className={
            practice
              ? "mx-auto w-full min-w-0 max-w-[1440px] px-4 pb-24 pt-6 outline-none md:px-7 md:pb-10 lg:px-9"
              : feedback
              ? "min-w-0 w-full p-0 outline-none"
              : instructor
                ? "mx-auto w-full min-w-0 max-w-[1600px] px-4 pb-24 pt-6 outline-none md:px-7 md:pb-10 lg:px-9"
                : "mx-auto min-w-0 w-full max-w-5xl px-4 pb-28 pt-6 outline-none md:px-10 md:pb-12 md:pt-10"
          }
        >
          {children}
        </main>
      </div>
      <MobileDock activeIndex={mobilePaths.findIndex(navActive)} count={mobilePaths.length}>
        {mobilePaths
          .map((path) => nav.find((item) => item.to === path))
          .filter((item) => !!item)
          .map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                data-nav-active={navActive(item.to)}
                activeOptions={{ exact: item.to === "/" }}
                className="flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[10px] font-medium leading-tight data-[nav-active=true]:bg-primary data-[nav-active=true]:text-primary-foreground"
              >
                <Icon className="size-5" aria-hidden />
                <NavLabel label={item.label} stacked />
              </Link>
            );
          })}
      </MobileDock>
    </div>
  );
}
