import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { ensureSeeded } from "@/db/ensure-seeded";
import { jsonError, nowSec } from "@/lib/api-utils";
import { authenticateDeviceRequest } from "@/lib/device-auth";
import { buildSignedDevicePolicyBundle } from "@/lib/policy";

export async function GET(req: Request) {
  await ensureSeeded();
  const auth = await authenticateDeviceRequest(req, "/api/device/policy", "");
  if (!auth.ok) return auth.response;

  const bundle = await buildSignedDevicePolicyBundle(auth.device.id);
  if (!bundle) {
    return jsonError("ERR_DEVICE_NOT_FOUND", "Device not found.", 404);
  }

  const db = await getDb();
  await db
    .update(schema.devices)
    .set({ lastSeen: nowSec(), status: "online" })
    .where(eq(schema.devices.id, auth.device.id));

  const ifNoneMatch = req.headers.get("if-none-match");
  if (ifNoneMatch && ifNoneMatch === bundle.etag) {
    return new NextResponse(null, { status: 304, headers: { ETag: bundle.etag } });
  }

  return NextResponse.json(
    {
      policyBundle: bundle.envelope,
      policyPayload: bundle.payload,
      etag: bundle.etag,
    },
    { headers: { ETag: bundle.etag } },
  );
}
