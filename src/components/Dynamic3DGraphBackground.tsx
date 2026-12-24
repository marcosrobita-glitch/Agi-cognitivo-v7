import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Network,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  build3DGraphLayout,
  getDomainColor,
  type GraphMutationInfo,
  type LayoutEdge3D,
  type LayoutNode3D,
  type SyncedGraphEdge,
  type SyncedGraphNode,
} from "../engine/rewritableGraphSync";

interface Dynamic3DGraphBackgroundProps {
  isThinking?: boolean;
  activeNodesCount?: number;
}

interface RenderNode extends LayoutNode3D {
  vx: number;
  vy: number;
  vz: number;
  activePulse: number;
}

interface RenderEdge extends LayoutEdge3D {
  pulseProgress: number;
  pulseSpeed: number;
}

interface RewriteHistoryItem {
  transformer_id: string;
  transformer_name: string;
  timestamp: number;
  nodes_updated: number;
  version: number;
}

interface TopologyPayload {
  success: boolean;
  revision: number;
  lastMutation?: GraphMutationInfo;
  stats?: {
    total_weight_nodes: number;
    total_weight_edges: number;
    total_transformers: number;
    rewrites_count: number;
    density: number;
    domains: string[];
  };
  nodes: SyncedGraphNode[];
  edges: SyncedGraphEdge[];
  rewriteHistory?: RewriteHistoryItem[];
}

function buildSeededLayout(targetMin = 180) {
  const layout = build3DGraphLayout([], [], { ambientMinTotal: targetMin });
  const extraEdges: LayoutEdge3D[] = [];
  for (let i = 0; i < layout.nodes.length; i++) {
    const n = layout.nodes[i];
    const next = layout.nodes[(i + 7) % layout.nodes.length];
    if (next && next.id !== n.id && i % 2 === 0) {
      extraEdges.push({
        id: `__seed_e_${i}`,
        from: n.id,
        to: next.id,
        color: i % 4 === 0 ? "#38bdf8" : n.color,
        width: i % 6 === 0 ? 1.15 : 0.7,
        relationshipType: "ambient",
        isReal: false,
      });
    }
  }
  return {
    nodes: layout.nodes.map((n, idx) => ({
      ...n,
      vx: ((idx % 5) - 2) * 0.04,
      vy: ((idx % 3) - 1) * 0.04,
      vz: ((idx % 7) - 3) * 0.025,
      activePulse: idx % 11 === 0 ? 0.65 : 0,
    })),
    edges: [...layout.edges, ...extraEdges].map((e, idx) => ({
      ...e,
      pulseProgress: idx % 9 === 0 ? (idx % 10) / 10 : -1,
      pulseSpeed: 0.008 + (idx % 5) * 0.003,
    })),
  };
}

function decorateTopology(
  nodes: SyncedGraphNode[],
  edges: SyncedGraphEdge[],
  lastMutation?: GraphMutationInfo,
  pulseAffected = false
) {
  const layout = build3DGraphLayout(nodes, edges, { ambientMinTotal: 200 });

  const meshEdges: LayoutEdge3D[] = [];
  const realNodes = layout.nodes.filter((n) => n.isReal);
  for (let i = 0; i < layout.nodes.length; i++) {
    const n = layout.nodes[i];
    if (n.isAmbient && i % 2 === 0) {
      const target =
        realNodes.length > 0 && i % 4 === 0
          ? realNodes[i % realNodes.length]
          : layout.nodes[(i + 11) % layout.nodes.length];
      if (target && target.id !== n.id) {
        meshEdges.push({
          id: `__mesh_${i}`,
          from: n.id,
          to: target.id,
          color: i % 6 === 0 ? "#22d3ee" : n.color,
          width: target.isReal ? 0.9 : 0.6,
          relationshipType: "ambient",
          isReal: false,
        });
      }
    }
  }

  const affected = new Set(lastMutation?.affectedNodeIds || []);

  const renderNodes: RenderNode[] = layout.nodes.map((n, idx) => ({
    ...n,
    radius: n.isReal ? Math.max(3.6, n.radius * 1.2) : Math.max(1.7, n.radius * 1.45),
    vx: ((idx % 5) - 2) * 0.035,
    vy: ((idx % 3) - 1) * 0.035,
    vz: ((idx % 7) - 3) * 0.02,
    activePulse: pulseAffected && affected.has(n.id) ? 1.0 : n.isHub ? 0.4 : 0,
  }));

  const renderEdges: RenderEdge[] = [...layout.edges, ...meshEdges].map((e, idx) => ({
    ...e,
    pulseProgress:
      pulseAffected && e.isReal && (affected.has(e.from) || affected.has(e.to))
        ? 0
        : idx % 10 === 0
        ? (idx % 10) / 10
        : -1,
    pulseSpeed: e.isReal ? 0.012 + (idx % 5) * 0.003 : 0.007 + (idx % 4) * 0.002,
  }));

  return { renderNodes, renderEdges };
}

