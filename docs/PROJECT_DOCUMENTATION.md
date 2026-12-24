# TapTrust — Project Documentation

> **Consent-first identity wallet for smart physical access**
> Team **Dreamers** — Ansika Singh, Bishnu Kumar Sardar · CIT Bengaluru
> Hackathon Theme: Unstop **"Smartify the Physical World"** (*Smart Access & Authentication*, with Smart Payments & IoT)

---

## 1. Executive Summary

Physical access gates, hostel turnstiles, lockers, and shared labs routinely demand full ID card photocopies or raw government ID numbers just to confirm a single fact — such as *"is this person 18+ and a registered member?"*. **TapTrust** replaces over-sharing with cryptographic selective disclosure and offline-verifiable edge access control.

- **One-line pitch:** *A consent-first identity wallet that lets a phone prove a claim ("18+ and a registered member") to an ESP32-class reader — opening a door, unlocking a locker, or starting a metered charger — with tamper-evident logs anchored on-chain, without the device ever seeing who you are.*
- **Live Demo (Vercel):** https://taptrust-wine.vercel.app
- **GitHub Repository:** https://github.com/Ansika-Singh/taptrust
- **Demo Video (2:42, 15 scenes):** https://github.com/Ansika-Singh/taptrust/blob/main/demo/taptrust-demo.mp4
- **Demo Captions & Script:** `demo/taptrust-demo.srt`, `docs/DEMO_SCRIPT.md`

> **Disclaimer:** Prototype built for a hackathon. Uses synthetic sample data. Not affiliated with UIDAI or the Government of India.

---

## 2. Problem Statement & Solution

| Challenge Today | How TapTrust Solves It |
|---|---|
| Gates ask for full ID cards or photocopies just to prove age or membership | Issuer derives minimal yes/no claims (`ageOver18`, `ageOver21`, city/state) and discards source XML immediately |
| Static QR codes and paper registers are easy to copy, forge, or leak | Holder signs a 30-second, nonce-bound, audience-scoped `ttp1` pass per tap (`ERR_REPLAY` / `ERR_AUD` enforced) |
| Cloud-only smart locks stop working when Wi-Fi drops | Edge readers verify offline using cached signed `ttpol1` policy bundles and revocation snapshots with explicit max-age |
| Users have zero visibility into what readers collect | Explicit Consent Screen displays **WILL learn** vs **will NOT learn** before any claim is disclosed |
| Centralized logs can be silently edited after disputes | Per-device hash-chained events with unlinkable pseudonyms are anchored as SHA-256 Merkle roots and publicly verifiable |

---

## 3. System Architecture & Monorepo

TapTrust is organized as a strict-TypeScript `pnpm` monorepo with four integrated modules:

1. **`packages/core` (`@taptrust/core`)** — Pure TypeScript protocol implementing RFC 8785 JCS canonicalization, domain-separated Ed25519 envelopes (`ttc1`, `ttp1`, `ttpol1`, `ttr1`, `ttch1`, `tte1`), salted SHA-256 selective disclosure, pure `verifyPass()` (exact 8-step order, 17 `ERR_*` codes), SHA-256 Merkle trees, and hash-chained event logs. Ships **18 shared test vectors**.
2. **`contracts` (`@taptrust/contracts`)** — Solidity `^0.8.24` `TapTrustRegistry` using OpenZeppelin `AccessControl` to store trusted issuer public keys, versioned revocation Merkle roots, and device access-log Merkle roots. Zero personal data on-chain.
3. **`apps/web` (`@taptrust/web`)** — Next.js 16 (App Router, Turbopack, Tailwind CSS v4, Inter) hosting 30+ REST API routes, Drizzle Postgres schema (Neon Postgres / PGlite fallback), responsive Wallet PWA (AES-GCM-256 + PBKDF2 600,000 iterations in IndexedDB), Owner Console, Browser Simulated Reader, and client-side Public Verifier.
4. **`firmware/taptrust-reader`** — PlatformIO ESP32 Arduino firmware with BLE GATT chunked transport (`CHALLENGE` / `PASS` / `RESULT`), NVS policy cache, serial provisioning, relay/LED/buzzer control, and native Unity vector tests mirroring `@taptrust/core`.

### End-to-End Trust Flow

