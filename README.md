# TapTrust

[![CI](https://github.com/bishnu24ise-prog/TapTrust18-/actions/workflows/ci.yml/badge.svg)](https://github.com/bishnu24ise-prog/TapTrust18-/actions/workflows/ci.yml)

> **Upload once. Verify forever — without exposing your ID.**
> Privacy-first `18+` / `21+` age and face verification wallet for hotels, hostels, schools, colleges, and events.

Built by **Team Dreamers** — **Bishnu Kumar Sardar** & **Ansika Singh** · CIT Bengaluru.

- **Live Demo:** https://taptrust-mu.vercel.app
- **Repository:** https://github.com/bishnu24ise-prog/TapTrust18-

---

## Why TapTrust?

Every time you check into a hotel, hostel, or event venue, you are asked to hand over a photocopy or photo of your Aadhaar / ID card — exposing your name, date of birth, address, and ID number over and over.

TapTrust replaces repeated ID photocopies with a **three-step, zero-exposure flow**:
1. **Register once** with an ID photo (no manual DOB input — OCR reads it automatically while 5 forensic layers screen for AI/Canva edits and block underage IDs).
2. **Return anytime** without re-uploading your document — search your name, pass **128-d neural face recognition + liveness**, and unlock a **5-minute, one-time-use QR code**.
3. **Verify instantly** — scan from any phone camera (`Send & Verify 18+`) and watch the laptop Wallet turn green in real time while your ID image, DOB, and ID number remain sealed forever.

---

## System Architecture

```mermaid
flowchart TB
  subgraph Client["Browser / Mobile PWA (Next.js 16 + React 19)"]
    UP["/upload<br/>Take/Upload Front (+ Back if needed)"]
    OCR["In-Browser OCR<br/>tesseract.js (2-Pass Grayscale + MRZ)"]
    FOR["5-Layer Forensic Screening<br/>Metadata · Filename · Watermark · ELA · Texture"]
    GA["Guard Agent<br/>Zero-PII Triage · Policy Copilot · Full Report"]
    WAL["/wallet<br/>Name Search → Face + Liveness → One-Time QR"]
    FACE["@vladmandic/face-api<br/>ResNet-34 128-d + 68-Point Landmarks"]
    VER["/verify<br/>Phone Send & Verify · Desk Scanner · Venue Rules"]
  end

  subgraph Backend["Next.js App Router APIs (Zod Validated)"]
    API_REC["POST /api/records<br/>Enforces 18+ & Blocks AI/Tampered (HTTP 422)"]
    API_SRCH["GET /api/records<br/>Safe DTO Search (No PII / Images)"]
    API_FACE["GET /api/records/:id/face<br/>Single-Guest Cropped Face Only"]
    API_CHK["POST /api/records/:id/checkin<br/>Issues 5-min One-Time Code"]
    API_VER["GET /api/records/verify<br/>Consumes Code & Blocks Replay"]
    API_STAT["GET /api/records/:id/status<br/>Live Dual-Screen Sync (no-store)"]
    API_SUM["GET /api/records/summary<br/>Zero-PII Report by Document Type"]
  end

  subgraph DB["Database (Auto-Migrated)"]
    NEON[("Neon Postgres (Production)<br/>PGlite (Local Dev)")]
  end

  UP --> OCR --> FOR --> GA --> API_REC
  WAL --> API_SRCH
  WAL --> API_FACE --> FACE --> API_CHK
  VER --> API_VER
  WAL -. "polls every 2s" .-> API_STAT
  VER --> API_SUM

  API_REC --> NEON
  API_SRCH --> NEON
  API_FACE --> NEON
  API_CHK --> NEON
  API_VER --> NEON
  API_STAT --> NEON
  API_SUM --> NEON
```

---

## Returning Guest Check-In Flow (Dual-Screen Sync)

```mermaid
sequenceDiagram
  autonumber
  actor Guest
  participant Laptop as Laptop (/wallet)
  participant Server as Next.js API + Neon Postgres
  participant Phone as Phone Camera (/verify?code=...&auto=1)

  Guest->>Laptop: Search saved user name (no document re-upload)
  Laptop->>Server: GET /api/records?q=name (zero PII / images)
  Guest->>Laptop: Look at camera (blink / head-turn liveness)
  Laptop->>Server: GET /api/records/:id/face (cropped face only)
  Note over Laptop: ResNet-34 128-d check<br/>distance <= 0.44 AND cosine >= 0.90
  Laptop->>Server: POST /api/records/:id/checkin
  Server-->>Laptop: Fresh 5-min one-time QR & 6-char code
  Guest->>Phone: Scan QR with phone camera
  Phone->>Guest: Shows "Ready to Send & Verify"
  Guest->>Phone: Tap "Send & Verify 18+"
  Phone->>Server: GET /api/records/verify?code=XXXXXX
  Server->>Server: Mark code_used_at & verified_by_phone_at
  Server-->>Phone: PASSED — Hotel / Event (18+)
  Laptop->>Server: GET /api/records/:id/status (no-store poll)
  Server-->>Laptop: verifiedByPhoneAt set!
  Note over Laptop: Automatically turns green:<br/>VERIFIED ON PHONE — ENTRY ALLOWED
  Note over Server: Any second scan of same code:<br/>ALREADY VERIFIED — ONE-TIME CODE USED
```

---

## Key Features

### 1. One-Time Document Upload (`/upload`)
- **Smart Front & Back Rules:**
  - `PAN Card` & `Passport` → **Front Only** (bio-data page for Passport).
  - `Aadhaar Card`, `Driving Licence`, & `Student ID` → **Front Accepted** if DOB is readable; **Back Required** only if DOB is missing on the front (otherwise optional, still screened if uploaded).
- **Direct Phone Camera Capture:** `Take Photo` (`capture="environment"`) + `Upload Image`.
- **No Manual Date of Birth Input:** 2-pass `tesseract.js` OCR (high-res `1800px` + contrast-enhanced grayscale) extracts numeric dates (`DD/MM/YYYY`), month-name dates (`16 FEB 2005`, picking the oldest date as DOB), OCR digit typos (`O→0`, `I→1`, `S→5`), and **ICAO Passport MRZ** lines (DOB + clean name).
- **5-Layer AI / Canva / Tamper Screening:**
  1. Expanded metadata & filename scan (`chatgpt`, `openai`, `gemini`, `synthid`, `c2pa`, `midjourney`, `dall-e`, `stable diffusion`, `firefly`, `imagen`, `canva`, `photoshop`, `lightroom`, `photopea`, `pixlr`, `fotor`, `gimp`, `picsart`, `snapseed`, `faceapp`, stock sites).
  2. OCR watermark & template text scan (`SAMPLE`, `SPECIMEN`, `DUMMY`, `TEMPLATE`, `FAKE`, `MOCKUP`, `SHUTTERSTOCK`, `ISTOCK`, `FREEPIK`, `1234 5678 9012`, `0000 0000 0000`).
  3. Exact square AI dimension detection (`1024×1024`, `512×512`, `768×768`).
  4. Strict Error Level Analysis (ELA) for pasted/edited DOB text regions.
  5. Synthetic smooth texture detection (absence of natural camera sensor noise).
- **Hard Blocking (Client + Server `HTTP 422`):** Both **Under 18** and **AI / Canva / tampered** documents are strictly rejected with no override button.
- **Issuer-Signed Upgrade Path:** Direct link to `/wallet/onboard` for cryptographic RSA-SHA256 XMLDSig verification (DigiLocker / UIDAI Offline e-KYC).

### 2. Returning Guest Wallet (`/wallet`)
- Fast indexed search built to scale for **1,000+ registered guests** with `totalCount` and visit count badges.
- **Face Recognition First:** QR & code stay **locked** until face check passes.
- **Strict Dual-Metric Neural Matching:** `@vladmandic/face-api` (ResNet-34 128-d embeddings + 68-point landmark alignment) requiring **both** `euclideanDistance <= 0.44` **and** `cosineSimilarity >= 0.90`. Shows `%` **only when `Face Verified`**; otherwise shows clean red **`Not Verified`**.
- **Real-Time Liveness Detection (Anti-Spoofing):** Detects natural eye blinks (Eye Aspect Ratio) or slight head turns from live facial landmarks.
- **Live Dual-Screen Sync:** Turns green automatically when the guest completes verification on their phone.
- **Staff-Protected Delete:** Deleting records requires Staff PIN (`demo1234`, cached per session) + confirmation dialog on both `/upload` and `/wallet`.

### 3. Zero-Exposure Desk Verifier & Guard Agent (`/verify`)
- **3 Lookup Modes:** `Enter Code`, `Scan QR` (webcam via `jsqr` or uploaded QR image), or `Search Name`.
- **One-Time-Use Replay Protection:** Reusing a verified code immediately displays **`ALREADY VERIFIED — ONE-TIME CODE USED`**.
- **Venue / Event Policies:**
  - `Hotel / Event (18+)`
  - `School / College (All Ages)`
  - `Restricted Venue (21+)` *(uses safe boolean `isOver21` — never exposes DOB or exact age)*
- **Zero-PII Guard Agent:**
  - Document triage (`AUTO-APPROVE`, `REQUEST RE-CAPTURE`, `ESCALATE TO STAFF`) with plain-English explanations.
  - Local plain-English policy copilot (`"21+ only tonight"`, `"school mode"`, `"hotel 18+ mode"`, `"safety summary"`).
  - **`Full Report`** dashboard showing KPI cards (`Total Registered`, `18+`, `Under 18`, `21+`, `Returning Guests`, `Total Visits`, `Phone Verified`, **`Documents Exposed: 0`**) and a **breakdown table by document type**.

---

## Privacy & Security Guarantee

| Data | Exposed in Search / Wallet / Verify? | Notes |
|---|---|---|
| `18+` / `21+` Boolean Status | Yes | Computed server-side |
| One-Time QR & 6-Char Code | Yes | 5-min TTL, consumed on first valid scan |
| Returning Visit Count | Yes | Incremented only after face match |
| Cropped Face Reference | Single-guest `/face` endpoint only | Never returned in list search |
| Full ID Document Image | **Never exposed** | Sealed in Neon Postgres |
| Date of Birth & Exact Age | **Never exposed** | Sealed in Neon Postgres |
| Document Last 4 Digits | **Never exposed** | Sealed in Neon Postgres |

---

## API Reference

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Service health & active database mode (`neon-postgres` / `pglite`) |
| `GET` | `/api/records?q=&limit=` | Lightweight username search (safe DTOs + `totalCount`) |
| `POST` | `/api/records` | Save one-time ID record (blocks `suspicious` & Under-18 with `HTTP 422`) |
| `GET` | `/api/records/[id]` | Safe public record view (no PII / images) |
| `DELETE` | `/api/records/[id]` | Permanently delete saved record |
| `GET` | `/api/records/[id]/face` | Cropped face reference only for selected guest |
| `POST` | `/api/records/[id]/checkin` | Record returning visit & issue fresh one-time code |
| `POST` | `/api/records/[id]/code` | Rotate/refresh one-time verification code |
| `GET` | `/api/records/[id]/status` | Live dual-screen sync status (`Cache-Control: no-store`) |
| `GET` | `/api/records/verify?code=` | One-time-use zero-exposure verify & replay protection |
| `GET` | `/api/records/summary` | Zero-PII aggregate stats & breakdown by document type |

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript (`strict`), Tailwind CSS v4, Lucide Icons
- **AI / Computer Vision:** `@vladmandic/face-api` (ResNet-34 128-d embeddings + 68-point landmarks), `tesseract.js` (OCR), `qrcode`, `jsqr`
- **Backend & Validation:** Next.js Route Handlers, Zod
- **Database:** Drizzle ORM with **Neon Postgres** (production, auto-migrated on startup) and **PGlite** (local fallback)
- **Testing & CI:** Vitest (unit tests), ESLint, Playwright (E2E), GitHub Actions

---

## Quick Start (Local Development)

```bash
# 1. Install dependencies
pnpm install

# 2. Start local dev server (uses in-process PGlite automatically)
node node_modules/next/dist/bin/next dev apps/web --webpack --port 3000
```

Open **http://localhost:3000**

- **Demo Staff PIN (for Delete Record):** `demo1234`
- **Production Database:** Connect Neon Postgres on Vercel (supports `DATABASE_URL` or `POSTGRES_URL` automatically; creates the `identity_records` table and columns on first boot).

---

## Testing & Verification

```bash
# Lint entire repository
node node_modules/eslint/bin/eslint.js .

# Unit tests (core: 62 tests, web: 20 tests)
node node_modules/vitest/vitest.mjs run --root packages/core
node node_modules/vitest/vitest.mjs run --root apps/web

# Production build
node node_modules/next/dist/bin/next build apps/web --webpack

# Playwright E2E tests
pnpm e2e
```

---

## Honest Prototype Disclosures

| Component | Mode | Disclosure |
|---|---|---|
| Face Verification | `@vladmandic/face-api` (ResNet-34 128-d, cached in browser) | `AI Face Model (128-d)` |
| Document Screening | `tesseract.js` OCR + 5-layer image forensics *(re-photographed edited screens can defeat image-only heuristics)* | `OCR + Forensic demo` |
| Unforgeable Upgrade Path | Existing RSA-SHA256 XMLDSig verifier at `/wallet/onboard` | `Issuer-Signed XMLDSig` |
| Guard Agent | Local deterministic rule engine (zero API keys, zero PII sent externally) | `Zero-PII Policy & Safety Copilot` |
| Staff Delete Guard | Demo PIN (`demo1234`) cached in `sessionStorage` | Prototype guard |

---

## Team & License

**Team Dreamers** — **Bishnu Kumar Sardar** & **Ansika Singh** · CIT Bengaluru · MIT License

*Disclaimer: Prototype built for a hackathon. Uses synthetic sample data. Not affiliated with UIDAI or the Government of India.*