export const Dynamic3DGraphBackground: React.FC<Dynamic3DGraphBackgroundProps> = ({
  isThinking = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isInteractingRef = useRef(false);
  const isAnimatingRef = useRef(false);
  const animFrameIdRef = useRef<number | null>(null);

  const initialSeed = useRef(buildSeededLayout(180));
  const renderNodesRef = useRef<RenderNode[]>(initialSeed.current.nodes);
  const renderEdgesRef = useRef<RenderEdge[]>(initialSeed.current.edges);
  const wakeUpRef = useRef<(() => void) | null>(null);
  const autoAnimateRef = useRef<boolean>(true);
  const isThinkingRef = useRef<boolean>(isThinking);
  isThinkingRef.current = isThinking;

  const rotXRef = useRef(0.24);
  const rotYRef = useRef(0.55);
  const velXRef = useRef(0);
  const velYRef = useRef(0.003);
  const timeRef = useRef(0);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const revisionRef = useRef<number>(0);

  const [autoAnimate, setAutoAnimate] = useState(true);
  const [fpsState, setFpsState] = useState<"ACTIVO 60 FPS" | "PAUSADO (0 FPS)">("ACTIVO 60 FPS");
  const [syncStatus, setSyncStatus] = useState<"syncing" | "live" | "offline">("syncing");
  const [revision, setRevision] = useState<number>(1);
  const [realNodes, setRealNodes] = useState<SyncedGraphNode[]>([]);
  const [realEdges, setRealEdges] = useState<SyncedGraphEdge[]>([]);
  const [rewriteHistory, setRewriteHistory] = useState<RewriteHistoryItem[]>([]);
  const [lastMutation, setLastMutation] = useState<GraphMutationInfo | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newConcept, setNewConcept] = useState("");
  const [newDomain, setNewDomain] = useState("tecnologia");
  const [newContext, setNewContext] = useState("");
  const [connectToId, setConnectToId] = useState("");
  const [relType, setRelType] = useState<"activates" | "modulates" | "contextualizes" | "inhibits">("activates");
  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    autoAnimateRef.current = autoAnimate;
    if (autoAnimate) {
      setFpsState("ACTIVO 60 FPS");
      wakeUpRef.current?.();
    } else {
      setFpsState("PAUSADO (0 FPS)");
    }
  }, [autoAnimate]);

  const triggerPulseForIds = useCallback((ids: string[]) => {
    const idSet = new Set(ids);
    for (const n of renderNodesRef.current) {
      if (idSet.size === 0 ? n.isReal : idSet.has(n.id)) {
        n.activePulse = 1.0;
      }
    }
    for (const e of renderEdgesRef.current) {
      if (e.isReal && (idSet.size === 0 || idSet.has(e.from) || idSet.has(e.to))) {
        e.pulseProgress = 0;
      }
    }
    velYRef.current = Math.max(velYRef.current, 0.009);
    wakeUpRef.current?.();
  }, []);

  const applyTopology = useCallback((payload: TopologyPayload, pulseAffected: boolean) => {
    const nodes = Array.isArray(payload.nodes) ? payload.nodes : [];
    const edges = Array.isArray(payload.edges) ? payload.edges : [];
    const decorated = decorateTopology(nodes, edges, payload.lastMutation, pulseAffected);
    renderNodesRef.current = decorated.renderNodes;
    renderEdgesRef.current = decorated.renderEdges;

    setRealNodes(nodes);
    setRealEdges(edges);
    setRewriteHistory(Array.isArray(payload.rewriteHistory) ? payload.rewriteHistory : []);
    if (payload.lastMutation) setLastMutation(payload.lastMutation);
    if (typeof payload.revision === "number") {
      revisionRef.current = payload.revision;
      setRevision(payload.revision);
    }
    setSyncStatus("live");
    if (pulseAffected) {
      velYRef.current = Math.max(velYRef.current, 0.008);
    }
    wakeUpRef.current?.();
  }, []);

  const fetchTopology = useCallback(
    async (pulseAffected = false) => {
      try {
        const res = await fetch("/api/graph/topology?limit=350");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as TopologyPayload;
        if (data?.success) {
          applyTopology(data, pulseAffected);
        }
      } catch {
        setSyncStatus("offline");
      }
    },
    [applyTopology]
  );

  useEffect(() => {
    void fetchTopology(false);

    const poll = window.setInterval(async () => {
      try {
        const res = await fetch("/api/graph/state");
        if (!res.ok) return;
        const data = await res.json();
        if (data?.success && typeof data.revision === "number" && data.revision !== revisionRef.current) {
          await fetchTopology(true);
        }
      } catch {
        setSyncStatus("offline");
      }
    }, 6000);

    const onLocalMutation = () => {
      void fetchTopology(true);
    };
    window.addEventListener("axioma:graph-mutated", onLocalMutation);

    return () => {
      window.clearInterval(poll);
      window.removeEventListener("axioma:graph-mutated", onLocalMutation);
    };
  }, [fetchTopology]);

  // Continuous Luminous 3D Graph Render Loop (StrictMode-safe, runs across all tabs by default)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let disposed = false;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const applyCanvasSize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    applyCanvasSize();

    const project3D = (x: number, y: number, z: number, rx: number, ry: number, spread: number) => {
      const aspectBoost = width > height * 1.25 ? Math.min(1.55, width / (height * 1.02)) : 1.0;
      const sx = x * spread * aspectBoost;
      const sy = y * spread;
      const sz = z * spread;

      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const x1 = sx * cosY + sz * sinY;
      const z1 = -sx * sinY + sz * cosY;

      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);
      const y2 = sy * cosX - z1 * sinX;
      const z2 = sy * sinX + z1 * cosX;

      const focalLength = Math.max(540, Math.min(width, height) * 0.96);
      const cameraZ = z2 + 1020;
      const scale = focalLength / Math.max(220, cameraZ);
      return {
        x: width / 2 + x1 * scale,
        y: height / 2 + y2 * scale,
        scale,
        cameraZ,
      };
    };

    const drawFrame = (advanceSimulation: boolean) => {
      const nodes = renderNodesRef.current;
      const edges = renderEdgesRef.current;
      const thinking = isThinkingRef.current;
      const keepOrbit = autoAnimateRef.current;

      ctx.clearRect(0, 0, width, height);

      const bgGrad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        40,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.78
      );
      bgGrad.addColorStop(0, "rgba(8, 145, 178, 0.16)");
      bgGrad.addColorStop(0.45, "rgba(15, 23, 42, 0.58)");
      bgGrad.addColorStop(1, "rgba(2, 6, 23, 0.90)");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      if (advanceSimulation) {
        timeRef.current += 0.014;
        if (!isInteractingRef.current) {
          const baseSpin = thinking ? 0.0055 : keepOrbit ? 0.003 : 0;
          velYRef.current = velYRef.current * 0.94 + baseSpin * 0.06;
          velXRef.current *= 0.94;
          rotYRef.current += velYRef.current;
          rotXRef.current += velXRef.current;
          if (keepOrbit && !thinking) {
            rotXRef.current = 0.22 + Math.sin(timeRef.current * 0.35) * 0.12;
          }
        }
      }

      const spread = Math.max(0.68, Math.min(1.18, Math.min(width, height) / 760));

      const projected = nodes.map((n) => {
        if (advanceSimulation && (keepOrbit || thinking || isInteractingRef.current)) {
          n.x += n.vx;
          n.y += n.vy;
          n.z += n.vz;
          if (Math.abs(n.x) > 460) n.vx *= -1;
          if (Math.abs(n.y) > 330) n.vy *= -1;
          if (Math.abs(n.z) > 460) n.vz *= -1;
        }

        if (advanceSimulation && n.activePulse > 0) {
          n.activePulse = Math.max(0, n.activePulse - 0.014);
        }

        return { node: n, ...project3D(n.x, n.y, n.z, rotXRef.current, rotYRef.current, spread) };
      });

      projected.sort((a, b) => b.cameraZ - a.cameraZ);
      const projMap = new Map<string, (typeof projected)[0]>();
      for (const p of projected) projMap.set(p.node.id, p);

      for (const edge of edges) {
        const p1 = projMap.get(edge.from);
        const p2 = projMap.get(edge.to);
        if (!p1 || !p2 || p1.cameraZ < 140 || p2.cameraZ < 140) continue;

        const avgZ = (p1.cameraZ + p2.cameraZ) * 0.5;
        const depthFactor = Math.min(1, Math.max(0.24, 1.18 - avgZ / 1650));
        const baseAlpha = edge.isReal ? 0.82 : 0.42;
        const alpha = Math.min(0.92, depthFactor * baseAlpha);

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = edge.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.max(0.7, edge.width * p1.scale);
        ctx.stroke();

        if (advanceSimulation && (thinking || keepOrbit) && edge.pulseProgress < 0) {
          const chance = thinking ? 0.025 : edge.isReal ? 0.009 : 0.0028;
          if (Math.random() < chance) {
            edge.pulseProgress = 0;
          }
        }

        if (edge.pulseProgress >= 0) {
          if (advanceSimulation && (keepOrbit || thinking)) {
            edge.pulseProgress += edge.pulseSpeed * (thinking ? 1.5 : 1);
          }
          if (edge.pulseProgress > 1) {
            edge.pulseProgress = -1;
            const dst = nodes.find((n) => n.id === edge.to);
            if (dst) dst.activePulse = 0.95;
          } else {
            const px = p1.x + (p2.x - p1.x) * edge.pulseProgress;
            const py = p1.y + (p2.y - p1.y) * edge.pulseProgress;
            const pr = Math.max(2.0, (2.6 + Math.sin(edge.pulseProgress * Math.PI) * 2.8) * p1.scale);

            ctx.beginPath();
            ctx.arc(px, py, pr * 2.4, 0, Math.PI * 2);
            ctx.fillStyle = edge.isReal ? "#22d3ee" : edge.color;
            ctx.globalAlpha = 0.28;
            ctx.fill();

            ctx.beginPath();
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            ctx.fillStyle = edge.isReal ? "#ecfeff" : edge.color;
            ctx.globalAlpha = 0.96;
            ctx.fill();
          }
        }
      }

      ctx.font = "600 11px ui-monospace, SFMono-Regular, monospace";
      for (const p of projected) {
        if (p.cameraZ < 140) continue;
        const depthAlpha = Math.min(1, Math.max(0.30, 1.2 - p.cameraZ / 1600));
        const alpha = p.node.isAmbient ? depthAlpha * 0.72 : Math.min(1, depthAlpha * 0.98);
        const r = Math.max(1.6, p.node.radius * p.scale * 1.15);

        if (p.node.isReal || p.node.activePulse > 0.08) {
          const haloR = r * (p.node.isReal ? 3.2 : 2.3);
          ctx.beginPath();
          ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
          ctx.fillStyle = p.node.color;
          ctx.globalAlpha = Math.min(0.34, alpha * (0.18 + p.node.activePulse * 0.24));
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 2.0, 0, Math.PI * 2);
          ctx.fillStyle = p.node.color;
          ctx.globalAlpha = alpha * 0.16;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = p.node.color;
        ctx.globalAlpha = alpha;
        ctx.fill();

        if (p.node.isReal) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1.1, r * 0.42), 0, Math.PI * 2);
          ctx.fillStyle = "#f8fafc";
          ctx.globalAlpha = alpha * 0.92;
          ctx.fill();
        }

        if (p.node.isReal && (p.node.isHub || p.node.activePulse > 0.05)) {
          const ringR = r * (1.9 + p.node.activePulse * 1.8);
          ctx.beginPath();
          ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
          ctx.strokeStyle = p.node.color;
          ctx.lineWidth = 1.25;
          ctx.globalAlpha = Math.min(0.9, alpha * (0.48 + p.node.activePulse * 0.45));
          ctx.stroke();
        }

        if (p.node.isReal && p.node.isHub && p.node.label && p.scale > 0.62) {
          ctx.globalAlpha = Math.min(0.48, depthAlpha * 0.44);
          ctx.fillStyle = "#e2e8f0";
          ctx.fillText(p.node.label.slice(0, 14), p.x + r + 7, p.y + 4);
        }
      }

      ctx.globalAlpha = 1;
    };

    const render = () => {
      if (disposed) {
        isAnimatingRef.current = false;
        animFrameIdRef.current = null;
        return;
      }

      drawFrame(true);

      const keepOrbit = autoAnimateRef.current;
      const thinking = isThinkingRef.current;
      const isSpinningFast = Math.abs(velXRef.current) > 0.0002 || Math.abs(velYRef.current) > 0.0002;
      if (keepOrbit || thinking || isInteractingRef.current || isSpinningFast) {
        animFrameIdRef.current = requestAnimationFrame(render);
        isAnimatingRef.current = true;
      } else {
        isAnimatingRef.current = false;
        animFrameIdRef.current = null;
      }
    };

    const wakeUp = () => {
      if (disposed) return;
      if (!isAnimatingRef.current) {
        isAnimatingRef.current = true;
        animFrameIdRef.current = requestAnimationFrame(render);
      }
    };
    wakeUpRef.current = wakeUp;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.target !== canvas) return;
      isInteractingRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      wakeUp();
    };
    const handlePointerMove = (e: PointerEvent) => {
      if (!isInteractingRef.current || !lastPointerRef.current) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      velYRef.current = dx * 0.003;
      velXRef.current = dy * 0.003;
      rotYRef.current += velYRef.current;
      rotXRef.current += velXRef.current;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      wakeUp();
    };
    const handlePointerUp = () => {
      isInteractingRef.current = false;
      lastPointerRef.current = null;
    };
    const handleResize = () => {
      if (disposed) return;
      applyCanvasSize();
      drawFrame(false);
      wakeUp();
    };

    isAnimatingRef.current = false;
    animFrameIdRef.current = null;
    drawFrame(false);
    wakeUp();

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("resize", handleResize);

    return () => {
      disposed = true;
      wakeUpRef.current = null;
      isAnimatingRef.current = false;
      if (animFrameIdRef.current !== null) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  const handleUpsertNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newConcept.trim() || busyAction) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/graph/node/upsert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          concept: newConcept.trim(),
          domain: newDomain,
          context: newContext.trim() || newConcept.trim(),
          importance: 0.85,
          confidence: 0.9,
          connectTo: connectToId || undefined,
          relationship_type: relType,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setFeedback({ ok: false, text: data?.error || "No se pudo guardar el nodo." });
        return;
      }
      setNewConcept("");
      setNewContext("");
      setFeedback({ ok: true, text: `Nodo "${data.node?.label}" incorporado al grafo (v${data.revision}).` });
      await fetchTopology(true);
      if (data.node?.id) triggerPulseForIds([data.node.id]);
    } catch {
      setFeedback({ ok: false, text: "Error de conexión con el backend del grafo." });
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteNode = async (id: string) => {
    if (busyAction) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/graph/node/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setFeedback({ ok: false, text: data?.error || "No se pudo eliminar el nodo." });
        return;
      }
      setFeedback({ ok: true, text: `Nodo eliminado y topología actualizada (v${data.revision}).` });
      await fetchTopology(true);
    } catch {
      setFeedback({ ok: false, text: "Error de conexión al eliminar nodo." });
    } finally {
      setBusyAction(false);
    }
  };

  const handleAutoRewrite = async () => {
    if (busyAction) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/graph/auto-rewrite", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setFeedback({ ok: false, text: data?.error || "No se pudo ejecutar la auto-reescritura." });
        return;
      }
      setFeedback({ ok: true, text: `Auto-reescritura aplicada en backend (v${data.revision}).` });
      await fetchTopology(true);
      triggerPulseForIds([]);
    } catch {
      setFeedback({ ok: false, text: "Error de conexión durante la auto-reescritura." });
    } finally {
      setBusyAction(false);
    }
  };

  const inspectorModal = drawerOpen
    ? createPortal(
        <div
          className="fixed inset-0 z-[125] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="graph-modal-title"
        >
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-slate-900 border border-cyan-500/40 shadow-2xl text-slate-100">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 bg-slate-950/90 border-b border-slate-800">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-300">
                  <Network className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 id="graph-modal-title" className="text-sm font-black uppercase tracking-wide truncate">
                    Grafo Reescribible en Vivo (Backend v{revision})
                  </h3>
                  <p className="text-[11px] text-slate-400 truncate">
                    {realNodes.length} nodos reales · {realEdges.length} aristas · persistido en servidor
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Cerrar panel del grafo reescribible"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {feedback && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
                    feedback.ok
                      ? "bg-emerald-950/50 border-emerald-500/40 text-emerald-200"
                      : "bg-rose-950/50 border-rose-500/40 text-rose-200"
                  }`}
                >
                  {feedback.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-xs text-slate-300">
                  {lastMutation ? lastMutation.summary : "Sincronizado con el backend"}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void fetchTopology(true)}
                    disabled={busyAction}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sincronizar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAutoRewrite()}
                    disabled={busyAction}
                    className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Auto-Reescribir</span>
                  </button>
                </div>
              </div>

              <form
                onSubmit={(e) => void handleUpsertNode(e)}
                className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3"
              >
                <div className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" />
                  <span>Incorporar o Reescribir Nodo</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={newConcept}
                    onChange={(e) => setNewConcept(e.target.value)}
                    placeholder="Concepto (ej. razonamiento_distribuido)"
                    className="rounded-lg bg-slate-900 border border-slate-700 focus:border-cyan-400 focus:outline-none px-3 py-2 text-xs text-slate-100"
                  />
                  <select
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value)}
                    className="rounded-lg bg-slate-900 border border-slate-700 focus:border-cyan-400 focus:outline-none px-3 py-2 text-xs text-slate-100"
                  >
                    <option value="tecnologia">tecnologia</option>
                    <option value="cognitiva">cognitiva</option>
                    <option value="medicina">medicina</option>
                    <option value="redes">redes</option>
                    <option value="distribuido">distribuido</option>
                    <option value="general">general</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={newContext}
                  onChange={(e) => setNewContext(e.target.value)}
                  placeholder="Contexto o regla que incorpora este nodo..."
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 focus:border-cyan-400 focus:outline-none px-3 py-2 text-xs text-slate-100"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={connectToId}
                    onChange={(e) => setConnectToId(e.target.value)}
                    className="rounded-lg bg-slate-900 border border-slate-700 focus:border-cyan-400 focus:outline-none px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="">Sin enlace inicial (opcional)</option>
                    {realNodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        Conectar con: {n.label} ({n.domain})
                      </option>
                    ))}
                  </select>
                  <select
                    value={relType}
                    onChange={(e) =>
                      setRelType(
                        e.target.value as "activates" | "modulates" | "contextualizes" | "inhibits"
                      )
                    }
                    className="rounded-lg bg-slate-900 border border-slate-700 focus:border-cyan-400 focus:outline-none px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="activates">activates (activa)</option>
                    <option value="modulates">modulates (modula)</option>
                    <option value="contextualizes">contextualizes (contextualiza)</option>
                    <option value="inhibits">inhibits (inhibe)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={busyAction || !newConcept.trim()}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  Guardar Nodo en Backend
                </button>
              </form>

              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Nodos Activos en el Backend ({realNodes.length})
                </h4>
                <div className="max-h-60 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
                  {realNodes.map((node) => (
                    <div
                      key={node.id}
                      className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: getDomainColor(node.domain) }}
                          />
                          <span className="text-xs font-bold text-slate-100 truncate">
                            {node.label}
                          </span>
                          <span className="text-[10px] text-slate-500 uppercase font-mono">
                            {node.domain}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1 line-clamp-1">
                          {node.context}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteNode(node.id)}
                        disabled={busyAction}
                        aria-label={`Eliminar nodo ${node.label}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {rewriteHistory.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-800">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Historial Reciente de Reescrituras
                  </h4>
                  <div className="space-y-1 text-[11px] font-mono text-slate-400">
                    {rewriteHistory.slice(0, 5).map((item) => (
                      <div key={item.transformer_id} className="flex items-center justify-between gap-2">
                        <span className="text-cyan-300 truncate">{item.transformer_name}</span>
                        <span>{item.nodes_updated} nodos</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  const statusWidget = createPortal(
    <div className="fixed bottom-16 left-3 sm:bottom-6 sm:left-6 z-[45] pointer-events-auto font-mono text-[10px] space-y-1.5 bg-slate-900/90 backdrop-blur-md p-2 sm:p-2.5 rounded-xl border border-slate-700/80 shadow-xl max-w-[calc(100vw-24px)] sm:max-w-xs">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 text-slate-200">
          <Activity
            className={`w-3.5 h-3.5 ${
              isThinking || autoAnimate ? "text-cyan-400 animate-pulse" : "text-emerald-400"
            }`}
          />
          <span className="font-bold uppercase tracking-wider">Grafo 3D AGI</span>
          <span className="text-[9px] text-cyan-300 font-bold">v{revision}</span>
        </div>

        <span
          className={`px-2 py-0.5 rounded-full font-bold text-[9px] ${
            syncStatus === "offline"
              ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
              : autoAnimate
              ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
              : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
          }`}
        >
          {syncStatus === "offline" ? "OFFLINE" : fpsState}
        </span>
      </div>

      <div className="text-slate-300 flex items-center justify-between gap-2 text-[9px] pt-1 border-t border-slate-800/80">
        <span>
          {realNodes.length} nodos · {realEdges.length} aristas
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoAnimate((prev) => !prev)}
            aria-label={autoAnimate ? "Pausar animación 3D" : "Reanudar animación 3D"}
            title={autoAnimate ? "Pausar animación 3D" : "Reanudar animación 3D"}
            className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
          >
            {autoAnimate ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="px-2 py-0.5 rounded-md bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-500/30 text-cyan-200 font-bold uppercase cursor-pointer transition-colors"
          >
            Gestionar
          </button>
        </div>
      </div>
    </div>,
    document.body
  );

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none touch-none">
      <canvas
        ref={canvasRef}
        className="w-full h-full block bg-transparent pointer-events-auto cursor-grab active:cursor-grabbing"
      />

      {statusWidget}
      {inspectorModal}
    </div>
  );
};
