import { describe, expect, it } from "vitest";
import {
  extractDobFromText,
  extractLast4FromText,
  extractNameFromText,
  findSuspiciousOcrFlags,
} from "./doc-analyzer";
import {
  evaluateDocumentUpload,
  formatSafetySummary,
  parsePolicyCommand,
} from "./guard-agent";
import {
  buildQrPayload,
  calculateAge,
  formatCountdown,
  generateVerifyCode,
  isAdultFromDob,
  maskLast4,
  normalizeUsername,
  parseQrPayload,
} from "./identity";

describe("identity record helpers", () => {
  it("normalizes usernames cleanly for search", () => {
    expect(normalizeUsername("  Aarav   Rao ")).toBe("aarav rao");
  });

  it("calculates exact age and 18+ status across birthday boundaries", () => {
    const ref = new Date("2026-05-15T00:00:00Z");
    expect(calculateAge("2008-05-15", ref)).toBe(18);
    expect(isAdultFromDob("2008-05-15", ref)).toBe(true);
    expect(calculateAge("2008-05-16", ref)).toBe(17);
    expect(isAdultFromDob("2008-05-16", ref)).toBe(false);
    expect(calculateAge("invalid", ref)).toBeNull();
    expect(calculateAge("2000-02-30", ref)).toBeNull();
  });

  it("generates unambiguous uppercase verification codes", () => {
    const code = generateVerifyCode(6);
    expect(code).toHaveLength(6);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });

  it("round-trips QR payload and supports plain code input", () => {
    const payload = buildQrPayload({
      id: "rec_123",
      username: "Aarav Rao",
      verifyCode: "AB34CD",
      isAdult: true,
      codeExpiresAt: 1800000000,
    });
    expect(parseQrPayload(payload)).toEqual({
      code: "AB34CD",
      id: "rec_123",
      name: "Aarav Rao",
    });
    expect(parseQrPayload("ab34cd")).toEqual({ code: "AB34CD" });
    expect(parseQrPayload("")).toBeNull();

    const urlPayload = buildQrPayload(
      {
        id: "rec_123",
        username: "Aarav Rao",
        verifyCode: "AB34CD",
        isAdult: true,
        codeExpiresAt: 1800000000,
      },
      "https://example.vercel.app",
    );
    expect(urlPayload).toBe("https://example.vercel.app/verify?code=AB34CD&auto=1");
    expect(parseQrPayload(urlPayload)).toEqual({ code: "AB34CD" });
  });

  it("formats countdown and masks last 4 digits", () => {
    expect(formatCountdown(125, 0)).toBe("2:05");
    expect(formatCountdown(10, 50)).toBe("0:00");
    expect(maskLast4("4821")).toBe("•••• •••• 4821");
    expect(maskLast4(null)).toBe("Not stored");
  });

  it("extracts DOB, name, and masked last-4 digits from OCR text", () => {
    const sampleOcr = `
      Government of India
      Aarav Rao
      DOB: 14/03/2004
      MALE
      XXXX XXXX 4821
    `;
    expect(extractDobFromText(sampleOcr)).toBe("2004-03-14");
    expect(extractNameFromText(sampleOcr)).toBe("Aarav Rao");
    expect(extractLast4FromText(sampleOcr)).toBe("4821");
    expect(extractDobFromText("Year of Birth: 1998")).toBe("1998-01-01");
    expect(extractDobFromText("DOB : 14 / O3 / 2OO4")).toBe("2004-03-14");
    // Passport month-name dates: picks oldest date (DOB), ignores Issue & Expiry
    expect(
      extractDobFromText("PASSPORT\n14 MAR 2003\nISSUE 10 AUG 2024\nEXPIRY 09 AUG 2034"),
    ).toBe("2003-03-14");
    // Synthetic passport MRZ line 2 (YYMMDD = 030314)
    expect(extractDobFromText("P123456789IND0303145M3408091<<<<<<<<<<<<02")).toBe(
      "2003-03-14",
    );
    expect(extractDobFromText("no date here")).toBeNull();
    expect(findSuspiciousOcrFlags("SAMPLE AADHAAR 1234 5678 9012")).toEqual(
      expect.arrayContaining(["sample", "1234 5678 9012"]),
    );
    expect(findSuspiciousOcrFlags("SHUTTERSTOCK TEMPLATE")).toEqual(
      expect.arrayContaining(["shutterstock", "template"]),
    );
    expect(findSuspiciousOcrFlags("Clean real card")).toEqual([]);
  });

  it("triages documents and parses Guard Agent policy commands", () => {
    const autoOk = evaluateDocumentUpload(
      {
        verdict: "real",
        label: "Document Appears Real",
        reasons: [],
        extractedDob: "2002-04-10",
        suggestedName: "Aarav Rao",
        extractedLast4: "4821",
        metadataFlags: [],
        elaAnomaly: false,
        syntheticTexture: false,
        checks: { metadata: "pass", ela: "pass", texture: "pass", ocr: "pass" },
      },
      true,
    );
    expect(autoOk.decision).toBe("AUTO_APPROVE");

    const escalate = evaluateDocumentUpload(
      {
        verdict: "suspicious",
        label: "Suspected AI-Generated / Tampered Document",
        reasons: ["Metadata flagged photoshop."],
        extractedDob: "2002-04-10",
        suggestedName: "Test",
        extractedLast4: null,
        metadataFlags: ["photoshop"],
        elaAnomaly: false,
        syntheticTexture: false,
        checks: { metadata: "fail", ela: "pass", texture: "pass", ocr: "pass" },
      },
      true,
    );
    expect(escalate.decision).toBe("ESCALATE_STAFF");

    expect(parsePolicyCommand("allow 21+ only tonight")).toMatchObject({
      action: "set_policy",
      policy: "restricted_21",
    });
    expect(parsePolicyCommand("school mode")).toMatchObject({
      action: "set_policy",
      policy: "school_all",
    });
    expect(parsePolicyCommand("show safety summary")).toMatchObject({
      action: "show_summary",
    });
    expect(
      formatSafetySummary({
        totalRegistered: 10,
        returningGuests: 4,
        totalVisits: 9,
        adultEligible: 8,
        verifiedByPhone: 3,
        consumedCodes: 3,
      }),
    ).toContain("0 documents exposed");
  });
});
