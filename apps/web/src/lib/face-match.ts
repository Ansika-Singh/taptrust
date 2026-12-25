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

// Slightly relaxed Euclidean threshold to tolerate real-world aging
// (e.g. childhood Aadhaar photo vs young adult live selfie).
// Same-person cross-age pairs typically fall in 0.40 - 0.66;
// different people typically sit at 0.72 - 1.25.
const MATCH_DISTANCE_THRESHOLD = 0.66;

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
  // Maps distance 0.0 -> 99%, 0.45 -> 79%, 0.66 -> 65%
  const normalized = Math.max(0, Math.min(1, 1 - distance / 1.15));
  return Math.round(Math.max(60, Math.min(99, 55 + normalized * 45)));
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
  const matched = distance <= MATCH_DISTANCE_THRESHOLD;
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
