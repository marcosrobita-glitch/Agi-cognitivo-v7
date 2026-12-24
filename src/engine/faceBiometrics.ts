/**
 * Pure, dependency-free facial descriptor & liveness utilities.
 * Runs fully on-device in the browser (no raw photos ever sent to the server)
 * and shares identical math with server-side verification.
 */

export const FACE_DESCRIPTOR_DIM = 192;
export const FACE_GRID_SIZE = 8; // 8x8 = 64 intensity + 64 Sobel gradient = 128
export const FACE_PROJECTION_BINS = 16; // 16 horizontal + 16 vertical = 32
export const FACE_QUADRANT_HIST_BINS = 8; // 4 quadrants x 8 bins = 32 -> total = 192

export const BIOMETRIC_THRESHOLDS = {
  architectCosineMin: 0.84,
  rootCosineMin: 0.86,
  maxEuclideanDistance: 0.56,
  minQualityScore: 0.28,
  minLivenessDelta: 0.006,
  minEnrollmentSamples: 3,
} as const;

export type BiometricScope = "architect" | "root";

export interface FaceQualityReport {
  brightness: number; // 0..1
  contrast: number; // 0..1 normalized RMS std dev
  sharpness: number; // 0..1 normalized edge energy
  qualityScore: number; // 0..1 composite
  ok: boolean;
  issues: string[];
}

export interface FaceMatchResult {
  matched: boolean;
  cosineSimilarity: number; // -1..1
  euclideanDistance: number; // 0..2
  threshold: number;
  confidencePercent: number; // 0..100
  reason: string;
}

export function l2Normalize(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    const v = Number.isFinite(vec[i]) ? vec[i] : 0;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (norm < 1e-8) {
    return new Array(vec.length).fill(0);
  }
  const out = new Array<number>(vec.length);
  for (let i = 0; i < vec.length; i++) {
    out[i] = Number(((Number.isFinite(vec[i]) ? vec[i] : 0) / norm).toFixed(6));
  }
  return out;
}

export function isValidFaceDescriptor(vec: unknown): vec is number[] {
  if (!Array.isArray(vec) || vec.length !== FACE_DESCRIPTOR_DIM) return false;
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    const v = vec[i];
    if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 2) {
      return false;
    }
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  return norm >= 0.7 && norm <= 1.3;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom < 1e-8) return 0;
  return Math.max(-1, Math.min(1, dot / denom));
}

export function euclideanDistance(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length || a.length === 0) return 2;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

/**
 * Assess brightness, contrast, and edge sharpness on a square grayscale buffer (values 0..255).
 */
export function assessGrayscaleQuality(
  gray: ArrayLike<number>,
  width: number,
  height: number
): FaceQualityReport {
  const n = Math.min(gray.length, width * height);
  if (n < 64 || width < 8 || height < 8) {
    return {
      brightness: 0,
      contrast: 0,
      sharpness: 0,
      qualityScore: 0,
      ok: false,
      issues: ["Resolución facial insuficiente."],
    };
  }

  let sum = 0;
  for (let i = 0; i < n; i++) sum += gray[i];
  const mean = sum / n;

  let varSum = 0;
  for (let i = 0; i < n; i++) {
    const d = gray[i] - mean;
    varSum += d * d;
  }
  const stdDev = Math.sqrt(varSum / n);

  let edgeSum = 0;
  let edgeCount = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const gx = gray[idx + 1] - gray[idx - 1];
      const gy = gray[idx + width] - gray[idx - width];
      edgeSum += Math.abs(gx) + Math.abs(gy);
      edgeCount++;
    }
  }

  const brightness = Math.min(1, Math.max(0, mean / 255));
  const contrast = Math.min(1, Math.max(0, stdDev / 64));
  const sharpness = edgeCount > 0 ? Math.min(1, Math.max(0, edgeSum / edgeCount / 42)) : 0;

  const issues: string[] = [];
  if (brightness < 0.16) issues.push("Iluminación demasiado baja.");
  else if (brightness > 0.90) issues.push("Exceso de luz / sobreexposición.");
  if (contrast < 0.20) issues.push("Poco contraste (acerca tu rostro o mejora la luz).");
  if (sharpness < 0.16) issues.push("Imagen borrosa o cámara cubierta.");

  const brightnessPenalty =
    brightness < 0.16 ? brightness / 0.16 : brightness > 0.9 ? (1 - brightness) / 0.1 : 1;
  const qualityScore = Math.min(
    1,
    Math.max(0, (contrast * 0.45 + sharpness * 0.35 + Math.min(1, Math.max(0, brightnessPenalty)) * 0.2))
  );

  return {
    brightness: Number(brightness.toFixed(3)),
    contrast: Number(contrast.toFixed(3)),
    sharpness: Number(sharpness.toFixed(3)),
    qualityScore: Number(qualityScore.toFixed(3)),
    ok: issues.length === 0 && qualityScore >= BIOMETRIC_THRESHOLDS.minQualityScore,
    issues,
  };
}

