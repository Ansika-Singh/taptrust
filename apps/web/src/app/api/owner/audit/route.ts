import { buildEventLogTree, merkleProof } from "@taptrust/core";
import { asc, desc } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { requireOwner } from "@/lib/api-utils";
import { getServerConfig } from "@/lib/env";

export async function GET(req: NextRequest) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;
  await ensureSeeded();

  const deviceFilter = req.nextUrl.searchParams.get("deviceId") || "";
  const resultFilter = req.nextUrl.searchParams.get("result") || "";

  const db = await getDb();
  const allEvents = await db.select().from(schema.events).orderBy(asc(schema.events.ts));
  const allBatches = await db.select().from(schema.batches).orderBy(desc(schema.batches.ts));
  const allDevices = await db.select().from(schema.devices);
  const ledger = await db.select().from(schema.chainLedger).orderBy(desc(schema.chainLedger.seq)).limit(25);

  // Build inclusion proofs for events that belong to a batch (for instant interactive verification)
  const eventsByBatch = new Map<string, typeof allEvents>();
  for (const e of allEvents) {
    if (e.batchId) {
      const list = eventsByBatch.get(e.batchId) ?? [];
      list.push(e);
      eventsByBatch.set(e.batchId, list);
    }
  }
  const proofMap: Record<string, { root: string; index: number; proof: ReturnType<typeof merkleProof> }> = {};
  for (const b of allBatches) {
    const bEvents = eventsByBatch.get(b.id) ?? [];
    if (bEvents.length === 0) continue;
    const tree = buildEventLogTree(bEvents.map((e) => e.hash));
    bEvents.forEach((evt, idx) => {
      proofMap[evt.id] = {
        root: tree.root,
        index: idx,
        proof: merkleProof(tree, idx),
      };
    });
  }

  let filteredEvents = [...allEvents].reverse();
  if (deviceFilter) filteredEvents = filteredEvents.filter((e) => e.deviceId === deviceFilter);
  if (resultFilter) filteredEvents = filteredEvents.filter((e) => e.result === resultFilter);

  const unanchoredByDevice: Record<string, number> = {};
  for (const e of allEvents) {
    if (!e.batchId) {
      unanchoredByDevice[e.deviceId] = (unanchoredByDevice[e.deviceId] ?? 0) + 1;
    }
  }

  return NextResponse.json({
    chainMode: getServerConfig().chainMode,
    devices: allDevices.map((d) => ({ id: d.id, name: d.name, type: d.type })),
    events: filteredEvents.slice(0, 150),
    batches: allBatches,
    proofs: proofMap,
    unanchoredByDevice,
    ledger,
  });
}
