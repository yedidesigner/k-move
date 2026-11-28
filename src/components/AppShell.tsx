import { Link, useLocation } from "@tanstack/react-router";
import { useRef, useState, type ReactNode } from "react";
import {
  Home,
  CalendarDays,
  BookOpen,
  Library,
  Briefcase,
  MessageSquareText,
  MessagesSquare,
  Wrench,
  LogOut,
  KeyRound,
  Handshake,
  Users,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  CircleUserRound,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { requestEditorExit } from "@/lib/editor-exit-guard";
import { ThemeSelect } from "@/components/ThemeSelect";
import { MobileDock } from "@/components/MobileDock";
import { isDesignEdition, useTheme } from "@/lib/theme";
import "./v3-shell.css";

const STUDENT_NAV = [
  { to: "/", label: "HOME", icon: Home },
  { to: "/sessions", label: "CLASSES", icon: CalendarDays },
  { to: "/practice", label: "CHAT", icon: MessagesSquare },
  { to: "/glossary", label: "GLOSSARY", icon: BookOpen },
  { to: "/materials", label: "RESOURCES", icon: Library },
  { to: "/portfolio", label: "PORTFOLIO", icon: Briefcase },
  { to: "/feedback", label: "FEEDBACK", icon: MessageSquareText },
  { to: "/tools", label: "TOOLS", icon: Wrench },
  { to: "/promises", label: "OUR PROMISE", icon: Handshake },
] as const;
const INSTRUCTOR_NAV = [
  { to: "/", label: "HOME", icon: Home, group: "수업 운영" },
  { to: "/sessions", label: "CLASSES", icon: CalendarDays, group: "수업 운영" },
  { to: "/practice", label: "CHAT", icon: MessagesSquare, group: "수업 운영" },
  { to: "/feedback", label: "FEEDBACK", icon: MessageSquareText, group: "수업 운영" },
  { to: "/admin", label: "STUDENTS", icon: Users, group: "수업 운영" },
  { to: "/portfolio", label: "PORTFOLIO", icon: Briefcase, group: "수업 운영" },
  { to: "/glossary", label: "GLOSSARY", icon: BookOpen, group: "학습 콘텐츠" },
  { to: "/materials", label: "RESOURCES", icon: Library, group: "학습 콘텐츠" },
  { to: "/tools", label: "TOOLS", icon: Wrench, group: "보조 메뉴" },
  { to: "/promises", label: "OUR PROMISE", icon: Handshake, group: "보조 메뉴" },
] as const;

const NAV_KOREAN = {
  HOME: "홈",
  CLASSES: "전체 수업",
  CHAT: "수업 채팅",
  GLOSSARY: "용어집",
  RESOURCES: "학습자료",
  PORTFOLIO: "포트폴리오",
  FEEDBACK: "과제&피드백",
  TOOLS: "도구",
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
  const { status, user, signOut, isStudentPreview } = useAuth();
  const instructor = status === "instructor";
  const location = useLocation();
  const theme = useTheme();
  const designEdition = isDesignEdition(theme);
  const focusRail = theme === "v3.3";
  const board = theme === "v3.2";
  const [instructorCollapsed, setInstructorCollapsed] = useState(false);
  const [focusExpanded, setFocusExpanded] = useState(false);
  const collapsed = focusRail ? !focusExpanded : instructor && !board && instructorCollapsed;
  const canCollapse = focusRail || (instructor && !board);
  const toggleRail = () => focusRail
    ? setFocusExpanded((expanded) => !expanded)
    : setInstructorCollapsed((value) => !value);
  const [logoutError, setLogoutError] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const logoutInFlight = useRef(false);
  const feedback = location.pathname.replace(/\/+$/, "") === "/feedback";
  const practice = location.pathname.replace(/\/+$/, "") === "/practice";
  const nav = instructor ? INSTRUCTOR_NAV : STUDENT_NAV;
  const mobilePaths = instructor
    ? ["/", "/practice", "/feedback", "/sessions", "/admin"]
    : ["/", "/sessions", "/practice", "/materials", "/feedback"];
  const linkCls =
    "flex min-h-11 items-center gap-3 border-l-2 border-transparent px-3 text-sm font-medium transition-colors hover:bg-sidebar-accent data-[nav-active=true]:border-sidebar-primary data-[nav-active=true]:bg-sidebar-primary data-[nav-active=true]:text-sidebar-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2";
  const mobileLinkCls =
    "inline-flex min-h-11 items-center border border-border px-3 py-2 text-xs font-medium data-[nav-active=true]:border-primary data-[nav-active=true]:bg-primary data-[nav-active=true]:text-primary-foreground";
  const activeTab = (location.search as Record<string, unknown>)["tab"] ?? "students";
  const navActive = (path: string) =>
    path === "/"
      ? location.pathname === "/"
      : instructor && path === "/admin"
        ? location.pathname === "/admin" && activeTab !== "settings"
        : location.pathname.startsWith(path);
  const accountName = isStudentPreview ? "미리보기 학생" : user?.user_metadata?.["username"] ?? user?.email;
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
  const accountControls = (
    <div className="v3-account-actions border-t border-sidebar-border p-3">
      {!collapsed && (
        <p className="flex items-center gap-2 text-sm">
          <span className="truncate">{accountName}</span>
          {instructor && (
            <span className="shrink-0 border border-border px-1.5 py-0.5 text-[10px] font-semibold">
              강사
            </span>
          )}
        </p>
      )}
      <div className="mt-2">
        <ThemeSelect compact={collapsed} />
      </div>
      {!isStudentPreview && <Link
        to="/password"
        title="비밀번호 변경"
        className="mt-2 flex min-h-10 items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
      >
        <KeyRound className="size-4 shrink-0" aria-hidden />
        <span className={collapsed ? "sr-only" : ""}>비밀번호 변경</span>
      </Link>}
      <button
        type="button"
        onClick={() => void logout()}
        disabled={loggingOut}
        aria-busy={loggingOut}
        title="로그아웃"
        className="flex min-h-10 items-center gap-2 text-xs text-muted-foreground hover:text-foreground"
      >
        <LogOut className="size-4 shrink-0" aria-hidden />
        <span className={collapsed ? "sr-only" : ""}>{loggingOut ? "로그아웃 중…" : "로그아웃"}</span>
      </button>
      {logoutError && (
        <p role="alert" className="text-xs text-destructive">
          로그아웃에 실패했습니다. 다시 시도해 주세요.
        </p>
      )}
    </div>
  );

  return (
    <div data-lms-shell data-rail-compact={collapsed || undefined} className="min-h-screen bg-background md:flex">
      <a
        href="#lms-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-white focus:p-3 focus:text-black"
      >
        본문 바로가기
      </a>
      <aside
        data-lms-sidebar
        className={`hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:sticky md:top-0 md:flex md:h-screen ${instructor ? (collapsed ? "md:w-[68px]" : "md:w-56") : feedback ? "md:w-80" : "md:w-72"}`}
      >
        <div
          className={`v3-nav-brand shrink-0 border-b border-sidebar-border py-5 ${instructor ? "px-4" : "px-6"}`}
        >
          <div className="flex items-start justify-between gap-2">
            {!collapsed ? (
              <p
                className={`font-bold leading-[1.2] tracking-tight ${instructor ? "text-xl" : "text-2xl"}`}
              >
                <span className="block">K-MOVE</span>
                <span className="block">DESIGN</span>
              </p>
            ) : (
              <span className="v3-compact-brand text-lg font-bold">{focusRail ? "K-MOVE" : "K"}</span>
            )}
            {canCollapse && (
              <button
                type="button"
                onClick={toggleRail}
                aria-controls="desktop-lms-navigation"
                aria-expanded={!collapsed}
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
          id="desktop-lms-navigation"
          aria-label={instructor ? "강사 주요 메뉴" : "주요 메뉴"}
          className="flex-1 space-y-1 overflow-y-auto px-2 py-2"
        >
          {nav.map((item, index) => {
            const Icon = item.icon;
            const group = "group" in item ? item.group : null;
            const previous = nav[index - 1];
            const previousGroup = previous && "group" in previous ? previous.group : null;
            return (
              <div key={item.to}>
                {group && group !== previousGroup && !collapsed && (
                  <p
                    className={`${index ? "mt-6" : ""} px-3 pb-2 text-[11px] font-semibold tracking-wide text-muted-foreground`}
                  >
                    {group}
                  </p>
                )}
                <Link
                  to={item.to}
                  data-nav-active={navActive(item.to)}
                  className={linkCls}
                  activeOptions={{ exact: item.to === "/" }}
                  title={collapsed ? `${item.label} · ${NAV_KOREAN[item.label]}` : undefined}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />{" "}
                  <NavLabel label={item.label} hidden={collapsed && !focusRail} />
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
              <NavLabel label="SETTINGS" hidden={collapsed && !focusRail} />
            </Link>
          )}
        </nav>
        {board ? (
          <details className="v3-board-account">
            <summary data-v3-glass-control><CircleUserRound size={18} aria-hidden /> 계정 <ChevronDown size={14} aria-hidden /></summary>
            {accountControls}
          </details>
        ) : accountControls}
      </aside>
      <div className="min-w-0 flex-1">
        <header data-lms-header className="border-b border-border bg-card px-4 py-3 md:hidden">
          <div className="flex items-center justify-between gap-3">
            <p className="v3-mobile-brand font-bold">K-MOVE <span>DESIGN</span></p>
            {instructor && <span className="text-xs">{accountName} · 강사</span>}
          </div>
          <details className="mt-1">
            <summary className="min-h-10 cursor-pointer py-2 text-xs font-medium">
              {instructor ? "전체 메뉴" : "추가 메뉴"}
              {designEdition && <ChevronDown aria-hidden size={14} />}
            </summary>
            <nav aria-label="모바일 전체 메뉴" className="flex flex-wrap gap-2 pb-2">
              {nav.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={mobileLinkCls}
                  data-nav-active={navActive(item.to)}
                  activeOptions={{ exact: item.to === "/" }}
                >
                  <NavLabel label={item.label} />
                </Link>
              ))}
              {instructor && (
                <Link
                  to="/admin"
                  search={{ tab: "settings" }}
                  className={mobileLinkCls}
                  data-nav-active={location.pathname === "/admin" && activeTab === "settings"}
                >
                  <NavLabel label="SETTINGS" />
                </Link>
              )}
              {!isStudentPreview && <Link to="/password" className="min-h-10 border border-border px-3 py-2 text-xs">
                비밀번호 변경
              </Link>}
              <button
                type="button"
                onClick={() => void logout()}
            disabled={loggingOut}
            aria-busy={loggingOut}
                className="min-h-10 border border-border px-3 py-2 text-xs"
              >
                {loggingOut ? "로그아웃 중…" : "로그아웃"}
              </button>
            </nav>
            <ThemeSelect />
            {logoutError && (
              <p role="alert" className="text-xs text-destructive">
                로그아웃에 실패했습니다. 다시 시도해 주세요.
              </p>
            )}
          </details>
        </header>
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
