import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/AppShell";
import { Route as AssignmentsRoute } from "@/routes/_app/assignments";
import { Route as FeedRoute } from "@/routes/_app/feed";
import { Route as MaterialsRoute } from "@/routes/_app/materials";
import { STUDY_GUIDES } from "@/data/study-materials";

const auth = vi.hoisted(() => ({ status: "student", signOut: vi.fn(), username: "학습자", feedMember: true, testClassroom: false }));
vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    status: auth.status,
    canUseDailyFeed: auth.feedMember,
    user: { id: "learner", email: "learner@example.test", user_metadata: { username: auth.username } },
    signOut: auth.signOut,
  }),
}));
vi.mock("@/lib/classroom-context", () => ({
  useClassroom: () => ({
    context: auth.testClassroom ? { role: "student", managed: true, enabled: true, is_test: true } : null,
  }),
}));
vi.mock("@/components/glossary/GlossaryExampleFigure", () => ({
  GlossaryExampleFigure: () => <figure aria-label="시각 예시" />,
}));
vi.mock("@/lib/daily-feed", async (loadOriginal) => ({
  ...(await loadOriginal<typeof import("@/lib/daily-feed")>()),
  loadPhotoPage: vi.fn(async () => ({ photos: [], next: null })),
}));
beforeEach(() => {
  Object.assign(auth, { status: "student", username: "학습자", feedMember: true, testClassroom: false });
});
afterEach(cleanup);

async function renderLearningNavigation(initialEntries = ["/glossary"]) {
  const root = createRootRouteWithContext<{ queryClient: QueryClient }>()({ component: Outlet });
  const app = createRoute({
    getParentRoute: () => root,
    id: "/_app",
    path: "",
    ssr: false,
    component: () => (
      <AppShell>
        <Outlet />
      </AppShell>
    ),
  });
  const feed = createRoute({
    getParentRoute: () => app,
    path: "/feed",
    component: FeedRoute.options.component!,
  });
  const glossary = createRoute({
    getParentRoute: () => app,
    path: "/glossary",
    component: () => <h1>디자인 용어집</h1>,
  });
  const original = createRoute({
    getParentRoute: () => app,
    path: "/origin",
    component: () => <h1>이전 화면</h1>,
  });
  const materials = createRoute({
    getParentRoute: () => app,
    path: "/materials",
    validateSearch: (search: Record<string, unknown>): { guide?: string } => {
      const validator = MaterialsRoute.options.validateSearch;
      if (typeof validator !== "function")
        throw new Error("Materials route requires a query validator");
      return Reflect.apply(validator, undefined, [search]);
    },
    component: MaterialsRoute.options.component!,
  });
  const assignments = createRoute({
    getParentRoute: () => app,
    path: "/assignments",
    beforeLoad: (context) => {
      const beforeLoad = AssignmentsRoute.options.beforeLoad;
      if (typeof beforeLoad !== "function")
        throw new Error("Assignments route requires a redirect");
      return Reflect.apply(beforeLoad, undefined, [context]);
    },
  });
  const feedback = createRoute({
    getParentRoute: () => app,
    path: "/feedback",
    component: () => <h1>과제&피드백</h1>,
  });
  const history = createMemoryHistory({ initialEntries, initialIndex: initialEntries.length - 1 });
  const router = createRouter({
    routeTree: root.addChildren([
      app.addChildren([feed, glossary, original, materials, assignments, feedback]),
    ]),
    context: { queryClient: new QueryClient() },
    history,
    defaultPendingMinMs: 0,
  });
  await router.load();
  render(<QueryClientProvider client={router.options.context.queryClient}><RouterProvider router={router} /></QueryClientProvider>);
  await screen.findByRole("heading", {
    name: initialEntries[initialEntries.length - 1]?.startsWith("/materials")
      ? "RESOURCES"
      : /^\/(assignments|feedback)/.test(initialEntries[initialEntries.length - 1] ?? "")
        ? "과제&피드백"
        : "디자인 용어집",
    level: 1,
  });
  return { router, history };
}

