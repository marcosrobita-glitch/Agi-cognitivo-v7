// Rewritable Graph & Distilled Transformer Engine - Cognitive AGI v7.0

export interface WeightNode {
  id: string;
  value: number;
  domain: string;
  importance: number; // 0-1
  confidence: number; // 0-1
  context: string;
  usage_count: number;
  last_used: number;
  connections: string[]; // IDs of connected weight nodes
  metadata: Record<string, any>;
  immutable_hash?: string;
}

export interface WeightEdge {
  id: string;
  source_id: string;
  target_id: string;
  weight: number;
  relationship_type: "activates" | "inhibits" | "modulates" | "contextualizes";
  strength: number; // 0-1
  confidence: number; // 0-1
  domain: string;
  usage_count: number;
  last_used: number;
  metadata?: Record<string, any>;
}

export interface DistilledTransformer {
  id: string;
  name: string;
  domain: string;
  specialization: string;
  weight_nodes: string[]; // Node IDs
  edges: string[]; // Edge IDs
  entry_vectors: number[][];
  output_vectors: number[][];
  confidence: number;
  version: number;
  timestamp: number;
  ipfs_hash?: string;
  parent_transformer?: string;
  usage_count: number;
}

export interface GraphRewriteHistoryItem {
  transformer_id: string;
  transformer_name: string;
  timestamp: number;
  nodes_updated: number;
  version: number;
}

export class RewritableGraphManager {
  weightNodes: Map<string, WeightNode> = new Map();
  weightEdges: Map<string, WeightEdge> = new Map();
  distilledTransformers: Map<string, DistilledTransformer> = new Map();

  domainIndex: Map<string, string[]> = new Map();
  contextIndex: Map<string, string[]> = new Map();
  rewriteHistory: GraphRewriteHistoryItem[] = [];

  constructor() {
    this.initBaseNodesAndEdges();
  }

  private initBaseNodesAndEdges() {
    const baseConcepts = [
      { concept: "código", importance: 0.8, domain: "tecnologia", val: 0.75 },
      { concept: "lógica", importance: 0.7, domain: "tecnologia", val: 0.65 },
      { concept: "optimización", importance: 0.6, domain: "tecnologia", val: 0.55 },
      { concept: "memoria", importance: 0.9, domain: "cognitiva", val: 0.85 },
      { concept: "aprendizaje", importance: 0.85, domain: "cognitiva", val: 0.80 },
      { concept: "inferencia", importance: 0.75, domain: "cognitiva", val: 0.70 },
      { concept: "diagnóstico", importance: 0.8, domain: "medicina", val: 0.72 },
      { concept: "tratamiento", importance: 0.7, domain: "medicina", val: 0.68 },
      { concept: "emergencia", importance: 0.9, domain: "medicina", val: 0.88 },
      { concept: "distribución", importance: 0.6, domain: "redes", val: 0.50 },
      { concept: "inmutabilidad", importance: 0.85, domain: "distribuido", val: 0.82 }
    ];

    baseConcepts.forEach(({ concept, importance, domain, val }) => {
      const id = `node_${concept}_${Math.floor(Math.random() * 9000 + 1000)}`;
      const node: WeightNode = {
        id,
        value: val,
        domain,
        importance,
        confidence: 0.85,
        context: `base_${domain}`,
        usage_count: 1,
        last_used: Date.now(),
        connections: [],
        metadata: { concept, base: true }
      };
      this.addWeightNode(node);
    });

    // Connect edges
    const nodeIds = Array.from(this.weightNodes.keys());
    for (let i = 0; i < nodeIds.length; i++) {
      for (let j = i + 1; j < nodeIds.length; j++) {
        if (Math.random() < 0.35) {
          const rels: ("activates" | "inhibits" | "modulates" | "contextualizes")[] = ["activates", "modulates", "contextualizes"];
          const rel = rels[Math.floor(Math.random() * rels.length)];
          this.addWeightEdge({
            id: `edge_${nodeIds[i]}_${nodeIds[j]}`,
            source_id: nodeIds[i],
            target_id: nodeIds[j],
            weight: (Math.random() - 0.3) * 0.8,
            relationship_type: rel,
            strength: 0.5 + Math.random() * 0.4,
            confidence: 0.75 + Math.random() * 0.2,
            domain: "general",
            usage_count: 0,
            last_used: Date.now()
          });
        }
      }
    }

    // Base Distilled Transformer Grade
    this.createDistilledTransformer("Base_Cognitiva_v7", "general", "base", [
      [0.8, 0.2, 0.1, 0.0],
      [0.2, 0.7, 0.1, 0.0]
    ], [
      [0.7, 0.3, 0.2, 0.1],
      [0.3, 0.6, 0.2, 0.1]
    ], 15);
  }

