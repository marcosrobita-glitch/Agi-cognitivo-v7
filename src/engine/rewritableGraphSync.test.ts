import test from "node:test";
import assert from "node:assert/strict";
import {
  build3DGraphLayout,
  getDomainColor,
  getEdgeColor,
  sanitizeEdgeInput,
  sanitizeNodeInput,
  type SyncedGraphEdge,
  type SyncedGraphNode,
} from "./rewritableGraphSync";

test("sanitizeNodeInput validates and clamps fields cleanly", () => {
  assert.equal(sanitizeNodeInput(null), null);
  assert.equal(sanitizeNodeInput({}), null);

  const node = sanitizeNodeInput({
    concept: "  Razonamiento Causal  ",
    domain: "Cognitiva",
    context: "Regla de prueba",
    importance: 1.8,
    confidence: -0.2,
  });
  assert.ok(node);
  assert.equal(node.concept, "Razonamiento Causal");
  assert.equal(node.domain, "cognitiva");
  assert.equal(node.importance, 1);
  assert.equal(node.confidence, 0.05);
  assert.ok(node.id.startsWith("node_"));
});

test("sanitizeEdgeInput rejects self-loops and defaults unknown types", () => {
  assert.equal(sanitizeEdgeInput({ source_id: "a", target_id: "a" }), null);
  assert.equal(sanitizeEdgeInput({ source_id: "a" }), null);

  const edge = sanitizeEdgeInput({
    source_id: "node_a",
    target_id: "node_b",
    relationship_type: "weird_type",
    weight: 4,
    strength: 0.9,
  });
  assert.ok(edge);
  assert.equal(edge.relationship_type, "activates");
  assert.equal(edge.weight, 1);
  assert.equal(edge.strength, 0.9);
});

test("build3DGraphLayout produces deterministic coordinates and valid edges", () => {
  const realNodes: SyncedGraphNode[] = [
    {
      id: "node_alpha",
      label: "Alpha",
      domain: "tecnologia",
      value: 0.8,
      importance: 0.9,
      confidence: 0.9,
      context: "ctx",
      usage_count: 2,
      last_used: 1,
      connections: ["node_beta"],
      isRewritten: true,
    },
    {
      id: "node_beta",
      label: "Beta",
      domain: "cognitiva",
      value: 0.6,
      importance: 0.6,
      confidence: 0.8,
      context: "ctx",
      usage_count: 1,
      last_used: 1,
      connections: ["node_alpha"],
    },
  ];
  const realEdges: SyncedGraphEdge[] = [
    {
      id: "edge_ab",
      source_id: "node_alpha",
      target_id: "node_beta",
      weight: 0.7,
      relationship_type: "modulates",
      strength: 0.8,
      confidence: 0.9,
      domain: "general",
      usage_count: 1,
    },
    {
      id: "edge_dangling",
      source_id: "node_alpha",
      target_id: "missing_node",
      weight: 0.5,
      relationship_type: "activates",
      strength: 0.5,
      confidence: 0.5,
      domain: "general",
      usage_count: 0,
    },
  ];

  const a = build3DGraphLayout(realNodes, realEdges, { ambientMinTotal: 20 });
  const b = build3DGraphLayout(realNodes, realEdges, { ambientMinTotal: 20 });

  assert.deepEqual(a.nodes, b.nodes);
  assert.equal(a.realNodeCount, 2);
  assert.equal(a.ambientNodeCount, 18);
  assert.equal(a.edges.some((e) => e.id === "edge_ab"), true);
  assert.equal(a.edges.some((e) => e.id === "edge_dangling"), false);
  assert.equal(a.nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.z)), true);
});

test("domain and edge colors return deterministic hex/rgba values", () => {
  assert.equal(getDomainColor("tecnologia"), "#38bdf8");
  assert.equal(getDomainColor("dominio_custom"), getDomainColor("dominio_custom"));
  assert.equal(getEdgeColor("modulates"), "#c084fc");
});
