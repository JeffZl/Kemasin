import { Document, Page, Text, View } from "@react-pdf/renderer";
import { UNIT_LABELS } from "@/lib/product";
import type { DeliveryNotePrint } from "@/lib/queries/print";
import { formatDate, formatNumber } from "@/lib/utils";
import { type Column, Field, Footer, INK, Letterhead, Table, s } from "./pdf-kit";

type Line = DeliveryNotePrint["lines"][number];

const COLUMNS: Column<Line>[] = [
  { header: "No", width: "6%", cell: (_, i) => String(i + 1) },
  { header: "Kode", width: "20%", cell: (l) => l.product.sku },
  { header: "Nama barang", width: "44%", cell: (l) => l.product.name },
  {
    header: "Jumlah",
    width: "18%",
    align: "right",
    cell: (l) => formatNumber(l.quantity, { maxFractionDigits: 3 }),
  },
  { header: "Satuan", width: "12%", cell: (l) => UNIT_LABELS[l.product.unit] },
];

const SIGNERS = ["Pengirim (gudang)", "Driver", "Penerima"];

export function DeliveryNotePdf({
  data,
  printedAt,
}: {
  data: DeliveryNotePrint;
  printedAt: string;
}) {
  const { company, delivery, customer, order } = data;
  const address =
    delivery.address ?? ([customer.address, customer.city].filter(Boolean).join(", ") || "-");

  return (
    <Document title={`Surat jalan ${delivery.number}`} author={company.name} language="id">
      <Page size="A4" style={s.page}>
        <Letterhead company={company} title="SURAT JALAN" number={delivery.number} />

        <View style={[s.row, s.section, { justifyContent: "space-between" }]}>
          <View style={{ width: "55%" }}>
            <Text style={s.label}>Kirim kepada</Text>
            <Text style={s.bold}>{customer.name}</Text>
            <Text>{address}</Text>
            {customer.phone ? <Text>Telp. {customer.phone}</Text> : null}
          </View>
          <View style={[s.row, { width: "40%" }]}>
            <View style={{ width: "50%" }}>
              <Field label="Tanggal kirim">
                {formatDate(delivery.departedAt ?? delivery.scheduledDate, "long")}
              </Field>
              <Field label="No. SO">{order.number}</Field>
              <Field label="Dari gudang">{order.warehouse}</Field>
            </View>
            <View style={{ width: "50%" }}>
              <Field label="Driver">{data.driver ?? "-"}</Field>
              <Field label="Kendaraan">
                {data.vehicle ? `${data.vehicle.plateNumber}\n${data.vehicle.name}` : "-"}
              </Field>
            </View>
          </View>
        </View>

        <Table columns={COLUMNS} rows={data.lines} />
        <Text style={[s.muted, { marginTop: 4 }]}>
          {data.lines.length} jenis barang. Periksa jumlah barang sebelum menandatangani.
        </Text>

        {delivery.notes ? (
          <View style={s.section} wrap={false}>
            <Text style={s.label}>Catatan</Text>
            <Text>{delivery.notes}</Text>
          </View>
        ) : null}

        <View style={[s.row, { marginTop: 36, justifyContent: "space-between" }]} wrap={false}>
          {SIGNERS.map((who) => (
            <View key={who} style={{ width: "30%", alignItems: "center" }}>
              <Text style={s.muted}>{who}</Text>
              <View style={{ height: 52 }} />
              <Text
                style={{
                  borderTopWidth: 0.5,
                  borderTopColor: INK.text,
                  paddingTop: 2,
                  width: "100%",
                  textAlign: "center",
                  color: INK.muted,
                  fontSize: 8,
                }}
              >
                Nama & tanda tangan
              </Text>
            </View>
          ))}
        </View>

        <Footer number={delivery.number} printedAt={printedAt} />
      </Page>
    </Document>
  );
}
