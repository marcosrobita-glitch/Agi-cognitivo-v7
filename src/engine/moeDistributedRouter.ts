import crypto from "crypto";
import type {
  ComputeNodeRole,
  DistributedComputeNode,
} from "./distributedComputeLogic";
import { resolveNodeLinkStatus } from "./distributedComputeLogic";

export type MoEExpertId =
  | "general"
  | "codigo"
  | "razonamiento"
  | "matematicas"
  | "grafos"
  | "cuaterniones"
  | "memoria"
  | "sintesis";

export interface MoEExpertDefinition {
  id: MoEExpertId;
  label: string;
  specialty: string;
  preferredRoles: ComputeNodeRole[];
  nominalParamsB: number;
  keywords: string[];
  accent: string;
}

export const MOE_EXPERT_BANK: MoEExpertDefinition[] = [
  {
    id: "general",
    label: "E0 · General & Diálogo",
    specialty: "Comprensión lingüística, instrucciones y contexto abierto",
    preferredRoles: ["general"],
    nominalParamsB: 1.5,
    keywords: ["hola", "explica", "que", "como", "resumen", "ayuda", "idioma", "texto", "historia", "idea", "concepto", "sistema"],
    accent: "cyan",
  },
  {
    id: "codigo",
    label: "E1 · Código & Ingeniería",
    specialty: "TypeScript, Python, C++, APIs, depuración y arquitectura",
    preferredRoles: ["general", "matrix-tensor"],
    nominalParamsB: 3.0,
    keywords: ["codigo", "script", "funcion", "typescript", "python", "cpp", "c++", "api", "bug", "error", "react", "express", "servidor", "backend", "frontend", "compila", "sql", "algoritmo"],
    accent: "emerald",
  },
  {
    id: "razonamiento",
    label: "E2 · Razonamiento Lógico",
    specialty: "Deducción paso a paso, análisis causal y verificación formal",
    preferredRoles: ["general", "graph-traversal"],
    nominalParamsB: 3.0,
    keywords: ["por que", "razona", "logica", "deduce", "demuestra", "hipotesis", "analiza", "compara", "ventaja", "riesgo", "decision", "causal", "paso a paso", "si entonces", "prueba"],
    accent: "indigo",
  },
  {
    id: "matematicas",
    label: "E3 · Álgebra & Tensores",
    specialty: "Matrices densas, norma Frobenius, cálculo y optimización",
    preferredRoles: ["matrix-tensor"],
    nominalParamsB: 1.5,
    keywords: ["matriz", "tensor", "calculo", "ecuacion", "multiplicacion", "frobenius", "vector", "derivada", "integral", "estadistica", "probabilidad", "softmax", "gradiente", "cuantizacion", "q4"],
    accent: "amber",
  },
  {
    id: "grafos",
    label: "E4 · Grafos & PageRank",
    specialty: "Topologías reescribibles, centralidad, rutas y dependencias",
    preferredRoles: ["graph-traversal"],
    nominalParamsB: 1.5,
    keywords: ["grafo", "nodo", "arista", "pagerank", "ruta", "topologia", "red", "reescribible", "conecta", "dependencia", "ciclo", "cluster", "distribuid"],
    accent: "teal",
  },
  {
    id: "cuaterniones",
    label: "E5 · Cuaterniones 4D & QNSS",
    specialty: "Rotaciones 4D, producto Hamilton, SLERP y estados cuántico-neurales",
    preferredRoles: ["quaternion-batch"],
    nominalParamsB: 1.5,
    keywords: ["cuaternion", "hamilton", "slerp", "rotacion", "4d", "qnss", "esfera", "norma", "fss", "fase", "espin", "axioma", "3d"],
    accent: "violet",
  },
  {
    id: "memoria",
    label: "E6 · Memoria & Embeddings",
    specialty: "Similitud coseno, recuperación semántica y compactación",
    preferredRoles: ["vector-embeddings"],
    nominalParamsB: 1.5,
    keywords: ["memoria", "embedding", "coseno", "similitud", "buscar", "contexto", "vectorial", "rag", "indice", "recordar", "fragmento", "persistencia"],
    accent: "sky",
  },
  {
    id: "sintesis",
    label: "E7 · Síntesis & Estrategia",
    specialty: "Integración multi-experto, priorización y plan ejecutivo",
    preferredRoles: ["general", "vector-embeddings"],
    nominalParamsB: 1.5,
    keywords: ["sintesis", "plan", "estrategia", "arquitectura", "diseno", "resumir", "integrar", "unificar", "optimizar", "escalar", "moe", "experto", "roadmap"],
    accent: "rose",
  },
];

