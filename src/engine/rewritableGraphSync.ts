/**
 * Pure deterministic helpers for synchronizing the backend Rewritable Graph
 * with the live 3D background canvas. Zero DOM or Node dependencies.
 */

export interface SyncedGraphNode {
  id: string;
  label: string;
  domain: string;
  value: number;
  importance: number;
  confidence: number;
  context: string;
  usage_count: number;
  last_used: number;
  connections: string[];
  isBase?: boolean;
  isRewritten?: boolean;
  isInjected?: boolean;
}

export interface SyncedGraphEdge {
  id: string;
  source_id: string;
  target_id: string;
  weight: number;
  relationship_type: "activates" | "inhibits" | "modulates" | "contextualizes";
  strength: number;
  confidence: number;
  domain: string;
  usage_count: number;
}

export interface GraphMutationInfo {
  revision: number;
  type: "init" | "inject" | "upsert_node" | "delete_node" | "upsert_edge" | "rewrite" | "traverse" | "auto_rewrite";
  summary: string;
  timestamp: number;
  affectedNodeIds: string[];
}

export interface LayoutNode3D {
  id: string;
  label: string;
  domain: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  color: string;
  isHub: boolean;
  isReal: boolean;
  isAmbient: boolean;
  importance: number;
  confidence: number;
  usageCount: number;
}

export interface LayoutEdge3D {
  id: string;
  from: string;
  to: string;
  color: string;
  width: number;
  relationshipType: string;
  isReal: boolean;
}

export const DOMAIN_COLORS: Record<string, string> = {
  tecnologia: "#38bdf8",
  cognitiva: "#c084fc",
  medicina: "#4ade80",
  redes: "#f97316",
  distribuido: "#f43f5e",
  general: "#facc15",
  base_cognitiva: "#22d3ee",
  ciencia: "#2dd4bf",
};

const FALLBACK_COLORS = [
  "#38bdf8",
  "#4ade80",
  "#f97316",
  "#c084fc",
  "#facc15",
  "#f43f5e",
  "#2dd4bf",
  "#818cf8",
];

export const EDGE_TYPE_COLORS: Record<string, string> = {
  activates: "#38bdf8",
  inhibits: "#f43f5e",
  modulates: "#c084fc",
  contextualizes: "#4ade80",
};

