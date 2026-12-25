# TapTrust

> **Upload once. Never re-upload again.** Simple consent-first 18+ and face verification wallet — returning guests search their saved name, confirm their face first, and unlock a one-time QR & verification code while keeping all document details secret.

Built by **Team Dreamers** (Ansika Singh, Bishnu Kumar Sardar), **CIT Bengaluru**.

- **Live Demo:** https://taptrust-wine.vercel.app
- **Repository:** https://github.com/Ansika-Singh/taptrust

---

## How It Works (3 Simple Steps)

1. **Upload Document Image Once (`/upload`)**
   - Upload an ID card image (JPG, PNG, or WebP — **no XML required**).
   - Adjust the **face crop sliders** (or upload a separate cropped face photo) to extract the guest's face reference.
   - Enter **User Name**, **Document Type** (Aadhaar Card, PAN Card, Passport, Driving Licence, Student ID), **Date of Birth** (18+ calculated automatically), and optional **Last 4 Digits**.
   - Includes **Try Sample (18+)** and **Try Sample (Under 18)** buttons for instant synthetic testing.

2. **Returning Guest Check-In (`/wallet`) — No Re-upload Needed**
   - **Step 1 — Search saved user name:** Fast indexed search built to scale for **1,000+ registered guests**. Shows total registered count and `Returning · N visits` badges with **no document image or ID details loaded**.
   - **Step 2 — Face Recognition First:** QR code and verification code remain **locked** until the guest matches their live camera selfie (or uploaded selfie) against their saved face portrait.
   - **Step 3 — Unlock 18+ QR & Code:** On a match, records the visit (`visitCount + 1`), generates a fresh 5-minute **QR code** and **6-character verification code**, and shows only `18+` status.

3. **Zero-Exposure Desk Verifier (`/verify`)**
   - Verify a guest by **Enter Code**, **Scan QR** (webcam via `jsqr` or uploaded QR image), or **Search Name**.
   - Shows **`18+ VERIFIED` / `UNDER 18` / `CODE EXPIRED`**, guest visit count, and optional live face confirmation at the desk.
   - **Document details stay sealed:** ID card image, date of birth, exact age, and document number are never returned by search, wallet, or verify APIs.

---

## Privacy & Security Guarantee

| Data | Shared at Check-In / Verify? | Where Stored |
|---|---|---|
| 18+ Eligible (`true` / `false`) | Yes | Returned via API |
| One-time QR & 6-char Code (5 min TTL) | Yes | Generated after face match |
| Returning Visit Count | Yes | Incremented on check-in |
| Cropped Face Reference | Single-guest `/face` endpoint only | Never included in list search |
| Full ID Document Image | **Never exposed** | Sealed in database |
| Date of Birth & Exact Age | **Never exposed** | Sealed in database |
| Document Last 4 Digits | **Never exposed** | Sealed in database |

---

## API Routes

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/records?q=&limit=` | Lightweight username search (returns safe DTOs + `totalCount`) |
| `POST` | `/api/records` | Save a new one-time document image record |
| `GET` | `/api/records/[id]` | Fetch safe public record view (no document details) |
| `DELETE` | `/api/records/[id]` | Delete a saved record |
| `GET` | `/api/records/[id]/face` | Fetch cropped face reference only for selected guest |
| `POST` | `/api/records/[id]/checkin` | Record check-in after face match & generate fresh 5-min code |
| `POST` | `/api/records/[id]/code` | Rotate/refresh verification code |
| `GET` | `/api/records/verify?code=` | Zero-exposure verification lookup by 6-char code |

---

## Quick Start (Local)

```bash
pnpm install
node node_modules/next/dist/bin/next dev apps/web --webpack --port 3000
```

Open `http://localhost:3000`.

*(Uses in-process PGlite automatically when `DATABASE_URL` is not set; uses Neon Postgres in production.)*

---

## Testing & Build

```bash
# Unit tests (identity helpers + existing web tests)
node node_modules/vitest/vitest.mjs run --root apps/web

# Production build (webpack)
node node_modules/next/dist/bin/next build apps/web --webpack
```

---

## Honest Disclosures

| Component | Mode | Label Shown |
|---|---|---|
| Identity Documents | Synthetic sample ID cards for testing | `SAMPLE DATA` |
| Face Verification | Client-side canvas image similarity (brightness, edges, tone, perceptual hash) | `Browser demo check` |
| Database | PGlite locally / Neon Postgres in production | `/api/health` |

---

## Team & License

**Team Dreamers** — Ansika Singh & Bishnu Kumar Sardar · CIT Bengaluru · MIT License

*Disclaimer: Prototype built for a hackathon. Uses synthetic sample data. Not affiliated with UIDAI or the Government of India.*
