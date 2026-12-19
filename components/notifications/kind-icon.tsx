import {
  AlertTriangle,
  CalendarClock,
  CircleCheck,
  ClipboardCheck,
  FileText,
  PackageCheck,
  PackageMinus,
  Truck,
  Wallet,
  XCircle,
} from "lucide-react";
import type { NotificationKind } from "@/lib/notification-rules";
import { cn } from "@/lib/utils";

const KIND_STYLE: Record<NotificationKind, { icon: typeof Truck; tone: string }> = {
  so_confirmed: { icon: ClipboardCheck, tone: "bg-info-soft text-info-text" },
  delivery_assigned: { icon: Truck, tone: "bg-info-soft text-info-text" },
  delivery_delivered: { icon: CircleCheck, tone: "bg-success-soft text-success-text" },
  delivery_failed: { icon: XCircle, tone: "bg-danger-soft text-danger-text" },
  invoice_created: { icon: FileText, tone: "bg-info-soft text-info-text" },
  goods_received: { icon: PackageCheck, tone: "bg-success-soft text-success-text" },
  payment_received: { icon: Wallet, tone: "bg-success-soft text-success-text" },
  low_stock: { icon: PackageMinus, tone: "bg-warning-soft text-warning-text" },
  invoice_due_soon: { icon: CalendarClock, tone: "bg-warning-soft text-warning-text" },
  invoice_overdue: { icon: AlertTriangle, tone: "bg-danger-soft text-danger-text" },
};

export function KindIcon({ kind, className }: { kind: NotificationKind; className?: string }) {
  const { icon: Icon, tone } = KIND_STYLE[kind];
  return (
    <span
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full",
        tone,
        className,
      )}
    >
      <Icon className="size-4" aria-hidden />
    </span>
  );
}
