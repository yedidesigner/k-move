import { Buffer } from "node:buffer";
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { expect, it, vi } from "vitest";
import { CASE_FILE_PREFIX, privateCaseResponse } from "../server/private-case-files";

const file = "lesson.pdf";
const id = createHash("sha256").update(file).digest("hex").slice(0, 32);
const userId = "00000000-0000-4000-8000-000000000001";
const data = Buffer.from("sample classroom PDF content");
const key = randomBytes(32);
const chunkSize = 2 * 1024 * 1024;
function seal(source: Buffer, index: number) {
  const nonce = randomBytes(12);
  const encoder = createCipheriv("aes-256-gcm", key, nonce);
  encoder.setAAD(Buffer.from("kmove-case-v1\n" + file + "\n" + index));
  return Buffer.concat([nonce, encoder.update(source), encoder.final(), encoder.getAuthTag()]).toString("base64");
}
function fixture(role: string, payload = data) {
  const calls: string[] = [];
  const authFetch = vi.fn<typeof fetch>(async (url, init) => {
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-token");
    const target = new URL(String(url));
    calls.push(target.pathname);
    if (target.pathname === "/auth/v1/user") return Response.json({ id: userId });
    expect(target.searchParams.get("id")).toBe("eq." + userId);
    expect(target.searchParams.get("select")).toBe("role");
    return Response.json([{ role }]);
  });
  const readChunk = vi.fn(async (_id: string, i: number) => seal(payload.subarray(i * chunkSize, (i + 1) * chunkSize), i));
  return { url: "https://example.invalid", publishableKey: "test-public", contentKey: key.toString("hex"), files: { [id]: payload.length }, authFetch, readChunk, calls };
}
function request(path: string, headers: Record<string, string> = {}, method = "GET") {
  return new Request("https://lms.example" + path, { headers, method });
}
const path = CASE_FILE_PREFIX + file;
const auth = { Authorization: "Bearer test-token" };

it("retires former classroom downloads, passes public ticket materials to the static server", async () => {
  const f = fixture("instructor");
  expect((await privateCaseResponse(request("/materials/service-cases/old.pdf"), f))?.status).toBe(404);
  expect(await privateCaseResponse(request("/materials/service-cases/KMOVE_Service_Lifecycle_Studio.pdf"), f)).toBeNull();
  expect(await privateCaseResponse(request("/materials/service-cases/ticketing.html"), f)).toBeNull();
  expect(f.authFetch).not.toHaveBeenCalled();
});
it("keeps anonymous, rejected credentials and verified students away from the payload", async () => {
  const f = fixture("student");
  expect((await privateCaseResponse(request(path), f))?.status).toBe(401);
  expect(f.authFetch).not.toHaveBeenCalled();
  expect((await privateCaseResponse(request(path, auth), f))?.status).toBe(403);
  expect(f.calls).toEqual(["/auth/v1/user", "/rest/v1/kmove_profiles"]);
  f.authFetch.mockResolvedValueOnce(new Response(null, { status: 401 }));
  expect((await privateCaseResponse(request(path, auth), f))?.status).toBe(401);
  expect(f.readChunk).not.toHaveBeenCalled();
});
it("serves only authenticated instructor files with original bytes and no shared cache", async () => {
  const f = fixture("instructor");
  const response = (await privateCaseResponse(request(path, auth), f))!;
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/pdf");
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(await response.text()).toBe(data.toString());
  expect(f.readChunk).toHaveBeenCalledExactlyOnceWith(id, 0);
  expect((await privateCaseResponse(request(CASE_FILE_PREFIX + "absent.pdf", auth), f))?.status).toBe(404);
});
it("fails closed on authentication upstream outage or an invalid ciphertext", async () => {
  const f = fixture("instructor");
  f.authFetch.mockRejectedValueOnce(new Error("unavailable"));
  expect((await privateCaseResponse(request(path, auth), f))?.status).toBe(503);
  expect(f.readChunk).not.toHaveBeenCalled();
  f.readChunk.mockResolvedValueOnce("invalid");
  expect((await privateCaseResponse(request(path, auth), f))?.status).toBe(503);
});
it("authenticates bounded range downloads for larger files, including cross-chunk offsets", async () => {
  const big = Buffer.alloc(chunkSize + 123, 65);
  big.fill(66, chunkSize);
  const f = fixture("instructor", big);
  expect((await privateCaseResponse(request(path, auth), f))?.status).toBe(413);
  const headers = { ...auth, Range: "bytes=" + (chunkSize - 2) + "-" + (chunkSize + 3) };
  const response = (await privateCaseResponse(request(path, headers), f))!;
  expect(response.status).toBe(206);
  expect(response.headers.get("content-range")).toBe("bytes " + (chunkSize - 2) + "-" + (chunkSize + 3) + "/" + big.length);
  expect(await response.text()).toBe("AABBBB");
  expect((await privateCaseResponse(request(path, { ...auth, Range: "bytes=99999999-99999999" }), f))?.status).toBe(416);
});
