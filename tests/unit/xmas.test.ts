import { describe, expect, it } from "vitest";
import { isChristmasSeason } from "@/lib/xmas";

describe("vánoční vzhled", () => {
  it("platí od 1. 12. do 6. 1.", () => {
    expect(isChristmasSeason("2026-11-30")).toBe(false);
    expect(isChristmasSeason("2026-12-01")).toBe(true);
    expect(isChristmasSeason("2026-12-24")).toBe(true);
    expect(isChristmasSeason("2027-01-06")).toBe(true);
    expect(isChristmasSeason("2027-01-07")).toBe(false);
  });
});
