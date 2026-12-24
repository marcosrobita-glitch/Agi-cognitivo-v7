import test from "node:test";
import assert from "node:assert/strict";
import {
  assessGrayscaleQuality,
  computeEnrollmentCentroid,
  computeFrameLivenessDelta,
  cosineSimilarity,
  evaluateFaceMatch,
  extractDescriptorFromGrayscale,
  FACE_DESCRIPTOR_DIM,
  isValidFaceDescriptor,
} from "./faceBiometrics";

function makeSyntheticFace(width: number, height: number, brightnessOffset = 0, shiftX = 0): Uint8Array {
  const buf = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = (x + shiftX) / width;
      const ny = y / height;
      // Oval face base
      const dx = (nx - 0.5) / 0.34;
      const dy = (ny - 0.5) / 0.44;
      const faceDist = dx * dx + dy * dy;
      let val = faceDist < 1 ? 185 - faceDist * 35 : 40;
      // Left eye
      const le = Math.pow((nx - 0.37) / 0.08, 2) + Math.pow((ny - 0.39) / 0.055, 2);
      if (le < 1) val -= 95;
      // Right eye
      const re = Math.pow((nx - 0.63) / 0.08, 2) + Math.pow((ny - 0.39) / 0.055, 2);
      if (re < 1) val -= 95;
      // Nose bridge
      if (Math.abs(nx - 0.5) < 0.045 && ny > 0.42 && ny < 0.63) val += 28;
      // Mouth
      const mouth = Math.pow((nx - 0.5) / 0.16, 2) + Math.pow((ny - 0.72) / 0.045, 2);
      if (mouth < 1) val -= 80;
      buf[y * width + x] = Math.min(255, Math.max(0, Math.round(val + brightnessOffset)));
    }
  }
  return buf;
}

function makeDifferentPattern(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      buf[y * width + x] = ((Math.floor(x / 8) + Math.floor(y / 8)) % 2 === 0 ? 210 : 35);
    }
  }
  return buf;
}

test("extractDescriptorFromGrayscale outputs normalized 192-dim descriptor", () => {
  const img = makeSyntheticFace(64, 64);
  const desc = extractDescriptorFromGrayscale(img, 64, 64);
  assert.equal(desc.length, FACE_DESCRIPTOR_DIM);
  assert.equal(isValidFaceDescriptor(desc), true);
  assert.ok(cosineSimilarity(desc, desc) > 0.999);
});

test("same face matches across lighting and slight horizontal shift", () => {
  const f1 = extractDescriptorFromGrayscale(makeSyntheticFace(64, 64, 0, 0), 64, 64);
  const f2 = extractDescriptorFromGrayscale(makeSyntheticFace(64, 64, 22, 1), 64, 64);
  const f3 = extractDescriptorFromGrayscale(makeSyntheticFace(64, 64, -18, -1), 64, 64);
  const { centroid, consistencyScore } = computeEnrollmentCentroid([f1, f2, f3]);

  assert.ok(consistencyScore > 0.9);
  const live = extractDescriptorFromGrayscale(makeSyntheticFace(64, 64, 15, 0.5), 64, 64);
  const match = evaluateFaceMatch(live, centroid, "root");
  assert.equal(match.matched, true);
  assert.ok(match.cosineSimilarity >= 0.86);
});

test("different pattern fails biometric verification cleanly", () => {
  const enrolled = extractDescriptorFromGrayscale(makeSyntheticFace(64, 64), 64, 64);
  const impostor = extractDescriptorFromGrayscale(makeDifferentPattern(64, 64), 64, 64);
  const match = evaluateFaceMatch(impostor, enrolled, "architect");
  assert.equal(match.matched, false);
  assert.ok(match.cosineSimilarity < 0.84);
});

test("quality check rejects dark/flat images and accepts clear faces", () => {
  const dark = new Uint8Array(64 * 64).fill(10);
  const darkQ = assessGrayscaleQuality(dark, 64, 64);
  assert.equal(darkQ.ok, false);
  assert.ok(darkQ.issues.length > 0);

  const clear = makeSyntheticFace(64, 64);
  const clearQ = assessGrayscaleQuality(clear, 64, 64);
  assert.equal(clearQ.ok, true);
});

test("liveness delta rejects identical static frames and accepts subtle movement", () => {
  const a = makeSyntheticFace(64, 64, 0, 0);
  const b = makeSyntheticFace(64, 64, 0, 2);
  assert.equal(computeFrameLivenessDelta([a, a]), 0);
  assert.ok(computeFrameLivenessDelta([a, b]) > 0.006);
});
