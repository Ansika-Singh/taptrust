import type { DocumentAnalysisResult } from "./doc-analyzer";
import type { VenuePolicy } from "./identity";

export type AgentDecision = "AUTO_APPROVE" | "REQUEST_RECAPTURE" | "ESCALATE_STAFF";

export interface GuardDocumentVerdict {
  decision: AgentDecision;
  riskLevel: "low" | "medium" | "high";
  headline: string;
  explanation: string;
  nextAction: string;
}

/**
 * Guard Agent — Document Triage
 * Evaluates ONLY boolean/forensic signals (never stores or leaks raw PII).
 */
export function evaluateDocumentUpload(
  analysis: DocumentAnalysisResult,
  hasFaceImage: boolean,
): GuardDocumentVerdict {
  if (analysis.verdict === "suspicious") {
    return {
      decision: "ESCALATE_STAFF",
      riskLevel: "high",
      headline: "Escalate to Staff — Possible Tampered or AI Document",
      explanation:
        analysis.reasons[0] ??
        "Forensic screening detected anomalies that do not match an unaltered photo.",
      nextAction:
        "Record save is blocked. Ask the guest to present an original physical ID or issuer-signed DigiLocker copy.",
    };
  }

  if (!analysis.extractedDob) {
    return {
      decision: "REQUEST_RECAPTURE",
      riskLevel: "medium",
      headline: "Request Re-Capture — Date of Birth Not Readable",
      explanation:
        "OCR could not clearly read the Date of Birth area on this image, so age cannot be verified automatically.",
      nextAction:
        "Retake a brighter, sharper photo of the front of the ID card with no glare over the Date of Birth.",
    };
  }

  if (!hasFaceImage) {
    return {
      decision: "REQUEST_RECAPTURE",
      riskLevel: "medium",
      headline: "Request Re-Capture — Face Photo Needed",
      explanation:
        "The document passed screening, but a clear face crop is required for future returning-guest verification.",
      nextAction: "Adjust the crop sliders around the person's face before saving.",
    };
  }

  return {
    decision: "AUTO_APPROVE",
    riskLevel: "low",
    headline: "Auto-Approve — Ready to Seal Record",
    explanation:
      "All forensic checks passed (metadata clean, ELA passed, natural texture) and DOB was read automatically from the card.",
    nextAction:
      "Save once. On all future visits the guest only needs name search, face check, and a one-time QR code.",
  };
}

export interface DocTypeSummary {
  docType: string;
  total: number;
  adult18Plus: number;
  under18: number;
  visits: number;
}

export interface GuardSummaryStats {
  totalRegistered: number;
  returningGuests: number;
  totalVisits: number;
  adultEligible: number;
  under18Count?: number;
  over21Count?: number;
  verifiedByPhone: number;
  consumedCodes: number;
  activeUnusedCodes?: number;
  byDocType?: DocTypeSummary[];
}

export function formatSafetySummary(stats: GuardSummaryStats): string {
  return `${stats.totalRegistered} registered (${stats.adultEligible} are 18+) · ${stats.returningGuests} returning (${stats.totalVisits} visits) · ${stats.verifiedByPhone} phone-verified · ${stats.consumedCodes} one-time codes used · 0 documents exposed`;
}

export type PolicyCommandResult =
  | { action: "set_policy"; policy: VenuePolicy; reply: string }
  | { action: "show_summary"; reply: string }
  | { action: "help"; reply: string };

/**
 * Local plain-English command parser for the Venue Policy Copilot.
 * Zero external API keys, zero PII sent anywhere.
 */
export function parsePolicyCommand(raw: string): PolicyCommandResult {
  const text = raw.trim().toLowerCase();
  if (!text) {
    return {
      action: "help",
      reply: 'Try: "allow 21+ only", "hotel 18+ mode", "school mode", or "safety summary".',
    };
  }

  if (/\b(21|21\+|club|bar|liquor|restricted|lounge)\b/.test(text)) {
    return {
      action: "set_policy",
      policy: "restricted_21",
      reply: "Guard Agent switched gate policy to Restricted Venue (21+ required).",
    };
  }

  if (/\b(school|college|campus|student|all\s*ages|library|hostel)\b/.test(text)) {
    return {
      action: "set_policy",
      policy: "school_all",
      reply: "Guard Agent switched gate policy to School / College (registered + face match).",
    };
  }

  if (/\b(18|18\+|hotel|event|concert|adult|reset|default)\b/.test(text)) {
    return {
      action: "set_policy",
      policy: "hotel_18",
      reply: "Guard Agent switched gate policy to Hotel / Event (18+ required).",
    };
  }

  if (/\b(summary|report|stats|audit|how\s*many|count|returning|safe|safety)\b/.test(text)) {
    return {
      action: "show_summary",
      reply: "Refreshed live privacy-safe safety summary from the database.",
    };
  }

  return {
    action: "help",
    reply:
      'Command not recognized. Try: "21+ only tonight", "hotel 18+ mode", "school mode", or "safety summary".',
  };
}
