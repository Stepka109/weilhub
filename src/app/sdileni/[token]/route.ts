import { NextResponse, type NextRequest } from "next/server";
import { SHARE_COOKIE, shareConfig, shareTokenValid } from "@/lib/share-cookie";

/** Otevření sdíleného odkazu: uloží souhlas do cookie a pošle na nástěnku. */
export async function GET(request: NextRequest, ctx: RouteContext<"/sdileni/[token]">) {
  const { token } = await ctx.params;
  const cfg = shareConfig();
  if (!cfg || !shareTokenValid(token)) return NextResponse.redirect(new URL("/prihlaseni", request.url));
  const res = NextResponse.redirect(new URL("/", request.url));
  res.cookies.set(SHARE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(cfg.until),
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
