import * as ed from "@noble/ed25519";
import { sha256 as nobleSha256, sha512 as nobleSha512 } from "@noble/hashes/sha2.js";
import canonicalizeJson from "canonicalize";
import type { EnvelopePrefix } from "./types.js";

// Wire SHA-512 so synchronous Ed25519 sign/verify works everywhere (Node, Browser, Edge).
if (!ed.hashes.sha512) {
  ed.hashes.sha512 = (msg: Uint8Array) => nobleSha512(msg);
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function utf8ToBytes(str: string): Uint8Array {
  return textEncoder.encode(str);
}

export function bytesToUtf8(bytes: Uint8Array): string {
  return textDecoder.decode(bytes);
}

export function sha256(data: Uint8Array): Uint8Array {
  return nobleSha256(data);
}

export function sha256Hex(data: Uint8Array | string): string {
  const bytes = typeof data === "string" ? utf8ToBytes(data) : data;
  return bytesToHex(sha256(bytes));
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

export function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) {
    throw new Error("Invalid hex string");
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  const b64 =
    typeof Buffer !== "undefined"
      ? Buffer.from(bytes).toString("base64")
      : btoa(binary);
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToBytes(b64u: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(b64u)) {
    throw new Error("Invalid base64url string");
  }
  const padded = b64u + "=".repeat((4 - (b64u.length % 4)) % 4);
  const b64 = padded.replace(/-/g, "+").replace(/_/g, "/");
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(b64, "base64"));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  globalThis.crypto.getRandomValues(out);
  return out;
}

export function randomBase64Url(byteLength = 16): string {
  return bytesToBase64Url(randomBytes(byteLength));
}

export function canonicalize(value: unknown): string {
  const fn = canonicalizeJson as unknown as (input: unknown) => string | undefined;
  const result = fn(value);
  if (result === undefined) {
    throw new Error("Value cannot be canonicalized to JSON");
  }
  return result;
}

export function computeKid(pubKey: Uint8Array | string): string {
  const bytes = typeof pubKey === "string" ? base64UrlToBytes(pubKey) : pubKey;
  return bytesToHex(sha256(bytes)).slice(0, 16);
}

export interface KeyPair {
  privateKey: Uint8Array;
  publicKey: Uint8Array;
  privateKeyB64u: string;
  publicKeyB64u: string;
  kid: string;
}

export function generateKeyPair(): KeyPair {
  const privateKey = randomBytes(32);
  return keyPairFromPrivate(privateKey);
}

export function keyPairFromPrivate(privateKeyInput: Uint8Array | string): KeyPair {
  const privateKey =
    typeof privateKeyInput === "string"
      ? base64UrlToBytes(privateKeyInput)
      : privateKeyInput;
  if (privateKey.length !== 32) {
    throw new Error("Ed25519 private key seed must be 32 bytes");
  }
  const publicKey = ed.getPublicKey(privateKey);
  return {
    privateKey,
    publicKey,
    privateKeyB64u: bytesToBase64Url(privateKey),
    publicKeyB64u: bytesToBase64Url(publicKey),
    kid: computeKid(publicKey),
  };
}

export function domainSeparatedBytes(type: string, canonicalBytes: Uint8Array): Uint8Array {
  const prefix = utf8ToBytes(`taptrust/v1/${type}\n`);
  const out = new Uint8Array(prefix.length + canonicalBytes.length);
  out.set(prefix, 0);
  out.set(canonicalBytes, prefix.length);
  return out;
}

export function signBytes(message: Uint8Array, privateKey: Uint8Array): Uint8Array {
  return ed.sign(message, privateKey);
}

export function verifyBytes(
  signature: Uint8Array,
  message: Uint8Array,
  publicKey: Uint8Array,
): boolean {
  try {
    if (signature.length !== 64 || publicKey.length !== 32) return false;
    return ed.verify(signature, message, publicKey);
  } catch {
    return false;
  }
}

export function signEnvelope<T>(
  prefix: EnvelopePrefix,
  type: string,
  payload: T,
  privateKey: Uint8Array | string,
): string {
  const priv =
    typeof privateKey === "string" ? base64UrlToBytes(privateKey) : privateKey;
  const canonicalStr = canonicalize(payload);
  const canonicalBytes = utf8ToBytes(canonicalStr);
  const msg = domainSeparatedBytes(type, canonicalBytes);
  const sig = signBytes(msg, priv);
  return `${prefix}.${bytesToBase64Url(canonicalBytes)}.${bytesToBase64Url(sig)}`;
}

export interface ParsedEnvelope<T> {
  prefix: EnvelopePrefix;
  payload: T;
  payloadBytes: Uint8Array;
  signature: Uint8Array;
}

export function parseEnvelope<T>(
  envelope: string,
  expectedPrefix?: EnvelopePrefix,
): ParsedEnvelope<T> {
  const parts = envelope.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed envelope: expected 3 dot-separated segments");
  }
  const [prefix, payloadB64u, sigB64u] = parts as [string, string, string];
  if (expectedPrefix && prefix !== expectedPrefix) {
    throw new Error(`Invalid envelope prefix: expected ${expectedPrefix}, got ${prefix}`);
  }
  const validPrefixes = ["ttc1", "ttp1", "ttpol1", "ttr1", "ttch1", "tte1"];
  if (!validPrefixes.includes(prefix)) {
    throw new Error(`Unknown envelope prefix: ${prefix}`);
  }
  const payloadBytes = base64UrlToBytes(payloadB64u);
  const signature = base64UrlToBytes(sigB64u);
  if (signature.length !== 64) {
    throw new Error("Invalid signature length");
  }
  const payload = JSON.parse(bytesToUtf8(payloadBytes)) as T;
  return {
    prefix: prefix as EnvelopePrefix,
    payload,
    payloadBytes,
    signature,
  };
}

export function verifyEnvelopeSignature<T>(
  parsed: ParsedEnvelope<T>,
  type: string,
  publicKey: Uint8Array | string,
): boolean {
  try {
    const pub = typeof publicKey === "string" ? base64UrlToBytes(publicKey) : publicKey;
    // Re-canonicalize check prevents non-canonical payload malleability while also verifying raw bytes
    const recanon = utf8ToBytes(canonicalize(parsed.payload));
    const msg = domainSeparatedBytes(type, parsed.payloadBytes);
    if (recanon.length !== parsed.payloadBytes.length) {
      // Allow verifying raw bytes directly only if canonical matches exactly
      return false;
    }
    for (let i = 0; i < recanon.length; i++) {
      if (recanon[i] !== parsed.payloadBytes[i]) return false;
    }
    return verifyBytes(parsed.signature, msg, pub);
  } catch {
    return false;
  }
}

export function derivePseudonym(holderPubB64u: string, deviceId: string): string {
  const digest = sha256(utf8ToBytes(`${holderPubB64u}||${deviceId}`));
  return bytesToBase64Url(digest.slice(0, 16));
}

export function concatBytes(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}
