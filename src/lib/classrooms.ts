import { getSupabase } from "./supabase";
import { normalizeFeedbackUrl, validateFeedbackUpload } from "./feedback-attachments";
import { extractPracticeLinks, type PracticeAttachment, type PracticeLink } from "./practice";

export type ClassroomKind = "project" | "tutoring" | "cohort";
export const CLASSROOM_KIND_LABELS: Record<ClassroomKind, string> = {
  project: "PROJECT · 프로젝트 수업",
  tutoring: "TUTORING · 개인 수업",
  cohort: "COHORT · 기수 수업",
};
export interface Classroom {
  id: string;
  slug: string;
  title: string;
  kind: ClassroomKind;
  is_test: boolean;
  cohort_label: string | null;
  legacy_course: boolean;
  subject: string;
  status: "active" | "archived";
  created_at: string;
}
export interface ClassroomLesson {
  id: string;
  class_id: string;
  title: string;
  lesson_date: string | null;
  body: string;
  next_plan: string;
  homework: string;
  resource_urls: { title?: string; url: string }[];
  sort_order: number;
  is_published: boolean;
  version: number;
  updated_at: string;
}
export interface ClassroomMembership {
  class_id: string;
  user_id: string;
  status: "active" | "completed";
  joined_at: string;
  name?: string;
}
export interface ClassroomCandidate {
  id: string;
  name: string;
  is_test: boolean;
  enabled: boolean;
  managed?: boolean;
}
export interface ClassroomContext {
  managed: boolean;
  enabled: boolean;
  is_test: boolean;
  role: "student" | "instructor";
  classes: Classroom[];
}
export interface ClassroomPost {
  id: string;
  class_id: string;
  lesson_id: string | null;
  author_id: string;
  author_name: string;
  kind: "message" | "homework";
  body: string;
  links: PracticeLink[];
  attachments: PracticeAttachment[];
  parent_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  class_title: string;
  class_kind: ClassroomKind;
  cohort_label: string | null;
  is_test: boolean;
}
export type ClassroomInput = Pick<
  Classroom,
  "title" | "kind" | "is_test" | "subject" | "cohort_label" | "status"
>;
export type ClassroomLessonInput = Omit<ClassroomLesson, "id" | "version" | "updated_at">;
export const CLASSROOM_FILE_BUCKET = "kmove-classroom-files";

