import React, { useEffect, useRef, useState } from "react";
import { 
  RotateCcw, ZoomIn, ZoomOut, Maximize2, Minimize2, Play, Pause, 
  ExternalLink, Sparkles, Layers, Compass, BookOpen, ShieldCheck, Info
} from "lucide-react";

export interface KnowledgeGraph3DNode {
  id: string;
  label: string;
  value?: number;
  domain?: string;
  concept?: string;
  context?: string;
  url?: string;
  importance?: number;
  facts?: string[];
}

export interface KnowledgeGraph3DEdge {
  from: string;
  to: string;
  weight?: number;
  label?: string;
}

interface Knowledge3DGraphCanvasProps {
  nodes: KnowledgeGraph3DNode[];
  edges: KnowledgeGraph3DEdge[];
  topicTitle?: string;
  onNodeSelect?: (node: KnowledgeGraph3DNode) => void;
  selectedNodeId?: string | null;
  height?: string;
}

interface Internal3DNode extends KnowledgeGraph3DNode {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: string;
  radius: number;
  screenX: number;
  screenY: number;
  screenRadius: number;
  projZ: number;
  pulsePhase: number;
}

const CLUSTER_COLORS: Record<string, string> = {
  tecnologia: "#06b6d4",
  ciencia: "#10b981",
  matematica: "#8b5cf6",
  filosofia: "#f59e0b",
  medicina: "#ef4444",
  general: "#38bdf8",
  redes: "#0284c7",
  distribuidos: "#14b8a6"
};

