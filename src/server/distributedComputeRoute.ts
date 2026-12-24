import type { Express, Request, Response } from "express";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { assertSafePublicHttpUrl } from "../utils/safePublicFetch";
import {
  buildDefaultJobPayload,
  clampNumber,
  DEFAULT_NODE_THRESHOLDS,
  generateComputeServerBlueprint,
  generateComputeToken,
  sanitizeJobType,
  sanitizeNodeId,
  sanitizeNodeName,
  sanitizeRole,
  sanitizeThresholds,
  selectNodeForOnDemandDispatch,
  toPublicNodeSummary,
  verifyComputeTokenHash,
  type BackendLoadSnapshot,
  type ComputeEventLog,
  type ComputeJobRecord,
  type ComputeJobType,
  type ComputeNodePowerState,
  type ComputeNodeRole,
  type DistributedComputeNode,
  type RemoteTelemetrySnapshot,
} from "../engine/distributedComputeLogic";
import { sanitizeExpertShards } from "../engine/moeDistributedRouter";
import { registerMoERoutes } from "./moeDistributedRoute";

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_FILE = path.join(DATA_DIR, "distributed_compute.json");
const MAX_HISTORY_PER_NODE = 80;
const MAX_EVENTS_PER_NODE = 80;
const MAX_TELEMETRY_POINTS = 60;
const MAX_REGISTERED_NODES = 24;

const computeNodes = new Map<string, DistributedComputeNode>();
let lastCpuSample = os.cpus();
let persistTimer: NodeJS.Timeout | null = null;

