"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Crop,
  ImagePlus,
  Loader2,
  ShieldAlert,
  ShieldCheck,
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
import { evaluateDocumentUpload } from "@/lib/guard-agent";
import {
  DOC_REQUIREMENTS,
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

export default function UploadPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const backFileInputRef = useRef<HTMLInputElement>(null);
  const backCameraInputRef = useRef<HTMLInputElement>(null);
  const faceInputRef = useRef<HTMLInputElement>(null);

  const [username, setUsername] = useState("");
  const [docType, setDocType] = useState<DocType>("Aadhaar Card");
  const [extractedDob, setExtractedDob] = useState<string>("");
  const [docLast4, setDocLast4] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<DocumentAnalysisResult | null>(null);

  const [backImage, setBackImage] = useState<string>("");
  const [analyzingBack, setAnalyzingBack] = useState(false);
  const [backAnalysis, setBackAnalysis] = useState<DocumentAnalysisResult | null>(null);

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

  const docRule = DOC_REQUIREMENTS[docType];
  // Back side is optional whenever the front already has a readable DOB.
  // If front has no readable DOB on a two-sided doc, back side becomes required.
  const backSuggested = docRule.requiresBack;
  const requiresBackNow = docRule.requiresBack && Boolean(documentImage) && !extractedDob;
  const missingBack = requiresBackNow && !backImage;
  const derivedAge = extractedDob ? calculateAge(extractedDob) : null;
  const derivedAdult = derivedAge !== null && derivedAge >= 18;
  const isSuspicious =
    analysis?.verdict === "suspicious" || backAnalysis?.verdict === "suspicious";
  const guardVerdict = analysis
    ? evaluateDocumentUpload(analysis, Boolean(faceImage || documentImage))
    : null;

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
      // Keep a compact image for storage, but run OCR on a sharp high-res copy
      // so phone camera photos of ID cards read cleanly.
      const [compressed, highResForOcr] = await Promise.all([
        compressDataUrl(file, 1000, 0.85),
        compressDataUrl(file, 1800, 0.94),
      ]);
      setDocumentImage(compressed);

      const res = await analyzeUploadedDocument(highResForOcr, file);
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

  async function handleBackFile(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file (JPG, PNG, or WebP) for the back side.");
      return;
    }
    setError(null);
    setBackAnalysis(null);
    setAnalyzingBack(true);
    try {
      const [compressed, highResForOcr] = await Promise.all([
        compressDataUrl(file, 1000, 0.85),
        compressDataUrl(file, 1800, 0.94),
      ]);
      setBackImage(compressed);

      const res = await analyzeUploadedDocument(highResForOcr, file);
      setBackAnalysis(res);

      // Fallback: if front didn't have clear DOB (e.g. Student ID / Licence), use back DOB
      if (!extractedDob && res.extractedDob) {
        setExtractedDob(res.extractedDob);
      }
      if (!docLast4 && res.extractedLast4) {
        setDocLast4(res.extractedLast4);
      }
    } catch {
      setError("Could not read the back side photo. Please try again.");
    } finally {
      setAnalyzingBack(false);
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

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedRecord(null);

    if (!documentImage) {
      setError("Please capture or upload the front photo of your document first.");
      return;
    }
    if (missingBack) {
      setError(`Both front and back photos are required for ${docType}. Please upload the back side.`);
      return;
    }
    if (isSuspicious) {
      setError("Blocked: suspected AI-generated, Canva-edited, or tampered document cannot be saved.");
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
    if (derivedAge < 18) {
      setError("Restricted: Under 18 documents are blocked from 18+ registration.");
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
          backAuthenticityStatus: backImage ? (backAnalysis?.verdict ?? "real") : undefined,
          hasBackImage: backImage ? true : !requiresBackNow,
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
    // Simple staff PIN protection (cached per browser session)
    if (typeof window !== "undefined" && sessionStorage.getItem("tt_staff_ok") !== "1") {
      const pin = window.prompt("Enter Staff PIN to delete this record (demo PIN: demo1234):");
      if (pin !== "demo1234") {
        if (pin !== null) setError("Incorrect Staff PIN.");
        return;
      }
      sessionStorage.setItem("tt_staff_ok", "1");
    }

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
              and save it as a record. Date of birth is read automatically and checked for edits.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <Badge tone="teal">Active: OCR + Forensic Screening</Badge>
              <Link
                href="/wallet/onboard"
                className="inline-flex items-center gap-1 rounded-full border border-[#DFDDD4] bg-white px-2.5 py-0.5 font-medium text-[#4A5160] transition hover:border-[#0F5132] hover:text-[#0F5132]"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#0F5132]" />
                Upgrade path: Issuer-Signed XMLDSig (DigiLocker / UIDAI) →
              </Link>
            </div>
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#141619]">
                  1. {docRule.frontLabel}
                </h2>
                <Badge tone={requiresBackNow ? "amber" : "teal"}>
                  {requiresBackNow
                    ? "Back Required (DOB not on front)"
                    : backSuggested
                      ? "Front Accepted · Back Optional"
                      : "Front Only"}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-[#6C7382]">{docRule.hint}</p>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleDocFile(e.target.files?.[0] ?? null)}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => void handleDocFile(e.target.files?.[0] ?? null)}
              />

              {!documentImage ? (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void handleDocFile(e.dataTransfer.files?.[0] ?? null);
                  }}
                  className="mt-4 flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#C8C5B9] bg-[#F9F8F5] px-6 py-10 text-center"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#0F5132] shadow-xs ring-1 ring-[#DFDDD4]">
                    <ImagePlus className="h-6 w-6" />
                  </span>
                  <span className="mt-3 text-base font-semibold text-[#141619]">
                    Capture or upload front photo of your {docType}
                  </span>
                  <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="tt-btn-primary py-2 text-sm"
                    >
                      <Camera className="h-4 w-4" />
                      Take Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="tt-btn-secondary py-2 text-sm"
                    >
                      <Upload className="h-4 w-4" />
                      Upload Image
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="overflow-hidden rounded-xl border border-[#DFDDD4] bg-[#F4F3EF]">
                    <img
                      src={documentImage}
                      alt="Uploaded front document preview"
                      className="max-h-72 w-full object-contain"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="tt-btn-secondary py-2 text-xs sm:text-sm"
                      >
                        <Camera className="h-4 w-4" />
                        Retake Photo
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="tt-btn-secondary py-2 text-xs sm:text-sm"
                      >
                        <Upload className="h-4 w-4" />
                        Replace Image
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDocumentImage("");
                        setFaceImage("");
                        setAnalysis(null);
                        setExtractedDob("");
                        setCustomFaceOverride(false);
                      }}
                      className="text-xs font-medium text-[#991B1B] hover:underline"
                    >
                      Remove front
                    </button>
                  </div>
                </div>
              )}

              {/* Back Side Upload (Required if DOB isn't on front; Optional otherwise!) */}
              {backSuggested ? (
                <div className="mt-6 border-t border-[#ECEAE3] pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#141619]">
                      {docRule.backLabel} {requiresBackNow ? "*" : "(Optional)"}
                    </h3>
                    {backAnalysis ? (
                      <Badge tone={backAnalysis.verdict === "suspicious" ? "red" : "teal"}>
                        {backAnalysis.verdict === "suspicious"
                          ? "Blocked: AI / Edited"
                          : "Back Passed ✓"}
                      </Badge>
                    ) : (
                      <Badge tone={requiresBackNow ? "amber" : "muted"}>
                        {requiresBackNow ? "Required for DOB" : "Optional"}
                      </Badge>
                    )}
                  </div>

                  <input
                    ref={backFileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleBackFile(e.target.files?.[0] ?? null)}
                  />
                  <input
                    ref={backCameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => void handleBackFile(e.target.files?.[0] ?? null)}
                  />

                  {!backImage ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed border-[#C8C5B9] bg-[#F9F8F5] p-4">
                      <span className="text-xs text-[#4A5160]">
                        Take or upload the back photo of your {docType}
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => backCameraInputRef.current?.click()}
                          className="tt-btn-dark py-1.5 text-xs"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          Take Back
                        </button>
                        <button
                          type="button"
                          onClick={() => backFileInputRef.current?.click()}
                          className="tt-btn-secondary py-1.5 text-xs"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Upload Back
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      <div className="overflow-hidden rounded-xl border border-[#DFDDD4] bg-[#F4F3EF]">
                        <img
                          src={backImage}
                          alt="Uploaded back document preview"
                          className="max-h-48 w-full object-contain"
                        />
                      </div>
                      {analyzingBack ? (
                        <div className="flex items-center gap-2 text-xs text-[#4A5160]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F5132]" />
                          Checking back side for AI edits / Canva tampering…
                        </div>
                      ) : backAnalysis?.verdict === "suspicious" ? (
                        <div className="rounded-lg border border-[#F3C4C4] bg-[#FEF2F2] p-2.5 text-xs text-[#991B1B]">
                          <strong>Blocked (Back Side):</strong> {backAnalysis.reasons[0]}
                        </div>
                      ) : null}
                      <div className="flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => backCameraInputRef.current?.click()}
                          className="font-semibold text-[#0F5132] hover:underline"
                        >
                          Retake Back Photo
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBackImage("");
                            setBackAnalysis(null);
                          }}
                          className="font-medium text-[#991B1B] hover:underline"
                        >
                          Remove back
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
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
                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                        <span>Metadata: {analysis.checks.metadata === "pass" ? "✓" : "✗"}</span>
                        <span>· ELA: {analysis.checks.ela === "pass" ? "✓" : "✗"}</span>
                        <span>· Texture: {analysis.checks.texture === "pass" ? "✓" : "✗"}</span>
                        <span>· OCR DOB: {analysis.checks.ocr === "pass" ? "✓" : "—"}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-[#0F5132]">
                        <ShieldCheck className="h-4.5 w-4.5 shrink-0" />
                        Document Appears Real
                      </div>
                      {analysis ? (
                        <div className="flex flex-wrap gap-2 text-[11px] font-medium text-[#4A5160]">
                          <span className="rounded bg-white px-2 py-0.5 ring-1 ring-[#DFDDD4]">
                            Metadata: {analysis.checks.metadata === "pass" ? "Clean ✓" : "Flagged ✗"}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 ring-1 ring-[#DFDDD4]">
                            ELA Edit Check: {analysis.checks.ela === "pass" ? "Pass ✓" : "Flagged ✗"}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 ring-1 ring-[#DFDDD4]">
                            Texture: {analysis.checks.texture === "pass" ? "Natural ✓" : "Synthetic ✗"}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 ring-1 ring-[#DFDDD4]">
                            OCR DOB: {analysis.checks.ocr === "pass" ? "Read ✓" : "Not clear"}
                          </span>
                        </div>
                      ) : null}
                      {derivedAge !== null ? (
                        <div className="space-y-1.5">
                          <Badge tone={derivedAdult ? "teal" : "red"}>
                            {derivedAdult
                              ? "Auto-Detected: 18+ Eligible"
                              : "Blocked: Under 18 Restricted"}
                          </Badge>
                          {!derivedAdult ? (
                            <p className="text-xs font-semibold text-[#991B1B]">
                              Under 18 documents are restricted and cannot be saved for 18+ access.
                            </p>
                          ) : null}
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

                {/* Guard Agent Triage Decision */}
                {guardVerdict && !analyzing ? (
                  <div
                    className={`rounded-xl border p-4 text-xs ${
                      guardVerdict.decision === "AUTO_APPROVE"
                        ? "border-[#B8D9C8] bg-[#E8F3EE] text-[#0F5132]"
                        : guardVerdict.decision === "REQUEST_RECAPTURE"
                          ? "border-[#EBD194] bg-[#FFF8E6] text-[#8A4B08]"
                          : "border-[#F3C4C4] bg-[#FEF2F2] text-[#991B1B]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase tracking-wider">
                        Guard Agent · {guardVerdict.decision.replace("_", " ")}
                      </span>
                      <span className="font-mono text-[10px] uppercase opacity-80">
                        Risk: {guardVerdict.riskLevel}
                      </span>
                    </div>
                    <div className="mt-1.5 text-sm font-bold">{guardVerdict.headline}</div>
                    <p className="mt-1 opacity-90">{guardVerdict.explanation}</p>
                    <p className="mt-1.5 font-medium">Next: {guardVerdict.nextAction}</p>
                  </div>
                ) : null}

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
                  disabled={
                    saving ||
                    analyzing ||
                    analyzingBack ||
                    !documentImage ||
                    missingBack ||
                    isSuspicious ||
                    !extractedDob ||
                    (derivedAge !== null && derivedAge < 18)
                  }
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
              No records saved yet. Upload a document image above to save your first record.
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
