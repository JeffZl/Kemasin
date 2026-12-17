import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";

export function AccessDenied({ what }: { what: string }) {
  return (
    <EmptyState
      icon={ShieldAlert}
      title="Akses ditolak"
      description={`Role Anda tidak memiliki akses ke ${what}.`}
      action={
        <Link href="/dashboard" className="btn btn-secondary">
          Kembali ke Dashboard
        </Link>
      }
    />
  );
}
