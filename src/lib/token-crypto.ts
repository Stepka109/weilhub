import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Šifrování přístupových tokenů k Bakalářům (AES-256-GCM). Klíč je jen
 * v proměnné prostředí BAKALARI_TOKEN_KEY (32 bajtů v base64) – v databázi
 * je uložená pouze šifra. Bez klíče se token nedá přečíst.
 */
function key(): Buffer | null {
  const raw = process.env.BAKALARI_TOKEN_KEY?.trim();
  if (!raw) return null;
  const k = Buffer.from(raw, "base64");
  return k.length === 32 ? k : null;
}

export function tokenCryptoConfigured() {
  return key() !== null;
}

export function encryptToken(plain: string): string {
  const k = key();
  if (!k) throw new Error("Chybí BAKALARI_TOKEN_KEY.");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [
    "v1",
    iv.toString("base64"),
    c.getAuthTag().toString("base64"),
    enc.toString("base64"),
  ].join(":");
}

export function decryptToken(stored: string): string {
  const k = key();
  if (!k) throw new Error("Chybí BAKALARI_TOKEN_KEY.");
  const [v, iv, tag, data] = stored.split(":");
  if (v !== "v1" || !iv || !tag || !data)
    throw new Error("Neznámý formát tokenu.");
  const d = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([
    d.update(Buffer.from(data, "base64")),
    d.final(),
  ]).toString("utf8");
}
