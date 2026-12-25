export interface FaceMatchResult {
  score: number; // 0..100
  verdict: "matched" | "partial" | "mismatch";
  label: string;
  metrics: {
    structure: number;
    edges: number;
    tone: number;
    perceptual: number;
  };
}

const SIZE = 64;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image for comparison."));
    img.src = src;
  });
}

function getNormalizedPixels(img: HTMLImageElement): {
  gray: Float32Array;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
} {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas context unavailable.");
  }

  // Center-crop to square
  const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = ((img.naturalWidth || img.width) - side) / 2;
  const sy = ((img.naturalHeight || img.height) - side) / 2;

  ctx.drawImage(img, sx, sy, side, side, 0, 0, SIZE, SIZE);
  const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
  const n = SIZE * SIZE;
  const gray = new Float32Array(n);
  const r = new Float32Array(n);
  const g = new Float32Array(n);
  const b = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const rr = data[i * 4] ?? 0;
    const gg = data[i * 4 + 1] ?? 0;
    const bb = data[i * 4 + 2] ?? 0;
    r[i] = rr;
    g[i] = gg;
    b[i] = bb;
    gray[i] = 0.299 * rr + 0.587 * gg + 0.114 * bb;
  }

  // Normalize brightness/contrast for lighting robustness
  let mean = 0;
  for (let i = 0; i < n; i++) mean += gray[i]!;
  mean /= n;
  let variance = 0;
  for (let i = 0; i < n; i++) {
    const d = gray[i]! - mean;
    variance += d * d;
  }
  const std = Math.sqrt(variance / n) || 1;
  for (let i = 0; i < n; i++) {
    gray[i] = (gray[i]! - mean) / std;
  }

  return { gray, r, g, b };
}

function ncc(a: Float32Array, b: Float32Array): number {
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    num += a[i]! * b[i]!;
    da += a[i]! * a[i]!;
    db += b[i]! * b[i]!;
  }
  const denom = Math.sqrt(da * db);
  if (denom === 0) return 0;
  // Map [-1, 1] -> [0, 1]
  return Math.max(0, Math.min(1, (num / denom + 1) / 2));
}

function sobelMagnitude(gray: Float32Array): Float32Array {
  const out = new Float32Array(gray.length);
  for (let y = 1; y < SIZE - 1; y++) {
    for (let x = 1; x < SIZE - 1; x++) {
      const idx = y * SIZE + x;
      const gx =
        -gray[idx - SIZE - 1]! +
        gray[idx - SIZE + 1]! -
        2 * gray[idx - 1]! +
        2 * gray[idx + 1]! -
        gray[idx + SIZE - 1]! +
        gray[idx + SIZE + 1]!;
      const gy =
        -gray[idx - SIZE - 1]! -
        2 * gray[idx - SIZE]! -
        gray[idx - SIZE + 1]! +
        gray[idx + SIZE - 1]! +
        2 * gray[idx + SIZE]! +
        gray[idx + SIZE + 1]!;
      out[idx] = Math.sqrt(gx * gx + gy * gy);
    }
  }
  return out;
}

function histogramSimilarity(
  a: { r: Float32Array; g: Float32Array; b: Float32Array },
  b: { r: Float32Array; g: Float32Array; b: Float32Array },
): number {
  const bins = 16;
  const ha = new Float32Array(bins * 3);
  const hb = new Float32Array(bins * 3);
  for (let i = 0; i < a.r.length; i++) {
    ha[Math.min(bins - 1, Math.floor((a.r[i]! / 256) * bins))]! += 1;
    ha[bins + Math.min(bins - 1, Math.floor((a.g[i]! / 256) * bins))]! += 1;
    ha[bins * 2 + Math.min(bins - 1, Math.floor((a.b[i]! / 256) * bins))]! += 1;

    hb[Math.min(bins - 1, Math.floor((b.r[i]! / 256) * bins))]! += 1;
    hb[bins + Math.min(bins - 1, Math.floor((b.g[i]! / 256) * bins))]! += 1;
    hb[bins * 2 + Math.min(bins - 1, Math.floor((b.b[i]! / 256) * bins))]! += 1;
  }
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < ha.length; i++) {
    dot += ha[i]! * hb[i]!;
    na += ha[i]! * ha[i]!;
    nb += hb[i]! * hb[i]!;
  }
  const denom = Math.sqrt(na * nb);
  return denom === 0 ? 0 : Math.max(0, Math.min(1, dot / denom));
}

function averageHashSimilarity(grayA: Float32Array, grayB: Float32Array): number {
  const grid = 8;
  const step = SIZE / grid;
  const valsA: number[] = [];
  const valsB: number[] = [];
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      let sumA = 0;
      let sumB = 0;
      for (let y = 0; y < step; y++) {
        for (let x = 0; x < step; x++) {
          const idx = (gy * step + y) * SIZE + (gx * step + x);
          sumA += grayA[idx]!;
          sumB += grayB[idx]!;
        }
      }
      valsA.push(sumA / (step * step));
      valsB.push(sumB / (step * step));
    }
  }
  const meanA = valsA.reduce((s, v) => s + v, 0) / valsA.length;
  const meanB = valsB.reduce((s, v) => s + v, 0) / valsB.length;
  let matches = 0;
  for (let i = 0; i < valsA.length; i++) {
    if ((valsA[i]! >= meanA) === (valsB[i]! >= meanB)) matches += 1;
  }
  return matches / valsA.length;
}

export async function compareFaceImages(
  referenceDataUrl: string,
  liveDataUrl: string,
): Promise<FaceMatchResult> {
  const [refImg, liveImg] = await Promise.all([
    loadImage(referenceDataUrl),
    loadImage(liveDataUrl),
  ]);

  const ref = getNormalizedPixels(refImg);
  const live = getNormalizedPixels(liveImg);

  const structure = ncc(ref.gray, live.gray);
  const edges = ncc(sobelMagnitude(ref.gray), sobelMagnitude(live.gray));
  const tone = histogramSimilarity(ref, live);
  const perceptual = averageHashSimilarity(ref.gray, live.gray);

  // Weighted similarity score
  const combined = structure * 0.35 + edges * 0.25 + tone * 0.2 + perceptual * 0.2;
  const score = Math.round(Math.max(0, Math.min(100, combined * 100)));

  let verdict: FaceMatchResult["verdict"] = "mismatch";
  let label = "Face Mismatch";
  if (score >= 62) {
    verdict = "matched";
    label = "Face Matched";
  } else if (score >= 45) {
    verdict = "partial";
    label = "Partial Match — Retake in better lighting";
  }

  return {
    score,
    verdict,
    label,
    metrics: {
      structure: Math.round(structure * 100),
      edges: Math.round(edges * 100),
      tone: Math.round(tone * 100),
      perceptual: Math.round(perceptual * 100),
    },
  };
}
