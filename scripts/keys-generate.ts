import { generateKeyPair } from "@taptrust/core";
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

/**
 * Generates fresh Ed25519 keys, session secret, and a self-signed RSA-2048
 * demo certificate (for synthetic e-KYC signing ONLY) into .env.local.
 */
function generateSelfSignedRsaCert(): { privateKeyPem: string; certPem: string } {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  // Build a minimal self-signed X.509 v3 certificate in pure DER using Node crypto
  const certPem = createMinimalSelfSignedCertPem(privateKey, publicKey);
  return { privateKeyPem: privateKey, certPem };
}

function derLength(len: number): Buffer {
  if (len < 0x80) return Buffer.from([len]);
  const bytes: number[] = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derTlv(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLength(content.length), content]);
}

function derSeq(...items: Buffer[]): Buffer {
  return derTlv(0x30, Buffer.concat(items));
}

function derSet(...items: Buffer[]): Buffer {
  return derTlv(0x31, Buffer.concat(items));
}

function derOid(oid: string): Buffer {
  const parts = oid.split(".").map(Number);
  const bytes: number[] = [parts[0]! * 40 + parts[1]!];
  for (let i = 2; i < parts.length; i++) {
    let val = parts[i]!;
    if (val === 0) {
      bytes.push(0);
      continue;
    }
    const enc: number[] = [];
    while (val > 0) {
      enc.unshift(val & 0x7f);
      val >>= 7;
    }
    for (let j = 0; j < enc.length - 1; j++) {
      enc[j]! |= 0x80;
    }
    bytes.push(...enc);
  }
  return derTlv(0x06, Buffer.from(bytes));
}

function derUtf8(str: string): Buffer {
  return derTlv(0x0c, Buffer.from(str, "utf8"));
}

function derInt(value: number | Buffer): Buffer {
  let buf: Buffer;
  if (typeof value === "number") {
    const arr: number[] = [];
    let n = value;
    do {
      arr.unshift(n & 0xff);
      n = Math.floor(n / 256);
    } while (n > 0);
    if (arr[0]! & 0x80) arr.unshift(0);
    buf = Buffer.from(arr);
  } else {
    buf = value[0]! & 0x80 ? Buffer.concat([Buffer.from([0]), value]) : value;
  }
  return derTlv(0x02, buf);
}

function derGenTime(date: Date): Buffer {
  const pad = (n: number) => String(n).padStart(2, "0");
  const s =
    date.getUTCFullYear() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    "Z";
  return derTlv(0x18, Buffer.from(s, "ascii"));
}

function derBitString(content: Buffer): Buffer {
  return derTlv(0x03, Buffer.concat([Buffer.from([0x00]), content]));
}

function createMinimalSelfSignedCertPem(privateKeyPem: string, publicKeyPem: string): string {
  const pubDer = crypto.createPublicKey(publicKeyPem).export({ type: "spki", format: "der" });
  const sha256WithRsaAlg = derSeq(derOid("1.2.840.113549.1.1.11"), Buffer.from([0x05, 0x00]));
  const name = derSeq(
    derSet(derSeq(derOid("2.5.4.3"), derUtf8("TapTrust DEMO Synthetic e-KYC Signer"))),
    derSet(derSeq(derOid("2.5.4.10"), derUtf8("TapTrust Hackathon Prototype - NOT UIDAI"))),
    derSet(derSeq(derOid("2.5.4.6"), derTlv(0x13, Buffer.from("IN", "ascii")))),
  );
  const now = new Date();
  const future = new Date(now.getTime() + 365 * 5 * 24 * 60 * 60 * 1000);
  const serial = crypto.randomBytes(12);
  serial[0]! &= 0x7f;

  const tbs = derSeq(
    derTlv(0xa0, derInt(2)), // v3
    derInt(serial),
    sha256WithRsaAlg,
    name, // issuer
    derSeq(derGenTime(now), derGenTime(future)),
    name, // subject
    pubDer,
  );

  const signature = crypto.sign("RSA-SHA256", tbs, privateKeyPem);
  const certDer = derSeq(tbs, sha256WithRsaAlg, derBitString(signature));
  const b64 = certDer.toString("base64").match(/.{1,64}/g)?.join("\n") ?? "";
  return `-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----\n`;
}

