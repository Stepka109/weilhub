import type { Profile } from "@/lib/types";

/**
 * Testovací verze: v náhledu (Vercel preview) smí aplikaci používat jen
 * administrátoři a uživatelé označení jako testeři. Ostrý web to neomezuje.
 * Lokálně se dá zapnout přes WH_BETA_GATE=1.
 */
export function betaGateOn(): boolean {
  return process.env.VERCEL_ENV === "preview" || process.env.WH_BETA_GATE === "1";
}

export function canUseBeta(profile: Pick<Profile, "role" | "beta_tester"> | null | undefined): boolean {
  return !!profile && (profile.role === "admin" || profile.beta_tester === true);
}

export const BETA_DENIED = "Nová verze WeilHubu je zatím jen pro testery.";
