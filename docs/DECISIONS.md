# Architecture & Implementation Decisions

All autonomous decisions made when choices were open or library compatibility required adaptation are recorded here.

## D-001: TypeScript 5.9 & ESLint 9 (instead of TS 7 / ESLint 10)
- **Decision:** Pin `typescript@~5.9.3` and `eslint@^9.39.0`.
- **Alternatives:** TypeScript 7.1.x, ESLint 10.x.
- **Reason:** `eslint-config-next` declares peer dependency `typescript >=4.8.4 <6.1.0`, and `typescript-eslint` + `hardhat` rely on the stable TS 5.x compiler API.

## D-002: Hardhat 2.x + `@nomicfoundation/hardhat-toolbox@6.x`
- **Decision:** Use Hardhat `^2.26.0` with `@nomicfoundation/hardhat-toolbox@^6.1.0` and `@openzeppelin/contracts@^5.4.0`.
- **Alternatives:** Hardhat 3.25.x + toolbox 7.x.
- **Reason:** Hardhat 2 + ethers v6 toolbox provides the most battle-tested Mocha/Chai test runner, TypeChain generation, and local deployment scripting for autonomous CI.

## D-003: `@noble/hashes` v2 import path
- **Decision:** Use `@noble/hashes/sha2.js` (`sha256`) and `@noble/hashes/utils.js` (or standard `Uint8Array` helpers) and `@noble/ed25519` v3 with SHA-512 hash wiring (`hashes.sha512`).
- **Alternatives:** Pinning to `@noble/hashes` v1.
- **Reason:** Spec prefers latest stable packages; v2/v3 are pure ESM with clean `.js` subpath exports.

## D-004: Passkey & Wallet Storage
- **Decision:** Encrypt the holder's Ed25519 private key in IndexedDB using WebCrypto AES-GCM-256 with a PBKDF2-SHA256 derived key (600,000 iterations, random 16-byte salt).
- **Alternatives:** Plaintext localStorage or lower iteration count.
- **Reason:** Meets spec C2 security requirement while working fully offline in mobile browsers.

## D-005: Simulated Chain Ledger (`CHAIN_MODE=simulated`)
- **Decision:** Default `CHAIN_MODE=simulated` backed by the `chain_ledger` Postgres table (hash-chained append-only rows returning `sim_<hex>` tx IDs). Switch seamlessly to `ViemAdapter` when `CHAIN_MODE=onchain`, `AMOY_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, and `REGISTRY_ADDRESS` are present.
- **Alternatives:** Hardhat node required at runtime.
- **Reason:** Allows zero-infra Vercel deployments while preserving full contract ABI/adapter parity and honest "Simulated chain" UI labeling.

## D-006: Database Auto-Fallback (Neon Postgres vs PGlite)
- **Decision:** Single Drizzle Postgres schema. Uses `@neondatabase/serverless` when `DATABASE_URL` is set, and in-process `@electric-sql/pglite` persisted under `.data/pglite` when `DATABASE_URL` is empty.
- **Alternatives:** SQLite in dev + Postgres in prod.
- **Reason:** Eliminates dialect drift between local dev/CI/tests and Neon production.

## D-007: Owner Passcode & Device Auth
- **Decision:** Owner dashboard uses HMAC-SHA256 signed `HttpOnly; SameSite=Lax` cookie (`SESSION_SECRET`) verified with `OWNER_PASSCODE`. Device endpoints verify Ed25519 signatures over `METHOD\nPATH\nTS\nsha256hex(body)` with ±120 s replay window.
- **Alternatives:** Email/password auth tables.
- **Reason:** Matches spec B3/F2 simplicity and avoids storing any personal accounts.

## D-008: Demo PDF & Video Generation
- **Decision:** Use Playwright Chromium `page.pdf()` for `docs/TapTrust_Project_Documentation.pdf`, and Playwright `recordVideo` (desktop 1280×720 + mobile 390×844) composed side-by-side via system/static `ffmpeg` into `demo/taptrust-demo.mp4` + `.srt` captions.
- **Alternatives:** Pandoc/LaTeX or manual screen recording.
- **Reason:** Fully reproducible, zero extra system dependencies beyond Playwright and ffmpeg.
