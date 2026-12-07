import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { authStorageKey, clearStoredAuth, signOutCurrentSession } from "./session-logout";

declare const __TUTOR_PREVIEW__: boolean;
declare const __TUTOR_PREVIEW_DB_BLOCKED__: boolean;
const previewBlocked =
  typeof __TUTOR_PREVIEW_DB_BLOCKED__ !== "undefined" && __TUTOR_PREVIEW_DB_BLOCKED__;

export const supabaseConfig = {
  url: previewBlocked ? undefined : (import.meta.env["VITE_SUPABASE_URL"] as string | undefined),
  publishableKey: import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined,
};

export const REQUIRED_KEYS = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"] as const;

export function missingConfigKeys() {
  return REQUIRED_KEYS.filter((key) =>
    key === "VITE_SUPABASE_URL" ? !supabaseConfig.url : !supabaseConfig.publishableKey,
  );
}

export const isSupabaseConfigured = () => missingConfigKeys().length === 0;

let client: SupabaseClient | null = null;

let previewVerified: Promise<void> | undefined;
const previewFetch: typeof fetch = async (input, init) => {
  previewVerified ??= fetch("/api/tutoring/google/preview-db", { cache: "no-store" })
    .then(async (r) => {
      if (!r.ok || (await r.json()).ref !== new URL(supabaseConfig.url!).hostname.split(".")[0])
        throw Error("Supabase Preview DB verification failed");
    })
    .catch((error) => {
      previewVerified = undefined;
      throw error;
    });
  await previewVerified;
  return fetch(input, init);
};

export function getSupabase() {
  if (typeof window === "undefined") throw new Error("Supabase is browser-only");
  if (!isSupabaseConfigured()) throw new Error("supabase/not-configured");
  if (!client) {
    client = createClient(supabaseConfig.url!, supabaseConfig.publishableKey!, {
      ...(typeof __TUTOR_PREVIEW__ !== "undefined" && __TUTOR_PREVIEW__
        ? { global: { fetch: previewFetch } }
        : {}),
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: authStorageKey(supabaseConfig.url!),
      },
    });
  }
  return client;
}

/** Recover a stale browser session only after the Auth server reports it gone. */
export async function signOutSupabase() {
  const db = getSupabase();
  await signOutCurrentSession(db.auth, () =>
    clearStoredAuth(window.localStorage, authStorageKey(supabaseConfig.url!)),
  );
}
