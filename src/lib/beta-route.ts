import { NextResponse, type NextRequest } from "next/server";

/**
 * Testovací verze přímo na weilhub.cz: ostrý web pozná testera (příznak
 * beta_tester v profilu) a jeho požadavky tiše přesměruje (rewrite) na
 * nasazení nové verze. Adresa v prohlížeči i aplikace na ploše zůstávají
 * stejné. Bez proměnné WH_BETA_URL je vše vypnuté.
 *
 * Cookies jsou jen rozcestník – skutečný přístup kontroluje nová verze
 * sama (requireUser → jen admin nebo tester).
 */
export const BETA_COOKIE = "wh_beta"; // "1" = posílat do nové verze, "0" = ne
export const BETA_CHECK_COOKIE = "wh_beta_chk"; // id uživatele, kontrola platí 10 min
export const BETA_HOP_HEADER = "x-wh-beta"; // požadavek přišel přes ostrý web (hodnota = jeho adresa)
export const BETA_CHECK_SECONDS = 600;
const OLD_LOOK_SECONDS = 60 * 60 * 24 * 365; // tester si zvolil starý vzhled

/** Adresa nasazení nové verze – jen na ostrém webu (náhled nikam nepřesměrovává). */
export function betaTarget(): string | null {
  if (process.env.VERCEL_ENV === "preview") return null;
  const url = process.env.WH_BETA_URL ?? "";
  return /^https:\/\/[^/]+$/.test(url) ? url : null;
}

/** Statické soubory Next.js (JS, CSS, fonty) – musí jít ze stejné verze jako stránka. */
export function isAssetPath(pathname: string) {
  return pathname.startsWith("/_next/");
}

export function rewriteToBeta(request: NextRequest, target: string) {
  const url = new URL(request.nextUrl.pathname + request.nextUrl.search, target);
  const headers = new Headers(request.headers);
  headers.set(BETA_HOP_HEADER, request.nextUrl.origin);
  // Ochrana náhledů ve Vercelu: tajný klíč zná jen server ostrého webu
  const bypass = process.env.WH_BETA_BYPASS;
  if (bypass) headers.set("x-vercel-protection-bypass", bypass);
  return NextResponse.rewrite(url, { request: { headers } });
}

const COOKIE_BASE = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" };

export function setBetaCookies(response: NextResponse, tester: boolean, userId: string) {
  response.cookies.set(BETA_COOKIE, tester ? "1" : "0", { ...COOKIE_BASE, maxAge: 60 * 60 * 24 * 30 });
  response.cookies.set(BETA_CHECK_COOKIE, userId, { ...COOKIE_BASE, maxAge: BETA_CHECK_SECONDS });
}

/**
 * Přepínač vzhledu pro testery: /beta-vypnout – starý vzhled (volba se
 * pamatuje do odhlášení, nejdéle rok), /beta-zapnout – znovu ověřit přístup
 * a vrátit nový vzhled. Vrací odpověď, nebo null, když nejde o tyto adresy.
 */
export function betaSwitch(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl;
  if (pathname !== "/beta-vypnout" && pathname !== "/beta-zapnout") return null;
  // Absolutní adresa – relativní Location v proxy Next.js shodí (Internal Server Error)
  const response = NextResponse.redirect(new URL("/", request.url), 307);
  if (pathname === "/beta-vypnout") {
    response.cookies.set(BETA_COOKIE, "0", { ...COOKIE_BASE, maxAge: OLD_LOOK_SECONDS });
    response.cookies.set(BETA_CHECK_COOKIE, "off", { ...COOKIE_BASE, maxAge: OLD_LOOK_SECONDS });
  } else {
    response.cookies.delete(BETA_COOKIE);
    response.cookies.delete(BETA_CHECK_COOKIE);
  }
  return response;
}

/**
 * Přesměrování v rámci aplikace. U požadavku přes ostrý web na jeho adresu,
 * aby prohlížeč zůstal na weilhub.cz a neodskočil na adresu náhledu.
 */
export function redirectPath(request: NextRequest, path: string) {
  const origin = request.headers.get(BETA_HOP_HEADER) ?? "";
  const base = /^https:\/\/[^/]+$/.test(origin) ? origin : request.url;
  return NextResponse.redirect(new URL(path, base));
}