function escapeEnvValue(val: string): string {
  return `"${val.replace(/\r?\n/g, "\\n")}"`;
}

async function main() {
  const rootDir = process.cwd();
  const envPath = path.join(rootDir, ".env.local");

  const issuer = generateKeyPair();
  const ownerIssuer = generateKeyPair();
  const policy = generateKeyPair();
  const sessionSecret = crypto.randomBytes(32).toString("base64url");
  const { privateKeyPem, certPem } = generateSelfSignedRsaCert();

  // Preserve existing DATABASE_URL / AMOY / RAZORPAY values if .env.local already exists
  const existing: Record<string, string> = {};
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m) existing[m[1]!] = m[2]!;
    }
  }

  const lines = [
    `# Generated by pnpm keys:generate — DO NOT COMMIT`,
    `DATABASE_URL=${existing.DATABASE_URL ?? ""}`,
    `APP_URL=${existing.APP_URL ?? "http://localhost:3000"}`,
    `OWNER_PASSCODE=${existing.OWNER_PASSCODE ?? "demo1234"}`,
    `SESSION_SECRET=${sessionSecret}`,
    `ISSUER_PRIVATE_KEY=${issuer.privateKeyB64u}`,
    `OWNER_ISSUER_PRIVATE_KEY=${ownerIssuer.privateKeyB64u}`,
    `POLICY_PRIVATE_KEY=${policy.privateKeyB64u}`,
    `UIDAI_CERT_PEM=${existing.UIDAI_CERT_PEM ?? ""}`,
    `DEMO_EKYC_RSA_PRIVATE_KEY_PEM=${escapeEnvValue(privateKeyPem.trim())}`,
    `DEMO_EKYC_RSA_CERT_PEM=${escapeEnvValue(certPem.trim())}`,
    `CHAIN_MODE=${existing.CHAIN_MODE ?? "simulated"}`,
    `AMOY_RPC_URL=${existing.AMOY_RPC_URL ?? ""}`,
    `DEPLOYER_PRIVATE_KEY=${existing.DEPLOYER_PRIVATE_KEY ?? ""}`,
    `REGISTRY_ADDRESS=${existing.REGISTRY_ADDRESS ?? ""}`,
    `PAYMENT_PROVIDER=${existing.PAYMENT_PROVIDER ?? "mock"}`,
    `RAZORPAY_KEY_ID=${existing.RAZORPAY_KEY_ID ?? ""}`,
    `RAZORPAY_KEY_SECRET=${existing.RAZORPAY_KEY_SECRET ?? ""}`,
    `RAZORPAY_WEBHOOK_SECRET=${existing.RAZORPAY_WEBHOOK_SECRET ?? ""}`,
    "",
  ];

  fs.writeFileSync(envPath, lines.join("\n"));
  console.log(`Wrote fresh keys and synthetic demo RSA certificate to ${envPath}`);
  console.log(`Issuer kid:       ${issuer.kid}`);
  console.log(`Owner issuer kid: ${ownerIssuer.kid}`);
  console.log(`Policy kid:       ${policy.kid}`);
  console.log("\nTo upload these env vars to Vercel production:");
  for (const name of [
    "SESSION_SECRET",
    "OWNER_PASSCODE",
    "ISSUER_PRIVATE_KEY",
    "OWNER_ISSUER_PRIVATE_KEY",
    "POLICY_PRIVATE_KEY",
    "DEMO_EKYC_RSA_PRIVATE_KEY_PEM",
    "DEMO_EKYC_RSA_CERT_PEM",
    "CHAIN_MODE",
    "PAYMENT_PROVIDER",
  ]) {
    console.log(`  vercel env add ${name} production`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