  public addWeightNode(node: WeightNode): string {
    this.weightNodes.set(node.id, node);
    
    if (!this.domainIndex.has(node.domain)) {
      this.domainIndex.set(node.domain, []);
    }
    this.domainIndex.get(node.domain)!.push(node.id);

    if (!this.contextIndex.has(node.context)) {
      this.contextIndex.set(node.context, []);
    }
    this.contextIndex.get(node.context)!.push(node.id);

    return node.id;
  }

  public addWeightEdge(edge: WeightEdge): string {
    this.weightEdges.set(edge.id, edge);

    const source = this.weightNodes.get(edge.source_id);
    const target = this.weightNodes.get(edge.target_id);

    if (source && !source.connections.includes(edge.target_id)) {
      source.connections.push(edge.target_id);
    }
    if (target && !target.connections.includes(edge.source_id)) {
      target.connections.push(edge.source_id);
    }

    return edge.id;
  }

  public createDistilledTransformer(
    name: string,
    domain: string,
    specialization: string,
    entry_vectors: number[][],
    output_vectors: number[][],
    num_nodes: number = 20
  ): DistilledTransformer {
    const relevantNodeIds = this.selectRelevantNodes(domain, num_nodes);
    const edgeIds: string[] = [];

    Array.from(this.weightEdges.entries()).forEach(([id, edge]) => {
      if (relevantNodeIds.includes(edge.source_id) && relevantNodeIds.includes(edge.target_id)) {
        edgeIds.push(id);
      }
    });

    const confidence = this.calculateTransformerConfidence(relevantNodeIds, edgeIds);

    const transformer: DistilledTransformer = {
      id: `dt_${Date.now()}_${Math.floor(Math.random() * 9000 + 1000)}`,
      name,
      domain,
      specialization,
      weight_nodes: relevantNodeIds,
      edges: edgeIds,
      entry_vectors,
      output_vectors,
      confidence,
      version: 1,
      timestamp: Date.now(),
      usage_count: 0
    };

    this.distilledTransformers.set(transformer.id, transformer);
    return transformer;
  }

  private selectRelevantNodes(domain: string, num_nodes: number): string[] {
    const domainNodes = this.domainIndex.get(domain) || [];
    const result = [...domainNodes];

    if (result.length < num_nodes) {
      const allSorted = Array.from(this.weightNodes.values())
        .sort((a, b) => b.importance - a.importance)
        .map((n) => n.id);

      for (const id of allSorted) {
        if (!result.includes(id)) {
          result.push(id);
          if (result.length >= num_nodes) break;
        }
      }
    }

    return result.slice(0, num_nodes);
  }

  private calculateTransformerConfidence(nodeIds: string[], edgeIds: string[]): number {
    if (nodeIds.length === 0) return 0.5;
    let nodeSum = 0;
    nodeIds.forEach((id) => {
      const node = this.weightNodes.get(id);
      if (node) nodeSum += node.confidence;
    });
    return Math.min(0.99, nodeSum / nodeIds.length);
  }

  public rewriteGraph(transformerId: string, newWeights: Record<string, number>): boolean {
    const transformer = this.distilledTransformers.get(transformerId);
    if (!transformer) return false;

    let updatedCount = 0;
    Object.entries(newWeights).forEach(([nodeId, val]) => {
      const node = this.weightNodes.get(nodeId);
      if (node) {
        node.value = val;
        node.usage_count++;
        node.last_used = Date.now();
        updatedCount++;
      }
    });

    transformer.version++;
    transformer.usage_count++;

    this.rewriteHistory.push({
      transformer_id: transformer.id,
      transformer_name: transformer.name,
      timestamp: Date.now(),
      nodes_updated: updatedCount,
      version: transformer.version
    });

    return true;
  }

