import crypto from "crypto";

export type ComputeNodeRole =
  | "general"
  | "matrix-tensor"
  | "quaternion-batch"
  | "graph-traversal"
  | "vector-embeddings";

export type ComputeNodePowerState = "active" | "paused" | "stopped";
export type ComputeNodeLinkStatus = "awaiting_pair" | "online" | "stale" | "offline" | "revoked";
export type ComputeJobType =
  | "matrix_multiply"
  | "quaternion_batch"
  | "vector_similarity"
  | "graph_pagerank"
  | "text_batch_stats"
  | "moe_expert";

export interface ComputeNodeThresholds {
  autoWakeCpuPercent: number;
  autoWakeRamPercent: number;
  maxConcurrentJobs: number;
  ramLimitMb: number;
  idlePauseSeconds: number;
}

export interface RemoteTelemetrySnapshot {
  timestamp: number;
  cpuPercent: number;
  cpuCores: number;
  loadAvg1m: number;
  ramTotalMb: number;
  ramUsedMb: number;
  ramFreeMb: number;
  ramPercent: number;
  heapUsedMb: number;
  rssMb: number;
  eventLoopLagMs: number;
  uptimeSeconds: number;
  activeJobs: number;
  queuedJobs: number;
  completedJobs: number;
  failedJobs: number;
  opsPerSecond: number;
  avgLatencyMs: number;
  workerState: ComputeNodePowerState;
  hostname: string;
  platform: string;
  nodeVersion: string;
}

export interface ComputeJobRecord {
  id: string;
  nodeId: string;
  type: ComputeJobType;
  label: string;
  status: "queued" | "dispatched" | "running" | "completed" | "failed" | "cancelled";
  triggerSource: "manual" | "auto_load" | "benchmark";
  payloadBytes: number;
  payloadSummary: string;
  payloadData: Record<string, unknown>;
  createdAt: number;
  dispatchedAt?: number;
  completedAt?: number;
  durationMs?: number;
  remoteCpuAtRun?: number;
  remoteRamMbAtRun?: number;
  resultSummary?: string;
  resultPreview?: Record<string, unknown>;
  error?: string;
}

export interface ComputeEventLog {
  id: string;
  timestamp: number;
  kind: "created" | "paired" | "auto_wake" | "manual_on" | "manual_off" | "mode_change" | "job_dispatched" | "job_completed" | "job_failed" | "token_rotated" | "revoked";
  message: string;
}

export interface DistributedComputeNode {
  nodeId: string;
  name: string;
  description: string;
  role: ComputeNodeRole;
  createdAt: number;
  updatedAt: number;
  pairedAt: number | null;
  lastHeartbeatAt: number;
  lastAutoWakeAt: number | null;
  tokenHash: string;
  tokenPrefix: string;
  directApiUrl: string | null;
  autoMode: boolean;
  desiredState: ComputeNodePowerState;
  revoked: boolean;
  authMode?: "token" | "auto_handshake";
  expertShards?: string[];
  thresholds: ComputeNodeThresholds;
  latestTelemetry: RemoteTelemetrySnapshot | null;
  telemetryHistory: Array<{
    timestamp: number;
    cpuPercent: number;
    ramPercent: number;
    activeJobs: number;
    avgLatencyMs: number;
  }>;
  pendingJobs: ComputeJobRecord[];
  jobHistory: ComputeJobRecord[];
  events: ComputeEventLog[];
}

export interface PublicComputeNodeSummary {
  nodeId: string;
  name: string;
  description: string;
  role: ComputeNodeRole;
  createdAt: number;
  updatedAt: number;
  pairedAt: number | null;
  lastHeartbeatAt: number;
  lastAutoWakeAt: number | null;
  tokenPrefix: string;
  directApiUrl: string | null;
  autoMode: boolean;
  desiredState: ComputeNodePowerState;
  linkStatus: ComputeNodeLinkStatus;
  revoked: boolean;
  authMode?: "token" | "auto_handshake";
  expertShards?: string[];
  thresholds: ComputeNodeThresholds;
  latestTelemetry: RemoteTelemetrySnapshot | null;
  telemetryHistory: DistributedComputeNode["telemetryHistory"];
  pendingCount: number;
  metrics: {
    totalJobsSent: number;
    completedJobs: number;
    failedJobs: number;
    queuedJobs: number;
    avgLatencyMs: number;
    successRatePercent: number;
    totalPayloadKb: number;
  };
  jobHistory: ComputeJobRecord[];
  events: ComputeEventLog[];
}

