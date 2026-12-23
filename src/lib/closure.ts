import { todayIso } from "@/lib/dates";

/**
 * Vánoční „zavření“ WeilHubu: do 1. 1. 2027 se místo aplikace ukáže
 * obrazovka s přáním (/zavreno). Administrátoři mohou pokračovat do
 * aplikace (cookie OPEN_COOKIE). Od 1. 1. se vše otevře samo, bez nasazení.
 *
 * Je to jen „opona“, ne zabezpečení – data dál chrání přihlášení a RLS.
 */
export const CLOSED_UNTIL = "2027-01-01";
export const OPEN_COOKIE = "wh_open";

export function isClosed(today: string = todayIso()) {
  return process.env.WH_CLOSURE !== "off" && today < CLOSED_UNTIL;
}

/** Cesty, které zůstávají dostupné i během zavření. */
const OPEN_PATHS = ["/zavreno", "/prihlaseni", "/zapomenute-heslo", "/obnova-hesla", "/auth", "/api/", "/icons/", "/offline"];
const OPEN_FILES = ["/icon.svg", "/manifest.webmanifest", "/sw.js", "/favicon.ico", "/offline.html"];

export function isOpenPath(pathname: string) {
  return OPEN_FILES.includes(pathname) || OPEN_PATHS.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`));
}
