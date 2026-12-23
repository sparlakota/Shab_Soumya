import type { Profile } from "@/lib/database.types";

/** A Realtime channel name built from values only the two signed-in accounts
 * can read, so someone holding just the public API key cannot join. */
export async function privateChannelName(prefix: string, a: Profile, b: Profile) {
  const secret = [a, b]
    .sort((x, y) => x.id.localeCompare(y.id))
    .map((p) => `${p.id}:${p.created_at}`)
    .join("|");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return `${prefix}-${[...new Uint8Array(hash)].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}
