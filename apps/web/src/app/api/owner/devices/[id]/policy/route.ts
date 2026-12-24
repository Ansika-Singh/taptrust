import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { jsonError, parseJsonBody, requireOwner } from "@/lib/api-utils";

const policySchema = z.object({
  rules: z.object({
    required: z.array(
      z.object({
        claim: z.string().min(1),
        eq: z.union([z.string(), z.number(), z.boolean()]),
      }),
    ),
    needGrant: z.object({ group: z.string().min(1) }).nullable(),
    timeWindow: z
      .object({
        from: z.string().regex(/^\d{2}:\d{2}$/),
        to: z.string().regex(/^\d{2}:\d{2}$/),
        tz: z.string().min(1),
      })
      .nullable(),
    requireLiveCheck: z.boolean().default(false),
    relayPulseMs: z.number().int().min(500).max(30000).default(3000),
  }),
  tariff: z
    .object({
      unit: z.enum(["minute", "kwh"]),
      ratePaise: z.number().int().positive(),
      minChargePaise: z.number().int().nonnegative(),
    })
    .nullable()
    .optional(),
});

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authErr = requireOwner(req);
  if (authErr) return authErr;

  const { id } = await context.params;
  const parsed = await parseJsonBody(req, policySchema);
  if (!parsed.ok) return parsed.response;

  const db = await getDb();
  const rows = await db.select().from(schema.devices).where(eq(schema.devices.id, id)).limit(1);
  const device = rows[0];
  if (!device) {
    return jsonError("ERR_DEVICE_NOT_FOUND", "Device not found.", 404);
  }

  const nextVersion = device.policyVersion + 1;
  await db
    .update(schema.devices)
    .set({
      policyJson: parsed.data.rules,
      policyVersion: nextVersion,
      ...(parsed.data.tariff !== undefined ? { tariffJson: parsed.data.tariff } : {}),
    })
    .where(eq(schema.devices.id, id));

  return NextResponse.json({
    ok: true,
    deviceId: id,
    policyVersion: nextVersion,
    rules: parsed.data.rules,
    tariff: parsed.data.tariff !== undefined ? parsed.data.tariff : device.tariffJson,
  });
}
