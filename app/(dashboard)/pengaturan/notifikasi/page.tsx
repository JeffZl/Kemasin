import type { Metadata } from "next";
import { Suspense } from "react";
import { NotificationSettingsForm } from "@/components/settings/settings-forms";
import { SettingsSectionPage } from "@/components/settings/settings-shell";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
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
              <NotificationSettingsForm
                readOnly={!canEdit}
                initial={{ ...n, dueSoonDays: String(n.dueSoonDays) }}
              />
            );
          }}
        </SettingsSectionPage>
      </Suspense>
    </>
  );
}
