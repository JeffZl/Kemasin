/** Uploaded files: what each kind accepts and where it is stored. Safe on client and server. */

import { getPublicEnv } from "@/lib/env";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
type FileType = (typeof IMAGE_TYPES)[number] | "application/pdf";

export const FILE_KINDS = {
  productPhoto: {
    bucket: "product-photos",
    public: true,
    folder: "products",
    types: [...IMAGE_TYPES] as FileType[],
    label: "foto produk",
    accepts: "JPG, PNG, atau WebP",
  },
  paymentProof: {
    bucket: "payment-proofs",
    public: false,
    folder: "payments",
    types: [...IMAGE_TYPES, "application/pdf"] as FileType[],
    label: "bukti pembayaran",
    accepts: "JPG, PNG, WebP, atau PDF",
  },
} as const;

export type FileKind = keyof typeof FILE_KINDS;

const EXTENSIONS: Record<FileType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) =>
  sig.every((b, i) => bytes[offset + i] === b);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** The real type from the first bytes, whatever the file name or browser claims. */
export function sniffType(bytes: Uint8Array): FileType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return "image/webp";
  if (startsWith(bytes, ascii("%PDF-"))) return "application/pdf";
  return null;
}

export type CheckedFile = { type: FileType; extension: string };

/** Checks a file's size and sniffed type against what the kind accepts. */
export function checkFile(
  kind: FileKind,
  file: { size: number; head: Uint8Array },
): { ok: true; file: CheckedFile } | { ok: false; message: string } {
  const spec = FILE_KINDS[kind];
  if (file.size === 0) return { ok: false, message: "File kosong." };
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, message: `Ukuran ${spec.label} maksimal 4 MB.` };
  }
  const type = sniffType(file.head);
  if (!type || !spec.types.includes(type)) {
    return { ok: false, message: `Format ${spec.label} harus ${spec.accepts}.` };
  }
  return { ok: true, file: { type, extension: EXTENSIONS[type] } };
}

/** `products/<owner>/<random>.webp` or `payments/<random>.pdf`. */
export function storagePath(kind: FileKind, extension: string, random: string, ownerId?: string) {
  const { folder } = FILE_KINDS[kind];
  return ownerId
    ? `${folder}/${ownerId}/${random}.${extension}`
    : `${folder}/${random}.${extension}`;
}

/** Whether a stored path is a PDF (shown as a link instead of a preview). */
export const isPdfPath = (path: string) => path.toLowerCase().endsWith(".pdf");

/** Public URL of a product photo; the bucket is public, so no signing is needed. */
export function productPhotoUrl(supabaseUrl: string, path: string) {
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/${FILE_KINDS.productPhoto.bucket}/${path
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

/** The photo URL for a product's stored path, or null without a photo. */
export function productPhotoSrc(path: string | null) {
  return path ? productPhotoUrl(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL, path) : null;
}
