import { describe, expect, it } from "vitest";
import {
  MAX_UPLOAD_BYTES,
  checkFile,
  isPdfPath,
  productPhotoUrl,
  sniffType,
  storagePath,
} from "./files";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(
    parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)),
  );

const JPEG = bytes([0xff, 0xd8, 0xff, 0xe0]);
const PNG = bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP = bytes("RIFF", [1, 2, 3, 4], "WEBPVP8 ");
const PDF = bytes("%PDF-1.7");

describe("file checks", () => {
  it("sniffs the real type from the first bytes", () => {
    expect(sniffType(JPEG)).toBe("image/jpeg");
    expect(sniffType(PNG)).toBe("image/png");
    expect(sniffType(WEBP)).toBe("image/webp");
    expect(sniffType(PDF)).toBe("application/pdf");
    expect(sniffType(bytes("RIFF", [0, 0, 0, 0], "WAVE"))).toBeNull();
    expect(sniffType(bytes("<svg xmlns"))).toBeNull();
  });

  it("accepts PDFs only as payment proofs", () => {
    expect(checkFile("paymentProof", { size: 10, head: PDF })).toEqual({
      ok: true,
      file: { type: "application/pdf", extension: "pdf" },
    });
    expect(checkFile("productPhoto", { size: 10, head: PDF })).toEqual({
      ok: false,
      message: "Format foto produk harus JPG, PNG, atau WebP.",
    });
    expect(checkFile("productPhoto", { size: 10, head: WEBP })).toMatchObject({ ok: true });
  });

  it("rejects empty and oversized files", () => {
    expect(checkFile("productPhoto", { size: 0, head: JPEG })).toMatchObject({ ok: false });
    expect(checkFile("paymentProof", { size: MAX_UPLOAD_BYTES + 1, head: PDF })).toEqual({
      ok: false,
      message: "Ukuran bukti pembayaran maksimal 4 MB.",
    });
    expect(checkFile("paymentProof", { size: MAX_UPLOAD_BYTES, head: PDF })).toMatchObject({
      ok: true,
    });
  });

  it("builds storage paths and URLs", () => {
    expect(storagePath("productPhoto", "webp", "abc", "p1")).toBe("products/p1/abc.webp");
    expect(storagePath("paymentProof", "pdf", "abc")).toBe("payments/abc.pdf");
    expect(isPdfPath("payments/abc.PDF")).toBe(true);
    expect(productPhotoUrl("https://x.supabase.co/", "products/p1/a.webp")).toBe(
      "https://x.supabase.co/storage/v1/object/public/product-photos/products/p1/a.webp",
    );
  });
});
