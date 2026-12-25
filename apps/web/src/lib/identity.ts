export const DOC_TYPES = [
  "Aadhaar Card",
  "PAN Card",
  "Passport",
  "Driving Licence",
  "Student ID",
] as const;

export type DocType = (typeof DOC_TYPES)[number];

export const DOC_REQUIREMENTS: Record<
  DocType,
  { requiresBack: boolean; frontLabel: string; backLabel: string; hint: string }
> = {
  "Aadhaar Card": {
    requiresBack: true,
    frontLabel: "Front Side (Photo, Name & DOB)",
    backLabel: "Back Side (Address & QR)",
    hint: "Front photo is accepted if DOB is readable. Back photo is optional (required only if DOB is missing on front).",
  },
  "Driving Licence": {
    requiresBack: true,
    frontLabel: "Front Side (Photo, Name & DOB)",
    backLabel: "Back Side (Validity & Details)",
    hint: "Front photo is accepted if DOB is readable. Back photo is optional (required only if DOB is missing on front).",
  },
  "Student ID": {
    requiresBack: true,
    frontLabel: "Front Side (Photo & Name)",
    backLabel: "Back Side (DOB / Validity / Seal)",
    hint: "Front photo is accepted if DOB is readable. Back photo is required if DOB is printed on the back.",
  },
  "PAN Card": {
    requiresBack: false,
    frontLabel: "Front Side (Photo, Name & DOB)",
    backLabel: "",
    hint: "Only the front photo is needed for PAN Card.",
  },
  Passport: {
    requiresBack: false,
    frontLabel: "Bio-Data Page (Photo, Name, DOB & MRZ)",
    backLabel: "",
    hint: "Only the main bio-data page photo is needed for Passport.",
  },
};

export type VenuePolicy = "hotel_18" | "school_all" | "restricted_21";

export const VENUE_POLICIES: Record<
  VenuePolicy,
  { label: string; description: string; minAge: number }
> = {
  hotel_18: {
    label: "Hotel / Event (18+)",
    description: "Requires verified 18+ status",
    minAge: 18,
  },
  school_all: {
    label: "School / College (All Ages)",
    description: "Requires registered record + face match",
    minAge: 0,
  },
  restricted_21: {
    label: "Restricted Venue (21+)",
    description: "Requires verified 21+ status",
    minAge: 21,
  },
};

/**
 * Privacy-safe public view of a saved record.
 * NEVER includes documentImage, dob, exact age, or docLast4.
 */
export interface IdentityRecordDTO {
  id: string;
  username: string;
  isAdult: boolean;
  isOver21?: boolean;
  verifyCode: string;
  codeExpiresAt: number;
  codeUsedAt?: number | null;
  verifiedByPhoneAt?: number | null;
  visitCount: number;
  lastVisitAt: number | null;
  createdAt: number;
}

export const CODE_TTL_SECONDS = 300; // 5 minutes
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function normalizeUsername(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function calculateAge(dob: string, refDate: Date = new Date()): number | null {
  const m = dob.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  const refYear = refDate.getUTCFullYear();
  const refMonth = refDate.getUTCMonth() + 1;
  const refDay = refDate.getUTCDate();

  let age = refYear - year;
  if (refMonth < month || (refMonth === month && refDay < day)) {
    age -= 1;
  }
  if (age < 0 || age > 130) return null;
  return age;
}

export function isAdultFromDob(dob: string, refDate: Date = new Date()): boolean {
  const age = calculateAge(dob, refDate);
  return age !== null && age >= 18;
}

export function generateVerifyCode(length = 6): string {
  let out = "";
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      out += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
    }
    return out;
  }
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

export function buildQrPayload(
  record: {
    id: string;
    username: string;
    verifyCode: string;
    isAdult: boolean;
    codeExpiresAt: number;
  },
  origin?: string,
): string {
  // When an origin is available (browser), encode a real URL so any phone camera
  // can scan it directly and open the "Send & Verify" 18+ page automatically.
  if (origin && /^https?:\/\//i.test(origin)) {
    const cleanOrigin = origin.replace(/\/$/, "");
    return `${cleanOrigin}/verify?code=${encodeURIComponent(record.verifyCode)}&auto=1`;
  }
  return JSON.stringify({
    v: 1,
    app: "TapTrust",
    id: record.id,
    name: record.username,
    code: record.verifyCode,
    age18Plus: record.isAdult,
    exp: record.codeExpiresAt,
  });
}

export function parseQrPayload(raw: string): { code: string; id?: string; name?: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Support URL QR codes scanned from phone camera (e.g. https://.../verify?code=AB34CD&auto=1)
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      const code = url.searchParams.get("code")?.trim().toUpperCase();
      if (code && /^[A-Z0-9]{4,12}$/.test(code)) {
        return { code };
      }
    } catch {
      // ignore invalid URL
    }
  }

  // Support raw 6-char code
  if (/^[A-Za-z0-9]{4,10}$/.test(trimmed)) {
    return { code: trimmed.toUpperCase() };
  }

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (typeof parsed.code === "string" && parsed.code.trim().length > 0) {
      return {
        code: parsed.code.trim().toUpperCase(),
        id: typeof parsed.id === "string" ? parsed.id : undefined,
        name: typeof parsed.name === "string" ? parsed.name : undefined,
      };
    }
  } catch {
    // ignore invalid JSON
  }
  return null;
}

export function formatCountdown(expiresAtSec: number, nowSec: number): string {
  const rem = Math.max(0, expiresAtSec - nowSec);
  const mins = Math.floor(rem / 60);
  const secs = rem % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function maskLast4(last4: string | null | undefined): string {
  if (!last4 || !last4.trim()) return "Not stored";
  return `•••• •••• ${last4.trim().slice(-4)}`;
}
