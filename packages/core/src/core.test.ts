import { describe, expect, it } from "vitest";
import vectors from "../test-vectors/verify-vectors.json" with { type: "json" };
import {
  GENESIS_PREV_HASH,
  InMemoryNonceStore,
  REASON_MESSAGES,
  base64UrlToBytes,
  buildEventLogTree,
  buildRevocationRoot,
  buildTree,
  bytesToBase64Url,
  bytesToHex,
  bytesToUtf8,
  canonicalize,
  computeEventHash,
  computeKid,
  constantTimeEqual,
  createChallenge,
  createEvent,
  createPass,
  derivePseudonym,
  domainSeparatedBytes,
  generateKeyPair,
  hashDisclosure,
  hashLeaf,
  hashNode,
  hexToBytes,
  isWithinTimeWindow,
  issueGrantCredential,
  issueIdentityCredential,
  keyPairFromPrivate,
  makeDisclosure,
  merkleProof,
  merkleRoot,
  parseDisclosure,
  parseEnvelope,
  randomBase64Url,
  randomBytes,
  selectDisclosuresForClaims,
  sha256,
  sha256Hex,
  signBytes,
  signEnvelope,
  signEventBatch,
  signPolicyBundle,
  signReceipt,
  utf8ToBytes,
  verifyBytes,
  verifyChallenge,
  verifyEnvelopeSignature,
  verifyEventBatch,
  verifyEventChain,
  verifyPass,
  verifyPolicyBundle,
  verifyProof,
  verifyReceipt,
} from "./index.js";
import type { ChallengeState, PolicyBundlePayload, VerifyReason } from "./types.js";

describe("crypto & encoding", () => {
  it("roundtrips utf8 bytes", () => {
    const text = "TapTrust नमस्ते ಕನ್ನಡ 🔐";
    expect(bytesToUtf8(utf8ToBytes(text))).toBe(text);
  });

  it("roundtrips hex strings", () => {
    const raw = new Uint8Array([0, 1, 15, 16, 127, 255]);
    expect(bytesToHex(raw)).toBe("00010f107fff");
    expect(hexToBytes("00010f107fff")).toEqual(raw);
    expect(hexToBytes("ABCDEF")).toEqual(new Uint8Array([0xab, 0xcd, 0xef]));
  });

  it("rejects invalid hex strings", () => {
    expect(() => hexToBytes("abc")).toThrow();
    expect(() => hexToBytes("zz")).toThrow();
  });

  it("roundtrips base64url without padding", () => {
    for (const len of [0, 1, 2, 3, 16, 32, 65]) {
      const bytes = randomBytes(len);
      const b64u = bytesToBase64Url(bytes);
      expect(b64u).not.toMatch(/[+/=]/);
      expect(base64UrlToBytes(b64u)).toEqual(bytes);
    }
  });

  it("rejects invalid base64url", () => {
    expect(() => base64UrlToBytes("abc+def")).toThrow();
    expect(() => base64UrlToBytes("abc=")).toThrow();
  });

  it("generates random base64url values of expected length", () => {
    const a = randomBase64Url(16);
    const b = randomBase64Url(16);
    expect(a).not.toBe(b);
    expect(base64UrlToBytes(a).length).toBe(16);
  });

  it("computes deterministic sha256 and sha256Hex", () => {
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(bytesToHex(sha256(utf8ToBytes("hello")))).toBe(sha256Hex("hello"));
  });

  it("canonicalizes objects identically regardless of key order", () => {
    expect(canonicalize({ b: 2, a: 1, c: { z: true, y: false } })).toBe(
      canonicalize({ c: { y: false, z: true }, a: 1, b: 2 }),
    );
  });

  it("throws when canonicalize receives undefined", () => {
    expect(() => canonicalize(undefined)).toThrow();
  });

  it("computes stable 16-hex-char kid from public key", () => {
    const kp = generateKeyPair();
    expect(kp.kid).toMatch(/^[0-9a-f]{16}$/);
    expect(computeKid(kp.publicKeyB64u)).toBe(kp.kid);
    expect(computeKid(kp.publicKey)).toBe(kp.kid);
  });

  it("derives keypair from base64url private key seed", () => {
    const kp1 = generateKeyPair();
    const kp2 = keyPairFromPrivate(kp1.privateKeyB64u);
    expect(kp2.publicKeyB64u).toBe(kp1.publicKeyB64u);
    expect(kp2.kid).toBe(kp1.kid);
  });

  it("rejects wrong-length private key seed", () => {
    expect(() => keyPairFromPrivate(new Uint8Array(16))).toThrow();
  });

  it("signs and verifies raw bytes with domain separation", () => {
    const kp = generateKeyPair();
    const msg = domainSeparatedBytes("taptrust.test", utf8ToBytes('{"a":1}'));
    const sig = signBytes(msg, kp.privateKey);
    expect(verifyBytes(sig, msg, kp.publicKey)).toBe(true);
    const wrongDomain = domainSeparatedBytes("taptrust.other", utf8ToBytes('{"a":1}'));
    expect(verifyBytes(sig, wrongDomain, kp.publicKey)).toBe(false);
    expect(verifyBytes(new Uint8Array(10), msg, kp.publicKey)).toBe(false);
  });

  it("performs constant-time equality checks", () => {
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(constantTimeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3]))).toBe(false);
  });

  it("derives unlinkable per-device pseudonyms", () => {
    const kp = generateKeyPair();
    const p1 = derivePseudonym(kp.publicKeyB64u, "dev_1");
    const p2 = derivePseudonym(kp.publicKeyB64u, "dev_2");
    expect(p1).not.toBe(p2);
    expect(base64UrlToBytes(p1).length).toBe(16);
  });
});

