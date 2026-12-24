"use client";

import {
  GENESIS_PREV_HASH,
  base64UrlToBytes,
  bytesToBase64Url,
  generateKeyPair,
  sha256Hex,
  signBytes,
  utf8ToBytes,
  type DeviceEvent,
  type PolicyBundlePayload,
} from "@taptrust/core";
import { openDB, type IDBPDatabase } from "idb";

const DB_NAME = "taptrust-reader-v1";
const DB_VERSION = 1;

export interface ReaderStateRecord {
  deviceId: string;
  deviceName: string;
  deviceType: "door" | "locker" | "charger" | "lab";
  devicePrivateKeyB64u: string;
  devicePublicKeyB64u: string;
  policyEnvelope: string | null;
  policyPayload: PolicyBundlePayload | null;
  policyEtag: string | null;
  lastPolicySyncTs: number | null;
  lastEventHash: string;
  usedNonces: string[];
  queuedEvents: DeviceEvent[];
  pairedAt: number;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getReaderDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("readers")) {
          db.createObjectStore("readers", { keyPath: "deviceId" });
        }
      },
    });
  }
  return dbPromise;
}

export async function getReaderState(deviceId: string): Promise<ReaderStateRecord | null> {
  const db = await getReaderDb();
  return ((await db.get("readers", deviceId)) as ReaderStateRecord | undefined) ?? null;
}

export async function saveReaderState(state: ReaderStateRecord): Promise<void> {
  const db = await getReaderDb();
  await db.put("readers", state);
}

export async function createNewReaderKeypair() {
  return generateKeyPair();
}

export async function buildFreshReaderState(params: {
  deviceId: string;
  deviceName: string;
  deviceType: "door" | "locker" | "charger" | "lab";
  devicePrivateKeyB64u: string;
  devicePublicKeyB64u: string;
  policyEnvelope: string | null;
  policyPayload: PolicyBundlePayload | null;
}): Promise<ReaderStateRecord> {
  const now = Math.floor(Date.now() / 1000);
  const state: ReaderStateRecord = {
    deviceId: params.deviceId,
    deviceName: params.deviceName,
    deviceType: params.deviceType,
    devicePrivateKeyB64u: params.devicePrivateKeyB64u,
    devicePublicKeyB64u: params.devicePublicKeyB64u,
    policyEnvelope: params.policyEnvelope,
    policyPayload: params.policyPayload,
    policyEtag: null,
    lastPolicySyncTs: params.policyPayload ? now : null,
    lastEventHash: GENESIS_PREV_HASH,
    usedNonces: [],
    queuedEvents: [],
    pairedAt: now,
  };
  await saveReaderState(state);
  return state;
}

export async function signedDeviceFetch(
  state: ReaderStateRecord,
  method: "GET" | "POST",
  path: string,
  bodyObj?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<Response> {
  const ts = String(Math.floor(Date.now() / 1000));
  const bodyStr = bodyObj !== undefined ? JSON.stringify(bodyObj) : "";
  const signingStr = `${method.toUpperCase()}\n${path}\n${ts}\n${sha256Hex(bodyStr)}`;
  const sig = bytesToBase64Url(
    signBytes(utf8ToBytes(signingStr), base64UrlToBytes(state.devicePrivateKeyB64u)),
  );

  const headers: Record<string, string> = {
    "X-TT-Device": state.deviceId,
    "X-TT-Ts": ts,
    "X-TT-Sig": sig,
    ...(extraHeaders ?? {}),
  };
  if (bodyObj !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  return fetch(path, {
    method,
    headers,
    body: bodyObj !== undefined ? bodyStr : undefined,
  });
}
