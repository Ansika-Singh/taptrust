import {
  base64UrlToBytes,
  bytesToBase64Url,
  bytesToUtf8,
  canonicalize,
  computeKid,
  parseEnvelope,
  randomBase64Url,
  sha256,
  signEnvelope,
  utf8ToBytes,
  verifyEnvelopeSignature,
} from "./crypto.js";
import type {
  ChallengePayload,
  ClaimRequirement,
  DisclosureTuple,
  GrantCredentialPayload,
  IdentityCredentialPayload,
  NeedGrantRule,
  PassPayload,
  PolicyBundlePayload,
  ReceiptPayload,
  Tariff,
} from "./types.js";

export const THIRTY_DAYS_SEC = 30 * 24 * 60 * 60;

export function makeDisclosure(
  name: string,
  value: string | number | boolean,
  salt = randomBase64Url(16),
): string {
  const tuple: DisclosureTuple = [salt, name, value];
  return bytesToBase64Url(utf8ToBytes(canonicalize(tuple)));
}

export function parseDisclosure(disclosureStr: string): DisclosureTuple {
  const bytes = base64UrlToBytes(disclosureStr);
  const parsed = JSON.parse(bytesToUtf8(bytes)) as unknown;
  if (
    !Array.isArray(parsed) ||
    parsed.length !== 3 ||
    typeof parsed[0] !== "string" ||
    typeof parsed[1] !== "string" ||
    (typeof parsed[2] !== "string" &&
      typeof parsed[2] !== "number" &&
      typeof parsed[2] !== "boolean")
  ) {
    throw new Error("Invalid disclosure format");
  }
  return [parsed[0], parsed[1], parsed[2]];
}

export function hashDisclosure(disclosureStr: string): string {
  return bytesToBase64Url(sha256(utf8ToBytes(disclosureStr)));
}

export interface IssuedIdentityCredential {
  envelope: string;
  payload: IdentityCredentialPayload;
  disclosures: string[];
}

export function issueIdentityCredential(params: {
  id: string;
  issuerPrivateKey: string | Uint8Array;
  issuerPublicKey: string | Uint8Array;
  holderPub: string;
  claims: Record<string, string | number | boolean>;
  assurance: "sample" | "uidai";
  iat?: number;
  exp?: number;
  salts?: Record<string, string>;
}): IssuedIdentityCredential {
  const iat = params.iat ?? Math.floor(Date.now() / 1000);
  const exp = params.exp ?? iat + THIRTY_DAYS_SEC;
  const disclosures: string[] = [];
  const digests: string[] = [];

  for (const [name, value] of Object.entries(params.claims)) {
    const disc = makeDisclosure(name, value, params.salts?.[name]);
    disclosures.push(disc);
    digests.push(hashDisclosure(disc));
  }
  digests.sort();

  const payload: IdentityCredentialPayload = {
    v: 1,
    typ: "taptrust.identity",
    id: params.id,
    iss: computeKid(params.issuerPublicKey),
    sub: params.holderPub,
    iat,
    exp,
    assurance: params.assurance,
    sd_alg: "sha256",
    sd: digests,
  };

  const envelope = signEnvelope("ttc1", "taptrust.identity", payload, params.issuerPrivateKey);
  return { envelope, payload, disclosures };
}

export interface IssuedGrantCredential {
  envelope: string;
  payload: GrantCredentialPayload;
}

export function issueGrantCredential(params: {
  id: string;
  issuerPrivateKey: string | Uint8Array;
  issuerPublicKey: string | Uint8Array;
  holderPub: string;
  group: string;
  deviceIds?: string[];
  nbf?: number;
  exp: number;
}): IssuedGrantCredential {
  const nbf = params.nbf ?? Math.floor(Date.now() / 1000);
  const payload: GrantCredentialPayload = {
    v: 1,
    typ: "taptrust.grant",
    id: params.id,
    iss: computeKid(params.issuerPublicKey),
    sub: params.holderPub,
    group: params.group,
    deviceIds: params.deviceIds ?? [],
    nbf,
    exp: params.exp,
  };
  const envelope = signEnvelope("ttc1", "taptrust.grant", payload, params.issuerPrivateKey);
  return { envelope, payload };
}

