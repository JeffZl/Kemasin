import type { Metadata } from "next";
import { Suspense } from "react";
import { GeneralSettingsForm } from "@/components/settings/settings-forms";
import { SettingsSectionPage } from "@/components/settings/settings-shell";
import { PageHeader } from "@/components/ui/page-header";
import { CardSkeleton } from "@/components/ui/skeleton";
import { db } from "@/lib/db";
import { getGeneralSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Pengaturan" };

export default function GeneralSettingsPage() {
  return (
    <>
      <PageHeader
        title="Pengaturan"
        subtitle="Pengaturan aplikasi, perusahaan, pajak, dan staff."
      />
      <Suspense fallback={<CardSkeleton lines={4} />}>
        <SettingsSectionPage active="umum">
          {async ({ canEdit }) => {
            const [settings, warehouses] = await Promise.all([
              getGeneralSettings(),
              db.warehouse.findMany({
                where: { isActive: true },
                orderBy: { code: "asc" },
                select: { id: true, code: true, name: true },
              }),
            ]);
            return (
              <GeneralSettingsForm
                readOnly={!canEdit}
                warehouses={warehouses}
                initial={{
                  defaultWarehouseId: warehouses.some((w) => w.id === settings.defaultWarehouseId)
                    ? settings.defaultWarehouseId!
                    : "",
                  defaultPaymentTermDays: String(settings.defaultPaymentTermDays),
                }}
              />
            );
          }}
        </SettingsSectionPage>
      </Suspense>
    </>
  );
}
