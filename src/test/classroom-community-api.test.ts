import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CLASSROOM_FILE_BUCKET,
  createClassroomPost,
  discardClassroomPostDraft,
  type ClassroomPostDraft,
} from "@/lib/classrooms";

const db = vi.hoisted(() => ({
  from: vi.fn(),
  storage: vi.fn(),
  insert: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  lookup: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  uuid: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({
  getSupabase: () => ({ from: db.from, storage: { from: db.storage } }),
}));

function draft(): ClassroomPostDraft {
  return {
    id: "post-id",
    classId: "class-id",
    userId: "student-id",
    uploaded: [],
    attemptedInsert: false,
  };
}
function pdf() {
  return new File(["%PDF-example"], "my-work.pdf", { type: "application/pdf" });
}
beforeEach(() => {
  db.from.mockReset().mockImplementation(() => ({ insert: db.insert, select: db.select }));
  db.select.mockReset().mockImplementation(() => ({ eq: db.eq }));
  db.eq.mockReset().mockImplementation(() => ({ maybeSingle: db.lookup }));
  db.lookup.mockReset().mockResolvedValue({ data: null, error: null });
  db.insert.mockReset().mockResolvedValue({ error: null });
  db.storage.mockReset().mockImplementation(() => ({ upload: db.upload, remove: db.remove }));
  db.upload.mockReset().mockResolvedValue({ error: null });
  db.remove.mockReset().mockResolvedValue({ error: null });
  db.uuid.mockReset().mockReturnValue("attachment-id");
  vi.stubGlobal("crypto", { randomUUID: db.uuid });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("교실 게시물 재전송 API", () => {
  it("keeps one post UUID and reuses already-uploaded files after an insert failure", async () => {
    const pending = draft();
    const file = pdf();
    const input = { body: "내 디자인 과제", kind: "homework" as const, files: [file] };
    db.insert
      .mockResolvedValueOnce({ error: { message: "temporary insert failure" } })
      .mockResolvedValueOnce({ error: null });
    await expect(createClassroomPost(pending, input)).rejects.toThrow("temporary insert failure");
    expect(pending.attemptedInsert).toBe(true);
    expect(pending.uploaded).toEqual([
      expect.objectContaining({
        id: "attachment-id",
        path: "class-id/student-id/post-id/attachment-id.pdf",
        name: "my-work.pdf",
      }),
    ]);
    await createClassroomPost(pending, input);
    expect(db.insert).toHaveBeenCalledTimes(2);
    for (const [row] of db.insert.mock.calls) {
      expect(row).toMatchObject({
        id: "post-id",
        class_id: "class-id",
        author_id: "student-id",
        kind: "homework",
        attachments: pending.uploaded,
      });
    }
    expect(db.upload).toHaveBeenCalledExactlyOnceWith(
      "class-id/student-id/post-id/attachment-id.pdf",
      expect.any(Blob),
      { contentType: "application/pdf", upsert: false },
    );
    expect(db.storage).toHaveBeenCalledExactlyOnceWith(CLASSROOM_FILE_BUCKET);
    expect(db.uuid).toHaveBeenCalledOnce();
    expect(db.eq).toHaveBeenNthCalledWith(1, "id", "post-id");
    expect(db.eq).toHaveBeenNthCalledWith(2, "id", "post-id");
  });

  it("treats an ambiguous insert response as success when the same post already exists", async () => {
    const pending = draft();
    db.insert.mockResolvedValue({ error: { message: "response lost" } });
    db.lookup.mockResolvedValue({ data: { id: "post-id" }, error: null });
    await expect(
      createClassroomPost(pending, { body: "등록된 과제", kind: "homework", files: [] }),
    ).resolves.toBeUndefined();
    expect(db.insert).toHaveBeenCalledOnce();
    expect(db.eq).toHaveBeenCalledExactlyOnceWith("id", "post-id");
    expect(db.upload).not.toHaveBeenCalled();
  });

  it("checks the existing post before a retry can upload or insert anything again", async () => {
    const pending = { ...draft(), attemptedInsert: true };
    db.lookup.mockResolvedValue({ data: { id: "post-id" }, error: null });
    await createClassroomPost(pending, { body: "등록된 과제", kind: "homework", files: [pdf()] });
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.upload).not.toHaveBeenCalled();
    expect(db.uuid).not.toHaveBeenCalled();
  });

  it("does not remove a possibly committed file when draft cleanup cannot check the post", async () => {
    const pending = {
      ...draft(),
      attemptedInsert: true,
      uploaded: [
        {
          id: "attachment-id",
          path: "class-id/student-id/post-id/attachment-id.pdf",
          name: "my-work.pdf",
          size: 10,
          mime: "application/pdf",
          kind: "file" as const,
        },
      ],
    };
    db.lookup
      .mockResolvedValueOnce({ data: null, error: { message: "lookup unavailable" } })
      .mockResolvedValueOnce({ data: { id: "post-id" }, error: null });
    await expect(discardClassroomPostDraft(pending)).rejects.toThrow("lookup unavailable");
    expect(db.remove).not.toHaveBeenCalled();
    await discardClassroomPostDraft(pending);
    expect(db.remove).not.toHaveBeenCalled();
  });

  it("rejects an unsupported attachment before any upload or database write", async () => {
    const pending = draft();
    const file = new File(["<svg></svg>"], "unsafe.svg", { type: "image/svg+xml" });
    await expect(
      createClassroomPost(pending, { body: "과제", kind: "homework", files: [file] }),
    ).rejects.toThrow("파일을 선택해 주세요");
    expect(pending.attemptedInsert).toBe(false);
    expect(pending.uploaded).toEqual([]);
    expect(db.upload).not.toHaveBeenCalled();
    expect(db.insert).not.toHaveBeenCalled();
    expect(db.uuid).not.toHaveBeenCalled();
  });
});
