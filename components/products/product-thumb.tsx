import { ImageIcon } from "lucide-react";
import Image from "next/image";
import { productPhotoSrc } from "@/lib/files";

/** A small square product photo, or a placeholder icon. */
export function ProductThumb({ path, size = 40 }: { path: string | null; size?: number }) {
  const src = productPhotoSrc(path);
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-surface-muted text-muted"
      style={{ width: size, height: size }}
    >
      {src ? (
        <Image src={src} alt="" width={size} height={size} className="size-full object-cover" />
      ) : (
        <ImageIcon className="size-4" aria-hidden />
      )}
    </span>
  );
}
