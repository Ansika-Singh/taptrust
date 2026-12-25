import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";

export const dynamic = "force-dynamic";

/**
 * Zero-exposure verification endpoint.
 * Returns ONLY pass/fail 18+ status, username, visit count, and code expiry.
 * NEVER exposes documentImage, faceImage, dob, exact age, or docLast4.
 */
export async function GET(req: NextRequest) {
  try {
    const rawCode = req.nextUrl.searchParams.get("code")?.trim().toUpperCase() ?? "";
    if (!rawCode || rawCode.length < 4 || rawCode.length > 12) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid verification code." },
        { status: 400 },
      );
    }

    const db = await getDb();
    const rows = await db
      .select({
        id: schema.identityRecords.id,
        username: schema.identityRecords.username,
        isAdult: schema.identityRecords.isAdult,
        verifyCode: schema.identityRecords.verifyCode,
        codeExpiresAt: schema.identityRecords.codeExpiresAt,
        visitCount: schema.identityRecords.visitCount,
        lastVisitAt: schema.identityRecords.lastVisitAt,
        createdAt: schema.identityRecords.createdAt,
      })
      .from(schema.identityRecords)
      .where(eq(schema.identityRecords.verifyCode, rawCode))
      .limit(1);

    const r = rows[0];
    if (!r) {
      return NextResponse.json(
        { ok: false, error: "No saved record found for this verification code." },
        { status: 404 },
      );
    }

    const now = Math.floor(Date.now() / 1000);
    const codeExpired = r.codeExpiresAt < now;

    return NextResponse.json({
      ok: true,
      codeExpired,
      record: {
        id: r.id,
        username: r.username,
        isAdult: r.isAdult,
        verifyCode: r.verifyCode,
        codeExpiresAt: r.codeExpiresAt,
        visitCount: r.visitCount ?? 0,
        lastVisitAt: r.lastVisitAt ?? null,
        createdAt: r.createdAt,
      },
    });
  } catch (err) {
    console.error("GET /api/records/verify failed", err);
    return NextResponse.json(
      { ok: false, error: "Verification lookup failed." },
      { status: 500 },
    );
  }
}
