"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  ScanFace,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import { QrImage } from "@/components/QrImage";
import { TopNav } from "@/components/TopNav";
import { Badge, formatTimestamp } from "@/components/UiBits";
import {
  type FaceMatchResult,
  compareFaceImages,
  readLivenessFrame,
} from "@/lib/face-match";
import {
  type IdentityRecordDTO,
  buildQrPayload,
  formatCountdown,
} from "@/lib/identity";

function WalletContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const [query, setQuery] = useState(initialQuery);
  const [totalCount, setTotalCount] = useState(0);
  const [records, setRecords] = useState<IdentityRecordDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState<IdentityRecordDTO | null>(null);
  const [refFace, setRefFace] = useState<string>("");
  const [loadingFace, setLoadingFace] = useState(false);

  // Face recognition state (MUST pass before QR & code unlock)
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const selfieFileRef = useRef<HTMLInputElement>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [livePhoto, setLivePhoto] = useState("");
  const [verifyingFace, setVerifyingFace] = useState(false);
  const [faceResult, setFaceResult] = useState<FaceMatchResult | null>(null);
  const [faceError, setFaceError] = useState<string | null>(null);
  const [qrUnlocked, setQrUnlocked] = useState(false);

  // Liveness anti-spoofing (blink or slight head turn via 68-point landmarks)
  const livenessTimerRef = useRef<number | null>(null);
  const [livenessPassed, setLivenessPassed] = useState(false);
  const [livenessHint, setLivenessHint] = useState("Blink once or turn head slightly");

  // Live dual-screen sync (turns green automatically when phone verifies QR!)
  const [phoneVerified, setPhoneVerified] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  const stopCamera = useCallback(() => {
    if (livenessTimerRef.current) {
      window.clearInterval(livenessTimerRef.current);
      livenessTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Dual-screen live sync: poll status every 2s once QR is unlocked
  useEffect(() => {
    if (!qrUnlocked || !selected || phoneVerified) return;
    const activeCode = selected.verifyCode;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/records/${selected.id}/status`, { cache: "no-store" });
        const data = (await res.json()) as {
          ok: boolean;
          verifyCode?: string;
          verifiedByPhoneAt?: number | null;
        };
        if (data.ok && data.verifyCode === activeCode && data.verifiedByPhoneAt) {
          setPhoneVerified(true);
        }
      } catch {
        // ignore transient poll error
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [qrUnlocked, selected, phoneVerified]);

  const searchRecords = useCallback(async (q: string) => {
    setLoading(true);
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
        setRecords(data.records);
        if (typeof data.totalCount === "number") setTotalCount(data.totalCount);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void searchRecords(query);
    }, 180);
    return () => clearTimeout(timer);
  }, [query, searchRecords]);

  async function handleSelectGuest(record: IdentityRecordDTO) {
    stopCamera();
    setSelected(record);
    setLivePhoto("");
    setFaceResult(null);
    setFaceError(null);
    setQrUnlocked(false);
    setPhoneVerified(false);
    setLivenessPassed(false);
    setLivenessHint("Blink once or turn head slightly");
    setRefFace("");
    setLoadingFace(true);

    try {
      const res = await fetch(`/api/records/${record.id}/face`);
      const data = (await res.json()) as { ok: boolean; faceImage?: string };
      if (data.ok && data.faceImage) {
        setRefFace(data.faceImage);
      } else {
        setFaceError("Could not load face reference for verification.");
      }
    } catch {
      setFaceError("Network error while preparing face check.");
    } finally {
      setLoadingFace(false);
    }
  }

  async function startCamera() {
    setFaceError(null);
    setLivenessPassed(false);
    setLivenessHint("Blink once or turn head slightly");
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      });
      streamRef.current = stream;
      setCameraOn(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();

          // Real-time anti-spoofing check using 68-point facial landmarks
          let busy = false;
          let sawBlinkDip = false;
          livenessTimerRef.current = window.setInterval(async () => {
            if (busy || !videoRef.current) return;
            busy = true;
            try {
              const reading = await readLivenessFrame(videoRef.current);
              if (!reading.faceDetected) {
                setLivenessHint("Center your face in the camera");
              } else if (reading.ear < 0.22) {
                sawBlinkDip = true;
                setLivenessHint("Blink detected! Open eyes…");
              } else if (sawBlinkDip || Math.abs(reading.yawOffset) > 0.14) {
                setLivenessPassed(true);
                setLivenessHint("Liveness Verified");
                if (livenessTimerRef.current) {
                  window.clearInterval(livenessTimerRef.current);
                  livenessTimerRef.current = null;
                }
              } else {
                setLivenessHint("Blink once or turn head slightly");
              }
            } finally {
              busy = false;
            }
          }, 450);
        }
      }, 60);
    } catch {
      setFaceError("Camera unavailable. You can upload a selfie photo instead.");
    }
  }

  function captureSelfie() {
    const video = videoRef.current;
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
    stopCamera();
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

  async function handleVerifyFaceAndUnlock() {
    if (!selected || !refFace || !livePhoto) return;
    setVerifyingFace(true);
    setFaceError(null);
    try {
      const result = await compareFaceImages(refFace, livePhoto);
      setFaceResult(result);

      if (result.verdict === "matched") {
        // Record returning visit and issue fresh 5-minute QR & code
        const res = await fetch(`/api/records/${selected.id}/checkin`, { method: "POST" });
        const data = (await res.json()) as { ok: boolean; record?: IdentityRecordDTO };
        if (data.ok && data.record) {
          setSelected(data.record);
          setRecords((prev) => prev.map((r) => (r.id === data.record!.id ? data.record! : r)));
          setPhoneVerified(false);
          setQrUnlocked(true);
        } else {
          setFaceError("Face matched, but could not generate QR code. Please try again.");
        }
      } else {
        setQrUnlocked(false);
      }
    } catch {
      setFaceError("Could not compare images. Please retake a clear selfie.");
    } finally {
      setVerifyingFace(false);
    }
  }

  async function refreshCode(recordId: string) {
    if (!qrUnlocked) return;
    setRefreshing(true);
    try {
      const res = await fetch(`/api/records/${recordId}/code`, { method: "POST" });
      const data = (await res.json()) as { ok: boolean; record?: IdentityRecordDTO };
      if (data.ok && data.record) {
        setSelected(data.record);
        setPhoneVerified(false);
        setRecords((prev) => prev.map((r) => (r.id === data.record!.id ? data.record! : r)));
      }
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCopyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleDeleteRecord(record: IdentityRecordDTO) {
    // Simple staff PIN protection (cached per browser session)
    if (typeof window !== "undefined" && sessionStorage.getItem("tt_staff_ok") !== "1") {
      const pin = window.prompt("Enter Staff PIN to delete this record (demo PIN: demo1234):");
      if (pin !== "demo1234") {
        if (pin !== null) setFaceError("Incorrect Staff PIN.");
        return;
      }
      sessionStorage.setItem("tt_staff_ok", "1");
    }

    const confirmed = window.confirm(
      `Delete saved record for "${record.username}"? This permanently removes their saved document image and face photo.`,
    );
    if (!confirmed) return;
    setDeleting(true);
    setFaceError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/records/${record.id}`, { method: "DELETE" });
      if (!res.ok) {
        setFaceError("Could not delete record. Please try again.");
        return;
      }
      stopCamera();
      setRecords((prev) => prev.filter((r) => r.id !== record.id));
      setTotalCount((c) => Math.max(0, c - 1));
      setSelected(null);
      setRefFace("");
      setLivePhoto("");
      setFaceResult(null);
      setQrUnlocked(false);
      setNotice(`Deleted saved record for "${record.username}".`);
    } catch {
      setFaceError("Network error while deleting record.");
    } finally {
      setDeleting(false);
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : undefined;
  const isExpired = selected ? selected.codeExpiresAt <= nowSec : false;
  const qrPayload = selected && qrUnlocked ? buildQrPayload(selected, origin) : "";

  return (
    <main className="tt-container flex-1 py-8 sm:py-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge tone="teal">Returning Guest Check-In · No Re-upload Needed</Badge>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#141619]">
            Identity Wallet
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#4A5160] sm:text-base">
            Already registered once? <strong>Search your saved name</strong>, complete{" "}
            <strong>face recognition first</strong>, then your <strong>18+ QR code</strong> and{" "}
            <strong>verification code</strong> unlock — while your document details stay secret.
          </p>
        </div>
        <Link href="/upload" className="tt-btn-secondary self-start py-2 text-sm sm:self-auto">
          <Upload className="h-4 w-4" />
          First-time Guest? Upload ID
        </Link>
      </div>

      {notice ? (
        <div className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-[#B8D9C8] bg-[#E8F3EE] px-4 py-3 text-sm font-medium text-[#0F5132]">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* STEP 1: Fast Search Across Saved Guests (scales to 1,000+ records) */}
      <section className="tt-card mt-8 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="wallet-search" className="text-sm font-bold text-[#141619]">
            Step 1 — Search saved user name
          </label>
          <span className="text-xs font-medium text-[#6C7382]">
            {totalCount} registered {totalCount === 1 ? "record" : "records"} saved · Document details
            hidden
          </span>
        </div>

        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[#6C7382]" />
          <input
            id="wallet-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type guest name (e.g. Aarav Rao)…"
            className="tt-input py-3.5 pl-11 text-base"
            autoComplete="off"
          />
        </div>

        <div className="mt-5">
          {loading ? (
            <p className="text-sm text-[#6C7382]">Searching saved guests…</p>
          ) : records.length === 0 ? (
            <div className="rounded-xl border border-[#DFDDD4] bg-[#F9F8F5] p-5 text-sm text-[#4A5160]">
              {query.trim() ? (
                <>
                  No saved record matches <strong>&ldquo;{query}&rdquo;</strong>. First-time guest?{" "}
                  <Link href="/upload" className="font-semibold text-[#0F5132] underline">
                    Upload document once
                  </Link>
                  .
                </>
              ) : (
                <>
                  No guests registered yet.{" "}
                  <Link href="/upload" className="font-semibold text-[#0F5132] underline">
                    Register first guest with ID image
                  </Link>
                  .
                </>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {records.map((r) => {
                const isSelected = selected?.id === r.id;
                const returning = r.visitCount > 0;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => void handleSelectGuest(r)}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? "border-[#0F5132] bg-[#E8F3EE] ring-2 ring-[#0F5132]/20"
                        : "border-[#DFDDD4] bg-white hover:border-[#0F5132]/50 hover:bg-[#F9F8F5]"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#141619] text-sm font-bold text-white">
                        {r.username.charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[#141619]">
                          {r.username}
                        </div>
                        <div className="text-xs text-[#6C7382]">
                          {returning
                            ? `Returning · ${r.visitCount} visit${r.visitCount === 1 ? "" : "s"}`
                            : "Registered · Ready for check-in"}
                        </div>
                      </div>
                    </div>
                    <Badge tone={returning ? "teal" : "muted"}>
                      {returning ? "Saved" : "New"}
                    </Badge>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* STEP 2: Face Recognition FIRST (before QR & Code unlock!) */}
      {selected ? (
        <section className="mt-8 grid gap-6 lg:grid-cols-12">
          <div className="tt-card p-6 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#141619]">
                <ScanFace className="h-5 w-5 text-[#0F5132]" />
                Step 2 — Face Recognition First
              </h2>
              <div className="flex items-center gap-2">
                <Badge tone="teal">AI Face Model (128-d)</Badge>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDeleteRecord(selected)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#F3C4C4] bg-[#FEF2F2] px-2.5 py-1 text-xs font-semibold text-[#991B1B] transition hover:bg-[#FEE2E2] disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {deleting ? "Deleting…" : "Delete Record"}
                </button>
              </div>
            </div>
            <p className="mt-1 text-xs text-[#6C7382]">
              No document re-upload needed for <strong>{selected.username}</strong>. Confirm your
              face first to unlock the 18+ QR &amp; verification code.
            </p>

            {loadingFace ? (
              <div className="mt-6 flex items-center gap-2 text-sm text-[#6C7382]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Preparing encrypted face check…
              </div>
            ) : (
              <>
                <div className="mt-5 flex flex-col items-center rounded-xl border border-[#DFDDD4] bg-[#F9F8F5] p-5">
                  {cameraOn ? (
                    <div className="h-52 w-52 overflow-hidden rounded-2xl border-2 border-[#141619] bg-black">
                      <video
                        ref={videoRef}
                        playsInline
                        muted
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : livePhoto ? (
                    <img
                      src={livePhoto}
                      alt="Your captured selfie"
                      className="h-52 w-52 rounded-2xl border-2 border-[#0F5132] object-cover shadow-xs"
                    />
                  ) : (
                    <div className="flex h-52 w-52 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#C8C5B9] bg-white px-4 text-center text-xs text-[#6C7382]">
                      <Camera className="mb-2 h-7 w-7 text-[#8B919D]" />
                      Look at the camera or upload a selfie to unlock your QR &amp; code
                    </div>
                  )}

                  {cameraOn ? (
                    <div className="mb-3">
                      <Badge tone={livenessPassed ? "teal" : "amber"}>
                        <Eye className="h-3.5 w-3.5" />
                        {livenessHint}
                      </Badge>
                    </div>
                  ) : livenessPassed ? (
                    <div className="mb-3">
                      <Badge tone="teal">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Liveness Verified (Anti-Spoof)
                      </Badge>
                    </div>
                  ) : null}

                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {cameraOn ? (
                      <button
                        type="button"
                        onClick={captureSelfie}
                        className="tt-btn-primary py-2 text-sm"
                      >
                        Capture Face
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void startCamera()}
                        className="tt-btn-dark py-2 text-sm"
                      >
                        <Camera className="h-4 w-4" />
                        {livePhoto ? "Retake Photo" : "Start Camera"}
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
                  disabled={!livePhoto || !refFace || verifyingFace}
                  onClick={() => void handleVerifyFaceAndUnlock()}
                  className="tt-btn-primary mt-5 w-full py-3 text-base"
                >
                  {verifyingFace ? (
                    <>
                      <Loader2 className="h-4.5 w-4.5 animate-spin" />
                      Recognizing Face…
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-4.5 w-4.5" />
                      Verify Face &amp; Unlock QR Code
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
                      <span className="text-sm font-bold">{faceResult.label}</span>
                      {faceResult.verdict === "matched" ? (
                        <span className="font-mono text-lg font-bold">{faceResult.score}%</span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>

          {/* STEP 3: Locked until face passes, then shows QR + Code + 18+ + Privacy Shield */}
          <div className="tt-card-elevated flex flex-col justify-between p-6 lg:col-span-6">
            {!qrUnlocked ? (
              <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F4F3EF] text-[#6C7382] ring-1 ring-[#DFDDD4]">
                  <Lock className="h-8 w-8" />
                </span>
                <h2 className="mt-5 text-xl font-bold text-[#141619]">
                  Step 3 — QR &amp; Code Locked
                </h2>
                <p className="mt-2 max-w-sm text-sm text-[#6C7382]">
                  Complete face recognition for <strong>{selected.username}</strong> first. Once
                  matched, your 18+ QR scanner code and verification code will appear here.
                </p>

                <div className="mt-8 w-full max-w-sm rounded-xl border border-[#DFDDD4] bg-[#F9F8F5] p-4 text-left text-xs">
                  <div className="font-semibold uppercase tracking-wider text-[#0F5132]">
                    Privacy Protected
                  </div>
                  <ul className="mt-2 space-y-1.5 text-[#4A5160]">
                    <li className="flex items-center gap-2">
                      <X className="h-3.5 w-3.5 text-[#991B1B]" /> Document image is never exposed
                    </li>
                    <li className="flex items-center gap-2">
                      <X className="h-3.5 w-3.5 text-[#991B1B]" /> Date of birth &amp; ID number stay
                      secret
                    </li>
                  </ul>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center text-center">
                <div className="flex w-full items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#0F5132]">
                    <QrCode className="h-4 w-4" />
                    Step 3 — Unlocked 18+ Pass
                  </span>
                  <Badge tone={isExpired ? "red" : "amber"}>
                    <Clock className="h-3.5 w-3.5" />
                    {isExpired
                      ? "Expired"
                      : `Expires in ${formatCountdown(selected.codeExpiresAt, nowSec)}`}
                  </Badge>
                </div>

                {/* Live Dual-Screen Sync Banner (turns green when phone verifies!) */}
                {phoneVerified ? (
                  <div className="mb-4 flex w-full items-center gap-3 rounded-xl border border-[#0F5132] bg-[#E8F3EE] p-4 text-left text-[#0F5132] shadow-xs">
                    <Smartphone className="h-7 w-7 shrink-0" />
                    <div>
                      <div className="text-base font-bold">
                        VERIFIED ON PHONE — ENTRY ALLOWED
                      </div>
                      <div className="text-xs">
                        One-time code consumed · Replay blocked · Live sync confirmed!
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Status Badges */}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Badge tone="teal">
                    <UserCheck className="h-3.5 w-3.5" /> Face Matched
                  </Badge>
                  {livenessPassed ? (
                    <Badge tone="teal">
                      <Eye className="h-3.5 w-3.5" /> Liveness ✓
                    </Badge>
                  ) : null}
                  <Badge tone={selected.isAdult ? "teal" : "red"}>
                    {selected.isAdult ? (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5" /> 18+ Verified
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="h-3.5 w-3.5" /> Under 18
                      </>
                    )}
                  </Badge>
                  <Badge tone="muted">One-Time Use</Badge>
                  <Badge tone="muted">Visit #{selected.visitCount}</Badge>
                </div>

                <div className="mt-5 flex flex-col items-center">
                  <QrImage value={qrPayload} size={215} label={`18+ QR for ${selected.username}`} />
                  <p className="mt-2.5 text-xs text-[#6C7382]">
                    Scan with any phone camera to open <strong>Send &amp; Verify</strong>
                  </p>
                </div>

                <div className="mt-5 w-full rounded-xl border border-[#DFDDD4] bg-[#F9F8F5] p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#6C7382]">
                    One-Time Verification Code
                  </div>
                  <div className="mt-2 flex items-center justify-center gap-3">
                    <span className="font-mono text-3xl font-bold tracking-[0.2em] text-[#141619]">
                      {selected.verifyCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(selected.verifyCode)}
                      className="rounded-lg border border-[#C8C5B9] bg-white p-2 text-[#141619] transition hover:bg-[#ECEAE3]"
                      aria-label="Copy code"
                    >
                      {copied ? (
                        <Check className="h-4 w-4 text-[#0F5132]" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  <div className="mt-2 text-xs text-[#6C7382]">
                    Last check-in: {formatTimestamp(selected.lastVisitAt)}
                  </div>
                </div>

                {/* Zero-Exposure Privacy Summary */}
                <div className="mt-4 grid w-full grid-cols-2 gap-3 text-left text-xs">
                  <div className="rounded-lg border border-[#B8D9C8] bg-[#E8F3EE] p-3">
                    <div className="font-semibold text-[#0F5132]">Shared at Desk</div>
                    <div className="mt-1 text-[#141619]">• 18+ status only</div>
                    <div className="text-[#141619]">• QR &amp; one-time code</div>
                    <div className="text-[#141619]">• Face match passed</div>
                  </div>
                  <div className="rounded-lg border border-[#DFDDD4] bg-[#F4F3EF] p-3">
                    <div className="font-semibold text-[#4A5160]">Kept Secret</div>
                    <div className="mt-1 text-[#6C7382]">• ID document image</div>
                    <div className="text-[#6C7382]">• Date of birth &amp; age</div>
                    <div className="text-[#6C7382]">• Document number</div>
                  </div>
                </div>

                <div className="mt-5 flex w-full flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void refreshCode(selected.id)}
                    disabled={refreshing}
                    className={`flex-1 py-2.5 text-sm ${phoneVerified ? "tt-btn-primary" : "tt-btn-secondary"}`}
                  >
                    <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                    New Code
                  </button>
                  {!phoneVerified ? (
                    <Link
                      href={`/verify?code=${encodeURIComponent(selected.verifyCode)}`}
                      className="tt-btn-primary flex-1 py-2.5 text-sm"
                    >
                      Verify at Desk →
                    </Link>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        </section>
      ) : null}
    </main>
  );
}

export default function WalletPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <TopNav />
      <Suspense
        fallback={
          <main className="tt-container flex-1 py-12 text-sm text-[#6C7382]">
            Loading wallet…
          </main>
        }
      >
        <WalletContent />
      </Suspense>
    </div>
  );
}
