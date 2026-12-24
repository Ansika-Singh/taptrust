import { OWNER_COOKIE_NAME, isOwnerAuthenticated } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(OWNER_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}

export async function GET(req: NextRequest) {
  return NextResponse.json({
    authenticated: isOwnerAuthenticated(req),
    owner: isOwnerAuthenticated(req) ? "Dreamers Demo Space" : null,
  });
}
