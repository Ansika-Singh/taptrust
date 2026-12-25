import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
} from "drizzle-orm/pg-core";
import type { PolicyRules, RevocationSnapshot, Tariff } from "@taptrust/core";

export const devices = pgTable("devices", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  type: text("type").$type<"door" | "locker" | "charger" | "lab">().notNull(),
  ownerId: text("owner_id").notNull().default("owner_dreamers"),
  pubkey: text("pubkey"),
  status: text("status").$type<"online" | "offline" | "unpaired">().notNull().default("unpaired"),
  policyJson: jsonb("policy_json").$type<PolicyRules>().notNull(),
  policyVersion: integer("policy_version").notNull().default(1),
  tariffJson: jsonb("tariff_json").$type<Tariff | null>(),
  simulated: boolean("simulated").notNull().default(true),
  lastSeen: integer("last_seen"),
  fwVersion: text("fw_version"),
  createdAt: integer("created_at").notNull(),
});

export const pairings = pgTable("pairings", {
  code: text("code").primaryKey(),
  deviceId: text("device_id")
    .notNull()
    .references(() => devices.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
  usedAt: integer("used_at"),
});

export const invites = pgTable("invites", {
  token: text("token").primaryKey(),
  group: text("group").notNull(),
  deviceIds: jsonb("device_ids").$type<string[]>().notNull().default([]),
  kind: text("kind").$type<"member" | "guest">().notNull().default("member"),
  maxUses: integer("max_uses").notNull().default(1),
  uses: integer("uses").notNull().default(0),
  grantTtlSec: integer("grant_ttl_sec").notNull().default(86400 * 30),
  expiresAt: integer("expires_at").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const grants = pgTable("grants", {
  id: text("id").primaryKey(),
  holderPubHash: text("holder_pub_hash").notNull(),
  group: text("group").notNull(),
  deviceIds: jsonb("device_ids").$type<string[]>().notNull().default([]),
  nbf: integer("nbf").notNull(),
  exp: integer("exp").notNull(),
  revokedAt: integer("revoked_at"),
  revokedReason: text("revoked_reason"),
});

export const issuedCredentials = pgTable("issued_credentials", {
  id: text("id").primaryKey(),
  issuerKid: text("issuer_kid").notNull(),
  holderPubHash: text("holder_pub_hash").notNull(),
  claimTypes: jsonb("claim_types").$type<string[]>().notNull(),
  assurance: text("assurance").$type<"sample" | "uidai">().notNull().default("sample"),
  iat: integer("iat").notNull(),
  exp: integer("exp").notNull(),
  revokedAt: integer("revoked_at"),
});

export const revocations = pgTable("revocations", {
  id: text("id").primaryKey(),
  scope: text("scope").notNull().default("global"),
  reason: text("reason").notNull(),
  ts: integer("ts").notNull(),
});

export const revocationSnapshots = pgTable("revocation_snapshots", {
  version: integer("version").primaryKey(),
  root: text("root").notNull(),
  payloadJson: jsonb("payload_json").$type<RevocationSnapshot>().notNull(),
  ts: integer("ts").notNull(),
});

export const events = pgTable("events", {
  id: text("id").primaryKey(),
  deviceId: text("device_id")
    .notNull()
    .references(() => devices.id, { onDelete: "cascade" }),
  ts: integer("ts").notNull(),
  type: text("type").notNull(),
  result: text("result").notNull(),
  reason: text("reason").notNull(),
  pseudonym: text("pseudonym").notNull(),
  sessionId: text("session_id"),
  prevHash: text("prev_hash").notNull(),
  hash: text("hash").notNull(),
  batchId: text("batch_id"),
});

export const batches = pgTable("batches", {
  id: text("id").primaryKey(),
  deviceId: text("device_id")
    .notNull()
    .references(() => devices.id, { onDelete: "cascade" }),
  root: text("root").notNull(),
  count: integer("count").notNull(),
  fromTs: integer("from_ts").notNull(),
  toTs: integer("to_ts").notNull(),
  txId: text("tx_id").notNull(),
  chainMode: text("chain_mode").$type<"simulated" | "onchain">().notNull(),
  ts: integer("ts").notNull(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  deviceId: text("device_id")
    .notNull()
    .references(() => devices.id, { onDelete: "cascade" }),
  pseudonym: text("pseudonym").notNull(),
  startTs: integer("start_ts").notNull(),
  endTs: integer("end_ts"),
  unit: text("unit").$type<"minute" | "kwh">().notNull(),
  units: numeric("units", { precision: 12, scale: 4 }).notNull().default("0"),
  amountPaise: integer("amount_paise"),
  status: text("status")
    .$type<"active" | "awaiting_payment" | "paid" | "closed" | "failed">()
    .notNull()
    .default("active"),
  receiptJson: jsonb("receipt_json").$type<{ envelope: string; hash: string; payload: Record<string, unknown> } | null>(),
  paymentRef: text("payment_ref"),
});

export const payments = pgTable("payments", {
  id: text("id").primaryKey(),
  sessionId: text("session_id")
    .notNull()
    .references(() => sessions.id, { onDelete: "cascade" }),
  provider: text("provider").$type<"mock" | "razorpay">().notNull(),
  intentId: text("intent_id").notNull(),
  status: text("status").notNull(),
  amountPaise: integer("amount_paise").notNull(),
  ts: integer("ts").notNull(),
});

export const commands = pgTable("commands", {
  id: text("id").primaryKey(),
  deviceId: text("device_id")
    .notNull()
    .references(() => devices.id, { onDelete: "cascade" }),
  type: text("type").$type<"UNLOCK" | "LOCK" | "REFRESH_POLICY" | "END_SESSION">().notNull(),
  status: text("status").$type<"pending" | "acked">().notNull().default("pending"),
  ts: integer("ts").notNull(),
});

export const relay = pgTable("relay", {
  code: text("code").primaryKey(),
  deviceId: text("device_id").notNull(),
  challengeJson: jsonb("challenge_json").$type<{ envelope: string; devicePub?: string }>().notNull(),
  passJson: jsonb("pass_json").$type<{ envelope: string } | null>(),
  expiresAt: integer("expires_at").notNull(),
  consumedAt: integer("consumed_at"),
});

export const chainLedger = pgTable("chain_ledger", {
  seq: serial("seq").primaryKey(),
  kind: text("kind").notNull(),
  payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull(),
  prevHash: text("prev_hash").notNull(),
  hash: text("hash").notNull(),
  txId: text("tx_id").notNull(),
  ts: integer("ts").notNull(),
});

export const identityRecords = pgTable("identity_records", {
  id: text("id").primaryKey(),
  username: text("username").notNull(),
  usernameKey: text("username_key").notNull(),
  docType: text("doc_type").notNull(),
  dob: text("dob").notNull(),
  age: integer("age").notNull(),
  isAdult: boolean("is_adult").notNull(),
  docLast4: text("doc_last4"),
  documentImage: text("document_image").notNull(),
  faceImage: text("face_image").notNull(),
  verifyCode: text("verify_code").notNull(),
  codeExpiresAt: integer("code_expires_at").notNull(),
  codeUsedAt: integer("code_used_at"),
  verifiedByPhoneAt: integer("verified_by_phone_at"),
  visitCount: integer("visit_count").notNull().default(0),
  lastVisitAt: integer("last_visit_at"),
  createdAt: integer("created_at").notNull(),
});
