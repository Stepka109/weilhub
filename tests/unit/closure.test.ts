import { describe, expect, it } from "vitest";
import { isClosed, isOpenPath } from "@/lib/closure";

describe("vánoční zavření", () => {
  it("platí do konce roku 2026, od 1. 1. 2027 je otevřeno", () => {
    expect(isClosed("2026-12-23")).toBe(true);
    expect(isClosed("2026-12-31")).toBe(true);
    expect(isClosed("2027-01-01")).toBe(false);
  });

  it("nechává přihlášení, API a soubory aplikace dostupné", () => {
    for (const p of ["/zavreno", "/zavreno/pokracovat", "/prihlaseni", "/auth/callback", "/api/widget", "/icons/192", "/icon.svg", "/sw.js"]) {
      expect(isOpenPath(p)).toBe(true);
    }
    for (const p of ["/", "/rozvrh", "/admin", "/zavrenox", "/prihlasenix"]) expect(isOpenPath(p)).toBe(false);
  });
});
