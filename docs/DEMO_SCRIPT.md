# TapTrust Demo Script (Voice-Over Narration)

Target length: **3:30 – 4:15**. Tone: clear, confident, second-person, zero unnecessary jargon.

## 0:00 – 0:20 | The Problem & Pitch
> "Every hostel gate, gym, and locker still asks you to flash or photocopy your entire ID card — exposing your name, photo, home address, and full ID number just to prove one simple fact. **TapTrust** flips that around: prove a claim, never your identity."

## 0:20 – 0:45 | Owner Dashboard
> "As a space owner, you open the TapTrust Owner Dashboard. Here is *Hostel Gate A*. Its policy only asks for two things: age 18+ and membership in `hostel-a`. You pair any ESP32 reader — or our browser simulator — with a one-time pairing code."

## 0:45 – 1:15 | Wallet Onboarding & Minimal Claims
> "Now switch to your phone wallet. You set a PIN — your private key is encrypted right inside your browser with AES-GCM. Next, you import a sample signed e-KYC file for Aarav. The issuer verifies the XMLDSig signature in memory, issues minimal yes/no claims, and immediately discards the XML. Your Aadhaar number is never stored."

## 1:15 – 1:30 | Group Invite & Grant Credential
> "The owner sends an invite link for `hostel-a`. You accept it in one tap, and your wallet receives a signed access grant tied to your device key."

## 1:30 – 2:00 | Consent Screen & GRANTED
> "At the gate, the reader shows a short relay code and QR. Before sharing anything, your wallet verifies the reader's signature and shows a crystal-clear consent screen: exactly what the door **will** learn — age 18+ and group membership — and what it **will not** learn. Tap Approve, and within a second the door flashes **GRANTED**."

## 2:00 – 2:20 | Policy Enforcement: Meera & Kabir
> "Try Meera, who is 17: **DENIED** with `ERR_CLAIM_FAIL`. Try Kabir, an adult without a group grant: **DENIED** with `ERR_GRANT_MISSING`. Every denial gives a precise, plain-language reason."

## 2:20 – 2:40 | Instant Revocation
> "Back in the owner dashboard, revoke Aarav's grant. A new revocation Merkle snapshot is published immediately. Once the reader refreshes its policy, Aarav's very next tap is **DENIED** with `ERR_REVOKED`."

## 2:40 – 3:00 | Offline-First Edge Verification
> "What if Wi-Fi drops at the gate? Toggle **Simulate network loss**. The reader continues verifying passes offline from its cached signed policy and queues hash-chained logs locally. Restore the network and everything syncs cleanly."

## 3:00 – 3:25 | Smart Locker Metering & Receipt
> "At *Smart Locker 07*, an approved tap starts a metered session at ₹2 per minute. End the session, pay via the demo mock UPI sheet, and both sides receive a server-signed receipt whose hash is logged in the audit chain."

## 3:25 – 3:50 | Merkle Anchoring & Tamper Detection
> "In the Audit tab, unanchored events are bundled into a SHA-256 Merkle root and anchored to the ledger. Click any event to verify its mathematical inclusion proof directly in your browser — and toggle **Simulate tampering** to watch verification instantly fail."

## 3:50 – 4:10 | Architecture & Closing
> "TapTrust runs the exact same verification logic in TypeScript, our browser simulator, and our ESP32 firmware. Built by Team Dreamers — Ansika Singh and Bishnu Kumar Sardar — CIT Bengaluru, for *Smartify the Physical World*."