/**
 * Extracts a deterministic 192-dimensional illumination-normalized descriptor
 * from a square grayscale face crop (e.g., 64x64 pixels, values 0..255).
 */
export function extractDescriptorFromGrayscale(
  gray: ArrayLike<number>,
  width: number,
  height: number
): number[] {
  const n = width * height;
  if (n === 0 || gray.length < n) {
    return new Array(FACE_DESCRIPTOR_DIM).fill(0);
  }

  // Illumination z-score normalization (robust to global brightness/contrast changes)
  let sum = 0;
  for (let i = 0; i < n; i++) sum += gray[i];
  const mean = sum / n;

  let varSum = 0;
  for (let i = 0; i < n; i++) {
    const d = gray[i] - mean;
    varSum += d * d;
  }
  const std = Math.max(12, Math.sqrt(varSum / n));
  const norm = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    norm[i] = Math.max(-3, Math.min(3, (gray[i] - mean) / std));
  }

  const features: number[] = [];

  // 1) 8x8 spatial intensity grid (64 dims)
  const cellW = width / FACE_GRID_SIZE;
  const cellH = height / FACE_GRID_SIZE;
  for (let gy = 0; gy < FACE_GRID_SIZE; gy++) {
    const y0 = Math.floor(gy * cellH);
    const y1 = Math.max(y0 + 1, Math.floor((gy + 1) * cellH));
    for (let gx = 0; gx < FACE_GRID_SIZE; gx++) {
      const x0 = Math.floor(gx * cellW);
      const x1 = Math.max(x0 + 1, Math.floor((gx + 1) * cellW));
      let acc = 0;
      let cnt = 0;
      for (let y = y0; y < y1 && y < height; y++) {
        for (let x = x0; x < x1 && x < width; x++) {
          acc += norm[y * width + x];
          cnt++;
        }
      }
      features.push(cnt > 0 ? acc / cnt : 0);
    }
  }

  // 2) 8x8 Sobel gradient magnitude grid (64 dims)
  for (let gy = 0; gy < FACE_GRID_SIZE; gy++) {
    const y0 = Math.max(1, Math.floor(gy * cellH));
    const y1 = Math.min(height - 1, Math.max(y0 + 1, Math.floor((gy + 1) * cellH)));
    for (let gx = 0; gx < FACE_GRID_SIZE; gx++) {
      const x0 = Math.max(1, Math.floor(gx * cellW));
      const x1 = Math.min(width - 1, Math.max(x0 + 1, Math.floor((gx + 1) * cellW)));
      let acc = 0;
      let cnt = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const idx = y * width + x;
          const dx =
            -norm[idx - width - 1] + norm[idx - width + 1] -
            2 * norm[idx - 1] + 2 * norm[idx + 1] -
            norm[idx + width - 1] + norm[idx + width + 1];
          const dy =
            -norm[idx - width - 1] - 2 * norm[idx - width] - norm[idx - width + 1] +
            norm[idx + width - 1] + 2 * norm[idx + width] + norm[idx + width + 1];
          acc += Math.sqrt(dx * dx + dy * dy);
          cnt++;
        }
      }
      features.push(cnt > 0 ? (acc / cnt) * 0.35 : 0);
    }
  }

  // 3) 16 horizontal + 16 vertical luminance projections (32 dims)
  const bandH = height / FACE_PROJECTION_BINS;
  for (let b = 0; b < FACE_PROJECTION_BINS; b++) {
    const y0 = Math.floor(b * bandH);
    const y1 = Math.max(y0 + 1, Math.floor((b + 1) * bandH));
    let acc = 0;
    let cnt = 0;
    for (let y = y0; y < y1 && y < height; y++) {
      for (let x = 0; x < width; x++) {
        acc += norm[y * width + x];
        cnt++;
      }
    }
    features.push(cnt > 0 ? acc / cnt : 0);
  }
  const bandW = width / FACE_PROJECTION_BINS;
  for (let b = 0; b < FACE_PROJECTION_BINS; b++) {
    const x0 = Math.floor(b * bandW);
    const x1 = Math.max(x0 + 1, Math.floor((b + 1) * bandW));
    let acc = 0;
    let cnt = 0;
    for (let y = 0; y < height; y++) {
      for (let x = x0; x < x1 && x < width; x++) {
        acc += norm[y * width + x];
        cnt++;
      }
    }
    features.push(cnt > 0 ? acc / cnt : 0);
  }

  // 4) 4-quadrant local contrast histograms (32 dims)
  const midX = Math.floor(width / 2);
  const midY = Math.floor(height / 2);
  const quadrants: Array<[number, number, number, number]> = [
    [0, 0, midX, midY],
    [midX, 0, width, midY],
    [0, midY, midX, height],
    [midX, midY, width, height],
  ];
  for (const [qx0, qy0, qx1, qy1] of quadrants) {
    const hist = new Array<number>(FACE_QUADRANT_HIST_BINS).fill(0);
    let cnt = 0;
    for (let y = qy0; y < qy1; y++) {
      for (let x = qx0; x < qx1; x++) {
        const val = norm[y * width + x]; // -3..3
        const bin = Math.min(
          FACE_QUADRANT_HIST_BINS - 1,
          Math.max(0, Math.floor(((val + 3) / 6) * FACE_QUADRANT_HIST_BINS))
        );
        hist[bin]++;
        cnt++;
      }
    }
    for (let b = 0; b < FACE_QUADRANT_HIST_BINS; b++) {
      features.push(cnt > 0 ? (hist[b] / cnt) * 3 : 0);
    }
  }

  return l2Normalize(features.slice(0, FACE_DESCRIPTOR_DIM));
}

