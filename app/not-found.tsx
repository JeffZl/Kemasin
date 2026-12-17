import { FileQuestion } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <EmptyState
        icon={FileQuestion}
        title="Halaman tidak ditemukan"
        description="Halaman yang Anda cari tidak ada atau sudah dipindahkan."
        action={
          <Link href="/dashboard" className="btn btn-primary">
            Ke Dashboard
          </Link>
        }
        className="w-full max-w-md"
      />
    </main>
  );
}
