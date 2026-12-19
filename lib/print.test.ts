import { describe, expect, it } from "vitest";
import { formatNpwp, invoiceSummary, pdfFileName, terbilang } from "./print-rules";

describe("terbilang", () => {
  it("writes amounts in Indonesian words", () => {
    expect(terbilang(0)).toBe("Nol rupiah");
    expect(terbilang(11)).toBe("Sebelas rupiah");
    expect(terbilang(115)).toBe("Seratus lima belas rupiah");
    expect(terbilang(1000)).toBe("Seribu rupiah");
    expect(terbilang(21_500)).toBe("Dua puluh satu ribu lima ratus rupiah");
    expect(terbilang(1_119_990)).toBe(
      "Satu juta seratus sembilan belas ribu sembilan ratus sembilan puluh rupiah",
    );
    expect(terbilang("2000000000.4")).toBe("Dua miliar rupiah");
    expect(terbilang(100_001_000)).toBe("Seratus juta seribu rupiah");
  });
});

describe("print helpers", () => {
  it("formats NPWP and file names", () => {
    expect(formatNpwp("012345678901000")).toBe("01.234.567.8-901.000");
    expect(formatNpwp("0123456789012345")).toBe("0123 4567 8901 2345");
    expect(formatNpwp("123")).toBe("123");
    expect(pdfFileName("INV/2612/0004")).toBe("INV-2612-0004.pdf");
  });
});

describe("invoice summary", () => {
  const base = {
    lineTotals: ["600000", "400000"],
    discountAmount: "0",
    includeTax: true,
    taxRate: "11",
    orderSubtotal: "1000000",
    orderTax: "110000",
    orderTotal: "1110000",
    invoiceTotal: "1110000",
    paidAmount: "0",
  };
  const rows = (input: typeof base) =>
    invoiceSummary(input).map((r) => [r.label, r.value.toString()]);

  it("shows tax and the open amount", () => {
    expect(rows(base)).toEqual([
      ["Dasar pengenaan pajak", "1000000"],
      ["PPN 11%", "110000"],
      ["Total", "1110000"],
      ["Sisa tagihan", "1110000"],
    ]);
  });

  it("adds up after a discount, a return credit and a payment", () => {
    expect(
      rows({
        ...base,
        discountAmount: "100000",
        orderSubtotal: "900000",
        orderTax: "99000",
        orderTotal: "999000",
        invoiceTotal: "777000",
        paidAmount: "500000",
      }),
    ).toEqual([
      ["Jumlah", "1000000"],
      ["Diskon", "-100000"],
      ["Dasar pengenaan pajak", "900000"],
      ["PPN 11%", "99000"],
      ["Total", "999000"],
      ["Dikurangi retur", "-222000"],
      ["Total tagihan", "777000"],
      ["Sudah dibayar", "-500000"],
      ["Sisa tagihan", "277000"],
    ]);
  });

  it("has no tax rows without PPN", () => {
    expect(
      rows({ ...base, includeTax: false, orderTotal: "1000000", invoiceTotal: "1000000" }),
    ).toEqual([
      ["Subtotal", "1000000"],
      ["Total", "1000000"],
      ["Sisa tagihan", "1000000"],
    ]);
  });
});