export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededUnit(seed: number, salt: number): number {
  const x = Math.sin(seed * 0.0001 + salt * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export function getDomainColor(domain: string): string {
  const key = (domain || "general").trim().toLowerCase();
  if (DOMAIN_COLORS[key]) return DOMAIN_COLORS[key];
  const idx = hashString(key) % FALLBACK_COLORS.length;
  return FALLBACK_COLORS[idx];
}

export function getEdgeColor(relationshipType: string): string {
  return EDGE_TYPE_COLORS[relationshipType] || "rgba(148, 163, 184, 0.35)";
}

export function sanitizeNodeInput(raw: unknown): {
  id: string;
  concept: string;
  domain: string;
  context: string;
  importance: number;
  confidence: number;
  value: number;
} | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const concept = typeof obj.concept === "string" ? obj.concept.trim().slice(0, 80) : "";
  const context = typeof obj.context === "string" ? obj.context.trim().slice(0, 600) : "";
  const rawId = typeof obj.id === "string" ? obj.id.trim() : "";
  const cleanId = rawId
    ? rawId.replace(/[^a-zA-Z0-9_\-áéíóúÁÉÍÓÚñÑ]/g, "_").slice(0, 80)
    : concept
    ? `node_${concept.toLowerCase().replace(/[^a-z0-9áéíóúñ]+/g, "_").slice(0, 36)}_${(hashString(concept) % 9000) + 1000}`
    : "";

  if (!cleanId || (!concept && !context)) return null;

  const domain = (typeof obj.domain === "string" && obj.domain.trim() ? obj.domain.trim() : "general")
    .replace(/[^a-zA-Z0-9_\-áéíóúÁÉÍÓÚñÑ ]/g, "")
    .slice(0, 40)
    .toLowerCase();

  const clamp01 = (v: unknown, fallback: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(1, Math.max(0.05, Number(n.toFixed(3))));
  };

  return {
    id: cleanId,
    concept: concept || cleanId.slice(0, 32),
    domain: domain || "general",
    context: context || concept || "Nodo del grafo reescribible",
    importance: clamp01(obj.importance, 0.75),
    confidence: clamp01(obj.confidence, 0.85),
    value: clamp01(obj.value, 0.7),
  };
}

export function sanitizeEdgeInput(raw: unknown): {
  id: string;
  source_id: string;
  target_id: string;
  relationship_type: "activates" | "inhibits" | "modulates" | "contextualizes";
  weight: number;
  strength: number;
  confidence: number;
  domain: string;
} | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const src = String(obj.source_id || obj.from || obj.source || "").trim().slice(0, 80);
  const dst = String(obj.target_id || obj.to || obj.target || "").trim().slice(0, 80);
  if (!src || !dst || src === dst) return null;

  const relRaw = String(obj.relationship_type || "activates").trim().toLowerCase();
  const relationship_type: "activates" | "inhibits" | "modulates" | "contextualizes" =
    relRaw === "inhibits" || relRaw === "modulates" || relRaw === "contextualizes"
      ? relRaw
      : "activates";

  const weightNum = Number(obj.weight);
  const weight = Number.isFinite(weightNum) ? Math.max(-1, Math.min(1, Number(weightNum.toFixed(3)))) : 0.6;
  const strengthNum = Number(obj.strength);
  const strength = Number.isFinite(strengthNum) ? Math.max(0.05, Math.min(1, Number(strengthNum.toFixed(3)))) : 0.7;
  const confNum = Number(obj.confidence);
  const confidence = Number.isFinite(confNum) ? Math.max(0.05, Math.min(1, Number(confNum.toFixed(3)))) : 0.85;
  const domain = String(obj.domain || "general").trim().slice(0, 40).toLowerCase() || "general";
  const id = String(obj.id || `edge_${src}_${dst}`).trim().slice(0, 120);

  return { id, source_id: src, target_id: dst, relationship_type, weight, strength, confidence, domain };
}

/**
 * Computes a deterministic 3D topology from real backend graph nodes & edges.
 * Domains form spherical cluster centers; real nodes orbit their domain hub.
 * Optionally pads sparse graphs with faint ambient nodes (never counted as real nodes).
 */
