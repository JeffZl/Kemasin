import type { Metadata } from "next";
import { Suspense } from "react";
import { NotificationSettingsForm } from "@/components/settings/settings-forms";
import { SettingsSectionPage } from "@/components/settings/settings-shell";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { NOTIFICATION_RULES } from "@/lib/notification-rules";
import { ROLE_LABELS } from "@/lib/permissions";
import { getNotificationSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Notifikasi" };

export default function NotificationSettingsPage() {
  return (
    <>
      <PageHeader
        title="Pengaturan"
        subtitle="Pengaturan aplikasi, perusahaan, pajak, dan staff."
      />
      <Suspense fallback={<CardSkeleton lines={4} />}>
        <SettingsSectionPage active="notifikasi">
          {async ({ canEdit }) => {
            const n = await getNotificationSettings();
            return (
              <>
                <NotificationSettingsForm
                  readOnly={!canEdit}
                  initial={{ ...n, dueSoonDays: String(n.dueSoonDays) }}
                />
                <Recipients />
              </>
            );
          }}
        </SettingsSectionPage>
      </Suspense>
    </>
  );
}

const SETTING_LABELS = {
  lowStock: "Stok rendah",
  overdueInvoices: "Invoice jatuh tempo",
  dueSoonDays: "Ingatkan sebelum jatuh tempo",
} as const;

/** Who receives which notification (see lib/notification-rules.ts). */
function Recipients() {
  return (
    <section className="card mt-6 p-0" data-testid="notification-recipients">
      <div className="border-b border-border p-4">
        <h2 className="text-base font-semibold text-foreground">Siapa menerima apa</h2>
        <p className="mt-1 text-sm text-muted">
          Hanya yang boleh membuka halamannya (lihat Hak Akses). Orang yang melakukan aksinya tidak
          ikut menerima.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Notifikasi</th>
              <th>Penerima</th>
              <th>Diatur oleh</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(NOTIFICATION_RULES).map(([kind, rule]) => (
              <tr key={kind}>
                <td className="font-medium text-foreground">{rule.label}</td>
                <td>
                  {[...rule.roles.map((r) => `Semua ${ROLE_LABELS[r]}`), rule.person]
                    .filter(Boolean)
                    .join(", ")}
                </td>
                <td className="text-muted">{rule.setting ? SETTING_LABELS[rule.setting] : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
