import { Buffer } from "node:buffer";
import { createDecipheriv, createHash } from "node:crypto";

export const CASE_FILE_PREFIX = "/api/instructor/service-cases/";
const OLD_PREFIX = "/materials/service-cases/";
const publicFiles = new Set([
  "Chroma_City_Artwork.jpg",
  "ticketing.html",
  "KMOVE_Service_Lifecycle_Studio.pdf",
  "KMOVE_Ticketing_107_Terms.pdf",
  "KMOVE_Ticketing_Service_Blueprint.pdf",
]);
const chunkBytes = 2 * 1024 * 1024;
const mimeTypes: Record<string, string> = {
  html: "text/html; charset=utf-8",
  json: "application/json; charset=utf-8",
  jpg: "image/jpeg",
  pdf: "application/pdf",
  zip: "application/zip",
};
const privateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  Vary: "Authorization",
};

type Options = {
  url: string | undefined;
  publishableKey: string | undefined;
  contentKey: string | undefined;
  files: Record<string, number>;
  readChunk: (id: string, index: number) => Promise<string>;
  authFetch?: typeof fetch;
};

function empty(status: number, extra: HeadersInit = {}) {
  return new Response(null, { status, headers: { ...privateHeaders, ...extra } });
}

async function instructorStatus(authorization: string | null, options: Options) {
  if (!authorization || !/^Bearer [^\s,]+$/i.test(authorization)) return 401;
  if (!options.url || !options.publishableKey) return 503;
  const authFetch = options.authFetch ?? fetch;
  const init = {
    headers: { Authorization: authorization, apikey: options.publishableKey },
    cache: "no-store" as const,
    redirect: "error" as const,
  };
  const user = await authFetch(new URL("/auth/v1/user", options.url), init);
  if (!user.ok) return user.status === 401 || user.status === 403 ? 401 : 503;
  const { id } = await user.json();
  if (typeof id !== "string" || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)) return 401;
  const roleUrl = new URL("/rest/v1/kmove_profiles", options.url);
  roleUrl.search = new URLSearchParams({ select: "role", id: "eq." + id }).toString();
  const profile = await authFetch(roleUrl, init);
  if (!profile.ok) return profile.status === 401 || profile.status === 403 ? 403 : 503;
  const rows = await profile.json();
  return Array.isArray(rows) && rows.length === 1 && rows[0]?.role === "instructor" ? 200 : 403;
}

function byteRange(value: string, size: number) {
  const match = /^bytes=(\d+)-(\d*)$/.exec(value);
  if (!match) return null;
  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end) return null;
  return { start, end };
}

function decrypt(encoded: string, key: Buffer, name: string, index: number) {
  const envelope = Buffer.from(encoded, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, envelope.subarray(0, 12));
  decipher.setAAD(Buffer.from("kmove-case-v1\n" + name + "\n" + index));
  decipher.setAuthTag(envelope.subarray(-16));
  return Buffer.concat([decipher.update(envelope.subarray(12, -16)), decipher.final()]);
}

export async function privateCaseResponse(request: Request, options: Options): Promise<Response | null> {
  const path = new URL(request.url).pathname;
  if (path.startsWith(OLD_PREFIX) && !publicFiles.has(path.slice(OLD_PREFIX.length))) return empty(404);
  if (!path.startsWith(CASE_FILE_PREFIX)) return null;
  if (!["GET", "HEAD"].includes(request.method)) return empty(405, { Allow: "GET, HEAD" });
  try {
    const status = await instructorStatus(request.headers.get("Authorization"), options);
    if (status !== 200) return empty(status);
    const name = path.slice(CASE_FILE_PREFIX.length);
    if (!/^[\w.-]+$/.test(name)) return empty(404);
    const id = createHash("sha256").update(name).digest("hex").slice(0, 32);
    const size = options.files[id];
    if (!size) return empty(404);
    if (!/^[a-f\d]{64}$/i.test(options.contentKey ?? "")) return empty(503);
    const rangeHeader = request.headers.get("Range");
    const range = rangeHeader ? byteRange(rangeHeader, size) : { start: 0, end: size - 1 };
    if (!range) return empty(416, { "Content-Range": "bytes */" + size });
    const length = range.end - range.start + 1;
    if (request.method !== "HEAD" && length > chunkBytes) return empty(413, { "Accept-Ranges": "bytes" });
    const headers = {
      ...privateHeaders,
      "Content-Type": mimeTypes[name.split(".").pop() ?? ""] ?? "application/octet-stream",
      "Content-Disposition": (name.endsWith(".zip") ? "attachment" : "inline") + '; filename="' + name + '"',
      "Accept-Ranges": "bytes",
      "Content-Length": String(length),
      ...(rangeHeader ? { "Content-Range": "bytes " + range.start + "-" + range.end + "/" + size } : {}),
    };
    if (request.method === "HEAD") return new Response(null, { status: rangeHeader ? 206 : 200, headers });
    const key = Buffer.from(options.contentKey!, "hex");
    const pieces: Buffer[] = [];
    for (let i = Math.floor(range.start / chunkBytes); i <= Math.floor(range.end / chunkBytes); i++) {
      const part = decrypt(await options.readChunk(id, i), key, name, i);
      pieces.push(part.subarray(Math.max(0, range.start - i * chunkBytes), range.end - i * chunkBytes + 1));
    }
    return new Response(new Uint8Array(Buffer.concat(pieces)), { status: rangeHeader ? 206 : 200, headers });
  } catch {
    return empty(503);
  }
}
