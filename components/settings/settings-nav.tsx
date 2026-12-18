import { TabLinks } from "@/components/ui/tab-links";

export type SettingsSection =
  "umum" | "perusahaan" | "pajak" | "notifikasi" | "hak-akses" | "staff";

const SECTIONS: { value: SettingsSection; label: string; href: string }[] = [
  { value: "umum", label: "Umum", href: "/pengaturan" },
  { value: "perusahaan", label: "Perusahaan", href: "/pengaturan/perusahaan" },
  { value: "pajak", label: "Pajak", href: "/pengaturan/pajak" },
  { value: "notifikasi", label: "Notifikasi", href: "/pengaturan/notifikasi" },
  { value: "staff", label: "Staff", href: "/pengaturan/staff" },
  { value: "hak-akses", label: "Hak akses", href: "/pengaturan/hak-akses" },
];

export function SettingsNav({
  active,
  showPermissions,
}: {
  active: SettingsSection;
  /** The permission grid is the owner's alone. */
  showPermissions: boolean;
}) {
  return (
    <TabLinks
      label="Bagian pengaturan"
      active={active}
      tabs={SECTIONS.filter((s) => s.value !== "hak-akses" || showPermissions)}
    />
  );
}
