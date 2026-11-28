import { getSupabase } from "@/lib/supabase";
import releases from "./releases.json";

export type Project = keyof typeof releases;
export type Snapshot = {
  state: Record<string, unknown> | null;
  revision: number;
  conflict?: boolean;
};
export const titles = {
  arcade: "Grammar Arcade Lab",
  mew: "mew · 매일 조금씩 영어 회화",
  giu: "GIU English Studio",
};

export async function downloadProject(app: Project) {
  const digest = releases[app];
  const { data, error } = await getSupabase()
    .storage.from("kmove-english-projects")
    .download(app + "/" + digest + ".gz");
  if (error || !data)
    throw new Error("학습 화면을 열 수 없습니다. 수강 상태와 연결을 확인해 주세요.");
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await data.arrayBuffer()));
  if (Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") !== digest)
    throw new Error("학습 화면을 다시 불러와 주세요.");
  return new Response(data.stream().pipeThrough(new DecompressionStream("gzip"))).text();
}

export function accountStorage(store: Storage, prefix: string) {
  return {
    getItem: (key: string) => store.getItem(prefix + key),
    setItem: (key: string, value: string) => store.setItem(prefix + key, value),
    removeItem: (key: string) => store.removeItem(prefix + key),
  };
}

export function projectBridge(app: Project, userId: string, name: string) {
  const params = { p_app: app, p_owner: userId };
  const prefix = "kmove-english/" + userId + "/" + app + "/";
  async function read(): Promise<Snapshot> {
    const { data, error } = await getSupabase().rpc("kmove_read_project", params);
    if (error) throw error;
    return data;
  }
  async function save(
    state: Record<string, unknown>,
    revision: number,
    event: string | null = null,
  ): Promise<Snapshot> {
    const { data, error } = await getSupabase().rpc("kmove_save_project", {
      ...params,
      p_state: state,
      p_revision: revision,
      p_event: event,
    });
    if (error) throw error;
    return data;
  }
  async function mewRequest(_url: string, options: RequestInit = {}) {
    if (options.method !== "PUT") return Response.json(await read());
    const payload = JSON.parse(String(options.body));
    const saved = await save(payload.state, payload.revision);
    return Response.json(saved, { status: saved.conflict ? 409 : 200 });
  }
  return {
    userId,
    name,
    read,
    save,
    mewRequest,
    local: accountStorage(localStorage, prefix),
    session: accountStorage(sessionStorage, prefix),
  };
}
export type ProjectBridge = ReturnType<typeof projectBridge>;