  public autoImproveGraphs() {
    // 1. Consolidate only genuine duplicate concept nodes in the same domain (preserve distinct factual nodes!)
    const nodes = Array.from(this.weightNodes.values());
    for (let i = 0; i < nodes.length; i++) {
      const nodeA = nodes[i];
      if (!this.weightNodes.has(nodeA.id)) continue;
      for (let j = i + 1; j < nodes.length; j++) {
        const nodeB = nodes[j];
        if (!this.weightNodes.has(nodeB.id)) continue;
        const conceptA = String(nodeA.metadata?.concept || "").trim().toLowerCase();
        const conceptB = String(nodeB.metadata?.concept || "").trim().toLowerCase();
        const isSameConcept = conceptA.length > 0 && conceptA === conceptB;
        if (
          nodeA.domain === nodeB.domain &&
          isSameConcept &&
          Math.abs(nodeA.importance - nodeB.importance) < 0.08
        ) {
          nodeA.value = (nodeA.value + nodeB.value) / 2;
          nodeA.confidence = Math.min(1.0, nodeA.confidence * 1.03);
          nodeA.usage_count += nodeB.usage_count;
          if (!nodeA.metadata?.sourceUrl && nodeB.metadata?.sourceUrl) {
            nodeA.metadata = { ...nodeA.metadata, sourceUrl: nodeB.metadata.sourceUrl };
          }
          this.weightNodes.delete(nodeB.id);
        }
      }
    }

    // 2. Create auto-distilled transformer if enough nodes
    if (this.weightNodes.size > 15 && this.distilledTransformers.size < 25) {
      const topNodes = Array.from(this.weightNodes.values())
        .sort((a, b) => b.importance - a.importance)
        .slice(0, 10);

      const entry_vectors = topNodes.map((n) => [n.value, n.importance, n.confidence, 0.5]);
      const output_vectors = topNodes.map((n) => [0.5, 0.5, n.importance, n.confidence]);

      this.createDistilledTransformer(
        `Auto_Transformer_${Date.now()}`,
        "autogenerado",
        "auto",
        entry_vectors,
        output_vectors,
        topNodes.length
      );
    }
  }

