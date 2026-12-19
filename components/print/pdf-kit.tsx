import { Font, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import type { CompanySettings } from "@/lib/settings";
import { formatNpwp } from "@/lib/print-rules";

// Indonesian words must not be split with English hyphenation rules.
Font.registerHyphenationCallback((word) => [word]);

/** Print colours: fixed, independent of the app's light/dark theme. */
export const INK = { text: "#111827", muted: "#6b7280", line: "#d1d5db", fill: "#f3f4f6" };

export const s = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 54,
    paddingHorizontal: 40,
    fontFamily: "Helvetica",
    fontSize: 9,
    color: INK.text,
    lineHeight: 1.35,
  },
  row: { flexDirection: "row" },
  muted: { color: INK.muted },
  bold: { fontFamily: "Helvetica-Bold" },
  label: { color: INK.muted, fontSize: 8, marginBottom: 1 },
  right: { textAlign: "right" },
  section: { marginTop: 14 },
  th: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
    paddingVertical: 4,
    paddingHorizontal: 4,
    backgroundColor: INK.fill,
  },
  td: { paddingVertical: 4, paddingHorizontal: 4 },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: INK.line },
});

/** Company name, address and NPWP on the left; document title and number on the right. */
export function Letterhead({
  company,
  title,
  number,
  stamp,
}: {
  company: CompanySettings;
  title: string;
  number: string;
  /** A short status shown under the number, e.g. "LUNAS". */
  stamp?: string | null;
}) {
  const contact = [company.phone, company.email].filter(Boolean).join(" · ");
  return (
    <View
      style={[
        s.row,
        {
          justifyContent: "space-between",
          borderBottomWidth: 1.5,
          borderBottomColor: INK.text,
          paddingBottom: 10,
        },
      ]}
    >
      <View style={{ maxWidth: "60%" }}>
        <Text style={[s.bold, { fontSize: 14 }]}>{company.name}</Text>
        {company.address ? <Text style={s.muted}>{company.address}</Text> : null}
        {contact ? <Text style={s.muted}>{contact}</Text> : null}
        {company.npwp ? <Text style={s.muted}>NPWP {formatNpwp(company.npwp)}</Text> : null}
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={[s.bold, { fontSize: 16, letterSpacing: 1, lineHeight: 1.1 }]}>{title}</Text>
        <Text style={{ fontSize: 10, marginTop: 4 }}>{number}</Text>
        {stamp ? (
          <Text
            style={[
              s.bold,
              {
                marginTop: 6,
                paddingVertical: 2,
                paddingHorizontal: 6,
                borderWidth: 1,
                borderColor: INK.text,
                fontSize: 9,
              },
            ]}
          >
            {stamp}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** Label above value, for the "Kepada / Tanggal / ..." blocks. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ marginBottom: 5 }}>
      <Text style={s.label}>{label}</Text>
      <Text>{children}</Text>
    </View>
  );
}

export type Column<T> = {
  header: string;
  width: number | string;
  align?: "right" | "center";
  cell: (row: T, index: number) => ReactNode;
};

/** A table with a repeated header on every page and rows that never split. */
export function Table<T>({ columns, rows }: { columns: Column<T>[]; rows: T[] }) {
  return (
    <View style={s.section}>
      <View style={s.row} fixed>
        {columns.map((c) => (
          <Text key={c.header} style={[s.th, { width: c.width, textAlign: c.align ?? "left" }]}>
            {c.header}
          </Text>
        ))}
      </View>
      {rows.map((row, i) => (
        <View key={i} style={s.tr} wrap={false}>
          {columns.map((c) => (
            <Text key={c.header} style={[s.td, { width: c.width, textAlign: c.align ?? "left" }]}>
              {c.cell(row, i)}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

// Anchored from the top of the A4 page (841.89 pt tall): a page-number text anchored
// with `bottom` inside the page's bottom padding is dropped by the layout.
const footerText = {
  position: "absolute",
  top: 808,
  fontSize: 7.5,
  color: INK.muted,
} as const;

/** Document number, print time and page count at the bottom of every page. */
export function Footer({ number, printedAt }: { number: string; printedAt: string }) {
  return (
    <>
      <Text fixed style={[footerText, { left: 40 }]}>
        {number} · dicetak {printedAt}
      </Text>
      <Text
        fixed
        // Spans the page width: a positioned text with only `right` gets no width.
        style={[footerText, { left: 40, right: 40, textAlign: "right" }]}
        render={({ pageNumber, totalPages }) => `Halaman ${pageNumber} dari ${totalPages}`}
      />
    </>
  );
}
