import { getSupabase } from "./supabase";

export type Category = { id: string; name: string; parent_id: string | null; position: number };
export type Video = {
  video_id: string;
  is_short: boolean;
  title: string;
  channel_name: string;
  category: string | null;
  published_at: string | null;
  youtube_published_at: string | null;
  youtube_view_count: number | null;
  review_version: number;
  instructor_note: string;
  pinned: boolean;
  extra: { category_id: string }[];
  marks: { saved: boolean; watched: boolean }[];
};
export const categoryIds = (v: Video) =>
  v.category ? [v.category, ...v.extra.map((e) => e.category_id)] : [];
export function inGroup(v: Video, id: string, categories: Category[]) {
  return categoryIds(v).some(
    (key) => key === id || categories.some((c) => c.id === key && c.parent_id === id),
  );
}
export function categoryPath(categories: Category[], id: string) {
  const c = categories.find((row) => row.id === id);
  const parent = categories.find((row) => row.id === c?.parent_id);
  return (parent ? parent.name + " › " : "") + (c?.name ?? "");
}
export function compareVideos(a: Video, b: Video, byViews: boolean) {
  const views = (b.youtube_view_count ?? -1) - (a.youtube_view_count ?? -1);
  const time = (v: Video) => (v.youtube_published_at ? Date.parse(v.youtube_published_at) : -1);
  return (byViews ? views : 0) || time(b) - time(a) || a.video_id.localeCompare(b.video_id);
}

async function allRows<T>(
  read: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await read(rows.length, rows.length + 499);
    if (error || !data) throw error;
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}
export async function readLibrary(instructor: boolean) {
  const db = getSupabase();
  const [categories, videos] = await Promise.all([
    allRows<Category>((start, end) =>
      db
        .from("kmove_video_categories")
        .select("id,name,parent_id,position")
        .order("position")
        .order("id")
        .range(start, end),
    ),
    allRows<Video>((start, end) => {
      let query = db
        .from("kmove_videos")
        .select(
          "video_id,is_short,title,channel_name,category,published_at,youtube_published_at,youtube_view_count,review_version,instructor_note,pinned,extra:kmove_video_extra_categories(category_id),marks:kmove_video_marks(saved,watched)",
        );
      // Instructor student-preview sessions also require a published-only query.
      if (!instructor) query = query.not("published_at", "is", null);
      return query.order("video_id").range(start, end);
    }),
  ]);
  return { categories, videos };
}

export async function reviewVideos(
  rows: Video[],
  ids: string[] | null,
  publish: boolean | null,
  note: string | null,
  pinned: boolean | null,
  isShort: boolean | null,
) {
  const { error } = await getSupabase().rpc("kmove_review_video_formats", {
    p_videos: rows.map((v) => ({ id: v.video_id, version: v.review_version })),
    p_categories: ids,
    p_publish: publish,
    p_note: note,
    p_pinned: pinned,
    p_is_short: isShort,
  });
  if (error) throw error;
}

export async function saveMark(v: Video, key: "saved" | "watched") {
  const mark = { saved: false, watched: false, ...v.marks[0] };
  mark[key] = !mark[key];
  const { error } = await getSupabase()
    .from("kmove_video_marks")
    .upsert({ video_id: v.video_id, ...mark }, { onConflict: "user_id,video_id" });
  if (error) throw error;
  return mark;
}