export const Knowledge3DGraphCanvas: React.FC<Knowledge3DGraphCanvasProps> = ({
  nodes,
  edges,
  topicTitle = "Grafo de Inyección Masiva de Conocimiento",
  onNodeSelect,
  selectedNodeId,
  height = "520px"
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [hoveredNode, setHoveredNode] = useState<Internal3DNode | null>(null);
  const [selectedNode, setSelectedNode] = useState<Internal3DNode | null>(null);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [zoomScale, setZoomScale] = useState<number>(1.0);

  // Rotation angles
  const rotXRef = useRef<number>(0.3);
  const rotYRef = useRef<number>(0.4);
  const zoomRef = useRef<number>(1.0);
  const isDraggingRef = useRef<boolean>(false);
  const lastMousePosRef = useRef<{ x: number; y: number } | null>(null);
  const internalNodesRef = useRef<Internal3DNode[]>([]);
  const animFrameRef = useRef<number | null>(null);
  const timeRef = useRef<number>(0);

  // Initialize 3D positions in a spherical/ellipsoid layout
  useEffect(() => {
    if (!nodes || nodes.length === 0) return;

    const total = nodes.length;
    const radius = 240;

    const placed: Internal3DNode[] = nodes.map((n, i) => {
      // Fibonacci sphere distribution for uniform 3D placement
      const phi = Math.acos(1 - 2 * (i + 0.5) / total);
      const theta = Math.PI * (1 + Math.sqrt(5)) * (i + 0.5);

      const r = radius * (0.6 + Math.random() * 0.7);
      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.sin(phi) * Math.sin(theta);
      const z = r * Math.cos(phi);

      const domain = (n.domain || "general").toLowerCase();
      const color = CLUSTER_COLORS[domain] || CLUSTER_COLORS.general;

      const nodeVal = typeof n.value === "number" ? n.value : 0.7;
      const baseRadius = 6 + nodeVal * 8;

      return {
        ...n,
        x,
        y,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        color,
        radius: baseRadius,
        screenX: 0,
        screenY: 0,
        screenRadius: baseRadius,
        projZ: 0,
        pulsePhase: Math.random() * Math.PI * 2
      };
    });

    internalNodesRef.current = placed;

    if (selectedNodeId) {
      const match = placed.find(p => p.id === selectedNodeId);
      if (match) setSelectedNode(match);
    } else if (placed.length > 0 && !selectedNode) {
      setSelectedNode(placed[0]);
    }
  }, [nodes]);

  useEffect(() => {
    if (selectedNodeId && internalNodesRef.current.length > 0) {
      const match = internalNodesRef.current.find(p => p.id === selectedNodeId);
      if (match) setSelectedNode(match);
    }
  }, [selectedNodeId]);

  // Main 3D render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let isRunning = true;

    const render = () => {
      if (!isRunning) return;

      timeRef.current += 0.016;

      if (autoRotate && !isDraggingRef.current) {
        rotYRef.current += 0.003;
      }

      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const width = rect.width;
      const height = rect.height;

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Deep space background gradient
      const bgGrad = ctx.createRadialGradient(
        width / 2, height / 2, 50,
        width / 2, height / 2, Math.max(width, height) / 1.1
      );
      bgGrad.addColorStop(0, "#090d16");
      bgGrad.addColorStop(1, "#020617");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Cybernetic background grid
      ctx.strokeStyle = "rgba(30, 41, 59, 0.4)";
      ctx.lineWidth = 1;
      const gridSize = 40;
      for (let gx = 0; gx < width; gx += gridSize) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 0; gy < height; gy += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      const cx = width / 2;
      const cy = height / 2;
      const fov = 420;
      const currentZoom = zoomRef.current;

      const cosX = Math.cos(rotXRef.current);
      const sinX = Math.sin(rotXRef.current);
      const cosY = Math.cos(rotYRef.current);
      const sinY = Math.sin(rotYRef.current);

      const nodeMap = new Map<string, Internal3DNode>();

      // Project 3D nodes to 2D
      for (const node of internalNodesRef.current) {
        // Rotate around Y
        const x1 = node.x * cosY + node.z * sinY;
        const z1 = -node.x * sinY + node.z * cosY;

        // Rotate around X
        const y2 = node.y * cosX - z1 * sinX;
        const z2 = node.y * sinX + z1 * cosX;

        // Apply camera distance and zoom
        const cameraZ = z2 + 600;
        const scale = (fov / Math.max(10, cameraZ)) * currentZoom;

        node.screenX = cx + x1 * scale;
        node.screenY = cy + y2 * scale;
        node.screenRadius = Math.max(3, node.radius * scale);
        node.projZ = z2;

        nodeMap.set(node.id, node);
      }

      // Sort nodes and edges for depth buffering (back-to-front)
      const sortedNodes = [...internalNodesRef.current].sort((a, b) => a.projZ - b.projZ);

      // Draw Edges
      for (const edge of edges) {
        const fromNode = nodeMap.get(edge.from);
        const toNode = nodeMap.get(edge.to);

        if (!fromNode || !toNode) continue;

        const isConnectedToSelected = selectedNode && (selectedNode.id === edge.from || selectedNode.id === edge.to);
        const isConnectedToHovered = hoveredNode && (hoveredNode.id === edge.from || hoveredNode.id === edge.to);

        ctx.beginPath();
        ctx.moveTo(fromNode.screenX, fromNode.screenY);
        ctx.lineTo(toNode.screenX, toNode.screenY);

        if (isConnectedToSelected || isConnectedToHovered) {
          ctx.strokeStyle = "rgba(6, 182, 212, 0.9)";
          ctx.lineWidth = 2.5;
          ctx.shadowColor = "#06b6d4";
          ctx.shadowBlur = 10;
        } else {
          ctx.strokeStyle = "rgba(71, 85, 105, 0.35)";
          ctx.lineWidth = 1;
          ctx.shadowBlur = 0;
        }
        ctx.stroke();

        // Pulsing energy photon along the edge
        const photonT = (timeRef.current * 0.8 + (fromNode.radius * 0.1)) % 1;
        const px = fromNode.screenX + (toNode.screenX - fromNode.screenX) * photonT;
        const py = fromNode.screenY + (toNode.screenY - fromNode.screenY) * photonT;

        ctx.fillStyle = isConnectedToSelected ? "#38bdf8" : "rgba(148, 163, 184, 0.6)";
        ctx.beginPath();
        ctx.arc(px, py, isConnectedToSelected ? 3 : 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.shadowBlur = 0;

      // Draw Nodes
      for (const node of sortedNodes) {
        const isSel = selectedNode?.id === node.id;
        const isHov = hoveredNode?.id === node.id;

        // Halo / Glow
        if (isSel || isHov) {
          const haloGrad = ctx.createRadialGradient(
            node.screenX, node.screenY, node.screenRadius * 0.5,
            node.screenX, node.screenY, node.screenRadius * 2.8
          );
          haloGrad.addColorStop(0, node.color + "99");
          haloGrad.addColorStop(1, "transparent");
          ctx.fillStyle = haloGrad;
          ctx.beginPath();
          ctx.arc(node.screenX, node.screenY, node.screenRadius * 2.8, 0, Math.PI * 2);
          ctx.fill();
        }

        // Node Body
        const nodeGrad = ctx.createRadialGradient(
          node.screenX - node.screenRadius * 0.3,
          node.screenY - node.screenRadius * 0.3,
          node.screenRadius * 0.2,
          node.screenX,
          node.screenY,
          node.screenRadius
        );
        nodeGrad.addColorStop(0, "#ffffff");
        nodeGrad.addColorStop(0.4, node.color);
        nodeGrad.addColorStop(1, "#020617");

        ctx.fillStyle = nodeGrad;
        ctx.beginPath();
        ctx.arc(node.screenX, node.screenY, node.screenRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isSel ? "#ffffff" : (isHov ? node.color : "rgba(255, 255, 255, 0.4)");
        ctx.lineWidth = isSel ? 2.5 : 1;
        ctx.stroke();

        // Node Label
        const showLabel = isSel || isHov || node.projZ > -50;
        if (showLabel) {
          ctx.font = isSel ? "bold 12px monospace" : "10px monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "top";

          // Label background pill
          const text = node.label || node.concept || node.id;
          const textMetrics = ctx.measureText(text);
          const bgPadding = 4;
          const pillWidth = textMetrics.width + bgPadding * 2;
          const pillHeight = 16;
          const pillX = node.screenX - pillWidth / 2;
          const pillY = node.screenY + node.screenRadius + 4;

          ctx.fillStyle = isSel ? "rgba(15, 23, 42, 0.95)" : "rgba(2, 6, 23, 0.8)";
          ctx.strokeStyle = isSel ? node.color : "rgba(51, 65, 85, 0.6)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(pillX, pillY, pillWidth, pillHeight, 4);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isSel ? "#38bdf8" : (isHov ? "#f8fafc" : "#cbd5e1");
          ctx.fillText(text, node.screenX, pillY + 2);
        }
      }

      ctx.restore();

      animFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      isRunning = false;
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [autoRotate, selectedNode, hoveredNode, edges]);

  // Pointer interaction handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isDraggingRef.current = true;
    lastMousePosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (isDraggingRef.current && lastMousePosRef.current) {
      const dx = e.clientX - lastMousePosRef.current.x;
      const dy = e.clientY - lastMousePosRef.current.y;

      rotYRef.current += dx * 0.006;
      rotXRef.current += dy * 0.006;

      lastMousePosRef.current = { x: e.clientX, y: e.clientY };
    }

    // Hit test for hover
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    let found: Internal3DNode | null = null;
    let minDistance = 24;

    for (const node of internalNodesRef.current) {
      const dist = Math.hypot(node.screenX - mouseX, node.screenY - mouseY);
      if (dist < node.screenRadius + 8 && dist < minDistance) {
        found = node;
        minDistance = dist;
      }
    }

    setHoveredNode(found);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Check click on node
    let clicked: Internal3DNode | null = null;
    let minDistance = 24;

    for (const node of internalNodesRef.current) {
      const dist = Math.hypot(node.screenX - mouseX, node.screenY - mouseY);
      if (dist < node.screenRadius + 12 && dist < minDistance) {
        clicked = node;
        minDistance = dist;
      }
    }

    if (clicked) {
      setSelectedNode(clicked);
      if (onNodeSelect) {
        onNodeSelect(clicked);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    const nextZoom = Math.min(2.5, Math.max(0.4, zoomRef.current * delta));
    zoomRef.current = nextZoom;
    setZoomScale(nextZoom);
  };

  const resetCamera = () => {
    rotXRef.current = 0.3;
    rotYRef.current = 0.4;
    zoomRef.current = 1.0;
    setZoomScale(1.0);
  };

  return (
    <div 
      ref={containerRef} 
      className={`relative rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden shadow-2xl flex flex-col ${
        isFullscreen ? "fixed inset-0 z-50 rounded-none" : ""
      }`}
      style={{ height: isFullscreen ? "100vh" : height }}
    >
      {/* Top Header Overlay */}
      <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between pointer-events-none">
        <div className="flex items-center gap-2 bg-slate-900/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-800 text-xs font-mono pointer-events-auto">
          <Layers className="w-4 h-4 text-cyan-400 animate-pulse" />
          <span className="font-bold text-slate-100 truncate max-w-xs">{topicTitle}</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/40">
            {nodes.length} Nodos 3D
          </span>
        </div>

        {/* Toolbar Controls */}
        <div className="flex items-center gap-1.5 bg-slate-900/90 backdrop-blur-md p-1 rounded-xl border border-slate-800 pointer-events-auto text-xs">
          <button
            onClick={() => setAutoRotate(!autoRotate)}
            className={`p-1.5 rounded-lg transition-all ${
              autoRotate ? "bg-cyan-500/20 text-cyan-300" : "text-slate-400 hover:text-slate-200"
            }`}
            title={autoRotate ? "Pausar rotación" : "Activar auto-rotación"}
          >
            {autoRotate ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            onClick={() => {
              const next = Math.min(2.5, zoomRef.current * 1.2);
              zoomRef.current = next;
              setZoomScale(next);
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-all"
            title="Acercar (+)"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              const next = Math.max(0.4, zoomRef.current * 0.8);
              zoomRef.current = next;
              setZoomScale(next);
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-all"
            title="Alejar (-)"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            onClick={resetCamera}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-all"
            title="Resetear ángulo de cámara"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-all"
            title={isFullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* 3D Canvas Viewport */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={handleWheel}
        className="w-full h-full flex-1 cursor-grab active:cursor-grabbing block touch-none"
      />

      {/* Bottom Floating Inspector: Selected Node Card */}
      {selectedNode && (
        <div className="absolute bottom-3 left-3 right-3 sm:left-auto sm:right-3 sm:w-96 z-10 bg-slate-900/95 backdrop-blur-md border border-slate-800 rounded-2xl p-4 shadow-2xl text-xs font-mono space-y-2 pointer-events-auto">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800/80 pb-2">
            <div>
              <div className="flex items-center gap-1.5">
                <span 
                  className="w-2.5 h-2.5 rounded-full inline-block" 
                  style={{ backgroundColor: selectedNode.color }} 
                />
                <h4 className="font-bold text-sm text-slate-100 truncate max-w-[200px]">
                  {selectedNode.label || selectedNode.concept}
                </h4>
              </div>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider">
                Dominio: {selectedNode.domain || "general"} • Importancia: {Math.round((selectedNode.importance || 0.8) * 100)}%
              </span>
            </div>

            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
              Valor: {selectedNode.value?.toFixed(2) || "0.75"}
            </span>
          </div>

          {selectedNode.context && (
            <p className="text-slate-300 text-[11px] leading-relaxed line-clamp-3">
              {selectedNode.context}
            </p>
          )}

          <div className="pt-2 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-500">
              👆 Haz clic para navegar al sitio web limpio
            </span>

            <button
              onClick={() => onNodeSelect && onNodeSelect(selectedNode)}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-md transition-all font-mono"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Ver Sitio Limpio</span>
            </button>
          </div>
        </div>
      )}

      {/* Guide hint at bottom left */}
      <div className="absolute bottom-3 left-3 hidden md:flex items-center gap-2 pointer-events-none text-[10px] text-slate-500 font-mono bg-slate-950/70 px-2.5 py-1 rounded-lg border border-slate-900">
        <span>Arastra para rotar en 3D</span>
        <span>•</span>
        <span>Rueda para zoom</span>
        <span>•</span>
        <span>Clic en nodo para inspeccionar</span>
      </div>
    </div>
  );
};
