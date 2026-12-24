# TapTrust Threat Model & Security Architecture

## Security Goals
1. **Data minimization & privacy:** No Aadhaar numbers, DOBs, photos, or names stored on servers, readers, or on-chain. Only per-device unlinkable pseudonyms appear in audit logs.
2. **Offline resistance & replay protection:** Passes are signed by the holder's Ed25519 key, bound to `aud` (device ID) and a single-use random `nonce`, expiring in 30 seconds.
3. **Reader authenticity:** Wallets verify the device's `ttch1` challenge signature against the reader's public key before disclosing any claims.
4. **Tamper-evident auditing:** Per-device hash-chained events (`prevHash -> hash`) are anchored as SHA-256 Merkle roots. Altering a single byte breaks inclusion proof verification.

## Threat Matrix & Mitigations

| Threat | Mitigation |
|---|---|
| Stolen pass replayed at the same door | Nonce-bound challenge + `nonceStore` check (`ERR_REPLAY`) + 30 s TTL (`ERR_EXPIRED`). |
| Pass intercepted and reused at another door | Audience check `pass.aud == deviceId` (`ERR_AUD`). |
| Fake reader phishing user claims | Wallet verifies `ttch1` Ed25519 signature against `/api/devices/:id/public` before consent screen. |
| Forged or altered e-KYC XML (e.g., changing DOB) | Server verifies RSA-SHA256 XMLDSig against trusted certificates (`ERR_XMLDSIG_INVALID`) before deriving claims. |
| Forged or swapped selective disclosure | Each claim is salted and hashed (`b64url(sha256(disclosure))`) and verified against the signed credential's `sd` array (`ERR_CLAIM_INVALID`). |
| Revoked member still trying to enter | Policy bundles include versioned revocation snapshots with Merkle roots; readers reject revoked IDs (`ERR_REVOKED`). |
| Stale reader offline indefinitely | `offlineMaxAgeSec` (default 24 h) enforced on both policy and revocation timestamps (`ERR_STALE_POLICY`). Unknown NTP clock fails closed. |
| Cross-device user tracking in logs | Events store `b64url(sha256(holderPub || deviceId)[0..16])` — unlinkable across readers. |
| Compromised owner API / unauthorized anchor | Owner routes require HMAC-SHA256 signed `HttpOnly` cookie; device routes require Ed25519 request signatures within ±120 s. |
| Live payment keys accidentally deployed | `RazorpayTestPaymentProvider` explicitly throws if `RAZORPAY_KEY_ID` starts with `rzp_live_`. |
|Tampering with historical audit log | Event hash chains + Merkle root anchoring + client-side verifier on `/owner/audit` and `/verify`. |

## Known Limitations (Prototype)
- In-memory token-bucket rate limiter does not share state across serverless instances (use Redis/Upstash in multi-region production).
- Demo e-KYC verification trusts a synthetic self-signed RSA certificate (`assurance: "sample"`).
- Relay transport (`POST /api/relay`) is a server-mediated demo stand-in for physical BLE GATT; end-to-end cryptographic authenticity of challenges and passes still prevents the relay from forging or tampering with payloads.
- Default `OWNER_PASSCODE=demo1234` must be rotated via environment variables in real deployments.
