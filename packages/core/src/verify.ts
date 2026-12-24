import { hashDisclosure, parseDisclosure } from "./credentials.js";
import { parseEnvelope, verifyEnvelopeSignature } from "./crypto.js";
import type {
  ChallengeState,
  CredentialPayload,
  GrantCredentialPayload,
  IdentityCredentialPayload,
  NonceStore,
  PassPayload,
  PolicyBundlePayload,
  TimeWindowRule,
  VerifyReason,
  VerifyResult,
} from "./types.js";

const CLOCK_SKEW_SEC = 5;

export class InMemoryNonceStore implements NonceStore {
  private used = new Set<string>();
  has(nonce: string): boolean {
    return this.used.has(nonce);
  }
  add(nonce: string): void {
    this.used.add(nonce);
  }
}

function fail(reason: VerifyReason): VerifyResult {
  return { ok: false, reason, disclosed: {}, credIds: [] };
}

function parseMinutes(hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function isWithinTimeWindow(nowSec: number, window: TimeWindowRule): boolean {
  const fromMin = parseMinutes(window.from);
  const toMin = parseMinutes(window.to);
  if (fromMin === null || toMin === null) return false;

  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: window.tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(new Date(nowSec * 1000));
  const hourStr = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minStr = parts.find((p) => p.type === "minute")?.value ?? "00";
  const hour = Number(hourStr) % 24;
  const min = Number(minStr);
  const current = hour * 60 + min;

  if (fromMin <= toMin) {
    return current >= fromMin && current <= toMin;
  }
  // Overnight window (e.g., 22:00 to 06:00)
  return current >= fromMin || current <= toMin;
}

export interface VerifyPassInput {
  passEnvelope: string;
  challengeState: ChallengeState;
  policyBundle: PolicyBundlePayload;
  nowSec: number;
  nonceStore: NonceStore;
  allowStalePolicy?: boolean;
}

/**
 * Pure verification algorithm matching PART D7 exactly (first failure wins).
 */
export function verifyPass(input: VerifyPassInput): VerifyResult {
  const { passEnvelope, challengeState, policyBundle, nowSec, nonceStore } = input;

  // 1. Parse envelope & verify pass signature with holder key -> ERR_SIG_PASS
  let pass: PassPayload;
  try {
    const parsed = parseEnvelope<PassPayload>(passEnvelope, "ttp1");
    if (
      parsed.payload.v !== 1 ||
      typeof parsed.payload.holder !== "string" ||
      typeof parsed.payload.aud !== "string" ||
      typeof parsed.payload.nonce !== "string" ||
      typeof parsed.payload.iat !== "number" ||
      typeof parsed.payload.exp !== "number" ||
      !Array.isArray(parsed.payload.creds) ||
      !Array.isArray(parsed.payload.disclosures)
    ) {
      return fail("ERR_SIG_PASS");
    }
    if (!verifyEnvelopeSignature(parsed, "taptrust.pass", parsed.payload.holder)) {
      return fail("ERR_SIG_PASS");
    }
    pass = parsed.payload;
  } catch {
    return fail("ERR_SIG_PASS");
  }

  // 2. Audience, nonce, replay, expiration
  if (pass.aud !== challengeState.deviceId || pass.aud !== policyBundle.deviceId) {
    return fail("ERR_AUD");
  }
  if (pass.nonce !== challengeState.nonce) {
    return fail("ERR_NONCE");
  }
  if (challengeState.used || nonceStore.has(pass.nonce)) {
    return fail("ERR_REPLAY");
  }
  if (
    pass.iat > pass.exp ||
    nowSec < pass.iat - CLOCK_SKEW_SEC ||
    nowSec > pass.exp + CLOCK_SKEW_SEC
  ) {
    return fail("ERR_EXPIRED");
  }

  // 3. Policy and revocation freshness
  if (!input.allowStalePolicy) {
    const policyAge = nowSec - policyBundle.issuedAt;
    const revAge = nowSec - policyBundle.revocation.issuedAt;
    if (
      policyAge > policyBundle.offlineMaxAgeSec ||
      revAge > policyBundle.offlineMaxAgeSec ||
      policyBundle.issuedAt > nowSec + CLOCK_SKEW_SEC ||
      policyBundle.revocation.issuedAt > nowSec + CLOCK_SKEW_SEC
    ) {
      return fail("ERR_STALE_POLICY");
    }
  }

  const revokedSet = new Set(policyBundle.revocation.revokedIds);
  const issuersByKid = new Map(policyBundle.trustedIssuers.map((i) => [i.kid, i]));

  const identityCreds: IdentityCredentialPayload[] = [];
  const grantCreds: GrantCredentialPayload[] = [];
  const credIds: string[] = [];

  // 4. Verify each credential
  for (const credEnvelope of pass.creds) {
    let parsed;
    try {
      parsed = parseEnvelope<CredentialPayload>(credEnvelope, "ttc1");
    } catch {
      return fail("ERR_CRED_SIG");
    }

    const cred = parsed.payload;
    if (!cred || cred.v !== 1 || typeof cred.iss !== "string" || typeof cred.sub !== "string") {
      return fail("ERR_CRED_SIG");
    }

    const expectedRole =
      cred.typ === "taptrust.identity"
        ? "identity"
        : cred.typ === "taptrust.grant"
          ? "grant"
          : null;
    if (!expectedRole) {
      return fail("ERR_CRED_SIG");
    }

    const issuer = issuersByKid.get(cred.iss);
    if (!issuer || issuer.role !== expectedRole) {
      return fail("ERR_ISSUER_UNTRUSTED");
    }

    if (!verifyEnvelopeSignature(parsed, cred.typ, issuer.pub)) {
      return fail("ERR_CRED_SIG");
    }

    if (cred.sub !== pass.holder) {
      return fail("ERR_HOLDER_MISMATCH");
    }

    const nbf = cred.typ === "taptrust.grant" ? cred.nbf : cred.iat;
    if (nowSec < nbf - CLOCK_SKEW_SEC || nowSec > cred.exp + CLOCK_SKEW_SEC) {
      return fail("ERR_CRED_EXPIRED");
    }

    if (revokedSet.has(cred.id)) {
      return fail("ERR_REVOKED");
    }

    credIds.push(cred.id);
    if (cred.typ === "taptrust.identity") {
      identityCreds.push(cred);
    } else {
      grantCreds.push(cred);
    }
  }

  // 5. Selective disclosures & required claims
  const validDigests = new Set<string>();
  for (const idCred of identityCreds) {
    for (const d of idCred.sd) {
      validDigests.add(d);
    }
  }

  const disclosed: Record<string, unknown> = {};
  for (const discStr of pass.disclosures) {
    let name: string;
    let value: string | number | boolean;
    try {
      const tuple = parseDisclosure(discStr);
      name = tuple[1];
      value = tuple[2];
    } catch {
      return fail("ERR_CLAIM_INVALID");
    }
    const digest = hashDisclosure(discStr);
    if (!validDigests.has(digest)) {
      return fail("ERR_CLAIM_INVALID");
    }
    disclosed[name] = value;
  }

  for (const req of policyBundle.rules.required) {
    if (!(req.claim in disclosed)) {
      return fail("ERR_CLAIM_MISSING");
    }
    if (disclosed[req.claim] !== req.eq) {
      return fail("ERR_CLAIM_FAIL");
    }
  }

  // 6. Grant requirement
  if (policyBundle.rules.needGrant) {
    const requiredGroup = policyBundle.rules.needGrant.group;
    const matchingGroupGrants = grantCreds.filter((g) => g.group === requiredGroup);
    if (matchingGroupGrants.length === 0) {
      return fail("ERR_GRANT_MISSING");
    }
    const deviceAllowed = matchingGroupGrants.some(
      (g) => g.deviceIds.length === 0 || g.deviceIds.includes(policyBundle.deviceId),
    );
    if (!deviceAllowed) {
      return fail("ERR_GRANT_SCOPE");
    }
  }

  // 7. Time window
  if (policyBundle.rules.timeWindow) {
    if (!isWithinTimeWindow(nowSec, policyBundle.rules.timeWindow)) {
      return fail("ERR_TIME_WINDOW");
    }
  }

  // 8. Success — mark nonce as used
  nonceStore.add(pass.nonce);
  return { ok: true, reason: "OK", disclosed, credIds };
}
