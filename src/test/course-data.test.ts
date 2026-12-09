import { afterEach, expect, it, vi } from "vitest";
import { courseTable, getCourseData, setTestCourseSession } from "@/lib/course-data";

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), storage: { from: vi.fn() } }));
vi.mock("@/lib/supabase", () => ({ getSupabase: () => db }));
afterEach(() => { setTestCourseSession(false); vi.clearAllMocks(); });

it("routes course records, uploads and votes to the same dataset throughout an operation", () => {
  setTestCourseSession(true);
  const test = getCourseData();
  expect(courseTable("kmove_practice_messages")).toBe("kmove_test_practice_messages");
  setTestCourseSession(false);
  test.from("kmove_photo_posts");
  test.storage.from("kmove-feedback-files");
  test.rpc("kmove_practice_my_vote", { p_poll: "ballot" });
  test.from("kmove_content_publications");
  test.rpc("kmove_append_portfolio_version", { p_payload: {} });
  expect(db.from.mock.calls).toEqual([["kmove_test_photo_posts"], ["kmove_content_publications"]]);
  expect(db.storage.from).toHaveBeenCalledWith("kmove-test-feedback-files");
  expect(db.rpc.mock.calls).toEqual([
    ["kmove_test_practice_my_vote", { p_poll: "ballot" }],
    ["kmove_append_portfolio_version", { p_payload: {} }],
  ]);
  getCourseData().from("kmove_photo_posts");
  expect(db.from).toHaveBeenLastCalledWith("kmove_photo_posts");
  expect(courseTable("kmove_practice_messages")).toBe("kmove_practice_messages");
});
