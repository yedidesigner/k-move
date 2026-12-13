// Display preference only. Match stable LMS enrollment keys, never row positions or names.
// Keep the actual enrollment UUIDs and class list out of the client bundle.
const cropKeys = new Set([
  "1bb70630717adae7094e9e3cb7351343365b583adc4f1dc1a77731284a64c58e",
  "d80d17ceb7827fa895283214d7476ebcf3f0c2a458268ccb0d63e6a9126b5155",
]);
export async function hasShortHair(key: string): Promise<boolean> {
  if (!globalThis.crypto?.subtle) return false;
  const data = new TextEncoder().encode("quest:base-hair:v1:" + key.toLowerCase());
  const digest = await crypto.subtle.digest("SHA-256", data);
  return cropKeys.has(
    Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""),
  );
}
