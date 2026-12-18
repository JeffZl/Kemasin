import type { Metadata } from "next";
import { Suspense } from "react";
import { TaxSettingsForm } from "@/components/settings/settings-forms";
import { SettingsSectionPage } from "@/components/settings/settings-shell";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { getTaxSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Pajak" };

export default function TaxSettingsPage() {
  return (
    <>
      <PageHeader
        title="Pengaturan"
        subtitle="Pengaturan aplikasi, perusahaan, pajak, dan staff."
      />
      <Suspense fallback={<CardSkeleton lines={3} />}>
        <SettingsSectionPage active="pajak">
          {async ({ canEdit }) => {
            const tax = await getTaxSettings();
            return (
              <TaxSettingsForm
                readOnly={!canEdit}
                initial={{
                  ppnRate: String(tax.ppnRate),
                  includeTaxByDefault: tax.includeTaxByDefault,
                }}
              />
            );
          }}
        </SettingsSectionPage>
      </Suspense>
    </>
  );
}
