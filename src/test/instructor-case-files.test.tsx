import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InstructorCaseFile } from "@/components/InstructorCaseAssets";

vi.mock("@/lib/supabase", () => ({
  getSupabase: () => ({
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "test-instructor-token" } },
      }),
    },
  }),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("instructor-only case files", () => {
  it("fetches two validated private ranges and downloads the entire ZIP", async () => {
    const bytes = new Uint8Array(2 * 1024 * 1024 + 2).fill(7);
    const fetchFile = vi.fn(async (_url: string, init: RequestInit) => {
      const headers = new Headers(init.headers);
      expect(headers.get("authorization")).toBe("Bearer test-instructor-token");
      const start = headers.get("range") === "bytes=0-2097151" ? 0 : 2097152;
      const end = Math.min(start + 2097151, bytes.length - 1);
      return new Response(bytes.slice(start, end + 1), {
        status: 206,
        headers: { "Content-Range": `bytes ${start}-${end}/${bytes.length}` },
      });
    });
    vi.stubGlobal("fetch", fetchFile);
    const makeUrl = vi.fn((_blob: Blob) => "blob:test-archive");
    vi.stubGlobal(
      "URL",
      Object.assign(class extends URL {}, { createObjectURL: makeUrl, revokeObjectURL: vi.fn() }),
    );
    render(<InstructorCaseFile name="examples.zip" />);
    const link = await screen.findByRole("link", { name: "파일 다운로드" });
    expect(link).toHaveAttribute("download", "examples.zip");
    expect(makeUrl.mock.calls[0]?.[0].size).toBe(bytes.length);
    expect(fetchFile).toHaveBeenCalledTimes(2);
    expect(fetchFile.mock.calls[1]?.[0]).toBe("/api/instructor/service-cases/examples.zip");
  });

  it("offers a retry and no partial download after a broken range", async () => {
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response(new Uint8Array(2), {
          status: 206,
          headers: { "Content-Range": "bytes 999-1000/1001" },
        }),
    );
    render(<InstructorCaseFile name="examples.zip" />);
    await waitFor(() => expect(screen.getByRole("alert")).toBeVisible());
    expect(screen.queryByRole("link", { name: "파일 다운로드" })).not.toBeInTheDocument();
  });
});
