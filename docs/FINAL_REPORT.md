# TapTrust — Final Report

## 1. Links & Deliverables
- **GitHub Repository (public):** https://github.com/Ansika-Singh/taptrust
- **Live Vercel Production URL:** https://taptrust-wine.vercel.app (HTTP 200 OK, `/api/health` OK, SSO disabled)
- **Project Documentation PDF:** `docs/TapTrust_Project_Documentation.pdf` (1.28 MB, 8 embedded screenshots)
- **Project Documentation Markdown:** `docs/PROJECT_DOCUMENTATION.md`
- **Demo Video (side-by-side H.264 30fps):** `demo/taptrust-demo.mp4` (2.21 MB)
- **Demo Captions & Script:** `demo/taptrust-demo.srt`, `docs/DEMO_SCRIPT.md`
- **Supporting Docs:** `README.md`, `docs/SECURITY.md`, `docs/API.md`, `docs/DECISIONS.md`, `docs/TODO_FOR_HUMAN.md`, `firmware/README.md`

## 2. What Works (mapped to PART B2 user stories)
- [x] **1. Wallet & e-KYC import:** Creates Ed25519 keypair encrypted in IndexedDB (AES-GCM-256, PBKDF2-SHA256 600,000 iterations). Imports signed sample e-KYC XML, verifies XMLDSig RSA-SHA256, derives minimal claims (`ageOver18`, `ageOver21`, city/state, masked `0000`), discards XML immediately.
- [x] **2. Owner device setup & pairing:** Owner dashboard (`/owner`) creates/configures devices, bumps signed policy versions, and issues pairing codes.
- [x] **3. Invites & grant credentials:** Owner generates member/guest invite tokens; holder accepts via `/wallet/join` and stores signed `ttc1` grant credential.
- [x] **4. Consent-first presentation:** Wallet verifies reader `ttch1` signature, displays explicit **WILL learn / will NOT learn** consent screen, presents 30 s single-use `ttp1` pass. Reader verifies offline with `core.verifyPass` and shows GRANTED/DENIED + exact reason code.
- [x] **5. Revocation:** Owner revokes grants/credentials, immediately publishing a versioned revocation Merkle snapshot; reader denies with `ERR_REVOKED` after policy refresh.
- [x] **6. Offline resilience:** Reader "Simulate Network Loss" toggle keeps verifying from cached signed policy bundle, queues hash-chained events in IndexedDB, and syncs on "Restore Network".
- [x] **7. Metered sessions & receipts:** Locker (`₹2/min`, min `₹5`) & EV charger (`₹12/kWh`, min `₹20`) meter usage, compute integer-paise amounts, accept mock UPI payment (or Razorpay test mode), and issue server-signed `ttr1` receipts whose hash is logged in `SESSION_END`.
- [x] **8. Merkle anchoring & tamper detection:** Owner batches unanchored events into a SHA-256 Merkle root and anchors them; `/owner/audit` and public `/verify` verify inclusion proofs client-side. "Simulate tampering" visibly fails verification.
- [x] **9. Owner dashboard:** Live device stats, policy editor, remote commands (`UNLOCK`/`LOCK`/`REFRESH_POLICY`), member/grant management, revenue ledger, CSV export.

## 3. What Is Simulated (honestly labeled in UI & docs)
- **e-KYC certificate:** Synthetic self-signed RSA-2048 cert (`SAMPLE DATA` watermark). Supports `UIDAI_CERT_PEM`.
- **Blockchain anchoring:** Default `CHAIN_MODE=simulated` hash-chained `chain_ledger` table (`Simulated chain` badge). Full Solidity contract (`TapTrustRegistry.sol`) tested and ready for Polygon Amoy (`CHAIN_MODE=onchain`).
- **UPI payments:** Default `PAYMENT_PROVIDER=mock` (`MOCK PAYMENT`, fake VPA `taptrust@mock`). Supports Razorpay test mode (`rzp_live_` explicitly rejected).
- **Edge reader:** Browser simulator (`/sim/reader/[id]`) runs the same `core.verifyPass()` as ESP32 firmware (`Simulated reader`).
- **BLE transport:** Server-mediated 6-char relay (`BLE stand-in`) in browser demo; full BLE GATT service UUID & framing implemented in `firmware/taptrust-reader`.
- **Production DB:** Live Vercel uses ephemeral `/tmp/taptrust-pglite` fallback until Neon Postgres (`DATABASE_URL`) is attached.
- **ESP32 firmware compile:** Skipped locally because PlatformIO (`pio`) is not installed.

## 4. Test & Build Results
- `packages/core` (`vitest --coverage`): **62 / 62 passed** — **96.64% lines/statements, 90.27% branches, 100% functions**; 18 shared test vectors.
- `contracts` (`hardhat test`): **15 / 15 passed** (`TapTrustRegistry`, gas < 200k).
- `apps/web` (`vitest`): **13 / 13 passed** (XMLDSig, age boundary, tariff math, mock/Razorpay guard, device sig ±120 s).
- `e2e` (`playwright test`): **4 / 4 suites passed** (44.8 s) covering all 8 core user flows.
- `pnpm typecheck`: **Passed** across all 3 TS workspaces.
- `pnpm lint`: **Passed** (0 errors, 0 warnings).
- `pnpm build`: **Passed** (Next.js 16.5.3 Turbopack, 40/40 routes).

## 5. Human TODOs (priority order, each < 5 min)
1. **Attach Neon Postgres on Vercel** (3 min): Vercel project → Integrations → Neon Postgres, then run `pnpm db:migrate && pnpm seed` and upload `.env.local` keys (`SESSION_SECRET`, `ISSUER_PRIVATE_KEY`, `OWNER_ISSUER_PRIVATE_KEY`, `POLICY_PRIVATE_KEY`, `DEMO_EKYC_RSA_*`).
2. **Optional — Compile/Flash ESP32 firmware** (5 min): `pip install platformio`, then `cd firmware/taptrust-reader && pio test -e native && pio run -t upload`.
3. **Optional — Polygon Amoy anchoring** (5 min): Fund Amoy wallet, set `AMOY_RPC_URL` + `DEPLOYER_PRIVATE_KEY`, run `pnpm contracts:deploy:amoy`, set `CHAIN_MODE=onchain` in Vercel.
4. **Optional — Razorpay test mode** (5 min): Add `rzp_test_...` keys and set `PAYMENT_PROVIDER=razorpay`.

## 6. Known Issues & Next Steps
- **Demo video length:** Automated capture is ~1:36 (fast crisp walkthrough covering every flow); human can optionally record voice-over using `docs/DEMO_SCRIPT.md` and splice in a physical ESP32 hardware clip.
- **Rate limiting:** In-memory token bucket is single-instance; swap to Upstash Redis for multi-region scale.
- **Stretch ideas:** WebAuthn biometric wallet unlock, Kannada/Hindi consent screen localization, ESP32-CAM QR transport, scheduled auto-anchor cron.
