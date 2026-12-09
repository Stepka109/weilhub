/**
 * Podpora projektu: bankovní účet z proměnných prostředí (Vercel) →
 * IBAN a řetězec QR Platby (formát SPD, který čtou české bankovní aplikace).
 */

export interface SupportInfo {
  account: string;
  iban: string;
  recipient: string;
  message: string;
  text: string;
  qr: string;
}

/** „19-2000145399/0800“ → „CZ65 0800 0000 1920 0014 5399“ (bez mezer), jinak null */
export function czechIban(account: string): string | null {
  const m = account.replace(/\s+/g, "").match(/^(?:(\d{1,6})-)?(\d{2,10})\/(\d{4})$/);
  if (!m) return null;
  const [, prefix = "", number, bank] = m;
  const bban = bank + prefix.padStart(6, "0") + number.padStart(10, "0");
  // C = 12, Z = 35, kontrolní číslice 00 → zbytek po dělení 97
  const digits = `${bban}123500`;
  let rest = 0;
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97;
  return `CZ${String(98 - rest).padStart(2, "0")}${bban}`;
}

export const formatIban = (iban: string) => iban.replace(/(.{4})/g, "$1 ").trim();

/** Text pro QR Platbu – bez hvězdiček, bez diakritiky, s omezenou délkou */
function spdText(v: string, max: number) {
  return v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\*/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function spdPayment(input: { iban: string; message?: string; recipient?: string }): string {
  const parts = ["SPD", "1.0", `ACC:${input.iban}`, "CC:CZK"];
  const msg = spdText(input.message ?? "", 60);
  const rn = spdText(input.recipient ?? "", 35);
  if (msg) parts.push(`MSG:${msg}`);
  if (rn) parts.push(`RN:${rn}`);
  return parts.join("*");
}

/** Údaje pro stránku Podpořit projekt, nebo null, když účet není nastavený */
export function supportInfo(env: Record<string, string | undefined> = process.env): SupportInfo | null {
  const account = (env.PODPORA_UCET ?? "").trim();
  const iban = (env.PODPORA_IBAN ?? "").replace(/\s+/g, "").toUpperCase() || czechIban(account);
  if (!iban || !/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return null;
  const recipient = (env.PODPORA_PRIJEMCE ?? "").trim();
  const message = (env.PODPORA_ZPRAVA ?? "").trim() || "Podpora WeilHub";
  return {
    account,
    iban,
    recipient,
    message,
    text: (env.PODPORA_TEXT ?? "").trim(),
    qr: spdPayment({ iban, message, recipient }),
  };
}
