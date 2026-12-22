import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export type Bucket = "avatars" | "memories" | "world" | "little-things";

const urlCache = new Map<string, { url: string; expires: number }>();

// In the browser, signed URLs are kept across reloads for a day. A new URL means
// a new browser cache entry, so reusing them stops photos downloading again.
const TTL_SECONDS = 24 * 3600;
const STORE_KEY = "signed-urls";
let restored = false;

function restore() {
  if (restored || typeof window === "undefined") return;
  restored = true;
  try {
    for (const [k, v] of JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]")) {
      if (v.expires > Date.now()) urlCache.set(k, v);
    }
  } catch {
    // ignore a corrupt or unavailable store
  }
}

function persist() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify([...urlCache]));
  } catch {
    // ignore
  }
}

export function clearUrlCache() {
  urlCache.clear();
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    // ignore
  }
}

/** Every storage bucket is private — resolve a stored path to a short-lived signed URL. */
export async function getSignedUrl(
  supabase: SupabaseClient<Database>,
  bucket: Bucket,
  path: string | null | undefined,
  expiresInSeconds = TTL_SECONDS
): Promise<string | null> {
  if (!path) return null;
  restore();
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
  persist();
  return data.signedUrl;
}

export async function getSignedUrls(
  supabase: SupabaseClient<Database>,
  bucket: Bucket,
  paths: (string | null | undefined)[]
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  const missing: string[] = [];
  restore();
  for (const path of paths) {
    if (!path) continue;
    const cached = urlCache.get(`${bucket}/${path}`);
    if (cached && cached.expires > Date.now()) result[path] = cached.url;
    else missing.push(path);
  }
  if (missing.length === 0) return result;

  // One request for the whole batch instead of one per file.
  const { data } = await supabase.storage.from(bucket).createSignedUrls(missing, TTL_SECONDS);
  for (const item of data ?? []) {
    if (item.error || !item.path || !item.signedUrl) continue;
    urlCache.set(`${bucket}/${item.path}`, { url: item.signedUrl, expires: Date.now() + (TTL_SECONDS - 60) * 1000 });
    result[item.path] = item.signedUrl;
  }
  persist();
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
  if (paths.length === 0) return {};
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
    // Browsers that can't write WebP (Safari) hand back a PNG; use JPEG there.
    let blob = await encode(canvas, "image/webp", 0.8);
    if (blob?.type !== "image/webp") blob = await encode(canvas, "image/jpeg", 0.8);
    if (blob) await supabase.storage.from(bucket).upload(thumbPath(path), blob, { cacheControl: "31536000" });
  } catch {
    // ignore
  }
}

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** Re-saves a JPEG or PNG as full-resolution WebP when the browser can and it
 * comes out smaller. Otherwise the file is uploaded as it is. */
async function toWebp(file: File): Promise<File> {
  if (!/^image\/(jpeg|png)$/.test(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
    const blob = await encode(canvas, "image/webp", 0.92);
    if (!blob || blob.type !== "image/webp" || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".webp", { type: "image/webp" });
  } catch {
    return file;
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
  const body = await toWebp(file);
  const path = buildStoragePath(userId, body);
  const { error } = await supabase.storage.from(bucket).upload(path, body, {
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw error;
  return path;
}
