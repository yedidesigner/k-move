import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { StudyMaterials } from "@/components/StudyMaterials";

afterEach(cleanup);

describe("서비스 제작 사례", () => {
  it("opens in teaching order from the shared Resources catalog and supports transitions", () => {
    render(<StudyMaterials />);
    fireEvent.click(screen.getByRole("link", { name: /서비스 제작 사례/ }));
    const sequence = screen.getByRole("list", { name: "서비스 제작 사례 학습 순서" });
    const stages = within(sequence).getAllByRole("link");
    expect(stages.map((link) => link.getAttribute("href"))).toEqual([
      "/materials?guide=service-case-chroma",
      "/materials?guide=service-case-airbnb",
      "/materials?guide=service-case-uber-eats",
    ]);
    fireEvent.click(stages[0]!);
    expect(screen.getByRole("heading", { name: "도시의 색", level: 1 })).toBeVisible();
    fireEvent.click(screen.getByRole("link", { name: /다음 수업/ }));
    expect(screen.getByRole("heading", { name: "Airbnb", level: 1 })).toBeVisible();
    fireEvent.click(screen.getByRole("link", { name: /다음 수업/ }));
    expect(screen.getByRole("heading", { name: "Uber Eats", level: 1 })).toBeVisible();
    fireEvent.click(screen.getByRole("link", { name: /세 사례 비교 실습으로/ }));
    expect(screen.getByRole("heading", { name: "세 사례 비교 실습" })).toBeVisible();
    fireEvent.click(screen.getByRole("link", { name: "학습자료 목록" }));
    expect(screen.getByRole("heading", { name: "RESOURCES" })).toBeVisible();
  });

  it("finds the case path by app name and includes it in the result count", () => {
    render(<StudyMaterials />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Airbnb" } });
    expect(screen.getByRole("status")).toHaveTextContent("검색 결과 1개");
    const result = screen.getByRole("list", { name: "주제별 학습 가이드" });
    expect(within(result).getByRole("link", { name: /서비스 제작 사례/ })).toHaveAttribute(
      "href",
      "/materials?guide=service-case-studies",
    );
    expect(screen.queryByText("일치하는 가이드가 없습니다.")).not.toBeInTheDocument();
  });

  it.each([
    ["service-case-chroma", "도시의 색", "KMOVE_Service_Lifecycle_Studio.pdf"],
    ["service-case-airbnb", "Airbnb", "airbnb.html"],
    ["service-case-uber-eats", "Uber Eats", "uber-eats.html"],
  ])("can reopen %s directly with classroom materials on the LMS origin", (id, name, file) => {
    render(<StudyMaterials guideId={id} />);
    expect(screen.getByRole("heading", { name, level: 1 })).toBeVisible();
    expect(
      screen
        .getAllByRole("link")
        .some((link) => link.getAttribute("href") === `/materials/service-cases/${file}`),
    ).toBe(true);
  });
});
