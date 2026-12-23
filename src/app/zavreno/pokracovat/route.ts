import type { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { redirectPath } from "@/lib/beta-route";
import { OPEN_COOKIE } from "@/lib/closure";

/** Správce pokračuje do aplikace i během vánočního zavření. */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (user?.profile?.role !== "admin") return redirectPath(request, "/zavreno");
  const res = redirectPath(request, "/");
  res.cookies.set(OPEN_COOKIE, "1", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    expires: new Date("2027-01-02T00:00:00+01:00"),
  });
  return res;
}
