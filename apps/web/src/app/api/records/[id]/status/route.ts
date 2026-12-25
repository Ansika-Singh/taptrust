import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";

export const dynamic = "force-dynamic";

/**
 * Lightweight polling endpoint for dual-screen live sync.
 * Laptop Wallet checks this every 2s so it automatically turns green the moment
 * the guest taps "Send & Verify" on their phone camera scan.
 */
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
        verifyCode: schema.identityRecords.verifyCode,
        codeUsedAt: schema.identityRecords.codeUsedAt,
        verifiedByPhoneAt: schema.identityRecords.verifiedByPhoneAt,
      })
      .from(schema.identityRecords)
      .where(eq(schema.identityRecords.id, id))
      .limit(1);

    const r = rows[0];
    if (!r) {
      return NextResponse.json({ ok: false, error: "Not found." }, { status: 404 });
    }

    return NextResponse.json(
      {
        ok: true,
        verifyCode: r.verifyCode,
        codeUsedAt: r.codeUsedAt ?? null,
        verifiedByPhoneAt: r.verifiedByPhoneAt ?? null,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "Status check failed." }, { status: 500 });
  }
}
