import { count, desc, eq, ilike } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import * as crypto from "node:crypto";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  CODE_TTL_SECONDS,
  DOC_REQUIREMENTS,
  DOC_TYPES,
  type IdentityRecordDTO,
  calculateAge,
  generateVerifyCode,
  normalizeUsername,
} from "@/lib/identity";

export const dynamic = "force-dynamic";

function toPublicDTO(r: typeof schema.identityRecords.$inferSelect): IdentityRecordDTO {
  return {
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
  };
}

const CreateRecordSchema = z.object({
  username: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  docType: z.enum(DOC_TYPES).default("Aadhaar Card"),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth could not be extracted from document"),
  authenticityStatus: z.enum(["real", "suspicious"]).default("real"),
  backAuthenticityStatus: z.enum(["real", "suspicious"]).optional(),
  hasBackImage: z.boolean().optional(),
  docLast4: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Last 4 digits must be exactly 4 numbers")
    .optional()
    .or(z.literal("")),
  documentImage: z
    .string()
    .startsWith("data:image/", "Please upload a valid document image")
    .max(4_000_000, "Document image is too large (max ~3 MB after compression)"),
  faceImage: z
    .string()
    .startsWith("data:image/", "Please provide a valid face photo crop")
    .max(2_000_000, "Face photo is too large"),
});

/**
 * Lightweight search endpoint designed to scale cleanly for 1,000+ saved guests.
 * NEVER returns documentImage, faceImage, dob, exact age, or docLast4.
 */
export async function GET(req: NextRequest) {
  try {
    const db = await getDb();
    const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
    const normalized = normalizeUsername(q);
    const limitParam = Number(req.nextUrl.searchParams.get("limit") ?? "40");
    const limit = Number.isFinite(limitParam) ? Math.min(100, Math.max(1, limitParam)) : 40;

    const totalRows = await db.select({ value: count() }).from(schema.identityRecords);
    const totalCount = Number(totalRows[0]?.value ?? 0);

    const baseQuery = db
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
      .from(schema.identityRecords);

    const rows = normalized
      ? await baseQuery
          .where(ilike(schema.identityRecords.usernameKey, `%${normalized}%`))
          .orderBy(desc(schema.identityRecords.lastVisitAt), desc(schema.identityRecords.createdAt))
          .limit(limit)
      : await baseQuery
          .orderBy(desc(schema.identityRecords.lastVisitAt), desc(schema.identityRecords.createdAt))
          .limit(limit);

    return NextResponse.json({
      ok: true,
      totalCount,
      records: rows.map((r) => ({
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
      })),
    });
  } catch (err) {
    console.error("GET /api/records failed", err);
    return NextResponse.json(
      { ok: false, error: "Could not load saved records." },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = CreateRecordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message ?? "Invalid record details.",
        },
        { status: 400 },
      );
    }

    const {
      username,
      docType,
      dob,
      authenticityStatus,
      backAuthenticityStatus,
      hasBackImage,
      docLast4,
      documentImage,
      faceImage,
    } = parsed.data;

    // Block suspected AI-generated, Canva, or edited documents (front OR back)
    if (authenticityStatus === "suspicious" || backAuthenticityStatus === "suspicious") {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Blocked: this document was flagged as suspected AI-generated, Canva-edited, or tampered and cannot be saved.",
        },
        { status: 422 },
      );
    }

    // Note: if the front photo already contained a readable 18+ DOB, back side is optional.
    // Only reject if client explicitly flagged missing a required back side.
    if (DOC_REQUIREMENTS[docType].requiresBack && hasBackImage === false) {
      return NextResponse.json(
        {
          ok: false,
          error: `Back side photo is required for ${docType} because Date of Birth was not readable on the front.`,
        },
        { status: 400 },
      );
    }

    const age = calculateAge(dob);
    if (age === null) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid date of birth." },
        { status: 400 },
      );
    }

    // Enforce Under 18 restriction server-side too
    if (age < 18) {
      return NextResponse.json(
        {
          ok: false,
          error: "Restricted: Under 18 documents are blocked and cannot be registered for 18+ entry.",
        },
        { status: 422 },
      );
    }

    const now = Math.floor(Date.now() / 1000);
    const id = `rec_${crypto.randomBytes(6).toString("hex")}`;
    const verifyCode = generateVerifyCode(6);
    const codeExpiresAt = now + CODE_TTL_SECONDS;
    const isAdult = age >= 18;
    const cleanName = username.trim().replace(/\s+/g, " ");

    const db = await getDb();

    const existing = await db
      .select({ id: schema.identityRecords.id })
      .from(schema.identityRecords)
      .where(eq(schema.identityRecords.verifyCode, verifyCode))
      .limit(1);
    const finalCode = existing.length > 0 ? generateVerifyCode(7) : verifyCode;

    const row = {
      id,
      username: cleanName,
      usernameKey: normalizeUsername(cleanName),
      docType,
      dob,
      age,
      isAdult,
      docLast4: docLast4 ? docLast4.trim() : null,
      documentImage,
      faceImage,
      verifyCode: finalCode,
      codeExpiresAt,
      codeUsedAt: null,
      verifiedByPhoneAt: null,
      visitCount: 0,
      lastVisitAt: null,
      createdAt: now,
    };

    await db.insert(schema.identityRecords).values(row);

    return NextResponse.json({ ok: true, record: toPublicDTO(row) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/records failed", err);
    return NextResponse.json(
      { ok: false, error: "Could not save document record." },
      { status: 500 },
    );
  }
}