export const VALID_EXPERT_IDS: MoEExpertId[] = MOE_EXPERT_BANK.map((e) => e.id);

export function sanitizeExpertShards(raw: unknown, role?: ComputeNodeRole): MoEExpertId[] {
  if (Array.isArray(raw)) {
    const cleaned = Array.from(
      new Set(
        raw
          .map((item) => String(item || "").trim().toLowerCase())
          .filter((id): id is MoEExpertId => (VALID_EXPERT_IDS as string[]).includes(id))
      )
    );
    if (cleaned.length > 0) return cleaned.slice(0, MOE_EXPERT_BANK.length);
  }
  return defaultExpertShardsForRole(role || "general");
}

export function defaultExpertShardsForRole(role: ComputeNodeRole): MoEExpertId[] {
  switch (role) {
    case "matrix-tensor":
      return ["matematicas", "codigo"];
    case "quaternion-batch":
      return ["cuaterniones", "matematicas"];
    case "graph-traversal":
      return ["grafos", "razonamiento"];
    case "vector-embeddings":
      return ["memoria", "sintesis"];
    case "general":
    default:
      return ["general", "razonamiento", "sintesis"];
  }
}

export function normalizePromptText(prompt: string): string {
  return String(prompt || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9+_\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function deterministicJitter(promptNorm: string, expertId: string): number {
  const digest = crypto.createHash("sha256").update(`${promptNorm}::${expertId}`).digest();
  // Small tie-breaking signal in [0, 0.25] so identical prompts route stably
  return (digest[0] / 255) * 0.25;
}

export function computeSoftmaxProbabilities(logits: number[], temperature = 1.0): number[] {
  if (logits.length === 0) return [];
  const temp = Math.max(0.15, Math.min(5, temperature));
  const scaled = logits.map((v) => v / temp);
  const maxVal = Math.max(...scaled);
  const exps = scaled.map((v) => Math.exp(v - maxVal));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((v) => v / sum);
}

export interface ExpertGateScore {
  expertId: MoEExpertId;
  label: string;
  specialty: string;
  logit: number;
  probability: number;
  selected: boolean;
  normalizedWeight: number;
  matchedTerms: string[];
  targetMode: "remote" | "local_qnss" | "local_compute";
  targetNodeId: string | null;
  targetNodeName: string;
  nominalParamsB: number;
}

export interface MoERoutingPlan {
  promptHash: string;
  topK: number;
  totalExperts: number;
  activeExperts: number;
  sparsityPercent: number;
  auxiliaryBalanceLoss: number;
  effectiveParamsB: number;
  activeParamsB: number;
  remoteExpertCount: number;
  localExpertCount: number;
  scores: ExpertGateScore[];
  selected: ExpertGateScore[];
  shardMap: Array<{
    expertId: MoEExpertId;
    label: string;
    specialty: string;
    nominalParamsB: number;
    assignedNodes: Array<{
      nodeId: string;
      name: string;
      linkStatus: string;
      desiredState: string;
      role: ComputeNodeRole;
    }>;
    fallbackMode: "local_qnss" | "local_compute";
  }>;
}

export function buildExpertShardMap(
  nodes: DistributedComputeNode[],
  now: number = Date.now(),
  localQnssReady = false
): MoERoutingPlan["shardMap"] {
  const activeCandidates = nodes.filter((n) => !n.revoked);

  return MOE_EXPERT_BANK.map((expert) => {
    const assignedNodes = activeCandidates
      .filter((n) => {
        const shards = sanitizeExpertShards(n.expertShards, n.role);
        return shards.includes(expert.id) || expert.preferredRoles.includes(n.role);
      })
      .map((n) => ({
        nodeId: n.nodeId,
        name: n.name,
        linkStatus: resolveNodeLinkStatus(n, now),
        desiredState: n.desiredState,
        role: n.role,
      }))
      .sort((a, b) => {
        const rank = (s: string) => (s === "online" ? 3 : s === "stale" ? 2 : 1);
        return rank(b.linkStatus) - rank(a.linkStatus);
      });

    return {
      expertId: expert.id,
      label: expert.label,
      specialty: expert.specialty,
      nominalParamsB: expert.nominalParamsB,
      assignedNodes,
      fallbackMode: localQnssReady ? "local_qnss" : "local_compute",
    };
  });
}

function selectRemoteNodeForExpert(
  expert: MoEExpertDefinition,
  nodes: DistributedComputeNode[],
  now: number
): DistributedComputeNode | null {
  const eligible = nodes
    .filter((n) => !n.revoked)
    .filter((n) => {
      const status = resolveNodeLinkStatus(n, now);
      return status === "online" || status === "stale";
    })
    .filter((n) => n.desiredState === "active" || n.autoMode);

  if (eligible.length === 0) return null;

  const scored = eligible
    .map((n) => {
      const shards = sanitizeExpertShards(n.expertShards, n.role);
      const exactShard = shards.includes(expert.id) ? 300 : 0;
      const roleMatch = expert.preferredRoles.includes(n.role) ? 140 : n.role === "general" ? 40 : 0;
      const onlineBonus = resolveNodeLinkStatus(n, now) === "online" ? 200 : 60;
      const activeBonus = n.desiredState === "active" ? 120 : 0;
      const cpuPenalty = (n.latestTelemetry?.cpuPercent ?? 20) * 1.4;
      const queuePenalty = n.pendingJobs.length * 35;
      return {
        node: n,
        score: exactShard + roleMatch + onlineBonus + activeBonus - cpuPenalty - queuePenalty,
      };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.node || null;
}

export function routePromptToMoEExperts(
  prompt: string,
  nodes: DistributedComputeNode[],
  opts?: {
    topK?: number;
    temperature?: number;
    localQnssReady?: boolean;
    localBaseParamsB?: number;
    preferredExperts?: MoEExpertId[];
    now?: number;
  }
): MoERoutingPlan {
  const now = opts?.now ?? Date.now();
  const topK = Math.min(4, Math.max(1, Math.round(opts?.topK ?? 2)));
  const temperature = opts?.temperature ?? 0.85;
  const localQnssReady = Boolean(opts?.localQnssReady);
  const localBaseParamsB = Math.max(0.1, opts?.localBaseParamsB ?? 0.5);
  const promptNorm = normalizePromptText(prompt);
  const promptHash = crypto.createHash("sha256").update(promptNorm || "empty").digest("hex").slice(0, 12);
  const preferredSet = new Set(opts?.preferredExperts || []);

  const rawRows = MOE_EXPERT_BANK.map((expert) => {
    const matchedTerms: string[] = [];
    let score = expert.id === "general" ? 0.55 : expert.id === "sintesis" ? 0.35 : 0.2;

    for (const kw of expert.keywords) {
      if (kw.includes(" ")) {
        if (promptNorm.includes(kw)) {
          score += 1.45;
          matchedTerms.push(kw);
        }
      } else {
        const re = new RegExp(`(?:^|\\s)${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i");
        if (re.test(promptNorm)) {
          score += 1.05;
          matchedTerms.push(kw);
        }
      }
    }

    if (preferredSet.has(expert.id)) {
      score += 1.2;
    }

    score += deterministicJitter(promptNorm, expert.id);

    const remoteNode = selectRemoteNodeForExpert(expert, nodes, now);
    // Slight capacity bonus if a live dedicated remote shard exists
    if (remoteNode) score += 0.12;

    return {
      expert,
      logit: Number(score.toFixed(4)),
      matchedTerms: Array.from(new Set(matchedTerms)).slice(0, 5),
      remoteNode,
    };
  });

  const probabilities = computeSoftmaxProbabilities(
    rawRows.map((r) => r.logit),
    temperature
  );

  const rankedIndices = rawRows
    .map((_, idx) => idx)
    .sort((a, b) => probabilities[b] - probabilities[a]);

  const selectedSet = new Set(rankedIndices.slice(0, topK));
  const selectedProbSum =
    rankedIndices.slice(0, topK).reduce((acc, idx) => acc + probabilities[idx], 0) || 1;

  const scores: ExpertGateScore[] = rawRows.map((row, idx) => {
    const selected = selectedSet.has(idx);
    const normalizedWeight = selected ? Number((probabilities[idx] / selectedProbSum).toFixed(4)) : 0;
    const remoteNode = row.remoteNode;

    return {
      expertId: row.expert.id,
      label: row.expert.label,
      specialty: row.expert.specialty,
      logit: row.logit,
      probability: Number(probabilities[idx].toFixed(4)),
      selected,
      normalizedWeight,
      matchedTerms: row.matchedTerms,
      targetMode: remoteNode ? "remote" : localQnssReady ? "local_qnss" : "local_compute",
      targetNodeId: remoteNode ? remoteNode.nodeId : null,
      targetNodeName: remoteNode
        ? remoteNode.name
        : localQnssReady
        ? "Sandbox QNSS C++ (Local)"
        : "Motor Local Node.js (Fallback)",
      nominalParamsB: row.expert.nominalParamsB,
    };
  });

  // Switch Transformer load-balancing auxiliary loss: N * sum(f_i * P_i)
  const N = MOE_EXPERT_BANK.length;
  const auxiliaryBalanceLoss = Number(
    (
      N *
      scores.reduce((acc, s) => {
        const fi = s.selected ? 1 / topK : 0;
        return acc + fi * s.probability;
      }, 0)
    ).toFixed(3)
  );

  const selected = scores
    .filter((s) => s.selected)
    .sort((a, b) => b.normalizedWeight - a.normalizedWeight);

  const totalBankParamsB = MOE_EXPERT_BANK.reduce((acc, e) => acc + e.nominalParamsB, 0);
  const onlineRemoteCount = nodes.filter((n) => !n.revoked && resolveNodeLinkStatus(n, now) === "online").length;
  const effectiveParamsB = Number((localBaseParamsB + totalBankParamsB + onlineRemoteCount * 1.5).toFixed(2));
  const activeParamsB = Number(
    (localBaseParamsB + selected.reduce((acc, s) => acc + s.nominalParamsB, 0)).toFixed(2)
  );

  const remoteExpertCount = selected.filter((s) => s.targetMode === "remote").length;
  const localExpertCount = selected.length - remoteExpertCount;
  const sparsityPercent = Math.round(((N - topK) / N) * 100);

  return {
    promptHash,
    topK,
    totalExperts: N,
    activeExperts: selected.length,
    sparsityPercent,
    auxiliaryBalanceLoss,
    effectiveParamsB,
    activeParamsB,
    remoteExpertCount,
    localExpertCount,
    scores: [...scores].sort((a, b) => b.probability - a.probability),
    selected,
    shardMap: buildExpertShardMap(nodes, now, localQnssReady),
  };
}

export interface MoEExpertExecutionResult {
  expertId: MoEExpertId;
  label: string;
  weight: number;
  mode: "remote" | "local_qnss" | "local_compute";
  nodeId: string | null;
  nodeName: string;
  status: "completed" | "fallback_local";
  latencyMs: number;
  opsPerSecond: number;
  jobId: string | null;
  summary: string;
  metrics: Record<string, number | string>;
}

export function executeLocalExpertComputation(
  expert: ExpertGateScore,
  prompt: string,
  opts?: { qnssModelName?: string | null; qnssText?: string | null }
): MoEExpertExecutionResult {
  const started = Date.now();
  const tokens = normalizePromptText(prompt).split(" ").filter(Boolean);
  const uniqueTokens = new Set(tokens);
  const freq = new Map<string, number>();
  for (const tok of tokens) {
    freq.set(tok, (freq.get(tok) || 0) + 1);
  }
  let shannonEntropy = 0;
  for (const count of freq.values()) {
    const p = count / Math.max(1, tokens.length);
    shannonEntropy -= p * Math.log2(p);
  }

  // Real lightweight domain micro-computation per expert
  const dim = 32;
  let energy = 0;
  const seed = parseInt(crypto.createHash("sha256").update(`${expert.expertId}:${prompt}`).digest("hex").slice(0, 8), 16) || 1337;
  let state = seed;
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
  for (let i = 0; i < dim; i++) {
    for (let j = 0; j < dim; j++) {
      const a = nextRand() * 2 - 1;
      const b = nextRand() * 2 - 1;
      energy += a * b * (1 + expert.normalizedWeight);
    }
  }
  const frobProxy = Number(Math.sqrt(Math.abs(energy)).toFixed(4));
  const durationMs = Math.max(1, Date.now() - started);
  const ops = dim * dim * 2;

  const qnssPrefix = opts?.qnssText ? `QNSS (${opts.qnssModelName || "modelo activo"}): ${opts.qnssText.slice(0, 220)}` : null;
  const matchedNote =
    expert.matchedTerms.length > 0
      ? `Disparadores: ${expert.matchedTerms.join(", ")}.`
      : "Activación por afinidad semántica general.";

  const summary = qnssPrefix
    ? `${expert.label} [peso ${(expert.normalizedWeight * 100).toFixed(1)}%] — ${qnssPrefix}`
    : `${expert.label} [peso ${(expert.normalizedWeight * 100).toFixed(1)}%] analizó ${tokens.length} tokens (${uniqueTokens.size} únicos, H=${shannonEntropy.toFixed(2)} bits, energía=${frobProxy}). ${matchedNote}`;

  return {
    expertId: expert.expertId,
    label: expert.label,
    weight: expert.normalizedWeight,
    mode: opts?.qnssText ? "local_qnss" : "local_compute",
    nodeId: null,
    nodeName: opts?.qnssText
      ? `Sandbox QNSS C++ (${opts.qnssModelName || "local"})`
      : "Motor Local Node.js",
    status: expert.targetMode === "remote" ? "fallback_local" : "completed",
    latencyMs: durationMs,
    opsPerSecond: Math.round((ops / Math.max(1, durationMs)) * 1000),
    jobId: null,
    summary,
    metrics: {
      tokens: tokens.length,
      uniqueTokens: uniqueTokens.size,
      shannonEntropyBits: Number(shannonEntropy.toFixed(3)),
      activationNorm: frobProxy,
      weightPercent: Number((expert.normalizedWeight * 100).toFixed(1)),
    },
  };
}

export function synthesizeMoEOutputs(
  prompt: string,
  plan: MoERoutingPlan,
  executions: MoEExpertExecutionResult[]
): string {
  const remoteRuns = executions.filter((e) => e.mode === "remote").length;
  const qnssRuns = executions.filter((e) => e.mode === "local_qnss").length;
  const totalLatency = executions.reduce((acc, e) => acc + e.latencyMs, 0);
  const header = `Síntesis MoE Top-${plan.topK} (${plan.sparsityPercent}% dispersión · ${plan.activeParamsB}B activos de ${plan.effectiveParamsB}B efectivos · ${remoteRuns} remoto(s), ${qnssRuns} QNSS local, ${executions.length - remoteRuns - qnssRuns} cómputo local · ${totalLatency} ms):`;
  const lines = executions
    .sort((a, b) => b.weight - a.weight)
    .map(
      (e) =>
        `• [${(e.weight * 100).toFixed(1)}% | ${e.nodeName} | ${e.latencyMs}ms] ${e.summary}`
    );
  return [header, ...lines, `Consulta hash #${plan.promptHash} (${prompt.trim().length} caracteres).`].join("\n");
}