/**
 * Computes average pairwise motion/liveness delta between consecutive grayscale frames.
 */
export function computeFrameLivenessDelta(frames: ArrayLike<number>[]): number {
  if (!frames || frames.length < 2) return 0;
  let totalDelta = 0;
  let pairs = 0;
  for (let f = 1; f < frames.length; f++) {
    const prev = frames[f - 1];
    const curr = frames[f];
    const len = Math.min(prev.length, curr.length);
    if (len === 0) continue;
    let diff = 0;
    for (let i = 0; i < len; i++) {
      diff += Math.abs(curr[i] - prev[i]) / 255;
    }
    totalDelta += diff / len;
    pairs++;
  }
  return pairs > 0 ? Number((totalDelta / pairs).toFixed(4)) : 0;
}

/**
 * Computes normalized centroid vector and intra-sample consistency score from enrollment captures.
 */
export function computeEnrollmentCentroid(samples: number[][]): {
  centroid: number[];
  consistencyScore: number;
} {
  if (!samples || samples.length === 0) {
    return { centroid: new Array(FACE_DESCRIPTOR_DIM).fill(0), consistencyScore: 0 };
  }
  const acc = new Array<number>(FACE_DESCRIPTOR_DIM).fill(0);
  for (const s of samples) {
    for (let i = 0; i < FACE_DESCRIPTOR_DIM; i++) {
      acc[i] += s[i] || 0;
    }
  }
  const centroid = l2Normalize(acc);
  let simSum = 0;
  for (const s of samples) {
    simSum += cosineSimilarity(s, centroid);
  }
  const consistencyScore = Number((simSum / samples.length).toFixed(4));
  return { centroid, consistencyScore };
}

export function evaluateFaceMatch(
  candidate: number[],
  stored: number[],
  scope: BiometricScope,
  customThreshold?: number
): FaceMatchResult {
  const threshold =
    typeof customThreshold === "number" && Number.isFinite(customThreshold)
      ? Math.min(0.98, Math.max(0.65, customThreshold))
      : scope === "root"
      ? BIOMETRIC_THRESHOLDS.rootCosineMin
      : BIOMETRIC_THRESHOLDS.architectCosineMin;

  if (!isValidFaceDescriptor(candidate) || !isValidFaceDescriptor(stored)) {
    return {
      matched: false,
      cosineSimilarity: 0,
      euclideanDistance: 2,
      threshold,
      confidencePercent: 0,
      reason: "Descriptor facial inválido.",
    };
  }

  const cos = cosineSimilarity(candidate, stored);
  const dist = euclideanDistance(candidate, stored);
  const matched = cos >= threshold && dist <= BIOMETRIC_THRESHOLDS.maxEuclideanDistance;
  const confidencePercent = Math.round(Math.max(0, Math.min(100, ((cos + 0.1) / 1.1) * 100)));

  return {
    matched,
    cosineSimilarity: Number(cos.toFixed(4)),
    euclideanDistance: Number(dist.toFixed(4)),
    threshold,
    confidencePercent,
    reason: matched
      ? `Rostro verificado (${confidencePercent}% similitud).`
      : `Coincidencia insuficiente (${confidencePercent}%, umbral mínimo ${Math.round(threshold * 100)}%).`,
  };
}
