import type { Tariff } from "@taptrust/core";
import * as crypto from "node:crypto";
import { getServerConfig } from "./env";

export interface PaymentIntentResult {
  provider: "mock" | "razorpay";
  intentId: string;
  amountPaise: number;
  upiLink: string;
  qrPayload: string;
  razorpayKeyId?: string;
}

export interface PaymentConfirmResult {
  ok: boolean;
  paymentRef: string;
}

export interface PaymentProvider {
  readonly name: "mock" | "razorpay";
  createIntent(params: { sessionId: string; amountPaise: number; deviceName: string }): Promise<PaymentIntentResult>;
  confirm(intentId: string): Promise<PaymentConfirmResult>;
  verifyWebhook(rawBody: string, signatureHeader: string | null): boolean;
}

/**
 * Computes integer-paise amount from usage and tariff.
 * - minute tariff: units = ceil(seconds / 60)
 * - kwh tariff: units = accumulated kWh
 */
export function computeUnitsFromDuration(unit: "minute" | "kwh", durationSec: number, reportedUnits?: number): number {
  if (unit === "minute") {
    const mins = Math.max(1, Math.ceil(Math.max(0, durationSec) / 60));
    return reportedUnits && reportedUnits > mins ? Math.ceil(reportedUnits) : mins;
  }
  const kwh = reportedUnits !== undefined && reportedUnits >= 0 ? reportedUnits : Math.max(0.1, durationSec * 0.002);
  return Math.round(kwh * 1000) / 1000;
}

export function computeMeteredAmountPaise(tariff: Tariff, units: number): number {
  const computed = Math.round(units * tariff.ratePaise);
  return Math.max(tariff.minChargePaise, computed);
}

export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock" as const;

  async createIntent(params: { sessionId: string; amountPaise: number; deviceName: string }): Promise<PaymentIntentResult> {
    const intentId = `mock_int_${crypto.randomBytes(6).toString("hex")}`;
    const rupees = (params.amountPaise / 100).toFixed(2);
    const note = encodeURIComponent(`TapTrust ${params.deviceName} (${params.sessionId})`);
    const upiLink = `upi://pay?pa=taptrust@mock&pn=TapTrust+Demo&tr=${intentId}&am=${rupees}&cu=INR&tn=${note}`;
    return {
      provider: "mock",
      intentId,
      amountPaise: params.amountPaise,
      upiLink,
      qrPayload: upiLink,
    };
  }

  async confirm(intentId: string): Promise<PaymentConfirmResult> {
    return {
      ok: true,
      paymentRef: `mock_pay_${intentId.slice(-8)}_${Date.now().toString(36)}`,
    };
  }

  verifyWebhook(_rawBody: string, _signatureHeader: string | null): boolean {
    return true;
  }
}

export class RazorpayTestPaymentProvider implements PaymentProvider {
  readonly name = "razorpay" as const;
  private keyId: string;
  private keySecret: string;
  private webhookSecret: string;

  constructor(keyId: string, keySecret: string, webhookSecret: string) {
    if (keyId.startsWith("rzp_live_")) {
      throw new Error("Refusing to run with live Razorpay keys (rzp_live_). Use test keys only.");
    }
    this.keyId = keyId;
    this.keySecret = keySecret;
    this.webhookSecret = webhookSecret;
  }

  async createIntent(params: { sessionId: string; amountPaise: number; deviceName: string }): Promise<PaymentIntentResult> {
    const auth = Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: params.amountPaise,
        currency: "INR",
        receipt: params.sessionId.slice(0, 40),
        notes: { deviceName: params.deviceName, sessionId: params.sessionId },
      }),
    });
    if (!res.ok) {
      throw new Error(`Razorpay order creation failed (${res.status})`);
    }
    const order = (await res.json()) as { id: string };
    const rupees = (params.amountPaise / 100).toFixed(2);
    const upiLink = `upi://pay?pa=taptrust@mock&pn=TapTrust+RazorpayTest&tr=${order.id}&am=${rupees}&cu=INR`;
    return {
      provider: "razorpay",
      intentId: order.id,
      amountPaise: params.amountPaise,
      upiLink,
      qrPayload: upiLink,
      razorpayKeyId: this.keyId,
    };
  }

  async confirm(intentId: string): Promise<PaymentConfirmResult> {
    return { ok: true, paymentRef: intentId };
  }

  verifyWebhook(rawBody: string, signatureHeader: string | null): boolean {
    if (!signatureHeader || !this.webhookSecret) return false;
    const expected = crypto
      .createHmac("sha256", this.webhookSecret)
      .update(rawBody)
      .digest("hex");
    const a = Buffer.from(signatureHeader);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
}

export function getPaymentProvider(): PaymentProvider {
  const cfg = getServerConfig();
  if (cfg.paymentProvider === "razorpay") {
    if (cfg.razorpayKeyId?.startsWith("rzp_live_")) {
      throw new Error("Refusing to run with live Razorpay keys (rzp_live_). Use test keys only.");
    }
    if (cfg.razorpayKeyId && cfg.razorpayKeySecret) {
      return new RazorpayTestPaymentProvider(
        cfg.razorpayKeyId,
        cfg.razorpayKeySecret,
        cfg.razorpayWebhookSecret || "",
      );
    }
  }
  return new MockPaymentProvider();
}