```
Synthetic e-KYC XML (XMLDSig RSA-SHA256)
    │  verified in memory against trusted cert; XML discarded immediately
    ▼
TapTrust Issuer ──► ttc1 Identity Credential (sorted SHA-256 disclosure digests only)
    │
    ▼
Holder Wallet PWA (IndexedDB, AES-GCM-256 encrypted Ed25519 keypair)
    │  1. Fetches & verifies reader's ttch1 challenge signature
    │  2. Displays explicit Consent Screen (WILL learn vs will NOT learn)
    │  3. Signs 30s single-use, audience-bound ttp1 pass
    ▼
Edge Reader (Simulated Browser Reader OR ESP32 BLE GATT)
    │  Runs verifyPass() offline against cached signed ttpol1 policy + revocation snapshot
    │  Logs hash-chained event with per-device pseudonym only
    ▼
Merkle Anchor ──► Simulated chain ledger (or Polygon Amoy TapTrustRegistry)
```

---

## 4. Protocol Specification (`@taptrust/core`)

All payloads are canonicalized with RFC 8785 (JCS), encoded base64url without padding, and signed over `utf8("taptrust/v1/" + type + "\n") || canonicalBytes`. Key IDs use `kid = hex(sha256(pubkeyBytes))[0..16]`.

| Prefix | Type | Signer | Purpose |
|---|---|---|---|
| `ttc1` | `taptrust.identity` / `taptrust.grant` | Issuer / Owner-issuer | Minimal-claim identity card (30 d TTL) or scoped group grant |
| `ttch1` | `taptrust.challenge` | Edge reader | Nonce-bound 60 s challenge proving reader authenticity |
| `ttp1` | `taptrust.pass` | Holder wallet | 30 s single-use pass carrying only required salted disclosures |
| `ttpol1` | `taptrust.policy` | Policy key | Device rules, tariff, trusted issuers, revocation snapshot |
| `ttr1` | `taptrust.receipt` | Policy key | Signed metered billing receipt (hash logged in `SESSION_END`) |
| `tte1` | `taptrust.events` | Edge reader | Signed hash-chained batch of unlinkable access events |

### Exact `verifyPass()` Decision Order (First Failure Wins)
1. Parse `ttp1` envelope & verify Ed25519 signature with `holder` key (`ERR_SIG_PASS`).
2. Check audience `aud == deviceId` (`ERR_AUD`), challenge `nonce` (`ERR_NONCE`), single-use replay (`ERR_REPLAY`), and `iat/exp` ±5 s skew (`ERR_EXPIRED`).
3. Enforce policy & revocation freshness `now - issuedAt <= offlineMaxAgeSec` (`ERR_STALE_POLICY`).
4. Verify each credential: trusted issuer & role (`ERR_ISSUER_UNTRUSTED`), signature (`ERR_CRED_SIG`), `sub == holder` (`ERR_HOLDER_MISMATCH`), `nbf/exp` (`ERR_CRED_EXPIRED`), not in revocation list (`ERR_REVOKED`).
5. Validate selective disclosure SHA-256 digests (`ERR_CLAIM_INVALID`), required claim presence (`ERR_CLAIM_MISSING`), and claim value match (`ERR_CLAIM_FAIL`).
6. Verify required group grant (`ERR_GRANT_MISSING`) and device scope (`ERR_GRANT_SCOPE`).
7. Enforce configured local time window (`ERR_TIME_WINDOW`).
8. Mark nonce used and return `{ ok: true, reason: "OK", disclosed, credIds }`.

---

## 5. Application Routes & API Surface

### Frontend Routes (Fully Responsive: 360px Mobile to 1920px Desktop)

| Route | Actor | Description |
|---|---|---|
| `/` | Public | Editorial landing page, live reader/consent preview, problem vs solution, 4 scenarios, disclosures |
| `/wallet` | Holder | Responsive Wallet PWA home (PIN lock, dark credential card, `SAMPLE DATA` watermark, grants) |
| `/wallet/onboard` | Holder | Encrypted keypair setup, sample persona loader (Aarav / Meera / Kabir), XMLDSig verification |
| `/wallet/present` | Holder | Relay code / QR camera scan / BLE selector, reader verification, explicit Consent Screen |
| `/wallet/join` | Holder | Accept member/guest invite link and store signed grant credential |
| `/wallet/history` | Holder | Local consent history showing claims shared vs withheld |
| `/owner` | Owner | Passcode login (`demo1234` demo default) with HMAC `HttpOnly` cookie |
| `/owner/devices` | Owner | KPI cards, device inventory, pairing codes, create new reader |
| `/owner/devices/[id]` | Owner | Policy editor (auto-bumps version), JSON preview, remote commands, recent events |
| `/owner/members` | Owner | Create invite links, list hashed grants, one-click revocation + snapshot publish |
| `/owner/audit` | Owner | Event table, live `Anchor Now`, batches, inclusion proof verifier & tamper toggle |
| `/owner/revenue` | Owner | Metered locker/EV charger revenue summary & integer-paise session ledger |
| `/sim` & `/sim/reader/[id]` | Reader | Simulated reader running `core.verifyPass()`, offline toggle, metering & mock UPI |
| `/verify` | Public | 100% client-side Merkle inclusion proof verifier |
| `/docs` | Public | In-app rendered project documentation |

