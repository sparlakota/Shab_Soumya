import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export type Bucket = "avatars" | "memories" | "world" | "little-things";

const urlCache = new Map<string, { url: string; expires: number }>();

/** Every storage bucket is private — resolve a stored path to a short-lived signed URL. */
export async function getSignedUrl(
  supabase: SupabaseClient<Database>,
  bucket: Bucket,
  path: string | null | undefined,
  expiresInSeconds = 3600
): Promise<string | null> {
  if (!path) return null;
  const cacheKey = `${bucket}/${path}`;
  const cached = urlCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.url;

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, expiresInSeconds);

  if (error || !data) return null;

  urlCache.set(cacheKey, {
    url: data.signedUrl,
    expires: Date.now() + (expiresInSeconds - 60) * 1000,
  });
  return data.signedUrl;
}

export async function getSignedUrls(
  supabase: SupabaseClient<Database>,
  bucket: Bucket,
  paths: (string | null | undefined)[]
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const missing: string[] = [];
  for (const path of paths) {
    if (!path) continue;
    const cached = urlCache.get(`${bucket}/${path}`);
    if (cached && cached.expires > Date.now()) result[path] = cached.url;
    else missing.push(path);
  }
  if (missing.length === 0) return result;

  // One request for the whole batch instead of one per file.
  const { data } = await supabase.storage.from(bucket).createSignedUrls(missing, 3600);
  for (const item of data ?? []) {
    if (item.error || !item.path || !item.signedUrl) continue;
    urlCache.set(`${bucket}/${item.path}`, { url: item.signedUrl, expires: Date.now() + 3540 * 1000 });
    result[item.path] = item.signedUrl;
  }
  return result;
}

export const thumbPath = (path: string) => `thumbs/${path}.jpg`;

/** Signed URLs of the small copies of photos, falling back to the original
 * for anything without one. Keyed by the original path. */
export async function getPreviewUrls(
  supabase: SupabaseClient<Database>,
  bucket: Bucket,
  paths: string[]
): Promise<Record<string, string>> {
  const thumbs = await getSignedUrls(supabase, bucket, paths.map(thumbPath));
  const originals = await getSignedUrls(supabase, bucket, paths.filter((p) => !thumbs[thumbPath(p)]));
  return Object.fromEntries(
    paths.map((p) => [p, thumbs[thumbPath(p)] ?? originals[p]]).filter(([, url]) => url)
  );
}

/** Shrinks an image in the browser and uploads it next to the original.
 * Best effort: if the browser can't decode it, the original is shown instead. */
export async function uploadThumb(supabase: SupabaseClient<Database>, bucket: Bucket, path: string, file: File) {
  if (!file.type.startsWith("image/")) return;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.8));
    if (blob) await supabase.storage.from(bucket).upload(thumbPath(path), blob, { cacheControl: "3600" });
  } catch {
    // ignore
  }
}

export function buildStoragePath(userId: string, file: File) {
  const ext = file.name.split(".").pop() || "bin";
  const rand = Math.random().toString(36).slice(2, 10);
  return `${userId}/${Date.now()}-${rand}.${ext}`;
}

export async function uploadFile(
  supabase: SupabaseClient<Database>,
  bucket: Bucket,
  userId: string,
  file: File
) {
  const path = buildStoragePath(userId, file);
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw error;
  return path;
}
