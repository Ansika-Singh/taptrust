# TapTrust REST API Reference

Base URL: `<APP_URL>` (local: `http://localhost:3000`).
Standard error envelope: `{ "error": { "code": "ERR_X", "message": "..." } }`.
All POST/PUT inputs are validated with `zod`.

## Public Endpoints
| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Liveness, chain mode, DB mode, payment provider |
| `GET` | `/api/trust` | Trusted issuer keys, policy key, revocation snapshot metadata |
| `GET` | `/api/devices/:id/public` | Public metadata and Ed25519 key for a device |
| `GET` | `/api/issuer/sample?persona=aarav\|meera\|kabir` | Generates a **synthetic** XMLDSig-signed sample e-KYC XML |
| `POST` | `/api/issuer/ekyc/verify` | Verifies XMLDSig (`ekycXml` or `zipBase64+shareCode`), issues `ttc1` identity credential + disclosures; **discards XML** |
| `POST` | `/api/invites/:token/accept` | Consumes invite token, returns signed `ttc1` grant credential |
| `POST` | `/api/relay` | Reader opens a 90 s relay session `{ deviceId, challenge }` → `{ code }` |
| `GET` | `/api/relay/:code` | Wallet fetches challenge for relay code |
| `POST` | `/api/relay/:code/pass` | Wallet submits signed `ttp1` pass for relay code |
| `GET` | `/api/relay/:code/pass` | Reader polls for pass (delete-on-read) |
| `POST` | `/api/payments/intent` | Creates mock UPI or Razorpay test payment intent for a session |
| `POST` | `/api/payments/mock/confirm` | Confirms a mock payment, signs `ttr1` receipt, logs `SESSION_END` |
| `POST` | `/api/payments/webhook` | Verifies Razorpay HMAC webhook signature and closes session |
| `GET` | `/api/sessions/:id/receipt` | Retrieves session billing status and signed `ttr1` receipt |

## Device Endpoints (Ed25519 Signed Requests)
Headers required (except `/pair`): `X-TT-Device`, `X-TT-Ts` (±120 s), `X-TT-Sig` over `METHOD\nPATH\nTS\nsha256hex(body)`.

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/device/pair` | Pairs device public key using one-time pairing code |
| `GET` | `/api/device/policy` | Returns signed `ttpol1` policy + revocation bundle (supports `ETag` / `304`) |
| `POST` | `/api/device/events` | Ingests signed `tte1` hash-chained event batch (idempotent) |
| `POST` | `/api/device/session/start` | Opens a metered session for locker/EV charger |
| `POST` | `/api/device/usage` | Updates live usage units for an active session |
| `POST` | `/api/device/session/end` | Closes metering and calculates integer-paise amount |
| `GET` | `/api/device/commands` | Polls pending owner remote commands |
| `POST` | `/api/device/commands/:id/ack` | Marks remote command as acknowledged |
| `POST` | `/api/device/heartbeat` | Updates device `last_seen` and online status |

## Owner Endpoints (Cookie Session Auth)
Authenticate via `POST /api/owner/login` with `{ "passcode": "..." }`.

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/owner/login` | Sets `HttpOnly` HMAC session cookie |
| `GET/POST` | `/api/owner/logout` | Checks session status (`GET`) or clears cookie (`POST`) |
| `GET/POST` | `/api/owner/devices` | List devices with stats or create a new device |
| `GET/DELETE` | `/api/owner/devices/:id` | Device details, events, commands, or delete |
| `PUT` | `/api/owner/devices/:id/policy` | Updates policy/tariff and increments `policyVersion` |
| `POST` | `/api/owner/devices/:id/pair-code` | Rotates a fresh pairing code |
| `POST` | `/api/owner/devices/:id/commands` | Queues `UNLOCK`, `LOCK`, `REFRESH_POLICY`, or `END_SESSION` |
| `POST` | `/api/owner/devices/:id/anchor` | Batches unanchored events into a Merkle root and anchors it |
| `GET/POST` | `/api/owner/invites` | List or create member/guest invite tokens |
| `GET` | `/api/owner/grants` | List issued grants (hashed holder keys only) |
| `POST` | `/api/owner/grants/:id/revoke` | Revokes grant and publishes new revocation snapshot |
| `GET` | `/api/owner/credentials` | List issued credential metadata (zero PII) |
| `POST` | `/api/owner/credentials/:id/revoke` | Revokes credential and publishes snapshot |
| `POST` | `/api/owner/revocations/publish` | Manually builds and anchors revocation snapshot |
| `GET` | `/api/owner/audit` | Events, batches, chain ledger, and inclusion proofs |
| `GET` | `/api/owner/revenue` | Metered sessions, payments, and totals in integer paise |
| `GET` | `/api/owner/export/events.csv` | Downloads CSV export of audit log |
