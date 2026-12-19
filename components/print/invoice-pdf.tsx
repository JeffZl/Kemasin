import { Document, Page, Text, View } from "@react-pdf/renderer";
import { UNIT_LABELS } from "@/lib/product";
import type { InvoicePrint } from "@/lib/queries/print";
import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { type Column, Field, Footer, INK, Letterhead, Table, s } from "./pdf-kit";

type Line = InvoicePrint["lines"][number];

const STAMP = { paid: "LUNAS", cancelled: "DIBATALKAN", partial: null, unpaid: null } as const;

export function InvoicePdf({ data, printedAt }: { data: InvoicePrint; printedAt: string }) {
  const { company, invoice, customer, order } = data;
  const hasDiscount = data.lines.some((l) => !l.discount.isZero());
  const columns: Column<Line>[] = [
    { header: "No", width: "5%", cell: (_, i) => String(i + 1) },
    {
      header: "Produk",
      width: hasDiscount ? "35%" : "45%",
      cell: (l) => (
        <>
          {l.product.name}
          {"\n"}
          <Text style={[s.muted, { fontSize: 7.5 }]}>{l.product.sku}</Text>
        </>
      ),
    },
    {
      header: "Qty",
      width: "14%",
      align: "right",
      cell: (l) =>
        `${formatNumber(l.quantity, { maxFractionDigits: 3 })} ${UNIT_LABELS[l.product.unit].toLowerCase()}`,
    },
    { header: "Harga", width: "18%", align: "right", cell: (l) => formatCurrency(l.unitPrice) },
    ...(hasDiscount
      ? [
          {
            header: "Diskon",
            width: "10%",
            align: "right" as const,
            cell: (l: Line) => (l.discount.isZero() ? "-" : formatCurrency(l.discount)),
          },
        ]
      : []),
    { header: "Jumlah", width: "18%", align: "right", cell: (l) => formatCurrency(l.lineTotal) },
  ];
  const place = [customer.address, customer.city].filter(Boolean).join(", ");

  return (
    <Document title={`Invoice ${invoice.number}`} author={company.name} language="id">
      <Page size="A4" style={s.page}>
        <Letterhead
          company={company}
          title="INVOICE"
          number={invoice.number}
          stamp={STAMP[invoice.status]}
        />

        <View style={[s.row, s.section, { justifyContent: "space-between" }]}>
          <View style={{ width: "55%" }}>
            <Text style={s.label}>Kepada</Text>
            <Text style={s.bold}>{customer.name}</Text>
            {place ? <Text>{place}</Text> : null}
            {customer.phone ? <Text>Telp. {customer.phone}</Text> : null}
            {customer.npwp ? <Text>NPWP {customer.npwp}</Text> : null}
          </View>
          <View style={{ width: "40%" }}>
            <View style={s.row}>
              <View style={{ width: "50%" }}>
                <Field label="Tanggal invoice">{formatDate(invoice.issueDate, "long")}</Field>
                <Field label="No. SO">{order.number}</Field>
              </View>
              <View style={{ width: "50%" }}>
                <Field label="Jatuh tempo">{formatDate(invoice.dueDate, "long")}</Field>
                <Field label="Sales">{order.salesName ?? "-"}</Field>
              </View>
            </View>
          </View>
        </View>

        <Table columns={columns} rows={data.lines} />

        <View style={[s.row, { justifyContent: "space-between", marginTop: 10 }]} wrap={false}>
          <View style={{ width: "50%", paddingRight: 12 }}>
            <Text style={s.label}>Terbilang</Text>
            <Text style={{ fontFamily: "Helvetica-Oblique" }}>{data.inWords}</Text>
            {data.returns.length > 0 ? (
              <Text style={[s.muted, { marginTop: 6 }]}>Retur: {data.returns.join(", ")}</Text>
            ) : null}
          </View>
          <View style={{ width: "42%" }}>
            {data.summary.map((r) => (
              <View
                key={r.label}
                style={[
                  s.row,
                  { justifyContent: "space-between", paddingVertical: 2 },
                  r.emphasis === "total"
                    ? { borderTopWidth: 0.5, borderTopColor: INK.line, paddingTop: 3 }
                    : {},
                ]}
              >
                <Text
                  style={r.emphasis === "total" ? s.bold : r.emphasis === "muted" ? s.muted : {}}
                >
                  {r.label}
                </Text>
                <Text
                  style={r.emphasis === "total" ? s.bold : r.emphasis === "muted" ? s.muted : {}}
                >
                  {formatCurrency(r.value.toString())}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {invoice.notes ? (
          <View style={s.section} wrap={false}>
            <Text style={s.label}>Catatan</Text>
            <Text>{invoice.notes}</Text>
          </View>
        ) : null}

        <View style={[s.row, { marginTop: 32, justifyContent: "flex-end" }]} wrap={false}>
          <View style={{ width: 160, alignItems: "center" }}>
            <Text style={s.muted}>Hormat kami,</Text>
            <View style={{ height: 48 }} />
            <Text
              style={{
                borderTopWidth: 0.5,
                borderTopColor: INK.text,
                paddingTop: 2,
                width: "100%",
                textAlign: "center",
              }}
            >
              {company.name}
            </Text>
          </View>
        </View>

        <Footer number={invoice.number} printedAt={printedAt} />
      </Page>
    </Document>
  );
}
