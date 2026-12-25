import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { calculateAge } from "@/lib/identity";

export const dynamic = "force-dynamic";

/**
 * Zero-exposure one-time-use verification endpoint.
 * - First valid scan marks code_used_at + verified_by_phone_at (triggers live sync on laptop).
 * - Any second attempt returns codeUsed: true (REPLAY BLOCKED!).
 * - NEVER exposes documentImage, faceImage, dob, exact age, or docLast4.
 */
export async function GET(req: NextRequest) {
  try {
    const rawCode = req.nextUrl.searchParams.get("code")?.trim().toUpperCase() ?? "";
    const shouldConsume = req.nextUrl.searchParams.get("peek") !== "1";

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
        dob: schema.identityRecords.dob,
        isAdult: schema.identityRecords.isAdult,
        verifyCode: schema.identityRecords.verifyCode,
        codeExpiresAt: schema.identityRecords.codeExpiresAt,
        codeUsedAt: schema.identityRecords.codeUsedAt,
        verifiedByPhoneAt: schema.identityRecords.verifiedByPhoneAt,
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
    const codeUsed = Boolean(r.codeUsedAt);

    let finalUsedAt = r.codeUsedAt ?? null;
    let finalPhoneAt = r.verifiedByPhoneAt ?? null;

    // One-time-use enforcement: consume unused, unexpired code on verification
    if (shouldConsume && !codeExpired && !codeUsed) {
      finalUsedAt = now;
      finalPhoneAt = now;
      await db
        .update(schema.identityRecords)
        .set({
          codeUsedAt: now,
          verifiedByPhoneAt: now,
        })
        .where(eq(schema.identityRecords.id, r.id));
    }

    return NextResponse.json({
      ok: true,
      codeExpired,
      codeUsed,
      record: {
        id: r.id,
        username: r.username,
        isAdult: r.isAdult,
        isOver21: (calculateAge(r.dob) ?? 0) >= 21,
        verifyCode: r.verifyCode,
        codeExpiresAt: r.codeExpiresAt,
        codeUsedAt: finalUsedAt,
        verifiedByPhoneAt: finalPhoneAt,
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
