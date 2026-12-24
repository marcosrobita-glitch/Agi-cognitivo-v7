import React, { useEffect, useRef, useState } from "react";
import { Network, Options, Node, Edge } from "vis-network/standalone";
import {
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  Filter,
  Layers,
  Info,
  Download,
  Share2,
  CheckCircle2,
  Zap,
  Clock,
  Tag,
  Compass,
  FileCode,
  Layout
} from "lucide-react";
import { CognitiveNode } from "../types";

export interface InteractiveDagGraphVisualizerProps {
  nodes?: CognitiveNode[] | any[];
  edges?: any[];
  title?: string;
  subtitle?: string;
  height?: string;
  onNodeSelect?: (node: any) => void;
  showExportPyvis?: boolean;
}

const PARADIGM_COLORS: Record<string, { bg: string; border: string; text: string; label: string }> = {
  semantico: { bg: "#87CEFA", border: "#3b82f6", text: "#0f172a", label: "Semántico" },
  estructural: { bg: "#98FB98", border: "#22c55e", text: "#0f172a", label: "Estructural" },
  causal: { bg: "#FFA07A", border: "#f97316", text: "#0f172a", label: "Causal" },
  temporal: { bg: "#DDA0DD", border: "#a855f7", text: "#0f172a", label: "Temporal" },
  estadistico: { bg: "#F0E68C", border: "#eab308", text: "#0f172a", label: "Estadístico" },
  general: { bg: "#D3D3D3", border: "#64748b", text: "#0f172a", label: "General" }
};

