import { describe, expect, it } from "vitest";
import { fromJakartaDateTimeInput, toJakartaDateTimeInput } from "@/lib/dates";
import {
  canDeliverOrder,
  canStep,
  driverMayAct,
  isEditable,
  orderStepFor,
} from "@/lib/delivery-rules";
import { deliverySchema, deliveryStepSchema, vehicleSchema } from "@/lib/validators/delivery";

const SO = "0193f2a4-0000-7000-8000-000000000001";
const DRIVER = "0193f2a4-0000-7000-8000-000000000002";

describe("delivery steps", () => {
  it("moves pending → on the way → delivered or failed", () => {
    expect(canStep("pending", "depart")).toBe(true);
    expect(canStep("on_the_way", "deliver")).toBe(true);
    expect(canStep("on_the_way", "fail")).toBe(true);
    expect(canStep("pending", "deliver")).toBe(false);
    expect(canStep("delivered", "fail")).toBe(false);
  });

  it("cancels and edits only before departure", () => {
    expect(canStep("pending", "cancel")).toBe(true);
    expect(canStep("on_the_way", "cancel")).toBe(false);
    expect(isEditable("pending")).toBe(true);
    expect(isEditable("on_the_way")).toBe(false);
  });

  it("sends only confirmed or shipping orders", () => {
    expect(canDeliverOrder("confirmed")).toBe(true);
    expect(canDeliverOrder("shipping")).toBe(true);
    expect(canDeliverOrder("draft")).toBe(false);
    expect(canDeliverOrder("completed")).toBe(false);
  });

  it("ships the order on departure and completes it on delivery, once", () => {
    expect(orderStepFor("depart", "confirmed")).toBe("ship");
    expect(orderStepFor("depart", "shipping")).toBe("none");
    expect(orderStepFor("depart", "cancelled")).toBe("invalid");
    expect(orderStepFor("deliver", "shipping")).toBe("complete");
    expect(orderStepFor("deliver", "completed")).toBe("none");
    expect(orderStepFor("deliver", "confirmed")).toBe("invalid");
  });

  it("lets drivers act only on their own notes, and never cancel", () => {
    const driver = { id: DRIVER, role: "driver" as const };
    expect(driverMayAct(driver, { driverId: DRIVER }, "depart")).toBe(true);
    expect(driverMayAct(driver, { driverId: DRIVER }, "cancel")).toBe(false);
    expect(driverMayAct(driver, { driverId: SO }, "deliver")).toBe(false);
    expect(driverMayAct(driver, { driverId: null }, "depart")).toBe(false);
    expect(driverMayAct({ id: SO, role: "gudang" }, { driverId: DRIVER }, "depart")).toBe(true);
  });
});

describe("delivery form", () => {
  const base = {
    salesOrderId: SO,
    driverId: "",
    vehicleId: "",
    scheduledDate: "2026-12-18",
    eta: "",
    address: "Jl. Raya Darmo 12, Surabaya",
    notes: "",
  };

  it("accepts a note without driver, vehicle or ETA", () => {
    const parsed = deliverySchema.parse(base);
    expect(parsed).toMatchObject({ driverId: null, vehicleId: null, eta: null, notes: null });
  });

  it("rejects an ETA before the delivery date", () => {
    const result = deliverySchema.safeParse({ ...base, eta: "2026-12-17T10:00" });
    expect(result.error?.issues[0]).toMatchObject({
      path: ["eta"],
      message: "Perkiraan tiba tidak boleh sebelum tanggal kirim.",
    });
    expect(deliverySchema.safeParse({ ...base, eta: "2026-12-18T15:30" }).success).toBe(true);
  });

  it("needs an address", () => {
    const result = deliverySchema.safeParse({ ...base, address: " " });
    expect(result.error?.issues[0].path).toEqual(["address"]);
  });

  it("needs a recipient to deliver and a reason to fail", () => {
    expect(
      deliveryStepSchema.safeParse({ id: SO, step: "deliver", recipientName: "" }).success,
    ).toBe(false);
    expect(deliveryStepSchema.safeParse({ id: SO, step: "fail", reason: "x" }).success).toBe(false);
    expect(
      deliveryStepSchema.parse({ id: SO, step: "fail", reason: " Toko tutup " }),
    ).toMatchObject({ reason: "Toko tutup" });
    expect(deliveryStepSchema.safeParse({ id: SO, step: "fly" }).success).toBe(false);
  });

  it("normalises plate numbers", () => {
    expect(
      vehicleSchema.parse({ plateNumber: " b  1234   kta ", name: "Colt", capacityKg: "" }),
    ).toEqual({ plateNumber: "B 1234 KTA", name: "Colt", capacityKg: null });
    expect(
      vehicleSchema.safeParse({ plateNumber: "1234", name: "Colt", capacityKg: "" }).success,
    ).toBe(false);
  });
});

describe("WIB date-time inputs", () => {
  it("round-trips through UTC+7", () => {
    const date = fromJakartaDateTimeInput("2026-12-18T14:30");
    expect(date.toISOString()).toBe("2026-12-18T07:30:00.000Z");
    expect(toJakartaDateTimeInput(date)).toBe("2026-12-18T14:30");
    expect(toJakartaDateTimeInput(new Date("2026-12-18T20:00:00Z"))).toBe("2026-12-19T03:00");
  });
});
