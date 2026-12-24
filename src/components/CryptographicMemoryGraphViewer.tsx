import React, { useState, useEffect } from "react";
import { 
  Shield, Database, GitCommit, GitBranch, ArrowRight, CheckCircle2, 
  Search, RefreshCw, Download, Trash2, Key, Layers, Activity, 
  Sparkles, Lock, ExternalLink, HelpCircle, Code2, Compass, AlertCircle
} from "lucide-react";
import { 
  cryptographicMemoryGraph, 
  CryptographicMilestoneNode, 
  MilestoneDirectedEdge, 
  DirectedGraphExport,
  EmergentVariableResolution
} from "../engine/cryptographicMemoryGraph";

export const CryptographicMemoryGraphViewer: React.FC = () => {
  const [graphData, setGraphData] = useState<DirectedGraphExport>({
    dbName: "CryptographicMemoryGraph_DB",
    version: 1,
    exportTimestamp: Date.now(),
    nodesCount: 0,
    edgesCount: 0,
    nodes: [],
    edges: [],
    adjacencyList: {}
  });

  const [selectedNode, setSelectedNode] = useState<CryptographicMilestoneNode | null>(null);
  const [searchVarQuery, setSearchVarQuery] = useState("");
  const [selectedStrategy, setSelectedStrategy] = useState<string>("all");
  const [lineageMode, setLineageMode] = useState(false);
  const [lineageNodes, setLineageNodes] = useState<CryptographicMilestoneNode[]>([]);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = cryptographicMemoryGraph.subscribe((newGraph) => {
      setGraphData(newGraph);
      if (newGraph.nodes.length > 0 && !selectedNode) {
        setSelectedNode(newGraph.nodes[0]);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(id);
    setTimeout(() => setCopiedHash(null), 2000);
  };

  const handleShowLineage = (nodeId: string) => {
    const lin = cryptographicMemoryGraph.getLineage(nodeId);
    setLineageNodes(lin);
    setLineageMode(true);
  };

  const handleExportJson = () => {
    const jsonStr = cryptographicMemoryGraph.exportGraphJson();
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cryptographic_memory_graph_epoch_${graphData.nodesCount}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClearGraph = async () => {
    if (confirm("¿Estás seguro de que deseas reiniciar el Grafo Criptográfico en IndexedDB?")) {
      await cryptographicMemoryGraph.clearGraph();
      setSelectedNode(null);
      setLineageMode(false);
    }
  };

  // Filtrado de nodos
  const filteredNodes = graphData.nodes.filter(node => {
    // Filtro por estrategia
    if (selectedStrategy !== "all" && node.variableResolutionMetadata.overallStrategy !== selectedStrategy) {
      return false;
    }

    // Filtro por búsqueda de variable o prompt
    if (searchVarQuery.trim()) {
      const q = searchVarQuery.toLowerCase();
      const inPrompt = node.prompt.toLowerCase().includes(q);
      const inResp = node.responseText.toLowerCase().includes(q);
      const inVar = node.variableResolutionMetadata.resolvedVariablesList.some(
        v => v.variableName.toLowerCase().includes(q) || JSON.stringify(v.resolvedState).toLowerCase().includes(q)
      );
      return inPrompt || inResp || inVar;
    }

    return true;
  });

  const getStrategyBadge = (strategy: string) => {
    switch (strategy) {
      case "CUATERNIONIC_MINIMIZATION":
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-purple-500/20 text-purple-300 border border-purple-500/40">Cuaternión 4D S^3</span>;
      case "SYMBOLIC_INVARIANT_EVAL":
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">Invariante Simbólico</span>;
      case "NEURAL_CONSENSUS":
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">Consenso Neuronal</span>;
      case "TOTAL_FILTER_CONVERGENCE":
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/20 text-amber-300 border border-amber-500/40">Filtro Total Convergente</span>;
      case "MULTIMODAL_VLM_GROUNDING":
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-blue-500/20 text-blue-300 border border-blue-500/40">Anclaje VLM Multimodal</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700">{strategy}</span>;
    }
  };

  return (
    <div className="space-y-6 text-slate-200">
      {/* Top Banner: Cryptographic Directed Graph Overview */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-950 to-indigo-950/40 border border-indigo-500/40 rounded-2xl p-5 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl -z-10" />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 text-[10px] font-mono uppercase tracking-widest font-black flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-indigo-400" />
                IndexedDB Directed Graph
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-mono">
                SHA-256 Merkle DAG
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[10px] font-mono">
                Variables Emergentes
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black tracking-tight text-white flex items-center gap-2">
              Grafo Criptográfico de Memoria (CryptographicMemoryGraph)
            </h2>
            <p className="text-xs md:text-sm text-slate-400 max-w-3xl mt-1 leading-relaxed">
              Cada interacción exitosa captura un <strong>hito criptográfico</strong> (hash de resolución del estado de variables y prompt) persistido en <strong>IndexedDB</strong> en una estructura de grafo dirigida. Cada nodo preserva metadatos exactos de cómo se resolvieron variables emergentes y transicionaron causalmente.
            </p>
          </div>

          {/* Quick Metrics & Actions */}
          <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 text-center min-w-[95px]">
              <span className="text-[10px] font-mono text-slate-500 block uppercase">Nodos DAG</span>
              <span className="text-lg font-black font-mono text-indigo-400">
                {graphData.nodesCount}
              </span>
              <span className="text-[9px] text-slate-400 block">En IndexedDB</span>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 text-center min-w-[95px]">
              <span className="text-[10px] font-mono text-slate-500 block uppercase">Aristas</span>
              <span className="text-lg font-black font-mono text-cyan-400">
                {graphData.edgesCount}
              </span>
              <span className="text-[9px] text-slate-400 block">Enlaces Causales</span>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                onClick={handleExportJson}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-indigo-400 text-slate-200 text-xs font-mono font-bold rounded-lg flex items-center gap-1.5 transition-all shadow"
                title="Exportar todo el grafo dirigido en formato JSON"
              >
                <Download className="w-3.5 h-3.5 text-indigo-400" />
                <span>Exportar JSON</span>
              </button>

              <button
                onClick={handleClearGraph}
                className="px-3 py-1.5 bg-slate-900 hover:bg-red-950/40 border border-slate-700 hover:border-red-500/50 text-slate-400 hover:text-red-300 text-xs font-mono rounded-lg flex items-center gap-1.5 transition-all"
                title="Reiniciar grafo en IndexedDB"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Reiniciar</span>
              </button>
            </div>
          </div>
        </div>

        {/* Search & Strategy Filter Bar */}
        <div className="mt-4 pt-4 border-t border-slate-800/80 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs font-mono">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchVarQuery}
              onChange={(e) => setSearchVarQuery(e.target.value)}
              placeholder="Buscar por variable emergente, concepto o prompt..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-400 text-[11px] whitespace-nowrap">Estrategia:</span>
            <select
              value={selectedStrategy}
              onChange={(e) => setSelectedStrategy(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-xs focus:outline-none focus:border-indigo-500"
            >
              <option value="all">Todas las Estrategias</option>
              <option value="CUATERNIONIC_MINIMIZATION">Cuaternión 4D S^3</option>
              <option value="SYMBOLIC_INVARIANT_EVAL">Invariante Simbólico</option>
              <option value="NEURAL_CONSENSUS">Consenso Neuronal</option>
              <option value="TOTAL_FILTER_CONVERGENCE">Filtro Total Convergente</option>
              <option value="MULTIMODAL_VLM_GROUNDING">Anclaje VLM Multimodal</option>
              <option value="DIRECTED_TRANSITION_EQUILIBRIUM">Equilibrio Dirigido (Génesis)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Grid: Directed Graph Explorer + Node Metadata Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Directed Milestone Nodes Stream (5 Cols) */}
        <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold flex items-center gap-2">
                <GitCommit className="w-4 h-4 text-indigo-400" />
                Hitos Criptográficos Ordenados ({filteredNodes.length})
              </h3>
              {lineageMode && (
                <button
                  onClick={() => setLineageMode(false)}
                  className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-mono border border-indigo-500/40 hover:bg-indigo-500/30"
                >
                  ✕ Salir de Linaje
                </button>
              )}
            </div>

            {/* List of nodes */}
            <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1 text-xs font-mono scrollbar-thin">
              {(lineageMode ? lineageNodes : filteredNodes).map((node, idx) => {
                const isSelected = selectedNode?.id === node.id;
                const hasChildren = node.childIds.length > 0;
                const hasParents = node.parentIds.length > 0;

                return (
                  <div
                    key={node.id}
                    onClick={() => setSelectedNode(node)}
                    className={`p-3 rounded-xl border transition-all cursor-pointer relative overflow-hidden ${
                      isSelected
                        ? "bg-indigo-950/40 border-indigo-400 shadow-md shadow-indigo-500/10"
                        : "bg-slate-950/70 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    {/* Top Row: Epoch, Prompt Summary, Timestamp */}
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px] font-bold">
                          Época #{node.epoch}
                        </span>
                        <span className="font-bold text-slate-200 line-clamp-1 max-w-[200px]" title={node.prompt}>
                          {node.prompt}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500 shrink-0">
                        {new Date(node.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </div>

                    {/* Hash & Directed Links Summary */}
                    <div className="flex items-center justify-between text-[10px] text-slate-400 bg-black/40 px-2 py-1 rounded border border-slate-800/80 mb-2">
                      <span className="font-mono text-indigo-300 truncate">
                        Hash: {node.milestoneHash.slice(0, 16)}...
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {hasParents && <span className="text-slate-400">↑ {node.parentIds.length}</span>}
                        {hasChildren && <span className="text-cyan-400">↓ {node.childIds.length}</span>}
                      </div>
                    </div>

                    {/* Strategy & Variable badges */}
                    <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-slate-800/60 text-[10px]">
                      {getStrategyBadge(node.variableResolutionMetadata.overallStrategy)}
                      <span className="text-emerald-400 font-bold">
                        {(node.variableResolutionMetadata.cognitiveCoherence * 100).toFixed(0)}% Coherencia
                      </span>
                    </div>
                  </div>
                );
              })}

              {filteredNodes.length === 0 && (
                <div className="text-center py-12 text-slate-500 font-mono text-xs">
                  No se encontraron hitos criptográficos con los filtros actuales.
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>Almacenamiento: IndexedDB (ObjectStore: <code>milestone_nodes</code>)</span>
            <span className="text-emerald-400 font-bold">Inmutable ✓</span>
          </div>
        </div>

        {/* Right Column: Detailed Emergent Variable Resolution & Merkle Proof Inspector (7 Cols) */}
        <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between">
          {selectedNode ? (
            <div className="space-y-4">
              {/* Header of Selected Node */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 text-xs font-mono font-bold">
                      Hito Criptográfico #{selectedNode.epoch}
                    </span>
                    <span className="text-xs text-slate-400 font-mono">
                      ID: {selectedNode.id}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white font-mono line-clamp-1">
                    "{selectedNode.prompt}"
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleShowLineage(selectedNode.id)}
                    className="px-3 py-1.5 bg-indigo-950/60 hover:bg-indigo-900/60 border border-indigo-500/40 text-indigo-300 text-xs font-mono font-bold rounded-lg flex items-center gap-1.5 transition-all"
                    title="Rastrear linaje causal directo hacia el nodo Génesis"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>Linaje Causal</span>
                  </button>
                </div>
              </div>

              {/* Resolution Strategy & Macro Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 block uppercase">Estrategia</span>
                  <span className="font-bold text-indigo-300 truncate block mt-0.5" title={selectedNode.variableResolutionMetadata.overallStrategy}>
                    {selectedNode.variableResolutionMetadata.overallStrategy.replace(/_/g, " ")}
                  </span>
                </div>

                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 block uppercase">Reducción Entropía</span>
                  <span className="font-bold text-emerald-400 block mt-0.5">
                    ΔH: -{(selectedNode.variableResolutionMetadata.entropyReduction * 100).toFixed(0)}%
                  </span>
                </div>

                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 block uppercase">Vector 4D S^3</span>
                  <span className="font-bold text-cyan-300 block mt-0.5 truncate" title={`[${selectedNode.variableResolutionMetadata.quaternionOrientation.join(", ")}]`}>
                    [{selectedNode.variableResolutionMetadata.quaternionOrientation.map(v => v.toFixed(2)).join(", ")}]
                  </span>
                </div>

                <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-[10px] text-slate-500 block uppercase">Latencia / Proveedor</span>
                  <span className="font-bold text-amber-300 block mt-0.5 truncate">
                    {selectedNode.variableResolutionMetadata.executionTimeMs}ms • {selectedNode.variableResolutionMetadata.providerOrEngine}
                  </span>
                </div>
              </div>

              {/* CORE REQUIREMENT: Detailed Metadata on how EMERGENT VARIABLES were resolved */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-mono uppercase tracking-wider text-emerald-400 font-bold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Resolución de Variables Emergentes (Metadatos de Nodo)
                  </h4>
                  <span className="text-[11px] font-mono text-slate-400">
                    {selectedNode.variableResolutionMetadata.resolvedVariablesList.length} variables registradas
                  </span>
                </div>

                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1 text-xs font-mono scrollbar-thin">
                  {selectedNode.variableResolutionMetadata.resolvedVariablesList.map((vr, vIdx) => (
                    <div 
                      key={vIdx}
                      className="bg-slate-950/90 border border-slate-800/90 p-3 rounded-xl space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-emerald-300">{vr.variableName}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                            {vr.resolutionStrategy}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-cyan-400 font-bold text-[11px]">
                            Δ {((vr.deltaScore) * 100).toFixed(0)}%
                          </span>
                          {vr.invariantPreserved && (
                            <span className="flex items-center gap-1 text-[10px] text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" /> Invariante OK
                            </span>
                          )}
                        </div>
                      </div>

                      {/* State transition */}
                      <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-900/60 p-2 rounded-lg border border-slate-800">
                        <div>
                          <span className="text-slate-500 text-[10px] block">Estado Inicial:</span>
                          <span className="text-slate-400 truncate block">
                            {typeof vr.initialState === "object" ? JSON.stringify(vr.initialState) : String(vr.initialState)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 text-[10px] block">Estado Resuelto:</span>
                          <span className="text-emerald-300 truncate block font-bold">
                            {typeof vr.resolvedState === "object" ? JSON.stringify(vr.resolvedState) : String(vr.resolvedState)}
                          </span>
                        </div>
                      </div>

                      {/* Explanation of resolution */}
                      <p className="text-[11px] text-slate-400 leading-relaxed font-sans pt-0.5">
                        💡 <strong>Mecanismo de resolución:</strong> {vr.reasoning}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Cryptographic Hashes & Merkle Proof */}
              <div className="bg-slate-950 p-3.5 rounded-xl border border-slate-800 space-y-2 font-mono text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-indigo-400 font-bold flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-indigo-400" />
                    Prueba Criptográfica Merkle DAG:
                  </span>
                  <span className="text-[10px] text-slate-500">
                    CID: {selectedNode.cid}
                  </span>
                </div>

                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between bg-slate-900/80 p-2 rounded border border-slate-800">
                    <div className="truncate pr-2">
                      <span className="text-slate-500 text-[10px] block">Hash del Hito (Prompt + Variables Resueltas):</span>
                      <code className="text-emerald-300 font-bold text-[10px]">{selectedNode.milestoneHash}</code>
                    </div>
                    <button
                      onClick={() => handleCopy(selectedNode.milestoneHash, "milestoneHash")}
                      className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] rounded shrink-0"
                    >
                      {copiedHash === "milestoneHash" ? "Copiado!" : "Copiar"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px]">
                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-500 block">Padres Directos (Aristas Inbound):</span>
                      <span className="text-slate-300">
                        {selectedNode.parentIds.length > 0 ? selectedNode.parentIds.join(", ") : "Génesis (Raíz sin padres)"}
                      </span>
                    </div>

                    <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                      <span className="text-slate-500 block">Sucesores Directos (Aristas Outbound):</span>
                      <span className="text-cyan-300">
                        {selectedNode.childIds.length > 0 ? selectedNode.childIds.join(", ") : "Hito hoja (Último resuelto)"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Solution Preview Snippet */}
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <span className="text-[10px] text-slate-500 font-mono block mb-1">
                  Respuesta Final del Sistema Registrada:
                </span>
                <p className="text-xs text-slate-300 line-clamp-3 leading-relaxed font-sans">
                  {selectedNode.responseText}
                </p>
              </div>
            </div>
          ) : (
            <div className="text-center py-24 text-slate-500 font-mono text-xs">
              Selecciona un hito de la lista para inspeccionar sus metadatos de resolución de variables y su prueba criptográfica.
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
