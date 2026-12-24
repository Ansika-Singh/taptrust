import {
  buildRevocationRoot,
  createChallenge,
  createPass,
  issueGrantCredential,
  issueIdentityCredential,
  keyPairFromPrivate,
  makeDisclosure,
  selectDisclosuresForClaims,
  signEnvelope,
  parseEnvelope,
  bytesToHex,
  sha256,
  utf8ToBytes,
} from "../src/index.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function seedKey(label: string) {
  return keyPairFromPrivate(sha256(utf8ToBytes(`taptrust-test-vector:${label}`)));
}

const issuer = seedKey("issuer");
const ownerIssuer = seedKey("owner-issuer");
const rogueIssuer = seedKey("rogue-issuer");
const holder = seedKey("holder-aarav");
const otherHolder = seedKey("holder-other");
const device = seedKey("device-hostel-gate");

// Fixed timestamp: 2026-06-15T06:30:00Z = 12:00:00 Asia/Kolkata
const NOW = 1781505000;
const DEVICE_ID = "dev_hostel_gate";
const NONCE = "dGVzdC1ub25jZS0xMjM0NQ";

const idCred = issueIdentityCredential({
  id: "cred-id-aarav-001",
  issuerPrivateKey: issuer.privateKey,
  issuerPublicKey: issuer.publicKey,
  holderPub: holder.publicKeyB64u,
  claims: {
    ageOver18: true,
    ageOver21: true,
    residentState: "Karnataka",
    residentCity: "Bengaluru",
    displayName: "Aarav Rao",
    idLast4: "0000",
  },
  assurance: "sample",
  iat: NOW - 3600,
  exp: NOW + 30 * 86400,
  salts: {
    ageOver18: "c2FsdC1hZ2UxOC0wMDAwMQ",
    ageOver21: "c2FsdC1hZ2UyMS0wMDAwMg",
    residentState: "c2FsdC1zdGF0ZS0wMDAwMw",
    residentCity: "c2FsdC1jaXR5LS0wMDAwNA",
    displayName: "c2FsdC1uYW1lLS0wMDAwNQ",
    idLast4: "c2FsdC1sYXN0NC0wMDAwNg",
  },
});

const minorCred = issueIdentityCredential({
  id: "cred-id-meera-001",
  issuerPrivateKey: issuer.privateKey,
  issuerPublicKey: issuer.publicKey,
  holderPub: holder.publicKeyB64u,
  claims: {
    ageOver18: false,
    ageOver21: false,
    displayName: "Meera Nair",
    idLast4: "0000",
  },
  assurance: "sample",
  iat: NOW - 3600,
  exp: NOW + 30 * 86400,
  salts: {
    ageOver18: "c2FsdC1tZWVyYS0xODAwMQ",
    ageOver21: "c2FsdC1tZWVyYS0yMTAwMg",
    displayName: "c2FsdC1tZWVyYS1uYW1lMw",
    idLast4: "c2FsdC1tZWVyYS1sYXN0NA",
  },
});

const grantCred = issueGrantCredential({
  id: "cred-grant-hostel-001",
  issuerPrivateKey: ownerIssuer.privateKey,
  issuerPublicKey: ownerIssuer.publicKey,
  holderPub: holder.publicKeyB64u,
  group: "hostel-a",
  deviceIds: [DEVICE_ID],
  nbf: NOW - 3600,
  exp: NOW + 86400,
});

const wrongScopeGrant = issueGrantCredential({
  id: "cred-grant-other-dev",
  issuerPrivateKey: ownerIssuer.privateKey,
  issuerPublicKey: ownerIssuer.publicKey,
  holderPub: holder.publicKeyB64u,
  group: "hostel-a",
  deviceIds: ["dev_other_gate"],
  nbf: NOW - 3600,
  exp: NOW + 86400,
});

const rogueCred = issueIdentityCredential({
  id: "cred-id-rogue-001",
  issuerPrivateKey: rogueIssuer.privateKey,
  issuerPublicKey: rogueIssuer.publicKey,
  holderPub: holder.publicKeyB64u,
  claims: { ageOver18: true },
  assurance: "sample",
  iat: NOW - 3600,
  exp: NOW + 86400,
  salts: { ageOver18: "c2FsdC1yb2d1ZS0wMDAwMQ" },
});

