import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";

export const dynamic = "force-dynamic";

/**
 * Dedicated endpoint returning ONLY the cropped face reference image for
 * single-guest face recognition. NEVER returns the full document image, DOB, or ID number.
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
        faceImage: schema.identityRecords.faceImage,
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
      id: r.id,
      faceImage: r.faceImage,
    });
  } catch (err) {
    console.error("GET /api/records/[id]/face failed", err);
    return NextResponse.json(
      { ok: false, error: "Could not load face reference." },
      { status: 500 },
    );
  }
}
