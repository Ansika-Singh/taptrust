import { desc } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { requireOwner } from "@/lib/api-utils";

export async function GET(req: NextRequest) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;
  await ensureSeeded();

  const db = await getDb();
  const credentials = await db
    .select()
    .from(schema.issuedCredentials)
    .orderBy(desc(schema.issuedCredentials.iat));
  return NextResponse.json({ credentials });
}
