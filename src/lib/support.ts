/** Podpora projektu: číslo účtu a texty z proměnných prostředí (Vercel). */

export interface SupportInfo {
  account: string;
  recipient: string;
  message: string;
  text: string;
}

/** Údaje pro stránku Podpořit projekt, nebo null, když účet není nastavený */
export function supportInfo(env: Record<string, string | undefined> = process.env): SupportInfo | null {
  const account = (env.PODPORA_UCET ?? "").trim();
  if (!account) return null;
  return {
    account,
    recipient: (env.PODPORA_PRIJEMCE ?? "").trim(),
    message: (env.PODPORA_ZPRAVA ?? "").trim(),
    text: (env.PODPORA_TEXT ?? "").trim(),
  };
}
