import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata: Metadata = { title: "Invoice" };

export default function Page() {
  return <ModulePlaceholder module="invoice" />;
}
