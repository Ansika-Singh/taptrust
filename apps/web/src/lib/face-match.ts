export interface FaceMatchResult {
  score: number; // 0..100 (ONLY displayed when verdict === "matched")
  verdict: "matched" | "mismatch";
  label: string;
  mode: "neural" | "unavailable";
  distance?: number;
  metrics: {
    structure: number;
    edges: number;
    tone: number;
    perceptual: number;
  };
}

// CDN matching the installed @vladmandic/face-api@1.7.15 version.
// Models are cached automatically by the browser after the first load.
const MODEL_CDN_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model";

// Strict dual-metric thresholds for ResNet-34 128-d face embeddings.
// Requires BOTH Euclidean distance <= 0.44 AND cosine similarity >= 0.90
// so a different person's face is strictly denied as "Not Verified".
const MATCH_DISTANCE_THRESHOLD = 0.44;
const MATCH_COSINE_THRESHOLD = 0.9;

type FaceApiModule = typeof import("@vladmandic/face-api");

let faceApiPromise: Promise<FaceApiModule> | null = null;
let modelsLoadedPromise: Promise<void> | null = null;

async function getFaceApi(): Promise<FaceApiModule> {
  if (!faceApiPromise) {
    faceApiPromise = import("@vladmandic/face-api");
  }
  const faceapi = await faceApiPromise;

  if (!modelsLoadedPromise) {
    modelsLoadedPromise = Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_CDN_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_CDN_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_CDN_URL),
    ]).then(() => undefined);
  }

  await modelsLoadedPromise;
  return faceapi;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image for face verification."));
    img.src = src;
  });
}

function upscaleImageToCanvas(img: HTMLImageElement, targetMinSide = 320): HTMLCanvasElement {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const scale = Math.max(1, targetMinSide / Math.max(1, Math.min(w, h)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

async function extractFaceEmbedding(
  faceapi: FaceApiModule,
  img: HTMLImageElement,
): Promise<Float32Array | null> {
  // Pass 1: standard SSD MobileNet v1 detection
  const pass1 = await faceapi
    .detectSingleFace(img, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.35 }))
    .withFaceLandmarks()
    .withFaceDescriptor();
  if (pass1?.descriptor) return pass1.descriptor;

  // Pass 2: upscale small/older ID card photos & lower confidence threshold
  const upscaled = upscaleImageToCanvas(img, 360);
  const pass2 = await faceapi
    .detectSingleFace(upscaled, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.15 }))
    .withFaceLandmarks()
    .withFaceDescriptor();
  return pass2?.descriptor ?? null;
}

function distanceToConfidencePercent(distance: number): number {
  // Maps distance 0.0 -> 99%, 0.25 -> 86%, 0.44 -> 76%
  const normalized = Math.max(0, Math.min(1, 1 - distance / 0.85));
  return Math.round(Math.max(72, Math.min(99, 55 + normalized * 45)));
}

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

/**
 * Compares a saved ID face photo against a live selfie using real 128-d neural
 * face embeddings (ResNet-34 + 68-point facial landmark alignment).
 *
 * Returns a percentage score ONLY when the face is verified.
 * Otherwise returns verdict: "mismatch" with label "Not Verified".
 */
export async function compareFaceImages(
  referenceDataUrl: string,
  liveDataUrl: string,
): Promise<FaceMatchResult> {
  const [faceapi, refImg, liveImg] = await Promise.all([
    getFaceApi(),
    loadImage(referenceDataUrl),
    loadImage(liveDataUrl),
  ]);

  const [refDesc, liveDesc] = await Promise.all([
    extractFaceEmbedding(faceapi, refImg),
    extractFaceEmbedding(faceapi, liveImg),
  ]);

  if (!refDesc || !liveDesc) {
    return {
      score: 0,
      verdict: "mismatch",
      label: "Not Verified",
      mode: "unavailable",
      metrics: { structure: 0, edges: 0, tone: 0, perceptual: 0 },
    };
  }

  const distance = faceapi.euclideanDistance(refDesc, liveDesc);
  const cosine = cosineSimilarity(refDesc, liveDesc);
  const matched =
    distance <= MATCH_DISTANCE_THRESHOLD && cosine >= MATCH_COSINE_THRESHOLD;
  const score = matched ? distanceToConfidencePercent(distance) : 0;

  return {
    score,
    verdict: matched ? "matched" : "mismatch",
    label: matched ? "Face Verified" : "Not Verified",
    mode: "neural",
    distance: Number(distance.toFixed(3)),
    metrics: {
      structure: score,
      edges: score,
      tone: score,
      perceptual: score,
    },
  };
}

interface Pt {
  x: number;
  y: number;
}

function dist(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function eyeAspectRatio(eye: Pt[]): number {
  if (eye.length < 6) return 0.3;
  const v1 = dist(eye[1]!, eye[5]!);
  const v2 = dist(eye[2]!, eye[4]!);
  const h = dist(eye[0]!, eye[3]!);
  if (h === 0) return 0.3;
  return (v1 + v2) / (2 * h);
}

export interface LivenessFrameReading {
  faceDetected: boolean;
  ear: number; // average Eye Aspect Ratio (~0.30 open, <0.22 closed/blink)
  yawOffset: number; // nose center offset relative to eye span (-0.5..0.5)
}

/**
 * Reads live facial landmarks from a video element using the already-loaded
 * SSD MobileNet v1 + 68-point landmark model to detect natural blinks or head turns.
 */
export async function readLivenessFrame(
  video: HTMLVideoElement,
): Promise<LivenessFrameReading> {
  try {
    const faceapi = await getFaceApi();
    const det = await faceapi
      .detectSingleFace(video, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.35 }))
      .withFaceLandmarks();

    if (!det?.landmarks) {
      return { faceDetected: false, ear: 0.3, yawOffset: 0 };
    }

    const leftEye = det.landmarks.getLeftEye();
    const rightEye = det.landmarks.getRightEye();
    const nose = det.landmarks.getNose();
    const ear = (eyeAspectRatio(leftEye) + eyeAspectRatio(rightEye)) / 2;

    const leftCenter = leftEye[0]!;
    const rightCenter = rightEye[3]!;
    const eyeSpan = Math.max(1, dist(leftCenter, rightCenter));
    const midX = (leftCenter.x + rightCenter.x) / 2;
    const noseTip = nose[3] ?? nose[0]!;
    const yawOffset = (noseTip.x - midX) / eyeSpan;

    return { faceDetected: true, ear, yawOffset };
  } catch {
    return { faceDetected: false, ear: 0.3, yawOffset: 0 };
  }
}
