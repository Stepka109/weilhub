/**
 * Sdílený odkaz pro ukázku (jen v náhledu): kdo otevře /sdileni/<token>,
 * vidí portál jednoho uživatele bez přihlášení, jen pro čtení a jen do
 * času WH_SHARE_UNTIL. Na ostrém webu je vypnutý vždy.
 */
export const SHARE_COOKIE = "wh_share";

export function shareConfig() {
  const enabled = process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development";
  const token = process.env.WH_SHARE_TOKEN ?? "";
  const userId = process.env.WH_SHARE_USER_ID ?? "";
  const until = Date.parse(process.env.WH_SHARE_UNTIL ?? "");
  if (!enabled || token.length < 32 || !userId || !Number.isFinite(until) || Date.now() >= until) return null;
  return { token, userId, until };
}

/** Porovnání v konstantním čase (bez závislosti na node:crypto – běží i v proxy). */
export function shareTokenValid(value: string | undefined | null): boolean {
  const cfg = shareConfig();
  if (!cfg || !value || value.length !== cfg.token.length) return false;
  let diff = 0;
  for (let i = 0; i < value.length; i++) diff |= value.charCodeAt(i) ^ cfg.token.charCodeAt(i);
  return diff === 0;
}
