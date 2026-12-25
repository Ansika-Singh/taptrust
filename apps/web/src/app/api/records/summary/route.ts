import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { calculateAge } from "@/lib/identity";

export const dynamic = "force-dynamic";

/**
 * Privacy-preserving aggregate safety report for the Guard Agent.
 * Breaks down counts by document type (Aadhaar, PAN, Passport, etc.)
 * and full project activity — NEVER returns names, DOBs, photos, or ID numbers.
 */
export async function GET() {
  try {
    const db = await getDb();
    const rows = await db
      .select({
        docType: schema.identityRecords.docType,
        dob: schema.identityRecords.dob,
        isAdult: schema.identityRecords.isAdult,
        visitCount: schema.identityRecords.visitCount,
        codeExpiresAt: schema.identityRecords.codeExpiresAt,
        verifiedByPhoneAt: schema.identityRecords.verifiedByPhoneAt,
        codeUsedAt: schema.identityRecords.codeUsedAt,
      })
      .from(schema.identityRecords);

    const now = Math.floor(Date.now() / 1000);
    let returningGuests = 0;
    let totalVisits = 0;
    let adultEligible = 0;
    let under18Count = 0;
    let over21Count = 0;
    let verifiedByPhone = 0;
    let consumedCodes = 0;
    let activeUnusedCodes = 0;

    const docMap = new Map<
      string,
      { docType: string; total: number; adult18Plus: number; under18: number; visits: number }
    >();

    for (const r of rows) {
      const visits = r.visitCount ?? 0;
      totalVisits += visits;
      if (visits > 0) returningGuests += 1;
      if (r.isAdult) adultEligible += 1;
      else under18Count += 1;
      if ((calculateAge(r.dob) ?? 0) >= 21) over21Count += 1;
      if (r.verifiedByPhoneAt) verifiedByPhone += 1;
      if (r.codeUsedAt) consumedCodes += 1;
      else if (r.codeExpiresAt > now) activeUnusedCodes += 1;

      const key = r.docType || "Other ID";
      const entry = docMap.get(key) ?? {
        docType: key,
        total: 0,
        adult18Plus: 0,
        under18: 0,
        visits: 0,
      };
      entry.total += 1;
      if (r.isAdult) entry.adult18Plus += 1;
      else entry.under18 += 1;
      entry.visits += visits;
      docMap.set(key, entry);
    }

    const byDocType = [...docMap.values()].sort((a, b) => b.total - a.total);

    return NextResponse.json({
      ok: true,
      stats: {
        totalRegistered: rows.length,
        returningGuests,
        totalVisits,
        adultEligible,
        under18Count,
        over21Count,
        verifiedByPhone,
        consumedCodes,
        activeUnusedCodes,
        byDocType,
      },
    });
  } catch (err) {
    console.error("GET /api/records/summary failed", err);
    return NextResponse.json({ ok: false, error: "Could not load summary." }, { status: 500 });
  }
}