const otherHolderCred = issueIdentityCredential({
  id: "cred-id-other-holder",
  issuerPrivateKey: issuer.privateKey,
  issuerPublicKey: issuer.publicKey,
  holderPub: otherHolder.publicKeyB64u,
  claims: { ageOver18: true },
  assurance: "sample",
  iat: NOW - 3600,
  exp: NOW + 86400,
  salts: { ageOver18: "c2FsdC1vdGhlci0wMDAwMQ" },
});

const expiredCred = issueIdentityCredential({
  id: "cred-id-expired-001",
  issuerPrivateKey: issuer.privateKey,
  issuerPublicKey: issuer.publicKey,
  holderPub: holder.publicKeyB64u,
  claims: { ageOver18: true },
  assurance: "sample",
  iat: NOW - 10000,
  exp: NOW - 100,
  salts: { ageOver18: "c2FsdC1leHBpcmVkLTAwMDE" },
});

const basePolicy = {
  v: 1 as const,
  deviceId: DEVICE_ID,
  version: 7,
  issuedAt: NOW - 60,
  offlineMaxAgeSec: 86400,
  trustedIssuers: [
    { kid: issuer.kid, pub: issuer.publicKeyB64u, role: "identity" as const },
    { kid: ownerIssuer.kid, pub: ownerIssuer.publicKeyB64u, role: "grant" as const },
  ],
  rules: {
    required: [{ claim: "ageOver18", eq: true }],
    needGrant: { group: "hostel-a" },
    timeWindow: { from: "06:00", to: "23:30", tz: "Asia/Kolkata" },
    requireLiveCheck: false,
    relayPulseMs: 3000,
  },
  tariff: null,
  revocation: {
    version: 1,
    issuedAt: NOW - 60,
    revokedIds: [] as string[],
    root: buildRevocationRoot([]),
  },
};

const discAge18True = selectDisclosuresForClaims(idCred.disclosures, [
  { claim: "ageOver18", eq: true },
]);
const discAge18False = selectDisclosuresForClaims(minorCred.disclosures, [
  { claim: "ageOver18", eq: true },
]);

function makePass(overrides: Partial<Parameters<typeof createPass>[0]> = {}) {
  return createPass({
    holderPrivateKey: holder.privateKey,
    holderPublicKey: holder.publicKeyB64u,
    aud: DEVICE_ID,
    nonce: NONCE,
    creds: [idCred.envelope, grantCred.envelope],
    disclosures: discAge18True,
    iat: NOW - 5,
    ttlSec: 30,
    ...overrides,
  }).envelope;
}

const validPass = makePass();
const tamperedPassParts = validPass.split(".");
const tamperedSig = tamperedPassParts[2]!.slice(0, -1) + (tamperedPassParts[2]!.endsWith("A") ? "B" : "A");
const tamperedPass = `${tamperedPassParts[0]}.${tamperedPassParts[1]}.${tamperedSig}`;

const tamperedCredParts = idCred.envelope.split(".");
const tamperedCredSig =
  tamperedCredParts[2]!.slice(0, -1) + (tamperedCredParts[2]!.endsWith("A") ? "B" : "A");
const tamperedCred = `${tamperedCredParts[0]}.${tamperedCredParts[1]}.${tamperedCredSig}`;

const forgedDisclosure = makeDisclosure("ageOver18", true, "Zm9yZ2VkLXNhbHQtMDAwMDE");

