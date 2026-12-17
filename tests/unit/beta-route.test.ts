import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { betaSwitch, betaTarget, redirectPath, rewriteToBeta } from "@/lib/beta-route";

afterEach(() => vi.unstubAllEnvs());

describe("testovací verze přes weilhub.cz", () => {
  it("bez adresy nebo v náhledu je vypnutá", () => {
    vi.stubEnv("WH_BETA_URL", "");
    expect(betaTarget()).toBeNull();
    vi.stubEnv("WH_BETA_URL", "https://beta.example.app");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(betaTarget()).toBeNull();
    vi.stubEnv("VERCEL_ENV", "production");
    expect(betaTarget()).toBe("https://beta.example.app");
    vi.stubEnv("WH_BETA_URL", "http://nezabezpeceny.cz");
    expect(betaTarget()).toBeNull();
  });

  it("přepíše požadavek na novou verzi i s cestou a označením", () => {
    const res = rewriteToBeta(new NextRequest("https://weilhub.cz/rozvrh?tyden=2026-12-14"), "https://beta.example.app");
    expect(res.headers.get("x-middleware-rewrite")).toBe("https://beta.example.app/rozvrh?tyden=2026-12-14");
  });

  it("/beta-vypnout zapamatuje starý vzhled, /beta-zapnout smaže příznak", () => {
    const off = betaSwitch(new NextRequest("https://weilhub.cz/beta-vypnout"))!;
    expect(off.headers.get("location")).toBe("https://weilhub.cz/");
    expect(off.cookies.get("wh_beta")?.value).toBe("0");
    expect(off.cookies.get("wh_beta")?.maxAge).toBe(60 * 60 * 24 * 365);
    expect(off.cookies.get("wh_beta_chk")?.value).toBe("off");
    const on = betaSwitch(new NextRequest("https://weilhub.cz/beta-zapnout"))!;
    expect(on.cookies.get("wh_beta")?.value).toBe("");
    expect(betaSwitch(new NextRequest("https://weilhub.cz/"))).toBeNull();
  });

  it("přesměrování přes ostrý web míří na ostrou adresu", () => {
    const via = new NextRequest("https://beta.example.app/admin", { headers: { "x-wh-beta": "https://weilhub.cz" } });
    expect(redirectPath(via, "/prihlaseni").headers.get("location")).toBe("https://weilhub.cz/prihlaseni");
    const direct = new NextRequest("https://beta.example.app/admin");
    expect(redirectPath(direct, "/prihlaseni").headers.get("location")).toBe("https://beta.example.app/prihlaseni");
  });
});
