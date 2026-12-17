import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata: Metadata = { title: "Sales Team" };

export default function Page() {
  return <ModulePlaceholder module="sales_team" />;
}
