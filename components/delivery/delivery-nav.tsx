import { TabLinks } from "@/components/ui/tab-links";

const SECTIONS = [
  { value: "surat-jalan", label: "Surat jalan", href: "/pengiriman" },
  { value: "kendaraan", label: "Kendaraan", href: "/pengiriman/kendaraan" },
];

export function DeliveryNav({ active }: { active: "surat-jalan" | "kendaraan" }) {
  return <TabLinks label="Bagian pengiriman" active={active} tabs={SECTIONS} />;
}
