# TapTrust — Project Documentation

> **Consent-first identity wallet for smart physical access**
> Team **Dreamers** — Ansika Singh, Bishnu Kumar Sardar · CIT Bengaluru
> Hackathon Theme: Unstop **"Smartify the Physical World"** (*Smart Access & Authentication*, Smart Payments & IoT)

---

## 1. Executive Summary

Physical access gates, hostel turnstiles, lockers, and shared labs routinely demand full ID card photocopies or raw government ID numbers just to confirm a single boolean fact — such as *"is this person 18+ and a registered member?"*. **TapTrust** replaces over-sharing with cryptographic selective disclosure and edge-verifiable access control.

- **One-line pitch:** *A consent-first identity wallet that lets a phone prove a claim ("18+ and a registered member") to an ESP32-class reader — opening a door, unlocking a locker, or starting a metered charger — with tamper-evident logs anchored on-chain, without the device ever seeing who you are.*
- **GitHub Repository:** https://github.com/Ansika-Singh/taptrust
- **Live Demo (Vercel):** https://taptrust-ansika2004s-projects.vercel.app
- **Demo Video:** `demo/taptrust-demo.mp4` (with `demo/taptrust-demo.srt` captions & `docs/DEMO_SCRIPT.md` narration)

> **Disclaimer:** Prototype built for a hackathon. Uses synthetic sample data. Not affiliated with UIDAI or the Government of India.

---

## 2. System Architecture

TapTrust is organized as a strict-TypeScript `pnpm` monorepo with four modules:

1. **`packages/core` (`@taptrust/core`)** — Pure TypeScript protocol implementing RFC 8785 JCS canonicalization, domain-separated Ed25519 envelopes (`ttc1`, `ttp1`, `ttpol1`, `ttr1`, `ttch1`, `tte1`), salted SHA-256 selective disclosure, pure `verifyPass()` (exact 8-step order, 17 distinct `ERR_*` codes), SHA-256 Merkle trees, and hash-chained event logs. Ships **18 shared test vectors** (`packages/core/test-vectors/verify-vectors.json`).
2. **`contracts` (`@taptrust/contracts`)** — Solidity `^0.8.24` `TapTrustRegistry` using OpenZeppelin `AccessControl` to store trusted issuer public keys, versioned revocation Merkle roots, and device access-log Merkle roots. Zero personal data is ever stored on-chain.
3. **`apps/web` (`@taptrust/web`)** — Next.js 16 (App Router, Turbopack, Tailwind CSS v4, Poppins) hosting the REST APIs, Drizzle Postgres schema (Neon Postgres in prod / in-process PGlite locally), mobile-first Wallet PWA (AES-GCM-256 + PBKDF2 600,000 iterations in IndexedDB), Owner Dashboard, Browser Simulated Reader, and client-side Public Verifier.
4. **`firmware/taptrust-reader`** — PlatformIO ESP32 Arduino firmware implementing BLE GATT chunked transport (`CHALLENGE` / `PASS` / `RESULT`), NVS policy caching, serial provisioning, relay/LED/buzzer control, and native Unity vector tests mirroring `@taptrust/core`.

### Trust & Data-Minimization Flow

```
Synthetic e-KYC XML (XMLDSig RSA-SHA256)
    │  verified in memory; XML discarded immediately
    ▼
TapTrust Issuer  ──► ttc1 Identity Credential (sorted SHA-256 disclosure digests only)
    │
    ▼
Holder Wallet PWA (IndexedDB, AES-GCM encrypted keypair)
    │  1. Fetches & verifies reader's ttch1 challenge signature
    │  2. Displays explicit Consent Screen (WILL learn vs will NOT learn)
    │  3. Signs 30s single-use, audience-bound ttp1 pass
    ▼
Edge Reader (Simulated Browser Reader OR ESP32 BLE GATT)
    │  Runs verifyPass() offline against cached signed ttpol1 bundle + revocation snapshot
    │  Logs hash-chained event with per-device pseudonym only
    ▼
Merkle Anchor ──► Simulated chain ledger (or Polygon Amoy TapTrustRegistry)
```

---

## 3. Protocol Summary (`@taptrust/core`)

| Envelope Prefix | Type | Signed By | Purpose |
|---|---|---|---|
| `ttc1` | `taptrust.identity` / `taptrust.grant` | Issuer / Owner-issuer | Minimal-claim identity card or scoped group grant |
| `ttch1` | `taptrust.challenge` | Edge reader | Nonce-bound 60 s challenge proving reader authenticity |
| `ttp1` | `taptrust.pass` | Holder wallet | 30 s single-use pass containing only required disclosures |
| `ttpol1` | `taptrust.policy` | Policy key | Device rules, tariff, trusted issuers, revocation snapshot |
| `ttr1` | `taptrust.receipt` | Policy key | Signed metered billing receipt (hash logged in `SESSION_END`) |
| `tte1` | `taptrust.events` | Edge reader | Signed hash-chained batch of unlinkable access events |

Every signature covers `utf8("taptrust/v1/" + type + "\n") || canonicalJsonBytes`.

---

## 4. Application Routes