export interface BackendLoadSnapshot {
  cpuPercent: number;
  ramPercent: number;
  ramUsedMb: number;
  ramTotalMb: number;
  ramFreeMb: number;
  cpuCores: number;
  loadAvg1m: number;
  uptimeSeconds: number;
  heapUsedMb: number;
  rssMb: number;
}

export interface AutoDispatchDecision {
  selectedNodeId: string | null;
  reason: string;
  shouldAutoWake: boolean;
  triggerSource: "manual" | "auto_load";
}

export const NODE_ONLINE_TTL_MS = 20_000;
export const NODE_STALE_TTL_MS = 60_000;

export const DEFAULT_NODE_THRESHOLDS: ComputeNodeThresholds = {
  autoWakeCpuPercent: 65,
  autoWakeRamPercent: 72,
  maxConcurrentJobs: 4,
  ramLimitMb: 1024,
  idlePauseSeconds: 180,
};

export const VALID_ROLES: ComputeNodeRole[] = [
  "general",
  "matrix-tensor",
  "quaternion-batch",
  "graph-traversal",
  "vector-embeddings",
];

export const VALID_JOB_TYPES: ComputeJobType[] = [
  "matrix_multiply",
  "quaternion_batch",
  "vector_similarity",
  "graph_pagerank",
  "text_batch_stats",
  "moe_expert",
];

export function sanitizeNodeId(raw: string): string {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 44);
  if (cleaned.length >= 3) return cleaned;
  return `node-${crypto.randomBytes(3).toString("hex")}`;
}

export function sanitizeNodeName(raw: string): string {
  const cleaned = String(raw || "")
    .replace(/[\r\n\t\0]/g, " ")
    .trim()
    .slice(0, 64);
  return cleaned || "Nodo-Computo-Remoto";
}

export function sanitizeRole(raw: unknown): ComputeNodeRole {
  if (typeof raw === "string" && (VALID_ROLES as string[]).includes(raw)) {
    return raw as ComputeNodeRole;
  }
  return "general";
}