  /**
   * Recorre causalmente el subgrafo más relevante para una consulta de inferencia,
   * preservando evidencia factual real, cadenas causales y pasos pragmáticos alternativos
   * para evitar degradación o pérdida de contexto en el LLM.
   */
  public traverseCausalSubgraph(
    query: string,
    options?: {
      maxNodes?: number;
      maxHops?: number;
      domain?: string;
      maxChars?: number;
    }
  ): {
    query: string;
    matchedTokens: string[];
    seedNodes: WeightNode[];
    traversedNodes: WeightNode[];
    traversedEdges: WeightEdge[];
    causalChains: string[];
    pragmaticPaths: string[];
    factualNodeCount: number;
    agentBriefing: string;
  } {
    const maxNodes = options?.maxNodes ?? 10;
    const maxHops = options?.maxHops ?? 2;
    const maxChars = options?.maxChars ?? 6500;

    const stopWords = new Set([
      "que", "como", "para", "sobre", "con", "los", "las", "una", "uno", "del", "por",
      "this", "that", "with", "from", "about", "what", "how", "the", "and", "for",
      "explica", "analiza", "diseña", "genera", "cual", "cuales", "donde", "entre"
    ]);

    const tokens = query
      .toLowerCase()
      .replace(/[^\p{L}\p{N}_-]+/gu, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !stopWords.has(t));

    const uniqueTokens = Array.from(new Set(tokens)).slice(0, 12);

    // 1. Score all nodes by semantic overlap + factual richness + weight/importance
    const scoredNodes: Array<{ node: WeightNode; score: number; overlap: number }> = [];
    for (const node of this.weightNodes.values()) {
      const concept = String(node.metadata?.concept || "").toLowerCase();
      const topic = String(node.metadata?.topic || "").toLowerCase();
      const ctx = String(node.context || "").toLowerCase();
      const facts = Array.isArray(node.metadata?.facts)
        ? node.metadata.facts.join(" ").toLowerCase()
        : "";
      const haystack = `${concept} ${topic} ${ctx} ${facts} ${node.domain.toLowerCase()}`;

      let overlap = 0;
      for (const tok of uniqueTokens) {
        if (concept.includes(tok)) overlap += 3.0;
        else if (topic.includes(tok)) overlap += 2.0;
        else if (haystack.includes(tok)) overlap += 1.2;
      }

      if (options?.domain && node.domain.toLowerCase() === options.domain.toLowerCase()) {
        overlap += 0.6;
      }

      const isFactual = Boolean(node.metadata?.injected_massive || node.metadata?.real_source || node.metadata?.sourceUrl);
      const factualBonus = isFactual ? 1.5 : 0;
      const baseScore =
        overlap * 2.2 +
        factualBonus +
        node.importance * 0.8 +
        node.confidence * 0.6 +
        Math.min(0.6, Math.log1p(node.usage_count) * 0.15);

      if (overlap > 0 || scoredNodes.length < maxNodes) {
        scoredNodes.push({ node, score: baseScore, overlap });
      }
    }

    scoredNodes.sort((a, b) => b.overlap - a.overlap || b.score - a.score);
    const strongSeeds = scoredNodes.filter((s) => s.overlap > 0).slice(0, 4).map((s) => s.node);
    const seedNodes =
      strongSeeds.length > 0
        ? strongSeeds
        : scoredNodes.slice(0, Math.min(3, scoredNodes.length)).map((s) => s.node);

    // 2. Multi-hop weighted causal BFS traversal
    const visitedIds = new Set<string>(seedNodes.map((n) => n.id));
    const traversedNodes: WeightNode[] = [...seedNodes];
    const traversedEdges: WeightEdge[] = [];
    const edgeSeen = new Set<string>();
    const causalChains: string[] = [];

    let frontier: WeightNode[] = [...seedNodes];
    const allEdges = Array.from(this.weightEdges.values());

    for (let hop = 0; hop < maxHops && traversedNodes.length < maxNodes && frontier.length > 0; hop++) {
      const nextFrontier: WeightNode[] = [];

      for (const current of frontier) {
        const incidentEdges = allEdges
          .filter((e) => e.source_id === current.id || e.target_id === current.id)
          .sort((a, b) => Math.abs(b.weight) * b.strength - Math.abs(a.weight) * a.strength)
          .slice(0, 5);

        for (const edge of incidentEdges) {
          const neighborId = edge.source_id === current.id ? edge.target_id : edge.source_id;
          const neighbor = this.weightNodes.get(neighborId);
          if (!neighbor) continue;

          if (!edgeSeen.has(edge.id)) {
            edgeSeen.add(edge.id);
            traversedEdges.push(edge);
            const srcLabel =
              this.weightNodes.get(edge.source_id)?.metadata?.concept || edge.source_id.slice(0, 24);
            const dstLabel =
              this.weightNodes.get(edge.target_id)?.metadata?.concept || edge.target_id.slice(0, 24);
            causalChains.push(
              `[${srcLabel}] --(${edge.relationship_type}, w=${edge.weight.toFixed(2)})--> [${dstLabel}]`
            );
          }

          if (!visitedIds.has(neighborId) && traversedNodes.length < maxNodes) {
            visitedIds.add(neighborId);
            traversedNodes.push(neighbor);
            nextFrontier.push(neighbor);
          }
        }
      }
      frontier = nextFrontier;
    }

    // Reinforce traversed pathway usage counts cleanly
    const now = Date.now();
    for (const node of traversedNodes) {
      node.usage_count += 1;
      node.last_used = now;
    }

    const factualNodes = traversedNodes.filter((n) =>
      Boolean(n.metadata?.injected_massive || n.metadata?.real_source || n.metadata?.sourceUrl)
    );

    // 3. Extract pragmatic reasoning branches from node roles & inhibitory edges
    const pragmaticPaths: string[] = [];
    const mechanisms = traversedNodes.filter((n) => n.metadata?.causalRole === "mecanismo" || n.metadata?.type === "mecanismo");
    const applications = traversedNodes.filter((n) => n.metadata?.causalRole === "aplicacion" || n.metadata?.type === "aplicacion");
    const constraints = traversedNodes.filter((n) => n.metadata?.causalRole === "restriccion");
    const alternatives = traversedNodes.filter((n) => n.metadata?.causalRole === "hipotesis");

    if (mechanisms.length > 0) {
      pragmaticPaths.push(
        `Ruta Operativa: Apalancar mecanismos observados (${mechanisms.map((m) => m.metadata?.concept || m.id).slice(0, 3).join(", ")}) para fundamentar la respuesta.`
      );
    }
    if (constraints.length > 0 || traversedEdges.some((e) => e.relationship_type === "inhibits")) {
      pragmaticPaths.push(
        `Restricciones / Riesgos: Evaluar límites detectados (${constraints.map((c) => c.metadata?.concept || c.id).slice(0, 3).join(", ") || "aristas inhibitorias del grafo"}) antes de concluir.`
      );
    }
    if (alternatives.length > 0 || applications.length > 0) {
      pragmaticPaths.push(
        `Opciones Pragmáticas: Contrastar alternativas (${[...alternatives, ...applications].map((a) => a.metadata?.concept || a.id).slice(0, 4).join(", ")}) sin perder coherencia con el contexto previo.`
      );
    }

    // 4. Build anti-amnesia structured briefing for the LLM
    const nodeLines = traversedNodes.map((n, idx) => {
      const label = n.metadata?.concept || n.id;
      const src = n.metadata?.sourceName ? ` | Fuente: ${n.metadata.sourceName}` : "";
      const url = n.metadata?.sourceUrl ? ` (${n.metadata.sourceUrl})` : "";
      const role = n.metadata?.causalRole ? `[${String(n.metadata.causalRole).toUpperCase()}] ` : "";
      return `${idx + 1}. ${role}${label} (imp=${n.importance.toFixed(2)}, conf=${n.confidence.toFixed(2)}${src}${url}): ${n.context}`;
    });

    let agentBriefing = [
      `[INFORME_CAUSAL_DE_GRAFO_PARA_AGENTE]`,
      `Consulta analizada: "${query.slice(0, 180)}"`,
      `Nodos recorridos: ${traversedNodes.length} (${factualNodes.length} con evidencia web/API real) | Aristas causales: ${traversedEdges.length}`,
      ``,
      `[1. NODOS Y EVIDENCIA VERIFICADA]:`,
      ...nodeLines,
      ``,
      `[2. TOPOLOGÍA Y CADENAS CAUSALES]:`,
      ...(causalChains.length > 0 ? causalChains.slice(0, 12) : ["Sin aristas directas; usar nodos raíz priorizados."]),
      ``,
      `[3. PASOS PRAGMÁTICOS Y EVALUACIÓN DE ALTERNATIVAS]:`,
      ...(pragmaticPaths.length > 0
        ? pragmaticPaths
        : ["Sintetizar evidencia verificada paso a paso, contrastar hipótesis alternativas y citar fuentes si existen."]),
      `[FIN_INFORME_CAUSAL]`
    ].join("\n");

    if (agentBriefing.length > maxChars) {
      agentBriefing = agentBriefing.slice(0, maxChars - 32) + "\n... [Briefing acotado] ...\n[FIN_INFORME_CAUSAL]";
    }

    return {
      query,
      matchedTokens: uniqueTokens,
      seedNodes,
      traversedNodes,
      traversedEdges,
      causalChains: causalChains.slice(0, 16),
      pragmaticPaths,
      factualNodeCount: factualNodes.length,
      agentBriefing
    };
  }

  public getStats() {
    const nodes = Array.from(this.weightNodes.values());
    const edges = Array.from(this.weightEdges.values());
    const transformers = Array.from(this.distilledTransformers.values());

    const density = nodes.length > 0 ? edges.length / (nodes.length * nodes.length) : 0;

    return {
      total_weight_nodes: nodes.length,
      total_weight_edges: edges.length,
      total_transformers: transformers.length,
      rewrites_count: this.rewriteHistory.length,
      density: Number(density.toFixed(4)),
      domains: Array.from(this.domainIndex.keys()),
      transformers: transformers.map((t) => ({
        id: t.id,
        name: t.name,
        domain: t.domain,
        specialization: t.specialization,
        nodes_count: t.weight_nodes.length,
        version: t.version,
        confidence: t.confidence
      }))
    };
  }
}

export const rewritableGraphManager = new RewritableGraphManager();
