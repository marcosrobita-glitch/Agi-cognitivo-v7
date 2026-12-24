import crypto from "crypto";
import type { Express } from "express";

// Scoped pairing tokens solely for external device bridges (Mining Rig workers & Termux WS)
const SESSION_SIGNING_SECRET =
  process.env.OWNER_SESSION_SECRET && process.env.OWNER_SESSION_SECRET.trim().length >= 16
    ? process.env.OWNER_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString("hex");

const revokedRigIds = new Set<string>();
const revokedTermuxBridgeIds = new Set<string>();

export function issueRigWorkerToken(rigId: string): string {
  revokedRigIds.delete(rigId);
  const payload = Buffer.from(
    JSON.stringify({
      role: "rig_worker",
      rigId,
      iat: Date.now(),
      jti: crypto.randomBytes(12).toString("hex"),
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SIGNING_SECRET)
    .update(`rig:${payload}`)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function revokeRigWorkerToken(rigId: string): void {
  revokedRigIds.add(rigId);
}

export function verifyRigWorkerToken(token: string): { valid: boolean; rigId?: string } {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return { valid: false };
    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return { valid: false };

    const expectedSig = crypto
      .createHmac("sha256", SESSION_SIGNING_SECRET)
      .update(`rig:${payloadB64}`)
      .digest();
    const providedSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
      return { valid: false };
    }

    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (
      !parsed ||
      parsed.role !== "rig_worker" ||
      typeof parsed.rigId !== "string" ||
      !parsed.rigId ||
      revokedRigIds.has(parsed.rigId)
    ) {
      return { valid: false };
    }
    return { valid: true, rigId: parsed.rigId };
  } catch {
    return { valid: false };
  }
}

export function issueTermuxBridgeToken(deviceId: string): string {
  revokedTermuxBridgeIds.delete(deviceId);
  const payload = Buffer.from(
    JSON.stringify({
      role: "termux_ws_bridge",
      deviceId,
      iat: Date.now(),
      jti: crypto.randomBytes(12).toString("hex"),
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SIGNING_SECRET)
    .update(`termux:${payload}`)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function revokeTermuxBridgeToken(deviceId?: string): void {
  if (!deviceId) {
    revokedTermuxBridgeIds.clear();
    return;
  }
  revokedTermuxBridgeIds.add(deviceId);
}

export function verifyTermuxBridgeToken(token: string): { valid: boolean; deviceId?: string } {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return { valid: false };
    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return { valid: false };

    const expectedSig = crypto
      .createHmac("sha256", SESSION_SIGNING_SECRET)
      .update(`termux:${payloadB64}`)
      .digest();
    const providedSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
      return { valid: false };
    }

    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (
      !parsed ||
      parsed.role !== "termux_ws_bridge" ||
      typeof parsed.deviceId !== "string" ||
      !parsed.deviceId ||
      revokedTermuxBridgeIds.has(parsed.deviceId)
    ) {
      return { valid: false };
    }
    return { valid: true, deviceId: parsed.deviceId };
  } catch {
    return { valid: false };
  }
}

export function verifyOwnerSessionTokenStandalone(_token: string): { valid: boolean } {
  return { valid: true };
}

// Global web lockdown intentionally disabled per owner request
export function registerWebLockdownMiddleware(_app: Express, _dataDir: string): void {
  // No-op: no login gate or password lock enforced on web routes
}