export function build3DGraphLayout(
  realNodes: SyncedGraphNode[],
  realEdges: SyncedGraphEdge[],
  options?: { ambientMinTotal?: number }
): {
  nodes: LayoutNode3D[];
  edges: LayoutEdge3D[];
  domainCenters: Array<{ domain: string; color: string; x: number; y: number; z: number; count: number }>;
  realNodeCount: number;
  ambientNodeCount: number;
} {
  const domainSet = Array.from(
    new Set(realNodes.map((n) => (n.domain || "general").toLowerCase()))
  ).sort();
  const activeDomains =
    domainSet.length > 0
      ? domainSet
      : ["tecnologia", "cognitiva", "medicina", "redes", "distribuido", "general"];

  const centerMap = new Map<
    string,
    { domain: string; color: string; x: number; y: number; z: number; count: number }
  >();
  activeDomains.forEach((domain, idx) => {
    const angle = (idx / Math.max(1, activeDomains.length)) * Math.PI * 2;
    const h = hashString(domain);
    const radius = 210 + seededUnit(h, 1) * 70;
    const yOffset = (seededUnit(h, 2) - 0.5) * 140;
    centerMap.set(domain, {
      domain,
      color: getDomainColor(domain),
      x: Math.cos(angle) * radius,
      y: yOffset,
      z: Math.sin(angle) * radius,
      count: 0,
    });
  });

  const nodes: LayoutNode3D[] = [];
  const nodeIdSet = new Set<string>();

  for (const n of realNodes) {
    const dKey = (n.domain || "general").toLowerCase();
    const center = centerMap.get(dKey) || {
      domain: dKey,
      color: getDomainColor(dKey),
      x: 0,
      y: 0,
      z: 0,
      count: 0,
    };
    center.count += 1;
    centerMap.set(dKey, center);

    const h = hashString(n.id);
    const dist = 42 + seededUnit(h, 3) * 95;
    const theta = seededUnit(h, 4) * Math.PI * 2;
    const phi = Math.acos(2 * seededUnit(h, 5) - 1);

    const isHub = n.importance >= 0.8 || n.connections.length >= 4 || Boolean(n.isRewritten);
    nodes.push({
      id: n.id,
      label: n.label || n.id,
      domain: dKey,
      x: Number((center.x + dist * Math.sin(phi) * Math.cos(theta)).toFixed(2)),
      y: Number((center.y + dist * Math.sin(phi) * Math.sin(theta)).toFixed(2)),
      z: Number((center.z + dist * Math.cos(phi)).toFixed(2)),
      radius: Number((isHub ? 4.4 + n.importance * 1.8 : 2.6 + n.importance * 1.6).toFixed(2)),
      color: center.color,
      isHub,
      isReal: true,
      isAmbient: false,
      importance: n.importance,
      confidence: n.confidence,
      usageCount: n.usage_count,
    });
    nodeIdSet.add(n.id);
  }

  const edges: LayoutEdge3D[] = [];
  for (const e of realEdges) {
    if (!nodeIdSet.has(e.source_id) || !nodeIdSet.has(e.target_id)) continue;
    edges.push({
      id: e.id,
      from: e.source_id,
      to: e.target_id,
      color: getEdgeColor(e.relationship_type),
      width: Number((0.9 + Math.max(0.2, e.strength) * 1.4).toFixed(2)),
      relationshipType: e.relationship_type,
      isReal: true,
    });
  }

  const targetMin = options?.ambientMinTotal ?? 120;
  let ambientNodeCount = 0;
  if (nodes.length < targetMin) {
    const needed = targetMin - nodes.length;
    const centers = Array.from(centerMap.values());
    const realIds = realNodes.map((n) => n.id);
    for (let i = 0; i < needed; i++) {
      const c = centers[i % centers.length];
      const h = hashString(`ambient_${c.domain}_${i}`);
      const dist = 120 + seededUnit(h, 7) * 165;
      const theta = seededUnit(h, 8) * Math.PI * 2;
      const phi = Math.acos(2 * seededUnit(h, 9) - 1);
      const id = `__ambient_${i}`;
      nodes.push({
        id,
        label: "",
        domain: c.domain,
        x: Number((c.x + dist * Math.sin(phi) * Math.cos(theta)).toFixed(2)),
        y: Number((c.y + dist * Math.sin(phi) * Math.sin(theta)).toFixed(2)),
        z: Number((c.z + dist * Math.cos(phi)).toFixed(2)),
        radius: 1.0 + seededUnit(h, 10) * 0.9,
        color: c.color,
        isHub: false,
        isReal: false,
        isAmbient: true,
        importance: 0.2,
        confidence: 0.2,
        usageCount: 0,
      });
      if (realIds.length > 0 && i % 3 === 0) {
        const anchor = realIds[i % realIds.length];
        edges.push({
          id: `__amb_edge_${i}`,
          from: anchor,
          to: id,
          color: "rgba(148, 163, 184, 0.22)",
          width: 0.55,
          relationshipType: "ambient",
          isReal: false,
        });
      }
      ambientNodeCount++;
    }
  }

  return {
    nodes,
    edges,
    domainCenters: Array.from(centerMap.values()),
    realNodeCount: realNodes.length,
    ambientNodeCount,
  };
}
