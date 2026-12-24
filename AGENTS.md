# AGENTS.md — TapTrust Operating Rules

Read this before modifying the repository.

- **Project:** TapTrust — consent-first identity wallet and smart physical access prototype (Team Dreamers: Ansika Singh, Bishnu Kumar Sardar; CIT Bengaluru) for Unstop "Smartify the Physical World".
- **Monorepo:** `pnpm` workspaces:
  - `packages/core` (`@taptrust/core`): pure TS protocol, JCS canonicalization, Ed25519 envelopes (`ttc1`, `ttp1`, `ttpol1`, `ttr1`, `ttch1`, `tte1`), selective disclosure, `verifyPass`, Merkle trees, hash-chained events, shared test vectors.
  - `apps/web` (`@taptrust/web`): Next.js App Router app, Drizzle Postgres (Neon in prod / PGlite locally), API routes, Wallet PWA, Owner dashboard, Simulated Reader, public verifier.
  - `contracts` (`@taptrust/contracts`): Hardhat + Solidity `TapTrustRegistry` (`AccessControl`, issuers, revocation roots, log Merkle roots).
  - `firmware/taptrust-reader`: PlatformIO ESP32 firmware with BLE GATT, Ed25519 verification, relay control, NVS policy cache, and native test runner.
  - `scripts/`: `keys-generate.ts`, `seed.ts`, `verify.ts`, `make-pdf.ts`, `record-demo.ts`.
  - `docs/` & `demo/`: documentation, PDF, screenshots, decisions, threat model, API reference, demo video & captions.
- **Non-negotiable rules:**
  - TypeScript `strict: true`. Validate every API input with `zod`.
  - No real personal data. Only synthetic personas (Aarav Rao, Meera Nair, Kabir Shah).
  - No secrets in git. Keep `.env.example` placeholder-only. Run `git grep -nE "PRIVATE_KEY|sk_live|rzp_live"` before pushes.
  - Label every simulated component honestly in UI and docs (`Simulated chain`, `MOCK PAYMENT`, `SAMPLE DATA`, `Simulated reader`).
  - Persistent disclaimer footer: *"Prototype built for a hackathon. Uses synthetic sample data. Not affiliated with UIDAI or the Government of India."*
  - Run `pnpm verify` before finishing major work.
