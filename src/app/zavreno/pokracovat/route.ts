import type { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { redirectPath } from "@/lib/beta-route";
import { OPEN_COOKIE, openCookieValue } from "@/lib/closure";

/** Správce pokračuje do aplikace i během vánočního zavření (jen pro tuto návštěvu). */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  const value = user?.profile?.role === "admin" ? await openCookieValue(user.id) : null;
  if (!user || !value) return redirectPath(request, "/zavreno");
  const res = redirectPath(request, "/");
  // Bez data vypršení: po zavření prohlížeče/aplikace je potřeba kliknout znovu
  res.cookies.set(OPEN_COOKIE, value, { httpOnly: true, secure: true, sameSite: "lax", path: "/" });
  return res;
}
