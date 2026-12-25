import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";

export const dynamic = "force-dynamic";

/**
 * Privacy-preserving aggregate safety summary for the Guard Agent.
 * NEVER returns names, DOBs, photos, or document numbers — counts only.
 */
export async function GET() {
  try {
    const db = await getDb();
    const rows = await db
      .select({
        isAdult: schema.identityRecords.isAdult,
        visitCount: schema.identityRecords.visitCount,
        verifiedByPhoneAt: schema.identityRecords.verifiedByPhoneAt,
        codeUsedAt: schema.identityRecords.codeUsedAt,
      })
      .from(schema.identityRecords);

    let returningGuests = 0;
    let totalVisits = 0;
    let adultEligible = 0;
    let verifiedByPhone = 0;
    let consumedCodes = 0;

    for (const r of rows) {
      const visits = r.visitCount ?? 0;
      totalVisits += visits;
      if (visits > 0) returningGuests += 1;
      if (r.isAdult) adultEligible += 1;
      if (r.verifiedByPhoneAt) verifiedByPhone += 1;
      if (r.codeUsedAt) consumedCodes += 1;
    }

    return NextResponse.json({
      ok: true,
      stats: {
        totalRegistered: rows.length,
        returningGuests,
        totalVisits,
        adultEligible,
        verifiedByPhone,
        consumedCodes,
      },
    });
  } catch (err) {
    console.error("GET /api/records/summary failed", err);
    return NextResponse.json({ ok: false, error: "Could not load summary." }, { status: 500 });
  }
}
