import { keyPairFromPrivate, sha256, utf8ToBytes, type KeyPair } from "@taptrust/core";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

let envLoaded = false;

export function ensureEnvLoaded(): void {
  if (envLoaded) return;
  envLoaded = true;
  const cwd = process.cwd();
  const candidates = [
    path.join(cwd, ".env.local"),
    path.resolve(cwd, "../../.env.local"),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(/* turbopackIgnore: true */ file)) continue;
    const raw = fs.readFileSync(/* turbopackIgnore: true */ file, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!process.env[key] && val) {
        process.env[key] = val.replace(/^"(.*)"$/, "$1").replace(/\\n/g, "\n");
      }
    }
    break;
  }
}

function getOrDeriveKey(envName: string, devLabel: string): KeyPair {
  ensureEnvLoaded();
  const raw = process.env[envName]?.trim();
  if (raw) {
    return keyPairFromPrivate(raw);
  }
  // Safe deterministic fallback ONLY when keys haven't been generated yet (e.g. build/tests)
  const seed = sha256(utf8ToBytes(`taptrust-ephemeral-dev-only:${devLabel}`));
  return keyPairFromPrivate(seed);
}

let cachedDemoRsa: { privateKeyPem: string; certPem: string } | null = null;

function getEphemeralRsaFallback(): { privateKeyPem: string; certPem: string } {
  if (cachedDemoRsa) return cachedDemoRsa;
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  cachedDemoRsa = { privateKeyPem: privateKey, certPem: publicKey };
  return cachedDemoRsa;
}

export function getServerConfig() {
  ensureEnvLoaded();
  const issuer = getOrDeriveKey("ISSUER_PRIVATE_KEY", "issuer");
  const ownerIssuer = getOrDeriveKey("OWNER_ISSUER_PRIVATE_KEY", "owner-issuer");
  const policy = getOrDeriveKey("POLICY_PRIVATE_KEY", "policy");

  const rawChainMode = process.env.CHAIN_MODE?.trim().toLowerCase();
  const hasOnchainEnv = Boolean(
    process.env.AMOY_RPC_URL?.trim() &&
      process.env.DEPLOYER_PRIVATE_KEY?.trim() &&
      process.env.REGISTRY_ADDRESS?.trim(),
  );
  const chainMode: "simulated" | "onchain" =
    rawChainMode === "onchain" && hasOnchainEnv ? "onchain" : "simulated";

  const rawPaymentProvider = process.env.PAYMENT_PROVIDER?.trim().toLowerCase();
  const paymentProvider: "mock" | "razorpay" =
    rawPaymentProvider === "razorpay" ? "razorpay" : "mock";

  const demoPrivPem = process.env.DEMO_EKYC_RSA_PRIVATE_KEY_PEM?.replace(/\\n/g, "\n").trim();
  const demoCertPem = process.env.DEMO_EKYC_RSA_CERT_PEM?.replace(/\\n/g, "\n").trim();
  const uidaiCertPem = process.env.UIDAI_CERT_PEM?.replace(/\\n/g, "\n").trim() || null;

  const fallbackRsa = !demoPrivPem || !demoCertPem ? getEphemeralRsaFallback() : null;

  return {
    appUrl: process.env.APP_URL?.trim() || "http://localhost:3000",
    ownerPasscode: process.env.OWNER_PASSCODE?.trim() || "demo1234",
    sessionSecret:
      process.env.SESSION_SECRET?.trim() || "taptrust-dev-session-secret-change-in-production",
    issuer,
    ownerIssuer,
    policy,
    chainMode,
    amoyRpcUrl: process.env.AMOY_RPC_URL?.trim() || null,
    deployerPrivateKey: process.env.DEPLOYER_PRIVATE_KEY?.trim() || null,
    registryAddress: process.env.REGISTRY_ADDRESS?.trim() || null,
    paymentProvider,
    razorpayKeyId: process.env.RAZORPAY_KEY_ID?.trim() || null,
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET?.trim() || null,
    razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || null,
    demoEkycPrivateKeyPem: demoPrivPem || fallbackRsa!.privateKeyPem,
    demoEkycCertPem: demoCertPem || fallbackRsa!.certPem,
    demoEkycIsCert: Boolean(demoCertPem),
    uidaiCertPem,
    keysConfigured: Boolean(
      process.env.ISSUER_PRIVATE_KEY?.trim() &&
        process.env.OWNER_ISSUER_PRIVATE_KEY?.trim() &&
        process.env.POLICY_PRIVATE_KEY?.trim(),
    ),
  };
}