const vectors = {
  meta: {
    version: 1,
    description: "Shared TapTrust verification test vectors (PART D7)",
    deviceId: DEVICE_ID,
    devicePub: device.publicKeyB64u,
    issuerKid: issuer.kid,
    issuerPub: issuer.publicKeyB64u,
    ownerIssuerKid: ownerIssuer.kid,
    ownerIssuerPub: ownerIssuer.publicKeyB64u,
    holderPub: holder.publicKeyB64u,
    nowSec: NOW,
    sampleChallenge: createChallenge({
      deviceId: DEVICE_ID,
      devicePrivateKey: device.privateKey,
      policyVersion: 7,
      required: basePolicy.rules.required,
      needGrant: basePolicy.rules.needGrant,
      tariff: null,
      nonce: NONCE,
      iat: NOW - 10,
      ttlSec: 60,
    }).envelope,
    samplePassHashHex: bytesToHex(sha256(utf8ToBytes(validPass))),
  },
  cases: [
    {
      name: "valid_pass_granted",
      passEnvelope: validPass,
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: true,
      expectedReason: "OK",
      expectedDisclosed: { ageOver18: true },
    },
    {
      name: "err_sig_pass_tampered",
      passEnvelope: tamperedPass,
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_SIG_PASS",
    },
    {
      name: "err_aud_mismatch",
      passEnvelope: makePass({ aud: "dev_wrong" }),
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_AUD",
    },
    {
      name: "err_nonce_mismatch",
      passEnvelope: makePass({ nonce: "d3Jvbmctbm9uY2UtMDAwMDE" }),
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_NONCE",
    },
    {
      name: "err_replay_used_nonce",
      passEnvelope: validPass,
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: true },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_REPLAY",
    },
    {
      name: "err_expired_pass",
      passEnvelope: makePass({ iat: NOW - 100, ttlSec: 30 }),
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_EXPIRED",
    },
    {
      name: "err_stale_policy",
      passEnvelope: validPass,
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: { ...basePolicy, issuedAt: NOW - 90000 },
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_STALE_POLICY",
    },
    {
      name: "err_issuer_untrusted",
      passEnvelope: makePass({ creds: [rogueCred.envelope, grantCred.envelope] }),
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_ISSUER_UNTRUSTED",
    },
    {
      name: "err_cred_sig_tampered",
      passEnvelope: makePass({ creds: [tamperedCred, grantCred.envelope] }),
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_CRED_SIG",
    },
    {
      name: "err_holder_mismatch",
      passEnvelope: makePass({ creds: [otherHolderCred.envelope, grantCred.envelope] }),
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_HOLDER_MISMATCH",
    },
    {
      name: "err_cred_expired",
      passEnvelope: makePass({ creds: [expiredCred.envelope, grantCred.envelope] }),
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_CRED_EXPIRED",
    },
    {
      name: "err_revoked_grant",
      passEnvelope: validPass,
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: {
        ...basePolicy,
        revocation: {
          version: 2,
          issuedAt: NOW - 30,
          revokedIds: [grantCred.payload.id],
          root: buildRevocationRoot([grantCred.payload.id]),
        },
      },
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_REVOKED",
    },
    {
      name: "err_claim_invalid_forged_disclosure",
      passEnvelope: makePass({ disclosures: [forgedDisclosure] }),
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_CLAIM_INVALID",
    },
    {
      name: "err_claim_missing",
      passEnvelope: makePass({ disclosures: [] }),
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_CLAIM_MISSING",
    },
    {
      name: "err_claim_fail_minor",
      passEnvelope: makePass({
        creds: [minorCred.envelope, grantCred.envelope],
        disclosures: discAge18False,
      }),
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_CLAIM_FAIL",
    },
    {
      name: "err_grant_missing",
      passEnvelope: makePass({ creds: [idCred.envelope] }),
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_GRANT_MISSING",
    },
    {
      name: "err_grant_scope",
      passEnvelope: makePass({ creds: [idCred.envelope, wrongScopeGrant.envelope] }),
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: basePolicy,
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_GRANT_SCOPE",
    },
    {
      name: "err_time_window_outside",
      passEnvelope: validPass,
      challengeState: { nonce: NONCE, deviceId: DEVICE_ID, used: false },
      policyBundle: {
        ...basePolicy,
        rules: {
          ...basePolicy.rules,
          // NOW = 12:00 Asia/Kolkata; outside 00:00-05:00 window
          timeWindow: { from: "00:00", to: "05:00", tz: "Asia/Kolkata" },
        },
      },
      nowSec: NOW,
      expectedOk: false,
      expectedReason: "ERR_TIME_WINDOW",
    },
  ],
};

// Sanity check signed with non-canonicalized parse works
void signEnvelope;
void parseEnvelope;

const outPath = path.resolve(__dirname, "../test-vectors/verify-vectors.json");
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(vectors, null, 2) + "\n");
console.log(`Wrote ${vectors.cases.length} shared test vectors to ${outPath}`);