describe("envelopes", () => {
  it("signs and verifies envelopes for valid payloads", () => {
    const kp = generateKeyPair();
    const env = signEnvelope("ttc1", "taptrust.test", { b: 2, a: 1 }, kp.privateKey);
    expect(env.startsWith("ttc1.")).toBe(true);
    const parsed = parseEnvelope<{ a: number; b: number }>(env, "ttc1");
    expect(verifyEnvelopeSignature(parsed, "taptrust.test", kp.publicKeyB64u)).toBe(true);
    expect(verifyEnvelopeSignature(parsed, "taptrust.wrong", kp.publicKeyB64u)).toBe(false);
  });

  it("rejects malformed envelopes and wrong prefixes", () => {
    const kp = generateKeyPair();
    const env = signEnvelope("ttc1", "taptrust.test", { a: 1 }, kp.privateKey);
    expect(() => parseEnvelope("bad")).toThrow();
    expect(() => parseEnvelope("bad.a.b")).toThrow();
    expect(() => parseEnvelope(env, "ttp1")).toThrow();
    expect(() => parseEnvelope("ttc1.e30.c2hvcnQ")).toThrow();
  });

  it("rejects non-canonical payload bytes in signature verification", () => {
    const kp = generateKeyPair();
    const nonCanon = utf8ToBytes('{"b":2,"a":1}');
    const sig = signBytes(domainSeparatedBytes("taptrust.test", nonCanon), kp.privateKey);
    const env = `ttc1.${bytesToBase64Url(nonCanon)}.${bytesToBase64Url(sig)}`;
    const parsed = parseEnvelope<{ a: number; b: number }>(env, "ttc1");
    expect(verifyEnvelopeSignature(parsed, "taptrust.test", kp.publicKey)).toBe(false);
  });
});

