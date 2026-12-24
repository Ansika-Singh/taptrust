import { eq } from "drizzle-orm";
import type { NextResponse } from "next/server";
import { getDb, schema } from "@/db";
import { jsonError, verifyDeviceRequestSignature } from "./api-utils";

export interface AuthenticatedDevice {
  id: string;
  name: string;
  type: "door" | "locker" | "charger" | "lab";
  pubkey: string;
  policyVersion: number;
  tariffJson: { unit: "minute" | "kwh"; ratePaise: number; minChargePaise: number } | null;
}

export async function authenticateDeviceRequest(
  req: Request,
  path: string,
  bodyText = "",
): Promise<{ ok: true; device: AuthenticatedDevice } | { ok: false; response: NextResponse }> {
  const deviceId = req.headers.get("x-tt-device")?.trim();
  const tsHeader = req.headers.get("x-tt-ts")?.trim() ?? null;
  const sigHeader = req.headers.get("x-tt-sig")?.trim() ?? null;

  if (!deviceId) {
    return {
      ok: false,
      response: jsonError("ERR_DEVICE_AUTH_MISSING", "Missing X-TT-Device header.", 401),
    };
  }

  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.devices)
    .where(eq(schema.devices.id, deviceId))
    .limit(1);
  const device = rows[0];
  if (!device || !device.pubkey) {
    return {
      ok: false,
      response: jsonError("ERR_DEVICE_UNPAIRED", "Device is unknown or not yet paired.", 401),
    };
  }

  const verified = verifyDeviceRequestSignature({
    method: req.method,
    path,
    tsHeader,
    sigHeader,
    body: bodyText,
    devicePubB64u: device.pubkey,
  });
  if (!verified.ok) {
    return { ok: false, response: jsonError(verified.code, verified.message, 401) };
  }

  return {
    ok: true,
    device: {
      id: device.id,
      name: device.name,
      type: device.type,
      pubkey: device.pubkey,
      policyVersion: device.policyVersion,
      tariffJson: device.tariffJson,
    },
  };
}
