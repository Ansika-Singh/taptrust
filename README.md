# TapTrust

[![CI](https://github.com/Ansika-Singh/taptrust/actions/workflows/ci.yml/badge.svg)](https://github.com/Ansika-Singh/taptrust/actions/workflows/ci.yml)

> **Consent-first identity wallet for smart physical access** — prove a claim (*"18+ and a registered member"*) to an ESP32-class reader without revealing who you are.

Built by **Team Dreamers** (Ansika Singh, Bishnu Kumar Sardar), **CIT Bengaluru**, for the Unstop hackathon theme **"Smartify the Physical World"** (*Smart Access & Authentication*, with smart payments and IoT).

- **Live Demo:** https://taptrust-wine.vercel.app
- **Repository:** https://github.com/Ansika-Singh/taptrust
- **Documentation PDF:** [`docs/TapTrust_Project_Documentation.pdf`](docs/TapTrust_Project_Documentation.pdf)
- **Demo Video:** [`demo/taptrust-demo.mp4`](demo/taptrust-demo.mp4) (captions: [`demo/taptrust-demo.srt`](demo/taptrust-demo.srt), script: [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md))

![TapTrust Landing Page](docs/screenshots/01-landing.png)

---

## Quick Start (5 minutes)

```bash
pnpm install
pnpm keys:generate   # writes .env.local with fresh Ed25519 keys + synthetic demo RSA cert
pnpm seed            # seeds 4 devices, 60 historical events, 2 anchored batches
pnpm dev             # http://localhost:3000
```

Demo credentials & seeded codes:
- **Owner dashboard (`/owner`):** passcode `demo1234`
- **Sample personas (`/wallet/onboard`):** **Aarav Rao** (22, adult), **Meera Nair** (17, minor), **Kabir Shah** (24, no grant)
- **Invite tokens (`/wallet/join`):** `INV-HOSTEL-DEMO` (`hostel-a`), `INV-LAB-DEMO` (`lab-b`)
- **Reader pairing codes (`/sim`):** `GATEA001`, `LOCKR007`, `EVCHG002`, `LABKT001`

---

## Architecture

```mermaid
flowchart LR
  XML["Sample e-KYC XML\n(XMLDSig RSA-SHA256)"] -->|verified in memory\nthen discarded| ISS["TapTrust Issuer\n(ttc1, 0 PII stored)"]
  ISS -->|salted SHA-256\ndisclosures| WAL["Holder Wallet PWA\n(AES-GCM IndexedDB)"]
  WAL -->|consent screen\n30s ttp1 pass| RDR["Edge Reader\n(Simulated / ESP32 BLE)"]
  RDR -->|offline verifyPass()\nhash-chained events| LOG["Batch Merkle Root"]
  LOG -->|ChainAdapter| CHN["Simulated Ledger\n(or Polygon Amoy)"]
```

## Monorepo Map

| Path | Description |
|---|---|
| `packages/core` | Pure TS protocol, JCS canonicalization, Ed25519 envelopes (`ttc1`, `ttp1`, `ttpol1`, `ttr1`, `ttch1`, `tte1`), selective disclosure, `verifyPass`, Merkle trees, hash chains, 18 shared test vectors |
| `apps/web` | Next.js 16 (App Router) web app, Drizzle Postgres (Neon / PGlite), API routes, Wallet PWA, Owner dashboard, Simulated Reader, public verifier |
| `contracts` | Hardhat + Solidity `TapTrustRegistry` (`AccessControl`, issuers, revocation roots, log Merkle roots) |
| `firmware/taptrust-reader` | PlatformIO ESP32 Arduino firmware (BLE GATT, chunked framing, NVS policy cache, native Unity vector tests) |
| `e2e/` | Playwright end-to-end test suite (all 8 core user flows) |
| `scripts/` | `keys-generate.ts`, `seed.ts`, `verify.ts`, `make-pdf.ts`, `record-demo.ts` |
| `docs/` | `PROJECT_DOCUMENTATION.md`, PDF, `SECURITY.md`, `API.md`, `DECISIONS.md`, `DEMO_SCRIPT.md`, `TODO_FOR_HUMAN.md`, `FINAL_REPORT.md` |

## Testing & Verification

```bash
pnpm verify            # typecheck + lint + core + web + contracts + build + e2e
pnpm test:core         # 62 tests (96.64% line/stmt coverage)
pnpm test:web          # 13 tests (XMLDSig, tariffs, mock/Razorpay, device auth)
pnpm contracts:test    # 15 Hardhat tests (TapTrustRegistry)
pnpm e2e               # 4 Playwright suites covering all 8 core user flows
pnpm docs:pdf          # regenerates docs/TapTrust_Project_Documentation.pdf
pnpm demo:record --local
```

## Firmware (ESP32)

> *Note: firmware was not compiled in this build environment because PlatformIO (`pio`) is not installed.* See [`firmware/README.md`](firmware/README.md) for wiring diagram (ASCII), BOM, safety notes, and flash commands:

```bash
pip install platformio
cd firmware/taptrust-reader
pio test -e native
pio run -t upload
```

## Honest Disclosures (Simulated Components)

| Component | Default Mode | Label Shown |
|---|---|---|
| e-KYC Signing | Synthetic demo RSA-2048 cert | `SAMPLE DATA` |
| Blockchain Anchoring | Append-only hash-chained `chain_ledger` | `Simulated chain` |
| UPI Payments | Mock UPI (`taptrust@mock`, ₹0 moves) | `MOCK PAYMENT` |
| Edge Reader | Browser simulator running `@taptrust/core` | `Simulated reader` |
| BLE Transport | Server-mediated 6-char relay | `BLE stand-in` |
| Cloud DB | In-process PGlite fallback (until Neon `DATABASE_URL` set) | `pglite` in `/api/health` |

## Team & License

**Team Dreamers** — Ansika Singh & Bishnu Kumar Sardar · CIT Bengaluru · MIT License

*Disclaimer: Prototype built for a hackathon. Uses synthetic sample data. Not affiliated with UIDAI or the Government of India.*