export function sanitizeJobType(raw: unknown): ComputeJobType {
  if (typeof raw === "string" && (VALID_JOB_TYPES as string[]).includes(raw)) {
    return raw as ComputeJobType;
  }
  return "matrix_multiply";
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function sanitizeThresholds(input?: Partial<ComputeNodeThresholds> | null): ComputeNodeThresholds {
  return {
    autoWakeCpuPercent: clampNumber(input?.autoWakeCpuPercent, 10, 98, DEFAULT_NODE_THRESHOLDS.autoWakeCpuPercent),
    autoWakeRamPercent: clampNumber(input?.autoWakeRamPercent, 15, 98, DEFAULT_NODE_THRESHOLDS.autoWakeRamPercent),
    maxConcurrentJobs: clampNumber(input?.maxConcurrentJobs, 1, 32, DEFAULT_NODE_THRESHOLDS.maxConcurrentJobs),
    ramLimitMb: clampNumber(input?.ramLimitMb, 128, 32768, DEFAULT_NODE_THRESHOLDS.ramLimitMb),
    idlePauseSeconds: clampNumber(input?.idlePauseSeconds, 30, 3600, DEFAULT_NODE_THRESHOLDS.idlePauseSeconds),
  };
}

export function generateComputeToken(): { rawToken: string; tokenHash: string; tokenPrefix: string } {
  const rawToken = `cgdc_${crypto.randomBytes(24).toString("base64url")}`;
  return {
    rawToken,
    tokenHash: hashComputeToken(rawToken),
    tokenPrefix: rawToken.slice(0, 11),
  };
}

export function hashComputeToken(rawToken: string): string {
  return crypto.createHash("sha256").update(String(rawToken || ""), "utf8").digest("hex");
}

export function verifyComputeTokenHash(rawToken: string, expectedHash: string): boolean {
  if (!rawToken || !expectedHash || expectedHash.length !== 64) return false;
  try {
    const candidateHex = hashComputeToken(rawToken);
    const a = Buffer.from(candidateHex, "hex");
    const b = Buffer.from(expectedHash, "hex");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function resolveNodeLinkStatus(
  node: Pick<DistributedComputeNode, "revoked" | "pairedAt" | "lastHeartbeatAt">,
  now: number = Date.now()
): ComputeNodeLinkStatus {
  if (node.revoked) return "revoked";
  if (!node.pairedAt || !node.lastHeartbeatAt) return "awaiting_pair";
  const ageMs = now - node.lastHeartbeatAt;
  if (ageMs <= NODE_ONLINE_TTL_MS) return "online";
  if (ageMs <= NODE_STALE_TTL_MS) return "stale";
  return "offline";
}

export function computeNodeMetrics(node: Pick<DistributedComputeNode, "jobHistory" | "pendingJobs">): PublicComputeNodeSummary["metrics"] {
  const all = node.jobHistory;
  const completed = all.filter((j) => j.status === "completed");
  const failed = all.filter((j) => j.status === "failed");
  const durations = completed
    .map((j) => (typeof j.durationMs === "number" && j.durationMs >= 0 ? j.durationMs : null))
    .filter((d): d is number => d !== null);
  const avgLatencyMs =
    durations.length > 0 ? Math.round(durations.reduce((acc, v) => acc + v, 0) / durations.length) : 0;
  const finishedCount = completed.length + failed.length;
  const successRatePercent = finishedCount > 0 ? Math.round((completed.length / finishedCount) * 100) : 100;
  const totalBytes = all.reduce((acc, j) => acc + (j.payloadBytes || 0), 0);

  return {
    totalJobsSent: all.length,
    completedJobs: completed.length,
    failedJobs: failed.length,
    queuedJobs: node.pendingJobs.length,
    avgLatencyMs,
    successRatePercent,
    totalPayloadKb: Math.round((totalBytes / 1024) * 10) / 10,
  };
}

export function toPublicNodeSummary(
  node: DistributedComputeNode,
  now: number = Date.now()
): PublicComputeNodeSummary {
  return {
    nodeId: node.nodeId,
    name: node.name,
    description: node.description,
    role: node.role,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    pairedAt: node.pairedAt,
    lastHeartbeatAt: node.lastHeartbeatAt,
    lastAutoWakeAt: node.lastAutoWakeAt,
    tokenPrefix: node.tokenPrefix,
    directApiUrl: node.directApiUrl,
    autoMode: node.autoMode,
    desiredState: node.desiredState,
    linkStatus: resolveNodeLinkStatus(node, now),
    revoked: node.revoked,
    authMode: node.authMode || "token",
    expertShards: Array.isArray(node.expertShards) ? node.expertShards : undefined,
    thresholds: node.thresholds,
    latestTelemetry: node.latestTelemetry,
    telemetryHistory: node.telemetryHistory.slice(-40),
    pendingCount: node.pendingJobs.length,
    metrics: computeNodeMetrics(node),
    jobHistory: node.jobHistory.slice(-50).reverse(),
    events: node.events.slice(-40).reverse(),
  };
}

export function selectNodeForOnDemandDispatch(
  nodes: DistributedComputeNode[],
  backendLoad: BackendLoadSnapshot,
  preferredRole?: ComputeNodeRole,
  now: number = Date.now()
): AutoDispatchDecision {
  const candidates = nodes.filter((n) => !n.revoked && resolveNodeLinkStatus(n, now) !== "revoked");
  if (candidates.length === 0) {
    return {
      selectedNodeId: null,
      reason: "No hay servidores de cómputo registrados.",
      shouldAutoWake: false,
      triggerSource: "auto_load",
    };
  }

  const scoreNode = (n: DistributedComputeNode): number => {
    const link = resolveNodeLinkStatus(n, now);
    const onlineBonus = link === "online" ? 1000 : link === "stale" ? 400 : link === "awaiting_pair" ? 0 : 100;
    const roleBonus = preferredRole && (n.role === preferredRole || n.role === "general") ? (n.role === preferredRole ? 120 : 40) : 0;
    const cpuPenalty = n.latestTelemetry ? n.latestTelemetry.cpuPercent * 2 : 0;
    const queuePenalty = n.pendingJobs.length * 25;
    return onlineBonus + roleBonus - cpuPenalty - queuePenalty;
  };

  // 1. Prefer already-active nodes
  const activeNodes = candidates
    .filter((n) => n.desiredState === "active")
    .filter((n) => {
      const link = resolveNodeLinkStatus(n, now);
      return link === "online" || link === "stale";
    })
    .sort((a, b) => scoreNode(b) - scoreNode(a));

  if (activeNodes.length > 0) {
    const chosen = activeNodes[0];
    return {
      selectedNodeId: chosen.nodeId,
      reason: `Nodo activo '${chosen.name}' seleccionado por menor carga y latencia.`,
      shouldAutoWake: false,
      triggerSource: "auto_load",
    };
  }

  // 2. Evaluate auto-mode standby nodes when backend pressure crosses threshold
  const autoCandidates = candidates
    .filter((n) => n.autoMode && n.desiredState !== "active")
    .filter((n) => {
      const link = resolveNodeLinkStatus(n, now);
      return link === "online" || link === "stale";
    })
    .filter(
      (n) =>
        backendLoad.cpuPercent >= n.thresholds.autoWakeCpuPercent ||
        backendLoad.ramPercent >= n.thresholds.autoWakeRamPercent
    )
    .sort((a, b) => scoreNode(b) - scoreNode(a));

  if (autoCandidates.length > 0) {
    const chosen = autoCandidates[0];
    const metric =
      backendLoad.cpuPercent >= chosen.thresholds.autoWakeCpuPercent
        ? `CPU ${backendLoad.cpuPercent}% ≥ ${chosen.thresholds.autoWakeCpuPercent}%`
        : `RAM ${backendLoad.ramPercent}% ≥ ${chosen.thresholds.autoWakeRamPercent}%`;
    return {
      selectedNodeId: chosen.nodeId,
      reason: `Auto-activación disparada en '${chosen.name}' (${metric}).`,
      shouldAutoWake: true,
      triggerSource: "auto_load",
    };
  }

  // 3. Fallback notice: explain whether manual lock or below threshold blocked auto-wake
  const manualLocked = candidates.some((n) => !n.autoMode && n.desiredState !== "active");
  const pairedOffline = candidates.every((n) => {
    const link = resolveNodeLinkStatus(n, now);
    return link === "awaiting_pair" || link === "offline";
  });

  if (pairedOffline) {
    return {
      selectedNodeId: null,
      reason: "Ningún servidor remoto está enlazado o en línea actualmente.",
      shouldAutoWake: false,
      triggerSource: "auto_load",
    };
  }

  if (manualLocked) {
    return {
      selectedNodeId: null,
      reason: "Los servidores disponibles están apagados en modo MANUAL.",
      shouldAutoWake: false,
      triggerSource: "auto_load",
    };
  }

  return {
    selectedNodeId: null,
    reason: `Carga del backend (CPU ${backendLoad.cpuPercent}% / RAM ${backendLoad.ramPercent}%) por debajo del umbral de auto-activación.`,
    shouldAutoWake: false,
    triggerSource: "auto_load",
  };
}

export function buildDefaultJobPayload(type: ComputeJobType): {
  label: string;
  payloadSummary: string;
  payloadData: Record<string, unknown>;
} {
  switch (type) {
    case "matrix_multiply":
      return {
        label: "Multiplicación Matricial 64×64",
        payloadSummary: "Matrices densas A(64×64) · B(64×64) con seed determinista y checksum Frobenius",
        payloadData: { size: 64, iterations: 3, seed: 1337 },
      };
    case "quaternion_batch":
      return {
        label: "Lote Cuaterniónico 4D (20k ops)",
        payloadSummary: "Normalización, producto Hamilton y rotación SLERP en lote de 20,000 cuaterniones",
        payloadData: { count: 20_000, slerpSteps: 4, seed: 7071 },
      };
    case "vector_similarity":
      return {
        label: "Similitud Coseno Vectorial (128d)",
        payloadSummary: "Scoring de 1,500 vectores de 128 dimensiones contra vector consulta",
        payloadData: { vectorCount: 1500, dimensions: 128, topK: 10, seed: 4242 },
      };
    case "graph_pagerank":
      return {
        label: "PageRank en Grafo Cognitivo (400 nodos)",
        payloadSummary: "25 iteraciones de propagación sobre grafo dirigido de 400 nodos y ~2,400 aristas",
        payloadData: { nodes: 400, avgDegree: 6, iterations: 25, damping: 0.85, seed: 9001 },
      };
    case "moe_expert":
      return {
        label: "Evaluación Experto MoE (Top-K)",
        payloadSummary: "Ejecución distribuida de un fragmento experto MoE con proyección matricial, entropía y síntesis",
        payloadData: {
          expertId: "razonamiento",
          expertLabel: "E2 · Razonamiento Lógico",
          prompt: "Analiza cómo escalar inferencia QNSS distribuida con expertos MoE.",
          weight: 0.5,
          projectionDim: 48,
        },
      };
    case "text_batch_stats":
    default:
      return {
        label: "Tokenización y Análisis de Lote Textual",
        payloadSummary: "Frecuencias léxicas, entropía de Shannon y n-gramas sobre lote de párrafos técnicos",
        payloadData: {
          documents: [
            "Cómputo distribuido bajo demanda con orquestación basada en telemetría real de CPU y memoria RAM.",
            "Los nodos trabajadores ejecutan álgebra matricial, cuaterniones 4D y PageRank fuera del backend principal.",
            "El protocolo bidireccional usa handshake autónomo sin token manual, heartbeat y pull-poll autenticado por sesión efímera.",
            "La conmutación AUTO/MANUAL protege el presupuesto de cómputo y reactiva el nodo al superar el umbral.",
          ],
          repetitions: 120,
        },
      };
  }
}

export function generateComputeServerBlueprint(opts: {
  nodeId: string;
  name: string;
  description: string;
  role: ComputeNodeRole;
  rawToken: string;
  masterOrigin: string;
  autoMode: boolean;
  thresholds: ComputeNodeThresholds;
  expertShards?: string[];
}): string {
  const safeOrigin = opts.masterOrigin.replace(/\/+$/, "");
  const roleLabelMap: Record<ComputeNodeRole, string> = {
    general: "Cómputo General Multi-Propósito",
    "matrix-tensor": "Álgebra Matricial y Tensores Densos",
    "quaternion-batch": "Procesamiento Cuaterniónico 4D por Lotes",
    "graph-traversal": "Propagación y PageRank sobre Grafos Cognitivos",
    "vector-embeddings": "Scoring Coseno y Búsqueda Vectorial",
  };
  const shards =
    Array.isArray(opts.expertShards) && opts.expertShards.length > 0
      ? opts.expertShards
      : opts.role === "matrix-tensor"
      ? ["matematicas", "codigo"]
      : opts.role === "quaternion-batch"
      ? ["cuaterniones", "matematicas"]
      : opts.role === "graph-traversal"
      ? ["grafos", "razonamiento"]
      : opts.role === "vector-embeddings"
      ? ["memoria", "sintesis"]
      : ["general", "razonamiento", "sintesis"];

  return `# ESPECIFICACIÓN COMPLETA PARA CONSTRUIR SERVIDOR DE CÓMPUTO DISTRIBUIDO + MoE (AUTO-HANDSHAKE SIN TOKEN MANUAL)

Actúa como un ingeniero senior full-stack en **Google AI Studio Build** (React 19 + Vite + TypeScript + Tailwind CSS v4 + Express en \`server.ts\` ejecutando en el puerto \`3000\`).
Tu misión es construir **exactamente y sin omitir ningún detalle** una aplicación completa de **Servidor de Cómputo Distribuido y Nodo Experto MoE** que realiza **handshake autónomo sin token manual** contra nuestro backend principal (**Cognitiagiv7**) apenas arranca, recibe tareas pesadas y llamadas de expertos **MoE (Mixture-of-Experts)**, las ejecuta realmente en Node.js y reporta telemetría real en tiempo real.

---

## 1. IDENTIDAD Y PARÁMETROS PRECONFIGURADOS (ZERO-TOKEN HANDSHAKE)

Usa estos valores por defecto en \`server.ts\` y muéstralos en el panel UI:

- **Nombre del Servidor / Nodo**: \`${opts.name}\`
- **ID Único del Nodo (\`nodeId\`)**: \`${opts.nodeId}\`
- **Especialización (\`role\`)**: \`${opts.role}\` (${roleLabelMap[opts.role]})
- **Fragmentos Expertos MoE (\`expertShards\`)**: \`${JSON.stringify(shards)}\`
- **Descripción**: ${opts.description || "Servidor de cómputo remoto y nodo experto MoE con auto-enlace autónomo."}
- **URL del Backend Principal (\`DEFAULT_MASTER_URL\`)**: \`${safeOrigin}\`
- **NO requiere copiar ni pegar ningún token manual**:
  - Al iniciar \`server.ts\`, ejecuta automáticamente \`POST \${masterUrl}/api/distributed/worker/auto-handshake\`.
  - El backend principal valida el nodo, registra sus \`expertShards\` y responde con un \`sessionToken\` efímero generado por el servidor.
  - Guarda ese \`sessionToken\` **únicamente en memoria RAM** del proceso \`server.ts\` y úsalo en la cabecera \`X-Compute-Token\` para \`heartbeat\`, \`poll\` y \`result\`.
  - **NUNCA** uses \`VITE_*\` para tokens, **NUNCA** lo guardes en \`localStorage\` y **NUNCA** lo imprimas en logs.
  - *Compatibilidad opcional*: Si el usuario define explícitamente \`COMPUTE_PAIR_TOKEN\` en el entorno, también puedes soportar el endpoint clásico \`POST /api/distributed/worker/pair\`.
- **Modo Inicial**: \`${opts.autoMode ? "AUTO (activación automática bajo demanda)" : "MANUAL (solo bajo encendido explícito)"}\`
- **Umbrales configurados en el backend principal**:
  - Auto-activar cuando Backend CPU ≥ \`${opts.thresholds.autoWakeCpuPercent}%\` o RAM ≥ \`${opts.thresholds.autoWakeRamPercent}%\`
  - Máximo de trabajos concurrentes (\`maxConcurrentJobs\`): \`${opts.thresholds.maxConcurrentJobs}\`
  - Límite blando de memoria RAM (\`ramLimitMb\`): \`${opts.thresholds.ramLimitMb} MB\`
  - Pausa por inactividad (\`idlePauseSeconds\`): \`${opts.thresholds.idlePauseSeconds}s\`

---

## 2. ARQUITECTURA DE COMUNICACIÓN AUTÓNOMA (DOBLE VÍA + AUTO-REINTENTO)

Cada app corre en su propio contenedor/URL (\`https://ais-dev-...run.app\` o \`https://ais-pre-...run.app\`). El enlace funciona por **handshake autónomo saliente + pull-poll + heartbeat desde el Express remoto hacia el backend principal** (sin bloqueos de CORS ni de NAT):

> **Diagnóstico inteligente de redirecciones**: Si \`fetch\` al backend principal devuelve \`HTTP 302\` o HTML (por ejemplo una pantalla de autenticación en un preview privado), NO rompas el servidor: muestra un mensaje claro en la UI y logs (*"El backend principal respondió con HTML/redirect; asegúrate de usar la URL pública compartida o abrir acceso en el backend principal"*) y reintenta automáticamente con backoff exponencial (\`2s → 4s → 8s → 15s\`).

### A. Endpoints EXACTOS del Backend Principal (\`${safeOrigin}\`)

1. **\`POST \${masterUrl}/api/distributed/worker/auto-handshake\`** (por defecto: \`${safeOrigin}/api/distributed/worker/auto-handshake\`, sin cabecera token requerida — se ejecuta **automáticamente al arrancar \`server.ts\`** y con el botón **"Re-enlazar Automáticamente"**):
   - Body JSON:
     \`\`\`json
     {
       "nodeId": "${opts.nodeId}",
       "name": "${opts.name}",
       "description": "${opts.description || "Nodo remoto con handshake autónomo y soporte MoE"}",
       "role": "${opts.role}",
       "expertShards": ${JSON.stringify(shards)},
       "autoMode": ${opts.autoMode},
       "directApiUrl": "<URL pública opcional o null>",
       "telemetry": { ...TelemetrySnapshot }
     }
     \`\`\`
   - Respuesta esperada (\`200 OK\`):
     \`\`\`json
     {
       "success": true,
       "nodeId": "${opts.nodeId}",
       "name": "${opts.name}",
       "authMode": "auto_handshake",
       "sessionToken": "<TOKEN_EFIMERO_DE_SESION_GUARDAR_SOLO_EN_RAM>",
       "tokenPrefix": "cgdc_...",
       "expertShards": ${JSON.stringify(shards)},
       "autoMode": ${opts.autoMode},
       "desiredState": "active",
       "thresholds": { ... }
     }
     \`\`\`
   - **Nota de compatibilidad**: El endpoint legado \`POST \${masterUrl}/api/distributed/worker/pair\` sigue activo para enlace manual con \`X-Compute-Token\`.

2. **\`POST \${masterUrl}/api/distributed/worker/heartbeat\`** — Enviar cada **3 segundos** con cabecera \`X-Compute-Token: <sessionToken>\`.
   - Body JSON: \`{ "nodeId": "${opts.nodeId}", "telemetry": { ...TelemetrySnapshot } }\`
   - Si responde \`401\` (p. ej. si el backend principal reinició o rotó sesión), dispara automáticamente un nuevo \`auto-handshake\` para reconectarse sin intervención del usuario.
   - Respuesta: \`{ "success": true, "desiredState": "active" | "paused" | "stopped", "autoMode": true | false, "thresholds": { ... }, "pendingCount": 0 }\`

3. **\`GET \${masterUrl}/api/distributed/worker/poll?nodeId=\${encodeURIComponent(nodeId)}\`** — Enviar cada **1 segundo** cuando \`workerState === "active"\` y \`activeJobs < maxConcurrentJobs\`. (Intervalo corto de 1s para baja latencia en llamadas de expertos **MoE**.)
   - Tipos de tarea soportados:
     \`"matrix_multiply" | "quaternion_batch" | "vector_similarity" | "graph_pagerank" | "text_batch_stats" | "moe_expert"\`

4. **\`POST \${masterUrl}/api/distributed/worker/result\`** — Enviar al terminar o fallar cada trabajo:
   - Body JSON:
     \`\`\`json
     {
       "nodeId": "${opts.nodeId}",
       "jobId": "dcjob-...",
       "status": "completed" | "failed",
       "durationMs": 18,
       "remoteCpuAtRun": 28,
       "remoteRamMbAtRun": 204,
       "resultSummary": "Experto MoE E2 ejecutado — ...",
       "resultPreview": { ... },
       "error": "solo si falló"
     }
     \`\`\`

### B. Contrato EXACTO de \`TelemetrySnapshot\` (métricas reales de Node.js \`os\` / \`process\`)

\`\`\`ts
interface TelemetrySnapshot {
  timestamp: number;
  cpuPercent: number;
  cpuCores: number;
  loadAvg1m: number;
  ramTotalMb: number;
  ramUsedMb: number;
  ramFreeMb: number;
  ramPercent: number;
  heapUsedMb: number;
  rssMb: number;
  eventLoopLagMs: number;
  uptimeSeconds: number;
  activeJobs: number;
  queuedJobs: number;
  completedJobs: number;
  failedJobs: number;
  opsPerSecond: number;
  avgLatencyMs: number;
  workerState: "active" | "paused" | "stopped";
  hostname: string;
  platform: string;
  nodeVersion: string;
}
\`\`\`

---

## 3. API PROPIA DEL SERVIDOR DE CÓMPUTO (en \`server.ts\`)

1. \`GET /api/worker/health\` — Estado (\`ok\`, \`nodeId\`, \`name\`, \`role\`, \`expertShards\`, \`paired\`, \`authMode\`, \`workerState\`, \`uptimeSeconds\`).
2. \`GET /api/worker/telemetry\` — \`{ telemetry, history, linkState, lastHandshakeError, masterUrl, nodeId, expertShards, autoMode, desiredStateFromMaster, thresholds, jobs, logs, stats }\`. *Nunca devolver \`sessionToken\` completo; solo \`tokenPrefix\`.*
3. \`POST /api/worker/pair\` — Dispara inmediatamente el **auto-handshake sin token** (o \`/pair\` si el usuario opcionalmente especifica \`token\`). Permite actualizar \`masterUrl\`, \`name\`, \`role\` y \`expertShards\`.
4. \`POST /api/worker/unpair\` — Detiene bucles y limpia \`sessionToken\` en RAM.
5. \`POST /api/worker/control\` — \`{ action: "start" | "pause" | "stop" | "reset_stats", maxConcurrentJobs?, ramLimitMb? }\`.
6. \`POST /api/worker/compute\` — Ejecuta localmente cualquier tarea del motor (\`matrix_multiply\`, \`quaternion_batch\`, \`vector_similarity\`, \`graph_pagerank\`, \`text_batch_stats\`, \`moe_expert\`).
7. \`POST /api/worker/moe-expert\` — Ejecuta directamente un fragmento experto MoE (\`{ expertId, expertLabel, prompt, weight, projectionDim }\`) y devuelve \`{ expertId, summary, latencyMs, opsPerSecond, metrics }\`.

---

## 4. MOTOR DE CÓMPUTO REAL + EJECUTOR MoE (\`src/server/computeEngine.ts\`)

Implementa los **6 ejecutores reales** con generador determinista (LCG / Mulberry32) cediendo el event loop entre bloques:

1. **\`matrix_multiply\`**: Matrices densas \`A(n×n) × B(n×n)\` (\`n <= 192\`, \`iterations <= 10\`), norma Frobenius y traza.
2. **\`quaternion_batch\`**: Normalización, producto de Hamilton y SLERP (\`count <= 200000\`).
3. **\`vector_similarity\`**: Similitud coseno contra vector consulta (\`vectorCount <= 10000\`, \`dimensions <= 512\`, \`topK\`).
4. **\`graph_pagerank\`**: PageRank iterativo sobre grafo dirigido (\`nodes <= 2000\`).
5. **\`text_batch_stats\`**: Tokenización, vocabulario único, entropía léxica de Shannon y top n-gramas.
6. **\`moe_expert\`**: Ejecuta un shard experto MoE: tokeniza \`prompt\`, calcula entropía de Shannon, proyecta una matriz de activación de expertos \`d×d\` (\`projectionDim <= 128\`) ponderada por \`weight\`, devuelve norma de activación, \`opsPerSecond\`, \`latencyMs\`, \`resultSummary\` y \`resultPreview\` listo para que el backend principal fusione los resultados Top-K.

---

## 5. CONFIGURACIÓN DEL PROYECTO (GOOGLE AI STUDIO BUILD)

- \`package.json\`: \`"dev": "tsx server.ts"\`, \`"build": "vite build"\`, \`"start": "node server.ts"\` (o \`"tsx server.ts"\`).
- Puerto fijo \`3000\` escuchando en \`0.0.0.0\`.
- Respuesta JSON \`404\` para rutas \`/api/*\` inexistentes.
- \`.env.example\` con \`MASTER_BACKEND_URL=""\` (opcional; pre-rellena \`${safeOrigin}\` en el servidor).
- No instales paquetes innecesarios (solo \`express\`, \`dotenv\`, \`lucide-react\`, \`tsx\` además de la plantilla base).

---

## 6. INTERFAZ GRÁFICA (PANEL DE CONTROL EN TIEMPO REAL — EN ESPAÑOL)

Diseño oscuro técnico de alto contraste (\`slate-950\`, \`slate-900/80\`, esmeralda activo/enlazado, cian red/CPU, ámbar standby/auto, violeta expertos MoE, rosa error/detenido):

1. **Cabecera de Estado y Auto-Enlace**:
   - Nombre (\`${opts.name}\`), \`nodeId\`, \`role\` y badges de \`expertShards\` (${shards.join(", ")}).
   - Indicador claro: **AUTO-ENLAZADO**, **REINTENTANDO HANDSHAKE**, **ERROR DE CONEXIÓN** o **PAUSADO**.
   - Botón principal **"Enlazar con Backend Principal"** (ejecuta auto-handshake sin pedir token!) + **"Desenlazar"** + **ON / Pausa / OFF / Benchmark Local**.
2. **Configuración Rápida (Sin Token Manual)**:
   - URL del Backend Principal (\`${safeOrigin}\`), Node ID, Especialización y chips editables de \`expertShards\`.
   - Campo *colapsado/opcional* de token legado por si se usa en modo manual.
   - Controles de **Máx. Jobs Concurrentes** y **Límite RAM MB**.
3. **KPIs en Tiempo Real (actualización cada 2s)**: CPU, RAM, Heap/RSS, Event Loop Lag, Uptime, Jobs Activos/Completados/Fallidos, Latencia media y Último Heartbeat.
4. **Gráficos SVG nativos responsive**: CPU %, RAM % y Latencia/Throughput.
5. **Tabla de Procesos y Activaciones MoE**: Filtra entre todos los trabajos y las llamadas \`moe_expert\`, permitiendo inspeccionar \`resultPreview\` y probar un disparo MoE local.
6. **Consola de Eventos y Handshake**: Muestra arranque, intentos de handshake autónomo, avisos si el backend devolvió redirect/HTML, heartbeats, trabajos MoE y resultados.

Construye la aplicación completa, compila y verifica que al arrancar \`server.ts\` intente el **auto-handshake autónomo sin token manual** y ejecute tanto las tareas generales como los expertos **MoE**.
`;
}