function fail(error: { message: string; code?: string } | null) {
  if (error) throw new Error(error.message);
}
export async function loadClassroomContext(): Promise<ClassroomContext> {
  const { data, error } = await getSupabase().rpc("kmove_classroom_context");
  fail(error);
  if (
    !data ||
    typeof data.managed !== "boolean" ||
    typeof data.enabled !== "boolean" ||
    !Array.isArray(data.classes)
  )
    throw new Error("수업 소속을 확인하지 못했습니다. 다시 시도해 주세요.");
  return data as ClassroomContext;
}
export async function listPreviewCohort(): Promise<Classroom[]> {
  const { data, error } = await getSupabase()
    .from("kmove_classrooms")
    .select("*")
    .eq("kind", "cohort")
    .eq("slug", "test-c-cohort-1")
    .eq("is_test", true)
    .eq("status", "active");
  fail(error);
  return data ?? [];
}
export async function listClassroomLessons(classId: string, publishedOnly = false): Promise<ClassroomLesson[]> {
  let query = getSupabase().from("kmove_class_lessons").select("*").eq("class_id", classId);
  if (publishedOnly) query = query.eq("is_published", true);
  const { data, error } = await query.order("sort_order").order("created_at");
  fail(error);
  return (data ?? []) as ClassroomLesson[];
}
export async function saveClassroom(input: ClassroomInput, id?: string): Promise<Classroom> {
  const safe = {
    title: input.title.trim(),
    subject: input.subject.trim(),
    cohort_label: input.cohort_label?.trim() || "",
    status: input.status,
    ...(id
      ? {}
      : { kind: input.kind, is_test: input.is_test, slug: `${input.kind}-${crypto.randomUUID()}` }),
  };
  const query = id
    ? getSupabase().from("kmove_classrooms").update(safe).eq("id", id)
    : getSupabase().from("kmove_classrooms").insert(safe);
  const { data, error } = await query.select("*").single();
  fail(error);
  return data as Classroom;
}
export async function saveClassroomLesson(
  input: ClassroomLessonInput,
  id?: string,
  expectedVersion?: number,
): Promise<ClassroomLesson> {
  const safe = {
    ...input,
    title: input.title.trim(),
    resource_urls: input.resource_urls.map((item) => ({
      ...item,
      url: normalizeFeedbackUrl(item.url),
    })),
  };
  if (id && expectedVersion === undefined)
    throw new Error("수업 버전을 확인한 뒤 다시 저장해 주세요.");
  const query = id
    ? getSupabase()
        .from("kmove_class_lessons")
        .update(safe)
        .eq("id", id)
        .eq("version", expectedVersion!)
    : getSupabase().from("kmove_class_lessons").insert(safe);
  const { data, error } = await query.select("*").maybeSingle();
  fail(error);
  if (!data)
    throw new Error("다른 화면에서 수업이 변경되었습니다. 새로 불러온 뒤 다시 저장해 주세요.");
  return data as ClassroomLesson;
}
export async function deleteClassroomLesson(id: string, expectedVersion: number): Promise<void> {
  const { data, error } = await getSupabase()
    .from("kmove_class_lessons")
    .delete()
    .eq("id", id)
    .eq("version", expectedVersion)
    .select("id");
  fail(error);
  if (!data?.length) throw new Error("수업이 이미 변경되었습니다. 새로 불러와 주세요.");
}
export async function listClassroomCandidates(): Promise<ClassroomCandidate[]> {
  const { data, error } = await getSupabase().rpc("kmove_classroom_candidates");
  fail(error);
  return data ?? [];
}
export async function listClassroomMembers(classId: string): Promise<ClassroomMembership[]> {
  const { data, error } = await getSupabase()
    .from("kmove_class_memberships")
    .select("*")
    .eq("class_id", classId)
    .order("joined_at");
  fail(error);
  return data ?? [];
}
export async function assignClassroomMember(classId: string, userId: string): Promise<void> {
  const { error } = await getSupabase().rpc("kmove_classroom_assign", {
    p_class_id: classId,
    p_user_id: userId,
  });
  fail(error);
}
export async function listClassroomPosts(): Promise<ClassroomPost[]> {
  const { data, error } = await getSupabase().rpc("kmove_classroom_feed");
  fail(error);
  return data ?? [];
}
export interface ClassroomPostDraft {
  id: string;
  classId: string;
  userId: string;
  uploaded: PracticeAttachment[];
  attemptedInsert: boolean;
}
export interface ClassroomPostInput {
  body: string;
  kind: "message" | "homework";
  files: File[];
  lessonId?: string | null;
  parentId?: string | null;
}
async function existingPost(id: string) {
  const { data, error } = await getSupabase()
    .from("kmove_class_posts")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  fail(error);
  return data;
}
export async function createClassroomPost(draft: ClassroomPostDraft, input: ClassroomPostInput) {
  const body = input.body.trim();
  if (!body && !input.files.length) throw new Error("내용을 적거나 파일을 첨부해 주세요.");
  if (body.length > 20_000 || input.files.length > 5)
    throw new Error("내용은 20,000자, 첨부는 5개까지 가능합니다.");
  input.files.forEach(validateFeedbackUpload);
  const links = extractPracticeLinks(body);
  if (links.length > 10) throw new Error("링크는 10개까지 등록할 수 있습니다.");
  if (draft.attemptedInsert && (await existingPost(draft.id))) return;
  for (let index = draft.uploaded.length; index < input.files.length; index++) {
    const file = input.files[index]!;
    const type = validateFeedbackUpload(file);
    const id = crypto.randomUUID();
    const path = `${draft.classId}/${draft.userId}/${draft.id}/${id}.${type.extension}`;
    const { error } = await getSupabase()
      .storage.from(CLASSROOM_FILE_BUCKET)
      .upload(path, file.slice(0, file.size, type.mimeType), {
        contentType: type.mimeType,
        upsert: false,
      });
    fail(error);
    draft.uploaded.push({
      id,
      path,
      name: file.name,
      size: file.size,
      mime: type.mimeType,
      kind: type.kind,
    });
  }
  draft.attemptedInsert = true;
  const { error } = await getSupabase()
    .from("kmove_class_posts")
    .insert({
      id: draft.id,
      class_id: draft.classId,
      author_id: draft.userId,
      lesson_id: input.lessonId || null,
      parent_id: input.parentId || null,
      kind: input.kind,
      body,
      links,
      attachments: draft.uploaded,
    });
  if (!error) return;
  if (await existingPost(draft.id)) return;
  fail(error);
}
export async function discardClassroomPostDraft(draft: ClassroomPostDraft) {
  if (draft.attemptedInsert && (await existingPost(draft.id))) return;
  if (draft.uploaded.length) {
    const { error } = await getSupabase()
      .storage.from(CLASSROOM_FILE_BUCKET)
      .remove(draft.uploaded.map((file) => file.path));
    fail(error);
  }
}
export async function editClassroomPost(id: string, body: string) {
  const links = extractPracticeLinks(body);
  if (body.length > 20_000 || links.length > 10) throw new Error("내용 또는 링크가 너무 많습니다.");
  const { data, error } = await getSupabase()
    .from("kmove_class_posts")
    .update({ body: body.trim(), links })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  fail(error);
  if (!data) throw new Error("수정할 수 있는 게시물을 찾지 못했습니다.");
}
export async function deleteClassroomPost(post: ClassroomPost) {
  const { data, error } = await getSupabase()
    .from("kmove_class_posts")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", post.id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  fail(error);
  if (!data) throw new Error("삭제할 수 있는 게시물을 찾지 못했습니다.");
  // The tombstone revokes shared access first; cleanup cannot expose the object.
  if (post.attachments.length)
    await getSupabase()
      .storage.from(CLASSROOM_FILE_BUCKET)
      .remove(post.attachments.map((file) => file.path));
}
export async function classroomFileUrl(file: PracticeAttachment) {
  const { data, error } = await getSupabase()
    .storage.from(CLASSROOM_FILE_BUCKET)
    .createSignedUrl(file.path, 300, file.kind === "file" ? { download: file.name } : undefined);
  fail(error);
  if (!data?.signedUrl) throw new Error("파일을 열지 못했습니다.");
  return data.signedUrl;
}
