// Creates the small preview copy for every photo that doesn't have one yet.
// Safe to re-run; originals are never touched.  node scripts/make-thumbs.mjs
import { readFileSync } from "node:fs";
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

const { data, error } = await supabase.from("memory_media").select("storage_path").eq("media_type", "image");
if (error) throw error;

let made = 0;
for (const { storage_path } of data) {
  const file = await bucket.download(storage_path);
  if (file.error) {
    console.error("skipped", storage_path, file.error.message);
    continue;
  }
  const small = await sharp(Buffer.from(await file.data.arrayBuffer()))
    .rotate()
    .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
  const up = await bucket.upload(`thumbs/${storage_path}.jpg`, small, { contentType: "image/jpeg" });
  if (!up.error) made++;
}
console.log(`created ${made} of ${data.length}`);
