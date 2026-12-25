import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { CODE_TTL_SECONDS, calculateAge, generateVerifyCode } from "@/lib/identity";

export const dynamic = "force-dynamic";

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
    const now = Math.floor(Date.now() / 1000);
    const verifyCode = generateVerifyCode(6);
    const codeExpiresAt = now + CODE_TTL_SECONDS;

    const existingRows = await db
      .select({ id: schema.identityRecords.id })
      .from(schema.identityRecords)
      .where(eq(schema.identityRecords.id, id))
      .limit(1);

    if (existingRows.length === 0) {
      return NextResponse.json({ ok: false, error: "Record not found." }, { status: 404 });
    }

    await db
      .update(schema.identityRecords)
      .set({
        verifyCode,
        codeExpiresAt,
        codeUsedAt: null,
        verifiedByPhoneAt: null,
      })
      .where(eq(schema.identityRecords.id, id));

    const updatedRows = await db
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
      .where(eq(schema.identityRecords.id, id))
      .limit(1);

    const r = updatedRows[0]!;

    return NextResponse.json({
      ok: true,
      record: {
        id: r.id,
        username: r.username,
        isAdult: r.isAdult,
        isOver21: (calculateAge(r.dob) ?? 0) >= 21,
        verifyCode: r.verifyCode,
        codeExpiresAt: r.codeExpiresAt,
        codeUsedAt: r.codeUsedAt ?? null,
        verifiedByPhoneAt: r.verifiedByPhoneAt ?? null,
        visitCount: r.visitCount ?? 0,
        lastVisitAt: r.lastVisitAt ?? null,
        createdAt: r.createdAt,
      },
    });
  } catch (err) {
    console.error("POST /api/records/[id]/code failed", err);
    return NextResponse.json(
      { ok: false, error: "Could not generate verification code." },
      { status: 500 },
    );
  }
}
