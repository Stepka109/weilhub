import { beforeAll, describe, expect, it } from "vitest";
import { isClosed, isOpenPath, openCookieValid, openCookieValue } from "@/lib/closure";

describe("vánoční zavření", () => {
  beforeAll(() => {
    process.env.SUPABASE_SECRET_KEY = "test-secret";
  });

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

  it("cookie pro správce je podepsaná, patří jednomu účtu a po 4 hodinách vyprší", async () => {
    const now = 1_800_000_000_000;
    const v = (await openCookieValue("user-a", now))!;
    expect(await openCookieValid(v, "user-a", now + 60_000)).toBe(true);
    expect(await openCookieValid(v, "user-b", now)).toBe(false);
    expect(await openCookieValid(v, "user-a", now + 5 * 3600_000)).toBe(false);
    expect(await openCookieValid("1", "user-a", now)).toBe(false);
    expect(await openCookieValid(`user-a.${now}.${"0".repeat(64)}`, "user-a", now)).toBe(false);
  });
});
