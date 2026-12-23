import { todayIso } from "@/lib/dates";

/**
 * Vánoční „zavření“ WeilHubu: do 1. 1. 2027 se místo aplikace ukáže
 * obrazovka s přáním (/zavreno). Administrátor pokaždé klikne na
 * „Pokračovat do aplikace“ – dostane podepsanou cookie jen pro tuto
 * návštěvu (bez data vypršení, nejvýš OPEN_HOURS hodin). Ostatním aplikace
 * odmítá stránky, akce i data (requireUser, getActionUser, API).
 * Od 1. 1. se vše otevře samo, bez nasazení.
 */
export const CLOSED_UNTIL = "2027-01-01";
export const OPEN_COOKIE = "wh_open";
const OPEN_HOURS = 4;
export const CLOSED_MESSAGE = "WeilHub je do 1. 1. 2027 zavřený – pracujeme na nové verzi.";

export function isClosed(today: string = todayIso()) {
  return process.env.WH_CLOSURE !== "off" && today < CLOSED_UNTIL;
}

/** Během zavření smí dovnitř jen administrátor. */
export function closedFor(profile: { role?: string } | null | undefined) {
  return isClosed() && profile?.role !== "admin";
}

/** Cesty, které zůstávají dostupné i během zavření. */
const OPEN_PATHS = ["/zavreno", "/prihlaseni", "/zapomenute-heslo", "/obnova-hesla", "/auth", "/api/", "/icons/", "/offline"];
const OPEN_FILES = ["/icon.svg", "/manifest.webmanifest", "/sw.js", "/favicon.ico", "/offline.html"];

export function isOpenPath(pathname: string) {
  return OPEN_FILES.includes(pathname) || OPEN_PATHS.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`));
}

/* Podpis cookie (Web Crypto – běží v proxy i na serveru) */
async function sign(data: string): Promise<string | null> {
  const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(`wh-open:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function openCookieValue(userId: string, now: number = Date.now()): Promise<string | null> {
  const data = `${userId}.${now}`;
  const mac = await sign(data);
  return mac ? `${data}.${mac}` : null;
}

export async function openCookieValid(value: string | undefined, userId: string | undefined, now: number = Date.now()) {
  if (!value || !userId) return false;
  const [uid, issued, mac] = value.split(".");
  const age = now - Number(issued);
  if (uid !== userId || !mac || !Number.isFinite(age) || age < 0 || age > OPEN_HOURS * 3600_000) return false;
  const expected = await sign(`${uid}.${issued}`);
  if (!expected || expected.length !== mac.length) return false;
  let diff = 0;
  for (let i = 0; i < mac.length; i++) diff |= mac.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
