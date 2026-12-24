import { jsonError } from "@/lib/api-utils";
import { generateSampleEkycXml, SYNTHETIC_PERSONAS, type PersonaKey } from "@/lib/ekyc";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const personaParam = (req.nextUrl.searchParams.get("persona") || "aarav").toLowerCase();
  if (personaParam !== "aarav" && personaParam !== "meera" && personaParam !== "kabir") {
    return jsonError(
      "ERR_UNKNOWN_PERSONA",
      "Unknown sample persona. Choose aarav, meera, or kabir.",
      400,
    );
  }
  const key = personaParam as PersonaKey;
  const xml = generateSampleEkycXml(key);
  const persona = SYNTHETIC_PERSONAS[key];

  return NextResponse.json({
    synthetic: true,
    assurance: "sample",
    persona: {
      key: persona.key,
      displayName: persona.displayName,
      city: persona.city,
      state: persona.state,
      idLast4: persona.idLast4,
      description: persona.description,
    },
    ekycXml: xml,
  });
}
