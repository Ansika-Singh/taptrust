import { XMLParser } from "fast-xml-parser";
import * as crypto from "node:crypto";
import { DOMParser } from "@xmldom/xmldom";
import { SignedXml } from "xml-crypto";
import { BlobReader, TextWriter, ZipReader } from "@zip.js/zip.js";
import { getServerConfig } from "./env";

export type PersonaKey = "aarav" | "meera" | "kabir";

export interface SyntheticPersona {
  key: PersonaKey;
  displayName: string;
  dob: string; // DD-MM-YYYY
  gender: "M" | "F" | "O";
  state: string;
  city: string;
  referenceId: string; // obviously fake
  idLast4: string;
  description: string;
}

export const SYNTHETIC_PERSONAS: Record<PersonaKey, SyntheticPersona> = {
  aarav: {
    key: "aarav",
    displayName: "Aarav Rao",
    dob: "14-03-2004", // 22 years old in 2026
    gender: "M",
    state: "Karnataka",
    city: "Bengaluru",
    referenceId: "0000202601010001",
    idLast4: "0000",
    description: "Adult (22) — meets 18+/21+ claims, receives hostel-a grant",
  },
  meera: {
    key: "meera",
    displayName: "Meera Nair",
    dob: "22-08-2009", // 17 years old in 2026
    gender: "F",
    state: "Karnataka",
    city: "Mysuru",
    referenceId: "0000202601010002",
    idLast4: "0000",
    description: "Minor (17) — denied on ageOver18 claim check",
  },
  kabir: {
    key: "kabir",
    displayName: "Kabir Shah",
    dob: "05-11-2002", // 24 years old in 2026
    gender: "M",
    state: "Maharashtra",
    city: "Pune",
    referenceId: "0000202601010003",
    idLast4: "0000",
    description: "Adult (24), no group grant — denied on grant check",
  },
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Generates a SYNTHETIC Offline e-KYC XML document signed with XMLDSig RSA-SHA256
 * using the configured DEMO certificate (never real UIDAI data).
 */
export function generateSampleEkycXml(personaKey: PersonaKey, privateKeyPem?: string): string {
  const persona = SYNTHETIC_PERSONAS[personaKey];
  const cfg = getServerConfig();
  const keyPem = privateKeyPem ?? cfg.demoEkycPrivateKeyPem;

  const unsignedXml = `<?xml version="1.0" encoding="UTF-8"?>
<OfflinePaperlessKyc referenceId="${escapeXml(persona.referenceId)}" syntheticDemo="true">
  <UidData tkn="DEMO-SYNTHETIC-NOT-UIDAI">
    <Poi name="${escapeXml(persona.displayName)}" dob="${escapeXml(persona.dob)}" gender="${escapeXml(persona.gender)}" />
    <Poa dist="${escapeXml(persona.city)}" state="${escapeXml(persona.state)}" country="India" pc="000000" />
  </UidData>
</OfflinePaperlessKyc>`;

  const sig = new SignedXml({
    privateKey: keyPem,
    signatureAlgorithm: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256",
    canonicalizationAlgorithm: "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
  });
  sig.addReference({
    xpath: "/*[local-name(.)='OfflinePaperlessKyc']",
    transforms: [
      "http://www.w3.org/2000/09/xmldsig#enveloped-signature",
      "http://www.w3.org/TR/2001/REC-xml-c14n-20010315",
    ],
    digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha256",
  });
  sig.computeSignature(unsignedXml);
  return sig.getSignedXml();
}

export interface DerivedEkycClaims {
  ageOver18: boolean;
  ageOver21: boolean;
  residentState: string;
  residentCity: string;
  displayName: string;
  idLast4: string;
}

export function deriveAgeFromDob(dobStr: string, refDate = new Date()): number | null {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(dobStr.trim());
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobStr.trim());
  let day: number;
  let month: number;
  let year: number;
  if (m) {
    day = Number(m[1]);
    month = Number(m[2]);
    year = Number(m[3]);
  } else if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else {
    return null;
  }

  let age = refDate.getUTCFullYear() - year;
  const currentMonth = refDate.getUTCMonth() + 1;
  const currentDay = refDate.getUTCDate();
  if (currentMonth < month || (currentMonth === month && currentDay < day)) {
    age -= 1;
  }
  return age;
}

