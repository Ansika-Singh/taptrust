import { canonicalize, parseEnvelope, sha256Hex, signEnvelope, verifyEnvelopeSignature } from "./crypto.js";
import type { DeviceEvent, EventBatchPayload, EventResult, EventType, VerifyReason } from "./types.js";

export const GENESIS_PREV_HASH = "0".repeat(64);

export function computeEventHash(event: Omit<DeviceEvent, "hash">): string {
  return sha256Hex(canonicalize(event));
}

export function createEvent(params: {
  id: string;
  deviceId: string;
  ts?: number;
  type: EventType;
  result: EventResult;
  reason: VerifyReason | string;
  pseudonym: string;
  sessionId?: string | null;
  prevHash: string;
}): DeviceEvent {
  const base: Omit<DeviceEvent, "hash"> = {
    id: params.id,
    deviceId: params.deviceId,
    ts: params.ts ?? Math.floor(Date.now() / 1000),
    type: params.type,
    result: params.result,
    reason: params.reason,
    pseudonym: params.pseudonym,
    sessionId: params.sessionId ?? null,
    prevHash: params.prevHash,
  };
  return {
    ...base,
    hash: computeEventHash(base),
  };
}

export function verifyEventChain(
  events: DeviceEvent[],
  expectedPrevHash?: string,
): { ok: boolean; error?: string; failedIndex?: number } {
  let prev = expectedPrevHash ?? (events[0]?.prevHash ?? GENESIS_PREV_HASH);

  for (let i = 0; i < events.length; i++) {
    const evt = events[i]!;
    if (evt.prevHash !== prev) {
      return {
        ok: false,
        error: `Hash chain break at index ${i}: expected prevHash ${prev}, got ${evt.prevHash}`,
        failedIndex: i,
      };
    }
    const { hash, ...rest } = evt;
    const expectedHash = computeEventHash(rest);
    if (hash !== expectedHash) {
      return {
        ok: false,
        error: `Tampered event hash at index ${i}: expected ${expectedHash}, got ${hash}`,
        failedIndex: i,
      };
    }
    prev = hash;
  }

  return { ok: true };
}

export function signEventBatch(
  deviceId: string,
  events: DeviceEvent[],
  devicePrivateKey: string | Uint8Array,
  ts = Math.floor(Date.now() / 1000),
): { envelope: string; payload: EventBatchPayload } {
  const payload: EventBatchPayload = {
    v: 1,
    deviceId,
    ts,
    events,
  };
  const envelope = signEnvelope("tte1", "taptrust.events", payload, devicePrivateKey);
  return { envelope, payload };
}

export function verifyEventBatch(
  envelope: string,
  devicePublicKey: string | Uint8Array,
  expectedPrevHash?: string,
): { ok: boolean; payload?: EventBatchPayload; error?: string } {
  try {
    const parsed = parseEnvelope<EventBatchPayload>(envelope, "tte1");
    if (!verifyEnvelopeSignature(parsed, "taptrust.events", devicePublicKey)) {
      return { ok: false, error: "Invalid event batch signature" };
    }
    if (parsed.payload.v !== 1 || !Array.isArray(parsed.payload.events)) {
      return { ok: false, error: "Malformed event batch payload" };
    }
    for (const evt of parsed.payload.events) {
      if (evt.deviceId !== parsed.payload.deviceId) {
        return { ok: false, error: "Event deviceId mismatch in batch" };
      }
    }
    const chainCheck = verifyEventChain(parsed.payload.events, expectedPrevHash);
    if (!chainCheck.ok) {
      return { ok: false, error: chainCheck.error };
    }
    return { ok: true, payload: parsed.payload };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Malformed event batch" };
  }
}
