import React, { useState, useEffect } from "react";
import { CognitiveNode } from "../types";
import { Search, Tag, Clock, Database, ChevronRight, CheckCircle2, Shield, Layout, List, GitBranch, Sparkles } from "lucide-react";
import { InteractiveDagGraphVisualizer } from "./InteractiveDagGraphVisualizer";
import { CryptographicMemoryGraphViewer } from "./CryptographicMemoryGraphViewer";

interface MemoryNodeExplorerProps {
  onFetchNodes: (search?: string, tag?: string) => Promise<CognitiveNode[]>;
  initialViewMode?: "crypto_graph" | "graph" | "list";
}

export const MemoryNodeExplorer: React.FC<MemoryNodeExplorerProps> = ({ 
  onFetchNodes,
  initialViewMode = "crypto_graph"
}) => {
  const [nodes, setNodes] = useState<CognitiveNode[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"crypto_graph" | "graph" | "list">(initialViewMode);

  const loadNodes = async () => {
    setLoading(true);
    const data = await onFetchNodes(searchQuery || undefined, selectedTag || undefined);
    setNodes(data);
    setLoading(false);
  };

  useEffect(() => {
    loadNodes();
  }, [searchQuery, selectedTag]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Search Controls */}
      <div className="bg-slate-900/80 border border-teal-500/30 rounded-xl p-4 shadow-lg backdrop-blur-md space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-teal-500/10 border border-teal-500/30 text-teal-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 font-mono">
                EXPLORADOR DE NODOS DE MEMORIA
              </h2>
              <p className="text-xs text-slate-400">
                Histórico inmutable de razonamientos guardados con hashes CID y etiquetas de dominio.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs">
            <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800">
              <button
                onClick={() => setViewMode("crypto_graph")}
                className={`px-3 py-1 rounded-md font-bold flex items-center gap-1.5 transition-all ${
                  viewMode === "crypto_graph"
                    ? "bg-indigo-500/30 text-indigo-300 border border-indigo-500/50 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Shield className="w-3.5 h-3.5 text-indigo-400" />
                <span>Hitos Criptográficos (IndexedDB)</span>
              </button>
              <button
                onClick={() => setViewMode("graph")}
                className={`px-3 py-1 rounded-md font-bold flex items-center gap-1.5 transition-all ${
                  viewMode === "graph"
                    ? "bg-teal-500/20 text-teal-300 border border-teal-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Layout className="w-3.5 h-3.5" />
                <span>Grafo DAG Base</span>
              </button>
              <button
                onClick={() => setViewMode("list")}
                className={`px-3 py-1 rounded-md font-bold flex items-center gap-1.5 transition-all ${
                  viewMode === "list"
                    ? "bg-teal-500/20 text-teal-300 border border-teal-500/40"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Lista</span>
              </button>
            </div>

            <div className="text-xs text-slate-400 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800">
              Total: <strong className="text-teal-400">{nodes.length}</strong>
            </div>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-800 font-mono text-xs">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por palabra clave en pregunta o solución..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-teal-500/60"
            />
          </div>

          {selectedTag && (
            <button
              onClick={() => setSelectedTag(null)}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-teal-300 rounded-lg border border-slate-700 flex items-center gap-1"
            >
              Etiqueta: #{selectedTag} ✕
            </button>
          )}
        </div>
      </div>

      {/* Cryptographic Directed Graph, Base DAG Graph, or List View */}
      {viewMode === "crypto_graph" ? (
        <CryptographicMemoryGraphViewer />
      ) : viewMode === "graph" ? (
        <InteractiveDagGraphVisualizer
          nodes={nodes}
          title="Grafo Interactivo de Nodos de Memoria Cognitiva"
          subtitle="Estructura Merkle DAG de conceptos, vectores y enlaces causales"
          height="520px"
        />
      ) : (
        /* Nodes List */
        <div className="space-y-3">
        {loading ? (
          <div className="text-center py-12 font-mono text-xs text-slate-500">Cargando nodos de memoria...</div>
        ) : nodes.length > 0 ? (
          nodes.map((node) => {
            const isExpanded = expandedNodeId === node.id;

            return (
              <div
                key={node.id}
                className="bg-slate-900/90 border border-slate-800 hover:border-slate-700 rounded-xl p-4 shadow-lg transition-all space-y-3"
              >
                <div
                  onClick={() => setExpandedNodeId(isExpanded ? null : node.id)}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2 font-mono text-xs">
                    <ChevronRight className={`w-4 h-4 text-teal-400 transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                    <span className="font-bold text-slate-200 line-clamp-1">{node.input_data}</span>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-mono shrink-0">
                    <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">
                      {node.solution_path}
                    </span>
                    <span className="text-emerald-400 font-bold">{(node.confidence * 100).toFixed(0)}%</span>
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-3 border-t border-slate-800 space-y-3 font-mono text-xs">
                    <div className="bg-slate-950 p-3 rounded border border-slate-800 space-y-1">
                      <div className="text-[10px] text-teal-400 uppercase font-bold">CID de Memoria:</div>
                      <code className="text-slate-300 text-[11px]">{node.cid}</code>
                    </div>

                    <div className="bg-slate-950 p-3 rounded border border-slate-800 space-y-1">
                      <div className="text-[10px] text-emerald-400 uppercase font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Solución Registrada:
                      </div>
                      <p className="text-slate-200 text-xs font-sans whitespace-pre-wrap leading-relaxed">
                        {node.response_text}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {node.tags.map((tag, idx) => (
                        <button
                          key={idx}
                          onClick={() => setSelectedTag(tag)}
                          className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 hover:text-teal-300 text-[10px]"
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-8 text-center text-slate-500 font-mono text-xs">
            No se encontraron nodos de memoria registrados.
          </div>
        )}
      </div>
      )}
    </div>
  );
};
