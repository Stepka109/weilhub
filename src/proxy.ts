import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, supabasePublicKey, supabaseUrl } from "@/lib/supabase/config";
import { SHARE_COOKIE, shareTokenValid } from "@/lib/share-cookie";
import { OPEN_COOKIE, isClosed, isOpenPath, openCookieValid } from "@/lib/closure";
import {
  BETA_CHECK_COOKIE,
  BETA_COOKIE,
  BETA_HOP_HEADER,
  betaSwitch,
  betaTarget,
  isAssetPath,
  redirectPath,
  rewriteToBeta,
  setBetaCookies,
} from "@/lib/beta-route";

const PUBLIC_PATHS = ["/prihlaseni", "/registrace", "/zapomenute-heslo", "/auth", "/offline", "/sdileni"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Proxy obnovuje relaci Supabase a nepřihlášené uživatele přesměruje na
 * přihlášení. Skutečná kontrola oprávnění (role, schválení) probíhá
 * v layoutech, server actions a v databázi (RLS).
 */
export async function proxy(request: NextRequest) {
  // Testovací verze: tester dostane rovnou novou verzi (viz lib/beta-route)
  const beta = request.headers.has(BETA_HOP_HEADER) ? null : betaTarget();
  if (beta) {
    const toggle = betaSwitch(request);
    if (toggle) return toggle;
    const routed = request.cookies.get(BETA_COOKIE)?.value === "1";
    if (routed && (request.cookies.has(BETA_CHECK_COOKIE) || isAssetPath(request.nextUrl.pathname))) {
      return rewriteToBeta(request, beta);
    }
  }
  // Statické soubory sem chodí jen kvůli testovací verzi
  if (isAssetPath(request.nextUrl.pathname)) return NextResponse.next();

  if (!isSupabaseConfigured()) {
    if (isClosed() && !isOpenPath(request.nextUrl.pathname)) return NextResponse.rewrite(new URL("/zavreno", request.url));
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl, supabasePublicKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  // Nevkládat žádný kód mezi createServerClient a getClaims (obnova relace)
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  const isLoggedIn = Boolean(userId);
  const { pathname } = request.nextUrl;

  // Ověření testera nejvýš jednou za 10 minut (příznak z profilu)
  if (beta && !request.cookies.has(BETA_CHECK_COOKIE)) {
    let tester = request.cookies.get(BETA_COOKIE)?.value === "1";
    if (userId) {
      const { data: prof } = await supabase.from("profiles").select("beta_tester").eq("id", userId).maybeSingle();
      tester = prof?.beta_tester === true;
      setBetaCookies(response, tester, userId);
    }
    if (tester) {
      // Obnovené přihlašovací cookies jdou s požadavkem i do nové verze
      const rewritten = rewriteToBeta(request, beta);
      for (const c of response.cookies.getAll()) rewritten.cookies.set(c);
      return rewritten;
    }
  }

  // Vánoční zavření: místo aplikace obrazovka s přáním (správce pokračuje tlačítkem)
  if (isClosed() && !isOpenPath(pathname) && !(await openCookieValid(request.cookies.get(OPEN_COOKIE)?.value, userId))) {
    const closed = NextResponse.rewrite(new URL("/zavreno", request.url));
    for (const c of response.cookies.getAll()) closed.cookies.set(c);
    return closed;
  }

  const shared = !isLoggedIn && shareTokenValid(request.cookies.get(SHARE_COOKIE)?.value);
  if (shared && pathname.startsWith("/admin")) return redirectPath(request, "/");

  if (!isLoggedIn && !shared && !isPublic(pathname) && !pathname.startsWith("/api/")) {
    const next = pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
    return redirectPath(request, `/prihlaseni${next}`);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|sw.js|offline.html|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|apk)$).*)",
    // Tester: i statické soubory z nové verze
    { source: "/:path*", has: [{ type: "cookie", key: "wh_beta", value: "1" }] },
  ],
};
