import fs from "fs";
import path from "path";
import type { Express } from "express";
import { rewritableGraphManager, type WeightEdge, type WeightNode } from "../engine/rewritableGraph";
import {
  sanitizeEdgeInput,
  sanitizeNodeInput,
  type GraphMutationInfo,
  type SyncedGraphEdge,
  type SyncedGraphNode,
} from "../engine/rewritableGraphSync";

interface PersistedGraphState {
  revision: number;
  lastMutation: GraphMutationInfo;
  nodes: WeightNode[];
  edges: WeightEdge[];
  rewriteHistory: typeof rewritableGraphManager.rewriteHistory;
}

const DATA_FILE = path.join(process.cwd(), "data", "rewritable_graph.json");

let revision = 1;
let lastMutation: GraphMutationInfo = {
  revision: 1,
  type: "init",
  summary: "Topología base inicializada en backend",
  timestamp: Date.now(),
  affectedNodeIds: [],
};

function serializeNode(node: WeightNode): SyncedGraphNode {
  return {
    id: node.id,
    label: String(node.metadata?.concept || node.id).slice(0, 48),
    domain: node.domain || "general",
    value: node.value,
    importance: node.importance,
    confidence: node.confidence,
    context: node.context || "",
    usage_count: node.usage_count || 0,
    last_used: node.last_used || Date.now(),
    connections: Array.isArray(node.connections) ? node.connections : [],
    isBase: Boolean(node.metadata?.base),
    isRewritten: Boolean(node.metadata?.rewritten),
    isInjected: Boolean(node.metadata?.injected),
  };
}

function serializeEdge(edge: WeightEdge): SyncedGraphEdge {
  return {
    id: edge.id,
    source_id: edge.source_id,
    target_id: edge.target_id,
    weight: edge.weight,
    relationship_type: edge.relationship_type,
    strength: edge.strength,
    confidence: edge.confidence,
    domain: edge.domain || "general",
    usage_count: edge.usage_count || 0,
  };
}

function ensureDataDir() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function persistGraphState() {
  try {
    ensureDataDir();
    const payload: PersistedGraphState = {
      revision,
      lastMutation,
      nodes: Array.from(rewritableGraphManager.weightNodes.values()),
      edges: Array.from(rewritableGraphManager.weightEdges.values()),
      rewriteHistory: rewritableGraphManager.rewriteHistory.slice(-40),
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), "utf-8");
  } catch (err) {
    console.warn("[RewritableGraphRoute] Error persistiendo grafo:", err);
  }
}

function loadGraphState() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      persistGraphState();
      return;
    }
    const raw = fs.readFileSync(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<PersistedGraphState>;
    if (!Array.isArray(parsed.nodes) || parsed.nodes.length === 0) return;

    rewritableGraphManager.weightNodes.clear();
    rewritableGraphManager.weightEdges.clear();
    rewritableGraphManager.domainIndex.clear();
    rewritableGraphManager.contextIndex.clear();

    for (const node of parsed.nodes) {
      if (node && typeof node.id === "string") {
        rewritableGraphManager.addWeightNode({
          ...node,
          connections: Array.isArray(node.connections) ? node.connections : [],
          metadata: node.metadata || {},
        });
      }
    }

    if (Array.isArray(parsed.edges)) {
      for (const edge of parsed.edges) {
        if (
          edge &&
          typeof edge.source_id === "string" &&
          typeof edge.target_id === "string" &&
          rewritableGraphManager.weightNodes.has(edge.source_id) &&
          rewritableGraphManager.weightNodes.has(edge.target_id)
        ) {
          rewritableGraphManager.addWeightEdge(edge);
        }
      }
    }

    if (Array.isArray(parsed.rewriteHistory)) {
      rewritableGraphManager.rewriteHistory = parsed.rewriteHistory;
    }
    if (typeof parsed.revision === "number" && parsed.revision > 0) {
      revision = parsed.revision;
    }
    if (parsed.lastMutation && typeof parsed.lastMutation.summary === "string") {
      lastMutation = parsed.lastMutation;
    }
  } catch (err) {
    console.warn("[RewritableGraphRoute] Error cargando grafo persistido:", err);
  }
}

export function recordGraphMutation(
  type: GraphMutationInfo["type"],
  summary: string,
  affectedNodeIds: string[] = []
): GraphMutationInfo {
  revision += 1;
  lastMutation = {
    revision,
    type,
    summary,
    timestamp: Date.now(),
    affectedNodeIds: affectedNodeIds.slice(0, 32),
  };
  persistGraphState();
  return lastMutation;
}