function pushEvent(
  node: DistributedComputeNode,
  kind: ComputeEventLog["kind"],
  message: string
): void {
  node.events.push({
    id: `evt-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
    timestamp: Date.now(),
    kind,
    message: message.slice(0, 280),
  });
  if (node.events.length > MAX_EVENTS_PER_NODE) {
    node.events = node.events.slice(-MAX_EVENTS_PER_NODE);
  }
}

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(async () => {
    persistTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const serialized = Array.from(computeNodes.values());
      const tmpFile = `${STORE_FILE}.tmp`;
      await fs.promises.writeFile(tmpFile, JSON.stringify(serialized, null, 2), "utf8");
      await fs.promises.rename(tmpFile, STORE_FILE);
    } catch (err) {
      console.warn("[DistributedCompute] Error persistiendo nodos:", err);
    }
  }, 400);
}

function loadPersistedNodes(): void {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (!item || typeof item !== "object" || typeof item.nodeId !== "string" || typeof item.tokenHash !== "string") {
        continue;
      }
      computeNodes.set(item.nodeId, {
        nodeId: sanitizeNodeId(item.nodeId),
        name: sanitizeNodeName(item.name || item.nodeId),
        description: typeof item.description === "string" ? item.description.slice(0, 240) : "",
        role: sanitizeRole(item.role),
        createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
        updatedAt: typeof item.updatedAt === "number" ? item.updatedAt : Date.now(),
        pairedAt: typeof item.pairedAt === "number" ? item.pairedAt : null,
        lastHeartbeatAt: typeof item.lastHeartbeatAt === "number" ? item.lastHeartbeatAt : 0,
        lastAutoWakeAt: typeof item.lastAutoWakeAt === "number" ? item.lastAutoWakeAt : null,
        tokenHash: item.tokenHash,
        tokenPrefix: typeof item.tokenPrefix === "string" ? item.tokenPrefix.slice(0, 14) : "cgdc_***",
        directApiUrl: typeof item.directApiUrl === "string" ? item.directApiUrl.slice(0, 300) : null,
        autoMode: item.autoMode !== false,
        desiredState:
          item.desiredState === "paused" || item.desiredState === "stopped" ? item.desiredState : "active",
        revoked: Boolean(item.revoked),
        authMode: item.authMode === "auto_handshake" ? "auto_handshake" : "token",
        expertShards: sanitizeExpertShards(item.expertShards, sanitizeRole(item.role)),
        thresholds: sanitizeThresholds(item.thresholds),
        latestTelemetry: item.latestTelemetry && typeof item.latestTelemetry === "object" ? item.latestTelemetry : null,
        telemetryHistory: Array.isArray(item.telemetryHistory) ? item.telemetryHistory.slice(-MAX_TELEMETRY_POINTS) : [],
        pendingJobs: Array.isArray(item.pendingJobs) ? item.pendingJobs.slice(-30) : [],
        jobHistory: Array.isArray(item.jobHistory) ? item.jobHistory.slice(-MAX_HISTORY_PER_NODE) : [],
        events: Array.isArray(item.events) ? item.events.slice(-MAX_EVENTS_PER_NODE) : [],
      });
    }
  } catch (err) {
    console.warn("[DistributedCompute] No se pudo cargar estado previo:", err);
  }
}

export function sampleBackendLoad(): BackendLoadSnapshot {
  const current = os.cpus();
  let idleDiff = 0;
  let totalDiff = 0;
  const count = Math.min(lastCpuSample.length, current.length);
  for (let i = 0; i < count; i++) {
    const prev = lastCpuSample[i].times;
    const curr = current[i].times;
    const prevTotal = prev.user + prev.nice + prev.sys + prev.idle + prev.irq;
    const currTotal = curr.user + curr.nice + curr.sys + curr.idle + curr.irq;
    idleDiff += Math.max(0, curr.idle - prev.idle);
    totalDiff += Math.max(0, currTotal - prevTotal);
  }
  lastCpuSample = current;
  const cpuPercent =
    totalDiff > 0 ? Math.min(100, Math.max(0, Math.round(((totalDiff - idleDiff) / totalDiff) * 100))) : 0;

  const ramTotalMb = Math.max(1, Math.round(os.totalmem() / 1_048_576));
  const ramFreeMb = Math.max(0, Math.round(os.freemem() / 1_048_576));
  const ramUsedMb = Math.max(0, ramTotalMb - ramFreeMb);
  const ramPercent = Math.min(100, Math.max(0, Math.round((ramUsedMb / ramTotalMb) * 100)));
  const mem = process.memoryUsage();
  const loadAvg1m = Number((os.loadavg()[0] || 0).toFixed(2));

  return {
    cpuPercent,
    ramPercent,
    ramUsedMb,
    ramTotalMb,
    ramFreeMb,
    cpuCores: Math.max(1, current.length),
    loadAvg1m,
    uptimeSeconds: Math.round(process.uptime()),
    heapUsedMb: Math.round(mem.heapUsed / 1_048_576),
    rssMb: Math.round(mem.rss / 1_048_576),
  };
}

function sanitizeTelemetry(input: any, fallbackState: ComputeNodePowerState): RemoteTelemetrySnapshot {
  const num = (v: unknown, min: number, max: number, fb: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fb;
    return Math.min(max, Math.max(min, n));
  };
  const ramTotalMb = Math.round(num(input?.ramTotalMb, 1, 1_048_576, 512));
  const ramFreeMb = Math.round(num(input?.ramFreeMb, 0, ramTotalMb, ramTotalMb));
  const ramUsedMb = Math.round(num(input?.ramUsedMb, 0, ramTotalMb, Math.max(0, ramTotalMb - ramFreeMb)));
  const ramPercent = Math.round(num(input?.ramPercent, 0, 100, Math.round((ramUsedMb / ramTotalMb) * 100)));
  const rawState = String(input?.workerState || fallbackState);
  const workerState: ComputeNodePowerState =
    rawState === "paused" || rawState === "stopped" ? rawState : "active";

  return {
    timestamp: Date.now(),
    cpuPercent: Math.round(num(input?.cpuPercent, 0, 100, 0)),
    cpuCores: Math.round(num(input?.cpuCores, 1, 512, 1)),
    loadAvg1m: Number(num(input?.loadAvg1m, 0, 500, 0).toFixed(2)),
    ramTotalMb,
    ramUsedMb,
    ramFreeMb,
    ramPercent,
    heapUsedMb: Math.round(num(input?.heapUsedMb, 0, 1_048_576, 0)),
    rssMb: Math.round(num(input?.rssMb, 0, 1_048_576, 0)),
    eventLoopLagMs: Number(num(input?.eventLoopLagMs, 0, 60_000, 0).toFixed(1)),
    uptimeSeconds: Math.round(num(input?.uptimeSeconds, 0, 100_000_000, 0)),
    activeJobs: Math.round(num(input?.activeJobs, 0, 1000, 0)),
    queuedJobs: Math.round(num(input?.queuedJobs, 0, 10_000, 0)),
    completedJobs: Math.round(num(input?.completedJobs, 0, 100_000_000, 0)),
    failedJobs: Math.round(num(input?.failedJobs, 0, 100_000_000, 0)),
    opsPerSecond: Math.round(num(input?.opsPerSecond, 0, 1_000_000_000, 0)),
    avgLatencyMs: Math.round(num(input?.avgLatencyMs, 0, 600_000, 0)),
    workerState,
    hostname: typeof input?.hostname === "string" ? input.hostname.slice(0, 80) : "remote-node",
    platform: typeof input?.platform === "string" ? input.platform.slice(0, 40) : "linux",
    nodeVersion: typeof input?.nodeVersion === "string" ? input.nodeVersion.slice(0, 24) : "node",
  };
}

function recordTelemetry(node: DistributedComputeNode, snapshot: RemoteTelemetrySnapshot): void {
  node.latestTelemetry = snapshot;
  node.lastHeartbeatAt = snapshot.timestamp;
  node.updatedAt = snapshot.timestamp;
  node.telemetryHistory.push({
    timestamp: snapshot.timestamp,
    cpuPercent: snapshot.cpuPercent,
    ramPercent: snapshot.ramPercent,
    activeJobs: snapshot.activeJobs,
    avgLatencyMs: snapshot.avgLatencyMs,
  });
  if (node.telemetryHistory.length > MAX_TELEMETRY_POINTS) {
    node.telemetryHistory = node.telemetryHistory.slice(-MAX_TELEMETRY_POINTS);
  }
}

function resolveMasterOrigin(req: Request): string {
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const protocol = forwardedProto === "http" || forwardedProto === "https" ? forwardedProto : req.protocol || "https";
  const host = req.get("x-forwarded-host") || req.get("host") || "localhost:3000";
  return `${protocol}://${host}`.replace(/\/+$/, "");
}

function enqueueJob(
  node: DistributedComputeNode,
  opts: {
    type: ComputeJobType;
    label?: string;
    payloadData?: Record<string, unknown>;
    triggerSource: "manual" | "auto_load" | "benchmark";
  }
): ComputeJobRecord {
  const defaults = buildDefaultJobPayload(opts.type);
  const payloadData =
    opts.payloadData && typeof opts.payloadData === "object" && !Array.isArray(opts.payloadData)
      ? opts.payloadData
      : defaults.payloadData;
  const serialized = JSON.stringify(payloadData);
  const payloadBytes = Buffer.byteLength(serialized.slice(0, 64_000), "utf8");

  const job: ComputeJobRecord = {
    id: `dcjob-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    nodeId: node.nodeId,
    type: opts.type,
    label: typeof opts.label === "string" && opts.label.trim() ? opts.label.trim().slice(0, 96) : defaults.label,
    status: "queued",
    triggerSource: opts.triggerSource,
    payloadBytes,
    payloadSummary: defaults.payloadSummary,
    payloadData,
    createdAt: Date.now(),
  };

  node.pendingJobs.push(job);
  if (node.pendingJobs.length > 40) {
    node.pendingJobs = node.pendingJobs.slice(-40);
  }
  node.jobHistory.push(job);
  if (node.jobHistory.length > MAX_HISTORY_PER_NODE) {
    node.jobHistory = node.jobHistory.slice(-MAX_HISTORY_PER_NODE);
  }
  node.updatedAt = Date.now();
  pushEvent(
    node,
    "job_dispatched",
    `Proceso ${job.id} (${job.type}) enviado vía ${opts.triggerSource === "auto_load" ? "auto-demanda" : opts.triggerSource}.`
  );
  schedulePersist();
  return job;
}

export function getClusterSummary() {
  const now = Date.now();
  const backendLoad = sampleBackendLoad();
  const nodes = Array.from(computeNodes.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((n) => toPublicNodeSummary(n, now));

  const onlineNodes = nodes.filter((n) => n.linkStatus === "online");
  const activeNodes = nodes.filter((n) => n.linkStatus === "online" && n.desiredState === "active");
  const awaitingPairCount = nodes.filter((n) => n.linkStatus === "awaiting_pair").length;
  const totalJobsDispatched = nodes.reduce((s, n) => s + n.metrics.totalJobsSent, 0);
  const totalJobsCompleted = nodes.reduce((s, n) => s + n.metrics.completedJobs, 0);
  const totalPendingJobs = nodes.reduce((s, n) => s + n.pendingCount, 0);
  const aggregateRemoteCores = onlineNodes.reduce((s, n) => s + (n.latestTelemetry?.cpuCores || 0), 0);
  const aggregateRemoteRamMb = onlineNodes.reduce((s, n) => s + (n.latestTelemetry?.ramTotalMb || 0), 0);
  const aggregateRemoteRamUsedMb = onlineNodes.reduce((s, n) => s + (n.latestTelemetry?.ramUsedMb || 0), 0);

  return {
    backendLoad,
    cluster: {
      totalNodes: nodes.length,
      onlineCount: onlineNodes.length,
      activeCount: activeNodes.length,
      awaitingPairCount,
      totalJobsDispatched,
      totalJobsCompleted,
      totalPendingJobs,
      aggregateRemoteCores,
      aggregateRemoteRamMb,
      aggregateRemoteRamUsedMb,
    },
    nodes,
  };
}

export function evaluateAndDispatchOnDemand(opts: {
  type: ComputeJobType;
  label?: string;
  payloadData?: Record<string, unknown>;
  preferredRole?: ComputeNodeRole;
}) {
  const backendLoad = sampleBackendLoad();
  const decision = selectNodeForOnDemandDispatch(
    Array.from(computeNodes.values()),
    backendLoad,
    opts.preferredRole,
    Date.now()
  );

  if (!decision.selectedNodeId) {
    return {
      dispatched: false,
      decision,
      backendLoad,
    };
  }

  const node = computeNodes.get(decision.selectedNodeId);
  if (!node || node.revoked) {
    return {
      dispatched: false,
      decision: {
        ...decision,
        selectedNodeId: null,
        reason: "El nodo seleccionado ya no está disponible.",
      },
      backendLoad,
    };
  }

  if (decision.shouldAutoWake) {
    node.desiredState = "active";
    node.lastAutoWakeAt = Date.now();
    pushEvent(node, "auto_wake", decision.reason);
  }

  const job = enqueueJob(node, {
    type: opts.type,
    label: opts.label,
    payloadData: opts.payloadData,
    triggerSource: "auto_load",
  });

  return {
    dispatched: true,
    decision,
    backendLoad,
    node: toPublicNodeSummary(node),
    job,
  };
}

function authenticateWorker(req: Request, res: Response): DistributedComputeNode | null {
  const headerToken = typeof req.headers["x-compute-token"] === "string" ? req.headers["x-compute-token"].trim() : "";
  const nodeIdRaw =
    typeof req.body?.nodeId === "string"
      ? req.body.nodeId
      : typeof req.query?.nodeId === "string"
      ? req.query.nodeId
      : "";
  const nodeId = sanitizeNodeId(nodeIdRaw);

  if (!headerToken || !nodeIdRaw.trim()) {
    res.status(401).json({ success: false, error: "Se requieren nodeId y cabecera X-Compute-Token." });
    return null;
  }

  const node = computeNodes.get(nodeId);
  if (!node || node.revoked) {
    res.status(401).json({ success: false, error: "Nodo no registrado o revocado." });
    return null;
  }

  if (!verifyComputeTokenHash(headerToken, node.tokenHash)) {
    res.status(401).json({ success: false, error: "Token de enlace inválido." });
    return null;
  }

  return node;
}

export function registerDistributedComputeRoutes(app: Express): void {
  loadPersistedNodes();

  // ---- Control Plane APIs (used by Distributed Compute tab in main app) ----
  app.get("/api/distributed/nodes", (_req: Request, res: Response) => {
    res.json({ success: true, ...getClusterSummary() });
  });

  app.post("/api/distributed/nodes", async (req: Request, res: Response) => {
    const name = sanitizeNodeName(req.body?.name);
    const description = typeof req.body?.description === "string" ? req.body.description.trim().slice(0, 240) : "";
    const role = sanitizeRole(req.body?.role);
    const expertShards = sanitizeExpertShards(req.body?.expertShards, role);
    const autoMode = req.body?.autoMode !== false;
    const thresholds = sanitizeThresholds(req.body?.thresholds || DEFAULT_NODE_THRESHOLDS);

    let directApiUrl: string | null = null;
    if (typeof req.body?.directApiUrl === "string" && req.body.directApiUrl.trim()) {
      try {
        const safe = await assertSafePublicHttpUrl(req.body.directApiUrl.trim());
        directApiUrl = safe.toString().replace(/\/+$/, "");
      } catch (err: any) {
        return res.status(400).json({
          success: false,
          error: `URL directa inválida: ${err?.message || "solo se permiten URLs públicas HTTP/HTTPS."}`,
        });
      }
    }

    const baseSlug = sanitizeNodeId(req.body?.nodeId || name);
    let nodeId = baseSlug;
    while (computeNodes.has(nodeId)) {
      nodeId = `${baseSlug.slice(0, 36)}-${crypto.randomBytes(2).toString("hex")}`;
    }

    const { rawToken, tokenHash, tokenPrefix } = generateComputeToken();
    const now = Date.now();
    const masterOrigin = resolveMasterOrigin(req);

    const node: DistributedComputeNode = {
      nodeId,
      name,
      description,
      role,
      createdAt: now,
      updatedAt: now,
      pairedAt: null,
      lastHeartbeatAt: 0,
      lastAutoWakeAt: null,
      tokenHash,
      tokenPrefix,
      directApiUrl,
      autoMode,
      desiredState: autoMode ? "paused" : "active",
      revoked: false,
      authMode: "auto_handshake",
      expertShards,
      thresholds,
      latestTelemetry: null,
      telemetryHistory: [],
      pendingJobs: [],
      jobHistory: [],
      events: [],
    };

    pushEvent(
      node,
      "created",
      `Servidor '${name}' creado (${role}, shards: ${expertShards.join(", ")}, modo ${autoMode ? "AUTO" : "MANUAL"}). Listo para handshake autónomo sin token manual.`
    );
    computeNodes.set(nodeId, node);
    schedulePersist();

    const script = generateComputeServerBlueprint({
      nodeId,
      name,
      description,
      role,
      rawToken,
      masterOrigin,
      autoMode,
      expertShards,
      thresholds,
    });

    res.status(201).json({
      success: true,
      node: toPublicNodeSummary(node, now),
      masterOrigin,
      tokenPrefix,
      script,
    });
  });

  app.post("/api/distributed/nodes/:nodeId/regenerate-script", (req: Request, res: Response) => {
    const nodeId = sanitizeNodeId(req.params.nodeId);
    const node = computeNodes.get(nodeId);
    if (!node || node.revoked) {
      return res.status(404).json({ success: false, error: "Servidor de cómputo no encontrado." });
    }

    const { rawToken, tokenHash, tokenPrefix } = generateComputeToken();
    node.tokenHash = tokenHash;
    node.tokenPrefix = tokenPrefix;
    node.pairedAt = null;
    node.lastHeartbeatAt = 0;
    node.updatedAt = Date.now();
    pushEvent(node, "token_rotated", "Token de enlace rotado y nuevo script de construcción generado.");
    schedulePersist();

    const masterOrigin = resolveMasterOrigin(req);
    const script = generateComputeServerBlueprint({
      nodeId: node.nodeId,
      name: node.name,
      description: node.description,
      role: node.role,
      rawToken,
      masterOrigin,
      autoMode: node.autoMode,
      expertShards: sanitizeExpertShards(node.expertShards, node.role),
      thresholds: node.thresholds,
    });

    res.json({
      success: true,
      node: toPublicNodeSummary(node),
      masterOrigin,
      tokenPrefix,
      script,
    });
  });

  app.patch("/api/distributed/nodes/:nodeId/control", async (req: Request, res: Response) => {
    const nodeId = sanitizeNodeId(req.params.nodeId);
    const node = computeNodes.get(nodeId);
    if (!node || node.revoked) {
      return res.status(404).json({ success: false, error: "Servidor de cómputo no encontrado." });
    }

    if (typeof req.body?.name === "string" && req.body.name.trim()) {
      node.name = sanitizeNodeName(req.body.name);
    }

    if (typeof req.body?.autoMode === "boolean") {
      node.autoMode = req.body.autoMode;
      pushEvent(
        node,
        "mode_change",
        `Modo de control cambiado a ${node.autoMode ? "AUTO (activación bajo demanda)" : "MANUAL (encendido/apagado explícito)"}.`
      );
    }

    if (req.body?.desiredState === "active" || req.body?.desiredState === "paused" || req.body?.desiredState === "stopped") {
      const nextState: ComputeNodePowerState = req.body.desiredState;
      node.desiredState = nextState;
      if (nextState === "active") {
        pushEvent(node, "manual_on", "Servidor activado manualmente (ON).");
      } else {
        pushEvent(
          node,
          "manual_off",
          nextState === "paused"
            ? "Servidor puesto en pausa/standby (no tomará nuevas tareas)."
            : "Servidor detenido manualmente (OFF)."
        );
      }
    }

    if (req.body?.thresholds && typeof req.body.thresholds === "object") {
      node.thresholds = sanitizeThresholds({ ...node.thresholds, ...req.body.thresholds });
    }

    if (typeof req.body?.directApiUrl === "string") {
      const trimmed = req.body.directApiUrl.trim();
      if (!trimmed) {
        node.directApiUrl = null;
      } else {
        try {
          const safe = await assertSafePublicHttpUrl(trimmed);
          node.directApiUrl = safe.toString().replace(/\/+$/, "");
        } catch (err: any) {
          return res.status(400).json({
            success: false,
            error: `URL directa inválida: ${err?.message || "URL no permitida."}`,
          });
        }
      }
    }

    node.updatedAt = Date.now();
    schedulePersist();

    res.json({ success: true, node: toPublicNodeSummary(node) });
  });

  app.post("/api/distributed/nodes/:nodeId/dispatch", (req: Request, res: Response) => {
    const nodeId = sanitizeNodeId(req.params.nodeId);
    const node = computeNodes.get(nodeId);
    if (!node || node.revoked) {
      return res.status(404).json({ success: false, error: "Servidor de cómputo no encontrado." });
    }

    const type = sanitizeJobType(req.body?.type);
    const triggerSource = req.body?.triggerSource === "benchmark" ? "benchmark" : "manual";
    const autoWakeIfNeeded = Boolean(req.body?.wakeIfStandby);

    let wokeAutomatically = false;
    if (autoWakeIfNeeded && node.desiredState !== "active") {
      node.desiredState = "active";
      node.lastAutoWakeAt = Date.now();
      wokeAutomatically = true;
      pushEvent(node, "auto_wake", "Servidor encendido para despachar el proceso solicitado.");
    }

    const job = enqueueJob(node, {
      type,
      label: typeof req.body?.label === "string" ? req.body.label : undefined,
      payloadData: req.body?.payloadData,
      triggerSource,
    });

    res.json({
      success: true,
      wokeAutomatically,
      job,
      node: toPublicNodeSummary(node),
    });
  });

  app.post("/api/distributed/nodes/:nodeId/cancel-queue", (req: Request, res: Response) => {
    const nodeId = sanitizeNodeId(req.params.nodeId);
    const node = computeNodes.get(nodeId);
    if (!node || node.revoked) {
      return res.status(404).json({ success: false, error: "Servidor no encontrado." });
    }
    const cancelledCount = node.pendingJobs.length;
    for (const pending of node.pendingJobs) {
      const hist = node.jobHistory.find((j) => j.id === pending.id);
      if (hist) {
        hist.status = "cancelled";
        hist.completedAt = Date.now();
      }
    }
    node.pendingJobs = [];
    pushEvent(node, "manual_off", `Cola de procesos vaciada (${cancelledCount} tareas canceladas).`);
    schedulePersist();
    res.json({ success: true, cancelledCount, node: toPublicNodeSummary(node) });
  });

  app.post("/api/distributed/auto-dispatch", (req: Request, res: Response) => {
    const type = sanitizeJobType(req.body?.type);
    const preferredRole = req.body?.preferredRole ? sanitizeRole(req.body.preferredRole) : undefined;
    const outcome = evaluateAndDispatchOnDemand({
      type,
      label: typeof req.body?.label === "string" ? req.body.label : undefined,
      payloadData: req.body?.payloadData,
      preferredRole,
    });
    res.json({ success: true, ...outcome });
  });

  app.delete("/api/distributed/nodes/:nodeId", (req: Request, res: Response) => {
    const nodeId = sanitizeNodeId(req.params.nodeId);
    const existed = computeNodes.delete(nodeId);
    if (!existed) {
      return res.status(404).json({ success: false, error: "Servidor no encontrado." });
    }
    schedulePersist();
    res.json({ success: true, deletedNodeId: nodeId });
  });

  // ---- Autonomous Zero-Token Handshake (no manual token copy/paste required) ----
  app.post("/api/distributed/worker/auto-handshake", async (req: Request, res: Response) => {
    const requestedName = sanitizeNodeName(req.body?.name || req.body?.nodeId || "Nodo-Auto-Remoto");
    const requestedIdRaw =
      typeof req.body?.nodeId === "string" && req.body.nodeId.trim()
        ? req.body.nodeId
        : requestedName;
    const nodeId = sanitizeNodeId(requestedIdRaw);
    const role = sanitizeRole(req.body?.role);
    const expertShards = sanitizeExpertShards(req.body?.expertShards, role);
    const description =
      typeof req.body?.description === "string" ? req.body.description.trim().slice(0, 240) : "";

    let safeDirectUrl: string | null = null;
    if (typeof req.body?.directApiUrl === "string" && req.body.directApiUrl.trim()) {
      try {
        const safe = await assertSafePublicHttpUrl(req.body.directApiUrl.trim());
        safeDirectUrl = safe.toString().replace(/\/+$/, "");
      } catch {
        safeDirectUrl = null;
      }
    }

    const existing = computeNodes.get(nodeId);
    if (existing?.revoked) {
      return res.status(403).json({
        success: false,
        error: "Este nodo fue revocado manualmente desde el panel principal.",
      });
    }

    if (!existing && computeNodes.size >= MAX_REGISTERED_NODES) {
      return res.status(429).json({
        success: false,
        error: `Se alcanzó el límite de ${MAX_REGISTERED_NODES} servidores registrados en el clúster.`,
      });
    }

    const now = Date.now();
    // Server issues a fresh ephemeral session token stored only as SHA-256 hash
    const { rawToken: sessionToken, tokenHash, tokenPrefix } = generateComputeToken();

    let node: DistributedComputeNode;
    if (existing) {
      node = existing;
      node.name = requestedName || node.name;
      if (description) node.description = description;
      if (req.body?.role) node.role = role;
      node.expertShards = sanitizeExpertShards(req.body?.expertShards ?? node.expertShards, node.role);
      if (safeDirectUrl) node.directApiUrl = safeDirectUrl;
      node.tokenHash = tokenHash;
      node.tokenPrefix = tokenPrefix;
      node.authMode = "auto_handshake";
      node.pairedAt = now;
      node.lastHeartbeatAt = now;
      if (typeof req.body?.autoMode === "boolean") node.autoMode = req.body.autoMode;
      if (node.desiredState === "paused") node.desiredState = "active";
    } else {
      const autoMode = req.body?.autoMode !== false;
      node = {
        nodeId,
        name: requestedName,
        description: description || "Servidor remoto conectado mediante handshake autónomo sin token.",
        role,
        createdAt: now,
        updatedAt: now,
        pairedAt: now,
        lastHeartbeatAt: now,
        lastAutoWakeAt: null,
        tokenHash,
        tokenPrefix,
        directApiUrl: safeDirectUrl,
        autoMode,
        desiredState: "active",
        revoked: false,
        authMode: "auto_handshake",
        expertShards,
        thresholds: sanitizeThresholds(req.body?.thresholds || DEFAULT_NODE_THRESHOLDS),
        latestTelemetry: null,
        telemetryHistory: [],
        pendingJobs: [],
        jobHistory: [],
        events: [],
      };
      computeNodes.set(nodeId, node);
    }

    if (req.body?.telemetry && typeof req.body.telemetry === "object") {
      recordTelemetry(node, sanitizeTelemetry(req.body.telemetry, node.desiredState));
    }

    pushEvent(
      node,
      "paired",
      `Handshake autónomo completado sin token manual (shards MoE: ${(node.expertShards || []).join(", ")}).`
    );
    schedulePersist();

    res.json({
      success: true,
      nodeId: node.nodeId,
      name: node.name,
      role: node.role,
      authMode: "auto_handshake",
      sessionToken,
      tokenPrefix,
      expertShards: node.expertShards || expertShards,
      autoMode: node.autoMode,
      desiredState: node.desiredState,
      thresholds: node.thresholds,
      serverTime: now,
    });
  });

  // ---- Worker Pairing & Telemetry APIs (consumed by generated remote compute servers) ----
  app.post("/api/distributed/worker/pair", async (req: Request, res: Response) => {
    const node = authenticateWorker(req, res);
    if (!node) return;

    if (typeof req.body?.directApiUrl === "string" && req.body.directApiUrl.trim()) {
      try {
        const safe = await assertSafePublicHttpUrl(req.body.directApiUrl.trim());
        node.directApiUrl = safe.toString().replace(/\/+$/, "");
      } catch {
        // Ignore invalid optional URL while still completing pull-based pairing
      }
    }

    const now = Date.now();
    node.pairedAt = now;
    node.lastHeartbeatAt = now;
    if (req.body?.telemetry && typeof req.body.telemetry === "object") {
      recordTelemetry(node, sanitizeTelemetry(req.body.telemetry, node.desiredState));
    }
    if (!node.autoMode && node.desiredState === "stopped") {
      // Keep manual stop respected
    } else if (node.desiredState === "paused" && !node.autoMode) {
      node.desiredState = "active";
    }
    pushEvent(
      node,
      "paired",
      `Enlace confirmado con servidor remoto '${sanitizeNodeName(req.body?.name || node.name)}'.`
    );
    schedulePersist();

    res.json({
      success: true,
      nodeId: node.nodeId,
      name: node.name,
      autoMode: node.autoMode,
      desiredState: node.desiredState,
      thresholds: node.thresholds,
      serverTime: now,
    });
  });

  app.post("/api/distributed/worker/heartbeat", (req: Request, res: Response) => {
    const node = authenticateWorker(req, res);
    if (!node) return;

    if (req.body?.telemetry && typeof req.body.telemetry === "object") {
      recordTelemetry(node, sanitizeTelemetry(req.body.telemetry, node.desiredState));
    } else {
      node.lastHeartbeatAt = Date.now();
    }

    // Auto-check backend load for automatic wake-up if node is in AUTO standby and has queued work
    const backendLoad = sampleBackendLoad();
    if (
      node.autoMode &&
      node.desiredState !== "active" &&
      (node.pendingJobs.length > 0 ||
        backendLoad.cpuPercent >= node.thresholds.autoWakeCpuPercent ||
        backendLoad.ramPercent >= node.thresholds.autoWakeRamPercent)
    ) {
      node.desiredState = "active";
      node.lastAutoWakeAt = Date.now();
      pushEvent(
        node,
        "auto_wake",
        `Auto-activación automática (CPU ${backendLoad.cpuPercent}% / RAM ${backendLoad.ramPercent}% / cola ${node.pendingJobs.length}).`
      );
    }

    schedulePersist();
    res.json({
      success: true,
      desiredState: node.desiredState,
      autoMode: node.autoMode,
      thresholds: node.thresholds,
      pendingCount: node.pendingJobs.length,
      backendLoad: {
        cpuPercent: backendLoad.cpuPercent,
        ramPercent: backendLoad.ramPercent,
      },
    });
  });

  app.get("/api/distributed/worker/poll", (req: Request, res: Response) => {
    const node = authenticateWorker(req, res);
    if (!node) return;

    node.lastHeartbeatAt = Date.now();

    if (node.desiredState !== "active") {
      return res.json({
        success: true,
        hasJob: false,
        desiredState: node.desiredState,
      });
    }

    const nextJob = node.pendingJobs.shift();
    if (!nextJob) {
      return res.json({
        success: true,
        hasJob: false,
        desiredState: node.desiredState,
      });
    }

    nextJob.status = "dispatched";
    nextJob.dispatchedAt = Date.now();
    const histRef = node.jobHistory.find((j) => j.id === nextJob.id);
    if (histRef) {
      histRef.status = "dispatched";
      histRef.dispatchedAt = nextJob.dispatchedAt;
    }
    schedulePersist();

    res.json({
      success: true,
      hasJob: true,
      desiredState: node.desiredState,
      job: {
        id: nextJob.id,
        nodeId: nextJob.nodeId,
        type: nextJob.type,
        label: nextJob.label,
        payloadSummary: nextJob.payloadSummary,
        payloadData: nextJob.payloadData,
        createdAt: nextJob.createdAt,
      },
    });
  });

  app.post("/api/distributed/worker/result", (req: Request, res: Response) => {
    const node = authenticateWorker(req, res);
    if (!node) return;

    const jobId = typeof req.body?.jobId === "string" ? req.body.jobId.trim().slice(0, 80) : "";
    if (!jobId) {
      return res.status(400).json({ success: false, error: "jobId requerido." });
    }

    const now = Date.now();
    node.lastHeartbeatAt = now;
    const hist = node.jobHistory.find((j) => j.id === jobId);
    const failed = req.body?.status === "failed" || req.body?.status === "error";

    if (hist) {
      hist.status = failed ? "failed" : "completed";
      hist.completedAt = now;
      hist.durationMs = clampNumber(
        req.body?.durationMs,
        0,
        600_000,
        hist.dispatchedAt ? Math.max(0, now - hist.dispatchedAt) : 0
      );
      if (typeof req.body?.remoteCpuAtRun === "number") {
        hist.remoteCpuAtRun = clampNumber(req.body.remoteCpuAtRun, 0, 100, 0);
      }
      if (typeof req.body?.remoteRamMbAtRun === "number") {
        hist.remoteRamMbAtRun = clampNumber(req.body.remoteRamMbAtRun, 0, 1_048_576, 0);
      }
      if (typeof req.body?.resultSummary === "string") {
        hist.resultSummary = req.body.resultSummary.slice(0, 400);
      }
      if (req.body?.resultPreview && typeof req.body.resultPreview === "object") {
        hist.resultPreview = req.body.resultPreview;
      }
      if (failed && typeof req.body?.error === "string") {
        hist.error = req.body.error.slice(0, 300);
      }
    }

    pushEvent(
      node,
      failed ? "job_failed" : "job_completed",
      failed
        ? `Proceso ${jobId} falló: ${String(req.body?.error || "error remoto").slice(0, 120)}`
        : `Proceso ${jobId} completado en ${clampNumber(req.body?.durationMs, 0, 600_000, 0)} ms.`
    );
    schedulePersist();

    res.json({ success: true, desiredState: node.desiredState });
  });

  // ---- Distributed MoE (Mixture-of-Experts) Orchestrator Routes ----
  registerMoERoutes(app, {
    listRawNodes: () => Array.from(computeNodes.values()),
    getNodeById: (id: string) => computeNodes.get(id),
    enqueueJob,
    wakeNodeIfAuto: (node, reason) => {
      if (node.autoMode && node.desiredState !== "active") {
        node.desiredState = "active";
        node.lastAutoWakeAt = Date.now();
        pushEvent(node, "auto_wake", reason);
        schedulePersist();
        return true;
      }
      return false;
    },
  });
}
