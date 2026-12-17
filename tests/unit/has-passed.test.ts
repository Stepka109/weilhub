import { describe, expect, it } from "vitest";
import { hasPassed } from "@/lib/dates";

describe("hasPassed (test připsaný zpětně → bez upozornění)", () => {
  const today = "2026-12-17";
  it("minulé datum už proběhlo", () => expect(hasPassed("2026-12-10", null, today, 600)).toBe(true));
  it("budoucí datum ne", () => expect(hasPassed("2026-12-18", "08:00:00", today, 600)).toBe(false));
  it("dnes bez času se bere jako budoucí", () => expect(hasPassed(today, null, today, 900)).toBe(false));
  it("dnes s časem podle hodin", () => {
    expect(hasPassed(today, "08:00:00", today, 600)).toBe(true);
    expect(hasPassed(today, "12:30", today, 600)).toBe(false);
  });
});
