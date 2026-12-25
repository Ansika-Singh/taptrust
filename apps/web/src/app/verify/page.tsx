"use client";

import jsQR from "jsqr";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  QrCode,
  ScanFace,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCheck,
  X,
  XCircle,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Badge, formatTimestamp } from "@/components/UiBits";
import { type FaceMatchResult, compareFaceImages } from "@/lib/face-match";
import {
  type GuardSummaryStats,
  formatSafetySummary,
  parsePolicyCommand,
} from "@/lib/guard-agent";
import {
  type IdentityRecordDTO,
  VENUE_POLICIES,
  type VenuePolicy,
  parseQrPayload,
} from "@/lib/identity";

type LookupMode = "code" | "qr" | "name";

function VerifyContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const initialCode = searchParams.get("code") ?? "";
  const isFromQrScan = searchParams.get("auto") === "1" && Boolean(initialCode);

  const [mode, setMode] = useState<LookupMode>(
    initialCode ? "code" : initialQuery ? "name" : "code",
  );
  const [nameQuery, setNameQuery] = useState(initialQuery);
  const [codeInput, setCodeInput] = useState(initialCode.toUpperCase());
  const [awaitingPhoneConfirm, setAwaitingPhoneConfirm] = useState(isFromQrScan);
  const [autoVerifiedPass, setAutoVerifiedPass] = useState(false);
  const [results, setResults] = useState<IdentityRecordDTO[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [searching, setSearching] = useState(false);

  const [record, setRecord] = useState<IdentityRecordDTO | null>(null);
  const [venuePolicy, setVenuePolicy] = useState<VenuePolicy>("hotel_18");
  const [codeExpired, setCodeExpired] = useState(false);
  const [codeUsed, setCodeUsed] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Guard Agent: plain-English policy copilot + zero-PII full project report
  const [agentInput, setAgentInput] = useState("");
  const [agentReply, setAgentReply] = useState<string | null>(null);
  const [summaryStats, setSummaryStats] = useState<GuardSummaryStats | null>(null);
  const [summaryText, setSummaryText] = useState<string>("");
  const [showFullReport, setShowFullReport] = useState(false);

  // QR Scanner camera state
  const qrVideoRef = useRef<HTMLVideoElement>(null);
  const qrStreamRef = useRef<MediaStream | null>(null);
  const qrScanTimerRef = useRef<number | null>(null);
  const qrFileRef = useRef<HTMLInputElement>(null);
  const [qrScanning, setQrScanning] = useState(false);

  // Face Verification state (uses dedicated /face endpoint — never exposes document!)
  const faceVideoRef = useRef<HTMLVideoElement>(null);
  const faceStreamRef = useRef<MediaStream | null>(null);
  const selfieFileRef = useRef<HTMLInputElement>(null);
  const [refFace, setRefFace] = useState("");
  const [faceCameraOn, setFaceCameraOn] = useState(false);
  const [livePhoto, setLivePhoto] = useState("");
  const [comparing, setComparing] = useState(false);
  const [faceResult, setFaceResult] = useState<FaceMatchResult | null>(null);
  const [faceError, setFaceError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/records/summary");
      const data = (await res.json()) as { ok: boolean; stats?: GuardSummaryStats };
      if (data.ok && data.stats) {
        setSummaryStats(data.stats);
        setSummaryText(formatSafetySummary(data.stats));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  function handleAgentSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = parsePolicyCommand(agentInput);
    setAgentReply(res.reply);
    if (res.action === "set_policy") {
      setVenuePolicy(res.policy);
    } else if (res.action === "show_summary") {
      setShowFullReport(true);
      void loadSummary();
    }
    setAgentInput("");
  }

  const stopQrCamera = useCallback(() => {
    if (qrScanTimerRef.current) {
      cancelAnimationFrame(qrScanTimerRef.current);
      qrScanTimerRef.current = null;
    }
    if (qrStreamRef.current) {
      qrStreamRef.current.getTracks().forEach((t) => t.stop());
      qrStreamRef.current = null;
    }
    setQrScanning(false);
  }, []);

  const stopFaceCamera = useCallback(() => {
    if (faceStreamRef.current) {
      faceStreamRef.current.getTracks().forEach((t) => t.stop());
      faceStreamRef.current = null;
    }
    setFaceCameraOn(false);
  }, []);

  useEffect(() => {
    return () => {
      stopQrCamera();
      stopFaceCamera();
    };
  }, [stopQrCamera, stopFaceCamera]);

  const loadFaceForRecord = useCallback(async (id: string) => {
    setRefFace("");
    setFaceResult(null);
    setLivePhoto("");
    try {
      const res = await fetch(`/api/records/${id}/face`);
      const data = (await res.json()) as { ok: boolean; faceImage?: string };
      if (data.ok && data.faceImage) setRefFace(data.faceImage);
    } catch {
      // ignore
    }
  }, []);

  const searchByName = useCallback(async (q: string) => {
    setSearching(true);
    setLookupError(null);
    try {
      const url = q.trim()
        ? `/api/records?q=${encodeURIComponent(q.trim())}&limit=40`
        : "/api/records?limit=40";
      const res = await fetch(url);
      const data = (await res.json()) as {
        ok: boolean;
        totalCount?: number;
        records?: IdentityRecordDTO[];
      };
      if (data.ok && data.records) {
        setResults(data.records);
        if (typeof data.totalCount === "number") setTotalCount(data.totalCount);
      }
    } catch {
      setLookupError("Could not search saved guests.");
    } finally {
      setSearching(false);
    }
  }, []);

  const lookupByCode = useCallback(
    async (rawCode: string) => {
      const cleaned = rawCode.trim().toUpperCase();
      if (!cleaned) return;
      setSearching(true);
      setLookupError(null);
      setFaceResult(null);
      try {
        const res = await fetch(`/api/records/verify?code=${encodeURIComponent(cleaned)}`);
        const data = (await res.json()) as {
          ok: boolean;
          error?: string;
          codeExpired?: boolean;
          codeUsed?: boolean;
          record?: IdentityRecordDTO;
        };
        if (!res.ok || !data.ok || !data.record) {
          setRecord(null);
          setCodeUsed(false);
          setLookupError(data.error ?? "No record found for this verification code.");
          return;
        }
        setRecord(data.record);
        setCodeExpired(Boolean(data.codeExpired));
        setCodeUsed(Boolean(data.codeUsed));
        setAwaitingPhoneConfirm(false);
        const meetsAge =
          venuePolicy === "school_all"
            ? true
            : venuePolicy === "restricted_21"
              ? Boolean(data.record.isOver21)
              : data.record.isAdult;
        setAutoVerifiedPass(meetsAge && !data.codeExpired && !data.codeUsed);
        stopQrCamera();
        void loadFaceForRecord(data.record.id);
      } catch {
        setLookupError("Network error during verification.");
      } finally {
        setSearching(false);
      }
    },
    [stopQrCamera, loadFaceForRecord, venuePolicy],
  );

  useEffect(() => {
    if (initialCode && !isFromQrScan) {
      void lookupByCode(initialCode);
    } else if (mode === "name" && !isFromQrScan) {
      void searchByName(initialQuery);
    }
  }, []);

  useEffect(() => {
    if (mode !== "name") return;
    const timer = setTimeout(() => {
      void searchByName(nameQuery);
    }, 200);
    return () => clearTimeout(timer);
  }, [nameQuery, mode, searchByName]);

  async function startQrScanner() {
    setLookupError(null);
    stopQrCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      qrStreamRef.current = stream;
      setQrScanning(true);
      setTimeout(() => {
        if (qrVideoRef.current) {
          qrVideoRef.current.srcObject = stream;
          void qrVideoRef.current.play();
          scanLoop();
        }
      }, 60);
    } catch {
      setLookupError("Camera unavailable. Upload a QR screenshot instead.");
    }
  }

  function scanLoop() {
    const video = qrVideoRef.current;
    if (!video || !qrStreamRef.current) return;
    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const qr = jsQR(imgData.data, imgData.width, imgData.height);
        if (qr?.data) {
          const parsed = parseQrPayload(qr.data);
          if (parsed?.code) {
            setCodeInput(parsed.code);
            void lookupByCode(parsed.code);
            return;
          }
        }
      }
    }
    qrScanTimerRef.current = requestAnimationFrame(scanLoop);
  }

  async function handleQrImageUpload(file: File | null) {
    if (!file) return;
    setLookupError(null);
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        URL.revokeObjectURL(url);
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const qr = jsQR(imgData.data, imgData.width, imgData.height);
        if (!qr?.data) {
          setLookupError("Could not detect a QR code in that image.");
          return;
        }
        const parsed = parseQrPayload(qr.data);
        if (!parsed?.code) {
          setLookupError("QR code format not recognized.");
          return;
        }
        setCodeInput(parsed.code);
        void lookupByCode(parsed.code);
      };
      img.src = url;
    } catch {
      setLookupError("Failed to read QR image.");
    }
  }

  async function startFaceCamera() {
    setFaceError(null);
    stopFaceCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      });
      faceStreamRef.current = stream;
      setFaceCameraOn(true);
      setTimeout(() => {
        if (faceVideoRef.current) {
          faceVideoRef.current.srcObject = stream;
          void faceVideoRef.current.play();
        }
      }, 60);
    } catch {
      setFaceError("Camera unavailable. Upload a selfie image instead.");
    }
  }

  function captureSelfie() {
    const video = faceVideoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    const side = Math.min(video.videoWidth, video.videoHeight);
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const sx = (video.videoWidth - side) / 2;
    const sy = (video.videoHeight - side) / 2;
    ctx.drawImage(video, sx, sy, side, side, 0, 0, 256, 256);
    setLivePhoto(canvas.toDataURL("image/jpeg", 0.9));
    setFaceResult(null);
    stopFaceCamera();
  }

  function handleSelfieFile(file: File | null) {
    if (!file || !file.type.startsWith("image/")) return;
    setFaceError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setLivePhoto(String(reader.result));
      setFaceResult(null);
    };
    reader.readAsDataURL(file);
  }

  async function runFaceVerification() {
    if (!record || !refFace || !livePhoto) return;
    setComparing(true);
    setFaceError(null);
    try {
      const res = await compareFaceImages(refFace, livePhoto);
      setFaceResult(res);
    } catch {
      setFaceError("Could not compare images. Please retake a clear photo.");
    } finally {
      setComparing(false);
    }
  }

  const meetsVenuePolicy =
    record !== null &&
    (venuePolicy === "school_all"
      ? true
      : venuePolicy === "restricted_21"
        ? Boolean(record.isOver21)
        : record.isAdult);

  const policyLabel = VENUE_POLICIES[venuePolicy].label;
  const fullyApproved =
    record !== null &&
    meetsVenuePolicy &&
    !codeExpired &&
    !codeUsed &&
    faceResult?.verdict === "matched";

  return (
    <main className="tt-container flex-1 py-8 sm:py-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge tone="teal">Desk Verifier · Zero Document Exposure</Badge>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#141619]">
            Verify Guest Entry (18+ &amp; Face)
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#4A5160] sm:text-base">
            Scan the guest&apos;s QR, enter their 6-character code, or search their saved name.
            Verify <strong>18+ status</strong> and <strong>face match</strong> without ever exposing
            their document image, DOB, or ID number.
          </p>
        </div>
        <Link href="/wallet" className="tt-btn-secondary self-start py-2 text-sm sm:self-auto">
          <QrCode className="h-4 w-4" />
          Open Wallet
        </Link>
      </div>

      {/* Phone QR Scan Prompt: Send & Verify -> Auto Pass 18+ */}
      {awaitingPhoneConfirm ? (
        <section className="tt-card-elevated mx-auto mt-8 max-w-lg border-[#B8D9C8] bg-[#FCFDFC] p-7 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E8F3EE] text-[#0F5132]">
            <QrCode className="h-7 w-7" />
          </span>
          <h2 className="mt-4 text-2xl font-bold text-[#141619]">
            Ready to Send &amp; Verify
          </h2>
          <p className="mt-2 text-sm text-[#4A5160]">
            Tap below to send this one-time verification code and automatically check{" "}
            <strong>18+ status</strong>. Your ID document details stay completely secret.
          </p>
          <div className="mt-5 rounded-xl border border-[#DFDDD4] bg-white py-3 font-mono text-2xl font-bold tracking-[0.25em] text-[#141619]">
            {codeInput}
          </div>
          <button
            type="button"
            disabled={searching}
            onClick={() => void lookupByCode(codeInput)}
            className="tt-btn-primary mt-5 w-full py-3.5 text-base"
          >
            {searching ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Verifying 18+…
              </>
            ) : (
              <>
                <CheckCircle2 className="h-5 w-5" />
                Send &amp; Verify 18+
              </>
            )}
          </button>
        </section>
      ) : null}

      {/* Replay Attack Blocked Banner */}
      {codeUsed ? (
        <div className="mt-6 flex items-center gap-4 rounded-2xl border border-[#F3C4C4] bg-[#FEF2F2] p-5 text-[#991B1B]">
          <XCircle className="h-9 w-9 shrink-0" />
          <div>
            <div className="text-xl font-bold">ALREADY VERIFIED — ONE-TIME CODE USED</div>
            <div className="text-sm">
              This one-time QR/code was already scanned and verified once (replays blocked). If you
              need to verify again, click <strong>New Code</strong> in the Wallet.
            </div>
          </div>
        </div>
      ) : null}

      {/* Auto-Verified 18+ Pass Banner (from Phone QR Scan) */}
      {record && autoVerifiedPass && !codeUsed && !faceResult ? (
        <div className="mt-6 flex items-center gap-4 rounded-2xl border border-[#B8D9C8] bg-[#E8F3EE] p-5 text-[#0F5132]">
          <CheckCircle2 className="h-9 w-9 shrink-0" />
          <div>
            <div className="text-xl font-bold">
              PASSED — {policyLabel}
            </div>
            <div className="text-sm">
              <strong>{record.username}</strong> passed one-time verification · Visit #
              {record.visitCount} · Document details kept secret.
            </div>
          </div>
        </div>
      ) : null}

      {/* Guard Agent: Plain-English Policy Copilot + Full Project Report */}
      <section className="tt-card mt-6 border-[#B8D9C8] bg-[#FCFDFC] p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0F5132]">
            <Sparkles className="h-4 w-4" />
            Guard Agent · Zero-PII Report &amp; Policy Copilot
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {summaryText ? (
              <span className="text-xs font-medium text-[#4A5160]">{summaryText}</span>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setShowFullReport((v) => !v);
                void loadSummary();
              }}
              className="rounded-lg border border-[#B8D9C8] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F5132] transition hover:bg-[#E8F3EE]"
            >
              {showFullReport ? "Hide Report" : "Full Report"}
            </button>
          </div>
        </div>
        <form onSubmit={handleAgentSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={agentInput}
            onChange={(e) => setAgentInput(e.target.value)}
            placeholder='Ask agent: "21+ only tonight", "school mode", "hotel 18+ mode", or "safety summary"…'
            className="tt-input py-2 text-sm"
          />
          <button type="submit" className="tt-btn-dark py-2 text-sm">
            Run Agent
          </button>
        </form>
        {agentReply ? (
          <p className="mt-2 text-xs font-semibold text-[#0F5132]">Agent: {agentReply}</p>
        ) : null}

        {/* Expanded Full Project & Document-Type Report (Zero PII) */}
        {showFullReport && summaryStats ? (
          <div className="mt-4 space-y-4 border-t border-[#DFDDD4] pt-4">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-[#DFDDD4] bg-white p-3">
                <div className="text-[11px] font-medium text-[#6C7382]">Total Registered</div>
                <div className="mt-1 text-2xl font-bold text-[#141619]">
                  {summaryStats.totalRegistered}
                </div>
              </div>
              <div className="rounded-xl border border-[#B8D9C8] bg-[#E8F3EE] p-3">
                <div className="text-[11px] font-medium text-[#0F5132]">18+ Eligible</div>
                <div className="mt-1 text-2xl font-bold text-[#0F5132]">
                  {summaryStats.adultEligible}
                </div>
              </div>
              <div className="rounded-xl border border-[#F3C4C4] bg-[#FEF2F2] p-3">
                <div className="text-[11px] font-medium text-[#991B1B]">Under 18</div>
                <div className="mt-1 text-2xl font-bold text-[#991B1B]">
                  {summaryStats.under18Count ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-[#DFDDD4] bg-white p-3">
                <div className="text-[11px] font-medium text-[#6C7382]">21+ Eligible</div>
                <div className="mt-1 text-2xl font-bold text-[#141619]">
                  {summaryStats.over21Count ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-[#DFDDD4] bg-white p-3">
                <div className="text-[11px] font-medium text-[#6C7382]">Returning Guests</div>
                <div className="mt-1 text-2xl font-bold text-[#141619]">
                  {summaryStats.returningGuests}
                </div>
              </div>
              <div className="rounded-xl border border-[#DFDDD4] bg-white p-3">
                <div className="text-[11px] font-medium text-[#6C7382]">Total Visits</div>
                <div className="mt-1 text-2xl font-bold text-[#141619]">
                  {summaryStats.totalVisits}
                </div>
              </div>
              <div className="rounded-xl border border-[#DFDDD4] bg-white p-3">
                <div className="text-[11px] font-medium text-[#6C7382]">Phone Verified</div>
                <div className="mt-1 text-2xl font-bold text-[#141619]">
                  {summaryStats.verifiedByPhone}
                </div>
              </div>
              <div className="rounded-xl border border-[#B8D9C8] bg-[#E8F3EE] p-3">
                <div className="text-[11px] font-medium text-[#0F5132]">Documents Exposed</div>
                <div className="mt-1 text-2xl font-bold text-[#0F5132]">0</div>
              </div>
            </div>

            {summaryStats.byDocType && summaryStats.byDocType.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-[#DFDDD4] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#ECEAE3] bg-[#F9F8F5] text-[#6C7382]">
                    <tr>
                      <th className="px-3.5 py-2 font-semibold">Document Type</th>
                      <th className="px-3.5 py-2 font-semibold">Registered</th>
                      <th className="px-3.5 py-2 font-semibold">18+</th>
                      <th className="px-3.5 py-2 font-semibold">Under 18</th>
                      <th className="px-3.5 py-2 font-semibold">Total Visits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE3] text-[#141619]">
                    {summaryStats.byDocType.map((row) => (
                      <tr key={row.docType}>
                        <td className="px-3.5 py-2 font-semibold">{row.docType}</td>
                        <td className="px-3.5 py-2">{row.total}</td>
                        <td className="px-3.5 py-2 text-[#0F5132] font-semibold">
                          {row.adult18Plus}
                        </td>
                        <td className="px-3.5 py-2 text-[#991B1B] font-semibold">
                          {row.under18}
                        </td>
                        <td className="px-3.5 py-2">{row.visits}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-[#6C7382]">
                No documents registered yet. Upload an ID document to see the breakdown by type.
              </p>
            )}
          </div>
        ) : null}
      </section>

      {/* Step 1: Lookup */}
      <section className="tt-card mt-8 p-6">
        <div className="mb-5 flex flex-col justify-between gap-2 rounded-xl border border-[#DFDDD4] bg-[#F9F8F5] p-3.5 sm:flex-row sm:items-center">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
              Venue / Event Policy
            </div>
            <div className="text-xs text-[#6C7382]">
              {VENUE_POLICIES[venuePolicy].description}
            </div>
          </div>
          <select
            value={venuePolicy}
            onChange={(e) => setVenuePolicy(e.target.value as VenuePolicy)}
            aria-label="Venue policy"
            className="tt-input max-w-xs py-2 text-sm font-semibold"
          >
            {(Object.keys(VENUE_POLICIES) as VenuePolicy[]).map((key) => (
              <option key={key} value={key}>
                {VENUE_POLICIES[key].label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#141619]">1. Verify by Code, QR, or Name</h2>
          <div className="inline-flex rounded-xl border border-[#DFDDD4] bg-[#F4F3EF] p-1">
            {[
              { id: "code" as const, label: "Enter Code", icon: KeyRound },
              { id: "qr" as const, label: "Scan QR", icon: QrCode },
              { id: "name" as const, label: "Search Name", icon: Search },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    stopQrCamera();
                    setMode(tab.id);
                    setLookupError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? "bg-white text-[#0F5132] shadow-xs"
                      : "text-[#4A5160] hover:text-[#141619]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {mode === "code" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void lookupByCode(codeInput);
            }}
            className="mt-5 flex flex-col gap-3 sm:flex-row"
          >
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
              placeholder="Enter 6-character code from Wallet"
              className="tt-input font-mono text-lg tracking-widest uppercase"
            />
            <button type="submit" disabled={searching} className="tt-btn-primary px-6">
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Verify Code
            </button>
          </form>
        ) : null}

        {mode === "qr" ? (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap gap-3">
              {!qrScanning ? (
                <button type="button" onClick={() => void startQrScanner()} className="tt-btn-primary">
                  <Camera className="h-4 w-4" />
                  Start Camera QR Scanner
                </button>
              ) : (
                <button type="button" onClick={stopQrCamera} className="tt-btn-danger">
                  Stop Camera
                </button>
              )}

              <input
                ref={qrFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleQrImageUpload(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                onClick={() => qrFileRef.current?.click()}
                className="tt-btn-secondary"
              >
                <Upload className="h-4 w-4" />
                Upload QR Image
              </button>
            </div>

            {qrScanning ? (
              <div className="overflow-hidden rounded-xl border border-[#DFDDD4] bg-black">
                <video
                  ref={qrVideoRef}
                  playsInline
                  muted
                  className="mx-auto max-h-72 w-full object-contain"
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {mode === "name" ? (
          <div className="mt-5">
            <div className="flex items-center justify-between text-xs text-[#6C7382]">
              <span>Search across all registered guests</span>
              <span>{totalCount} saved</span>
            </div>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[#6C7382]" />
              <input
                type="text"
                value={nameQuery}
                onChange={(e) => setNameQuery(e.target.value)}
                placeholder="Type guest name (e.g. Aarav Rao)…"
                className="tt-input py-3 pl-11"
              />
            </div>
            <div className="mt-4">
              {searching ? (
                <p className="text-sm text-[#6C7382]">Searching…</p>
              ) : results.length === 0 ? (
                <p className="text-sm text-[#6C7382]">
                  No saved guests found.{" "}
                  <Link href="/upload" className="font-semibold text-[#0F5132] underline">
                    Register a guest first
                  </Link>
                  .
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {results.map((r) => {
                    const selected = record?.id === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setRecord(r);
                          setCodeExpired(false);
                          void loadFaceForRecord(r.id);
                        }}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                          selected
                            ? "border-[#0F5132] bg-[#E8F3EE] ring-2 ring-[#0F5132]/20"
                            : "border-[#DFDDD4] bg-white hover:border-[#0F5132]/50"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-[#141619]">
                            {r.username}
                          </div>
                          <div className="text-xs text-[#6C7382]">
                            {r.visitCount > 0 ? `Returning · ${r.visitCount} visits` : "New guest"}
                          </div>
                        </div>
                        <Badge tone={r.isAdult ? "teal" : "red"}>
                          {r.isAdult ? "18+" : "Under 18"}
                        </Badge>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {lookupError ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#F3C4C4] bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {lookupError}
          </div>
        ) : null}
      </section>

      {/* Final Combined Verdict */}
      {record && faceResult ? (
        <div
          className={`mt-6 flex items-center gap-4 rounded-2xl border p-5 ${
            fullyApproved
              ? "border-[#B8D9C8] bg-[#E8F3EE] text-[#0F5132]"
              : "border-[#F3C4C4] bg-[#FEF2F2] text-[#991B1B]"
          }`}
        >
          {fullyApproved ? (
            <CheckCircle2 className="h-9 w-9 shrink-0" />
          ) : (
            <XCircle className="h-9 w-9 shrink-0" />
          )}
          <div>
            <div className="text-lg font-bold">
              {fullyApproved
                ? `ENTRY ALLOWED — ${record.username} (18+ & Face Matched ${faceResult.score}%)`
                : "ENTRY DECLINED"}
            </div>
            {!fullyApproved ? (
              <div className="mt-0.5 text-sm">
                {!record.isAdult ? "Guest is under 18. " : ""}
                {codeExpired ? "Verification code has expired. " : ""}
                {faceResult.verdict !== "matched" ? "Face not verified." : ""}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Zero-Exposure Guest Result + Optional Live Desk Face Check */}
      {record ? (
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          <section className="tt-card p-6 lg:col-span-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#6C7382]">
                Verification Result
              </span>
              <Badge tone="teal">
                <Lock className="h-3 w-3" /> Document Sealed
              </Badge>
            </div>

            <div
              className={`mt-4 flex items-center gap-3 rounded-xl border p-4 ${
                meetsVenuePolicy && !codeExpired && !codeUsed
                  ? "border-[#B8D9C8] bg-[#E8F3EE] text-[#0F5132]"
                  : "border-[#F3C4C4] bg-[#FEF2F2] text-[#991B1B]"
              }`}
            >
              {meetsVenuePolicy && !codeExpired && !codeUsed ? (
                <ShieldCheck className="h-8 w-8 shrink-0" />
              ) : (
                <ShieldAlert className="h-8 w-8 shrink-0" />
              )}
              <div>
                <div className="text-xl font-bold">
                  {codeUsed
                    ? "REPLAY BLOCKED"
                    : codeExpired
                      ? "CODE EXPIRED"
                      : meetsVenuePolicy
                        ? venuePolicy === "school_all"
                          ? "REGISTERED ✓"
                          : venuePolicy === "restricted_21"
                            ? "21+ VERIFIED"
                            : "18+ VERIFIED"
                        : venuePolicy === "restricted_21"
                          ? "UNDER 21"
                          : "UNDER 18"}
                </div>
                <div className="text-sm opacity-90">{record.username}</div>
              </div>
            </div>

            <div className="mt-5 space-y-2 text-sm">
              <div className="flex justify-between border-b border-[#ECEAE3] pb-2">
                <span className="text-[#6C7382]">Guest Status</span>
                <span className="font-semibold text-[#141619]">
                  {record.visitCount > 0
                    ? `Returning (Visit #${record.visitCount})`
                    : "Registered Guest"}
                </span>
              </div>
              <div className="flex justify-between border-b border-[#ECEAE3] pb-2">
                <span className="text-[#6C7382]">Last Check-In</span>
                <span className="font-semibold text-[#141619]">
                  {formatTimestamp(record.lastVisitAt)}
                </span>
              </div>
            </div>

            {/* Explicitly show document details are hidden */}
            <div className="mt-6 rounded-xl border border-[#DFDDD4] bg-[#F9F8F5] p-4 text-xs">
              <div className="font-semibold uppercase tracking-wider text-[#0F5132]">
                Document Details Protected
              </div>
              <ul className="mt-2 space-y-1.5 text-[#4A5160]">
                <li className="flex items-center gap-2">
                  <X className="h-3.5 w-3.5 text-[#991B1B]" /> ID card image is hidden &amp; never
                  shared
                </li>
                <li className="flex items-center gap-2">
                  <X className="h-3.5 w-3.5 text-[#991B1B]" /> Date of birth &amp; exact age stay
                  private
                </li>
                <li className="flex items-center gap-2">
                  <X className="h-3.5 w-3.5 text-[#991B1B]" /> Document number is never exposed
                </li>
              </ul>
            </div>
          </section>

          {/* Desk Face Confirmation */}
          <section className="tt-card p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#141619]">
                <ScanFace className="h-5 w-5 text-[#0F5132]" />
                2. Confirm Face Match at Desk
              </h2>
              <Badge tone="teal">AI Face Model (128-d)</Badge>
            </div>
            <p className="mt-1 text-xs text-[#6C7382]">
              Verify the person standing in front of you against their saved record — without
              opening their ID document.
            </p>

            <div className="mt-5 flex flex-col items-center rounded-xl border border-[#DFDDD4] bg-[#F9F8F5] p-5">
              {faceCameraOn ? (
                <div className="h-52 w-52 overflow-hidden rounded-2xl border-2 border-[#141619] bg-black">
                  <video
                    ref={faceVideoRef}
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : livePhoto ? (
                <img
                  src={livePhoto}
                  alt="Live guest capture"
                  className="h-52 w-52 rounded-2xl border-2 border-[#0F5132] object-cover shadow-xs"
                />
              ) : (
                <div className="flex h-52 w-52 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#C8C5B9] bg-white px-4 text-center text-xs text-[#6C7382]">
                  <Camera className="mb-2 h-7 w-7 text-[#8B919D]" />
                  Capture live face photo or upload selfie
                </div>
              )}

              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {faceCameraOn ? (
                  <button type="button" onClick={captureSelfie} className="tt-btn-primary py-2 text-sm">
                    Capture Photo
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startFaceCamera()}
                    className="tt-btn-dark py-2 text-sm"
                  >
                    <Camera className="h-4 w-4" />
                    {livePhoto ? "Retake" : "Start Camera"}
                  </button>
                )}

                <input
                  ref={selfieFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleSelfieFile(e.target.files?.[0] ?? null)}
                />
                <button
                  type="button"
                  onClick={() => selfieFileRef.current?.click()}
                  className="tt-btn-secondary py-2 text-sm"
                >
                  <Upload className="h-4 w-4" />
                  Upload Selfie
                </button>
              </div>
            </div>

            {faceError ? (
              <div className="mt-4 rounded-xl border border-[#F3C4C4] bg-[#FEF2F2] px-4 py-2.5 text-xs font-medium text-[#991B1B]">
                {faceError}
              </div>
            ) : null}

            <button
              type="button"
              disabled={!livePhoto || !refFace || comparing}
              onClick={() => void runFaceVerification()}
              className="tt-btn-primary mt-5 w-full py-3 text-base"
            >
              {comparing ? (
                <>
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                  Matching Face…
                </>
              ) : (
                <>
                  <UserCheck className="h-4.5 w-4.5" />
                  Verify Face Match
                </>
              )}
            </button>

            {faceResult ? (
              <div
                className={`mt-4 rounded-xl border p-4 ${
                  faceResult.verdict === "matched"
                    ? "border-[#B8D9C8] bg-[#E8F3EE] text-[#0F5132]"
                    : "border-[#F3C4C4] bg-[#FEF2F2] text-[#991B1B]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold">{faceResult.label}</span>
                  {faceResult.verdict === "matched" ? (
                    <span className="font-mono text-xl font-bold">{faceResult.score}%</span>
                  ) : null}
                </div>
                {faceResult.verdict === "matched" ? (
                  <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/70">
                    <div
                      className="h-full rounded-full bg-[#0F5132]"
                      style={{ width: `${faceResult.score}%` }}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </main>
  );
}

export default function VerifyPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <Suspense
        fallback={
          <main className="tt-container flex-1 py-12 text-sm text-[#6C7382]">
            Loading verification page…
          </main>
        }
      >
        <VerifyContent />
      </Suspense>
    </div>
  );
}
