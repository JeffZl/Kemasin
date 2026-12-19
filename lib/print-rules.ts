import Decimal from "decimal.js";

type Value = Decimal.Value | { toString(): string };
const dec = (v: Value) => new Decimal(typeof v === "object" ? v.toString() : v);

const ONES = [
  "",
  "satu",
  "dua",
  "tiga",
  "empat",
  "lima",
  "enam",
  "tujuh",
  "delapan",
  "sembilan",
  "sepuluh",
  "sebelas",
];

function belowThousand(n: number): string {
  if (n < 12) return ONES[n];
  if (n < 20) return `${ONES[n - 10]} belas`;
  if (n < 100) return `${ONES[Math.floor(n / 10)]} puluh ${belowThousand(n % 10)}`;
  if (n < 200) return `seratus ${belowThousand(n - 100)}`;
  return `${ONES[Math.floor(n / 100)]} ratus ${belowThousand(n % 100)}`;
}

const GROUPS = [
  [1e12, "triliun"],
  [1e9, "miliar"],
  [1e6, "juta"],
  [1e3, "ribu"],
] as const;

/** An amount in Indonesian words, rounded to whole rupiah: "Satu juta dua ratus ribu rupiah". */
export function terbilang(value: Value): string {
  let n = dec(value).abs().toDecimalPlaces(0).toNumber();
  if (n === 0) return "Nol rupiah";
  const parts: string[] = [];
  for (const [size, name] of GROUPS) {
    const count = Math.floor(n / size);
    if (count > 0) {
      parts.push(size === 1e3 && count === 1 ? "seribu" : `${belowThousand(count)} ${name}`);
      n %= size;
    }
  }
  parts.push(belowThousand(n));
  const words = `${parts.join(" ")} rupiah`.replace(/\s+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** NPWP as printed: 15 digits as 00.000.000.0-000.000, 16 digits in groups of four. */
export function formatNpwp(npwp: string): string {
  const d = npwp.replace(/\D/g, "");
  if (d.length === 15) {
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}.${d.slice(8, 9)}-${d.slice(9, 12)}.${d.slice(12)}`;
  }
  if (d.length === 16) return d.replace(/(\d{4})(?=\d)/g, "$1 ");
  return npwp;
}

/** "INV/2612/0004" → "INV-2612-0004.pdf" */
export const pdfFileName = (documentNumber: string) =>
  `${documentNumber.replace(/[^\w.-]+/g, "-")}.pdf`;

export type SummaryRow = {
  label: string;
  value: Decimal;
  emphasis?: "total" | "muted";
};

/**
 * The totals block of an invoice. The lines are the sales order's; a completed customer
 * return lowers the invoice but not the order, so the difference is shown as a return
 * credit and the rows always add up to what is billed.
 */
export function invoiceSummary(input: {
  lineTotals: Value[];
  discountAmount: Value;
  includeTax: boolean;
  taxRate: Value;
  orderSubtotal: Value;
  orderTax: Value;
  orderTotal: Value;
  invoiceTotal: Value;
  paidAmount: Value;
}): SummaryRow[] {
  const lines = input.lineTotals.reduce<Decimal>((s, v) => s.plus(dec(v)), new Decimal(0));
  const discount = dec(input.discountAmount);
  const orderTotal = dec(input.orderTotal);
  const billed = dec(input.invoiceTotal);
  const paid = dec(input.paidAmount);
  const rows: SummaryRow[] = [];

  if (!discount.isZero()) {
    rows.push({ label: "Jumlah", value: lines }, { label: "Diskon", value: discount.neg() });
  }
  if (input.includeTax) {
    rows.push(
      { label: "Dasar pengenaan pajak", value: dec(input.orderSubtotal) },
      {
        label: `PPN ${dec(input.taxRate).toString().replace(".", ",")}%`,
        value: dec(input.orderTax),
      },
    );
  } else if (discount.isZero()) {
    rows.push({ label: "Subtotal", value: dec(input.orderSubtotal) });
  }
  rows.push({ label: "Total", value: orderTotal, emphasis: "total" });

  const credit = orderTotal.minus(billed);
  if (credit.gt(0)) {
    rows.push(
      { label: "Dikurangi retur", value: credit.neg() },
      { label: "Total tagihan", value: billed, emphasis: "total" },
    );
  }
  if (paid.gt(0)) rows.push({ label: "Sudah dibayar", value: paid.neg(), emphasis: "muted" });
  rows.push({ label: "Sisa tagihan", value: billed.minus(paid), emphasis: "total" });
  return rows;
}