describe("disclosures, credentials, challenges, policies, receipts", () => {
  it("creates, parses, and hashes selective disclosures", () => {
    const d = makeDisclosure("ageOver18", true, "fixed-salt");
    expect(parseDisclosure(d)).toEqual(["fixed-salt", "ageOver18", true]);
    expect(hashDisclosure(d)).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(hashDisclosure(makeDisclosure("ageOver18", true, "other-salt"))).not.toBe(
      hashDisclosure(d),
    );
  });

  it("rejects malformed disclosures", () => {
    expect(() => parseDisclosure(bytesToBase64Url(utf8ToBytes("[]")))).toThrow();
    expect(() => parseDisclosure(bytesToBase64Url(utf8ToBytes("[1,2,3]")))).toThrow();
    expect(() => parseDisclosure(bytesToBase64Url(utf8ToBytes('["s","k",{}]')))).toThrow();
  });

  it("issues identity credentials with sorted sd digests and 30-day exp", () => {
    const issuer = generateKeyPair();
    const holder = generateKeyPair();
    const issued = issueIdentityCredential({
      id: "id-1",
      issuerPrivateKey: issuer.privateKey,
      issuerPublicKey: issuer.publicKey,
      holderPub: holder.publicKeyB64u,
      claims: { ageOver18: true, displayName: "Aarav Rao", idLast4: "0000" },
      assurance: "sample",
      iat: 1700000000,
    });
    expect(issued.payload.exp).toBe(1700000000 + 30 * 86400);
    expect(issued.payload.sd).toEqual([...issued.payload.sd].sort());
    expect(issued.disclosures.length).toBe(3);
  });

  it("selects only required disclosures", () => {
    const issuer = generateKeyPair();
    const holder = generateKeyPair();
    const issued = issueIdentityCredential({
      id: "id-2",
      issuerPrivateKey: issuer.privateKey,
      issuerPublicKey: issuer.publicKey,
      holderPub: holder.publicKeyB64u,
      claims: { ageOver18: true, ageOver21: true, displayName: "Aarav Rao" },
      assurance: "sample",
    });
    const selected = selectDisclosuresForClaims(
      [...issued.disclosures, "invalid-disc"],
      [{ claim: "ageOver18", eq: true }],
    );
    expect(selected.length).toBe(1);
    expect(parseDisclosure(selected[0]!)[1]).toBe("ageOver18");
  });

  it("issues and verifies device challenges", () => {
    const dev = generateKeyPair();
    const ch = createChallenge({
      deviceId: "dev_1",
      devicePrivateKey: dev.privateKey,
      policyVersion: 3,
      required: [{ claim: "ageOver18", eq: true }],
      needGrant: null,
      tariff: null,
      iat: 1700000000,
    });
    expect(verifyChallenge(ch.envelope, dev.publicKeyB64u, 1700000010).ok).toBe(true);
    expect(verifyChallenge(ch.envelope, dev.publicKeyB64u, 1700000100).ok).toBe(false);
    expect(verifyChallenge(ch.envelope, generateKeyPair().publicKeyB64u, 1700000010).ok).toBe(
      false,
    );
    expect(verifyChallenge("bad", dev.publicKeyB64u, 1700000010).ok).toBe(false);
  });

  it("signs and verifies policy bundles", () => {
    const policyKey = generateKeyPair();
    const payload: PolicyBundlePayload = {
      v: 1,
      deviceId: "dev_1",
      version: 1,
      issuedAt: 1700000000,
      offlineMaxAgeSec: 86400,
      trustedIssuers: [],
      rules: { required: [], needGrant: null, timeWindow: null, requireLiveCheck: false, relayPulseMs: 3000 },
      tariff: null,
      revocation: { version: 1, issuedAt: 1700000000, revokedIds: [], root: "0".repeat(64) },
    };
    const env = signPolicyBundle(payload, policyKey.privateKey);
    expect(verifyPolicyBundle(env, policyKey.publicKeyB64u).ok).toBe(true);
    expect(verifyPolicyBundle(env, generateKeyPair().publicKeyB64u).ok).toBe(false);
    expect(verifyPolicyBundle("bad", policyKey.publicKeyB64u).ok).toBe(false);
  });

  it("signs and verifies receipts", () => {
    const policyKey = generateKeyPair();
    const env = signReceipt(
      {
        v: 1,
        typ: "taptrust.receipt",
        sessionId: "sess_1",
        deviceId: "dev_locker_07",
        pseudonym: "pseudo123",
        start: 1700000000,
        end: 1700000180,
        units: 3,
        unit: "minute",
        amountPaise: 600,
        currency: "INR",
        provider: "mock",
        paymentRef: "mock_ref_1",
      },
      policyKey.privateKey,
    );
    expect(verifyReceipt(env, policyKey.publicKeyB64u).ok).toBe(true);
    expect(verifyReceipt(env, generateKeyPair().publicKeyB64u).ok).toBe(false);
    expect(verifyReceipt("bad", policyKey.publicKeyB64u).ok).toBe(false);
  });

  it("exposes plain-language messages for every verify reason", () => {
    const reasons: VerifyReason[] = [
      "OK",
      "ERR_SIG_PASS",
      "ERR_AUD",
      "ERR_NONCE",
      "ERR_REPLAY",
      "ERR_EXPIRED",
      "ERR_STALE_POLICY",
      "ERR_ISSUER_UNTRUSTED",
      "ERR_CRED_SIG",
      "ERR_HOLDER_MISMATCH",
      "ERR_CRED_EXPIRED",
      "ERR_REVOKED",
      "ERR_CLAIM_INVALID",
      "ERR_CLAIM_MISSING",
      "ERR_CLAIM_FAIL",
      "ERR_GRANT_MISSING",
      "ERR_GRANT_SCOPE",
      "ERR_TIME_WINDOW",
    ];
    for (const r of reasons) {
      expect(REASON_MESSAGES[r].length).toBeGreaterThan(10);
    }
  });
});

