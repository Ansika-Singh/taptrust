export type EnvelopePrefix = "ttc1" | "ttp1" | "ttpol1" | "ttr1" | "ttch1" | "tte1";

export type VerifyReason =
  | "OK"
  | "ERR_SIG_PASS"
  | "ERR_AUD"
  | "ERR_NONCE"
  | "ERR_REPLAY"
  | "ERR_EXPIRED"
  | "ERR_STALE_POLICY"
  | "ERR_ISSUER_UNTRUSTED"
  | "ERR_CRED_SIG"
  | "ERR_HOLDER_MISMATCH"
  | "ERR_CRED_EXPIRED"
  | "ERR_REVOKED"
  | "ERR_CLAIM_INVALID"
  | "ERR_CLAIM_MISSING"
  | "ERR_CLAIM_FAIL"
  | "ERR_GRANT_MISSING"
  | "ERR_GRANT_SCOPE"
  | "ERR_TIME_WINDOW";

export const REASON_MESSAGES: Record<VerifyReason, string> = {
  OK: "Access granted. All required claims and permissions verified.",
  ERR_SIG_PASS: "Pass signature is invalid or malformed.",
  ERR_AUD: "This pass was not created for this reader.",
  ERR_NONCE: "Challenge nonce does not match an active request.",
  ERR_REPLAY: "This pass has already been used (replay blocked).",
  ERR_EXPIRED: "This pass has expired. Please tap again.",
  ERR_STALE_POLICY: "Reader policy or revocation list is out of date.",
  ERR_ISSUER_UNTRUSTED: "Credential was issued by an untrusted issuer.",
  ERR_CRED_SIG: "Credential signature is invalid or corrupted.",
  ERR_HOLDER_MISMATCH: "Credential does not belong to the presenting wallet.",
  ERR_CRED_EXPIRED: "Credential is expired or not yet valid.",
  ERR_REVOKED: "This credential or access grant has been revoked.",
  ERR_CLAIM_INVALID: "A disclosed claim does not match the signed credential.",
  ERR_CLAIM_MISSING: "A required identity claim was not disclosed.",
  ERR_CLAIM_FAIL: "You do not meet the required policy condition.",
  ERR_GRANT_MISSING: "No valid access grant found for this group.",
  ERR_GRANT_SCOPE: "Your access grant does not cover this device.",
  ERR_TIME_WINDOW: "Access is outside the permitted time window.",
};

export interface ClaimRequirement {
  claim: string;
  eq: string | number | boolean;
}

export interface NeedGrantRule {
  group: string;
}

export interface TimeWindowRule {
  from: string; // "HH:MM"
  to: string; // "HH:MM"
  tz: string; // IANA timezone, e.g. "Asia/Kolkata"
}

export interface Tariff {
  unit: "minute" | "kwh";
  ratePaise: number;
  minChargePaise: number;
}

export interface TrustedIssuer {
  kid: string;
  pub: string; // base64url Ed25519 public key
  role: "identity" | "grant";
}

export interface RevocationSnapshot {
  version: number;
  issuedAt: number;
  revokedIds: string[];
  root: string; // hex Merkle root
}

export interface IdentityCredentialPayload {
  v: 1;
  typ: "taptrust.identity";
  id: string;
  iss: string;
  sub: string;
  iat: number;
  exp: number;
  assurance: "sample" | "uidai";
  sd_alg: "sha256";
  sd: string[];
}

export interface GrantCredentialPayload {
  v: 1;
  typ: "taptrust.grant";
  id: string;
  iss: string;
  sub: string;
  group: string;
  deviceIds: string[];
  nbf: number;
  exp: number;
}

export type CredentialPayload = IdentityCredentialPayload | GrantCredentialPayload;

export type DisclosureTuple = [string, string, string | number | boolean];

export interface ChallengePayload {
  v: 1;
  deviceId: string;
  nonce: string;
  iat: number;
  exp: number;
  policyVersion: number;
  required: ClaimRequirement[];
  needGrant: NeedGrantRule | null;
  tariff: Tariff | null;
}

export interface PassPayload {
  v: 1;
  aud: string;
  nonce: string;
  iat: number;
  exp: number;
  holder: string;
  creds: string[];
  disclosures: string[];
}

export interface PolicyRules {
  required: ClaimRequirement[];
  needGrant: NeedGrantRule | null;
  timeWindow: TimeWindowRule | null;
  requireLiveCheck: boolean;
  relayPulseMs: number;
}

export interface PolicyBundlePayload {
  v: 1;
  deviceId: string;
  version: number;
  issuedAt: number;
  offlineMaxAgeSec: number;
  trustedIssuers: TrustedIssuer[];
  rules: PolicyRules;
  tariff: Tariff | null;
  revocation: RevocationSnapshot;
}

export interface ReceiptPayload {
  v: 1;
  typ: "taptrust.receipt";
  sessionId: string;
  deviceId: string;
  pseudonym: string;
  start: number;
  end: number;
  units: number;
  unit: "minute" | "kwh";
  amountPaise: number;
  currency: "INR";
  provider: string;
  paymentRef: string;
}

export type EventType =
  | "ACCESS"
  | "SESSION_START"
  | "SESSION_END"
  | "COMMAND"
  | "POLICY"
  | "HEARTBEAT_FAULT";

export type EventResult = "GRANTED" | "DENIED" | "INFO";

export interface DeviceEvent {
  id: string;
  deviceId: string;
  ts: number;
  type: EventType;
  result: EventResult;
  reason: VerifyReason | string;
  pseudonym: string;
  sessionId: string | null;
  prevHash: string;
  hash: string;
}

export interface EventBatchPayload {
  v: 1;
  deviceId: string;
  ts: number;
  events: DeviceEvent[];
}

export interface ChallengeState {
  nonce: string;
  deviceId: string;
  used?: boolean;
}

export interface NonceStore {
  has(nonce: string): boolean;
  add(nonce: string): void;
}

export interface VerifyResult {
  ok: boolean;
  reason: VerifyReason;
  disclosed: Record<string, unknown>;
  credIds: string[];
}
