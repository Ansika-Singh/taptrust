import { NextResponse } from "next/server";
import { z } from "zod";
import {
  OWNER_COOKIE_NAME,
  constantTimeStringEqual,
  jsonError,
  parseJsonBody,
  signOwnerSessionToken,
} from "@/lib/api-utils";
import { getServerConfig } from "@/lib/env";

const loginSchema = z.object({
  passcode: z.string().min(1).max(128),
});

export async function POST(req: Request) {
  const parsed = await parseJsonBody(req, loginSchema);
  if (!parsed.ok) return parsed.response;

  const cfg = getServerConfig();
  if (!constantTimeStringEqual(parsed.data.passcode, cfg.ownerPasscode)) {
    return jsonError("ERR_INVALID_PASSCODE", "Incorrect owner passcode.", 401);
  }

  const token = signOwnerSessionToken(86400);
  const res = NextResponse.json({ ok: true, owner: "Dreamers Demo Space" });
  res.cookies.set(OWNER_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 86400,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}
