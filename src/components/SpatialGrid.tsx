import React, { useState, useEffect } from "react";
import { CognitiveNode } from "../types";
import { Grid, Layers, Eye, Search, X, CheckCircle2, Clock, Sparkles } from "lucide-react";

interface SpatialGridProps {
  gridData: Record<string, CognitiveNode[]> | null;
  totalNodes: number;
  onRefreshGrid: () => void;
}

export const SpatialGrid: React.FC<SpatialGridProps> = ({
  gridData,
  totalNodes,
  onRefreshGrid,
}) => {
  const [selectedCellKey, setSelectedCellKey] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<CognitiveNode | null>(null);
  const [filterQuery, setFilterQuery] = useState("");

  const getCellDensity = (key: string) => {
    if (!gridData || !gridData[key]) return 0;
    return gridData[key].length;
  };

  const getCellColor = (count: number) => {
    if (count === 0) return "bg-slate-950/80 border-slate-900 hover:border-slate-700";
    if (count === 1) return "bg-emerald-950/80 border-emerald-500/50 text-emerald-400 hover:bg-emerald-900/80 shadow-[0_0_8px_rgba(16,185,129,0.2)]";
    if (count <= 3) return "bg-cyan-950/80 border-cyan-500/60 text-cyan-300 hover:bg-cyan-900/80 shadow-[0_0_12px_rgba(6,182,212,0.3)]";
    return "bg-purple-950/90 border-purple-400 text-purple-200 hover:bg-purple-900/90 shadow-[0_0_15px_rgba(168,85,247,0.4)] animate-pulse";
  };

  const selectedCellNodes = selectedCellKey && gridData ? gridData[selectedCellKey] || [] : [];

  return (
    <div className="space-y-6">
      {/* Top Info Banner */}
      <div className="bg-slate-900/80 border border-cyan-500/30 rounded-xl p-4 shadow-lg backdrop-blur-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
            <Grid className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-100 font-mono">
              MATRIZ DE MEMORIA ESPACIAL 20x20
            </h2>
            <p className="text-xs text-slate-400">
              Mapeo de hiperespacio semántico derivado de la vectorización 4D de soluciones generadas por Gemini.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs">
          <div className="px-3 py-1.5 bg-slate-950 rounded-lg border border-slate-800 text-slate-300">
            Nodos Totales: <strong className="text-cyan-400 font-bold">{totalNodes}</strong>
          </div>
          <button
            onClick={onRefreshGrid}
            className="px-3 py-1.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 rounded-lg font-bold transition-all"
          >
            Actualizar Matriz
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 20x20 Matrix Grid View */}
        <div className="lg:col-span-2 bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow-xl flex flex-col items-center justify-center">
          <div className="w-full flex items-center justify-between text-xs font-mono text-slate-400 mb-2">
            <span>Coordenadas X [0..19] &rarr;</span>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-slate-900 border border-slate-700 rounded-sm" /> Vacío</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-emerald-500 rounded-sm" /> 1 Nodo</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-cyan-500 rounded-sm" /> 2-3 Nodos</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 bg-purple-500 rounded-sm" /> 4+ Nodos</span>
            </div>
          </div>

          <div className="grid grid-cols-20 gap-1 w-full max-w-2xl aspect-square p-2 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
            {Array.from({ length: 20 }).map((_, y) =>
              Array.from({ length: 20 }).map((_, x) => {
                const cellKey = `${x}_${y}`;
                const count = getCellDensity(cellKey);
                const isSelected = selectedCellKey === cellKey;

                return (
                  <button
                    key={cellKey}
                    onClick={() => {
                      setSelectedCellKey(cellKey);
                      if (gridData && gridData[cellKey] && gridData[cellKey].length > 0) {
                        setSelectedNode(gridData[cellKey][0]);
                      } else {
                        setSelectedNode(null);
                      }
                    }}
                    title={`Coordenada [${x}, ${y}] - ${count} nodo(s)`}
                    className={`aspect-square rounded-[2px] text-[9px] font-mono flex items-center justify-center transition-all cursor-pointer border ${getCellColor(
                      count
                    )} ${isSelected ? "ring-2 ring-white z-10 scale-110" : ""}`}
                  >
                    {count > 0 ? count : ""}
                  </button>
                );
              })
            )}
          </div>

          <div className="w-full flex items-center justify-between text-xs font-mono text-slate-500 mt-2">
            <span>&darr; Coordenadas Y [0..19]</span>
            <span>Haz clic en cualquier celda para inspeccionar los nodos almacenados.</span>
          </div>
        </div>

        {/* Selected Cell Inspector Sidebar */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow-xl flex flex-col">
          <h3 className="text-xs font-mono font-bold text-cyan-300 uppercase tracking-wider mb-3 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-cyan-400" />
              Inspector de Celda {selectedCellKey ? `[${selectedCellKey.replace('_', ', ')}]` : ""}
            </span>
            {selectedCellKey && (
              <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-500/40 text-[10px]">
                {selectedCellNodes.length} Nodos
              </span>
            )}
          </h3>

          {selectedCellKey ? (
            selectedCellNodes.length > 0 ? (
              <div className="flex-1 flex flex-col space-y-4">
                {/* Node Selector tabs if multiple */}
                {selectedCellNodes.length > 1 && (
                  <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-slate-800">
                    {selectedCellNodes.map((n, i) => (
                      <button
                        key={n.id}
                        onClick={() => setSelectedNode(n)}
                        className={`px-2 py-1 rounded text-[10px] font-mono whitespace-nowrap border ${
                          selectedNode?.id === n.id
                            ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/50"
                            : "bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700"
                        }`}
                      >
                        Nodo #{i + 1} ({n.solution_path})
                      </button>
                    ))}
                  </div>
                )}

                {/* Node Details view */}
                {selectedNode && (
                  <div className="space-y-3 font-mono text-xs flex-1 overflow-y-auto pr-1">
                    <div className="bg-slate-950 p-2.5 rounded border border-slate-800 space-y-1">
                      <div className="text-[10px] text-slate-500 uppercase">CID Hash Hashable</div>
                      <div className="text-slate-200 text-[11px] truncate">{selectedNode.cid}</div>
                    </div>

                    <div className="bg-slate-950 p-2.5 rounded border border-slate-800 space-y-1">
                      <div className="text-[10px] text-cyan-400 uppercase font-bold flex items-center justify-between">
                        <span>Consulta Ingresada</span>
                        <span className="text-slate-500 font-normal">{new Date(selectedNode.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <p className="text-slate-200 text-xs font-sans">{selectedNode.input_data}</p>
                    </div>

                    <div className="bg-slate-950 p-2.5 rounded border border-slate-800 space-y-1">
                      <div className="text-[10px] text-emerald-400 uppercase font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Estrategia: {selectedNode.solution_path}
                      </div>
                      <p className="text-slate-300 text-xs font-sans line-clamp-6">{selectedNode.response_text}</p>
                    </div>

                    <div className="flex items-center justify-between bg-slate-950 p-2 rounded border border-slate-800 text-[11px]">
                      <span className="text-slate-400">Certeza Gemini:</span>
                      <strong className="text-emerald-400 font-bold">{(selectedNode.confidence * 100).toFixed(0)}%</strong>
                    </div>

                    <div className="flex flex-wrap gap-1">
                      {selectedNode.tags.map((t, idx) => (
                        <span key={idx} className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px]">
                          #{t}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-slate-500 font-mono text-xs">
                <Layers className="w-8 h-8 text-slate-700 mb-2" />
                <p>La celda [{selectedCellKey.replace('_', ', ')}] está actualmente vacía en la matriz.</p>
              </div>
            )
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-slate-500 font-mono text-xs">
              <Eye className="w-8 h-8 text-slate-700 mb-2" />
              <p>Haz clic en cualquier punto de la matriz 20x20 para inspeccionar la estructura de memoria.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
