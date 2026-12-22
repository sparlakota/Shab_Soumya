// Converts memory photos to full-resolution WebP and points the site at them.
// Originals are backed up to ./photo-backup and are NOT deleted from storage.
// Safe to re-run.  node scripts/photos-to-webp.mjs
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/"/g, "")])
);
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const bucket = supabase.storage.from("memories");

const { data, error } = await supabase.from("memory_media").select("id, storage_path").eq("media_type", "image");
if (error) throw error;

let done = 0;
let before = 0;
let after = 0;
const mapping = [];
for (const { id, storage_path } of data) {
  if (!/\.(jpe?g|png)$/i.test(storage_path)) continue;
  const file = await bucket.download(storage_path);
  if (file.error) {
    console.error("skipped", storage_path, file.error.message);
    continue;
  }
  const original = Buffer.from(await file.data.arrayBuffer());
  const backup = join("photo-backup", storage_path);
  mkdirSync(dirname(backup), { recursive: true });
  if (!existsSync(backup)) writeFileSync(backup, original);

  const full = await sharp(original).rotate().keepMetadata().webp({ quality: 92, smartSubsample: true }).toBuffer();
  const preview = await sharp(original)
    .rotate()
    .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

  const newPath = storage_path.replace(/\.(jpe?g|png)$/i, ".webp");
  const options = { contentType: "image/webp", cacheControl: "31536000", upsert: true };
  const up = await bucket.upload(newPath, full, options);
  const upPreview = await bucket.upload(`thumbs/${newPath}.jpg`, preview, options);
  if (up.error || upPreview.error) {
    console.error("upload failed", storage_path, (up.error || upPreview.error).message);
    continue;
  }
  const { error: updateError } = await supabase.from("memory_media").update({ storage_path: newPath }).eq("id", id);
  if (updateError) {
    console.error("update failed", storage_path, updateError.message);
    continue;
  }
  mapping.push({ id, from: storage_path, to: newPath });
  before += original.length;
  after += full.length;
  done++;
}
if (mapping.length) writeFileSync(join("photo-backup", `mapping-${Date.now()}.json`), JSON.stringify(mapping, null, 2));
console.log(`converted ${done} of ${data.length}: ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB`);
