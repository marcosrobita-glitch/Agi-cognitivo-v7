import crypto from "crypto";
import fs from "fs";
import path from "path";
import os from "os";
import type { Express, NextFunction, Request, Response } from "express";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";

export interface ArchitectTelemetrySnapshotProvider {
  getTelemetrySummary: () => {
    ramUsedMB: number;
    ramTotalMB: number;
    ramFreeMB: number;
    ramUsagePercent: number;
    processHeapUsedMB: number;
    processRssMB: number;
    cpuPercent: number;
    cores: number;
    memoryNodesCount: number;
    weightNodesCount: number;
    weightEdgesCount: number;
    transformersCount: number;
    activeSandboxModel: string | null;
    readySandboxModels: string[];
    activeRepo: string | null;
    uptimeSeconds: number;
  };
  generateLocalInfraFallback?: (opts: {
    message: string;
    telemetry: ReturnType<ArchitectTelemetrySnapshotProvider["getTelemetrySummary"]>;
    recentHistory: Array<{ role: "user" | "assistant"; content: string }>;
  }) => Promise<{ text: string; modelUsed: string }>;
}

export interface ArchitectChatMessage {
  id: string;
  sessionId: string;
  sessionTitle: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  modelUsed?: string;
  latencyMs?: number;
  infraSummary?: {
    ramUsedMB: number;
    ramTotalMB: number;
    cpuPercent: number;
    weightNodesCount: number;
    activeSandboxModel: string | null;
  };
}

interface ArchitectHistoryStore {
  version: number;
  messages: ArchitectChatMessage[];
}

// Salted scrypt hash for the default Architect password (no plaintext secret stored in source)
const DEFAULT_ARCHITECT_SCRYPT_RECORD =
  "dbdf5da291366f62961f7a8b036a0946:c75f06bee15952b4dd9da50bed16f0c02d57a49b05e217cfe02897ee9364f0e227a899df64d72cce4f7a55259aea841af9c7f64e5b39fba024f1cde417d38306";

const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
const SESSION_SIGNING_SECRET =
  process.env.ARCHITECT_SESSION_SECRET && process.env.ARCHITECT_SESSION_SECRET.trim().length >= 16
    ? process.env.ARCHITECT_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString("hex");

const revokedTokenIds = new Set<string>();
const unlockAttemptsByIp = new Map<string, { count: number; windowStart: number }>();

export function verifyPasswordConstantTime(candidate: string): boolean {
  if (!candidate || typeof candidate !== "string") return false;
  const envOverride = process.env.ARCHITECT_INFRA_PASSWORD;
  if (envOverride && envOverride.trim().length > 0) {
    const expectedDigest = crypto.createHash("sha256").update(envOverride, "utf8").digest();
    const actualDigest = crypto.createHash("sha256").update(candidate, "utf8").digest();
    return crypto.timingSafeEqual(expectedDigest, actualDigest);
  }

  const [salt, storedHex] = DEFAULT_ARCHITECT_SCRYPT_RECORD.split(":");
  if (!salt || !storedHex) return false;
  const storedBuf = Buffer.from(storedHex, "hex");
  const derivedBuf = crypto.scryptSync(candidate, salt, 64);
  if (derivedBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, storedBuf);
}

export function issueArchitectToken(): { token: string; expiresAt: number; jti: string } {
  const now = Date.now();
  const expiresAt = now + TOKEN_TTL_MS;
  const jti = crypto.randomBytes(16).toString("hex");
  const payload = Buffer.from(
    JSON.stringify({
      role: "architect_infra",
      iat: now,
      exp: expiresAt,
      jti,
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SIGNING_SECRET)
    .update(payload)
    .digest("base64url");
  return { token: `${payload}.${sig}`, expiresAt, jti };
}

export function verifyArchitectToken(token: string): { valid: boolean; jti?: string; expiresAt?: number } {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return { valid: false };
    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return { valid: false };

    const expectedSig = crypto
      .createHmac("sha256", SESSION_SIGNING_SECRET)
      .update(payloadB64)
      .digest();
    const providedSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== providedSig.length || !crypto.timingSafeEqual(expectedSig, providedSig)) {
      return { valid: false };
    }

    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (
      !parsed ||
      parsed.role !== "architect_infra" ||
      typeof parsed.exp !== "number" ||
      typeof parsed.jti !== "string"
    ) {
      return { valid: false };
    }
    if (Date.now() > parsed.exp || revokedTokenIds.has(parsed.jti)) {
      return { valid: false };
    }
    return { valid: true, jti: parsed.jti, expiresAt: parsed.exp };
  } catch {
    return { valid: false };
  }
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== "string") return null;
  if (!authHeader.startsWith("Bearer ")) return null;
  const tok = authHeader.slice(7).trim();
  return tok.length > 0 ? tok : null;
}

