"use client";

import {
  base64UrlToBytes,
  bytesToBase64Url,
  generateKeyPair,
  keyPairFromPrivate,
  type GrantCredentialPayload,
  type IdentityCredentialPayload,
} from "@taptrust/core";
import { openDB, type IDBPDatabase } from "idb";

const DB_NAME = "taptrust-wallet-v1";
const DB_VERSION = 1;
const PBKDF2_ITERATIONS = 600_000;

export interface WalletKeyRecord {
  id: "primary";
  publicKeyB64u: string;
  kid: string;
  saltB64u: string;
  ivB64u: string;
  cipherB64u: string;
  createdAt: number;
}

export interface StoredIdentityCredential {
  id: string;
  envelope: string;
  payload: IdentityCredentialPayload;
  disclosures: string[];
  claims: Record<string, string | number | boolean>;
  assurance: "sample" | "uidai";
  addedAt: number;
}

export interface StoredGrantCredential {
  id: string;
  envelope: string;
  payload: GrantCredentialPayload;
  kind: "member" | "guest";
  addedAt: number;
}

export interface ConsentHistoryItem {
  id: string;
  ts: number;
  deviceId: string;
  deviceName: string;
  sharedClaims: string[];
  grantGroups: string[];
  withheldClaims: string[];
  status: "submitted" | "approved" | "denied";
  sessionId?: string | null;
  receiptEnvelope?: string | null;
  receiptHash?: string | null;
  amountPaise?: number | null;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getWalletDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("keys")) db.createObjectStore("keys", { keyPath: "id" });
        if (!db.objectStoreNames.contains("credentials"))
          db.createObjectStore("credentials", { keyPath: "id" });
        if (!db.objectStoreNames.contains("grants"))
          db.createObjectStore("grants", { keyPath: "id" });
        if (!db.objectStoreNames.contains("history"))
          db.createObjectStore("history", { keyPath: "id" });
      },
    });
  }
  return dbPromise;
}

async function deriveAesKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(pin),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

// Keep decrypted private key strictly in memory (never in localStorage/sessionStorage)
let unlockedPrivateKeyB64u: string | null = null;

export function getUnlockedPrivateKey(): string | null {
  return unlockedPrivateKeyB64u;
}

export function lockWallet(): void {
  unlockedPrivateKeyB64u = null;
}

export async function getWalletKeyRecord(): Promise<WalletKeyRecord | null> {
  const db = await getWalletDb();
  return ((await db.get("keys", "primary")) as WalletKeyRecord | undefined) ?? null;
}

export async function createWalletWithPin(pin: string): Promise<WalletKeyRecord> {
  const kp = generateKeyPair();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveAesKey(pin, salt);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    aesKey,
    kp.privateKey as BufferSource,
  );

  const record: WalletKeyRecord = {
    id: "primary",
    publicKeyB64u: kp.publicKeyB64u,
    kid: kp.kid,
    saltB64u: bytesToBase64Url(salt),
    ivB64u: bytesToBase64Url(iv),
    cipherB64u: bytesToBase64Url(new Uint8Array(cipherBuf)),
    createdAt: Math.floor(Date.now() / 1000),
  };

  const db = await getWalletDb();
  await db.put("keys", record);
  unlockedPrivateKeyB64u = kp.privateKeyB64u;
  return record;
}

export async function unlockWalletWithPin(pin: string): Promise<{
  ok: boolean;
  publicKeyB64u?: string;
  privateKeyB64u?: string;
}> {
  const rec = await getWalletKeyRecord();
  if (!rec) return { ok: false };
  try {
    const salt = base64UrlToBytes(rec.saltB64u);
    const iv = base64UrlToBytes(rec.ivB64u);
    const cipher = base64UrlToBytes(rec.cipherB64u);
    const aesKey = await deriveAesKey(pin, salt);
    const plainBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource },
      aesKey,
      cipher as BufferSource,
    );
    const priv = new Uint8Array(plainBuf);
    const kp = keyPairFromPrivate(priv);
    if (kp.publicKeyB64u !== rec.publicKeyB64u) return { ok: false };
    unlockedPrivateKeyB64u = kp.privateKeyB64u;
    return { ok: true, publicKeyB64u: kp.publicKeyB64u, privateKeyB64u: kp.privateKeyB64u };
  } catch {
    return { ok: false };
  }
}

export async function saveIdentityCredential(cred: StoredIdentityCredential): Promise<void> {
  const db = await getWalletDb();
  await db.put("credentials", cred);
}

export async function getIdentityCredentials(): Promise<StoredIdentityCredential[]> {
  const db = await getWalletDb();
  const all = (await db.getAll("credentials")) as StoredIdentityCredential[];
  return all.sort((a, b) => b.addedAt - a.addedAt);
}

export async function clearIdentityCredentials(): Promise<void> {
  const db = await getWalletDb();
  await db.clear("credentials");
}

export async function saveGrantCredential(grant: StoredGrantCredential): Promise<void> {
  const db = await getWalletDb();
  await db.put("grants", grant);
}

export async function getGrantCredentials(): Promise<StoredGrantCredential[]> {
  const db = await getWalletDb();
  const all = (await db.getAll("grants")) as StoredGrantCredential[];
  return all.sort((a, b) => b.addedAt - a.addedAt);
}

export async function deleteGrantCredential(id: string): Promise<void> {
  const db = await getWalletDb();
  await db.delete("grants", id);
}

export async function clearGrantCredentials(): Promise<void> {
  const db = await getWalletDb();
  await db.clear("grants");
}

export async function addConsentHistory(item: ConsentHistoryItem): Promise<void> {
  const db = await getWalletDb();
  await db.put("history", item);
}

export async function getConsentHistory(): Promise<ConsentHistoryItem[]> {
  const db = await getWalletDb();
  const all = (await db.getAll("history")) as ConsentHistoryItem[];
  return all.sort((a, b) => b.ts - a.ts);
}

export async function resetEntireWallet(): Promise<void> {
  const db = await getWalletDb();
  await Promise.all([
    db.clear("keys"),
    db.clear("credentials"),
    db.clear("grants"),
    db.clear("history"),
  ]);
  unlockedPrivateKeyB64u = null;
}
