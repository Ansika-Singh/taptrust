# TODO for Human

Items that require human credentials, hardware, or optional production upgrades.

## 1. Connect Persistent Neon Postgres on Vercel — *Recommended (3 min)*
The live Vercel app (`https://taptrust-wine.vercel.app`) is currently running cleanly using an ephemeral in-process PGlite fallback (`/tmp/taptrust-pglite`) because no `DATABASE_URL` is connected yet. For persistent production storage across cold starts:
1. Open the Vercel project dashboard: `https://vercel.com/ansika2004s-projects/taptrust/integrations`.
2. Click **Add Integration → Neon Postgres** and attach a free database to the `taptrust` project (`DATABASE_URL` is injected automatically).
3. Run once locally against the production URL:
   ```bash
   pnpm db:migrate
   pnpm seed
   ```
4. Upload your generated production keys from `.env.local` (never commit `.env.local`) and redeploy:
   ```bash
   vercel env add SESSION_SECRET production
   vercel env add ISSUER_PRIVATE_KEY production
   vercel env add OWNER_ISSUER_PRIVATE_KEY production
   vercel env add POLICY_PRIVATE_KEY production
   vercel env add DEMO_EKYC_RSA_PRIVATE_KEY_PEM production
   vercel env add DEMO_EKYC_RSA_CERT_PEM production
   ```

## 2. PlatformIO (ESP32 firmware compilation) — *Optional (5 min)*
`pio` was not installed in this build environment, so the ESP32 firmware and native vector tests under `firmware/taptrust-reader/` were authored without compiling locally. (CI includes a non-blocking `firmware` job.)
- Install PlatformIO: `pip install platformio` (or use the VS Code PlatformIO extension).
- Run native test vectors:
  ```bash
  cd firmware/taptrust-reader
  pio test -e native
  ```
- Compile and flash onto an ESP32 DevKit:
  ```bash
  pio run -t upload
  pio device monitor -b 115200
  ```
- Provision over serial:
  `provision <WIFI_SSID> <WIFI_PASS> <SERVER_URL> <PAIRING_CODE>`

## 3. Live Polygon Amoy On-Chain Anchoring — *Optional (5 min)*
The app defaults to `CHAIN_MODE=simulated` (honestly labeled **Simulated chain** in the UI). To switch to real Polygon Amoy testnet anchoring:
1. Fund a testnet wallet with Amoy POL from the Polygon faucet.
2. Add `AMOY_RPC_URL` and `DEPLOYER_PRIVATE_KEY` to `.env.local`.
3. Deploy the registry: `pnpm contracts:deploy:amoy` (writes address to `docs/deployments.json`).
4. Set `CHAIN_MODE=onchain`, `AMOY_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, and `REGISTRY_ADDRESS` in Vercel environment variables and redeploy.

## 4. Razorpay Test Mode Payments — *Optional (5 min)*
Payments default to `PAYMENT_PROVIDER=mock` (honestly labeled **MOCK PAYMENT**). To enable Razorpay test checkout:
1. Create test API keys (`rzp_test_...`) in the Razorpay Dashboard (Test Mode).
2. Set `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in Vercel environment variables.
3. Point your Razorpay test webhook to `https://taptrust-wine.vercel.app/api/payments/webhook`.
   *(Note: live keys starting with `rzp_live_` are intentionally rejected.)*

## 5. Real UIDAI Certificate (if applicable) — *Optional*
Demo e-KYC files are signed by a generated synthetic RSA certificate (`assurance: "sample"`). To also trust an official certificate, set `UIDAI_CERT_PEM` in env.
