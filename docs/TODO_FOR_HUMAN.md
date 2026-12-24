# TODO for Human

Items that require human credentials, hardware, or optional production upgrades.

## 1. PlatformIO (ESP32 firmware compilation) — *Optional (5 min)*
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
  pio device monitor
  ```
- Provision over serial:
  `provision <WIFI_SSID> <WIFI_PASS> <SERVER_URL> <PAIRING_CODE>`

## 2. Live Polygon Amoy On-Chain Anchoring — *Optional (5 min)*
The app defaults to `CHAIN_MODE=simulated` (honestly labeled **Simulated chain** in the UI). To switch to real Polygon Amoy testnet anchoring:
1. Fund a testnet wallet with Amoy POL from the Polygon faucet.
2. Add `AMOY_RPC_URL` and `DEPLOYER_PRIVATE_KEY` to `.env.local`.
3. Deploy the registry: `pnpm contracts:deploy:amoy` (writes address to `docs/deployments.json`).
4. Set `CHAIN_MODE=onchain`, `AMOY_RPC_URL`, `DEPLOYER_PRIVATE_KEY`, and `REGISTRY_ADDRESS` in Vercel environment variables and redeploy.

## 3. Razorpay Test Mode Payments — *Optional (5 min)*
Payments default to `PAYMENT_PROVIDER=mock` (honestly labeled **MOCK PAYMENT**). To enable Razorpay test checkout:
1. Create test API keys (`rzp_test_...`) in the Razorpay Dashboard (Test Mode).
2. Set `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in Vercel environment variables.
3. Point your Razorpay test webhook to `<APP_URL>/api/payments/webhook`.
   *(Note: live keys starting with `rzp_live_` are intentionally rejected.)*

## 4. Real UIDAI Certificate (if applicable) — *Optional*
Demo e-KYC files are signed by a generated synthetic RSA certificate (`assurance: "sample"`). To also trust an official certificate, set `UIDAI_CERT_PEM` in env.