describe("shared test vectors (verifyPass)", () => {
  for (const tc of vectors.cases) {
    it(`vector: ${tc.name}`, () => {
      const store = new InMemoryNonceStore();
      const res = verifyPass({
        passEnvelope: tc.passEnvelope,
        challengeState: tc.challengeState as ChallengeState,
        policyBundle: tc.policyBundle as PolicyBundlePayload,
        nowSec: tc.nowSec,
        nonceStore: store,
      });
      expect(res.ok).toBe(tc.expectedOk);
      expect(res.reason).toBe(tc.expectedReason);
      if (tc.expectedOk && "expectedDisclosed" in tc) {
        expect(res.disclosed).toEqual(tc.expectedDisclosed);
      }
    });
  }

  it("marks nonce used in nonceStore and blocks immediate replay", () => {
    const valid = vectors.cases[0]!;
    const store = new InMemoryNonceStore();
    const first = verifyPass({
      passEnvelope: valid.passEnvelope,
      challengeState: valid.challengeState as ChallengeState,
      policyBundle: valid.policyBundle as PolicyBundlePayload,
      nowSec: valid.nowSec,
      nonceStore: store,
    });
    expect(first.ok).toBe(true);
    const second = verifyPass({
      passEnvelope: valid.passEnvelope,
      challengeState: valid.challengeState as ChallengeState,
      policyBundle: valid.policyBundle as PolicyBundlePayload,
      nowSec: valid.nowSec,
      nonceStore: store,
    });
    expect(second.ok).toBe(false);
    expect(second.reason).toBe("ERR_REPLAY");
  });

  it("handles group-wide grants (empty deviceIds)", () => {
    const issuer = generateKeyPair();
    const owner = generateKeyPair();
    const holder = generateKeyPair();
    const now = 1781505000;
    const id = issueIdentityCredential({
      id: "id-gw",
      issuerPrivateKey: issuer.privateKey,
      issuerPublicKey: issuer.publicKey,
      holderPub: holder.publicKeyB64u,
      claims: { ageOver18: true },
      assurance: "sample",
      iat: now - 10,
    });
    const grant = issueGrantCredential({
      id: "gr-gw",
      issuerPrivateKey: owner.privateKey,
      issuerPublicKey: owner.publicKey,
      holderPub: holder.publicKeyB64u,
      group: "lab-b",
      deviceIds: [],
      nbf: now - 10,
      exp: now + 3600,
    });
    const pass = createPass({
      holderPrivateKey: holder.privateKey,
      holderPublicKey: holder.publicKeyB64u,
      aud: "dev_ev_02",
      nonce: "nonce-gw",
      creds: [id.envelope, grant.envelope],
      disclosures: id.disclosures,
      iat: now - 5,
    });
    const policy: PolicyBundlePayload = {
      v: 1,
      deviceId: "dev_ev_02",
      version: 1,
      issuedAt: now - 10,
      offlineMaxAgeSec: 86400,
      trustedIssuers: [
        { kid: issuer.kid, pub: issuer.publicKeyB64u, role: "identity" },
        { kid: owner.kid, pub: owner.publicKeyB64u, role: "grant" },
      ],
      rules: {
        required: [{ claim: "ageOver18", eq: true }],
        needGrant: { group: "lab-b" },
        timeWindow: null,
        requireLiveCheck: false,
        relayPulseMs: 3000,
      },
      tariff: null,
      revocation: { version: 1, issuedAt: now - 10, revokedIds: [], root: buildRevocationRoot([]) },
    };
    const res = verifyPass({
      passEnvelope: pass.envelope,
      challengeState: { nonce: "nonce-gw", deviceId: "dev_ev_02" },
      policyBundle: policy,
      nowSec: now,
      nonceStore: new InMemoryNonceStore(),
    });
    expect(res.ok).toBe(true);
    expect(res.credIds).toEqual(["id-gw", "gr-gw"]);
  });

  it("rejects stale revocation snapshot even when policy itself is fresh", () => {
    const valid = vectors.cases[0]!;
    const policy = valid.policyBundle as PolicyBundlePayload;
    const res = verifyPass({
      passEnvelope: valid.passEnvelope,
      challengeState: valid.challengeState as ChallengeState,
      policyBundle: {
        ...policy,
        revocation: { ...policy.revocation, issuedAt: valid.nowSec - 90000 },
      },
      nowSec: valid.nowSec,
      nonceStore: new InMemoryNonceStore(),
    });
    expect(res.reason).toBe("ERR_STALE_POLICY");
  });

  it("allows stale policy when explicitly opted in", () => {
    const valid = vectors.cases[0]!;
    const policy = valid.policyBundle as PolicyBundlePayload;
    const res = verifyPass({
      passEnvelope: valid.passEnvelope,
      challengeState: valid.challengeState as ChallengeState,
      policyBundle: { ...policy, issuedAt: valid.nowSec - 90000 },
      nowSec: valid.nowSec,
      nonceStore: new InMemoryNonceStore(),
      allowStalePolicy: true,
    });
    expect(res.ok).toBe(true);
  });

  it("handles pass clock skew within ±5 seconds and rejects > 5 seconds", () => {
    const issuer = generateKeyPair();
    const holder = generateKeyPair();
    const now = 1781505000;
    const id = issueIdentityCredential({
      id: "id-skew",
      issuerPrivateKey: issuer.privateKey,
      issuerPublicKey: issuer.publicKey,
      holderPub: holder.publicKeyB64u,
      claims: { ageOver18: true },
      assurance: "sample",
      iat: now - 10,
    });
    const pass = createPass({
      holderPrivateKey: holder.privateKey,
      holderPublicKey: holder.publicKeyB64u,
      aud: "dev_skew",
      nonce: "n-skew",
      creds: [id.envelope],
      disclosures: id.disclosures,
      iat: now + 4,
      ttlSec: 30,
    });
    const policy: PolicyBundlePayload = {
      v: 1,
      deviceId: "dev_skew",
      version: 1,
      issuedAt: now,
      offlineMaxAgeSec: 86400,
      trustedIssuers: [{ kid: issuer.kid, pub: issuer.publicKeyB64u, role: "identity" }],
      rules: {
        required: [{ claim: "ageOver18", eq: true }],
        needGrant: null,
        timeWindow: null,
        requireLiveCheck: false,
        relayPulseMs: 3000,
      },
      tariff: null,
      revocation: { version: 1, issuedAt: now, revokedIds: [], root: buildRevocationRoot([]) },
    };
    expect(
      verifyPass({
        passEnvelope: pass.envelope,
        challengeState: { nonce: "n-skew", deviceId: "dev_skew" },
        policyBundle: policy,
        nowSec: now,
        nonceStore: new InMemoryNonceStore(),
      }).ok,
    ).toBe(true);
    expect(
      verifyPass({
        passEnvelope: pass.envelope,
        challengeState: { nonce: "n-skew", deviceId: "dev_skew" },
        policyBundle: policy,
        nowSec: now - 2,
        nonceStore: new InMemoryNonceStore(),
      }).reason,
    ).toBe("ERR_EXPIRED");
  });

  it("handles malformed pass envelope, wrong cred prefix, wrong role, and malformed disclosure", () => {
    const valid = vectors.cases[0]!;
    const policy = valid.policyBundle as PolicyBundlePayload;
    const base = {
      challengeState: valid.challengeState as ChallengeState,
      policyBundle: policy,
      nowSec: valid.nowSec,
      nonceStore: new InMemoryNonceStore(),
    };
    expect(verifyPass({ ...base, passEnvelope: "garbage" }).reason).toBe("ERR_SIG_PASS");

    const holder = generateKeyPair();
    const badPassCred = createPass({
      holderPrivateKey: holder.privateKey,
      holderPublicKey: holder.publicKeyB64u,
      aud: "dev_hostel_gate",
      nonce: valid.challengeState.nonce,
      creds: ["not-a-cred"],
      disclosures: [],
      iat: valid.nowSec,
    });
    expect(verifyPass({ ...base, passEnvelope: badPassCred.envelope }).reason).toBe("ERR_CRED_SIG");

    const badPassDisc = createPass({
      holderPrivateKey: holder.privateKey,
      holderPublicKey: holder.publicKeyB64u,
      aud: "dev_hostel_gate",
      nonce: valid.challengeState.nonce,
      creds: [],
      disclosures: ["%%%bad%%%"],
      iat: valid.nowSec,
    });
    expect(verifyPass({ ...base, passEnvelope: badPassDisc.envelope }).reason).toBe(
      "ERR_CLAIM_INVALID",
    );
  });

  it("keeps pass size well under 4 KB", () => {
    const valid = vectors.cases[0]!;
    expect(utf8ToBytes(valid.passEnvelope).length).toBeLessThan(4096);
  });

  it("supports overnight time windows correctly", () => {
    // 2026-06-15T18:00:00Z = 23:30 Asia/Kolkata
    expect(
      isWithinTimeWindow(1781546400, { from: "22:00", to: "06:00", tz: "Asia/Kolkata" }),
    ).toBe(true);
    // 2026-06-15T06:30:00Z = 12:00 Asia/Kolkata
    expect(
      isWithinTimeWindow(1781505000, { from: "22:00", to: "06:00", tz: "Asia/Kolkata" }),
    ).toBe(false);
    expect(
      isWithinTimeWindow(1781505000, { from: "invalid", to: "06:00", tz: "Asia/Kolkata" }),
    ).toBe(false);
  });
});

