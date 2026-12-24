import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError } from "@/lib/api-utils";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  await ensureSeeded();
  const { id } = await context.params;
  const db = await getDb();
  const rows = await db
    .select({
      id: schema.devices.id,
      name: schema.devices.name,
      type: schema.devices.type,
      pubkey: schema.devices.pubkey,
      policyVersion: schema.devices.policyVersion,
      status: schema.devices.status,
      simulated: schema.devices.simulated,
      tariffJson: schema.devices.tariffJson,
    })
    .from(schema.devices)
    .where(eq(schema.devices.id, id))
    .limit(1);

  const device = rows[0];
  if (!device) {
    return jsonError("ERR_DEVICE_NOT_FOUND", "Device not found.", 404);
  }
  return NextResponse.json({
    id: device.id,
    name: device.name,
    type: device.type,
    pubkey: device.pubkey,
    policyVersion: device.policyVersion,
    status: device.status,
    simulated: device.simulated,
    tariff: device.tariffJson,
  });
}
