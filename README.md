# TapTrust

> **Upload once. Verify forever — without exposing your ID.** Privacy-first 18+ / 21+ and face verification wallet for hotels, hostels, schools, colleges, and events.

Built by **Team Dreamers** (Ansika Singh, Bishnu Kumar Sardar), **CIT Bengaluru**.

- **Live Demo:** *Deploy your own via Vercel (add your URL here)*
- **Repository:** https://github.com/Ansika-Singh/taptrust

---

## How It Works (3 Simple Steps)

### 1. Upload Document Image Once (`/upload`)
- Upload an ID card image (`JPG`, `PNG`, or `WebP` — **no XML required**).
- **No manual Date of Birth input:** In-browser OCR (`tesseract.js`) automatically reads the DOB directly from the card image (and suggests the guest's name and masked last 4 digits).
- **3-Layer Forensic Screening:** Every uploaded image is screened for potential tampering or AI edits using:
  - **Metadata Scan** (checks for editor / AI generator signatures like Photoshop, Canva, GIMP, Midjourney, DALL·E, Stable Diffusion, Firefly, Imagen, etc.)
  - **Error Level Analysis (ELA)** (flags localized JPEG compression mismatches from pasted/edited DOB regions)
  - **Texture Uniformity Check** (flags unnaturally smooth synthetic images)
  - Flagged documents are **blocked client-side and server-side (`HTTP 422`)**.
- **Guard Agent Triage:** Gives an instant plain-English decision (`AUTO-APPROVE`, `REQUEST RE-CAPTURE`, or `ESCALATE TO STAFF`) with the exact next step.
- **Face Photo Crop:** Crop the portrait from the ID card image once (saved securely as the reference for future visits).
- Includes an **upgrade path link** to real **Issuer-Signed XMLDSig** verification (`/wallet/onboard`) for cryptographic DigiLocker / UIDAI Offline e-KYC trust.

### 2. Returning Guest Check-In (`/wallet`) — No Re-upload Needed
- **Step 1 — Search saved user name:** Fast indexed search built to scale for **1,000+ registered guests** with `totalCount` and `Returning · N visits` badges (**no document images or ID details loaded**).
- **Step 2 — Face Recognition + Liveness First:** QR code and verification code stay **locked** until the guest matches their face using:
  - **128-d Neural Face Embeddings** (`@vladmandic/face-api` — ResNet-34 + 68-point facial landmark alignment), tolerant of lighting, pose, and aging (e.g., older ID photos vs current live selfie).
  - **Real-Time Liveness Check (Anti-Spoofing):** Detects natural eye blinks or slight head turns from facial landmarks.
  - **Strict Result:** Shows `%` **only when `Face Verified`**. Otherwise shows a clean red **`Not Verified`** (no misleading partial percentage).
- **Step 3 — One-Time-Use QR & Code Unlocked:** On a match, increments `visitCount` and issues a fresh **5-minute, one-time-use QR code** and **6-character code**.
- **Phone-Camera Scannable QR:** Encodes a real `/verify?code=<CODE>&auto=1` URL. Scanning with any phone camera opens **`Send & Verify 18+`**.
- **Live Dual-Screen Sync:** The laptop Wallet polls `/api/records/[id]/status` every 2 seconds and automatically turns green (**`VERIFIED ON PHONE — ENTRY ALLOWED`**) the moment the phone completes verification.
- **Staff-Protected Delete:** Deleting a saved record requires the Staff PIN (`demo1234`, cached per session) + confirmation dialog on both `/upload` and `/wallet`.

### 3. Zero-Exposure Desk Verifier & Guard Agent (`/verify`)
- **3 Lookup Modes:** **Enter Code**, **Scan QR** (webcam via `jsqr` or uploaded QR image), or **Search Name**.
- **One-Time-Use Replay Protection:** Reusing a scanned QR or code is immediately blocked as **`CODE ALREADY USED — REPLAY BLOCKED`**.
- **Venue / Event Policies:**
  - `Hotel / Event (18+)`
  - `School / College (All Ages)`
  - `Restricted Venue (21+)` *(uses safe boolean `isOver21` — never exposes DOB or exact age)*
- **Guard Agent — Zero-PII Policy Copilot & Full Report:**
  - Type plain-English commands: `"21+ only tonight"`, `"school mode"`, `"hotel 18+ mode"`, or `"safety summary"`.
  - Click **`Full Report`** to see live **zero-PII KPI cards** (`Total Registered`, `18+ Eligible`, `Under 18`, `21+ Eligible`, `Returning Guests`, `Total Visits`, `Phone Verified`, **`Documents Exposed: 0`**) plus a **breakdown table by document type** (`Aadhaar Card`, `PAN Card`, `Passport`, `Driving Licence`, `Student ID`).

---

## Privacy & Security Guarantee

| Data | Shared at Search / Wallet / Verify? | Where Stored |
|---|---|---|
| `18+` / `21+` Boolean Status | Yes | Returned via API |
| One-Time QR & 6-Char Code (5 min TTL) | Yes | Consumed on first valid scan |
| Returning Visit Count | Yes | Incremented after face match |
| Cropped Face Reference | Single-guest `/face` endpoint only | Never returned in list search |
| Full ID Document Image | **Never exposed** | Sealed in database |
| Date of Birth & Exact Age | **Never exposed** | Sealed in database |
| Document Last 4 Digits | **Never exposed** | Sealed in database |

---

## API Routes

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/records?q=&limit=` | Lightweight username search (safe DTOs + `totalCount`) |
| `POST` | `/api/records` | Save one-time ID record (blocks `suspicious` docs with `422`) |
| `GET` | `/api/records/[id]` | Safe public record view (no document details) |
| `DELETE` | `/api/records/[id]` | Permanently delete saved record |
| `GET` | `/api/records/[id]/face` | Cropped face reference only for selected guest |
| `POST` | `/api/records/[id]/checkin` | Record returning visit & issue fresh one-time code |
| `POST` | `/api/records/[id]/code` | Rotate/refresh one-time verification code |
| `GET` | `/api/records/[id]/status` | Lightweight live dual-screen sync status |
| `GET` | `/api/records/verify?code=` | One-time-use zero-exposure verify (`codeUsed` replay block) |
| `GET` | `/api/records/summary` | Zero-PII aggregate stats & breakdown by document type |

---

## Quick Start (Local)

```bash
pnpm install
node node_modules/next/dist/bin/next dev apps/web --webpack --port 3000
```

Open `http://localhost:3000`.

- **Demo Staff PIN (for Delete Record):** `demo1234`
- **Database:** Uses in-process **PGlite** automatically when `DATABASE_URL` is not set; uses **Neon Postgres** in production.

---

## Testing & Verification

```bash
# ESLint (entire repo)
node node_modules/eslint/bin/eslint.js .

# Unit tests (core: 62 tests, web: 20 tests)
node node_modules/vitest/vitest.mjs run --root packages/core
node node_modules/vitest/vitest.mjs run --root apps/web

# Production build (webpack)
node node_modules/next/dist/bin/next build apps/web --webpack

# Playwright E2E tests
pnpm e2e
```

---

## Honest Disclosures

| Component | Mode | Label Shown |
|---|---|---|
| Face Recognition | `@vladmandic/face-api` (ResNet-34 128-d + 68-point landmarks, cached in browser) | `AI Face Model (128-d)` |
| Document Screening | `tesseract.js` OCR + Metadata / ELA / Texture forensics *(not a substitute for issuer signatures)* | `OCR + Forensic demo` |
| Issuer Trust Upgrade | Existing RSA-SHA256 XMLDSig verifier at `/wallet/onboard` | `Issuer-Signed XMLDSig` |
| Guard Agent | Local deterministic rule engine (zero API keys, zero PII sent externally) | `Zero-PII Policy & Safety Copilot` |
| Staff Protection | Demo PIN (`demo1234`) cached per browser session | Prototype guard |
| Database | PGlite locally / Neon Postgres in production | `/api/health` |

---

## Team & License

**Team Dreamers** — Ansika Singh & Bishnu Kumar Sardar · CIT Bengaluru · MIT License

*Disclaimer: Prototype built for a hackathon. Uses synthetic sample data. Not affiliated with UIDAI or the Government of India.*
