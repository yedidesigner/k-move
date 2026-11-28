import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { StudyMaterials } from "@/components/StudyMaterials";
import type { InstructorCaseCatalog } from "@/components/ServiceCaseStudies";

afterEach(cleanup);

const catalog: InstructorCaseCatalog = {
  cases: [
    ["service-case-airbnb", "Level 2 - Airbnb", "숙소 예약", "에어비앤비", "airbnb.html"],
    ["service-case-uber-eats", "Level 3 - Uber Eats", "음식 배달", "우버이츠", "uber-eats.html"],
  ].map(([id, title, kind, keywords, filename]) => ({
    id: id!,
    title: title!,
    kind: kind!,
    keywords: keywords!,
    image: "test.jpg",
    alt: "",
    question: "",
    summary: "",
    exercise: "",
    resources: [{ title: "서비스 실습", format: "실습", href: "/materials?caseFile=" + filename }],
  })),
  sharedResources: [
    { title: "사례 비교 자료", format: "PDF", href: "/materials?caseFile=sample.pdf" },
  ],
  ticketResources: [{ title: "편집 원본", format: "FIGMA", href: "https://www.figma.com/" }],
};

describe("서비스 제작 사례", () => {
  it("shows only the ticketing case on the student shortcut, index and detail", () => {
    render(<StudyMaterials />);
    const shortcut = screen.getByRole("link", { name: /서비스 제작 사례/ });
    expect(shortcut).toHaveTextContent("Level 1 - 티켓예매");
    expect(shortcut).not.toHaveTextContent(/Airbnb|Uber Eats|Level [23]/);
    fireEvent.click(shortcut);
    const sequence = screen.getByRole("list", { name: "서비스 제작 사례 학습 순서" });
    expect(within(sequence).getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: "세 사례 비교 실습" })).not.toBeInTheDocument();
    fireEvent.click(within(sequence).getByRole("link"));
    expect(screen.getByRole("heading", { name: "Level 1 - 티켓예매", level: 1 })).toBeVisible();
    const links = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(links).toContain("/materials/service-cases/ticketing.html");
    expect(links).toContain("/materials/service-cases/KMOVE_Service_Lifecycle_Studio.pdf");
    expect(links.join(" ")).not.toMatch(/figma|caseFile|airbnb|uber-eats/i);
    expect(screen.queryByRole("link", { name: /다음 수업/ })).not.toBeInTheDocument();
  });

  it.each(["Airbnb", "Level 2", "Uber Eats", "Level 3"])(
    "does not expose hidden courses in student search for %s",
    (query) => {
      render(<StudyMaterials />);
      fireEvent.change(screen.getByRole("searchbox"), { target: { value: query } });
      expect(screen.queryByRole("link", { name: /서비스 제작 사례/ })).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("검색 결과 0개");
    },
  );

  it.each(["service-case-airbnb", "service-case-uber-eats"])(
    "treats private deep link %s as unknown for students",
    (guideId) => {
      render(<StudyMaterials guideId={guideId} />);
      expect(screen.getByRole("status")).toHaveTextContent("이 가이드를 찾을 수 없습니다");
      expect(screen.queryByText(/Level [23]|비공개|Airbnb|Uber Eats/i)).not.toBeInTheDocument();
    },
  );

  it("opens the three renamed instructor stages and the private comparison", () => {
    render(<StudyMaterials caseCatalog={catalog} />);
    fireEvent.click(screen.getByRole("link", { name: /서비스 제작 사례/ }));
    const sequence = screen.getByRole("list", { name: "서비스 제작 사례 학습 순서" });
    const stages = within(sequence).getAllByRole("link");
    expect(stages.map((link) => link.getAttribute("href"))).toEqual([
      "/materials?guide=service-case-chroma",
      "/materials?guide=service-case-airbnb",
      "/materials?guide=service-case-uber-eats",
    ]);
    expect(within(sequence).getAllByText(/비공개/)).toHaveLength(2);
    fireEvent.click(stages[0]!);
    expect(screen.getByRole("link", { name: /편집 원본/ })).toBeVisible();
    for (const item of catalog.cases) {
      fireEvent.click(screen.getByRole("link", { name: /다음 수업/ }));
      expect(screen.getByRole("heading", { name: item.title, level: 1 })).toBeVisible();
      expect(screen.getByRole("link", { name: /서비스 실습/ })).toHaveAttribute(
        "href",
        item.resources[0]!.href,
      );
    }
    fireEvent.click(screen.getByRole("link", { name: /세 사례 비교 실습으로/ }));
    expect(screen.getByRole("link", { name: /사례 비교 자료/ })).toHaveAttribute(
      "href",
      "/materials?caseFile=sample.pdf",
    );
  });

  it("allows instructor search and stops showing a private course as soon as access is withdrawn", () => {
    const view = render(<StudyMaterials caseCatalog={catalog} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Airbnb" } });
    expect(screen.getByRole("status")).toHaveTextContent("검색 결과 1개");
    expect(screen.getByRole("link", { name: /서비스 제작 사례/ })).toHaveTextContent(
      "Level 2 - Airbnb",
    );
    view.rerender(<StudyMaterials />);
    expect(screen.getByRole("status")).toHaveTextContent("검색 결과 0개");
    expect(screen.queryByRole("link", { name: /서비스 제작 사례/ })).not.toBeInTheDocument();
  });
});
