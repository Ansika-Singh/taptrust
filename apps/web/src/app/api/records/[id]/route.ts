import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!id || id.length > 64) {
      return NextResponse.json({ ok: false, error: "Invalid record id." }, { status: 400 });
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
      .where(eq(schema.identityRecords.id, id))
      .limit(1);

    const r = rows[0];
    if (!r) {
      return NextResponse.json({ ok: false, error: "Record not found." }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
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
    console.error("GET /api/records/[id] failed", err);
    return NextResponse.json({ ok: false, error: "Failed to load record." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!id || id.length > 64) {
      return NextResponse.json({ ok: false, error: "Invalid record id." }, { status: 400 });
    }
    const db = await getDb();
    const existing = await db
      .select({ id: schema.identityRecords.id })
      .from(schema.identityRecords)
      .where(eq(schema.identityRecords.id, id))
      .limit(1);

    if (existing.length === 0) {
      return NextResponse.json({ ok: false, error: "Record not found." }, { status: 404 });
    }

    await db.delete(schema.identityRecords).where(eq(schema.identityRecords.id, id));

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error("DELETE /api/records/[id] failed", err);
    return NextResponse.json({ ok: false, error: "Failed to delete record." }, { status: 500 });
  }
}