describe("Separate glossary and study materials navigation", () => {
  it.each([false, true])("opens the working K-MOVE photo feed on desktop and mobile (test=%s)", async (testClassroom) => {
    Object.assign(auth, { username: testClassroom ? "수강생K" : "학습자", testClassroom, feedMember: true });
    await renderLearningNavigation();
    const sidebar = within(screen.getByRole("navigation", { name: "주요 메뉴" }));
    expect(sidebar.getByRole("link", { name: "OUR SPACE 우리의 일상" })).toHaveAttribute("href", "/feed");
    fireEvent.click(within(screen.getByRole("banner")).getByRole("button", { name: "메뉴" }));
    const mobile = within(screen.getByRole("navigation", { name: "모바일 전체 메뉴" }));
    fireEvent.click(mobile.getByRole("link", { name: "우리의 일상 OUR SPACE" }));
    expect(await screen.findByRole("button", { name: "사진 올리기" })).toBeEnabled();
    expect(screen.queryByText(/테스트 계정 미리보기입니다/)).toBeNull();
  });

  it.each([["수강생T", true], ["수강생C", true], ["개인 수강생", false], ["코호트 수강생", false]])(
    "uses the same feed eligibility on desktop, mobile and direct entry for %s", async (username, testClassroom) => {
      Object.assign(auth, { username, testClassroom, feedMember: false });
      const { router } = await renderLearningNavigation();
      expect(screen.queryByRole("link", { name: /OUR SPACE/ })).toBeNull();
      fireEvent.click(within(screen.getByRole("banner")).getByRole("button", { name: "메뉴" }));
      expect(within(screen.getByRole("navigation", { name: "모바일 전체 메뉴" })).queryByRole("link", { name: /OUR SPACE/ })).toBeNull();
      await act(async () => { await router.navigate({ to: "/feed" }); });
      expect(await screen.findByText(/K-MOVE 수강생과 강사가 이용/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "사진 올리기" })).toBeNull();
    },
  );

  it("reveals account actions from the sidebar and closes them with Escape", async () => {
    await renderLearningNavigation();
    const trigger = screen.getByRole("button", { name: "학습자 계정 메뉴" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "로그아웃" })).toBeNull();
    fireEvent.click(trigger);
    const panel = within(await screen.findByRole("dialog", { name: "계정 메뉴" }));
    expect(panel.getByRole("link", { name: "비밀번호 변경" })).toHaveAttribute("href", "/password");
    fireEvent.click(panel.getByRole("button", { name: "로그아웃" }));
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledOnce());
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "false"));
  });

  it("offers both destinations on desktop and mobile and preserves access to assignments and portfolio", async () => {
    await renderLearningNavigation();
    for (const name of ["주요 메뉴", "하단 메뉴"]) {
      const menu = within(screen.getByRole("navigation", { name }));
      expect(menu.getByRole("link", { name: "RESOURCES 학습자료" })).toHaveAttribute(
        "href",
        "/materials",
      );
      expect(menu.getByRole("link", { name: "FEEDBACK 과제&피드백" })).toHaveAttribute(
        "href",
        "/feedback",
      );
      expect(menu.queryByRole("link", { name: "과제" })).not.toBeInTheDocument();
    }
    const sidebar = within(screen.getByRole("navigation", { name: "주요 메뉴" }));
    expect(sidebar.getByRole("link", { name: "GLOSSARY 용어집" })).toHaveAttribute(
      "href",
      "/glossary",
    );
    const moreMenu = within(screen.getByRole("banner")).getByRole("button", { name: "메뉴" });
    expect(
      within(screen.getByRole("navigation", { name: "주요 메뉴" })).getByRole("link", {
        name: "OUR PROMISE 우리의 약속",
      }),
    ).toHaveAttribute("href", "/promises");
    expect(moreMenu).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(moreMenu);
    const mobileMenu = within(screen.getByRole("navigation", { name: "모바일 전체 메뉴" }));
    expect(mobileMenu.getByRole("link", { name: "우리의 약속 OUR PROMISE" })).toHaveAttribute(
      "href",
      "/promises",
    );
    expect(mobileMenu.getByRole("link", { name: "포트폴리오 PORTFOLIO" })).toHaveAttribute(
      "href",
      "/portfolio",
    );
    expect(mobileMenu.getByRole("link", { name: "용어집 GLOSSARY" })).toHaveAttribute(
      "href",
      "/glossary",
    );
  });

  it.each(["student", "instructor"])(
    "offers one assignments-and-feedback destination for %s on desktop and mobile",
    async (role) => {
      auth.status = role;
      await renderLearningNavigation(["/feedback"]);
      for (const name of [role === "instructor" ? "강사 주요 메뉴" : "주요 메뉴", "하단 메뉴"]) {
        const menu = within(screen.getByRole("navigation", { name }));
        const link = menu.getByRole("link", { name: "FEEDBACK 과제&피드백" });
        if (name !== "하단 메뉴") {
          const feed = menu.getByRole("link", { name: "OUR SPACE 우리의 일상" });
          expect(feed).toHaveAttribute("href", "/feed");
          expect(feed).toHaveAttribute("data-nav-active", "false");
        }
        expect(link).toHaveAttribute("href", "/feedback");
        expect(link).toHaveAttribute("data-nav-active", "true");
        expect(
          menu.queryByRole("link", { name: /^(과제|과제 관리|피드백)$/ }),
        ).not.toBeInTheDocument();
        expect(
          menu.getAllByRole("link").some((item) => item.getAttribute("href") === "/assignments"),
        ).toBe(false);
      }
      fireEvent.click(within(screen.getByRole("banner")).getByRole("button", { name: "메뉴" }));
      const mobileMenu = within(screen.getByRole("navigation", { name: "모바일 전체 메뉴" }));
      expect(mobileMenu.getByRole("link", { name: "과제&피드백 FEEDBACK" })).toHaveAttribute(
        "href",
        "/feedback",
      );
      expect(
        mobileMenu.queryByRole("link", { name: /^(과제|과제 관리|피드백)$/ }),
      ).not.toBeInTheDocument();
    },
  );

  it.each(["student", "instructor"])(
    "redirects a legacy %s assignment bookmark without dropping submission filters or adding a history entry",
    async (role) => {
      auth.status = role;
      const { router, history } = await renderLearningNavigation([
        "/origin",
        "/assignments?session=2&assignment=assignment-a&submission=submission-a",
      ]);
      expect(router.state.location.pathname).toBe("/feedback");
      expect(router.state.location.search).toEqual({
        session: 2,
        assignment: "assignment-a",
        submission: "submission-a",
      });
      expect(history.length).toBe(2);
      await act(async () => {
        history.back();
      });
      expect(await screen.findByRole("heading", { name: "이전 화면" })).toBeVisible();
      expect(router.state.location.pathname).toBe("/origin");
    },
  );

  it("renders the materials page without redirect and preserves guide state through Back and Forward", async () => {
    const { router, history } = await renderLearningNavigation(["/origin", "/materials"]);
    expect(router.state.location.pathname).toBe("/materials");
    expect(history.length).toBe(2);
    const guide = STUDY_GUIDES.find((item) => item.topic === "systems")!;
    fireEvent.change(screen.getByRole("combobox", { name: "가이드 주제" }), {
      target: { value: "systems" },
    });
    fireEvent.change(screen.getByRole("searchbox", { name: "학습 가이드 검색" }), {
      target: { value: guide.title },
    });
    fireEvent.click(screen.getByText(guide.title, { exact: true }).closest("a")!);
    await screen.findByRole("article", { name: guide.title });
    await waitFor(() => expect(router.state.location.search).toEqual({ guide: guide.id }));
    expect(history.length).toBe(3);
    await act(async () => {
      history.back();
    });
    await screen.findByRole("searchbox", { name: "학습 가이드 검색" });
    expect(screen.getByRole("searchbox", { name: "학습 가이드 검색" })).toHaveValue(guide.title);
    expect(screen.getByRole("combobox", { name: "가이드 주제" })).toHaveValue("systems");
    expect(screen.getByText(guide.title, { exact: true }).closest("a")).toHaveFocus();
    await act(async () => {
      history.forward();
    });
    expect(await screen.findByRole("article", { name: guide.title })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "학습자료 목록" }));
    await screen.findByRole("searchbox", { name: "학습 가이드 검색" });
    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });

  it("validates guide queries and opens a valid bookmarked lesson", async () => {
    const validator = MaterialsRoute.options.validateSearch;
    expect(typeof validator).toBe("function");
    if (typeof validator !== "function") return;
    expect(Reflect.apply(validator, undefined, [{ guide: "<script>" }])).toEqual({});
    expect(Reflect.apply(validator, undefined, [{ guide: ["ux-ui-foundations"] }])).toEqual({});
    expect(Reflect.apply(validator, undefined, [{ guide: "a".repeat(101) }])).toEqual({});
    const guide = STUDY_GUIDES[0]!;
    await renderLearningNavigation([`/materials?guide=${guide.id}`]);
    expect(await screen.findByRole("article", { name: guide.title })).toBeVisible();
  });

  it("continues to the next guide with URL history and returns focus to the original filtered result", async () => {
    const { router, history } = await renderLearningNavigation(["/materials"]);
    const [guide, nextGuide] = STUDY_GUIDES.filter((item) => item.topic === "systems");
    expect(guide).toBeDefined();
    expect(nextGuide).toBeDefined();
    fireEvent.change(screen.getByRole("combobox", { name: "가이드 주제" }), {
      target: { value: "systems" },
    });
    fireEvent.change(screen.getByRole("searchbox", { name: "학습 가이드 검색" }), {
      target: { value: guide!.title },
    });
    fireEvent.click(screen.getByText(guide!.title, { exact: true }).closest("a")!);
    await screen.findByRole("article", { name: guide!.title });
    fireEvent.click(screen.getByRole("tab", { name: "내 작업에 적용" }));
    fireEvent.click(
      within(screen.getByRole("navigation", { name: "다음 가이드" })).getByRole("link"),
    );
    expect(await screen.findByRole("article", { name: nextGuide!.title })).toBeVisible();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    await waitFor(() => expect(router.state.location.search).toEqual({ guide: nextGuide!.id }));
    expect(screen.getByRole("tab", { name: "개념 이해" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("navigation", { name: "다음 가이드" })).not.toBeInTheDocument();

    await act(async () => {
      history.back();
    });
    expect(await screen.findByRole("article", { name: guide!.title })).toBeVisible();
    await waitFor(() => expect(router.state.location.search).toEqual({ guide: guide!.id }));
    await act(async () => {
      history.forward();
    });
    expect(await screen.findByRole("article", { name: nextGuide!.title })).toBeVisible();
    await waitFor(() => expect(router.state.location.search).toEqual({ guide: nextGuide!.id }));

    fireEvent.click(screen.getByRole("button", { name: "학습자료 목록" }));
    await screen.findByRole("searchbox", { name: "학습 가이드 검색" });
    await waitFor(() => expect(router.state.location.search).toEqual({}));
    expect(screen.getByRole("searchbox", { name: "학습 가이드 검색" })).toHaveValue(guide!.title);
    expect(screen.getByRole("combobox", { name: "가이드 주제" })).toHaveValue("systems");
    expect(screen.getByText(guide!.title, { exact: true }).closest("a")).toHaveFocus();
  });
});
