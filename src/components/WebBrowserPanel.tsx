import React, { useState, useEffect } from "react";
import { 
  Globe, Search, ArrowRight, ExternalLink, RefreshCw, FileText, Code, 
  Shield, Layers, BookOpen, CheckCircle2, Sparkles, Filter, Activity, 
  Trash2, Eye, ShieldCheck, ChevronRight, Share2, Compass, AlertCircle
} from "lucide-react";
import { Knowledge3DGraphCanvas, KnowledgeGraph3DNode, KnowledgeGraph3DEdge } from "./Knowledge3DGraphCanvas";
import { ownerFetch } from "../utils/ownerSessionBridge";

interface CleanScrapedData {
  url: string;
  title: string;
  summary: string;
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

interface MassiveKnowledgeData {
  topic: string;
  domain: string;
  summary: string;
  facts: string[];
  nodes: KnowledgeGraph3DNode[];
  edges: KnowledgeGraph3DEdge[];
}

export const WebBrowserPanel: React.FC = () => {
  const [searchInput, setSearchInput] = useState("Redes Neuronales y Autovalores Cuaterniónicos");
  const [loading, setLoading] = useState(false);
  const [loadingScrape, setLoadingScrape] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Massive Knowledge & 3D Graph state
  const [knowledgeData, setKnowledgeData] = useState<MassiveKnowledgeData | null>(null);
  const [selectedNode, setSelectedNode] = useState<KnowledgeGraph3DNode | null>(null);

  // Clean Web Reader state
  const [cleanScrapedResult, setCleanScrapedResult] = useState<CleanScrapedData | null>(null);
  const [activeTab, setActiveTab] = useState<"3d_graph" | "reader" | "facts" | "raw">("3d_graph");

  // Initial auto-search on mount if no data yet
  useEffect(() => {
    handleSearchAndInject("Redes Neuronales y Autovalores Cuaterniónicos");
  }, []);

  const handleSearchAndInject = async (queryToSearch?: string) => {
    const q = (queryToSearch || searchInput).trim();
    if (!q) return;

    setLoading(true);
    setError(null);

    try {
      // 1. Inyección Masiva de Conocimiento (Genera el Grafo de Nodos y Aristas)
      const isUrl = q.startsWith("http://") || q.startsWith("https://");
      const topicForInjection = isUrl 
        ? q.replace(/https?:\/\/(?:www\.)?/, "").split("/")[0] 
        : q;

      const knowledgeRes = await ownerFetch("/api/knowledge/scrape_and_generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topicForInjection,
          domain: "tecnologia",
          depth: 18
        })
      });

      let extractedKnowledge: MassiveKnowledgeData | null = null;
      if (knowledgeRes.ok) {
        const kJson = await knowledgeRes.json();
        if (kJson.success && kJson.data) {
          extractedKnowledge = {
            topic: kJson.data.topic || topicForInjection,
            domain: kJson.data.domain || "tecnologia",
            summary: kJson.data.summary || `Extracción masiva de ${topicForInjection}`,
            facts: kJson.data.facts || [],
            nodes: (kJson.data.nodes || []).map((n: any, idx: number) => ({
              id: n.id || `node_${idx}`,
              label: n.name || n.label || `Concepto ${idx}`,
              concept: n.name || n.label,
              domain: n.domain || "tecnologia",
              value: typeof n.value === "number" ? n.value : 0.8,
              importance: typeof n.importance === "number" ? n.importance : 0.85,
              context: n.context || `Información contextual sobre ${n.name || topicForInjection}`,
              url: isUrl ? q : `https://es.wikipedia.org/wiki/${encodeURIComponent(n.name || topicForInjection)}`
            })),
            edges: (kJson.data.edges || []).map((e: any) => ({
              from: e.from,
              to: e.to,
              weight: e.weight || 0.8,
              label: e.label || "relación_semántica"
            }))
          };
          setKnowledgeData(extractedKnowledge);
          if (extractedKnowledge.nodes.length > 0) {
            setSelectedNode(extractedKnowledge.nodes[0]);
          }
        }
      }

