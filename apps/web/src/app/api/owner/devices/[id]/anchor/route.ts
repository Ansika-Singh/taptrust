import { buildEventLogTree } from "@taptrust/core";
import * as crypto from "node:crypto";
import { and, asc, eq, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec, requireOwner } from "@/lib/api-utils";
import { getChainAdapter } from "@/lib/chain";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;
  await ensureSeeded();

  const { id } = await context.params;
  const db = await getDb();
  const unanchored = await db
    .select()
    .from(schema.events)
    .where(and(eq(schema.events.deviceId, id), isNull(schema.events.batchId)))
    .orderBy(asc(schema.events.ts));

  if (unanchored.length === 0) {
    return jsonError("ERR_NO_EVENTS", "No unanchored events for this device.", 400);
  }

  const tree = buildEventLogTree(unanchored.map((e) => e.hash));
  const fromTs = unanchored[0]!.ts;
  const toTs = unanchored[unanchored.length - 1]!.ts;
  const batchId = `batch_${id.replace(/^dev_/, "")}_${crypto.randomBytes(4).toString("hex")}`;

  const adapter = getChainAdapter();
  const anchored = await adapter.anchorLogRoot({
    deviceId: id,
    rootHex: tree.root,
    count: unanchored.length,
    fromTs,
    toTs,
  });

  const ts = nowSec();
  await db.insert(schema.batches).values({
    id: batchId,
    deviceId: id,
    root: tree.root,
    count: unanchored.length,
    fromTs,
    toTs,
    txId: anchored.txId,
    chainMode: anchored.chainMode,
    ts,
  });

  for (const evt of unanchored) {
    await db
      .update(schema.events)
      .set({ batchId })
      .where(eq(schema.events.id, evt.id));
  }

  return NextResponse.json({
    ok: true,
    batch: {
      id: batchId,
      deviceId: id,
      root: tree.root,
      count: unanchored.length,
      fromTs,
      toTs,
      txId: anchored.txId,
      chainMode: anchored.chainMode,
      ts,
    },
  });
}