### Key API Endpoints (Zod-Validated)
- **Public:** `GET /api/health`, `GET /api/trust`, `GET /api/devices/:id/public`, `GET /api/issuer/sample?persona=aarav|meera|kabir`, `POST /api/issuer/ekyc/verify`, `POST /api/invites/:token/accept`, `POST /api/relay`, `GET /api/relay/:code`, `POST|GET /api/relay/:code/pass`, `POST /api/payments/intent`, `POST /api/payments/mock/confirm`, `POST /api/payments/webhook`, `GET /api/sessions/:id/receipt`.
- **Device (Ed25519 Signed, ±120 s replay window):** `POST /api/device/pair`, `GET /api/device/policy` (ETag/304), `POST /api/device/events`, `POST /api/device/session/start|end`, `POST /api/device/usage`, `GET /api/device/commands`, `POST /api/device/commands/:id/ack`, `POST /api/device/heartbeat`.
- **Owner (HMAC Cookie Session):** `POST /api/owner/login`, `GET|POST /api/owner/logout`, `GET|POST /api/owner/devices`, `GET|DELETE /api/owner/devices/:id`, `PUT /api/owner/devices/:id/policy`, `POST /api/owner/devices/:id/pair-code`, `POST /api/owner/devices/:id/commands`, `POST /api/owner/devices/:id/anchor`, `GET|POST /api/owner/invites`, `GET /api/owner/grants`, `POST /api/owner/grants/:id/revoke`, `POST /api/owner/credentials/:id/revoke`, `POST /api/owner/revocations/publish`, `GET /api/owner/audit`, `GET /api/owner/revenue`, `GET /api/owner/export/events.csv`.

---

## 6. Smart Contract & ESP32 Hardware

### Solidity Registry (`contracts/contracts/TapTrustRegistry.sol`)
- Solidity `^0.8.24` with OpenZeppelin `AccessControl` (`DEFAULT_ADMIN_ROLE`, `ANCHORER_ROLE`).
- Functions: `registerIssuer`, `deactivateIssuer`, `publishRevocationRoot` (strictly increasing version per scope), `anchorLogRoot`, plus view enumerators `getIssuer`, `latestRevocation`, `anchorCount`, `getAnchor`.
- Stores only SHA-256 `bytes32` digests, public keys, timestamps, and Merkle roots — zero PII on-chain.

### ESP32 Reader Hardware (`firmware/taptrust-reader`)
- **MCU:** ESP32 DevKit (`esp32dev`), Arduino/PlatformIO, NimBLE-Arduino, ArduinoJson, Monocypher, mbedtls SHA-256.
- **BLE GATT:** Service `7a1c0001-5b7e-4d2a-9c1e-0a7a57c0de01` with `CHALLENGE` (read/notify), `PASS` (chunked write `[seq:1][flags:1][payload <= MTU-5]`), and `RESULT` (notify).
- **Pinout:** Relay `GPIO26`, Status LED `GPIO2`, Optional Buzzer `GPIO27`, End-Session Button `GPIO0`, Optional Current Sensor ADC `GPIO34`.
- **Safety note:** Use low-voltage loads (LED / 5V–12V solenoid) for hackathon demos; do not wire AC mains to a breadboard relay.
- *Build note:* PlatformIO (`pio`) was not installed in the build environment; firmware code, native Unity vector tests, and a non-blocking CI job are included.

---

## 7. Security & Threat Model Highlights

- **Replay & relay protection:** Nonce-bound single-use 30 s pass + audience binding (`aud == deviceId`) + ±5 s clock skew guard.
- **Fake reader defense:** Wallet verifies the reader's `ttch1` Ed25519 signature before showing the consent prompt or releasing any disclosures.
- **Zero-PII storage:** Source e-KYC XML is verified in memory and discarded. Audit logs store only `b64url(sha256(holderPub || deviceId)[0..16])` — unlinkable across devices.
- **Tamper detection:** Per-device hash chains + SHA-256 Merkle trees (`0x00` leaf / `0x01` internal node domain separation).
- **Payment safety:** `RazorpayTestPaymentProvider` explicitly throws if configured with live keys (`rzp_live_`).
- **Key storage:** Holder Ed25519 private key encrypted in IndexedDB via WebCrypto AES-GCM-256 with PBKDF2-SHA256 (600,000 iterations, random 16-byte salt).

