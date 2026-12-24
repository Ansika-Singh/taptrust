import {
  buildRevocationRoot,
  signPolicyBundle,
  type PolicyBundlePayload,
  type RevocationSnapshot,
} from "@taptrust/core";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getChainAdapter } from "./chain";
import { getServerConfig } from "./env";
import { nowSec } from "./api-utils";

export async function getLatestRevocationSnapshot(): Promise<RevocationSnapshot> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.revocationSnapshots)
    .orderBy(desc(schema.revocationSnapshots.version))
    .limit(1);

  if (rows[0]) {
    return rows[0].payloadJson;
  }

  return {
    version: 1,
    issuedAt: nowSec(),
    revokedIds: [],
    root: buildRevocationRoot([]),
  };
}

export async function publishNewRevocationSnapshot(): Promise<{
  snapshot: RevocationSnapshot;
  txId: string;
  chainMode: "simulated" | "onchain";
}> {
  const db = await getDb();
  const allRevs = await db.select({ id: schema.revocations.id }).from(schema.revocations);
  const revokedIds = [...new Set(allRevs.map((r) => r.id))].sort();
  const root = buildRevocationRoot(revokedIds);

  const latest = await db
    .select({ version: schema.revocationSnapshots.version })
    .from(schema.revocationSnapshots)
    .orderBy(desc(schema.revocationSnapshots.version))
    .limit(1);

  const nextVersion = (latest[0]?.version ?? 0) + 1;
  const ts = nowSec();
  const snapshot: RevocationSnapshot = {
    version: nextVersion,
    issuedAt: ts,
    revokedIds,
    root,
  };

  await db.insert(schema.revocationSnapshots).values({
    version: nextVersion,
    root,
    payloadJson: snapshot,
    ts,
  });

  const adapter = getChainAdapter();
  const anchored = await adapter.publishRevocationRoot({
    scope: "global",
    version: nextVersion,
    rootHex: root,
  });

  return { snapshot, txId: anchored.txId, chainMode: anchored.chainMode };
}

export async function buildSignedDevicePolicyBundle(deviceId: string): Promise<{
  envelope: string;
  payload: PolicyBundlePayload;
  etag: string;
} | null> {
  const db = await getDb();
  const rows = await db.select().from(schema.devices).where(eq(schema.devices.id, deviceId)).limit(1);
  const device = rows[0];
  if (!device) return null;

  const cfg = getServerConfig();
  const revocation = await getLatestRevocationSnapshot();
  const ts = nowSec();

  const payload: PolicyBundlePayload = {
    v: 1,
    deviceId: device.id,
    version: device.policyVersion,
    issuedAt: ts,
    offlineMaxAgeSec: 86400,
    trustedIssuers: [
      { kid: cfg.issuer.kid, pub: cfg.issuer.publicKeyB64u, role: "identity" },
      { kid: cfg.ownerIssuer.kid, pub: cfg.ownerIssuer.publicKeyB64u, role: "grant" },
    ],
    rules: device.policyJson,
    tariff: device.tariffJson ?? null,
    revocation,
  };

  const envelope = signPolicyBundle(payload, cfg.policy.privateKey);
  const etag = `W/"${device.id}-p${device.policyVersion}-r${revocation.version}"`;
  return { envelope, payload, etag };
}
