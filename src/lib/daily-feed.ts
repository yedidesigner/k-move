import { getCourseData } from "./course-data";

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_CAPTION = 1000;
const PAGE_SIZE = 12;
const bucket = () => getCourseData().storage.from("kmove-daily-photos");

export interface DailyPhoto {
  id: string;
  path: string;
  paths: string[];
  version: number;
  author_id: string;
  author_name: string;
  caption: string;
  created_at: string;
}
type Cursor = Pick<DailyPhoto, "id" | "created_at"> | null;

export async function loadPhotoPage(cursor: Cursor) {
  let query = getCourseData()
    .from("kmove_photo_posts")
    .select("*")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(PAGE_SIZE + 1);
  if (cursor)
    query = query.or(
      `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`,
    );
  const { data, error } = await query;
  if (error) throw error;
  const rows = (data ?? []).map((row) => ({ ...row, path: row.paths[0] })) as DailyPhoto[];
  const photos = rows.slice(0, PAGE_SIZE);
  return { photos, next: rows.length > PAGE_SIZE ? photos[PAGE_SIZE - 1]! : null };
}

export async function downloadPhoto(path: string) {
  const { data, error } = await bucket().download(path);
  if (error) throw error;
  return data;
}

// Decode and re-encode the image before upload. This also removes EXIF location
// data and keeps a phone-sized source from dominating the shared feed.
export async function preparePhoto(file: File): Promise<Blob> {
  if (!PHOTO_TYPES.includes(file.type)) throw new Error("JPG, PNG, WebP 사진을 선택해 주세요.");
  if (file.size > 20 * 1024 * 1024) throw new Error("20MB 이하의 사진을 선택해 주세요.");
  const source = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = source;
    await img.decode().catch(() => {
      throw new Error("사진을 읽을 수 없습니다. 다른 사진을 선택해 주세요.");
    });
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("이 브라우저에서 사진을 준비할 수 없습니다.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.86),
    );
    if (!blob || blob.size > 5 * 1024 * 1024)
      throw new Error("사진을 줄이지 못했습니다. 다른 사진을 선택해 주세요.");
    return blob;
  } finally {
    URL.revokeObjectURL(source);
  }
}

export interface DraftPhoto {
  path: string;
  blob?: Blob;
}
export async function publishPhoto(
  id: string,
  items: DraftPhoto[],
  caption: string,
  original?: DailyPhoto,
) {
  for (const item of items) {
    if (!item.blob) continue;
    const { error } = await bucket().upload(item.path, item.blob, {
      upsert: false,
      cacheControl: "0",
    });
    if (error && !/already exists|duplicate/i.test(error.message)) throw error;
  }
  const posts = getCourseData().from("kmove_photo_posts");
  const values = { paths: items.map((item) => item.path), caption: caption.trim() };
  const { data, error } = await (
    original
      ? posts.update(values).eq("id", id).eq("version", original.version)
      : posts.insert({ id, ...values })
  )
    .select("id")
    .maybeSingle();
  if (error || !data) {
    const { data: current } = await posts.select("paths,caption").eq("id", id).maybeSingle();
    if (
      !current ||
      current.caption !== values.caption ||
      JSON.stringify(current.paths) !== JSON.stringify(values.paths)
    )
      throw new Error("저장하지 못했습니다. 연결 상태와 게시물의 최신 내용을 확인해 주세요.");
  }
  const removed = original?.paths.filter((p) => !values.paths.includes(p)) ?? [];
  if (removed.length) await bucket().remove(removed);
}

export async function deletePhoto(post: DailyPhoto) {
  const { data, error } = await getCourseData()
    .from("kmove_photo_posts")
    .delete()
    .eq("id", post.id)
    .eq("version", post.version)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new Error("게시물의 최신 내용을 확인해 주세요.");
  await bucket().remove(post.paths);
}
