/**
 * Creates or updates the Storage buckets the app needs. Safe to run again.
 *   npm run storage:setup
 * Uses NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env. Run it once per
 * Supabase project (staging, production).
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import { FILE_KINDS, MAX_UPLOAD_BYTES } from "@/lib/files";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY harus diisi di .env.");
  process.exit(1);
}

const storage = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
}).storage;

let failed = false;
for (const spec of Object.values(FILE_KINDS)) {
  const options = {
    public: spec.public,
    fileSizeLimit: MAX_UPLOAD_BYTES,
    allowedMimeTypes: [...spec.types],
  };
  const existing = await storage.getBucket(spec.bucket);
  const { error } = existing.data
    ? await storage.updateBucket(spec.bucket, options)
    : await storage.createBucket(spec.bucket, options);
  if (error) {
    failed = true;
    console.error(`✗ ${spec.bucket}: ${error.message}`);
    continue;
  }
  const { data } = await storage.getBucket(spec.bucket);
  console.log(
    `✓ ${spec.bucket} ${existing.data ? "diperbarui" : "dibuat"}: ${data?.public ? "public" : "private"}, ` +
      `maks ${Number(data?.file_size_limit) / 1024 / 1024} MB, ${data?.allowed_mime_types?.join(", ")}`,
  );
}
process.exit(failed ? 1 : 0);
