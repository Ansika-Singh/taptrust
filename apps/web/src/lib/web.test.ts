import { bytesToBase64Url, generateKeyPair, signBytes, utf8ToBytes } from "@taptrust/core";
import * as crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildDeviceRequestSigningPayload,
  constantTimeStringEqual,
  randomCode,
  signOwnerSessionToken,
  verifyDeviceRequestSignature,
  verifyOwnerSessionToken,
} from "./api-utils";
import { deriveAgeFromDob, generateSampleEkycXml, verifyAndExtractEkyc } from "./ekyc";
import {
  MockPaymentProvider,
  RazorpayTestPaymentProvider,
  computeMeteredAmountPaise,
  computeUnitsFromDuration,
} from "./payments";

describe("e-KYC XMLDSig & age derivation", () => {
  const pairA = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const pairB = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  it("verifies valid signed synthetic e-KYC XML for Aarav (adult), Meera (minor), Kabir (adult)", () => {
    const refDate = new Date("2026-12-24T00:00:00Z");

    const aaravXml = generateSampleEkycXml("aarav", pairA.privateKey);
    const aarav = verifyAndExtractEkyc(aaravXml, {
      trustedDemoCertPem: pairA.publicKey,
      trustedUidaiCertPem: null,
      refDate,
    });
    expect(aarav.ok).toBe(true);
    if (aarav.ok) {
      expect(aarav.assurance).toBe("sample");
      expect(aarav.claims.ageOver18).toBe(true);
      expect(aarav.claims.ageOver21).toBe(true);
      expect(aarav.claims.idLast4).toBe("0000");
    }

    const meeraXml = generateSampleEkycXml("meera", pairA.privateKey);
    const meera = verifyAndExtractEkyc(meeraXml, {
      trustedDemoCertPem: pairA.publicKey,
      trustedUidaiCertPem: null,
      refDate,
    });
    expect(meera.ok).toBe(true);
    if (meera.ok) {
      expect(meera.claims.ageOver18).toBe(false);
      expect(meera.claims.ageOver21).toBe(false);
    }

    const kabirXml = generateSampleEkycXml("kabir", pairA.privateKey);
    const kabir = verifyAndExtractEkyc(kabirXml, {
      trustedDemoCertPem: pairA.publicKey,
      trustedUidaiCertPem: null,
      refDate,
    });
    expect(kabir.ok).toBe(true);
    if (kabir.ok) {
      expect(kabir.claims.ageOver18).toBe(true);
    }
  });

  it("rejects tampered XML", () => {
    const xml = generateSampleEkycXml("meera", pairA.privateKey);
    // Attempt to alter Meera's DOB to become an adult
    const tampered = xml.replace('dob="22-08-2009"', 'dob="22-08-1999"');
    const res = verifyAndExtractEkyc(tampered, {
      trustedDemoCertPem: pairA.publicKey,
      trustedUidaiCertPem: null,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("ERR_XMLDSIG_INVALID");
  });

  it("rejects XML signed with an untrusted certificate", () => {
    const xml = generateSampleEkycXml("aarav", pairB.privateKey);
    const res = verifyAndExtractEkyc(xml, {
      trustedDemoCertPem: pairA.publicKey,
      trustedUidaiCertPem: null,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("ERR_XMLDSIG_INVALID");
  });

  it("marks assurance as uidai when verified against trustedUidaiCertPem", () => {
    const xml = generateSampleEkycXml("aarav", pairB.privateKey);
    const res = verifyAndExtractEkyc(xml, {
      trustedDemoCertPem: pairA.publicKey,
      trustedUidaiCertPem: pairB.publicKey,
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.assurance).toBe("uidai");
  });

  it("derives exact ages around birthday boundaries", () => {
    expect(deriveAgeFromDob("14-03-2004", new Date("2026-03-13T00:00:00Z"))).toBe(21);
    expect(deriveAgeFromDob("14-03-2004", new Date("2026-03-14T00:00:00Z"))).toBe(22);
    expect(deriveAgeFromDob("2000-01-01", new Date("2026-01-01T00:00:00Z"))).toBe(26);
    expect(deriveAgeFromDob("bad-date")).toBeNull();
  });
});

describe("tariff math & payments", () => {
  it("computes minute tariff units and minimum charge in integer paise", () => {
    const tariff = { unit: "minute" as const, ratePaise: 200, minChargePaise: 500 };
    expect(computeUnitsFromDuration("minute", 10)).toBe(1);
    expect(computeUnitsFromDuration("minute", 61)).toBe(2);
    expect(computeMeteredAmountPaise(tariff, 1)).toBe(500); // min ₹5
    expect(computeMeteredAmountPaise(tariff, 4)).toBe(800); // 4 * ₹2 = ₹8
  });

  it("computes kWh tariff units and minimum charge", () => {
    const tariff = { unit: "kwh" as const, ratePaise: 1200, minChargePaise: 2000 };
    expect(computeUnitsFromDuration("kwh", 300, 0.5)).toBe(0.5);
    expect(computeMeteredAmountPaise(tariff, 0.5)).toBe(2000); // min ₹20
    expect(computeMeteredAmountPaise(tariff, 3.25)).toBe(3900); // ₹39
  });

  it("creates and confirms mock UPI payment intents", async () => {
    const mock = new MockPaymentProvider();
    const intent = await mock.createIntent({
      sessionId: "sess_test_1",
      amountPaise: 600,
      deviceName: "Smart Locker 07",
    });
    expect(intent.provider).toBe("mock");
    expect(intent.upiLink).toContain("pa=taptrust@mock");
    expect(intent.upiLink).toContain("am=6.00");
    const confirmed = await mock.confirm(intent.intentId);
    expect(confirmed.ok).toBe(true);
    expect(confirmed.paymentRef.startsWith("mock_pay_")).toBe(true);
  });

  it("refuses live Razorpay keys (rzp_live_)", () => {
    expect(() => new RazorpayTestPaymentProvider("rzp_live_12345", "sec", "whsec")).toThrow(
      /rzp_live_/,
    );
  });

  it("verifies Razorpay HMAC webhook signatures", () => {
    const rzp = new RazorpayTestPaymentProvider("rzp_test_12345", "sec", "whsec_test");
    const payload = JSON.stringify({ event: "payment.captured" });
    const sig = crypto.createHmac("sha256", "whsec_test").update(payload).digest("hex");
    expect(rzp.verifyWebhook(payload, sig)).toBe(true);
    expect(rzp.verifyWebhook(payload, "deadbeef")).toBe(false);
    expect(rzp.verifyWebhook(payload, null)).toBe(false);
  });
});

describe("device auth & owner session helpers", () => {
  it("verifies valid device request signatures and rejects tampering / replay window", () => {
    const dev = generateKeyPair();
    const ts = 1781505000;
    const body = JSON.stringify({ sessionId: "sess_1", units: 2.5 });
    const signing = buildDeviceRequestSigningPayload("POST", "/api/device/usage", ts, body);
    const sig = bytesToBase64Url(signBytes(utf8ToBytes(signing), dev.privateKey));

    expect(
      verifyDeviceRequestSignature({
        method: "POST",
        path: "/api/device/usage",
        tsHeader: String(ts),
        sigHeader: sig,
        body,
        devicePubB64u: dev.publicKeyB64u,
        currentTs: ts + 30,
      }).ok,
    ).toBe(true);

    // Tampered body
    expect(
      verifyDeviceRequestSignature({
        method: "POST",
        path: "/api/device/usage",
        tsHeader: String(ts),
        sigHeader: sig,
        body: JSON.stringify({ sessionId: "sess_1", units: 0 }),
        devicePubB64u: dev.publicKeyB64u,
        currentTs: ts + 30,
      }).ok,
    ).toBe(false);

    // Outside ±120s window
    const skewRes = verifyDeviceRequestSignature({
      method: "POST",
      path: "/api/device/usage",
      tsHeader: String(ts),
      sigHeader: sig,
      body,
      devicePubB64u: dev.publicKeyB64u,
      currentTs: ts + 180,
    });
    expect(skewRes.ok).toBe(false);
    if (!skewRes.ok) expect(skewRes.code).toBe("ERR_DEVICE_TS_SKEW");
  });

  it("signs, verifies, and rejects tampered owner session tokens", () => {
    const token = signOwnerSessionToken(3600);
    expect(verifyOwnerSessionToken(token)).toBe(true);
    expect(verifyOwnerSessionToken(token + "x")).toBe(false);
    expect(verifyOwnerSessionToken("invalid")).toBe(false);
    expect(verifyOwnerSessionToken(undefined)).toBe(false);
    expect(constantTimeStringEqual("abc", "abc")).toBe(true);
    expect(constantTimeStringEqual("abc", "abd")).toBe(false);
    expect(constantTimeStringEqual("abc", "ab")).toBe(false);
  });

  it("generates Crockford base32 codes without ambiguous characters", () => {
    const code = randomCode(12);
    expect(code).toHaveLength(12);
    expect(code).not.toMatch(/[ILOU]/);
  });
});