---

## 8. Verification & Test Results

| Suite | Result | Details |
|---|---|---|
| `packages/core` (`vitest --coverage`) | **62 / 62 passed** | **96.64% lines/stmts, 90.27% branches, 100% functions**; 18 shared vectors |
| `contracts` (`hardhat test`) | **15 / 15 passed** | Roles, duplicate guard, version monotonicity, anchoring, gas < 200k |
| `apps/web` (`vitest`) | **13 / 13 passed** | XMLDSig valid/tampered/wrong-cert, age boundaries, tariffs, mock/Razorpay, device sig ±120 s |
| `e2e` (`playwright test`) | **4 / 4 suites passed (23.8 s)** | Full flow: Aarav `GRANTED`, Meera `ERR_CLAIM_FAIL`, Kabir `ERR_GRANT_MISSING`, `ERR_REVOKED`, offline toggle, locker metering + mock UPI + `ttr1` receipt, Merkle proof + tamper fail |
| Live Vercel Smoke Test | **Passed** | `GET /api/health` (`keysConfigured: true`), sample Meera e-KYC → `POST /api/issuer/ekyc/verify` HTTP `200 OK` |
| Static Checks | **Green** | `pnpm typecheck`, `pnpm lint` (0 errors, 0 warnings), `next build` (40/40 routes) |

---

## 9. Product Screenshots

![Landing Page — Full-width responsive hero & live consent preview](screenshots/01-landing.png)
![Owner Console — Devices, KPI cards & pairing codes](screenshots/02-owner-devices.png)
![Mobile Wallet — Derived identity credential with SAMPLE DATA badge](screenshots/03-wallet-home.png)
![Mobile Wallet — Explicit consent prompt (WILL learn vs will NOT learn)](screenshots/04-wallet-consent.png)
![Simulated Reader — GRANTED verification result & hardware relay panel](screenshots/05-reader-granted.png)
![Smart Locker 07 — Metered billing & Mock UPI QR sheet](screenshots/06-mock-upi-payment.png)
![Owner Audit — Client-side Merkle inclusion proof VERIFIED](screenshots/07-audit-verified.png)
![Owner Audit — Simulate tampering instantly flagged](screenshots/08-audit-tampered.png)

---

## 10. Honest Disclosures & Roadmap

| Component | Default Prototype Mode | Upgrade Path |
|---|---|---|
| e-KYC Signing | Synthetic self-signed RSA-2048 cert (`SAMPLE DATA`) | Set `UIDAI_CERT_PEM` |
| Blockchain Anchoring | Hash-chained `chain_ledger` table (`Simulated chain`) | Deploy `TapTrustRegistry.sol` on Polygon Amoy (`CHAIN_MODE=onchain`) |
| UPI Payments | Mock UPI sheet (`MOCK PAYMENT`, fake VPA `taptrust@mock`) | Add `rzp_test_` keys (`PAYMENT_PROVIDER=razorpay`) |
| Edge Reader & BLE | Browser simulator + 6-char relay (`BLE stand-in`) | Flash `firmware/taptrust-reader` to ESP32 DevKit |
| Cloud Database | Ephemeral PGlite fallback when `DATABASE_URL` is unset | Connect Neon Postgres in Vercel Marketplace |
| ESP32 Firmware Compile | Skipped locally (`pio` unavailable) | Run `pio test -e native && pio run` |

**Future Roadmap:** Persistent Neon Postgres attachment, physical ESP32-CAM QR transport, WebAuthn biometric wallet unlock, Kannada/Hindi consent screen localization, Upstash Redis distributed rate limiting, and scheduled daily auto-anchoring.

---

## 11. Team & License

- **Team Dreamers:** Ansika Singh & Bishnu Kumar Sardar — Cambridge Institute of Technology (CIT), Bengaluru
- **License:** MIT (hackathon prototype)
- **Disclaimer:** Uses synthetic sample personas only (`Aarav Rao`, `Meera Nair`, `Kabir Shah`, masked ID `0000`). Not affiliated with UIDAI or the Government of India.
