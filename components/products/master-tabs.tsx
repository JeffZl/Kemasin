import { TabLinks } from "@/components/ui/tab-links";

/** Tabs across the product master data pages. */
export function ProductMasterTabs({ active }: { active: "kategori" | "satuan" | "kolom" }) {
  return (
    <TabLinks
      label="Data produk"
      active={active}
      tabs={[
        { value: "kategori", label: "Kategori", href: "/produk/kategori" },
        { value: "satuan", label: "Satuan", href: "/produk/satuan" },
        { value: "kolom", label: "Kolom produk", href: "/produk/kolom" },
      ]}
    />
  );
}
