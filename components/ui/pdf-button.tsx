import { Printer } from "lucide-react";

/** Opens a document's PDF in a new tab (a plain link: it is a file, not a page). */
export function PdfButton({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="btn btn-secondary">
      <Printer aria-hidden />
      Cetak PDF
    </a>
  );
}