describe("merkle tree & revocation root", () => {
  it("handles empty tree", () => {
    const t = buildTree([]);
    expect(t.root).toBe("0".repeat(64));
    expect(() => merkleProof(t, 0)).toThrow();
  });

  it("computes single-leaf tree root and empty proof", () => {
    const t = buildTree(["only-leaf"]);
    expect(t.root).toBe(bytesToHex(hashLeaf("only-leaf")));
    const proof = merkleProof(t, 0);
    expect(proof).toEqual([]);
    expect(verifyProof("only-leaf", proof, t.root)).toBe(true);
    expect(verifyProof("tampered", proof, t.root)).toBe(false);
  });

  it("computes even and odd multi-leaf trees and verifies every proof", () => {
    for (const count of [2, 3, 4, 5, 7, 8, 13]) {
      const items = Array.from({ length: count }, (_, i) => `item-${i}`);
      const tree = buildTree(items);
      for (let i = 0; i < count; i++) {
        const proof = merkleProof(tree, i);
        expect(verifyProof(items[i]!, proof, tree.root)).toBe(true);
        expect(verifyProof(`${items[i]!}-tampered`, proof, tree.root)).toBe(false);
      }
      expect(merkleRoot(items)).toBe(tree.root);
    }
  });

  it("duplicates odd node explicitly", () => {
    const l0 = hashLeaf("a");
    const l1 = hashLeaf("b");
    const l2 = hashLeaf("c");
    const expected = hashNode(hashNode(l0, l1), hashNode(l2, l2));
    expect(buildTree(["a", "b", "c"]).root).toBe(bytesToHex(expected));
  });

  it("rejects out-of-bounds proof index and bad proof step", () => {
    const t = buildTree(["a", "b"]);
    expect(() => merkleProof(t, -1)).toThrow();
    expect(() => merkleProof(t, 2)).toThrow();
    expect(verifyProof("a", [{ position: "right", hash: "zz" }], t.root)).toBe(false);
    expect(verifyProof("a", [{ position: "right", hash: "aa" }], t.root)).toBe(false);
  });

  it("computes order-independent deduplicated revocation roots", () => {
    const r1 = buildRevocationRoot(["id-b", "id-a", "id-b"]);
    const r2 = buildRevocationRoot(["id-a", "id-b"]);
    expect(r1).toBe(r2);
    expect(r1).not.toBe(buildRevocationRoot(["id-a"]));
  });

  it("builds event log Merkle tree preserving event order", () => {
    const h1 = sha256Hex("e1");
    const h2 = sha256Hex("e2");
    const t1 = buildEventLogTree([h1, h2]);
    const t2 = buildEventLogTree([h2, h1]);
    expect(t1.root).not.toBe(t2.root);
    const p = merkleProof(t1, 1);
    expect(verifyProof(hexToBytes(h2), p, t1.root)).toBe(true);
    expect(verifyProof(hexToBytes(h1), p, t1.root)).toBe(false);
  });
});

