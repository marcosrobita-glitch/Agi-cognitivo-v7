import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { Express, Request, Response } from "express";
import {
  BIOMETRIC_THRESHOLDS,
  computeEnrollmentCentroid,
  evaluateFaceMatch,
  isValidFaceDescriptor,
  type BiometricScope,
} from "../engine/faceBiometrics";
import {
  issueArchitectToken,
  verifyArchitectToken,
  verifyPasswordConstantTime,
} from "./architectInfraRoute";

interface StoredFaceProfile {
  scope: BiometricScope;
  descriptor: number[];
  sampleCount: number;
  consistencyScore: number;
  threshold: number;
  enrolledAt: number;
  enrolledBy: string;
  integrityHash: string;
}

interface BiometricStore {
  version: number;
  profiles: Partial<Record<BiometricScope, StoredFaceProfile>>;
}

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_FILE = path.join(DATA_DIR, "biometric_profiles.json");
const ROOT_TOKEN_TTL_MS = 20 * 60 * 1000;
const MAX_VERIFY_ATTEMPTS_PER_MIN = 8;

const ROOT_SIGNING_SECRET =
  process.env.ROOT_BIOMETRIC_SECRET && process.env.ROOT_BIOMETRIC_SECRET.trim().length >= 16
    ? process.env.ROOT_BIOMETRIC_SECRET.trim()
    : crypto.randomBytes(32).toString("hex");

const revokedRootTokenIds = new Set<string>();
const verifyAttemptsByIp = new Map<string, { count: number; windowStart: number }>();

let store: BiometricStore = { version: 1, profiles: {} };

function computeDescriptorIntegrity(descriptor: number[], scope: BiometricScope): string {
  return crypto
    .createHash("sha256")
    .update(`${scope}:${descriptor.join(",")}`, "utf8")
    .digest("hex");
}

function loadStore(): void {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.profiles && typeof parsed.profiles === "object") {
      store = { version: 1, profiles: parsed.profiles };
    }
  } catch (err) {
    console.warn("[Biometrics] No se pudo leer biometric_profiles.json:", err);
  }
}

