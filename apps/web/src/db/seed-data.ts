import {
  GENESIS_PREV_HASH,
  buildEventLogTree,
  buildRevocationRoot,
  canonicalize,
  createEvent,
  derivePseudonym,
  sha256Hex,
  type DeviceEvent,
  type PolicyRules,
  type Tariff,
  type VerifyReason,
} from "@taptrust/core";
import { eq } from "drizzle-orm";
import { getDb, schema } from "./index";

export interface SeedDeviceDef {
  id: string;
  name: string;
  type: "door" | "locker" | "charger" | "lab";
  pairingCode: string;
  policy: PolicyRules;
  tariff: Tariff | null;
}

export const SEED_DEVICES: SeedDeviceDef[] = [
  {
    id: "dev_hostel_gate",
    name: "Hostel Gate A",
    type: "door",
    pairingCode: "GATEA001",
    policy: {
      required: [{ claim: "ageOver18", eq: true }],
      needGrant: { group: "hostel-a" },
      timeWindow: { from: "00:00", to: "23:59", tz: "Asia/Kolkata" },
      requireLiveCheck: false,
      relayPulseMs: 3000,
    },
    tariff: null,
  },
  {
    id: "dev_locker_07",
    name: "Smart Locker 07",
    type: "locker",
    pairingCode: "LOCKR007",
    policy: {
      required: [{ claim: "ageOver18", eq: true }],
      needGrant: null,
      timeWindow: null,
      requireLiveCheck: false,
      relayPulseMs: 2500,
    },
    tariff: {
      unit: "minute",
      ratePaise: 200, // ₹2/min
      minChargePaise: 500, // ₹5 minimum
    },
  },
  {
    id: "dev_ev_02",
    name: "EV Charger 02",
    type: "charger",
    pairingCode: "EVCHG002",
    policy: {
      required: [{ claim: "ageOver18", eq: true }],
      needGrant: { group: "lab-b" },
      timeWindow: null,
      requireLiveCheck: false,
      relayPulseMs: 2000,
    },
    tariff: {
      unit: "kwh",
      ratePaise: 1200, // ₹12/kWh
      minChargePaise: 2000, // ₹20 minimum
    },
  },
  {
    id: "dev_lab_kit",
    name: "Makerspace Lab Kit",
    type: "lab",
    pairingCode: "LABKT001",
    policy: {
      required: [{ claim: "ageOver21", eq: true }],
      needGrant: { group: "lab-b" },
      timeWindow: { from: "08:00", to: "21:00", tz: "Asia/Kolkata" },
      requireLiveCheck: false,
      relayPulseMs: 3000,
    },
    tariff: null,
  },
];

