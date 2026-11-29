import { getSupabase } from "./supabase";

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_CAPTION = 1000;
const PAGE_SIZE = 12;
const bucket = () => getSupabase().storage.from("kmove-daily-photos");

export interface DailyPhoto {
  id: string;
  path: string;
  author_id: string;
  author_name: string;
  caption: string;
  created_at: string;
}
type Cursor = Pick<DailyPhoto, "id" | "created_at"> | null;

export async function loadPhotoPage(cursor: Cursor) {
  const { data, error } = await getSupabase().rpc("kmove_daily_photo_page", {
    before_time: cursor?.created_at ?? null,
    before_id: cursor?.id ?? null,
  });
  if (error) throw error;
  const rows = (data ?? []) as DailyPhoto[];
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

export async function publishPhoto(path: string, file: Blob, caption: string) {
  const { error } = await bucket().upload(path, file, {
    cacheControl: "0",
    upsert: false,
    metadata: { caption: caption.trim() },
  });
  // The same draft always uses the same random path. If the response was
  // lost after a successful upload, retrying acknowledges that post.
  if (
    error &&
    !["Duplicate", "KeyAlreadyExists", "ResourceAlreadyExists"].includes(error.name) &&
    !/already exists/i.test(error.message)
  )
    throw error;
}

export async function deletePhoto(path: string) {
  const { data, error } = await bucket().remove([path]);
  if (error) throw error;
  if (!data?.some((object) => object.name === path))
    throw new Error("삭제 결과를 확인할 수 없습니다. 피드를 새로고침해 주세요.");
}
