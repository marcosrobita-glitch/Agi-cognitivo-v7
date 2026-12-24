import { safeStorage } from "../utils/safeStorage";
import { ownerFetch } from "../utils/ownerSessionBridge";

export interface GraphBridgeTraversalBundle {
  agentBriefing: string;
  traversedNodesCount: number;
  traversedEdgesCount: number;
  factualNodeCount: number;
  causalChains: string[];
  pragmaticPaths: string[];
  autoScraped: boolean;
  sources: Array<{
    provider: string;
    title: string;
    url: string;
    causalRole: string;
  }>;
}

export interface GraphBridgeState {
  causalCouplingEnabled: boolean;
  autoScrapePreInference: boolean;
  activeTopic: string | null;
  activeDomain: string | null;
  maxNodes: number;
  maxHops: number;
  maxChars: number;
  totalGraphNodes: number;
  totalGraphEdges: number;
  lastTraversedNodesCount: number;
  lastFactualNodeCount: number;
  lastCausalChains: string[];
  lastPragmaticPaths: string[];
  lastAutoScraped: boolean;
  lastSources: Array<{ provider: string; title: string; url: string; causalRole: string }>;
  lastBriefingPreview: string;
  lastUpdatedAt: number | null;
}

const STORAGE_KEY = "cognitive_agi_graph_causal_bridge_v1";