| Route | Actor | Purpose |
|---|---|---|
| `/` | Public | Landing page, 3-step explainer, architecture diagram, honest disclosures |
| `/wallet` | Holder | Mobile-first PWA home (PIN lock, credential/grant cards, SAMPLE DATA watermark) |
| `/wallet/onboard` | Holder | Keypair creation, sample persona loader (Aarav/Meera/Kabir), XMLDSig verification |
| `/wallet/present` | Holder | Relay code / QR scan / BLE selector, reader verification, explicit Consent Screen |
| `/wallet/join` | Holder | Accept member/guest invite link and store signed grant credential |
| `/wallet/history` | Holder | Local consent receipts showing shared vs withheld claims |
| `/owner` | Owner | Passcode login (`demo1234` demo default) |
| `/owner/devices` | Owner | Device inventory, live stats, pairing codes, create reader |
| `/owner/devices/[id]` | Owner | Policy editor (bumps version), remote commands, recent events |
| `/owner/members` | Owner | Invite creation, grant management, one-click revocation + snapshot publish |
| `/owner/audit` | Owner | Event table, Anchor Now, batch list, interactive inclusion proof & tamper toggle |
| `/owner/revenue` | Owner | Metered locker/EV charger sessions and integer-paise totals |
| `/sim` & `/sim/reader/[id]` | Reader | Simulated edge reader running `core.verifyPass`, offline toggle, metering & mock UPI |
| `/verify` | Public | 100% client-side Merkle inclusion proof verifier |
| `/docs` | Public | In-app rendered project documentation |

---

## 5. Verification & Test Results

| Suite | Result | Details |
|---|---|---|
| `packages/core` (`vitest --coverage`) | **62 / 62 passed** | **96.64% lines/stmts, 90.27% branches, 100% functions**; 18 shared test vectors |
| `contracts` (`hardhat test`) | **15 / 15 passed** | Roles, duplicate guard, version monotonicity, anchoring, gas < 200k |
| `apps/web` (`vitest`) | **13 / 13 passed** | XMLDSig valid/tampered/wrong-cert, age boundary, tariff math, mock/Razorpay guard, device sig ±120 s |
| `e2e` (`playwright test`) | **4 / 4 suites passed** | Covers all 8 end-to-end flows (health, Aarav GRANTED, Meera `ERR_CLAIM_FAIL`, Kabir `ERR_GRANT_MISSING`, revoke `ERR_REVOKED`, offline toggle, locker metering + mock UPI + `ttr1` receipt, Merkle proof + tamper fail) |
| Static checks | **Green** | `pnpm typecheck`, `pnpm lint` (0 errors, 0 warnings), `next build` (40/40 routes) |
| `firmware/taptrust-reader` | **Not compiled locally** | PlatformIO (`pio`) not installed in build env; native Unity tests & CI job included |

---

## 6. Key Screenshots

![Landing Page](screenshots/01-landing.png)
![Owner Dashboard — Devices](screenshots/02-owner-devices.png)
![Wallet Home with Derived Claims & SAMPLE DATA Watermark](screenshots/03-wallet-home.png)
![Explicit Consent Screen (WILL learn vs will NOT learn)](screenshots/04-wallet-consent.png)
![Simulated Reader — GRANTED](screenshots/05-reader-granted.png)
![Smart Locker — Mock UPI Payment Sheet](screenshots/06-mock-upi-payment.png)
![Audit Log — Merkle Inclusion Proof Verified](screenshots/07-audit-verified.png)
![Audit Log — Tamper Detected](screenshots/08-audit-tampered.png)

---

## 7. Honest Disclosures & Limitations

Every simulated subsystem is explicitly labeled in both the UI and documentation:

| Component | Default Prototype Mode | Upgrade Path |
|---|---|---|
| e-KYC Certificate | Synthetic self-signed RSA-2048 cert (`SAMPLE DATA`) | Set `UIDAI_CERT_PEM` |
| Blockchain Anchor | Hash-chained `chain_ledger` table (`Simulated chain`) | Configure Amoy RPC + deployer key (`CHAIN_MODE=onchain`) |
| UPI Payments | Mock UPI sheet with `taptrust@mock` (`MOCK PAYMENT`) | Set `PAYMENT_PROVIDER=razorpay` with `rzp_test_` keys |
| Edge Reader | Browser simulator running identical `verifyPass()` (`Simulated reader`) | Flash `firmware/taptrust-reader` to ESP32 DevKit |
| BLE Transport | Server-mediated 6-char relay (`BLE stand-in`) | Use physical ESP32 BLE GATT service |
| Production DB | Ephemeral PGlite fallback when `DATABASE_URL` is empty | Connect Neon Postgres in Vercel Marketplace |
| ESP32 Compilation | Skipped locally (`pio` unavailable) | Run `pio test -e native && pio run` |

---

## 8. Team & License

- **Team Dreamers:** Ansika Singh & Bishnu Kumar Sardar — Cambridge Institute of Technology (CIT), Bengaluru
- **License:** MIT (hackathon prototype)
- **Disclaimer:** Uses synthetic sample personas only (`Aarav Rao`, `Meera Nair`, `Kabir Shah`, masked ID `0000`). Not affiliated with UIDAI or the Government of India.
