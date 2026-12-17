import { TabLinks } from "@/components/ui/tab-links";

const SECTIONS = [
  { value: "stok", label: "Stok per gudang", href: "/stok" },
  { value: "pergerakan", label: "Pergerakan", href: "/stok/pergerakan" },
  { value: "gudang", label: "Gudang", href: "/stok/gudang" },
];

export function StockNav({ active }: { active: "stok" | "pergerakan" | "gudang" }) {
  return <TabLinks label="Bagian stok" active={active} tabs={SECTIONS} />;
}
