"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Crop,
  ImagePlus,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
  ScanFace,
  AlertTriangle,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Badge } from "@/components/UiBits";
import {
  type DocumentAnalysisResult,
  analyzeUploadedDocument,
} from "@/lib/doc-analyzer";
import {
  DOC_TYPES,
  type DocType,
  type IdentityRecordDTO,
  calculateAge,
} from "@/lib/identity";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read image."));
    img.src = src;
  });
}

async function compressDataUrl(file: File, maxWidth = 1000, quality = 0.82): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
  const img = await loadImage(raw);
  const scale = Math.min(1, maxWidth / img.width);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return raw;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}

async function cropSquareFromImage(
  src: string,
  xPct: number,
  yPct: number,
  sizePct: number,
): Promise<string> {
  const img = await loadImage(src);
  const minDim = Math.min(img.width, img.height);
  const side = Math.max(40, (minDim * sizePct) / 100);
  const maxX = Math.max(0, img.width - side);
  const maxY = Math.max(0, img.height - side);
  const sx = (maxX * xPct) / 100;
  const sy = (maxY * yPct) / 100;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return src;
  ctx.drawImage(img, sx, sy, side, side, 0, 0, 256, 256);
  return canvas.toDataURL("image/jpeg", 0.88);
}

function createSyntheticCardDataUrl(
  name: string,
  dob: string,
  last4: string,
  accent: string,
  shirtColor: string,
): { doc: string; face: string } {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext("2d")!;

  // Card background
  ctx.fillStyle = "#FDFCF9";
  ctx.fillRect(0, 0, 640, 400);
  ctx.strokeStyle = "#C8C5B9";
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 634, 394);

  // Header stripe
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 640, 68);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("SAMPLE IDENTITY CARD", 28, 42);
  ctx.font = "bold 14px sans-serif";
  ctx.fillStyle = "#FEF3C7";
  ctx.fillText("SYNTHETIC DEMO — NOT REAL", 408, 40);

  // Photo box (left)
  const px = 36;
  const py = 104;
  const pw = 160;
  const ph = 180;
  ctx.fillStyle = "#E5E7EB";
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = "#9CA3AF";
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, pw, ph);

  // Draw synthetic portrait inside photo box
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.clip();
  // Shoulders
  ctx.fillStyle = shirtColor;
  ctx.beginPath();
  ctx.ellipse(px + pw / 2, py + ph + 10, 68, 66, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head
  ctx.fillStyle = "#E5B89B";
  ctx.beginPath();
  ctx.arc(px + pw / 2, py + 76, 40, 0, Math.PI * 2);
  ctx.fill();
  // Hair
  ctx.fillStyle = "#262321";
  ctx.beginPath();
  ctx.arc(px + pw / 2, py + 62, 41, Math.PI, Math.PI * 2);
  ctx.fill();
  // Eyes
  ctx.fillStyle = "#1F2937";
  ctx.beginPath();
  ctx.arc(px + pw / 2 - 14, py + 74, 4, 0, Math.PI * 2);
  ctx.arc(px + pw / 2 + 14, py + 74, 4, 0, Math.PI * 2);
  ctx.fill();
  // Smile
  ctx.strokeStyle = "#8C5230";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(px + pw / 2, py + 84, 14, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.restore();

  // Details text
  ctx.fillStyle = "#6B7280";
  ctx.font = "600 13px sans-serif";
  ctx.fillText("FULL NAME", 228, 130);
  ctx.fillStyle = "#141619";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText(name, 228, 162);

  ctx.fillStyle = "#6B7280";
  ctx.font = "600 13px sans-serif";
  ctx.fillText("DATE OF BIRTH", 228, 208);
  ctx.fillStyle = "#141619";
  ctx.font = "600 22px monospace";
  ctx.fillText(dob, 228, 236);

  ctx.fillStyle = "#6B7280";
  ctx.font = "600 13px sans-serif";
  ctx.fillText("DOCUMENT NUMBER (MASKED)", 228, 278);
  ctx.fillStyle = "#141619";
  ctx.font = "bold 22px monospace";
  ctx.fillText(`XXXX  XXXX  ${last4}`, 228, 308);

  // Footer strip
  ctx.fillStyle = "#F3F4F6";
  ctx.fillRect(0, 344, 640, 56);
  ctx.fillStyle = "#4B5563";
  ctx.font = "14px sans-serif";
  ctx.fillText("TapTrust Demo Prototype · Not affiliated with UIDAI or Govt of India", 28, 378);

  // Also extract face crop directly
  const fCanvas = document.createElement("canvas");
  fCanvas.width = 256;
  fCanvas.height = 256;
  const fCtx = fCanvas.getContext("2d")!;
  fCtx.drawImage(canvas, px, py + 10, pw, pw, 0, 0, 256, 256);

  return {
    doc: canvas.toDataURL("image/jpeg", 0.9),
    face: fCanvas.toDataURL("image/jpeg", 0.9),
  };
}

export default function UploadPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const faceInputRef = useRef<HTMLInputElement>(null);

  const [username, setUsername] = useState("");
  const [docType, setDocType] = useState<DocType>("Aadhaar Card");
  const [extractedDob, setExtractedDob] = useState<string>("");
  const [docLast4, setDocLast4] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<DocumentAnalysisResult | null>(null);

  const [documentImage, setDocumentImage] = useState<string>("");
  const [faceImage, setFaceImage] = useState<string>("");
  const [customFaceOverride, setCustomFaceOverride] = useState(false);

  // Crop sliders (% values)
  const [cropX, setCropX] = useState(8);
  const [cropY, setCropY] = useState(32);
  const [cropSize, setCropSize] = useState(42);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedRecord, setSavedRecord] = useState<IdentityRecordDTO | null>(null);

  const [records, setRecords] = useState<IdentityRecordDTO[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(true);

  const derivedAge = extractedDob ? calculateAge(extractedDob) : null;
  const derivedAdult = derivedAge !== null && derivedAge >= 18;
  const isSuspicious = analysis?.verdict === "suspicious";

  const loadRecords = useCallback(async () => {
    try {
      const res = await fetch("/api/records");
      const data = (await res.json()) as { ok: boolean; records?: IdentityRecordDTO[] };
      if (data.ok && data.records) setRecords(data.records);
    } catch {
      // ignore initial error
    } finally {
      setLoadingRecords(false);
    }
  }, []);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  // Auto-update face crop preview whenever document or crop sliders change
  useEffect(() => {
    if (!documentImage || customFaceOverride) return;
    let active = true;
    cropSquareFromImage(documentImage, cropX, cropY, cropSize)
      .then((cropped) => {
        if (active) setFaceImage(cropped);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [documentImage, cropX, cropY, cropSize, customFaceOverride]);

  async function handleDocFile(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file (JPG, PNG, or WebP). XML is not needed.");
      return;
    }
    setError(null);
    setAnalysis(null);
    setExtractedDob("");
    setCustomFaceOverride(false);
    setSavedRecord(null);
    setAnalyzing(true);
    try {
      const compressed = await compressDataUrl(file, 1000, 0.85);
      setDocumentImage(compressed);

      const res = await analyzeUploadedDocument(compressed, file);
      setAnalysis(res);

      if (res.extractedDob) {
        setExtractedDob(res.extractedDob);
      }
      if (res.suggestedName && !username.trim()) {
        setUsername(res.suggestedName);
      }
      if (res.extractedLast4) {
        setDocLast4(res.extractedLast4);
      }
    } catch {
      setError("Could not read the uploaded image. Please try another photo.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleCustomFaceFile(file: File | null) {
    if (!file || !file.type.startsWith("image/")) return;
    try {
      const compressed = await compressDataUrl(file, 320, 0.88);
      setFaceImage(compressed);
      setCustomFaceOverride(true);
    } catch {
      setError("Could not read the face photo.");
    }
  }

  function loadDemo(persona: "aarav" | "meera" | "fake") {
    setError(null);
    setSavedRecord(null);
    setCustomFaceOverride(true);
    if (persona === "aarav") {
      const sample = createSyntheticCardDataUrl(
        "Aarav Rao",
        "2004-03-14",
        "4821",
        "#0F5132",
        "#1E3A8A",
      );
      setUsername("Aarav Rao");
      setExtractedDob("2004-03-14");
      setDocType("Aadhaar Card");
      setDocLast4("4821");
      setDocumentImage(sample.doc);
      setFaceImage(sample.face);
      setAnalysis({
        verdict: "real",
        label: "Document Appears Real",
        reasons: [],
        extractedDob: "2004-03-14",
        suggestedName: "Aarav Rao",
        extractedLast4: "4821",
        metadataFlags: [],
        elaAnomaly: false,
        syntheticTexture: false,
      });
    } else if (persona === "meera") {
      const sample = createSyntheticCardDataUrl(
        "Meera Nair",
        "2009-08-22",
        "7390",
        "#8A4B08",
        "#7C2D12",
      );
      setUsername("Meera Nair");
      setExtractedDob("2009-08-22");
      setDocType("Aadhaar Card");
      setDocLast4("7390");
      setDocumentImage(sample.doc);
      setFaceImage(sample.face);
      setAnalysis({
        verdict: "real",
        label: "Document Appears Real",
        reasons: [],
        extractedDob: "2009-08-22",
        suggestedName: "Meera Nair",
        extractedLast4: "7390",
        metadataFlags: [],
        elaAnomaly: false,
        syntheticTexture: false,
      });
    } else {
      const sample = createSyntheticCardDataUrl(
        "Fake Edited Card",
        "1999-01-01",
        "0000",
        "#991B1B",
        "#374151",
      );
      setUsername("Fake Edited Card");
      setExtractedDob("1999-01-01");
      setDocType("Aadhaar Card");
      setDocLast4("0000");
      setDocumentImage(sample.doc);
      setFaceImage(sample.face);
      setAnalysis({
        verdict: "suspicious",
        label: "Suspected AI-Generated / Tampered Document",
        reasons: [
          "Image metadata indicates AI generator or editing software (photoshop, canva).",
          "Compression mismatch detected across regions (possible edited or pasted Date of Birth).",
        ],
        extractedDob: "1999-01-01",
        suggestedName: "Fake Edited Card",
        extractedLast4: "0000",
        metadataFlags: ["photoshop", "canva"],
        elaAnomaly: true,
        syntheticTexture: false,
      });
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedRecord(null);

    if (!documentImage) {
      setError("Please upload your document image first.");
      return;
    }
    if (isSuspicious) {
      setError("This document is flagged as suspected AI-generated or tampered and cannot be saved.");
      return;
    }
    if (!username.trim() || username.trim().length < 2) {
      setError("Please enter your full name (used to search later).");
      return;
    }
    if (!extractedDob || derivedAge === null) {
      setError(
        "Date of Birth could not be automatically read from this image. Please upload a clearer, sharper photo of the document.",
      );
      return;
    }
    if (docLast4 && !/^\d{4}$/.test(docLast4.trim())) {
      setError("Last 4 digits must be exactly 4 numbers (or leave blank).");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          docType,
          dob: extractedDob,
          authenticityStatus: analysis?.verdict ?? "real",
          docLast4: docLast4.trim(),
          documentImage,
          faceImage: faceImage || documentImage,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        error?: string;
        record?: IdentityRecordDTO;
      };
      if (!res.ok || !data.ok || !data.record) {
        setError(data.error ?? "Failed to save record.");
        return;
      }
      setSavedRecord(data.record);
      await loadRecords();
    } catch {
      setError("Network error while saving record.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string, name: string) {
    const confirmed = window.confirm(
      `Delete saved record for "${name}"? This permanently removes the saved document image and face photo.`,
    );
    if (!confirmed) return;
    setError(null);
    try {
      const res = await fetch(`/api/records/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Could not delete record.");
        return;
      }
      setRecords((prev) => prev.filter((r) => r.id !== id));
      if (savedRecord?.id === id) setSavedRecord(null);
    } catch {
      setError("Network error while deleting record.");
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />

      <main className="tt-container flex-1 py-8 sm:py-12">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <Badge tone="amber">SAMPLE DATA · Image Upload (No XML)</Badge>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#141619]">
              Upload Document &amp; Save Record
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#4A5160] sm:text-base">
              Upload your ID card image (like Aadhaar Card), select the face photo from the card,
              enter your name and date of birth, and save it as a record.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => loadDemo("aarav")}
              className="tt-btn-secondary py-2 text-xs sm:text-sm"
            >
              <Sparkles className="h-4 w-4 text-[#0F5132]" />
              Try Sample (18+)
            </button>
            <button
              type="button"
              onClick={() => loadDemo("meera")}
              className="tt-btn-secondary py-2 text-xs sm:text-sm"
            >
              <Sparkles className="h-4 w-4 text-[#8A4B08]" />
              Try Sample (Under 18)
            </button>
            <button
              type="button"
              onClick={() => loadDemo("fake")}
              className="tt-btn-danger py-2 text-xs sm:text-sm"
            >
              <ShieldAlert className="h-4 w-4" />
              Try Fake / AI Card
            </button>
          </div>
        </div>

        {/* Success Banner */}
        {savedRecord ? (
          <div className="mt-6 rounded-2xl border border-[#B8D9C8] bg-[#E8F3EE] p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#0F5132]" />
                <div>
                  <h2 className="text-base font-bold text-[#0F5132]">
                    Record saved for {savedRecord.username}!
                  </h2>
                  <p className="mt-1 text-sm text-[#141619]">
                    Status:{" "}
                    <strong>{savedRecord.isAdult ? "18+ Eligible" : "Under 18"}</strong> · Document
                    is now sealed — on return visits, just search{" "}
                    <strong>{savedRecord.username}</strong> in the Wallet!
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/wallet?q=${encodeURIComponent(savedRecord.username)}`}
                  className="tt-btn-primary py-2 text-sm"
                >
                  <Wallet className="h-4 w-4" />
                  Open in Wallet
                </Link>
                <Link
                  href={`/verify?q=${encodeURIComponent(savedRecord.username)}`}
                  className="tt-btn-dark py-2 text-sm"
                >
                  <ScanFace className="h-4 w-4" />
                  Verify Face
                </Link>
              </div>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="mt-6 flex items-center gap-2.5 rounded-xl border border-[#F3C4C4] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        ) : null}

        {/* Main Form */}
        <form onSubmit={handleSave} className="mt-8 grid gap-6 lg:grid-cols-12">
          {/* Left: Document Upload + Face Crop */}
          <div className="space-y-6 lg:col-span-7">
            <div className="tt-card p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#141619]">1. Upload Document Image</h2>
                <span className="text-xs text-[#6C7382]">JPG, PNG, or WebP</span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleDocFile(e.target.files?.[0] ?? null)}
              />

              {!documentImage ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void handleDocFile(e.dataTransfer.files?.[0] ?? null);
                  }}
                  className="mt-4 flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#C8C5B9] bg-[#F9F8F5] px-6 py-14 text-center transition hover:border-[#0F5132] hover:bg-[#E8F3EE]/40"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#0F5132] shadow-xs ring-1 ring-[#DFDDD4]">
                    <ImagePlus className="h-6 w-6" />
                  </span>
                  <span className="mt-4 text-base font-semibold text-[#141619]">
                    Click to upload ID document image
                  </span>
                  <span className="mt-1 text-sm text-[#6C7382]">
                    or drag &amp; drop an Aadhaar card / ID photo here
                  </span>
                </button>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="overflow-hidden rounded-xl border border-[#DFDDD4] bg-[#F4F3EF]">
                    <img
                      src={documentImage}
                      alt="Uploaded document preview"
                      className="max-h-80 w-full object-contain"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="tt-btn-secondary py-2 text-xs sm:text-sm"
                    >
                      <Upload className="h-4 w-4" />
                      Replace Image
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDocumentImage("");
                        setFaceImage("");
                        setCustomFaceOverride(false);
                      }}
                      className="text-xs font-medium text-[#991B1B] hover:underline"
                    >
                      Remove image
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Face Photo Crop */}
            {documentImage ? (
              <div className="tt-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-[#141619]">
                    <Crop className="h-5 w-5 text-[#0F5132]" />
                    2. Face Photo from Document
                  </h2>
                  <input
                    ref={faceInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleCustomFaceFile(e.target.files?.[0] ?? null)}
                  />
                  <button
                    type="button"
                    onClick={() => faceInputRef.current?.click()}
                    className="text-xs font-semibold text-[#0F5132] hover:underline"
                  >
                    Or upload cropped face photo
                  </button>
                </div>

                <p className="mt-1 text-xs text-[#6C7382]">
                  Adjust the sliders so the cropped face photo shows the person clearly. This is
                  saved for face verification later.
                </p>

                <div className="mt-4 grid items-center gap-6 sm:grid-cols-12">
                  <div className="flex flex-col items-center sm:col-span-4">
                    {faceImage ? (
                      <img
                        src={faceImage}
                        alt="Cropped face preview"
                        className="h-32 w-32 rounded-2xl border-2 border-[#0F5132] object-cover shadow-xs"
                      />
                    ) : (
                      <div className="flex h-32 w-32 items-center justify-center rounded-2xl border border-[#DFDDD4] bg-[#F4F3EF] text-xs text-[#6C7382]">
                        Preview
                      </div>
                    )}
                    <span className="mt-2 text-xs font-medium text-[#4A5160]">
                      Saved Face Reference
                    </span>
                  </div>

                  <div className="space-y-3 sm:col-span-8">
                    <div>
                      <div className="flex justify-between text-xs font-medium text-[#4A5160]">
                        <span>Horizontal (Left / Right)</span>
                        <span>{cropX}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={cropX}
                        onChange={(e) => {
                          setCustomFaceOverride(false);
                          setCropX(Number(e.target.value));
                        }}
                        className="mt-1 w-full accent-[#0F5132]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-medium text-[#4A5160]">
                        <span>Vertical (Up / Down)</span>
                        <span>{cropY}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={cropY}
                        onChange={(e) => {
                          setCustomFaceOverride(false);
                          setCropY(Number(e.target.value));
                        }}
                        className="mt-1 w-full accent-[#0F5132]"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-medium text-[#4A5160]">
                        <span>Zoom / Crop Size</span>
                        <span>{cropSize}%</span>
                      </div>
                      <input
                        type="range"
                        min={18}
                        max={95}
                        value={cropSize}
                        onChange={(e) => {
                          setCustomFaceOverride(false);
                          setCropSize(Number(e.target.value));
                        }}
                        className="mt-1 w-full accent-[#0F5132]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* Right: Record Details */}
          <div className="lg:col-span-5">
            <div className="tt-card sticky top-24 p-6">
              <h2 className="text-lg font-bold text-[#141619]">3. Enter Record Details</h2>
              <p className="mt-1 text-xs text-[#6C7382]">
                Use a simple name so you can easily search it in Wallet and Verify.
              </p>

              <div className="mt-5 space-y-4">
                <div>
                  <label htmlFor="username" className="mb-1.5 block text-sm font-medium text-[#141619]">
                    User Name (Full Name) *
                  </label>
                  <input
                    id="username"
                    type="text"
                    required
                    placeholder="e.g. Aarav Rao"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="tt-input"
                  />
                </div>

                <div>
                  <label htmlFor="docType" className="mb-1.5 block text-sm font-medium text-[#141619]">
                    Document Type
                  </label>
                  <select
                    id="docType"
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as DocType)}
                    className="tt-input"
                  >
                    {DOC_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Automatic AI / Tamper Check & OCR Status (No Manual DOB!) */}
                <div className="rounded-xl border border-[#DFDDD4] bg-[#F9F8F5] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#4A5160]">
                      Automatic Document Check
                    </span>
                    <Badge tone="muted">OCR + Forensic demo</Badge>
                  </div>

                  {analyzing ? (
                    <div className="mt-3 flex items-center gap-2 text-sm text-[#4A5160]">
                      <Loader2 className="h-4 w-4 animate-spin text-[#0F5132]" />
                      Scanning for AI edits &amp; reading DOB from card…
                    </div>
                  ) : !documentImage ? (
                    <p className="mt-2 text-xs text-[#6C7382]">
                      Upload your ID image first. TapTrust automatically reads the Date of Birth
                      (no manual typing) and checks if the document looks tampered or AI-generated.
                    </p>
                  ) : analysis?.verdict === "suspicious" ? (
                    <div className="mt-3 rounded-lg border border-[#F3C4C4] bg-[#FEF2F2] p-3 text-[#991B1B]">
                      <div className="flex items-center gap-2 text-sm font-bold">
                        <ShieldAlert className="h-4.5 w-4.5 shrink-0" />
                        Blocked: Suspected AI / Tampered Document
                      </div>
                      <ul className="mt-2 space-y-1 text-xs">
                        {analysis.reasons.map((reason) => (
                          <li key={reason}>• {reason}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-[#0F5132]">
                        <ShieldCheck className="h-4.5 w-4.5 shrink-0" />
                        Document Appears Real
                      </div>
                      {derivedAge !== null ? (
                        <div>
                          <Badge tone={derivedAdult ? "teal" : "red"}>
                            {derivedAdult
                              ? "Auto-Detected: 18+ Eligible"
                              : "Auto-Detected: Under 18"}
                          </Badge>
                        </div>
                      ) : (
                        <p className="text-xs font-medium text-[#8A4B08]">
                          Could not read Date of Birth clearly from this photo. Please upload a
                          clearer, sharper image of the card.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor="docLast4" className="mb-1.5 block text-sm font-medium text-[#141619]">
                    Last 4 Digits (Optional)
                  </label>
                  <input
                    id="docLast4"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="e.g. 4821"
                    value={docLast4}
                    onChange={(e) => setDocLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    className="tt-input font-mono"
                  />
                  <p className="mt-1 text-xs text-[#6C7382]">
                    Do not enter your full ID number — only the last 4 digits if needed.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={saving || analyzing || !documentImage || isSuspicious || !extractedDob}
                  className="tt-btn-primary mt-2 w-full py-3 text-base"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4.5 w-4.5 animate-spin" />
                      Saving Record…
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4.5 w-4.5" />
                      Save Document Record
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* Saved Records List */}
        <section className="mt-12">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[#141619]">
              Saved Records ({records.length})
            </h2>
            <Link href="/wallet" className="text-sm font-semibold text-[#0F5132] hover:underline">
              Search in Wallet →
            </Link>
          </div>

          {loadingRecords ? (
            <div className="mt-4 rounded-xl border border-[#DFDDD4] bg-white p-6 text-sm text-[#6C7382]">
              Loading saved records…
            </div>
          ) : records.length === 0 ? (
            <div className="mt-4 rounded-xl border border-[#DFDDD4] bg-white p-6 text-sm text-[#6C7382]">
              No records saved yet. Upload a document image above (or click &ldquo;Try Sample&rdquo;)
              to save your first record.
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {records.map((r) => (
                <div key={r.id} className="tt-card flex flex-col justify-between p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#141619] text-base font-bold text-white">
                      {r.username.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold text-[#141619]">{r.username}</div>
                      <div className="text-xs text-[#6C7382]">
                        {r.visitCount > 0
                          ? `Returning guest · ${r.visitCount} visit${r.visitCount === 1 ? "" : "s"}`
                          : "Document sealed · Ready"}
                      </div>
                      <div className="mt-1.5">
                        <Badge tone={r.isAdult ? "teal" : "red"}>
                          {r.isAdult ? "18+ Verified" : "Under 18"}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#ECEAE3] pt-3">
                    <div className="flex gap-2">
                      <Link
                        href={`/wallet?q=${encodeURIComponent(r.username)}`}
                        className="text-xs font-semibold text-[#0F5132] hover:underline"
                      >
                        Wallet QR
                      </Link>
                      <span className="text-[#D4D1C7]">·</span>
                      <Link
                        href={`/verify?q=${encodeURIComponent(r.username)}`}
                        className="text-xs font-semibold text-[#141619] hover:underline"
                      >
                        Verify
                      </Link>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(r.id, r.username)}
                      aria-label={`Delete ${r.username}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#F3C4C4] bg-[#FEF2F2] px-2.5 py-1 text-xs font-semibold text-[#991B1B] transition hover:bg-[#FEE2E2]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