export function registerArchitectInfraRoutes(
  app: Express,
  dataDir: string,
  telemetryProvider: ArchitectTelemetrySnapshotProvider
): void {
  const historyFile = path.join(dataDir, "architect_infra_history.json");
  let historyStore: ArchitectHistoryStore = { version: 1, messages: [] };

  try {
    if (fs.existsSync(historyFile)) {
      const raw = fs.readFileSync(historyFile, "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.messages)) {
        historyStore = { version: 1, messages: parsed.messages.slice(-500) };
      }
    }
  } catch (err) {
    console.warn("[ArchitectInfra] No se pudo cargar historial previo:", err);
  }

  const persistHistory = async () => {
    try {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      const trimmed: ArchitectHistoryStore = {
        version: 1,
        messages: historyStore.messages.slice(-500),
      };
      await fs.promises.writeFile(historyFile, JSON.stringify(trimmed, null, 2), "utf-8");
    } catch (err) {
      console.warn("[ArchitectInfra] Error guardando historial:", err);
    }
  };

  const requireArchitectAuth = (req: Request, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        error: "Se requiere activar el Modo Arquitecto con la clave única.",
      });
    }
    const check = verifyArchitectToken(token);
    if (!check.valid) {
      return res.status(401).json({
        success: false,
        error: "Sesión de Arquitecto expirada o no válida. Ingresa la clave nuevamente.",
      });
    }
    (req as any).architectAuth = check;
    next();
  };

  // Unlock Architect mode with password
  app.post("/api/architect/unlock", (req, res) => {
    const ip = String(req.ip || req.socket?.remoteAddress || "unknown");
    const now = Date.now();
    const record = unlockAttemptsByIp.get(ip);
    if (record && now - record.windowStart < 60_000) {
      if (record.count >= 8) {
        return res.status(429).json({
          success: false,
          error: "Demasiados intentos fallidos. Espera 60 segundos antes de reintentar.",
        });
      }
    } else {
      unlockAttemptsByIp.set(ip, { count: 0, windowStart: now });
    }

    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!verifyPasswordConstantTime(password)) {
      const current = unlockAttemptsByIp.get(ip) || { count: 0, windowStart: now };
      current.count += 1;
      unlockAttemptsByIp.set(ip, current);
      return res.status(403).json({
        success: false,
        error: "Clave única incorrecta. Acceso denegado al Modo Arquitecto de la Infraestructura.",
      });
    }

    unlockAttemptsByIp.delete(ip);
    const issued = issueArchitectToken();
    res.json({
      success: true,
      token: issued.token,
      expiresAt: issued.expiresAt,
      telemetry: telemetryProvider.getTelemetrySummary(),
    });
  });

  // Lock / revoke current Architect token
  app.post("/api/architect/lock", (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      const check = verifyArchitectToken(token);
      if (check.valid && check.jti) {
        revokedTokenIds.add(check.jti);
      }
    }
    res.json({ success: true });
  });

  // Verify token & fetch live telemetry
  app.get("/api/architect/verify", requireArchitectAuth, (req, res) => {
    const authInfo = (req as any).architectAuth;
    res.json({
      success: true,
      expiresAt: authInfo.expiresAt,
      telemetry: telemetryProvider.getTelemetrySummary(),
    });
  });

  // Get full interaction history (searchable & filterable by sessionId)
  app.get("/api/architect/history", requireArchitectAuth, (req, res) => {
    const sessionIdFilter =
      typeof req.query.sessionId === "string" ? req.query.sessionId.trim() : "";
    const searchFilter =
      typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";

    let items = historyStore.messages;
    if (sessionIdFilter) {
      items = items.filter((m) => m.sessionId === sessionIdFilter);
    }
    if (searchFilter) {
      items = items.filter(
        (m) =>
          m.content.toLowerCase().includes(searchFilter) ||
          m.sessionTitle.toLowerCase().includes(searchFilter)
      );
    }

    // Build session list ordered by latest interaction
    const sessionMap = new Map<
      string,
      {
        sessionId: string;
        sessionTitle: string;
        messageCount: number;
        lastTimestamp: number;
        preview: string;
      }
    >();

    for (const msg of historyStore.messages) {
      const existing = sessionMap.get(msg.sessionId);
      if (!existing) {
        sessionMap.set(msg.sessionId, {
          sessionId: msg.sessionId,
          sessionTitle: msg.sessionTitle,
          messageCount: 1,
          lastTimestamp: msg.timestamp,
          preview: msg.content.slice(0, 90),
        });
      } else {
        existing.messageCount += 1;
        if (msg.timestamp >= existing.lastTimestamp) {
          existing.lastTimestamp = msg.timestamp;
          existing.preview = msg.content.slice(0, 90);
        }
      }
    }

    const sessions = Array.from(sessionMap.values()).sort(
      (a, b) => b.lastTimestamp - a.lastTimestamp
    );

    res.json({
      success: true,
      messages: items,
      sessions,
      totalMessages: historyStore.messages.length,
    });
  });

  // Clear history (all or single session)
  app.delete("/api/architect/history", requireArchitectAuth, async (req, res) => {
    const sessionIdFilter =
      typeof req.query.sessionId === "string" ? req.query.sessionId.trim() : "";

    if (sessionIdFilter) {
      historyStore.messages = historyStore.messages.filter(
        (m) => m.sessionId !== sessionIdFilter
      );
    } else {
      historyStore.messages = [];
    }

    await persistHistory();
    res.json({
      success: true,
      remainingMessages: historyStore.messages.length,
    });
  });

  // Direct Architect Infrastructure Chat powered by server-side Gemini API + resilient fallback
  app.post("/api/architect/chat", requireArchitectAuth, async (req, res) => {
    const startedAt = Date.now();
    const rawMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    if (!rawMessage) {
      return res.status(400).json({ success: false, error: "El mensaje no puede estar vacío." });
    }
    if (rawMessage.length > 24000) {
      return res.status(400).json({
        success: false,
        error: "El mensaje excede el límite máximo permitido (24,000 caracteres).",
      });
    }

    const sessionId =
      typeof req.body?.sessionId === "string" && req.body.sessionId.trim()
        ? req.body.sessionId.trim().slice(0, 80)
        : `arch-${Date.now()}`;

    const requestedModel = typeof req.body?.model === "string" ? req.body.model.trim() : "";
    const allowedModels = [
      "gemini-4-hydrogen",
      "gemini-3.1-flash-lite",
      "gemini-3.8-flash",
      "gemini-3.6-flash",
    ];
    const selectedModel = allowedModels.includes(requestedModel)
      ? requestedModel
      : "gemini-4-hydrogen";

    const includeInfraContext = req.body?.includeInfraContext !== false;
    const customGeminiKey =
      typeof req.body?.customGeminiKey === "string" ? req.body.customGeminiKey.trim() : "";
    const apiKey = customGeminiKey || (process.env.GEMINI_API_KEY || "").trim();

    const openRouterKey =
      typeof req.body?.openRouterApiKey === "string" ? req.body.openRouterApiKey.trim() : "";
    const openRouterModel =
      typeof req.body?.openRouterModel === "string" && req.body.openRouterModel.trim()
        ? req.body.openRouterModel.trim()
        : "qwen/qwen-2.5-72b-instruct:free";

    const telemetry = telemetryProvider.getTelemetrySummary();
    const existingSessionMsgs = historyStore.messages
      .filter((m) => m.sessionId === sessionId)
      .slice(-16);

    const sessionTitle =
      existingSessionMsgs[0]?.sessionTitle ||
      rawMessage.replace(/\s+/g, " ").slice(0, 56) ||
      "Consulta de Infraestructura";

    const infraBlock = includeInfraContext
      ? `\n\n[TELEMETRÍA EN VIVO DEL SERVIDOR Y SANDBOX]:
- Host/OS: ${os.platform()} ${os.arch()} (${telemetry.cores} vCPU), Uptime: ${telemetry.uptimeSeconds}s
- RAM Contenedor: ${telemetry.ramUsedMB} MB usados / ${telemetry.ramTotalMB} MB total (${telemetry.ramUsagePercent}% usado, ${telemetry.ramFreeMB} MB libres)
- Proceso Node.js: Heap ${telemetry.processHeapUsedMB} MB | RSS ${telemetry.processRssMB} MB | CPU efectiva: ${telemetry.cpuPercent}%
- Grafo Cognitivo y Pesos: ${telemetry.memoryNodesCount} nodos de memoria, ${telemetry.weightNodesCount} WeightNodes, ${telemetry.weightEdgesCount} WeightEdges, ${telemetry.transformersCount} transformers destilados
- Motor Sandbox FSS+QNSS: Modelo activo="${telemetry.activeSandboxModel || "ninguno"}", Modelos listos=[${telemetry.readySandboxModels.join(", ") || "ninguno"}]
- Repositorio GitHub activo: ${telemetry.activeRepo || "ninguno"}`
      : "";

    const systemInstruction = `Eres el "Arquitecto de la Infraestructura" (el asistente de ingeniería senior integrado directamente en la plataforma Cognitive AGI / FSS+QNSS).
Respondes siempre en español técnico claro, directo y accionable, orientado a arquitectura de sistemas, backend Node/Express/C++ QNSS, fragmentación FSS, grafos causales/cuaterniónicos, uso de RAM/CPU y estabilidad de producción.
Cuando el usuario solicite diagnóstico, cambios arquitectónicos o planes de optimización, apóyate en la telemetría real en vivo del servidor cuando esté disponible y propón pasos concretos verificables. Nunca inventes métricas que no figuren en el contexto.${infraBlock}`;

    const conversationHistoryText =
      existingSessionMsgs.length > 0
        ? existingSessionMsgs
            .map(
              (m) =>
                `${m.role === "user" ? "ARQUITECTO_USUARIO" : "ASISTENTE_INFRAESTRUCTURA"}: ${m.content}`
            )
            .join("\n\n") + `\n\nARQUITECTO_USUARIO: ${rawMessage}`
        : rawMessage;

    let assistantText = "";
    let usedModelLabel = selectedModel;
    let fallbackUsed = false;
    let cloudErrorSummary = "";

    // 1. Try Gemini multi-model cascade if API key is present
    if (apiKey) {
      const candidateModels = Array.from(
        new Set([
          selectedModel,
          "gemini-3.8-flash",
          "gemini-3.1-flash-lite",
          "gemini-3.6-flash",
        ])
      );

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      for (const candidate of candidateModels) {
        if (Date.now() - startedAt > 15_500) break;
        try {
          const response = await Promise.race([
            ai.models.generateContent({
              model: candidate,
              contents: conversationHistoryText,
              config: {
                systemInstruction,
                thinkingConfig:
                  candidate === "gemini-4-hydrogen"
                    ? { thinkingLevel: ThinkingLevel.LOW }
                    : undefined,
              },
            }),
            new Promise<never>((_, reject) =>
              setTimeout(
                () => reject(new Error(`Timeout consultando a ${candidate} (7.5s).`)),
                7_500
              )
            ),
          ]);
          const txt = (response?.text || "").trim();
          if (txt) {
            assistantText = txt;
            usedModelLabel = candidate;
            break;
          }
        } catch (err: any) {
          const msg = err?.message || String(err);
          cloudErrorSummary = msg.slice(0, 200);
          console.warn(`[ArchitectInfra] Falló modelo Gemini '${candidate}':`, cloudErrorSummary);
        }
      }
    } else {
      cloudErrorSummary = "GEMINI_API_KEY no configurada en el servidor.";
    }

    // 2. Try OpenRouter if configured by user and Gemini failed
    if (!assistantText && openRouterKey) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12_000);
        const orRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openRouterKey}`,
            "HTTP-Referer": "https://cognitive-agi.local",
            "X-Title": "El Arquitecto de la Infraestructura",
          },
          body: JSON.stringify({
            model: openRouterModel,
            messages: [
              { role: "system", content: systemInstruction },
              ...existingSessionMsgs.map((m) => ({
                role: m.role,
                content: m.content,
              })),
              { role: "user", content: rawMessage },
            ],
          }),
        });
        clearTimeout(timer);
        if (orRes.ok) {
          const orJson: any = await orRes.json();
          const content = orJson?.choices?.[0]?.message?.content;
          if (typeof content === "string" && content.trim()) {
            assistantText = content.trim();
            usedModelLabel = `openrouter:${openRouterModel}`;
            fallbackUsed = true;
          }
        } else {
          cloudErrorSummary = `OpenRouter HTTP ${orRes.status}`;
        }
      } catch (orErr: any) {
        cloudErrorSummary = orErr?.message || String(orErr);
      }
    }

    // 3. Resilient Local Sandbox / Infra Diagnostic Fallback if cloud LLMs are unavailable (e.g. 503 demand spike)
    if (!assistantText && telemetryProvider.generateLocalInfraFallback) {
      try {
        const localRes = await telemetryProvider.generateLocalInfraFallback({
          message: rawMessage,
          telemetry,
          recentHistory: existingSessionMsgs.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        });
        if (localRes?.text?.trim()) {
          const cleanCloudReason = cloudErrorSummary.includes("503") || cloudErrorSummary.includes("UNAVAILABLE")
            ? "La API de Gemini reportó alta demanda temporal (503 UNAVAILABLE)."
            : cloudErrorSummary.includes("429") || cloudErrorSummary.includes("RESOURCE_EXHAUSTED")
            ? "La API de Gemini alcanzó límite temporal de cuota (429)."
            : cloudErrorSummary || "Servicio Gemini temporalmente no disponible.";

          assistantText = `> **Respaldo Local Activo:** ${cleanCloudReason} Esta respuesta se generó en el backend local usando el estado real de la infraestructura.\n\n${localRes.text.trim()}`;
          usedModelLabel = localRes.modelUsed;
          fallbackUsed = true;
        }
      } catch (localErr: any) {
        console.warn("[ArchitectInfra] Falló respaldo local:", localErr?.message || localErr);
      }
    }

    // Never return HTTP 502/503/504 so upstream reverse proxies never intercept and overwrite JSON with HTML (<!doctype html>)
    if (!assistantText) {
      return res.status(200).json({
        success: false,
        error: `No fue posible obtener respuesta del Arquitecto en este momento (${cloudErrorSummary || "sin proveedores disponibles"}). Reintenta en unos segundos.`,
      });
    }

    const now = Date.now();
    const latencyMs = Math.max(1, now - startedAt);
    const infraSummary = {
      ramUsedMB: telemetry.ramUsedMB,
      ramTotalMB: telemetry.ramTotalMB,
      cpuPercent: telemetry.cpuPercent,
      weightNodesCount: telemetry.weightNodesCount,
      activeSandboxModel: telemetry.activeSandboxModel,
    };

    const userEntry: ArchitectChatMessage = {
      id: `arch_u_${now}_${crypto.randomBytes(3).toString("hex")}`,
      sessionId,
      sessionTitle,
      role: "user",
      content: rawMessage,
      timestamp: now - 1,
      infraSummary,
    };

    const assistantEntry: ArchitectChatMessage = {
      id: `arch_a_${now}_${crypto.randomBytes(3).toString("hex")}`,
      sessionId,
      sessionTitle,
      role: "assistant",
      content: assistantText,
      timestamp: now,
      modelUsed: usedModelLabel,
      latencyMs,
      infraSummary,
    };

    historyStore.messages.push(userEntry, assistantEntry);
    if (historyStore.messages.length > 500) {
      historyStore.messages = historyStore.messages.slice(-500);
    }
    await persistHistory();

    res.json({
      success: true,
      fallbackUsed,
      sessionId,
      sessionTitle,
      userEntry,
      assistantEntry,
      telemetry,
    });
  });
}