async function persistStore(): Promise<void> {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STORE_FILE}.tmp`;
    await fs.promises.writeFile(tmpFile, JSON.stringify(store, null, 2), "utf8");
    await fs.promises.rename(tmpFile, STORE_FILE);
  } catch (err) {
    console.warn("[Biometrics] Error guardando biometric_profiles.json:", err);
  }
}

export function issueRootBiometricToken(subject: string = "owner-root"): {
  token: string;
  expiresAt: number;
  jti: string;
} {
  const now = Date.now();
  const expiresAt = now + ROOT_TOKEN_TTL_MS;
  const jti = crypto.randomBytes(16).toString("hex");
  const payload = Buffer.from(
    JSON.stringify({
      role: "root_admin",
      sub: subject.slice(0, 80),
      iat: now,
      exp: expiresAt,
      jti,
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", ROOT_SIGNING_SECRET)
    .update(`root:${payload}`)
    .digest("base64url");
  return { token: `${payload}.${sig}`, expiresAt, jti };
}

export function verifyRootBiometricToken(token: string): { valid: boolean; jti?: string; expiresAt?: number } {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 2) return { valid: false };
    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return { valid: false };

    const expectedSig = crypto
      .createHmac("sha256", ROOT_SIGNING_SECRET)
      .update(`root:${payloadB64}`)
      .digest();
    const providedSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
      return { valid: false };
    }

    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (
      !parsed ||
      parsed.role !== "root_admin" ||
      typeof parsed.exp !== "number" ||
      typeof parsed.jti !== "string"
    ) {
      return { valid: false };
    }
    if (Date.now() > parsed.exp || revokedRootTokenIds.has(parsed.jti)) {
      return { valid: false };
    }
    return { valid: true, jti: parsed.jti, expiresAt: parsed.exp };
  } catch {
    return { valid: false };
  }
}

function extractBearer(req: Request): string | null {
  const h = req.headers.authorization;
  if (!h || typeof h !== "string" || !h.startsWith("Bearer ")) return null;
  const tok = h.slice(7).trim();
  return tok.length > 0 ? tok : null;
}

function checkEnrollmentAuthorization(req: Request): { ok: boolean; enrolledBy: string } {
  const bearer = extractBearer(req);
  if (bearer && verifyArchitectToken(bearer).valid) {
    return { ok: true, enrolledBy: "architect-session" };
  }
  const password = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
  if (password && verifyPasswordConstantTime(password)) {
    return { ok: true, enrolledBy: "architect-password" };
  }
  return { ok: false, enrolledBy: "" };
}

function publicStatusFor(scope: BiometricScope) {
  const profile = store.profiles[scope];
  if (!profile) {
    return {
      scope,
      enrolled: false,
      enrolledAt: null,
      sampleCount: 0,
      consistencyScore: 0,
      threshold:
        scope === "root" ? BIOMETRIC_THRESHOLDS.rootCosineMin : BIOMETRIC_THRESHOLDS.architectCosineMin,
    };
  }
  return {
    scope,
    enrolled: true,
    enrolledAt: profile.enrolledAt,
    sampleCount: profile.sampleCount,
    consistencyScore: profile.consistencyScore,
    threshold: profile.threshold,
  };
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = verifyAttemptsByIp.get(ip);
  if (entry && now - entry.windowStart < 60_000) {
    if (entry.count >= MAX_VERIFY_ATTEMPTS_PER_MIN) return false;
    entry.count += 1;
    return true;
  }
  verifyAttemptsByIp.set(ip, { count: 1, windowStart: now });
  return true;
}

export function registerBiometricFaceRoutes(app: Express): void {
  loadStore();

  app.get("/api/biometrics/face/status", (_req: Request, res: Response) => {
    res.json({
      success: true,
      architect: publicStatusFor("architect"),
      root: publicStatusFor("root"),
      thresholds: BIOMETRIC_THRESHOLDS,
    });
  });

  app.post("/api/biometrics/face/enroll", async (req: Request, res: Response) => {
    const authCheck = checkEnrollmentAuthorization(req);
    if (!authCheck.ok) {
      return res.status(403).json({
        success: false,
        error:
          "Para registrar o actualizar el rostro biométrico debes ingresar la clave única del Arquitecto o tener la sesión de Arquitecto desbloqueada.",
      });
    }

    const rawScope = String(req.body?.scope || "both");
    const targetScopes: BiometricScope[] =
      rawScope === "architect"
        ? ["architect"]
        : rawScope === "root"
        ? ["root"]
        : ["architect", "root"];

    const samples = Array.isArray(req.body?.samples) ? req.body.samples : [];
    if (samples.length < BIOMETRIC_THRESHOLDS.minEnrollmentSamples || samples.length > 8) {
      return res.status(400).json({
        success: false,
        error: `Se requieren entre ${BIOMETRIC_THRESHOLDS.minEnrollmentSamples} y 8 capturas faciales válidas.`,
      });
    }

    for (const s of samples) {
      if (!isValidFaceDescriptor(s)) {
        return res.status(400).json({
          success: false,
          error: "Uno de los descriptores faciales no cumple el formato o calidad biométrica.",
        });
      }
    }

    const livenessDelta = typeof req.body?.livenessDelta === "number" ? req.body.livenessDelta : 0;
    if (livenessDelta < BIOMETRIC_THRESHOLDS.minLivenessDelta) {
      return res.status(400).json({
        success: false,
        error: "Prueba de vida insuficiente: mueve ligeramente tu rostro durante el escaneo frontal.",
      });
    }

    const { centroid, consistencyScore } = computeEnrollmentCentroid(samples as number[][]);
    if (consistencyScore < 0.72) {
      return res.status(400).json({
        success: false,
        error: `Las capturas variaron demasiado (${Math.round(consistencyScore * 100)}% consistencia). Mantén el rostro centrado con buena luz e inténtalo de nuevo.`,
      });
    }

    const now = Date.now();
    for (const scope of targetScopes) {
      const threshold =
        scope === "root" ? BIOMETRIC_THRESHOLDS.rootCosineMin : BIOMETRIC_THRESHOLDS.architectCosineMin;
      store.profiles[scope] = {
        scope,
        descriptor: centroid,
        sampleCount: samples.length,
        consistencyScore,
        threshold,
        enrolledAt: now,
        enrolledBy: authCheck.enrolledBy,
        integrityHash: computeDescriptorIntegrity(centroid, scope),
      };
    }
    await persistStore();

    res.json({
      success: true,
      consistencyScore,
      architect: publicStatusFor("architect"),
      root: publicStatusFor("root"),
    });
  });

  app.post("/api/biometrics/face/verify", (req: Request, res: Response) => {
    const ip = String(req.ip || req.socket?.remoteAddress || "unknown");
    if (!checkRateLimit(ip)) {
      return res.status(429).json({
        success: false,
        error: "Demasiados intentos biométricos. Espera 60 segundos antes de reintentar.",
      });
    }

    const rawScope = String(req.body?.scope || "architect");
    const scope: BiometricScope = rawScope === "root" ? "root" : "architect";
    const profile = store.profiles[scope];
    if (!profile) {
      return res.status(404).json({
        success: false,
        error:
          scope === "root"
            ? "Aún no hay un rostro registrado para el modo Root. Regístralo primero con tu clave de Arquitecto."
            : "Aún no hay un rostro registrado para la credencial de Arquitecto. Regístralo primero con tu clave única.",
      });
    }

    // Verify descriptor integrity against tampering
    const expectedHash = computeDescriptorIntegrity(profile.descriptor, scope);
    if (expectedHash !== profile.integrityHash) {
      return res.status(500).json({
        success: false,
        error: "El perfil biométrico almacenado no superó la verificación de integridad. Vuélvelo a registrar.",
      });
    }

    const descriptor = req.body?.descriptor;
    if (!isValidFaceDescriptor(descriptor)) {
      return res.status(400).json({
        success: false,
        error: "Descriptor facial inválido. Asegúrate de centrar el rostro en la cámara delantera.",
      });
    }

    const livenessDelta = typeof req.body?.livenessDelta === "number" ? req.body.livenessDelta : 0;
    if (livenessDelta < BIOMETRIC_THRESHOLDS.minLivenessDelta) {
      return res.status(400).json({
        success: false,
        error: "No se detectó movimiento natural (prueba de vida). Evita imágenes estáticas y mira la cámara.",
      });
    }

    const match = evaluateFaceMatch(descriptor, profile.descriptor, scope, profile.threshold);
    if (!match.matched) {
      return res.status(403).json({
        success: false,
        matched: false,
        ...match,
      });
    }

    // Clear rate-limit on success
    verifyAttemptsByIp.delete(ip);

    if (scope === "root") {
      const issued = issueRootBiometricToken("owner-root-face");
      return res.json({
        success: true,
        matched: true,
        scope,
        ...match,
        rootToken: issued.token,
        expiresAt: issued.expiresAt,
      });
    }

    const issued = issueArchitectToken();
    return res.json({
      success: true,
      matched: true,
      scope,
      ...match,
      token: issued.token,
      expiresAt: issued.expiresAt,
    });
  });

  app.post("/api/biometrics/face/revoke-root", (req: Request, res: Response) => {
    const token = typeof req.body?.rootToken === "string" ? req.body.rootToken : extractBearer(req);
    if (token) {
      const check = verifyRootBiometricToken(token);
      if (check.jti) revokedRootTokenIds.add(check.jti);
    }
    res.json({ success: true, revoked: true });
  });

  app.post("/api/biometrics/face/verify-root", (req: Request, res: Response) => {
    const token = typeof req.headers["x-root-biometric-token"] === "string"
      ? req.headers["x-root-biometric-token"].trim()
      : extractBearer(req) || "";
    const check = verifyRootBiometricToken(token);
    if (!check.valid) {
      return res.status(401).json({ success: false, valid: false });
    }
    return res.json({ success: true, valid: true, expiresAt: check.expiresAt });
  });

  app.delete("/api/biometrics/face/:scope", async (req: Request, res: Response) => {
    const authCheck = checkEnrollmentAuthorization(req);
    if (!authCheck.ok) {
      return res.status(403).json({
        success: false,
        error: "Se requiere clave única o sesión de Arquitecto para eliminar el perfil biométrico.",
      });
    }
    const rawScope = String(req.params.scope || "");
    if (rawScope === "both") {
      delete store.profiles.architect;
      delete store.profiles.root;
    } else if (rawScope === "architect" || rawScope === "root") {
      delete store.profiles[rawScope];
    } else {
      return res.status(400).json({ success: false, error: "Ámbito biométrico inválido." });
    }
    await persistStore();
    res.json({
      success: true,
      architect: publicStatusFor("architect"),
      root: publicStatusFor("root"),
    });
  });
}
