import { base64UrlToBytes, sha256Hex, utf8ToBytes, verifyBytes } from "@taptrust/core";
import * as crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getServerConfig } from "./env";

export const OWNER_COOKIE_NAME = "tt_owner_session";
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

export function randomCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CROCKFORD[bytes[i]! % CROCKFORD.length];
  }
  return out;
}

export function jsonError(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function parseJsonBody<T extends z.ZodTypeAny>(
  req: Request,
  schema: T,
): Promise<{ ok: true; data: z.infer<T> } | { ok: false; response: NextResponse }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return {
      ok: false,
      response: jsonError("ERR_BAD_JSON", "Request body must be valid JSON.", 400),
    };
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    const msg = issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid input.";
    return { ok: false, response: jsonError("ERR_VALIDATION", msg, 400) };
  }
  return { ok: true, data: result.data };
}

// Simple in-memory token bucket rate limiter (documented multi-instance caveat in docs/SECURITY.md)
interface Bucket {
  tokens: number;
  lastRefillMs: number;
}
const buckets = new Map<string, Bucket>();

export function checkRateLimit(
  key: string,
  capacity = 60,
  refillPerSec = 1,
): boolean {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { tokens: capacity, lastRefillMs: now };
  const elapsedSec = (now - bucket.lastRefillMs) / 1000;
  bucket.tokens = Math.min(capacity, bucket.tokens + elapsedSec * refillPerSec);
  bucket.lastRefillMs = now;
  if (bucket.tokens < 1) {
    buckets.set(key, bucket);
    return false;
  }
  bucket.tokens -= 1;
  buckets.set(key, bucket);
  return true;
}

export function clientKey(req: Request, scope: string): string {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "local";
  return `${scope}:${ip}`;
}

// Owner HMAC session token helpers
export function signOwnerSessionToken(ttlSec = 86400): string {
  const { sessionSecret } = getServerConfig();
  const exp = nowSec() + ttlSec;
  const payload = Buffer.from(JSON.stringify({ role: "owner", exp })).toString("base64url");
  const sig = crypto
    .createHmac("sha256", sessionSecret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyOwnerSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts as [string, string];
  const { sessionSecret } = getServerConfig();
  const expected = crypto
    .createHmac("sha256", sessionSecret)
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      role?: string;
      exp?: number;
    };
    return data.role === "owner" && typeof data.exp === "number" && data.exp > nowSec();
  } catch {
    return false;
  }
}

export function isOwnerAuthenticated(req: NextRequest): boolean {
  const token = req.cookies.get(OWNER_COOKIE_NAME)?.value;
  return verifyOwnerSessionToken(token);
}

export function requireOwner(req: NextRequest): NextResponse | null {
  if (!isOwnerAuthenticated(req)) {
    return jsonError("ERR_UNAUTHORIZED", "Owner login required.", 401);
  }
  return null;
}

export function constantTimeStringEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

// Device request signature verification: METHOD\nPATH\nTS\nsha256hex(body)
export function buildDeviceRequestSigningPayload(
  method: string,
  path: string,
  ts: string | number,
  body: string,
): string {
  return `${method.toUpperCase()}\n${path}\n${ts}\n${sha256Hex(body)}`;
}

export function verifyDeviceRequestSignature(params: {
  method: string;
  path: string;
  tsHeader: string | null;
  sigHeader: string | null;
  body: string;
  devicePubB64u: string;
  currentTs?: number;
}): { ok: true } | { ok: false; code: string; message: string } {
  const { method, path, tsHeader, sigHeader, body, devicePubB64u } = params;
  if (!tsHeader || !sigHeader) {
    return {
      ok: false,
      code: "ERR_DEVICE_AUTH_MISSING",
      message: "Missing X-TT-Ts or X-TT-Sig header.",
    };
  }
  const ts = Number(tsHeader);
  const now = params.currentTs ?? nowSec();
  if (!Number.isFinite(ts) || Math.abs(now - ts) > 120) {
    return {
      ok: false,
      code: "ERR_DEVICE_TS_SKEW",
      message: "Device request timestamp outside ±120s window.",
    };
  }
  try {
    const signingStr = buildDeviceRequestSigningPayload(method, path, tsHeader, body);
    const ok = verifyBytes(
      base64UrlToBytes(sigHeader),
      utf8ToBytes(signingStr),
      base64UrlToBytes(devicePubB64u),
    );
    if (!ok) {
      return {
        ok: false,
        code: "ERR_DEVICE_SIG",
        message: "Invalid device request signature.",
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      code: "ERR_DEVICE_SIG",
      message: "Malformed device signature header.",
    };
  }
}
