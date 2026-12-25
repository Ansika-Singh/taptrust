import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { CODE_TTL_SECONDS, generateVerifyCode } from "@/lib/identity";

export const dynamic = "force-dynamic";

/**
 * Called ONLY after face recognition passes for a returning or first-time guest.
 * Generates a fresh 5-minute verification code, increments visitCount, and
 * NEVER exposes documentImage, dob, exact age, or docLast4.
 */
export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!id || id.length > 64) {
      return NextResponse.json({ ok: false, error: "Invalid record id." }, { status: 400 });
    }

    const db = await getDb();
    const existingRows = await db
      .select({
        id: schema.identityRecords.id,
        visitCount: schema.identityRecords.visitCount,
      })
      .from(schema.identityRecords)
      .where(eq(schema.identityRecords.id, id))
      .limit(1);

    const existing = existingRows[0];
    if (!existing) {
      return NextResponse.json({ ok: false, error: "Record not found." }, { status: 404 });
    }

    const now = Math.floor(Date.now() / 1000);
    const verifyCode = generateVerifyCode(6);
    const codeExpiresAt = now + CODE_TTL_SECONDS;
    const nextVisitCount = (existing.visitCount ?? 0) + 1;

    await db
      .update(schema.identityRecords)
      .set({
        verifyCode,
        codeExpiresAt,
        visitCount: nextVisitCount,
        lastVisitAt: now,
      })
      .where(eq(schema.identityRecords.id, id));

    const updatedRows = await db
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
      .where(eq(schema.identityRecords.id, id))
      .limit(1);

    const r = updatedRows[0]!;

    return NextResponse.json({
      ok: true,
      record: {
        id: r.id,
        username: r.username,
        isAdult: r.isAdult,
        verifyCode: r.verifyCode,
        codeExpiresAt: r.codeExpiresAt,
        visitCount: r.visitCount ?? nextVisitCount,
        lastVisitAt: r.lastVisitAt ?? now,
        createdAt: r.createdAt,
      },
    });
  } catch (err) {
    console.error("POST /api/records/[id]/checkin failed", err);
    return NextResponse.json(
      { ok: false, error: "Could not complete check-in." },
      { status: 500 },
    );
  }
}