export interface VerifiedEkycResult {
  ok: true;
  assurance: "sample" | "uidai";
  claims: DerivedEkycClaims;
}

export interface FailedEkycResult {
  ok: false;
  code: string;
  message: string;
}

function normalizeToPublicKeyPem(certOrPubPem: string): string {
  try {
    return crypto.createPublicKey(certOrPubPem).export({ type: "spki", format: "pem" }).toString();
  } catch {
    return certOrPubPem;
  }
}

function verifyXmlAgainstKey(xml: string, certOrPubPem: string): boolean {
  try {
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    const sigNodes = doc.getElementsByTagNameNS("http://www.w3.org/2000/09/xmldsig#", "Signature");
    if (!sigNodes || sigNodes.length === 0) return false;
    const signatureNode = sigNodes[0]!;

    const pubPem = normalizeToPublicKeyPem(certOrPubPem);
    const verifier = new SignedXml({ publicCert: pubPem });
    verifier.loadSignature(signatureNode.toString());
    return verifier.checkSignature(xml);
  } catch {
    return false;
  }
}

export function verifyAndExtractEkyc(
  xml: string,
  options?: { trustedDemoCertPem?: string; trustedUidaiCertPem?: string | null; refDate?: Date },
): VerifiedEkycResult | FailedEkycResult {
  const cfg = getServerConfig();
  const demoCert = options?.trustedDemoCertPem ?? cfg.demoEkycCertPem;
  const uidaiCert = options?.trustedUidaiCertPem !== undefined ? options.trustedUidaiCertPem : cfg.uidaiCertPem;

  let assurance: "sample" | "uidai" | null = null;
  if (uidaiCert && verifyXmlAgainstKey(xml, uidaiCert)) {
    assurance = "uidai";
  } else if (verifyXmlAgainstKey(xml, demoCert)) {
    assurance = "sample";
  }

  if (!assurance) {
    return {
      ok: false,
      code: "ERR_XMLDSIG_INVALID",
      message: "e-KYC XML signature failed verification against trusted certificates.",
    };
  }

  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "" });
  const parsed = parser.parse(xml) as {
    OfflinePaperlessKyc?: {
      referenceId?: string;
      UidData?: {
        Poi?: { name?: string; dob?: string };
        Poa?: { state?: string; dist?: string; vtc?: string };
      };
    };
  };

  const root = parsed.OfflinePaperlessKyc;
  const poi = root?.UidData?.Poi;
  const poa = root?.UidData?.Poa;
  if (!poi?.dob || !poi?.name) {
    return {
      ok: false,
      code: "ERR_EKYC_FIELDS",
      message: "Signed e-KYC XML is missing required Poi attributes (name, dob).",
    };
  }

  const age = deriveAgeFromDob(String(poi.dob), options?.refDate ?? new Date());
  if (age === null || age < 0 || age > 130) {
    return {
      ok: false,
      code: "ERR_EKYC_DOB",
      message: "Could not derive valid age from DOB in signed e-KYC XML.",
    };
  }

  const refId = String(root?.referenceId ?? "0000");
  const last4 = refId.length >= 4 ? refId.slice(0, 4) : "0000";

  return {
    ok: true,
    assurance,
    claims: {
      ageOver18: age >= 18,
      ageOver21: age >= 21,
      residentState: String(poa?.state ?? "Unknown"),
      residentCity: String(poa?.dist ?? poa?.vtc ?? "Unknown"),
      displayName: String(poi.name),
      idLast4: assurance === "sample" ? "0000" : last4,
    },
  };
}

export async function extractXmlFromZipBase64(zipBase64: string, shareCode: string): Promise<string> {
  const bytes = Buffer.from(zipBase64, "base64");
  const blob = new Blob([bytes], { type: "application/zip" });
  const reader = new ZipReader(new BlobReader(blob), { password: shareCode });
  try {
    const entries = await reader.getEntries();
    const xmlEntry = entries.find((e) => !e.directory && e.filename.toLowerCase().endsWith(".xml"));
    if (!xmlEntry || !("getData" in xmlEntry) || typeof xmlEntry.getData !== "function") {
      throw new Error("No XML file found inside zip archive.");
    }
    return await xmlEntry.getData(new TextWriter());
  } finally {
    await reader.close();
  }
}