      // 2. Scraping Limpio y Resumen del Sitio (Sin Publicidad)
      const targetUrlForScrape = isUrl ? q : (extractedKnowledge?.nodes[0]?.url || `https://es.wikipedia.org/wiki/${encodeURIComponent(q)}`);
      await fetchCleanScrape(targetUrlForScrape, topicForInjection);

    } catch (err: any) {
      console.error("Error al buscar y generar conocimiento masivo:", err);
      setError(err.message || "Error al procesar la búsqueda en la red");
    } finally {
      setLoading(false);
    }
  };

  const fetchCleanScrape = async (targetUrl: string, topicName?: string) => {
    setLoadingScrape(true);
    try {
      const scrapeRes = await ownerFetch("/api/web/scrape_clean", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: targetUrl,
          topic: topicName || searchInput
        })
      });

      if (scrapeRes.ok) {
        const scrapeJson = await scrapeRes.json();
        if (scrapeJson.success) {
          setCleanScrapedResult(scrapeJson);
        }
      }
    } catch (e: any) {
      console.warn("Fallo scraping limpio:", e);
    } finally {
      setLoadingScrape(false);
    }
  };

  const handleNodeClick = async (node: KnowledgeGraph3DNode) => {
    setSelectedNode(node);
    const targetUrl = node.url || `https://es.wikipedia.org/wiki/${encodeURIComponent(node.label || node.id)}`;
    await fetchCleanScrape(targetUrl, node.label);
    // Cambiar a la pestaña de lector limpio para visualizar el sitio sin propagandas y resumido
    setActiveTab("reader");
  };

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-4 space-y-4 font-mono text-slate-200">
      {/* Search Bar & Knowledge Injection Header */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
              <Globe className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <span>Navegador Web Cognitivo</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/30">
                  Inyección 3D & Modo Lectura Limpia
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Cada búsqueda genera el grafo 3D masivo de conocimiento y expone el contenido depurado sin publicidad ni anuncios.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Anti-Adware Activo</span>
            </span>
          </div>
        </div>

        {/* Search & URL Input Box */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearchAndInject()}
              placeholder="Ingresa un término o URL (ej: Rotación Cuaterniónica 4D, https://es.wikipedia.org/...)"
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950 border border-slate-700/80 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-all shadow-inner"
            />
          </div>

          <button
            onClick={() => handleSearchAndInject()}
            disabled={loading}
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 text-slate-950 text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 disabled:opacity-50"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Extrayendo Conocimiento...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Buscar & Inyectar</span>
              </>
            )}
          </button>
        </div>

        {/* Quick Presets */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 text-[11px]">Temas Populares:</span>
          {[
            "Rotación Cuaterniónica en 4D",
            "Tensores Merkle DAG en Redes Distribuidas",
            "Mapeo de Memoria Episódica en Grafos",
            "Hugging Face Modelos Destilados",
            "Wikipedia Inteligencia Artificial Cuántica"
          ].map((preset) => (
            <button
              key={preset}
              onClick={() => {
                setSearchInput(preset);
                handleSearchAndInject(preset);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-cyan-300 border border-slate-800 text-[11px] transition-all"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {/* Navigation Mode Tabs Bar */}
      <div className="flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 p-1.5 rounded-xl">
        <div className="flex items-center gap-1 text-xs">
          <button
            onClick={() => setActiveTab("3d_graph")}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
              activeTab === "3d_graph"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span>🪐 Grafo 3D Inyección Masiva</span>
            {knowledgeData && (
              <span className="text-[10px] bg-slate-950 px-1.5 py-0.2 rounded text-cyan-300">
                {knowledgeData.nodes.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("reader")}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
              activeTab === "reader"
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
            <span>📖 Lector Limpio (Sin Ads)</span>
            {cleanScrapedResult && (
              <span className="text-[10px] bg-emerald-950 px-1.5 py-0.2 rounded text-emerald-300 border border-emerald-500/40">
                -{cleanScrapedResult.metrics.clutterRemovedPercent}% Ruido
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("facts")}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
              activeTab === "facts"
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>💡 Hechos & Teoremas</span>
            {knowledgeData?.facts && (
              <span className="text-[10px] bg-slate-950 px-1.5 py-0.2 rounded text-amber-300">
                {knowledgeData.facts.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("raw")}
            className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
              activeTab === "raw"
                ? "bg-slate-700 text-slate-200 border border-slate-600 shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Code className="w-3.5 h-3.5" />
            <span>Diagnóstico</span>
          </button>
        </div>

        {cleanScrapedResult?.metrics && (
          <div className="hidden md:flex items-center gap-3 text-[11px] text-slate-400 pr-2">
            <span>Lectura: <strong>~{cleanScrapedResult.metrics.readingTimeMinutes} min</strong></span>
            <span>•</span>
            <span className="text-emerald-400"><strong>{cleanScrapedResult.metrics.clutterRemovedPercent}%</strong> ads eliminados</span>
          </div>
        )}
      </div>

      {/* Error state */}
      {error && (
        <div className="bg-rose-950/40 border border-rose-500/40 p-4 rounded-xl text-xs text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: 3D KNOWLEDGE GRAPH */}
      {activeTab === "3d_graph" && (
        <div className="space-y-3">
          {loading ? (
            <div className="h-[520px] bg-slate-900/60 border border-slate-800 rounded-2xl flex flex-col items-center justify-center gap-3 text-cyan-400">
              <RefreshCw className="w-8 h-8 animate-spin" />
              <div className="text-sm font-bold">Generando Grafo 3D de Inyección Masiva...</div>
              <p className="text-xs text-slate-400 max-w-sm text-center">
                Extrayendo conceptos clave, aristas causales y coordenadas 3D para navegación espacial.
              </p>
            </div>
          ) : knowledgeData && knowledgeData.nodes.length > 0 ? (
            <div className="space-y-3">
              <Knowledge3DGraphCanvas
                nodes={knowledgeData.nodes}
                edges={knowledgeData.edges}
                topicTitle={knowledgeData.topic}
                selectedNodeId={selectedNode?.id}
                onNodeSelect={handleNodeClick}
                height="560px"
              />

              {/* Summary Banner below 3D Graph */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-bold text-slate-200 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-cyan-400" />
                    <span>Resumen Conceptual del Grafo de Inyección:</span>
                  </div>
                  <p className="text-slate-300 text-[11px] leading-relaxed">
                    {knowledgeData.summary}
                  </p>
                </div>

                <button
                  onClick={() => setActiveTab("reader")}
                  className="px-4 py-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold hover:bg-emerald-500/30 transition-all flex items-center gap-2 whitespace-nowrap self-start sm:self-auto"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Ver en Lector Sin Publicidad</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="h-80 bg-slate-900/50 border border-slate-800 rounded-2xl flex flex-col items-center justify-center gap-2 text-slate-400">
              <Compass className="w-8 h-8 text-slate-600" />
              <div className="text-xs">No hay grafo 3D generado aún. Realiza una búsqueda arriba.</div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CLEAN AD-FREE READER VIEW */}
      {activeTab === "reader" && (
        <div className="space-y-4">
          {loadingScrape ? (
            <div className="h-96 bg-slate-900/60 border border-slate-800 rounded-2xl flex flex-col items-center justify-center gap-3 text-emerald-400">
              <RefreshCw className="w-8 h-8 animate-spin" />
              <div className="text-sm font-bold">Depurando sitio web y eliminando anuncios...</div>
              <p className="text-xs text-slate-400">Limpiando scripts, popups y sintetizando resumen ejecutivo.</p>
            </div>
          ) : cleanScrapedResult ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl space-y-4">
              {/* Reader Header */}
              <div className="bg-slate-950 p-5 border-b border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      0% Publicidad • Modo Lectura Puro
                    </span>
                    <span className="text-[10px] text-slate-400">
                      ~{cleanScrapedResult.metrics.readingTimeMinutes} min de lectura ({cleanScrapedResult.metrics.wordCount} palabras)
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setActiveTab("3d_graph")}
                      className="px-3 py-1.5 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-bold hover:bg-cyan-500/30 transition-all flex items-center gap-1.5"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Volver al Grafo 3D</span>
                    </button>

                    <a
                      href={cleanScrapedResult.url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition-all flex items-center gap-1.5 border border-slate-700"
                      title="Abrir URL original en pestaña externa"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Sitio Original</span>
                    </a>
                  </div>
                </div>

                <h1 className="text-xl sm:text-2xl font-black text-slate-100 tracking-tight">
                  {cleanScrapedResult.title}
                </h1>

                <div className="flex items-center gap-2 text-xs text-slate-400 truncate">
                  <span className="text-slate-500">Fuente:</span>
                  <span className="text-cyan-400 underline truncate">{cleanScrapedResult.url}</span>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-6">
                {/* Executive Summary Card */}
                <div className="bg-emerald-950/20 border border-emerald-500/30 rounded-xl p-4 sm:p-5 space-y-2">
                  <h3 className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    <span>Resumen Ejecutivo Depurado</span>
                  </h3>
                  <p className="text-sm text-slate-200 leading-relaxed font-sans font-medium">
                    {cleanScrapedResult.summary}
                  </p>
                </div>

                {/* Key Takeaways */}
                {cleanScrapedResult.keyPoints && cleanScrapedResult.keyPoints.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2 border-b border-slate-800 pb-2">
                      <CheckCircle2 className="w-4 h-4 text-cyan-400" />
                      <span>Puntos Clave Extraídos (Sin Distracciones):</span>
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {cleanScrapedResult.keyPoints.map((pt, idx) => (
                        <div 
                          key={idx}
                          className="bg-slate-950/80 border border-slate-800/80 rounded-xl p-3 flex items-start gap-2.5"
                        >
                          <span className="text-cyan-400 font-bold text-xs mt-0.5">•</span>
                          <span className="text-xs text-slate-300 font-sans leading-relaxed">{pt}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Main Article Body (Clean, structured paragraphs) */}
                <div className="space-y-4 pt-2">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800 pb-2 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span>Contenido Principal Depurado:</span>
                  </h3>

                  <div className="font-sans space-y-4 text-sm text-slate-300 leading-relaxed">
                    {cleanScrapedResult.paragraphs.map((p, idx) => (
                      <p key={idx} className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/40">
                        {p}
                      </p>
                    ))}
                  </div>
                </div>

                {/* Efficiency Badge */}
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex items-center justify-between text-xs text-slate-400">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Se filtraron rastreadores publicitarios, bloques de anuncios y popups.</span>
                  </div>
                  <span className="font-bold text-emerald-400">
                    {cleanScrapedResult.metrics.clutterRemovedPercent}% de ruido descartado
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="h-72 bg-slate-900/50 border border-slate-800 rounded-2xl flex flex-col items-center justify-center gap-2 text-slate-400">
              <BookOpen className="w-8 h-8 text-slate-600" />
              <div className="text-xs">Selecciona un nodo del grafo 3D o ingresa una búsqueda para leer su contenido limpio.</div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: EXTRACTED FACTS & THEOREMS */}
      {activeTab === "facts" && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Hechos y Reglas Extraídas del Dominio</span>
            </h3>
            <span className="text-xs text-slate-400">
              {knowledgeData?.facts?.length || 0} postulados
            </span>
          </div>

          {knowledgeData?.facts && knowledgeData.facts.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {knowledgeData.facts.map((fact, idx) => (
                <div 
                  key={idx}
                  className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex items-start gap-3"
                >
                  <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 font-bold text-xs flex items-center justify-center flex-shrink-0">
                    {idx + 1}
                  </span>
                  <p className="text-xs text-slate-300 font-sans leading-relaxed">
                    {fact}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-500">
              No hay hechos estructurados para el tema actual.
            </div>
          )}
        </div>
      )}

      {/* TAB 4: RAW & DIAGNOSTICS */}
      {activeTab === "raw" && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between text-xs border-b border-slate-800 pb-2">
            <span className="font-bold text-slate-300">Texto Extraído Puro:</span>
            <span className="text-slate-500">{cleanScrapedResult?.metrics.cleanBytes || 0} bytes limpios</span>
          </div>

          <pre className="w-full h-80 bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs text-slate-300 overflow-auto font-mono whitespace-pre-wrap">
            {cleanScrapedResult?.cleanText || "No hay texto depurado disponible."}
          </pre>
        </div>
      )}
    </div>
  );
};
