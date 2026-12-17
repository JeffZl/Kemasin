import { describe, expect, it } from "vitest";
import { enumParam, pageParam, pagination, param, withParams } from "./list-params";

describe("list params", () => {
  it("reads trimmed values and ignores blanks", () => {
    expect(param({ q: "  kresek " }, "q")).toBe("kresek");
    expect(param({ q: "   " }, "q")).toBeUndefined();
    expect(param({ q: ["a", "b"] }, "q")).toBe("a");
  });

  it("parses the page safely", () => {
    expect(pageParam({ page: "3" })).toBe(3);
    expect(pageParam({ page: "0" })).toBe(1);
    expect(pageParam({ page: "x" })).toBe(1);
    expect(pageParam({ page: "2.5" })).toBe(1);
  });

  it("accepts only known enum values", () => {
    expect(enumParam({ role: "sales" }, "role", ["sales", "admin"] as const)).toBe("sales");
    expect(enumParam({ role: "root" }, "role", ["sales", "admin"] as const)).toBeUndefined();
  });

  it("computes the window and clamps past the last page", () => {
    expect(pagination(2, 45, 20)).toMatchObject({
      page: 2,
      pageCount: 3,
      skip: 20,
      from: 21,
      to: 40,
    });
    expect(pagination(9, 45, 20)).toMatchObject({ page: 3, skip: 40, from: 41, to: 45 });
    expect(pagination(1, 0, 20)).toMatchObject({ page: 1, pageCount: 1, from: 0, to: 0 });
  });

  it("builds query strings", () => {
    expect(withParams({ q: "a", page: "2" }, { page: 3 })).toBe("?q=a&page=3");
    expect(withParams({ q: "a", page: "2" }, { q: undefined, page: undefined })).toBe("");
  });
});

describe("dateParam", () => {
  it("reads a WIB day range and ignores bad input", async () => {
    const { dateParam } = await import("./list-params");
    expect(dateParam({ d: "2026-12-17" }, "d")?.toISOString()).toBe("2026-12-16T17:00:00.000Z");
    expect(dateParam({ d: "2026-12-17" }, "d", { end: true })?.toISOString()).toBe(
      "2026-12-17T17:00:00.000Z",
    );
    expect(dateParam({ d: "17/12/2026" }, "d")).toBeUndefined();
    expect(dateParam({ d: "2026-13-45" }, "d")).toBeUndefined();
  });
});
