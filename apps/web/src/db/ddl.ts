export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS devices (
  id text PRIMARY KEY,
  name text NOT NULL,
  type text NOT NULL,
  owner_id text NOT NULL DEFAULT 'owner_dreamers',
  pubkey text,
  status text NOT NULL DEFAULT 'unpaired',
  policy_json jsonb NOT NULL,
  policy_version integer NOT NULL DEFAULT 1,
  tariff_json jsonb,
  simulated boolean NOT NULL DEFAULT true,
  last_seen integer,
  fw_version text,
  created_at integer NOT NULL
);

CREATE TABLE IF NOT EXISTS pairings (
  code text PRIMARY KEY,
  device_id text NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  expires_at integer NOT NULL,
  used_at integer
);

CREATE TABLE IF NOT EXISTS invites (
  token text PRIMARY KEY,
  "group" text NOT NULL,
  device_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  kind text NOT NULL DEFAULT 'member',
  max_uses integer NOT NULL DEFAULT 1,
  uses integer NOT NULL DEFAULT 0,
  grant_ttl_sec integer NOT NULL DEFAULT 2592000,
  expires_at integer NOT NULL,
  created_at integer NOT NULL
);

CREATE TABLE IF NOT EXISTS grants (
  id text PRIMARY KEY,
  holder_pub_hash text NOT NULL,
  "group" text NOT NULL,
  device_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  nbf integer NOT NULL,
  exp integer NOT NULL,
  revoked_at integer,
  revoked_reason text
);

CREATE TABLE IF NOT EXISTS issued_credentials (
  id text PRIMARY KEY,
  issuer_kid text NOT NULL,
  holder_pub_hash text NOT NULL,
  claim_types jsonb NOT NULL,
  assurance text NOT NULL DEFAULT 'sample',
  iat integer NOT NULL,
  exp integer NOT NULL,
  revoked_at integer
);

CREATE TABLE IF NOT EXISTS revocations (
  id text PRIMARY KEY,
  scope text NOT NULL DEFAULT 'global',
  reason text NOT NULL,
  ts integer NOT NULL
);

CREATE TABLE IF NOT EXISTS revocation_snapshots (
  version integer PRIMARY KEY,
  root text NOT NULL,
  payload_json jsonb NOT NULL,
  ts integer NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id text PRIMARY KEY,
  device_id text NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  ts integer NOT NULL,
  type text NOT NULL,
  result text NOT NULL,
  reason text NOT NULL,
  pseudonym text NOT NULL,
  session_id text,
  prev_hash text NOT NULL,
  hash text NOT NULL,
  batch_id text
);

CREATE TABLE IF NOT EXISTS batches (
  id text PRIMARY KEY,
  device_id text NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  root text NOT NULL,
  count integer NOT NULL,
  from_ts integer NOT NULL,
  to_ts integer NOT NULL,
  tx_id text NOT NULL,
  chain_mode text NOT NULL,
  ts integer NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  device_id text NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  pseudonym text NOT NULL,
  start_ts integer NOT NULL,
  end_ts integer,
  unit text NOT NULL,
  units numeric(12,4) NOT NULL DEFAULT 0,
  amount_paise integer,
  status text NOT NULL DEFAULT 'active',
  receipt_json jsonb,
  payment_ref text
);

CREATE TABLE IF NOT EXISTS payments (
  id text PRIMARY KEY,
  session_id text NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  provider text NOT NULL,
  intent_id text NOT NULL,
  status text NOT NULL,
  amount_paise integer NOT NULL,
  ts integer NOT NULL
);

CREATE TABLE IF NOT EXISTS commands (
  id text PRIMARY KEY,
  device_id text NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  type text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  ts integer NOT NULL
);

CREATE TABLE IF NOT EXISTS relay (
  code text PRIMARY KEY,
  device_id text NOT NULL,
  challenge_json jsonb NOT NULL,
  pass_json jsonb,
  expires_at integer NOT NULL,
  consumed_at integer
);

CREATE TABLE IF NOT EXISTS chain_ledger (
  seq serial PRIMARY KEY,
  kind text NOT NULL,
  payload_json jsonb NOT NULL,
  prev_hash text NOT NULL,
  hash text NOT NULL,
  tx_id text NOT NULL,
  ts integer NOT NULL
);

CREATE TABLE IF NOT EXISTS identity_records (
  id text PRIMARY KEY,
  username text NOT NULL,
  username_key text NOT NULL,
  doc_type text NOT NULL,
  dob text NOT NULL,
  age integer NOT NULL,
  is_adult boolean NOT NULL,
  doc_last4 text,
  document_image text NOT NULL,
  face_image text NOT NULL,
  verify_code text NOT NULL,
  code_expires_at integer NOT NULL,
  code_used_at integer,
  verified_by_phone_at integer,
  visit_count integer NOT NULL DEFAULT 0,
  last_visit_at integer,
  created_at integer NOT NULL
);
ALTER TABLE identity_records ADD COLUMN IF NOT EXISTS code_used_at integer;
ALTER TABLE identity_records ADD COLUMN IF NOT EXISTS verified_by_phone_at integer;
ALTER TABLE identity_records ADD COLUMN IF NOT EXISTS visit_count integer NOT NULL DEFAULT 0;
ALTER TABLE identity_records ADD COLUMN IF NOT EXISTS last_visit_at integer;
CREATE INDEX IF NOT EXISTS idx_identity_records_username_key ON identity_records (username_key);
CREATE INDEX IF NOT EXISTS idx_identity_records_verify_code ON identity_records (verify_code);
`;