export function registerRewritableGraphRoutes(app: Express) {
  loadGraphState();

  app.get("/api/graph/state", (_req, res) => {
    const stats = rewritableGraphManager.getStats();
    res.json({
      success: true,
      revision,
      lastMutation,
      stats: {
        total_weight_nodes: stats.total_weight_nodes,
        total_weight_edges: stats.total_weight_edges,
        total_transformers: stats.total_transformers,
        rewrites_count: stats.rewrites_count,
        density: stats.density,
        domains: stats.domains,
      },
    });
  });

  app.get("/api/graph/topology", (req, res) => {
    const limitRaw = Number(req.query.limit);
    const limit = Number.isFinite(limitRaw) ? Math.min(500, Math.max(20, limitRaw)) : 350;

    const allNodes = Array.from(rewritableGraphManager.weightNodes.values())
      .sort((a, b) => (b.importance || 0) - (a.importance || 0) || (b.last_used || 0) - (a.last_used || 0))
      .slice(0, limit);

    const includedIds = new Set(allNodes.map((n) => n.id));
    const edges = Array.from(rewritableGraphManager.weightEdges.values())
      .filter((e) => includedIds.has(e.source_id) && includedIds.has(e.target_id))
      .slice(0, limit * 3)
      .map(serializeEdge);

    const stats = rewritableGraphManager.getStats();

    res.json({
      success: true,
      revision,
      lastMutation,
      stats: {
        total_weight_nodes: stats.total_weight_nodes,
        total_weight_edges: stats.total_weight_edges,
        total_transformers: stats.total_transformers,
        rewrites_count: stats.rewrites_count,
        density: stats.density,
        domains: stats.domains,
      },
      nodes: allNodes.map(serializeNode),
      edges,
      rewriteHistory: rewritableGraphManager.rewriteHistory.slice(-15).reverse(),
    });
  });

  app.post("/api/graph/node/upsert", (req, res) => {
    const clean = sanitizeNodeInput(req.body);
    if (!clean) {
      return res.status(400).json({
        success: false,
        error: "Se requiere 'concept' o 'context' válido para crear o reescribir el nodo.",
      });
    }

    const existing = rewritableGraphManager.weightNodes.get(clean.id);
    const node: WeightNode = {
      id: clean.id,
      value: clean.value,
      domain: clean.domain,
      importance: clean.importance,
      confidence: clean.confidence,
      context: clean.context,
      usage_count: (existing?.usage_count || 0) + 1,
      last_used: Date.now(),
      connections: existing?.connections ? [...existing.connections] : [],
      metadata: {
        ...(existing?.metadata || {}),
        concept: clean.concept,
        rewritten: true,
        updatedAt: Date.now(),
      },
    };
    rewritableGraphManager.addWeightNode(node);

    const affected = [node.id];
    const connectTo = typeof req.body?.connectTo === "string" ? req.body.connectTo.trim() : "";
    if (connectTo && connectTo !== node.id && rewritableGraphManager.weightNodes.has(connectTo)) {
      const edgeInput = sanitizeEdgeInput({
        source_id: node.id,
        target_id: connectTo,
        relationship_type: req.body?.relationship_type || "activates",
        strength: 0.78,
        confidence: clean.confidence,
        weight: 0.7,
        domain: clean.domain,
      });
      if (edgeInput) {
        rewritableGraphManager.addWeightEdge({
          ...edgeInput,
          usage_count: 1,
          last_used: Date.now(),
        });
        affected.push(connectTo);
      }
    }

    const mutation = recordGraphMutation(
      "upsert_node",
      existing ? `Nodo reescrito: ${clean.concept}` : `Nodo añadido: ${clean.concept}`,
      affected
    );

    res.json({
      success: true,
      revision: mutation.revision,
      lastMutation: mutation,
      node: serializeNode(node),
    });
  });

  app.delete("/api/graph/node/:id", (req, res) => {
    const id = String(req.params.id || "").trim();
    if (!id || !rewritableGraphManager.weightNodes.has(id)) {
      return res.status(404).json({ success: false, error: "Nodo no encontrado en el grafo." });
    }

    const removed = rewritableGraphManager.weightNodes.get(id)!;
    rewritableGraphManager.weightNodes.delete(id);

    for (const [edgeId, edge] of rewritableGraphManager.weightEdges.entries()) {
      if (edge.source_id === id || edge.target_id === id) {
        rewritableGraphManager.weightEdges.delete(edgeId);
      }
    }

    for (const n of rewritableGraphManager.weightNodes.values()) {
      if (Array.isArray(n.connections) && n.connections.includes(id)) {
        n.connections = n.connections.filter((cid) => cid !== id);
      }
    }

    const domainList = rewritableGraphManager.domainIndex.get(removed.domain);
    if (domainList) {
      rewritableGraphManager.domainIndex.set(
        removed.domain,
        domainList.filter((nid) => nid !== id)
      );
    }

    const mutation = recordGraphMutation(
      "delete_node",
      `Nodo eliminado: ${removed.metadata?.concept || id}`,
      [id]
    );

    res.json({ success: true, revision: mutation.revision, lastMutation: mutation, deletedId: id });
  });

  app.post("/api/graph/edge/upsert", (req, res) => {
    const clean = sanitizeEdgeInput(req.body);
    if (!clean) {
      return res.status(400).json({
        success: false,
        error: "Se requieren 'source_id' y 'target_id' distintos y válidos.",
      });
    }

    if (
      !rewritableGraphManager.weightNodes.has(clean.source_id) ||
      !rewritableGraphManager.weightNodes.has(clean.target_id)
    ) {
      return res.status(404).json({
        success: false,
        error: "Uno o ambos nodos de la arista no existen en el grafo.",
      });
    }

    const edge: WeightEdge = {
      ...clean,
      usage_count: 1,
      last_used: Date.now(),
    };
    rewritableGraphManager.addWeightEdge(edge);

    const mutation = recordGraphMutation(
      "upsert_edge",
      `Enlace ${clean.relationship_type}: ${clean.source_id} -> ${clean.target_id}`,
      [clean.source_id, clean.target_id]
    );

    res.json({
      success: true,
      revision: mutation.revision,
      lastMutation: mutation,
      edge: serializeEdge(edge),
    });
  });

  app.post("/api/graph/auto-rewrite", (_req, res) => {
    rewritableGraphManager.autoImproveGraphs();
    const affected = Array.from(rewritableGraphManager.weightNodes.keys()).slice(0, 16);
    const mutation = recordGraphMutation(
      "auto_rewrite",
      `Auto-reescritura aplicada (${rewritableGraphManager.weightNodes.size} nodos, ${rewritableGraphManager.weightEdges.size} aristas)`,
      affected
    );
    res.json({
      success: true,
      revision: mutation.revision,
      lastMutation: mutation,
      stats: rewritableGraphManager.getStats(),
    });
  });
}
