import type { Metadata } from "next";
import { Suspense } from "react";
import { CompanySettingsForm } from "@/components/settings/settings-forms";
import { SettingsSectionPage } from "@/components/settings/settings-shell";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { getCompanySettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Perusahaan" };

export default function CompanySettingsPage() {
  return (
    <>
      <PageHeader
        title="Pengaturan"
        subtitle="Pengaturan aplikasi, perusahaan, pajak, dan staff."
      />
      <Suspense fallback={<CardSkeleton lines={5} />}>
        <SettingsSectionPage active="perusahaan">
          {async ({ canEdit }) => (
            <CompanySettingsForm readOnly={!canEdit} initial={await getCompanySettings()} />
          )}
        </SettingsSectionPage>
      </Suspense>
    </>
  );
}