export const InteractiveDagGraphVisualizer: React.FC<InteractiveDagGraphVisualizerProps> = ({
  nodes = [],
  edges = [],
  title = "Visualizador Interactivo de Grafo DAG de Conocimiento",
  subtitle = "Representación Merkle DAG con enlaces causales, paradigmas ontológicos y pesajes de confianza",
  height = "520px",
  onNodeSelect,
  showExportPyvis = true
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const networkRef = useRef<Network | null>(null);

  const [selectedNode, setSelectedNode] = useState<any | null>(null);
  const [layoutMode, setLayoutMode] = useState<"hierarchical" | "physics">("hierarchical");
  const [selectedParadigm, setSelectedParadigm] = useState<string>("all");
  const [searchFilter, setSearchFilter] = useState<string>("");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [copiedPyvis, setCopiedPyvis] = useState<boolean>(false);

  // Normalize incoming nodes to uniform CognitiveNode / DAG shape
  const processedData = React.useMemo(() => {
    if (!nodes || nodes.length === 0) return { visNodes: [], visEdges: [], rawNodesMap: new Map() };

    const rawNodesMap = new Map<string, any>();
    const cidToNodeMap = new Map<string, any>();

    nodes.forEach((n, idx) => {
      const id = String(n.id || n.cid || `node_${idx}`);
      const cid = n.cid || n.ipfs_hash || id;
      rawNodesMap.set(id, n);
      if (cid) cidToNodeMap.set(cid, n);
    });

    // Filter nodes by search and paradigm
    const filteredNodes = nodes.filter((n) => {
      const paradigm = (n.metadata?.paradigm || n.domain || "general").toLowerCase();
      const text = (n.input_data || n.label || n.topic || "").toLowerCase();
      
      const matchesParadigm = selectedParadigm === "all" || paradigm.includes(selectedParadigm);
      const matchesSearch = !searchFilter || text.includes(searchFilter.toLowerCase());

      return matchesParadigm && matchesSearch;
    });

    const visNodes: Node[] = filteredNodes.map((node, idx) => {
      const id = String(node.id || node.cid || `node_${idx}`);
      const rawText = node.input_data || node.label || node.topic || node.summary || `Nodo ${id}`;
      const labelText = rawText.length > 45 ? rawText.slice(0, 42) + "..." : rawText;
      const paradigm = (node.metadata?.paradigm || node.domain || "general").toLowerCase();
      const colorConfig = PARADIGM_COLORS[paradigm] || PARADIGM_COLORS.general;
      const confidence = typeof node.confidence === "number" ? node.confidence : 0.85;
      const processingTime = node.metadata?.processing_time_ms || node.processing_time || 120;
      const cid = node.cid || node.ipfs_hash || "CID_GENESIS";
      const tags = Array.isArray(node.tags) ? node.tags.join(", ") : "AGI, DAG";
      const pos = node.grid_position ? `[${node.grid_position.join(", ")}]` : "[10, 10]";
      const vector = Array.isArray(node.vector) ? `[${node.vector.map((v: number) => v.toFixed(2)).join(", ")}]` : "[0.5, 0.5, 0.5, 0.5]";

      const tooltipContent = `
        <div style="font-family: monospace; font-size: 11px; padding: 6px; color: #f8fafc; line-height: 1.5;">
          <b style="color: #38bdf8;">ID:</b> ${id}<br/>
          <b style="color: #4ade80;">Input:</b> ${rawText}<br/>
          <b style="color: #facc15;">Paradigma:</b> ${paradigm.toUpperCase()}<br/>
          <b style="color: #f43f5e;">Confianza:</b> ${(confidence * 100).toFixed(1)}%<br/>
          <b style="color: #a855f7;">Tiempo:</b> ${processingTime}ms<br/>
          <b style="color: #38bdf8;">Vector 4D:</b> ${vector}<br/>
          <b style="color: #cbd5e1;">Posición Grid:</b> ${pos}<br/>
          <b style="color: #34d399;">Tags:</b> ${tags}<br/>
          <b style="color: #a7f3d0;">CID IPFS:</b> ${cid}
        </div>
      `;

      return {
        id,
        label: labelText,
        title: tooltipContent,
        shape: "box",
        color: {
          background: colorConfig.bg,
          border: colorConfig.border,
          highlight: {
            background: "#ffffff",
            border: "#10b981"
          }
        },
        font: {
          color: colorConfig.text,
          size: 12,
          face: "monospace",
          bold: "true" as any
        },
        borderWidth: 2,
        margin: { top: 10, right: 10, bottom: 10, left: 10 },
        value: 15 + confidence * 25
      };
    });

    const visEdges: Edge[] = [];
    const addedEdgeKeys = new Set<string>();

    // 1. Build edges from parent_id / parent_cid links in nodes
    nodes.forEach((node, idx) => {
      const nodeId = String(node.id || node.cid || `node_${idx}`);
      const parentCidOrId = node.parent_id || node.parent_cid;

      if (parentCidOrId) {
        // Find parent node
        const parentNode = cidToNodeMap.get(parentCidOrId) || rawNodesMap.get(parentCidOrId);
        if (parentNode) {
          const parentId = String(parentNode.id || parentNode.cid);
          const key = `${parentId}->${nodeId}`;
          if (!addedEdgeKeys.has(key) && parentId !== nodeId) {
            addedEdgeKeys.add(key);
            const procTime = node.metadata?.processing_time_ms || 100;
            visEdges.push({
              from: parentId,
              to: nodeId,
              arrows: "to",
              color: { color: "#38bdf8", highlight: "#10b981" },
              width: Math.max(1.5, Math.min(5, procTime / 40)),
              title: `Latencia Causal: ${procTime}ms`
            });
          }
        }
      }
    });

    // 2. Add extra explicitly passed edges if any
    if (edges && edges.length > 0) {
      edges.forEach((e) => {
        const from = String(e.source_id || e.source || e.from || "");
        const to = String(e.target_id || e.target || e.to || "");
        const key = `${from}->${to}`;
        if (from && to && !addedEdgeKeys.has(key)) {
          addedEdgeKeys.add(key);
          visEdges.push({
            from,
            to,
            arrows: "to",
            color: { color: e.relationship_type === "inhibits" ? "#f43f5e" : "#a855f7", highlight: "#10b981" },
            width: e.weight ? Math.min(5, Math.max(1.5, Math.abs(e.weight) * 3)) : 2,
            title: e.relationship_type || e.label || "Relación Causal"
          });
        }
      });
    }

    return { visNodes, visEdges, rawNodesMap };
  }, [nodes, edges, selectedParadigm, searchFilter]);

  // Render Network Graph
  useEffect(() => {
    if (!containerRef.current) return;

    const options: Options = {
      nodes: {
        borderWidth: 2,
        shadow: true
      },
      edges: {
        arrows: {
          to: { enabled: true, scaleFactor: 0.6 }
        },
        smooth: {
          enabled: true,
          type: "cubicBezier",
          roundness: 0.4
        }
      },
      layout: layoutMode === "hierarchical"
        ? {
            hierarchical: {
              enabled: true,
              direction: "LR",
              sortMethod: "directed",
              nodeSpacing: 180,
              levelSeparation: 220
            }
          }
        : {
            hierarchical: { enabled: false }
          },
      physics: layoutMode === "hierarchical"
        ? {
            enabled: true,
            solver: "hierarchicalRepulsion",
            hierarchicalRepulsion: {
              centralGravity: 0.0,
              springLength: 180,
              springConstant: 0.01,
              nodeDistance: 200,
              damping: 0.09
            }
          }
        : {
            enabled: true,
            solver: "forceAtlas2Based",
            forceAtlas2Based: {
              gravitationalConstant: -50,
              centralGravity: 0.01,
              springLength: 100,
              springConstant: 0.08
            }
          },
      interaction: {
        hover: true,
        dragNodes: true,
        dragView: true,
        zoomView: true,
        tooltipDelay: 100
      }
    };

    const graphData = {
      nodes: processedData.visNodes,
      edges: processedData.visEdges
    };

    if (networkRef.current) {
      networkRef.current.destroy();
    }

    const net = new Network(containerRef.current, graphData, options);
    networkRef.current = net;

    // Node click event
    net.on("selectNode", (params) => {
      if (params.nodes && params.nodes.length > 0) {
        const nodeId = params.nodes[0];
        const rawNode = processedData.rawNodesMap.get(nodeId);
        if (rawNode) {
          setSelectedNode(rawNode);
          if (onNodeSelect) onNodeSelect(rawNode);
        }
      }
    });

    net.on("deselectNode", () => {
      setSelectedNode(null);
    });

    return () => {
      if (networkRef.current) {
        networkRef.current.destroy();
        networkRef.current = null;
      }
    };
  }, [processedData, layoutMode]);

  const handleResetView = () => {
    if (networkRef.current) {
      networkRef.current.fit({ animation: { duration: 600, easingFunction: "easeInOutQuad" } });
    }
  };

  const handleGeneratePyvisScript = () => {
    const pythonCode = `import json
from pyvis.network import Network

# Python PyVis Export Script generated from Cognitive AGI DAG
data = {
    "memory_nodes": ${JSON.stringify(nodes, null, 2)}
}

net = Network(
    notebook=False,
    height="900px",
    width="100%",
    directed=True,
    cdn_resources="remote",
    bgcolor="#020617",
    font_color="white"
)

cid_to_node = {node.get('cid', node.get('id')): node for node in data['memory_nodes']}

paradigm_colors = {
    'semantico': '#87CEFA',
    'estructural': '#98FB98',
    'causal': '#FFA07A',
    'temporal': '#DDA0DD',
    'estadistico': '#F0E68C',
    'general': '#D3D3D3'
}

for node in data['memory_nodes']:
    node_id = str(node.get('id', node.get('cid')))
    input_text = node.get('input_data', node.get('topic', 'Node'))[:60]
    paradigm = node.get('metadata', {}).get('paradigm', node.get('domain', 'general'))
    confidence = node.get('confidence', 0.9)
    processing_time = node.get('metadata', {}).get('processing_time_ms', 100)
    
    color = paradigm_colors.get(paradigm, '#D3D3D3')
    size = 40 + (confidence * 100)
    
    title = f"""
    <b>ID:</b> {node_id}<br>
    <b>Input:</b> {node.get('input_data', '')}<br>
    <b>Paradigma:</b> {paradigm}<br>
    <b>Confianza:</b> {confidence*100:.1f}%<br>
    <b>Tiempo:</b> {processing_time}ms<br>
    <b>CID:</b> {node.get('cid', '')}
    """

    net.add_node(
        node_id,
        label=input_text,
        title=title,
        color=color,
        value=size,
        shape="box",
        font={'size': 12, 'face': 'Arial'}
    )

for node in data['memory_nodes']:
    node_id = str(node.get('id', node.get('cid')))
    parent_cid = node.get('parent_id')
    if parent_cid and parent_cid in cid_to_node:
        parent_node = cid_to_node[parent_cid]
        parent_id = str(parent_node.get('id', parent_node.get('cid')))
        net.add_edge(parent_id, node_id, arrows='to')

net.set_options("""
{
  "physics": {
    "hierarchicalRepulsion": {
      "centralGravity": 0.0,
      "springLength": 200,
      "springConstant": 0.01,
      "nodeDistance": 250,
      "damping": 0.09
    },
    "solver": "hierarchicalRepulsion"
  },
  "layout": {
    "hierarchical": {
      "direction": "LR",
      "sortMethod": "directed"
    }
  }
}
""")

net.show("manus_knowledge_graph.html", notebook=False)
print("✅ ¡Grafo PyVis generado con éxito!")
`;

    navigator.clipboard.writeText(pythonCode);
    setCopiedPyvis(true);
    setTimeout(() => setCopiedPyvis(false), 3000);
  };

  return (
    <div
      className={`bg-slate-950 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden font-sans flex flex-col transition-all ${
        isFullscreen ? "fixed inset-4 z-50 max-h-[96vh]" : "w-full"
      }`}
    >
      {/* Top Banner Header */}
      <div className="p-4 bg-slate-900/90 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
            <Layout className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold font-mono text-slate-100 uppercase tracking-wider">
                {title}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                {nodes.length} NODOS DAG
              </span>
            </div>
            <p className="text-xs text-slate-400 font-mono mt-0.5">{subtitle}</p>
          </div>
        </div>

        {/* Control Toolbar */}
        <div className="flex items-center flex-wrap gap-2 text-xs font-mono">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filtrar nodo..."
              className="bg-slate-950 border border-slate-800 focus:border-emerald-500/60 text-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs outline-none w-36"
            />
          </div>

          {/* Layout Switcher */}
          <button
            onClick={() => setLayoutMode(layoutMode === "hierarchical" ? "physics" : "hierarchical")}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold flex items-center gap-1.5 transition-all"
            title="Alternar entre vista jerárquica L-R y vista física de repulsión"
          >
            <Compass className="w-3.5 h-3.5 text-cyan-400" />
            <span>{layoutMode === "hierarchical" ? "Jerárquico (L-R)" : "Física Libre"}</span>
          </button>

          {/* Reset Fit */}
          <button
            onClick={handleResetView}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
            title="Ajustar y Centrar Grafo"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          {/* Export PyVis Code */}
          {showExportPyvis && (
            <button
              onClick={handleGeneratePyvisScript}
              className={`px-3 py-1.5 rounded-xl border font-bold flex items-center gap-1.5 transition-all ${
                copiedPyvis
                  ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                  : "bg-amber-500/20 hover:bg-amber-500/30 border-amber-500/40 text-amber-300"
              }`}
              title="Copiar script Python con PyVis exacto para visualizar externamente"
            >
              {copiedPyvis ? <CheckCircle2 className="w-3.5 h-3.5" /> : <FileCode className="w-3.5 h-3.5" />}
              <span>{copiedPyvis ? "Script Copiado!" : "Copiar Script PyVis"}</span>
            </button>
          )}

          {/* Fullscreen Toggle */}
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
            title={isFullscreen ? "Restaurar tamaño" : "Pantalla Completa"}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Paradigm Legend Filter Bar */}
      <div className="px-4 py-2 bg-slate-950 border-b border-slate-800/80 flex items-center gap-2 overflow-x-auto scrollbar-none font-mono text-[11px]">
        <span className="text-slate-500 font-bold shrink-0 flex items-center gap-1">
          <Filter className="w-3 h-3 text-slate-400" /> Paradigmas:
        </span>

        <button
          onClick={() => setSelectedParadigm("all")}
          className={`px-2.5 py-1 rounded-lg border font-bold transition-all ${
            selectedParadigm === "all"
              ? "bg-emerald-500/20 border-emerald-400 text-emerald-300"
              : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
          }`}
        >
          Todos ({nodes.length})
        </button>

        {Object.entries(PARADIGM_COLORS).map(([key, item]) => (
          <button
            key={key}
            onClick={() => setSelectedParadigm(key)}
            className={`px-2.5 py-1 rounded-lg border font-bold flex items-center gap-1.5 transition-all ${
              selectedParadigm === key
                ? "bg-slate-800 border-emerald-400 text-white"
                : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
            }`}
          >
            <span
              className="w-2.5 h-2.5 rounded-full inline-block"
              style={{ backgroundColor: item.bg, borderColor: item.border, borderWidth: 1 }}
            />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* Canvas Area & Selected Node Inspector Grid */}
      <div className="relative flex-1 bg-slate-950 flex flex-col lg:flex-row overflow-hidden">
        {/* Interactive Network Container */}
        <div
          ref={containerRef}
          style={{ height: isFullscreen ? "calc(100vh - 150px)" : height }}
          className="w-full min-w-0 flex-1 relative overflow-hidden bg-slate-950/90 cursor-grab active:cursor-grabbing"
        />

        {/* Selected Node Drawer / Inspector Panel */}
        {selectedNode && (
          <div className="w-full lg:w-80 bg-slate-900/95 border-t lg:border-t-0 lg:border-l border-slate-800 p-4 font-mono text-xs space-y-3 overflow-y-auto max-h-[300px] lg:max-h-none shrink-0">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                <span className="font-extrabold text-slate-100 uppercase">Detalle del Nodo DAG</span>
              </div>
              <button
                onClick={() => setSelectedNode(null)}
                className="text-slate-500 hover:text-slate-300 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <div>
                <span className="text-[10px] text-slate-500 font-bold uppercase block">ID del Nodo:</span>
                <span className="text-emerald-400 font-bold">{selectedNode.id || selectedNode.cid}</span>
              </div>

              <div>
                <span className="text-[10px] text-slate-500 font-bold uppercase block">Entrada / Concepto:</span>
                <p className="text-slate-200 bg-slate-950 p-2 rounded-lg border border-slate-800 leading-relaxed font-sans text-xs">
                  {selectedNode.input_data || selectedNode.topic || selectedNode.label}
                </p>
              </div>

              {selectedNode.response_text && (
                <div>
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">Inferencia / Solución:</span>
                  <p className="text-slate-300 bg-slate-950 p-2 rounded-lg border border-slate-800 leading-relaxed text-[11px] max-h-32 overflow-y-auto">
                    {selectedNode.response_text || selectedNode.solution_path}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                  <span className="text-slate-500 block">Confianza:</span>
                  <span className="text-cyan-400 font-bold">
                    {((selectedNode.confidence || 0.9) * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="bg-slate-950 p-2 rounded-lg border border-slate-800">
                  <span className="text-slate-500 block">Paradigma:</span>
                  <span className="text-amber-400 font-bold uppercase">
                    {selectedNode.metadata?.paradigm || selectedNode.domain || "General"}
                  </span>
                </div>
              </div>

              {selectedNode.cid && (
                <div>
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">CID IPFS Inmutable:</span>
                  <code className="text-emerald-300 text-[10px] bg-slate-950 p-1.5 rounded block truncate border border-slate-800">
                    {selectedNode.cid || selectedNode.ipfs_hash}
                  </code>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Info Bar */}
      <div className="px-4 py-2 bg-slate-900/80 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
        <div className="flex items-center gap-2">
          <Info className="w-3.5 h-3.5 text-emerald-400" />
          <span>Arrastra los nodos para reestructurar la red o utiliza la rueda del ratón para hacer Zoom.</span>
        </div>
        <div className="hidden sm:flex items-center gap-3">
          <span className="text-emerald-400 font-bold">● Red Enlazada Dinámicamente</span>
        </div>
      </div>
    </div>
  );
};
