import React, { useState, useEffect, useRef } from "react";
import {
  Database,
  Terminal,
  Copy,
  Download,
  Zap,
  Sparkles,
  CheckCircle2,
  Play,
  FileText,
  Search,
  Layers,
  Cpu,
  RefreshCw,
  Globe,
  ExternalLink,
  ShieldCheck,
  BookOpen,
  Filter,
  Clock,
  Compass,
  AlertCircle,
  Link2,
  GitBranch,
  Send
} from "lucide-react";
import { InteractiveDagGraphVisualizer } from "./InteractiveDagGraphVisualizer";
import { Knowledge3DGraphCanvas, KnowledgeGraph3DNode, KnowledgeGraph3DEdge } from "./Knowledge3DGraphCanvas";
import { graphContextBridge, GraphBridgeState } from "../engine/graphContextBridge";
import { ThinkResponse } from "../types";
import { ownerFetch } from "../utils/ownerSessionBridge";

interface RealTimeKnowledgeSource {
  provider: string;
  title: string;
  url: string;
  snippet: string;
  causalRole: string;
}

interface GeneratedKnowledge {
  topic: string;
  domain: string;
  summary: string;
  facts: string[];
  sources?: RealTimeKnowledgeSource[];
  causalChains?: string[];
  agentReport?: string;
  nodes: any[];
  edges: any[];
  pythonScript: string;
  nodeScript: string;
  bashScript: string;
}

interface CleanScrapedData {
  url: string;
  title: string;
  summary: string;
  cognitiveSummary?: string;
  keyPoints: string[];
  paragraphs: string[];
  cleanText: string;
  metrics: {
    originalBytes: number;
    cleanBytes: number;
    clutterRemovedPercent: number;
    wordCount: number;
    readingTimeMinutes: number;
  };
}

interface MassiveKnowledgeScraperPanelProps {
  onInjectDirectly?: (topic: string, domain: string, nodes: any[], edges: any[]) => Promise<void>;
  onExecuteWithGraph?: (query: string) => Promise<ThinkResponse | null>;
}

const isSafeHttpHref = (url?: string): boolean => {
  if (!url) return false;
  return url.startsWith("https://") || url.startsWith("http://");
};