export function createChallenge(params: {
  deviceId: string;
  devicePrivateKey: string | Uint8Array;
  policyVersion: number;
  required: ClaimRequirement[];
  needGrant: NeedGrantRule | null;
  tariff: Tariff | null;
  nonce?: string;
  iat?: number;
  ttlSec?: number;
}): { envelope: string; payload: ChallengePayload } {
  const iat = params.iat ?? Math.floor(Date.now() / 1000);
  const payload: ChallengePayload = {
    v: 1,
    deviceId: params.deviceId,
    nonce: params.nonce ?? randomBase64Url(16),
    iat,
    exp: iat + (params.ttlSec ?? 60),
    policyVersion: params.policyVersion,
    required: params.required,
    needGrant: params.needGrant,
    tariff: params.tariff,
  };
  const envelope = signEnvelope("ttch1", "taptrust.challenge", payload, params.devicePrivateKey);
  return { envelope, payload };
}

export function verifyChallenge(
  envelope: string,
  devicePublicKey: string | Uint8Array,
  nowSec = Math.floor(Date.now() / 1000),
): { ok: boolean; payload?: ChallengePayload; error?: string } {
  try {
    const parsed = parseEnvelope<ChallengePayload>(envelope, "ttch1");
    if (!verifyEnvelopeSignature(parsed, "taptrust.challenge", devicePublicKey)) {
      return { ok: false, error: "Invalid device challenge signature" };
    }
    if (parsed.payload.v !== 1) {
      return { ok: false, error: "Unsupported challenge version" };
    }
    if (nowSec < parsed.payload.iat - 5 || nowSec > parsed.payload.exp + 5) {
      return { ok: false, error: "Device challenge has expired" };
    }
    return { ok: true, payload: parsed.payload };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Malformed challenge" };
  }
}

export function selectDisclosuresForClaims(
  availableDisclosures: string[],
  requiredClaims: ClaimRequirement[],
): string[] {
  const needed = new Set(requiredClaims.map((r) => r.claim));
  const selected: string[] = [];
  for (const d of availableDisclosures) {
    try {
      const [, name] = parseDisclosure(d);
      if (needed.has(name)) {
        selected.push(d);
        needed.delete(name);
      }
    } catch {
      // skip invalid disclosure
    }
  }
  return selected;
}

export function createPass(params: {
  holderPrivateKey: string | Uint8Array;
  holderPublicKey: string;
  aud: string;
  nonce: string;
  creds: string[];
  disclosures: string[];
  iat?: number;
  ttlSec?: number;
}): { envelope: string; payload: PassPayload } {
  const iat = params.iat ?? Math.floor(Date.now() / 1000);
  const payload: PassPayload = {
    v: 1,
    aud: params.aud,
    nonce: params.nonce,
    iat,
    exp: iat + (params.ttlSec ?? 30),
    holder: params.holderPublicKey,
    creds: params.creds,
    disclosures: params.disclosures,
  };
  const envelope = signEnvelope("ttp1", "taptrust.pass", payload, params.holderPrivateKey);
  return { envelope, payload };
}

export function signPolicyBundle(
  payload: PolicyBundlePayload,
  policyPrivateKey: string | Uint8Array,
): string {
  return signEnvelope("ttpol1", "taptrust.policy", payload, policyPrivateKey);
}

export function verifyPolicyBundle(
  envelope: string,
  policyPublicKey: string | Uint8Array,
): { ok: boolean; payload?: PolicyBundlePayload; error?: string } {
  try {
    const parsed = parseEnvelope<PolicyBundlePayload>(envelope, "ttpol1");
    if (!verifyEnvelopeSignature(parsed, "taptrust.policy", policyPublicKey)) {
      return { ok: false, error: "Invalid policy bundle signature" };
    }
    return { ok: true, payload: parsed.payload };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Malformed policy bundle" };
  }
}

export function signReceipt(
  payload: ReceiptPayload,
  policyPrivateKey: string | Uint8Array,
): string {
  return signEnvelope("ttr1", "taptrust.receipt", payload, policyPrivateKey);
}

export function verifyReceipt(
  envelope: string,
  policyPublicKey: string | Uint8Array,
): { ok: boolean; payload?: ReceiptPayload; error?: string } {
  try {
    const parsed = parseEnvelope<ReceiptPayload>(envelope, "ttr1");
    if (!verifyEnvelopeSignature(parsed, "taptrust.receipt", policyPublicKey)) {
      return { ok: false, error: "Invalid receipt signature" };
    }
    return { ok: true, payload: parsed.payload };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Malformed receipt" };
  }
}
