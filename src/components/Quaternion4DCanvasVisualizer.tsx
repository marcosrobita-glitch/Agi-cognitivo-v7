import React, { useRef, useEffect, useState, useCallback } from "react";
import { ProbabilisticNode } from "../engine/agicoreEngine";
import { Vector4D } from "../engine/quaternions";
import { RotateCcw, ZoomIn, ZoomOut, Play, Pause, Eye, Sliders, Flame, TrendingUp } from "lucide-react";

interface Quaternion4DCanvasVisualizerProps {
  nodes: Record<string, ProbabilisticNode>;
  selectedToken: string;
  onSelectToken: (token: string) => void;
  temperature: number;
  topK: number;
  onTemperatureChange: (val: number) => void;
  onTopKChange: (val: number) => void;
  className?: string;
}

interface Projected3DNode {
  token: string;
  x3d: number;
  y3d: number;
  z3d: number;
  w4d: number;
  screenX: number;
  screenY: number;
  radius: number;
  node: ProbabilisticNode;
  color: string;
}

export const Quaternion4DCanvasVisualizer: React.FC<Quaternion4DCanvasVisualizerProps> = ({
  nodes,
  selectedToken,
  onSelectToken,
  temperature,
  topK,
  onTemperatureChange,
  onTopKChange,
  className = ""
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // 3D & 4D view transformation state
  const [rotX, setRotX] = useState<number>(0.35); // 3D Elevation
  const [rotY, setRotY] = useState<number>(0.55); // 3D Azimuth
  const [hyperAngle, setHyperAngle] = useState<number>(0.0); // 4D ZW hyperplane rotation
  const [zoom, setZoom] = useState<number>(220); // Zoom scale
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [hoveredToken, setHoveredToken] = useState<string | null>(null);

  // Mouse interaction state
  const isDraggingRef = useRef<boolean>(false);
  const lastMousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Store projected nodes for mouse picking
  const projectedNodesRef = useRef<Projected3DNode[]>([]);

  // 4D -> 3D -> 2D Projection math
  const project4Dto2D = useCallback((
    vec: Vector4D,
    width: number,
    height: number,
    rX: number,
    rY: number,
    hAngle: number,
    scale: number
  ): { x3d: number; y3d: number; z3d: number; screenX: number; screenY: number } => {
    let [w, x, y, z] = vec;

    // 1. Rotate in 4D hyper-plane (Zw rotation)
    const cosH = Math.cos(hAngle);
    const sinH = Math.sin(hAngle);
    const zRot = z * cosH - w * sinH;
    const wRot = z * sinH + w * cosH;
    z = zRot;
    w = wRot;

    // 2. Perspective projection from 4D to 3D along W axis
    const d4 = 2.4 - w * 0.6; // 4D distance
    const x3d = (x * 1.8) / d4;
    const y3d = (y * 1.8) / d4;
    const z3d = (z * 1.8) / d4;

    // 3. 3D Rotation (Pitch around X, Yaw around Y)
    const cosY = Math.cos(rY);
    const sinY = Math.sin(rY);
    const cosX = Math.cos(rX);
    const sinX = Math.sin(rX);

    // Yaw around Y
    const x1 = x3d * cosY + z3d * sinY;
    const y1 = y3d;
    const z1 = -x3d * sinY + z3d * cosY;

    // Pitch around X
    const x2 = x1;
    const y2 = y1 * cosX - z1 * sinX;
    const z2 = y1 * sinX + z1 * cosX;

    // 4. Perspective projection from 3D to 2D Screen
    const d3 = 3.5 + z2 * 0.8;
    const screenX = width / 2 + (x2 * scale) / d3;
    const screenY = height / 2 + (y2 * scale) / d3;

    return { x3d: x2, y3d: y2, z3d: z2, screenX, screenY };
  }, []);

  // Animation Loop & Render Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;

    const render = () => {
      // Auto-rotation in 4D and 3D
      if (autoRotate) {
        setHyperAngle(prev => prev + 0.008);
        setRotY(prev => prev + 0.004);
      }

      // Handle DPI scaling
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      // Clear background
      ctx.fillStyle = "#020617"; // dark slate 950
      ctx.fillRect(0, 0, width, height);

      // Draw subtle grid / background hyper-axes glow
      ctx.strokeStyle = "rgba(30, 41, 59, 0.4)";
      ctx.lineWidth = 1;

      // Project all nodes
      const nodeList = Object.values(nodes) as ProbabilisticNode[];
      const projectedList: Projected3DNode[] = [];

      nodeList.forEach((node, idx) => {
        const proj = project4Dto2D(
          node.vector,
          width,
          height,
          rotX,
          rotY,
          hyperAngle,
          zoom
        );

        // Color based on node weight/probability or selected state
        let color = "rgba(245, 158, 11, 0.85)"; // Amber
        if (node.token === selectedToken) {
          color = "#38bdf8"; // Sky blue
        } else if (node.token === hoveredToken) {
          color = "#f43f5e"; // Rose red
        } else if (idx % 3 === 0) {
          color = "#10b981"; // Emerald
        } else if (idx % 3 === 1) {
          color = "#a855f7"; // Purple
        }

        // Node size depends on weight & temperature responsiveness
        const baseRadius = 6 + node.weight * 8;
        const tempFactor = Math.max(0.4, 1.2 - (temperature - 0.7) * 0.3);
        const radius = Math.max(4, Math.min(22, baseRadius * tempFactor));

        projectedList.push({
          token: node.token,
          x3d: proj.x3d,
          y3d: proj.y3d,
          z3d: proj.z3d,
          w4d: node.vector[0],
          screenX: proj.screenX,
          screenY: proj.screenY,
          radius,
          node,
          color
        });
      });

      // Sort nodes by Z-depth for correct 3D overlap rendering
      projectedList.sort((a, b) => a.z3d - b.z3d);
      projectedNodesRef.current = projectedList;

      // 1. Draw 4D / 3D Connection Edges between nodes
      const connectionCount = Math.min(topK, 12);
      ctx.lineWidth = 1;

      for (let i = 0; i < projectedList.length; i++) {
        const src = projectedList[i];
        for (let j = i + 1; j < projectedList.length; j++) {
          const dst = projectedList[j];

          // Calculate 4D Quaternion dot product similarity
          const dot = Math.abs(
            src.node.vector[0] * dst.node.vector[0] +
            src.node.vector[1] * dst.node.vector[1] +
            src.node.vector[2] * dst.node.vector[2] +
            src.node.vector[3] * dst.node.vector[3]
          );

          if (dot > 0.45 || src.token === selectedToken || dst.token === selectedToken) {
            const isSelectedEdge = src.token === selectedToken || dst.token === selectedToken;
            ctx.beginPath();
            ctx.moveTo(src.screenX, src.screenY);
            ctx.lineTo(dst.screenX, dst.screenY);

            if (isSelectedEdge) {
              ctx.strokeStyle = `rgba(56, 189, 248, ${Math.min(0.9, dot + 0.3)})`;
              ctx.lineWidth = 2;
            } else {
              ctx.strokeStyle = `rgba(245, 158, 11, ${Math.max(0.08, dot * 0.35)})`;
              ctx.lineWidth = 1;
            }
            ctx.stroke();
          }
        }
      }

      // 2. Draw 4D Nodes (Spheres + Glow + Labels)
      projectedList.forEach(pNode => {
        const isSelected = pNode.token === selectedToken;
        const isHovered = pNode.token === hoveredToken;

        // Radial Glow Gradient for Nodes
        const glowRadius = pNode.radius * (isSelected ? 2.8 : isHovered ? 2.2 : 1.5);
        const grad = ctx.createRadialGradient(
          pNode.screenX,
          pNode.screenY,
          pNode.radius * 0.2,
          pNode.screenX,
          pNode.screenY,
          glowRadius
        );

        grad.addColorStop(0, pNode.color);
        grad.addColorStop(0.5, pNode.color.replace("0.85", "0.3").replace(")", ", 0.3)"));
        grad.addColorStop(1, "rgba(2, 6, 23, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pNode.screenX, pNode.screenY, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        // Core Solid Circle
        ctx.fillStyle = isSelected ? "#ffffff" : pNode.color;
        ctx.beginPath();
        ctx.arc(pNode.screenX, pNode.screenY, pNode.radius, 0, Math.PI * 2);
        ctx.fill();

        // Border ring
        ctx.strokeStyle = isSelected ? "#38bdf8" : "rgba(255, 255, 255, 0.4)";
        ctx.lineWidth = isSelected ? 2.5 : 1;
        ctx.stroke();

        // Node Label Text
        ctx.font = isSelected ? "bold 12px monospace" : "10px monospace";
        ctx.fillStyle = isSelected ? "#38bdf8" : isHovered ? "#f43f5e" : "#e2e8f0";
        ctx.textAlign = "center";
        ctx.fillText(pNode.token.toUpperCase(), pNode.screenX, pNode.screenY + pNode.radius + 12);

        // Extra info on hover/selected
        if (isSelected || isHovered) {
          ctx.font = "9px monospace";
          ctx.fillStyle = "#fbbf24";
          ctx.fillText(`W: ${pNode.node.weight.toFixed(2)}`, pNode.screenX, pNode.screenY + pNode.radius + 23);
        }
      });

      // 3. Draw 4D Space Legend overlay in corner
      ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
      ctx.fillRect(12, 12, 180, 70);
      ctx.strokeStyle = "rgba(51, 65, 85, 0.8)";
      ctx.strokeRect(12, 12, 180, 70);

      ctx.fillStyle = "#38bdf8";
      ctx.font = "bold 10px monospace";
      ctx.fillText("PROYECCIÓN HIPER-ESPACIO 4D", 102, 28);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "9px monospace";
      ctx.fillText(`Rotación 3D: [${rotX.toFixed(2)}, ${rotY.toFixed(2)}]`, 102, 44);
      ctx.fillText(`Plano 4D (ZW): ${((hyperAngle % (Math.PI * 2)) * (180 / Math.PI)).toFixed(0)}°`, 102, 58);
      ctx.fillText(`Zoom: ${zoom}px | Temp: ${temperature.toFixed(2)}`, 102, 72);

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [nodes, selectedToken, hoveredToken, rotX, rotY, hyperAngle, zoom, autoRotate, temperature, topK, project4Dto2D]);

  // Mouse drag handlers for 3D Orbiting
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    isDraggingRef.current = true;
    lastMousePosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Check hit test for hovering nodes
    let foundHit: string | null = null;
    for (const pNode of projectedNodesRef.current) {
      const dx = mouseX - pNode.screenX;
      const dy = mouseY - pNode.screenY;
      if (dx * dx + dy * dy <= (pNode.radius + 6) * (pNode.radius + 6)) {
        foundHit = pNode.token;
        break;
      }
    }
    setHoveredToken(foundHit);

    // Handle Drag Orbit
    if (isDraggingRef.current) {
      const deltaX = e.clientX - lastMousePosRef.current.x;
      const deltaY = e.clientY - lastMousePosRef.current.y;

      setRotY(prev => prev + deltaX * 0.008);
      setRotX(prev => Math.max(-Math.PI / 2 + 0.1, Math.min(Math.PI / 2 - 0.1, prev + deltaY * 0.008)));

      lastMousePosRef.current = { x: e.clientX, y: e.clientY };
    }
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const handleCanvasClick = () => {
    if (hoveredToken) {
      onSelectToken(hoveredToken);
    }
  };

  // Wheel zoom
  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    setZoom(prev => Math.max(80, Math.min(500, prev - e.deltaY * 0.2)));
  };

  return (
    <div className={`bg-slate-950 border border-slate-800 rounded-xl p-4 shadow-2xl relative space-y-3 ${className}`}>
      
      {/* Visualizer Top Bar & Parameter Sliders */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <Eye className="w-5 h-5 text-amber-400" />
          <h3 className="text-xs font-black uppercase text-amber-300 tracking-wider">
            VISUALIZADOR HIPER-DIMENSIONAL 4D (ESFERA CUATERNIÓNICA)
          </h3>
        </div>

        {/* Real-time Parameter Sliders embedded directly */}
        <div className="flex flex-wrap items-center gap-4 bg-slate-900 border border-slate-800 px-3.5 py-1.5 rounded-lg text-xs">
          {/* Temperature Slider */}
          <div className="flex items-center gap-2">
            <span className="text-slate-300 font-bold flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-orange-400" /> Temp:
            </span>
            <input
              type="range"
              min="0.01"
              max="2.0"
              step="0.05"
              value={temperature}
              onChange={(e) => onTemperatureChange(parseFloat(e.target.value))}
              className="w-20 accent-amber-500 cursor-pointer"
            />
            <span className="text-amber-400 font-mono font-bold w-8">{temperature.toFixed(2)}</span>
          </div>

          <div className="h-4 w-px bg-slate-800" />

          {/* Top-K Slider */}
          <div className="flex items-center gap-2">
            <span className="text-slate-300 font-bold flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> Top-K:
            </span>
            <input
              type="range"
              min="1"
              max="25"
              step="1"
              value={topK}
              onChange={(e) => onTopKChange(parseInt(e.target.value))}
              className="w-20 accent-amber-500 cursor-pointer"
            />
            <span className="text-amber-400 font-mono font-bold w-6">{topK}</span>
          </div>
        </div>
      </div>

      {/* Interactive 3D/4D Canvas Stage */}
      <div className="relative w-full h-80 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden cursor-grab active:cursor-grabbing">
        <canvas
          ref={canvasRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onClick={handleCanvasClick}
          onWheel={handleWheel}
          className="w-full h-full block"
        />

        {/* Floating Canvas Controls Overlay */}
        <div className="absolute bottom-3 right-3 flex items-center gap-1.5 bg-slate-900/90 border border-slate-800 p-1.5 rounded-lg backdrop-blur shadow-lg">
          <button
            onClick={() => setAutoRotate(prev => !prev)}
            title={autoRotate ? "Pausar Rotación" : "Auto-Rotar 4D"}
            className={`p-1.5 rounded text-xs transition-all ${
              autoRotate ? "bg-amber-500/20 text-amber-300 border border-amber-500/40" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {autoRotate ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>

          <button
            onClick={() => setZoom(prev => Math.min(500, prev + 30))}
            title="Acercar (Zoom In)"
            className="p-1.5 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            onClick={() => setZoom(prev => Math.max(80, prev - 30))}
            title="Alejar (Zoom Out)"
            className="p-1.5 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              setRotX(0.35);
              setRotY(0.55);
              setHyperAngle(0);
              setZoom(220);
            }}
            title="Restablecer Cámara"
            className="p-1.5 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Footer instruction note */}
      <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-400 px-1 pt-1">
        <span>💡 Drag canvas to rotate in 3D orbit | Scroll wheel to Zoom | Click any node to inspect vector</span>
        {selectedToken && (
          <span className="text-amber-400 font-bold">
            Nodo Seleccionado: <span className="uppercase text-sky-300">{selectedToken}</span>
          </span>
        )}
      </div>

    </div>
  );
};