class GraphContextBridge {
  private state: GraphBridgeState;
  private listeners = new Set<(state: GraphBridgeState) => void>();

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): GraphBridgeState {
    try {
      const raw = safeStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          causalCouplingEnabled:
            typeof parsed.causalCouplingEnabled === "boolean" ? parsed.causalCouplingEnabled : true,
          autoScrapePreInference:
            typeof parsed.autoScrapePreInference === "boolean" ? parsed.autoScrapePreInference : true,
          activeTopic: typeof parsed.activeTopic === "string" ? parsed.activeTopic : null,
          activeDomain: typeof parsed.activeDomain === "string" ? parsed.activeDomain : null,
          maxNodes: typeof parsed.maxNodes === "number" ? parsed.maxNodes : 10,
          maxHops: typeof parsed.maxHops === "number" ? parsed.maxHops : 2,
          maxChars: typeof parsed.maxChars === "number" ? parsed.maxChars : 6200,
          totalGraphNodes: typeof parsed.totalGraphNodes === "number" ? parsed.totalGraphNodes : 0,
          totalGraphEdges: typeof parsed.totalGraphEdges === "number" ? parsed.totalGraphEdges : 0,
          lastTraversedNodesCount:
            typeof parsed.lastTraversedNodesCount === "number" ? parsed.lastTraversedNodesCount : 0,
          lastFactualNodeCount:
            typeof parsed.lastFactualNodeCount === "number" ? parsed.lastFactualNodeCount : 0,
          lastCausalChains: Array.isArray(parsed.lastCausalChains) ? parsed.lastCausalChains : [],
          lastPragmaticPaths: Array.isArray(parsed.lastPragmaticPaths) ? parsed.lastPragmaticPaths : [],
          lastAutoScraped: Boolean(parsed.lastAutoScraped),
          lastSources: Array.isArray(parsed.lastSources) ? parsed.lastSources : [],
          lastBriefingPreview:
            typeof parsed.lastBriefingPreview === "string" ? parsed.lastBriefingPreview : "",
          lastUpdatedAt: typeof parsed.lastUpdatedAt === "number" ? parsed.lastUpdatedAt : null
        };
      }
    } catch {}
    return {
      causalCouplingEnabled: true,
      autoScrapePreInference: true,
      activeTopic: null,
      activeDomain: null,
      maxNodes: 10,
      maxHops: 2,
      maxChars: 6200,
      totalGraphNodes: 0,
      totalGraphEdges: 0,
      lastTraversedNodesCount: 0,
      lastFactualNodeCount: 0,
      lastCausalChains: [],
      lastPragmaticPaths: [],
      lastAutoScraped: false,
      lastSources: [],
      lastBriefingPreview: "",
      lastUpdatedAt: null
    };
  }

  private persist(): void {
    try {
      safeStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {}
  }

  private emit(): void {
    const snap = this.getState();
    this.listeners.forEach((cb) => {
      try {
        cb(snap);
      } catch {}
    });
  }

  public getState(): GraphBridgeState {
    return {
      ...this.state,
      lastCausalChains: [...this.state.lastCausalChains],
      lastPragmaticPaths: [...this.state.lastPragmaticPaths],
      lastSources: [...this.state.lastSources]
    };
  }

  public subscribe(listener: (state: GraphBridgeState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setCausalCouplingEnabled(enabled: boolean): void {
    this.state.causalCouplingEnabled = enabled;
    this.persist();
    this.emit();
  }

  public setAutoScrapePreInference(enabled: boolean): void {
    this.state.autoScrapePreInference = enabled;
    this.persist();
    this.emit();
  }

  public setActiveTopicContext(topic: string, domain: string, totalNodes?: number, totalEdges?: number): void {
    this.state.activeTopic = topic;
    this.state.activeDomain = domain;
    if (typeof totalNodes === "number") this.state.totalGraphNodes = totalNodes;
    if (typeof totalEdges === "number") this.state.totalGraphEdges = totalEdges;
    this.state.lastUpdatedAt = Date.now();
    this.persist();
    this.emit();
  }

  public recordTraversalResult(payload: {
    traversal: any;
    autoScraped?: boolean;
    sources?: any[];
    totalGraphNodes?: number;
    totalGraphEdges?: number;
  }): void {
    const t = payload.traversal;
    if (!t) return;
    this.state.lastTraversedNodesCount = Array.isArray(t.traversedNodes) ? t.traversedNodes.length : 0;
    this.state.lastFactualNodeCount = typeof t.factualNodeCount === "number" ? t.factualNodeCount : 0;
    this.state.lastCausalChains = Array.isArray(t.causalChains) ? t.causalChains.slice(0, 12) : [];
    this.state.lastPragmaticPaths = Array.isArray(t.pragmaticPaths) ? t.pragmaticPaths : [];
    this.state.lastAutoScraped = Boolean(payload.autoScraped);
    if (Array.isArray(payload.sources) && payload.sources.length > 0) {
      this.state.lastSources = payload.sources.slice(0, 12);
    }
    this.state.lastBriefingPreview = typeof t.agentBriefing === "string" ? t.agentBriefing : "";
    if (typeof payload.totalGraphNodes === "number") this.state.totalGraphNodes = payload.totalGraphNodes;
    if (typeof payload.totalGraphEdges === "number") this.state.totalGraphEdges = payload.totalGraphEdges;
    this.state.lastUpdatedAt = Date.now();
    this.persist();
    this.emit();
  }

  /**
   * Ejecuta un recorrido causal previo a la inferencia del LLM contra /api/graph/traverse.
   * Si autoScrapePreInference está activo y el grafo es escaso en hechos sobre la consulta,
   * el backend recolecta fuentes reales (Wikipedia, DuckDuckGo, arXiv, HackerNews) antes de responder.
   */
  public async fetchCausalGraphBriefing(
    userQuery: string,
    options?: { compact?: boolean; forceAutoScrape?: boolean; domain?: string }
  ): Promise<GraphBridgeTraversalBundle | null> {
    if (!this.state.causalCouplingEnabled || !userQuery || userQuery.trim().length < 3) {
      return null;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(
      () => controller.abort(),
      options?.forceAutoScrape || this.state.autoScrapePreInference ? 9000 : 3500
    );

    try {
      const compact = Boolean(options?.compact);
      const res = await ownerFetch("/api/graph/traverse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          query: userQuery,
          domain: options?.domain || this.state.activeDomain || undefined,
          maxNodes: compact ? 5 : this.state.maxNodes,
          maxHops: compact ? 1 : this.state.maxHops,
          maxChars: compact ? 1600 : this.state.maxChars,
          autoScrapeIfSparse: options?.forceAutoScrape ?? this.state.autoScrapePreInference
        })
      });

      if (!res.ok) return null;
      const json = await res.json();
      if (!json?.success || !json?.traversal?.agentBriefing) return null;

      this.recordTraversalResult({
        traversal: json.traversal,
        autoScraped: json.autoScraped,
        sources: json.sources,
        totalGraphNodes: json.totalGraphNodes,
        totalGraphEdges: json.totalGraphEdges
      });

      return {
        agentBriefing: json.traversal.agentBriefing,
        traversedNodesCount: Array.isArray(json.traversal.traversedNodes)
          ? json.traversal.traversedNodes.length
          : 0,
        traversedEdgesCount: Array.isArray(json.traversal.traversedEdges)
          ? json.traversal.traversedEdges.length
          : 0,
        factualNodeCount: json.traversal.factualNodeCount || 0,
        causalChains: json.traversal.causalChains || [],
        pragmaticPaths: json.traversal.pragmaticPaths || [],
        autoScraped: Boolean(json.autoScraped),
        sources: Array.isArray(json.sources) ? json.sources : []
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

export const graphContextBridge = new GraphContextBridge();