export async function runSeed(options?: { silent?: boolean }): Promise<{
  devicesSeeded: number;
  eventsSeeded: number;
  batchesSeeded: number;
  pairingCodes: Record<string, string>;
}> {
  const db = await getDb();
  const now = Math.floor(Date.now() / 1000);
  const log = (msg: string) => {
    if (!options?.silent) console.log(msg);
  };

  let devicesSeeded = 0;
  const pairingCodes: Record<string, string> = {};

  for (const def of SEED_DEVICES) {
    const existing = await db
      .select({ id: schema.devices.id })
      .from(schema.devices)
      .where(eq(schema.devices.id, def.id))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(schema.devices).values({
        id: def.id,
        name: def.name,
        type: def.type,
        ownerId: "owner_dreamers",
        pubkey: null,
        status: "unpaired",
        policyJson: def.policy,
        policyVersion: 1,
        tariffJson: def.tariff,
        simulated: true,
        lastSeen: now - 120,
        fwVersion: "sim-1.0.0",
        createdAt: now - 86400 * 7,
      });
      devicesSeeded++;
    }

    // Ensure pairing code exists (valid for 30 days for demo convenience)
    const existingPair = await db
      .select({ code: schema.pairings.code })
      .from(schema.pairings)
      .where(eq(schema.pairings.code, def.pairingCode))
      .limit(1);
    if (existingPair.length === 0) {
      await db.insert(schema.pairings).values({
        code: def.pairingCode,
        deviceId: def.id,
        expiresAt: now + 86400 * 30,
        usedAt: null,
      });
    }
    pairingCodes[def.id] = def.pairingCode;
  }

  // Ensure initial revocation snapshot v1 exists
  const existingSnap = await db
    .select({ version: schema.revocationSnapshots.version })
    .from(schema.revocationSnapshots)
    .where(eq(schema.revocationSnapshots.version, 1))
    .limit(1);

  if (existingSnap.length === 0) {
    const root = buildRevocationRoot([]);
    await db.insert(schema.revocationSnapshots).values({
      version: 1,
      root,
      payloadJson: {
        version: 1,
        issuedAt: now - 3600,
        revokedIds: [],
        root,
      },
      ts: now - 3600,
    });
  }

  // Seed default demo invite tokens (reusable for quick demos)
  for (const inv of [
    { token: "INV-HOSTEL-DEMO", group: "hostel-a", deviceIds: ["dev_hostel_gate"], kind: "member" as const, maxUses: 50 },
    { token: "INV-LAB-DEMO", group: "lab-b", deviceIds: ["dev_ev_02", "dev_lab_kit"], kind: "member" as const, maxUses: 50 },
  ]) {
    const found = await db
      .select({ token: schema.invites.token })
      .from(schema.invites)
      .where(eq(schema.invites.token, inv.token))
      .limit(1);
    if (found.length === 0) {
      await db.insert(schema.invites).values({
        token: inv.token,
        group: inv.group,
        deviceIds: inv.deviceIds,
        kind: inv.kind,
        maxUses: inv.maxUses,
        uses: 0,
        grantTtlSec: 86400 * 30,
        expiresAt: now + 86400 * 30,
        createdAt: now,
      });
    }
  }

  // Seed ~60 historical events and 2 anchored batches (idempotent check)
  const existingEvents = await db.select({ id: schema.events.id }).from(schema.events).limit(1);
  let eventsSeeded = 0;
  let batchesSeeded = 0;

  if (existingEvents.length === 0) {
    const startBase = now - 86400 * 5;
    let prevHashGate = GENESIS_PREV_HASH;
    let prevHashLocker = GENESIS_PREV_HASH;
    const gateEvents: DeviceEvent[] = [];
    const lockerEvents: DeviceEvent[] = [];

    const pseudoPool = [
      derivePseudonym("synthetic-holder-aarav", "dev_hostel_gate"),
      derivePseudonym("synthetic-holder-meera", "dev_hostel_gate"),
      derivePseudonym("synthetic-holder-kabir", "dev_hostel_gate"),
      derivePseudonym("synthetic-holder-member4", "dev_hostel_gate"),
      derivePseudonym("synthetic-holder-member5", "dev_hostel_gate"),
    ];

    const reasonsPool: { result: "GRANTED" | "DENIED"; reason: VerifyReason }[] = [
      { result: "GRANTED", reason: "OK" },
      { result: "GRANTED", reason: "OK" },
      { result: "GRANTED", reason: "OK" },
      { result: "GRANTED", reason: "OK" },
      { result: "DENIED", reason: "ERR_CLAIM_FAIL" },
      { result: "DENIED", reason: "ERR_GRANT_MISSING" },
      { result: "DENIED", reason: "ERR_REVOKED" },
    ];

    // 36 historical events for Hostel Gate A (batch 1 anchored = first 30, 6 unanchored)
    for (let i = 0; i < 36; i++) {
      const outcome = reasonsPool[i % reasonsPool.length]!;
      const evt = createEvent({
        id: `evt_seed_gate_${String(i + 1).padStart(3, "0")}`,
        deviceId: "dev_hostel_gate",
        ts: startBase + i * 3600,
        type: "ACCESS",
        result: outcome.result,
        reason: outcome.reason,
        pseudonym: pseudoPool[i % pseudoPool.length]!,
        prevHash: prevHashGate,
      });
      prevHashGate = evt.hash;
      gateEvents.push(evt);
    }

    // 24 historical events for Smart Locker 07 (batch 2 anchored = first 20, 4 unanchored)
    for (let i = 0; i < 24; i++) {
      const isStart = i % 2 === 0;
      const evt = createEvent({
        id: `evt_seed_lock_${String(i + 1).padStart(3, "0")}`,
        deviceId: "dev_locker_07",
        ts: startBase + 7200 + i * 5400,
        type: isStart ? "SESSION_START" : "SESSION_END",
        result: isStart ? "GRANTED" : "INFO",
        reason: "OK",
        pseudonym: derivePseudonym(`synthetic-locker-user-${i % 4}`, "dev_locker_07"),
        sessionId: `sess_seed_${Math.floor(i / 2) + 1}`,
        prevHash: prevHashLocker,
      });
      prevHashLocker = evt.hash;
      lockerEvents.push(evt);
    }

    // Anchor Batch 1 (first 30 gate events)
    const b1Slice = gateEvents.slice(0, 30);
    const b1Root = buildEventLogTree(b1Slice.map((e) => e.hash)).root;
    const b1Payload = {
      deviceId: "dev_hostel_gate",
      root: b1Root,
      count: b1Slice.length,
      fromTs: b1Slice[0]!.ts,
      toTs: b1Slice[b1Slice.length - 1]!.ts,
    };
    const b1Hash = sha256Hex(canonicalize({ kind: "anchor_log", payload: b1Payload, prevHash: GENESIS_PREV_HASH, ts: now - 7200 }));
    const b1TxId = `sim_${b1Hash.slice(0, 24)}`;

    await db.insert(schema.batches).values({
      id: "batch_seed_gate_01",
      deviceId: "dev_hostel_gate",
      root: b1Root,
      count: b1Slice.length,
      fromTs: b1Slice[0]!.ts,
      toTs: b1Slice[b1Slice.length - 1]!.ts,
      txId: b1TxId,
      chainMode: "simulated",
      ts: now - 7200,
    });
    await db.insert(schema.chainLedger).values({
      kind: "anchor_log",
      payloadJson: b1Payload,
      prevHash: GENESIS_PREV_HASH,
      hash: b1Hash,
      txId: b1TxId,
      ts: now - 7200,
    });
    batchesSeeded++;

    // Anchor Batch 2 (first 20 locker events)
    const b2Slice = lockerEvents.slice(0, 20);
    const b2Root = buildEventLogTree(b2Slice.map((e) => e.hash)).root;
    const b2Payload = {
      deviceId: "dev_locker_07",
      root: b2Root,
      count: b2Slice.length,
      fromTs: b2Slice[0]!.ts,
      toTs: b2Slice[b2Slice.length - 1]!.ts,
    };
    const b2Hash = sha256Hex(canonicalize({ kind: "anchor_log", payload: b2Payload, prevHash: b1Hash, ts: now - 3600 }));
    const b2TxId = `sim_${b2Hash.slice(0, 24)}`;

    await db.insert(schema.batches).values({
      id: "batch_seed_lock_01",
      deviceId: "dev_locker_07",
      root: b2Root,
      count: b2Slice.length,
      fromTs: b2Slice[0]!.ts,
      toTs: b2Slice[b2Slice.length - 1]!.ts,
      txId: b2TxId,
      chainMode: "simulated",
      ts: now - 3600,
    });
    await db.insert(schema.chainLedger).values({
      kind: "anchor_log",
      payloadJson: b2Payload,
      prevHash: b1Hash,
      hash: b2Hash,
      txId: b2TxId,
      ts: now - 3600,
    });
    batchesSeeded++;

    for (let i = 0; i < gateEvents.length; i++) {
      const e = gateEvents[i]!;
      await db.insert(schema.events).values({
        id: e.id,
        deviceId: e.deviceId,
        ts: e.ts,
        type: e.type,
        result: e.result,
        reason: e.reason,
        pseudonym: e.pseudonym,
        sessionId: e.sessionId,
        prevHash: e.prevHash,
        hash: e.hash,
        batchId: i < 30 ? "batch_seed_gate_01" : null,
      });
      eventsSeeded++;
    }

    for (let i = 0; i < lockerEvents.length; i++) {
      const e = lockerEvents[i]!;
      await db.insert(schema.events).values({
        id: e.id,
        deviceId: e.deviceId,
        ts: e.ts,
        type: e.type,
        result: e.result,
        reason: e.reason,
        pseudonym: e.pseudonym,
        sessionId: e.sessionId,
        prevHash: e.prevHash,
        hash: e.hash,
        batchId: i < 20 ? "batch_seed_lock_01" : null,
      });
      eventsSeeded++;
    }

    // Seed 3 historical paid locker/charger sessions for revenue dashboard
    for (let i = 1; i <= 3; i++) {
      const sId = `sess_seed_${i}`;
      const isEv = i === 3;
      const units = isEv ? 8.5 : 10 + i * 5;
      const amountPaise = isEv ? 10200 : units * 200;
      await db.insert(schema.sessions).values({
        id: sId,
        deviceId: isEv ? "dev_ev_02" : "dev_locker_07",
        pseudonym: derivePseudonym(`synthetic-payer-${i}`, isEv ? "dev_ev_02" : "dev_locker_07"),
        startTs: startBase + i * 18000,
        endTs: startBase + i * 18000 + 1800,
        unit: isEv ? "kwh" : "minute",
        units: String(units),
        amountPaise,
        status: "closed",
        receiptJson: null,
        paymentRef: `mock_seed_pay_${i}`,
      });
      await db.insert(schema.payments).values({
        id: `pay_seed_${i}`,
        sessionId: sId,
        provider: "mock",
        intentId: `mock_seed_int_${i}`,
        status: "paid",
        amountPaise,
        ts: startBase + i * 18000 + 1860,
      });
    }
  }

  log("Seed complete:");
  log(`  Devices added: ${devicesSeeded}`);
  log(`  Events added:  ${eventsSeeded}`);
  log(`  Batches added: ${batchesSeeded}`);
  log("  Seeded pairing codes:");
  for (const [id, code] of Object.entries(pairingCodes)) {
    log(`    ${id}: ${code}`);
  }
  log("  Seeded invite tokens: INV-HOSTEL-DEMO (hostel-a), INV-LAB-DEMO (lab-b)");

  return { devicesSeeded, eventsSeeded, batchesSeeded, pairingCodes };
}
