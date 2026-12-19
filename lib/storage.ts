import "server-only";
import { ActionError } from "@/lib/action-state";
import { FILE_KINDS, type FileKind, checkFile, storagePath } from "@/lib/files";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const bucket = (kind: FileKind) =>
  createSupabaseAdminClient().storage.from(FILE_KINDS[kind].bucket);

/** A form field's file, or null when nothing was chosen. */
export function formFile(formData: FormData, name: string): File | null {
  const value = formData.get(name);
  return value instanceof File && value.size > 0 ? value : null;
}

/**
 * Checks and stores an uploaded file under a new random name and returns its path.
 * Call only after the permission check. Throws ActionError for a file the user must fix.
 */
export async function uploadFile(kind: FileKind, file: File, ownerId?: string) {
  const body = new Uint8Array(await file.arrayBuffer());
  const checked = checkFile(kind, { size: body.byteLength, head: body.subarray(0, 16) });
  if (!checked.ok) throw new ActionError(checked.message);
  const path = storagePath(kind, checked.file.extension, crypto.randomUUID(), ownerId);
  const { error } = await bucket(kind).upload(path, body, {
    contentType: checked.file.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) {
    console.error("[storage] upload", FILE_KINDS[kind].bucket, error.message);
    throw new ActionError("File gagal diunggah. Coba lagi beberapa saat lagi.");
  }
  return path;
}

/**
 * Deletes stored files. Best effort: a failure is logged, never shown, because the
 * database change it follows has already happened.
 */
export async function removeFiles(kind: FileKind, paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => Boolean(p));
  if (list.length === 0) return;
  const { error } = await bucket(kind).remove(list);
  if (error) console.error("[storage] remove", FILE_KINDS[kind].bucket, error.message);
}

/**
 * Stores a new file and runs `save` with its path; `save` writes it to the database and
 * returns the path it replaced (read under a row lock). Afterwards the replaced file is
 * deleted, or the new one when `save` fails, so no file is left without a row.
 */
export async function storeFile(
  kind: FileKind,
  file: File,
  save: (path: string) => Promise<string | null>,
  ownerId?: string,
) {
  const path = await uploadFile(kind, file, ownerId);
  let replaced: string | null;
  try {
    replaced = await save(path);
  } catch (error) {
    await removeFiles(kind, [path]);
    throw error;
  }
  await removeFiles(kind, [replaced]);
  return path;
}

/** A short-lived link to a private file. */
export async function signedUrl(kind: FileKind, path: string, seconds = 60) {
  const { data, error } = await bucket(kind).createSignedUrl(path, seconds);
  if (error) {
    console.error("[storage] sign", FILE_KINDS[kind].bucket, error.message);
    return null;
  }
  return data.signedUrl;
}