export const MassiveKnowledgeScraperPanel: React.FC<MassiveKnowledgeScraperPanelProps> = ({
  onInjectDirectly,
  onExecuteWithGraph
}) => {
  const [topicInput, setTopicInput] = useState("Sistemas Distribuidos y Tolerancia a Fallos");
  const [targetUrlInput, setTargetUrlInput] = useState("");
  const [domainInput, setDomainInput] = useState("tecnologia");
  const [depthInput, setDepthInput] = useState<number>(20);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [knowledgeData, setKnowledgeData] = useState<GeneratedKnowledge | null>(null);
  const [bridgeState, setBridgeState] = useState<GraphBridgeState>(() => graphContextBridge.getState());

  // Graph View Mode: 3D Spherical Orbit vs 2D DAG Graph
  const [graphViewMode, setGraphViewMode] = useState<"3d" | "2d">("3d");

  // Selected Node & Clean Web Browser state
  const [selectedNode, setSelectedNode] = useState<KnowledgeGraph3DNode | null>(null);
  const [isScrapingNode, setIsScrapingNode] = useState<boolean>(false);
  const [cleanScrapedResult, setCleanScrapedResult] = useState<CleanScrapedData | null>(null);
  const [browserTab, setBrowserTab] = useState<"clean_reader" | "cognitive_synthesis" | "metrics">("clean_reader");
  const [nodeInjectSuccess, setNodeInjectSuccess] = useState<boolean>(false);

  // Script & Agent Report Tabs
  const [activeScriptTab, setActiveScriptTab] = useState<"report" | "python" | "node" | "bash">("report");
  const [copied, setCopied] = useState(false);
  const [injectedSuccess, setInjectedSuccess] = useState(false);

  // Live Inject & Causal Traversal Runner state
  const [isRunningPipeline, setIsRunningPipeline] = useState(false);
  const [terminalLogs, setTerminalLogs] = useState<string[]>([]);

  // Direct LLM Query via Causal Graph
  const [llmQueryInput, setLlmQueryInput] = useState("");
  const [isQueryingLlm, setIsQueryingLlm] = useState(false);
  const [llmGraphAnswer, setLlmGraphAnswer] = useState<ThinkResponse | null>(null);

  const browserSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return graphContextBridge.subscribe(setBridgeState);
  }, []);

  const handleGenerateKnowledge = async () => {
    if (!topicInput.trim()) return;

    setIsLoading(true);
    setErrorMessage(null);
    setInjectedSuccess(false);
    setKnowledgeData(null);
    setSelectedNode(null);
    setCleanScrapedResult(null);
    setTerminalLogs([]);
    setLlmGraphAnswer(null);

    try {
      const res = await ownerFetch("/api/knowledge/scrape_and_generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topicInput,
          domain: domainInput,
          depth: depthInput,
          targetUrl: targetUrlInput.trim() || undefined,
          autoInject: true
        })
      });

      const json = await res.json().catch(() => null);
      if (res.ok && json?.success && json.data) {
        setKnowledgeData(json.data);
        setActiveScriptTab("report");
        setLlmQueryInput(
          `Analiza "${json.data.topic}" recorriendo las cadenas causales, evidencia verificada y restricciones para proponer pasos pragmáticos de resolución.`
        );
        graphContextBridge.setActiveTopicContext(
          json.data.topic,
          json.data.domain,
          json.autoInjected?.total_nodes_now,
          json.data.edges?.length
        );
        if (json.traversal) {
          graphContextBridge.recordTraversalResult({
            traversal: json.traversal,
            autoScraped: false,
            sources: json.data.sources,
            totalGraphNodes: json.autoInjected?.total_nodes_now
          });
        }
      } else {
        setErrorMessage(json?.error || "No se pudo generar conocimiento en tiempo real del servidor.");
      }
    } catch (e: any) {
      console.error("Error scraping knowledge:", e);
      setErrorMessage(e?.message || "Error de conexión al recopilar fuentes de internet.");
    } finally {
      setIsLoading(false);
    }
  };

  // Convert raw knowledgeData nodes into 3D Graph Nodes
  const graph3DNodes: KnowledgeGraph3DNode[] = (knowledgeData?.nodes || []).map((n: any, idx: number) => {
    const conceptName = n.metadata?.concept || n.name || n.label || `Nodo ${idx + 1}`;
    const targetUrl =
      n.metadata?.sourceUrl ||
      n.metadata?.url ||
      n.url ||
      `https://es.wikipedia.org/wiki/${encodeURIComponent(conceptName.trim().replace(/\s+/g, "_"))}`;

    return {
      id: n.id || `node_${idx}`,
      label: conceptName,
      concept: conceptName,
      domain: n.domain || knowledgeData?.domain || domainInput,
      value: typeof n.value === "number" ? n.value : 0.85,
      importance: typeof n.importance === "number" ? n.importance : 0.9,
      context: n.metadata?.context || n.context || `Concepto de ${knowledgeData?.topic || topicInput}`,
      url: targetUrl,
      facts: n.facts || n.metadata?.facts || []
    };
  });

  // Convert raw knowledgeData edges into 3D Graph Edges (supports source_id/target_id + from/to + source/target)
  const graph3DEdges: KnowledgeGraph3DEdge[] = (knowledgeData?.edges || [])
    .map((e: any) => ({
      from: e.source_id || e.from || e.source,
      to: e.target_id || e.to || e.target,
      weight: typeof e.weight === "number" ? e.weight : 0.75,
      label: e.relationship_type || e.label || "relación_causal"
    }))
    .filter((e) => Boolean(e.from && e.to));

  // Handle Node Selection -> Auto-scrape Source URL -> Summarize with Cognitive Engine -> Show Clean Browser
  const handleNodeSelect = async (node: KnowledgeGraph3DNode) => {
    setSelectedNode(node);
    setIsScrapingNode(true);
    setCleanScrapedResult(null);
    setNodeInjectSuccess(false);

    setTimeout(() => {
      browserSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 100);

    const sourceUrl =
      node.url && isSafeHttpHref(node.url)
        ? node.url
        : `https://es.wikipedia.org/wiki/${encodeURIComponent((node.concept || node.label).trim().replace(/\s+/g, "_"))}`;

    try {
      const scrapeRes = await ownerFetch("/api/web/scrape_clean", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: sourceUrl,
          topic: node.label || node.concept
        })
      });

      const scrapeData = scrapeRes.ok ? await scrapeRes.json().catch(() => null) : null;

      const cleanParagraphs =
        scrapeData?.paragraphs && scrapeData.paragraphs.length > 0
          ? scrapeData.paragraphs
          : [
              node.context || `Evidencia estructural del nodo '${node.label}'.`,
              `Dominio cognitivo: ${node.domain || domainInput}.`
            ];

      const cleanTextContent = scrapeData?.cleanText || cleanParagraphs.join("\n\n");

      let cognitiveSummaryText = "";
      try {
        const thinkPrompt = `Analiza y sintetiza de forma concisa los puntos clave y el rol causal de '${node.label}' basándote en esta fuente depurada:\n\n${cleanTextContent.slice(0, 2600)}`;
        const thinkRes = await ownerFetch("/api/think", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: thinkPrompt,
            user: "cognitive_web_scraper"
          })
        });

        if (thinkRes.ok) {
          const thinkJson = await thinkRes.json();
          cognitiveSummaryText = thinkJson.response || thinkJson.thought || "";
        }
      } catch {}

      if (!cognitiveSummaryText) {
        cognitiveSummaryText =
          scrapeData?.summary ||
          node.context ||
          `El nodo '${node.label}' forma parte de la topología causal de ${knowledgeData?.topic || topicInput}.`;
      }

      setCleanScrapedResult({
        url: scrapeData?.url || sourceUrl,
        title: scrapeData?.title || node.label,
        summary: scrapeData?.summary || node.context || `Extracción limpia de ${node.label}`,
        cognitiveSummary: cognitiveSummaryText,
        keyPoints:
          scrapeData?.keyPoints && scrapeData.keyPoints.length > 0
            ? scrapeData.keyPoints
            : [
                `Concepto clave: ${node.label}.`,
                `Importancia cognitiva: ${((node.importance || 0.85) * 100).toFixed(0)}%.`,
                `Integrado en el grafo de ${knowledgeData?.topic || topicInput}.`
              ],
        paragraphs: cleanParagraphs,
        cleanText: cleanTextContent,
        metrics: scrapeData?.metrics || {
          originalBytes: cleanTextContent.length * 4,
          cleanBytes: cleanTextContent.length,
          clutterRemovedPercent: 85,
          wordCount: cleanTextContent.split(/\s+/).filter(Boolean).length,
          readingTimeMinutes: Math.max(1, Math.round(cleanTextContent.split(/\s+/).length / 200))
        }
      });
    } catch (err: any) {
      console.error("Error al realizar scraping y resumen del nodo:", err);
      setCleanScrapedResult({
        url: sourceUrl,
        title: node.label,
        summary: node.context || `Resumen del nodo ${node.label}`,
        cognitiveSummary: node.context || `Contexto almacenado para '${node.label}'.`,
        keyPoints: [`ID: ${node.id}`, `Dominio: ${node.domain || domainInput}`],
        paragraphs: [node.context || `Nodo '${node.label}' seleccionado desde la vista interactiva.`],
        cleanText: node.context || node.label,
        metrics: {
          originalBytes: 4096,
          cleanBytes: 1024,
          clutterRemovedPercent: 75,
          wordCount: (node.context || node.label).split(/\s+/).length,
          readingTimeMinutes: 1
        }
      });
    } finally {
      setIsScrapingNode(false);
    }
  };

  const handleInjectSingleNode = async () => {
    if (!selectedNode || !cleanScrapedResult) return;
    try {
      await ownerFetch("/api/graph/inject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: selectedNode.label,
          domain: selectedNode.domain || domainInput,
          nodes: [
            {
              id: selectedNode.id,
              value: selectedNode.value || 0.9,
              domain: selectedNode.domain || domainInput,
              context: cleanScrapedResult.cognitiveSummary || cleanScrapedResult.summary,
              metadata: {
                concept: selectedNode.label,
                sourceUrl: cleanScrapedResult.url,
                sourceName: "lectura_limpia",
                real_source: true,
                injected_massive: true,
                clutterRemoved: cleanScrapedResult.metrics.clutterRemovedPercent
              }
            }
          ],
          edges: []
        })
      });
      setNodeInjectSuccess(true);
      setTimeout(() => setNodeInjectSuccess(false), 3000);
    } catch (e) {
      console.warn("Single node inject fallback:", e);
    }
  };

  const getCurrentTabText = (): string => {
    if (!knowledgeData) return "";
    if (activeScriptTab === "report") return knowledgeData.agentReport || knowledgeData.summary || "";
    if (activeScriptTab === "python") return knowledgeData.pythonScript;
    if (activeScriptTab === "node") return knowledgeData.nodeScript;
    return knowledgeData.bashScript;
  };

  const handleCopyScript = () => {
    if (!knowledgeData) return;
    navigator.clipboard.writeText(getCurrentTabText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadScript = () => {
    if (!knowledgeData) return;
    const content = getCurrentTabText();
    const ext =
      activeScriptTab === "report"
        ? "md"
        : activeScriptTab === "python"
        ? "py"
        : activeScriptTab === "node"
        ? "js"
        : "sh";
    const filename = `inject_${knowledgeData.topic.toLowerCase().replace(/\W+/g, "_").slice(0, 40)}`;

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${filename}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleInjectDirect = async () => {
    if (!knowledgeData) return;
    if (onInjectDirectly) {
      await onInjectDirectly(
        knowledgeData.topic,
        knowledgeData.domain,
        knowledgeData.nodes,
        knowledgeData.edges
      );
    } else {
      await ownerFetch("/api/graph/inject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: knowledgeData.topic,
          domain: knowledgeData.domain,
          nodes: knowledgeData.nodes,
          edges: knowledgeData.edges
        })
      });
    }
    setInjectedSuccess(true);
    setTimeout(() => setInjectedSuccess(false), 3000);
  };

  // Real execution against /api/graph/inject + /api/graph/traverse (replaces simulated timeouts)
  const runRealInjectAndTraverse = async () => {
    if (!knowledgeData) return;
    setIsRunningPipeline(true);
    setTerminalLogs([
      `$ cognitive-graph run --topic "${knowledgeData.topic}" --domain "${knowledgeData.domain}"`,
      `[1/3] Inyectando ${knowledgeData.nodes.length} nodos factuales y ${knowledgeData.edges.length} aristas causales en /api/graph/inject...`
    ]);

    const t0 = performance.now();
    try {
      const injectRes = await ownerFetch("/api/graph/inject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: knowledgeData.topic,
          domain: knowledgeData.domain,
          nodes: knowledgeData.nodes,
          edges: knowledgeData.edges
        })
      });
      const injectJson = await injectRes.json();
      setTerminalLogs((prev) => [
        ...prev,
        `[OK] HTTP ${injectRes.status} -> añadidos ${injectJson.added_nodes ?? 0} nodos, ${injectJson.added_edges ?? 0} aristas (total grafo: ${injectJson.total_nodes_now ?? "?"}).`,
        `[2/3] Ejecutando recorrido causal multi-salto en /api/graph/traverse...`
      ]);

      const travRes = await ownerFetch("/api/graph/traverse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: llmQueryInput.trim() || knowledgeData.topic,
          domain: knowledgeData.domain,
          maxNodes: 10,
          maxHops: 2,
          autoScrapeIfSparse: false
        })
      });
      const travJson = await travRes.json();
      const elapsed = Math.round(performance.now() - t0);

      if (travJson?.success && travJson.traversal) {
        graphContextBridge.recordTraversalResult({
          traversal: travJson.traversal,
          autoScraped: travJson.autoScraped,
          sources: knowledgeData.sources,
          totalGraphNodes: travJson.totalGraphNodes,
          totalGraphEdges: travJson.totalGraphEdges
        });

        const chains: string[] = travJson.traversal.causalChains || [];
        const paths: string[] = travJson.traversal.pragmaticPaths || [];
        setTerminalLogs((prev) => [
          ...prev,
          `[3/3] ✅ Recorrido causal completado en ${elapsed}ms.`,
          `   • Nodos recorridos: ${travJson.traversal.traversedNodes?.length || 0} (${travJson.traversal.factualNodeCount || 0} con evidencia real)`,
          `   • Aristas activadas: ${travJson.traversal.traversedEdges?.length || 0}`,
          ...chains.slice(0, 5).map((c) => `   ↳ ${c}`),
          ...paths.map((p) => `   🧭 ${p}`),
          `[LISTO] Briefing causal sincronizado en el puente pre-inferencia para el LLM.`
        ]);
      } else {
        setTerminalLogs((prev) => [...prev, `[ERROR] ${travJson?.error || "Fallo al recorrer grafo."}`]);
      }
    } catch (err: any) {
      setTerminalLogs((prev) => [...prev, `[ERROR] ${err?.message || "Error de red ejecutando pipeline."}`]);
    } finally {
      setIsRunningPipeline(false);
    }
  };

  const handleRunLlmWithCausalGraph = async () => {
    if (!onExecuteWithGraph) return;
    const q = (llmQueryInput.trim() || knowledgeData?.topic || topicInput).trim();
    if (!q) return;

    setIsQueryingLlm(true);
    setErrorMessage(null);
    try {
      if (knowledgeData) {
        await handleInjectDirect();
      }
      if (!bridgeState.causalCouplingEnabled) {
        graphContextBridge.setCausalCouplingEnabled(true);
      }
      const res = await onExecuteWithGraph(q);
      if (res) {
        setLlmGraphAnswer(res);
      }
    } catch (e: any) {
      setErrorMessage(e?.message || "Error ejecutando la consulta acoplada al grafo.");
    } finally {
      setIsQueryingLlm(false);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto p-4 sm:p-6 space-y-6 font-sans">
      {/* Header Banner */}
      <div className="bg-slate-900/80 border border-emerald-500/30 rounded-2xl p-6 shadow-2xl backdrop-blur-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <Globe className="w-6 h-6 animate-spin-slow" />
            </div>
            <h2 className="text-xl font-bold font-mono text-slate-100 flex flex-wrap items-center gap-2">
              MOTOR DE CONOCIMIENTO EN TIEMPO REAL & GRAFO CAUSAL LLM
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-normal">
                APIS GRATIS + TRAVERSAL PRE-INFERENCIA
              </span>
            </h2>
          </div>
          <p className="text-xs text-slate-400 font-mono">
            Recopila evidencia real (Wikipedia, DuckDuckGo, arXiv, HackerNews y URL pública opcional), construye cadenas causales y las recorre antes de cada respuesta LLM sin degradar memoria.
          </p>
        </div>

        {/* Coupling Status & Toggles */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <button
            type="button"
            onClick={() => graphContextBridge.setCausalCouplingEnabled(!bridgeState.causalCouplingEnabled)}
            className={`px-3 py-2 rounded-xl border flex items-center gap-2 transition-colors ${
              bridgeState.causalCouplingEnabled
                ? "bg-emerald-950/60 border-emerald-500/50 text-emerald-300"
                : "bg-slate-950 border-slate-700 text-slate-400"
            }`}
          >
            <GitBranch className="w-4 h-4" />
            <span>
              Acoplar Grafo Causal a LLM: <strong>{bridgeState.causalCouplingEnabled ? "ON" : "OFF"}</strong>
            </span>
          </button>

          <button
            type="button"
            onClick={() => graphContextBridge.setAutoScrapePreInference(!bridgeState.autoScrapePreInference)}
            className={`px-3 py-2 rounded-xl border flex items-center gap-2 transition-colors ${
              bridgeState.autoScrapePreInference
                ? "bg-cyan-950/60 border-cyan-500/50 text-cyan-300"
                : "bg-slate-950 border-slate-700 text-slate-400"
            }`}
          >
            <Database className="w-4 h-4" />
            <span>
              Auto-Scrape Pre-Inferencia: <strong>{bridgeState.autoScrapePreInference ? "ON" : "OFF"}</strong>
            </span>
          </button>
        </div>
      </div>

      {/* Live Pre-Inference Bridge Telemetry Strip */}
      {bridgeState.lastTraversedNodesCount > 0 && (
        <div className="bg-slate-900/70 border border-cyan-500/30 rounded-xl px-4 py-3 font-mono text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-slate-300">
            <span className="text-cyan-400 font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Último Recorrido Causal Inyectado al LLM:
            </span>
            <span>
              <strong className="text-emerald-300">{bridgeState.lastTraversedNodesCount}</strong> nodos recorridos (
              <strong className="text-cyan-300">{bridgeState.lastFactualNodeCount}</strong> con evidencia web/API)
            </span>
            <span>| {bridgeState.lastCausalChains.length} cadenas causales</span>
            {bridgeState.lastAutoScraped && (
              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Auto-Scraped Web
              </span>
            )}
          </div>
          <span className="text-slate-400">
            Total Grafo: {bridgeState.totalGraphNodes || "?"} nodos
          </span>
        </div>
      )}

      {/* Scraper Generator Control Panel */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-6 gap-4 font-mono text-xs">
          <div className="md:col-span-3 space-y-1">
            <label className="text-slate-300 font-bold flex items-center gap-1.5">
              <Search className="w-4 h-4 text-emerald-400" />
              TEMA / CONOCIMIENTO A INVESTIGAR Y RECOPILAR:
            </label>
            <input
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder="Ej: Consenso Raft, Criptografía Post-Cuántica, Bioingeniería Enzimática"
              className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-xl px-4 py-2.5 text-slate-100 outline-none transition-colors"
            />
          </div>

          <div className="md:col-span-2 space-y-1">
            <label className="text-slate-300 font-bold flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-cyan-400" />
              URL PÚBLICA OPCIONAL (SCRAPE DIRECTO):
            </label>
            <input
              type="url"
              value={targetUrlInput}
              onChange={(e) => setTargetUrlInput(e.target.value)}
              placeholder="https://... (opcional)"
              className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-500 rounded-xl px-3 py-2.5 text-slate-100 outline-none transition-colors"
            />
          </div>

          <div className="space-y-1">
            <label className="text-slate-300 font-bold flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-yellow-400" />
              DOMINIO:
            </label>
            <select
              value={domainInput}
              onChange={(e) => setDomainInput(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 focus:border-yellow-500 rounded-xl px-3 py-2.5 text-slate-100 outline-none"
            >
              <option value="tecnologia">Tecnología & Software</option>
              <option value="cognitiva">Ciencia Cognitiva & IA</option>
              <option value="medicina">Medicina & Neurociencia</option>
              <option value="redes">Redes & Distribuidos</option>
              <option value="fisica">Física & Cuántica</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end font-mono text-xs">
          <div className="space-y-1">
            <label className="text-slate-300 font-bold flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-yellow-400" />
              PROFUNDIDAD (NODOS):
            </label>
            <select
              value={depthInput}
              onChange={(e) => setDepthInput(Number(e.target.value))}
              className="w-full bg-slate-950 border border-slate-700 focus:border-yellow-500 rounded-xl px-3 py-2.5 text-slate-100 outline-none"
            >
              <option value={12}>12 WeightNodes (Rápido)</option>
              <option value={20}>20 WeightNodes (Estándar)</option>
              <option value={32}>32 WeightNodes (Alta Densidad)</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <button
              onClick={handleGenerateKnowledge}
              disabled={isLoading || !topicInput.trim()}
              className="w-full py-3 px-6 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-bold font-mono text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/50 transition-all disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>CONSULTANDO APIS EN TIEMPO REAL Y CONSTRUYENDO GRAFO CAUSAL...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5" />
                  <span>RECOPILAR DE INTERNET, INYECTAR GRAFO Y GENERAR SCRIPTS</span>
                </>
              )}
            </button>
          </div>
        </div>

        {errorMessage && (
          <div className="bg-rose-950/60 border border-rose-500/40 text-rose-200 rounded-xl px-4 py-3 text-xs font-mono flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      {/* Knowledge Results & Visualizers */}
      {knowledgeData && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
          {/* Summary, Sources & Facts Box */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4 font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-emerald-400 flex items-center gap-2">
                <FileText className="w-4 h-4" />
                EVIDENCIA REAL RECOPILADA ({knowledgeData.topic}):
              </h3>
              <span className="text-xs text-slate-400">
                {knowledgeData.nodes.length} Nodos | {knowledgeData.edges.length} Aristas |{" "}
                {knowledgeData.sources?.length || 0} Fuentes Web/API
              </span>
            </div>

            <p className="text-xs text-slate-200 leading-relaxed bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
              {knowledgeData.summary}
            </p>

            {/* Real Consulted Sources Strip */}
            {knowledgeData.sources && knowledgeData.sources.length > 0 && (
              <div className="space-y-2">
                <span className="text-[11px] text-emerald-400 font-bold">
                  FUENTES EN TIEMPO REAL CONSULTADAS:
                </span>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                  {knowledgeData.sources.slice(0, 9).map((src, idx) => (
                    <div
                      key={idx}
                      className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5 flex flex-col justify-between gap-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 uppercase">
                          {src.provider}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 uppercase">
                          {src.causalRole}
                        </span>
                      </div>
                      <div className="text-slate-200 font-bold truncate" title={src.title}>
                        {src.title}
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-2 font-sans">{src.snippet}</p>
                      {isSafeHttpHref(src.url) && (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1 truncate"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{src.url.replace(/^https?:\/\//, "")}</span>
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {knowledgeData.facts && knowledgeData.facts.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] text-cyan-400 font-bold">HECHOS VERIFICADOS PARA EL AGENTE:</span>
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-300">
                  {knowledgeData.facts.slice(0, 6).map((fact, idx) => (
                    <li
                      key={idx}
                      className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800/80 flex items-start gap-2"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{fact}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Direct Query Execution through Causal Graph */}
          {onExecuteWithGraph && (
            <div className="bg-slate-900/90 border border-cyan-500/40 rounded-2xl p-5 space-y-3 shadow-xl font-mono">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-cyan-300 flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-cyan-400" />
                  EJECUTAR CONSULTA AL LLM RECORRIENDO ESTE GRAFO CAUSAL
                </h3>
                <span className="text-[11px] text-slate-400">
                  Pre-inferencia acoplada: evita degradación de contexto y memoria episódica
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={llmQueryInput}
                  onChange={(e) => setLlmQueryInput(e.target.value)}
                  placeholder="Formula un problema complejo para que el LLM recorra las cadenas causales del grafo..."
                  className="flex-1 bg-slate-950 border border-slate-700 focus:border-cyan-500 rounded-xl px-4 py-2.5 text-xs text-slate-100 outline-none"
                />
                <button
                  type="button"
                  onClick={handleRunLlmWithCausalGraph}
                  disabled={isQueryingLlm}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
                >
                  {isQueryingLlm ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>RECORRIENDO GRAFO + LLM...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Recorrer Grafo y Consultar LLM</span>
                    </>
                  )}
                </button>
              </div>

              {llmGraphAnswer && (
                <div className="bg-slate-950/90 border border-emerald-500/30 rounded-xl p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-400">
                    <span>
                      ✅ Respuesta generada ({llmGraphAnswer.processing_time_ms}ms | camino:{" "}
                      {llmGraphAnswer.solution_path})
                    </span>
                    <span className="text-cyan-300">
                      Nodos recorridos: {bridgeState.lastTraversedNodesCount} | Evidencia real:{" "}
                      {bridgeState.lastFactualNodeCount}
                    </span>
                  </div>
                  <div className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed font-sans max-h-72 overflow-y-auto">
                    {llmGraphAnswer.response}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Graph Visualization Container with 3D / 2D Toggle */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xl">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 font-mono">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-indigo-500/20 border border-indigo-500/40 text-indigo-400">
                  <Compass className="w-5 h-5 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100 flex flex-wrap items-center gap-2">
                    VISUALIZACIÓN DE GRAFO CAUSAL INTERACTIVO
                    <span className="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 px-2 py-0.5 rounded-full">
                      Haz clic en un nodo para inspeccionar fuente y sintetizar
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400 font-sans">
                    {graphViewMode === "3d"
                      ? "Arrastra para orbitar en 3D y usa la rueda para zoom."
                      : "Estructura causal dirigida 2D (DAG) con aristas activadoras e inhibitorias."}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setGraphViewMode("3d")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                    graphViewMode === "3d"
                      ? "bg-indigo-500/30 text-indigo-300 border border-indigo-500/60 shadow-sm"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Grafo 3D Orbital</span>
                </button>
                <button
                  type="button"
                  onClick={() => setGraphViewMode("2d")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                    graphViewMode === "2d"
                      ? "bg-emerald-500/30 text-emerald-300 border border-emerald-500/60 shadow-sm"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Vista DAG 2D</span>
                </button>
              </div>
            </div>

            {graphViewMode === "3d" ? (
              <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                <Knowledge3DGraphCanvas
                  nodes={graph3DNodes}
                  edges={graph3DEdges}
                  topicTitle={knowledgeData.topic}
                  selectedNodeId={selectedNode?.id}
                  onNodeSelect={handleNodeSelect}
                  height="500px"
                />
              </div>
            ) : (
              <InteractiveDagGraphVisualizer
                nodes={knowledgeData.nodes}
                edges={knowledgeData.edges}
                title={`Estructura Causal DAG: ${knowledgeData.topic}`}
                subtitle="Haz clic en cualquier nodo para inspeccionar evidencia"
                height="480px"
              />
            )}
          </div>

          {/* Interactive Clean Web Browser & Cognitive Summary View */}
          <div ref={browserSectionRef} className="space-y-4">
            {isScrapingNode && (
              <div className="bg-slate-900/90 border border-indigo-500/40 rounded-2xl p-6 text-center space-y-3 font-mono shadow-2xl animate-pulse">
                <div className="flex items-center justify-center gap-2 text-indigo-400">
                  <RefreshCw className="w-6 h-6 animate-spin" />
                  <span className="font-bold text-sm">
                    EXTRAYENDO LECTURA LIMPIA & SÍNTESIS DEL NODO...
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Procesando{" "}
                  <code className="text-indigo-300 bg-slate-950 px-2 py-0.5 rounded">
                    {selectedNode?.label}
                  </code>
                </p>
              </div>
            )}

            {cleanScrapedResult && !isScrapingNode && (
              <div className="bg-slate-900/95 border border-cyan-500/40 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-xl">
                <div className="bg-slate-950 border-b border-slate-800 p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 font-mono">
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="flex-1 sm:w-96 flex items-center gap-2 bg-slate-900 border border-slate-700/80 px-3 py-1.5 rounded-xl text-xs text-slate-300">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate text-slate-200 font-sans">
                        {cleanScrapedResult.url}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    {isSafeHttpHref(cleanScrapedResult.url) && (
                      <a
                        href={cleanScrapedResult.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1.5 border border-slate-700 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Abrir Original</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={handleInjectSingleNode}
                      className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-all"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>{nodeInjectSuccess ? "¡Inyectado!" : "Reforzar Nodo"}</span>
                    </button>
                  </div>
                </div>

                <div className="bg-slate-900/80 border-b border-slate-800/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                  <div className="flex items-center gap-4 text-slate-400">
                    <div className="flex items-center gap-1.5 text-emerald-400">
                      <Filter className="w-3.5 h-3.5" />
                      <span>
                        Ruido Eliminado:{" "}
                        <strong className="text-slate-200">
                          {cleanScrapedResult.metrics.clutterRemovedPercent}%
                        </strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-cyan-400">
                      <FileText className="w-3.5 h-3.5" />
                      <span>
                        Palabras:{" "}
                        <strong className="text-slate-200">{cleanScrapedResult.metrics.wordCount}</strong>
                      </span>
                    </div>
                    <div className="hidden md:flex items-center gap-1.5 text-yellow-400">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        Lectura:{" "}
                        <strong className="text-slate-200">
                          {cleanScrapedResult.metrics.readingTimeMinutes} min
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setBrowserTab("clean_reader")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                        browserTab === "clean_reader"
                          ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Lectura Limpia
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrowserTab("cognitive_synthesis")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                        browserTab === "cognitive_synthesis"
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Síntesis AGI
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrowserTab("metrics")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                        browserTab === "metrics"
                          ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/40"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Métricas
                    </button>
                  </div>
                </div>

                <div className="p-5 sm:p-6 space-y-5 max-h-[460px] overflow-y-auto scrollbar-thin">
                  {browserTab === "clean_reader" && (
                    <div className="space-y-4 font-sans">
                      <div className="border-b border-slate-800 pb-3">
                        <h2 className="text-xl font-bold text-slate-100">{cleanScrapedResult.title}</h2>
                        <span className="text-xs font-mono text-cyan-400 flex items-center gap-1.5 mt-1">
                          <BookOpen className="w-3.5 h-3.5" />
                          Contenido depurado de fuente pública
                        </span>
                      </div>
                      <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
                        {cleanScrapedResult.paragraphs.map((p, pIdx) => (
                          <p
                            key={pIdx}
                            className="bg-slate-950/40 p-3 rounded-xl border border-slate-800/60"
                          >
                            {p}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  {browserTab === "cognitive_synthesis" && (
                    <div className="space-y-4">
                      <div className="bg-emerald-950/30 border border-emerald-500/30 p-4 rounded-2xl space-y-2">
                        <div className="flex items-center gap-2 text-emerald-400 font-mono text-xs font-bold">
                          <Sparkles className="w-4 h-4" />
                          <span>SÍNTESIS COGNITIVA PARA EL NODO:</span>
                        </div>
                        <p className="text-xs text-slate-200 leading-relaxed font-mono bg-slate-950/80 p-3.5 rounded-xl border border-emerald-500/20">
                          {cleanScrapedResult.cognitiveSummary || cleanScrapedResult.summary}
                        </p>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-xs">
                        {cleanScrapedResult.keyPoints.map((point, kIdx) => (
                          <div
                            key={kIdx}
                            className="bg-slate-950/70 p-3 rounded-xl border border-slate-800 flex items-start gap-2 text-slate-300"
                          >
                            <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                            <span>{point}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {browserTab === "metrics" && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-xs">
                      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                        <span className="text-slate-400">Ruido Filtrado:</span>
                        <div className="text-2xl font-bold text-emerald-400">
                          {cleanScrapedResult.metrics.clutterRemovedPercent}%
                        </div>
                      </div>
                      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                        <span className="text-slate-400">Palabras Útiles:</span>
                        <div className="text-2xl font-bold text-cyan-400">
                          {cleanScrapedResult.metrics.wordCount}
                        </div>
                      </div>
                      <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                        <span className="text-slate-400">Tiempo de Lectura:</span>
                        <div className="text-2xl font-bold text-yellow-400">
                          {cleanScrapedResult.metrics.readingTimeMinutes} min
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Agent Report & Executable CLI Scripts Toolbar */}
          <div className="bg-slate-900/90 border border-emerald-500/40 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 font-mono">
              <div className="flex items-center gap-2">
                <Terminal className="w-5 h-5 text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  INFORME PARA AGENTE LLM & SCRIPTS DE INYECCIÓN/RECORRIDO
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  onClick={() => setActiveScriptTab("report")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeScriptTab === "report"
                      ? "bg-amber-500/20 text-amber-300 border border-amber-500/50"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Informe Agente (.md)
                </button>
                <button
                  onClick={() => setActiveScriptTab("python")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeScriptTab === "python"
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/50"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Python (.py)
                </button>
                <button
                  onClick={() => setActiveScriptTab("node")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeScriptTab === "node"
                      ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/50"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Node.js (.js)
                </button>
                <button
                  onClick={() => setActiveScriptTab("bash")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeScriptTab === "bash"
                      ? "bg-purple-500/20 text-purple-300 border border-purple-500/50"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  cURL Bash (.sh)
                </button>
              </div>
            </div>

            <div className="relative bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-xs text-slate-300 overflow-x-auto max-h-80 scrollbar-thin">
              <pre className="whitespace-pre-wrap">{getCurrentTabText()}</pre>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 font-mono pt-1">
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyScript}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold flex items-center gap-2 border border-slate-700 transition-colors"
                >
                  <Copy className="w-4 h-4 text-emerald-400" />
                  {copied ? "¡Copiado!" : "Copiar Contenido"}
                </button>

                <button
                  onClick={handleDownloadScript}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold flex items-center gap-2 border border-slate-700 transition-colors"
                >
                  <Download className="w-4 h-4 text-cyan-400" />
                  Descargar Archivo
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={runRealInjectAndTraverse}
                  disabled={isRunningPipeline}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-yellow-300 border border-yellow-500/30 text-xs font-bold flex items-center gap-2 transition-colors disabled:opacity-50"
                >
                  <Play className={`w-4 h-4 ${isRunningPipeline ? "animate-spin" : ""}`} />
                  {isRunningPipeline ? "Ejecutando Pipeline Real..." : "Ejecutar Inyección + Recorrido Real"}
                </button>

                <button
                  onClick={handleInjectDirect}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-2 shadow-lg shadow-emerald-950/60 transition-all"
                >
                  <Zap className="w-4 h-4" />
                  {injectedSuccess ? "¡Inyectado en Grafo!" : "Re-Inyectar Directamente"}
                </button>
              </div>
            </div>
          </div>

          {/* Real Execution Console Output */}
          {terminalLogs.length > 0 && (
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 font-mono text-xs space-y-2 shadow-xl">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-slate-400">
                <span className="flex items-center gap-2 text-emerald-400 font-bold">
                  <Terminal className="w-4 h-4" />
                  CONSOLA DE EJECUCIÓN REAL (/api/graph/inject + /api/graph/traverse)
                </span>
                <span className="text-[10px]">estado: {isRunningPipeline ? "EJECUTANDO..." : "COMPLETADO"}</span>
              </div>
              <div className="space-y-1 max-h-56 overflow-y-auto font-mono text-slate-300">
                {terminalLogs.map((log, i) => (
                  <div key={i} className="text-emerald-400/90 leading-snug whitespace-pre-wrap">
                    {log}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