describe("events & hash chain", () => {
  it("builds a valid hash-chained event sequence", () => {
    const e1 = createEvent({
      id: "evt_1",
      deviceId: "dev_1",
      ts: 1700000001,
      type: "ACCESS",
      result: "GRANTED",
      reason: "OK",
      pseudonym: "p1",
      prevHash: GENESIS_PREV_HASH,
    });
    const e2 = createEvent({
      id: "evt_2",
      deviceId: "dev_1",
      ts: 1700000002,
      type: "ACCESS",
      result: "DENIED",
      reason: "ERR_REVOKED",
      pseudonym: "p2",
      prevHash: e1.hash,
    });
    expect(verifyEventChain([e1, e2], GENESIS_PREV_HASH).ok).toBe(true);
    const { hash: h1, ...rest1 } = e1;
    expect(computeEventHash(rest1)).toBe(h1);
  });

  it("detects broken prevHash links and tampered fields", () => {
    const e1 = createEvent({
      id: "evt_1",
      deviceId: "dev_1",
      ts: 1700000001,
      type: "ACCESS",
      result: "GRANTED",
      reason: "OK",
      pseudonym: "p1",
      prevHash: GENESIS_PREV_HASH,
    });
    const e2 = createEvent({
      id: "evt_2",
      deviceId: "dev_1",
      ts: 1700000002,
      type: "ACCESS",
      result: "GRANTED",
      reason: "OK",
      pseudonym: "p1",
      prevHash: e1.hash,
    });
    expect(verifyEventChain([e1, e2], sha256Hex("wrong")).ok).toBe(false);
    expect(verifyEventChain([e1, { ...e2, result: "DENIED" }], GENESIS_PREV_HASH).ok).toBe(false);
  });

  it("signs and verifies event batches (tte1)", () => {
    const dev = generateKeyPair();
    const e1 = createEvent({
      id: "evt_1",
      deviceId: "dev_1",
      ts: 1700000001,
      type: "ACCESS",
      result: "GRANTED",
      reason: "OK",
      pseudonym: "p1",
      prevHash: GENESIS_PREV_HASH,
    });
    const batch = signEventBatch("dev_1", [e1], dev.privateKey, 1700000005);
    expect(batch.envelope.startsWith("tte1.")).toBe(true);
    expect(verifyEventBatch(batch.envelope, dev.publicKeyB64u, GENESIS_PREV_HASH).ok).toBe(true);
    expect(
      verifyEventBatch(batch.envelope, generateKeyPair().publicKeyB64u, GENESIS_PREV_HASH).ok,
    ).toBe(false);
    expect(verifyEventBatch("bad", dev.publicKeyB64u).ok).toBe(false);

    const mismatchedBatch = signEventBatch("dev_other", [e1], dev.privateKey, 1700000005);
    expect(verifyEventBatch(mismatchedBatch.envelope, dev.publicKeyB64u).ok).toBe(false);
  });
});
