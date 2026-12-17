import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { type SearchParams, withParams } from "@/lib/list-params";
import { formatNumber } from "@/lib/utils";

type Props = {
  basePath: string;
  params: SearchParams;
  page: number;
  pageCount: number;
  from: number;
  to: number;
  total: number;
};

export function Pagination({ basePath, params, page, pageCount, from, to, total }: Props) {
  const href = (p: number) => `${basePath}${withParams(params, { page: p > 1 ? p : undefined })}`;
  return (
    <nav
      aria-label="Halaman"
      className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row"
    >
      <p className="text-muted">
        {total === 0
          ? "Tidak ada data"
          : `Menampilkan ${formatNumber(from)}–${formatNumber(to)} dari ${formatNumber(total)}`}
      </p>
      {pageCount > 1 ? (
        <div className="flex items-center gap-2">
          <PageLink href={href(page - 1)} disabled={page <= 1} label="Sebelumnya">
            <ChevronLeft aria-hidden />
          </PageLink>
          <span className="text-muted">
            {page} / {pageCount}
          </span>
          <PageLink href={href(page + 1)} disabled={page >= pageCount} label="Berikutnya">
            <ChevronRight aria-hidden />
          </PageLink>
        </div>
      ) : null}
    </nav>
  );
}

function PageLink({
  href,
  disabled,
  label,
  children,
}: {
  href: string;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
}) {
  if (disabled) {
    return (
      <span aria-disabled className="btn btn-secondary btn-sm px-2 opacity-50" aria-label={label}>
        {children}
      </span>
    );
  }
  return (
    <Link href={href} className="btn btn-secondary btn-sm px-2" aria-label={label} scroll={false}>
      {children}
    </Link>
  );
}
