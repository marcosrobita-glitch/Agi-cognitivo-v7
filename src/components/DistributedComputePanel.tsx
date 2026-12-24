import React, { useState, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  Activity,
  Check,
  Copy,
  Cpu,
  Download,
  Gauge,
  HardDrive,
  Network,
  Pause,
  Play,
  Plus,
  Power,
  RefreshCw,
  RotateCw,
  Send,
  Server,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  Zap,
  AlertCircle,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { ownerFetch } from "../utils/ownerSessionBridge";
import { DistributedComputeSparkline } from "./DistributedComputeSparkline";
import { MoEDistributedPanel } from "./MoEDistributedPanel";
import type {
  BackendLoadSnapshot,
  ComputeJobRecord,
  ComputeJobType,
  ComputeNodeRole,
  ComputeNodeThresholds,
  PublicComputeNodeSummary,
} from "../engine/distributedComputeLogic";

interface ClusterStats {
  totalNodes: number;
  onlineCount: number;
  activeCount: number;
  awaitingPairCount: number;
  totalJobsDispatched: number;
  totalJobsCompleted: number;
  totalPendingJobs: number;
  aggregateRemoteCores: number;
  aggregateRemoteRamMb: number;
  aggregateRemoteRamUsedMb: number;
}

const ROLE_OPTIONS: Array<{ value: ComputeNodeRole; label: string; desc: string }> = [
  { value: "general", label: "General Multi-Propósito", desc: "Balanceo flexible para cualquier proceso remoto" },
  { value: "matrix-tensor", label: "Matrices y Tensores", desc: "Álgebra densa y operaciones de coma flotante" },
  { value: "quaternion-batch", label: "Cuaterniones 4D", desc: "Productos Hamilton y lotes SLERP de rotación" },
  { value: "graph-traversal", label: "Grafos y PageRank", desc: "Propagación y centralidad en grafos cognitivos" },
  { value: "vector-embeddings", label: "Vectores y Coseno", desc: "Scoring de similitud sobre embeddings" },
];

const JOB_TYPE_OPTIONS: Array<{ value: ComputeJobType; label: string }> = [
  { value: "matrix_multiply", label: "Multiplicación Matricial 64×64" },
  { value: "quaternion_batch", label: "Lote Cuaterniónico 4D (20k ops)" },
  { value: "vector_similarity", label: "Similitud Coseno Vectorial (128d)" },
  { value: "graph_pagerank", label: "PageRank en Grafo (400 nodos)" },
  { value: "text_batch_stats", label: "Análisis Estadístico de Lote Textual" },
  { value: "moe_expert", label: "Evaluación Experto MoE (Top-K)" },
];

function formatDuration(seconds: number): string {
  if (!seconds || seconds < 60) return `${Math.max(0, Math.round(seconds || 0))}s`;
  const mins = Math.floor(seconds / 60);
  const hrs = Math.floor(mins / 60);
  if (hrs > 0) return `${hrs}h ${mins % 60}m`;
  return `${mins}m ${Math.round(seconds % 60)}s`;
}

function formatRelativeTime(timestamp: number): string {
  if (!timestamp) return "nunca";
  const diffSec = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (diffSec < 5) return "hace unos seg";
  if (diffSec < 60) return `hace ${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `hace ${mins}m`;
  return `hace ${Math.floor(mins / 60)}h`;
}

function linkStatusMeta(status: PublicComputeNodeSummary["linkStatus"]) {
  switch (status) {
    case "online":
      return {
        label: "ENLAZADO",
        className: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
        dotClass: "bg-emerald-400 animate-pulse",
      };
    case "stale":
      return {
        label: "LATENCIA ALTA",
        className: "bg-amber-500/15 text-amber-300 border-amber-500/40",
        dotClass: "bg-amber-400",
      };
    case "offline":
      return {
        label: "DESCONECTADO",
        className: "bg-rose-500/15 text-rose-300 border-rose-500/40",
        dotClass: "bg-rose-400",
      };
    case "revoked":
      return {
        label: "REVOCADO",
        className: "bg-slate-800 text-slate-400 border-slate-700",
        dotClass: "bg-slate-500",
      };
    case "awaiting_pair":
    default:
      return {
        label: "ESPERANDO ENLACE",
        className: "bg-cyan-500/15 text-cyan-300 border-cyan-500/40",
        dotClass: "bg-cyan-400",
      };
  }
}

export const DistributedComputePanel: React.FC = () => {
  const [nodes, setNodes] = useState<PublicComputeNodeSummary[]>([]);
  const [backendLoad, setBackendLoad] = useState<BackendLoadSnapshot | null>(null);
  const [cluster, setCluster] = useState<ClusterStats>({
    totalNodes: 0,
    onlineCount: 0,
    activeCount: 0,
    awaitingPairCount: 0,
    totalJobsDispatched: 0,
    totalJobsCompleted: 0,
    totalPendingJobs: 0,
    aggregateRemoteCores: 0,
    aggregateRemoteRamMb: 0,
    aggregateRemoteRamUsedMb: 0,
  });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: "ok" | "error" | "info"; text: string } | null>(null);

  // Script Generator Form State
  const [showCreator, setShowCreator] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newRole, setNewRole] = useState<ComputeNodeRole>("general");
  const [newAutoMode, setNewAutoMode] = useState(true);
  const [newDirectUrl, setNewDirectUrl] = useState("");
  const [newThresholds, setNewThresholds] = useState<ComputeNodeThresholds>({
    autoWakeCpuPercent: 65,
    autoWakeRamPercent: 72,
    maxConcurrentJobs: 4,
    ramLimitMb: 1024,
    idlePauseSeconds: 180,
  });

  // Generated Blueprint Viewer
  const [activeScriptModal, setActiveScriptModal] = useState<{
    nodeId: string;
    nodeName: string;
    tokenPrefix: string;
    masterOrigin: string;
    script: string;
  } | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);

  // Dispatch & Thresholds Tuning State
  const [jobType, setJobType] = useState<ComputeJobType>("matrix_multiply");
  const [customJobLabel, setCustomJobLabel] = useState("");
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [editingThresholds, setEditingThresholds] = useState<ComputeNodeThresholds | null>(null);
  const [jobFilter, setJobFilter] = useState<"all" | "queued" | "completed" | "failed">("all");

  const showToast = useCallback((kind: "ok" | "error" | "info", text: string) => {
    setBanner({ kind, text });
  }, []);

  const fetchCluster = useCallback(async () => {
    try {
      const res = await ownerFetch("/api/distributed/nodes");
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && Array.isArray(data.nodes)) {
        setNodes(data.nodes);
        if (data.backendLoad) setBackendLoad(data.backendLoad);
        if (data.cluster) setCluster(data.cluster);
        setSelectedNodeId((prev) => {
          if (prev && data.nodes.some((n: PublicComputeNodeSummary) => n.nodeId === prev)) {
            return prev;
          }
          return data.nodes.length > 0 ? data.nodes[0].nodeId : null;
        });
      }
    } catch {
      // Keep UI responsive during transient restart
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    void fetchCluster();
    const timer = window.setInterval(() => {
      void fetchCluster();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [fetchCluster]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.nodeId === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );

  useEffect(() => {
    if (selectedNode) {
      setEditingThresholds(selectedNode.thresholds);
    } else {
      setEditingThresholds(null);
    }
  }, [selectedNode?.nodeId]);

  const filteredJobs = useMemo(() => {
    if (!selectedNode) return [];
    if (jobFilter === "all") return selectedNode.jobHistory;
    if (jobFilter === "queued") {
      return selectedNode.jobHistory.filter(
        (j) => j.status === "queued" || j.status === "dispatched" || j.status === "running"
      );
    }
    return selectedNode.jobHistory.filter((j) => j.status === jobFilter);
  }, [selectedNode, jobFilter]);

  const handleCreateServerScript = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim() || `Nodo-Computo-${nodes.length + 1}`;
    setBusyAction("create");
    setBanner(null);
    try {
      const res = await ownerFetch("/api/distributed/nodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          description: newDescription.trim(),
          role: newRole,
          autoMode: newAutoMode,
          directApiUrl: newDirectUrl.trim() || undefined,
          thresholds: newThresholds,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        showToast("error", data?.error || "No se pudo crear el script del servidor.");
        return;
      }

      setActiveScriptModal({
        nodeId: data.node.nodeId,
        nodeName: data.node.name,
        tokenPrefix: data.tokenPrefix,
        masterOrigin: data.masterOrigin,
        script: data.script,
      });
      setSelectedNodeId(data.node.nodeId);
      setNewName("");
      setNewDescription("");
      setNewDirectUrl("");
      setShowCreator(false);
      await fetchCluster();
      showToast("ok", `Servidor '${data.node.name}' creado. Copia el script y pégalo en otra sesión de Google AI Studio.`);
    } catch (err: any) {
      showToast("error", err?.message || "Error creando el servidor de cómputo.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerateScript = async (node: PublicComputeNodeSummary) => {
    setBusyAction(`regen-${node.nodeId}`);
    try {
      const res = await ownerFetch(`/api/distributed/nodes/${encodeURIComponent(node.nodeId)}/regenerate-script`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        showToast("error", data?.error || "No se pudo regenerar el script.");
        return;
      }
      setActiveScriptModal({
        nodeId: data.node.nodeId,
        nodeName: data.node.name,
        tokenPrefix: data.tokenPrefix,
        masterOrigin: data.masterOrigin,
        script: data.script,
      });
      await fetchCluster();
      showToast("info", `Token rotado para '${node.name}'. Usa el nuevo script para volver a enlazarlo.`);
    } catch (err: any) {
      showToast("error", err?.message || "Error regenerando el script.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleControlNode = async (
    nodeId: string,
    payload: {
      autoMode?: boolean;
      desiredState?: "active" | "paused" | "stopped";
      thresholds?: ComputeNodeThresholds;
    },
    successMsg?: string
  ) => {
    setBusyAction(`ctrl-${nodeId}`);
    try {
      const res = await ownerFetch(`/api/distributed/nodes/${encodeURIComponent(nodeId)}/control`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        showToast("error", data?.error || "No se pudo actualizar el nodo.");
        return;
      }
      await fetchCluster();
      if (successMsg) showToast("ok", successMsg);
    } catch (err: any) {
      showToast("error", err?.message || "Error de conexión actualizando el nodo.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDispatchToNode = async (node: PublicComputeNodeSummary) => {
    setBusyAction(`dispatch-${node.nodeId}`);
    try {
      const res = await ownerFetch(`/api/distributed/nodes/${encodeURIComponent(node.nodeId)}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: jobType,
          label: customJobLabel.trim() || undefined,
          wakeIfStandby: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        showToast("error", data?.error || "No se pudo despachar el proceso.");
        return;
      }
      setCustomJobLabel("");
      await fetchCluster();
      showToast(
        "ok",
        `Proceso ${data.job.id} encolado en '${node.name}'${data.wokeAutomatically ? " (nodo activado automáticamente)" : ""}.`
      );
    } catch (err: any) {
      showToast("error", err?.message || "Error enviando el trabajo al servidor remoto.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleAutoDispatchCluster = async () => {
    setBusyAction("auto-dispatch");
    try {
      const res = await ownerFetch("/api/distributed/auto-dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: jobType,
          label: customJobLabel.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        showToast("error", data?.error || "Error evaluando auto-despacho.");
        return;
      }
      await fetchCluster();
      if (data.dispatched) {
        showToast("ok", `${data.decision.reason} Proceso ${data.job.id} enviado.`);
        setSelectedNodeId(data.node.nodeId);
      } else {
        showToast("info", data.decision.reason);
      }
    } catch (err: any) {
      showToast("error", err?.message || "Error en auto-despacho distribuido.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearQueue = async (node: PublicComputeNodeSummary) => {
    setBusyAction(`clear-${node.nodeId}`);
    try {
      const res = await ownerFetch(`/api/distributed/nodes/${encodeURIComponent(node.nodeId)}/cancel-queue`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        await fetchCluster();
        showToast("info", `Cola vaciada (${data.cancelledCount} procesos cancelados).`);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteNode = async (node: PublicComputeNodeSummary) => {
    setBusyAction(`del-${node.nodeId}`);
    try {
      const res = await ownerFetch(`/api/distributed/nodes/${encodeURIComponent(node.nodeId)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok && data?.success) {
        await fetchCluster();
        showToast("info", `Servidor '${node.name}' eliminado del clúster.`);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyScript = async () => {
    if (!activeScriptModal) return;
    try {
      await navigator.clipboard.writeText(activeScriptModal.script);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2200);
    } catch {
      showToast("error", "No se pudo copiar al portapapeles. Selecciona el texto y copia manualmente.");
    }
  };

  const handleDownloadScript = () => {
    if (!activeScriptModal) return;
    const blob = new Blob([activeScriptModal.script], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `servidor-computo-${activeScriptModal.nodeId}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const renderJobStatusBadge = (status: ComputeJobRecord["status"]) => {
    switch (status) {
      case "completed":
        return "bg-emerald-500/15 text-emerald-300 border-emerald-500/35";
      case "failed":
        return "bg-rose-500/15 text-rose-300 border-rose-500/35";
      case "cancelled":
        return "bg-slate-800 text-slate-400 border-slate-700";
      case "dispatched":
      case "running":
        return "bg-cyan-500/15 text-cyan-300 border-cyan-500/35";
      default:
        return "bg-amber-500/15 text-amber-300 border-amber-500/35";
    }
  };

  return (
    <section className="space-y-6" aria-label="Panel de Cómputo Distribuido Bajo Demanda">
      {/* Header Hero Strip */}
      <div className="rounded-2xl border border-cyan-500/30 bg-slate-950/90 p-5 md:p-6 shadow-xl">
        <div className="space-y-4">
          <div className="flex items-start gap-3 pr-0 md:pr-16">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <Network className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h2 className="text-xl font-bold font-mono tracking-wide text-slate-100">
                Cómputo Distribuido & MoE Bajo Demanda
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Genera servidores remotos con <span className="text-emerald-300 font-semibold">handshake autónomo sin token manual</span>: se enlazan solos al arrancar, reportan telemetría real y ejecutan fragmentos expertos MoE (Top-K) junto al sandbox QNSS.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowCreator((v) => !v)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 text-xs font-mono font-extrabold flex items-center gap-2 shadow-lg shadow-cyan-500/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {showCreator ? "Cerrar Creador" : "Crear Script de Servidor"}
            </button>

            <button
              type="button"
              onClick={() => void fetchCluster()}
              className="px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-mono font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Actualizar Telemetría
            </button>

            <span className="px-3 py-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 text-[11px] font-mono font-semibold">
              Auto-Handshake: Sin token manual
            </span>
          </div>
        </div>

        {/* Live Backend & Cluster Summary Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3 mt-5">
          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
              <span>CPU Backend Local</span>
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
            </div>
            <div className="text-lg font-bold font-mono text-cyan-300 mt-1">
              {backendLoad ? `${backendLoad.cpuPercent}%` : "—"}
            </div>
            <div className="text-[10px] text-slate-500 font-mono">
              {backendLoad ? `${backendLoad.cpuCores} vCPU • load ${backendLoad.loadAvg1m}` : "Muestreando..."}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
              <span>RAM Backend Local</span>
              <HardDrive className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-lg font-bold font-mono text-emerald-300 mt-1">
              {backendLoad ? `${backendLoad.ramPercent}%` : "—"}
            </div>
            <div className="text-[10px] text-slate-500 font-mono">
              {backendLoad ? `${backendLoad.ramUsedMb}/${backendLoad.ramTotalMb} MB` : "Muestreando..."}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
              <span>Servidores Creados</span>
              <Server className="w-3.5 h-3.5 text-slate-300" />
            </div>
            <div className="text-lg font-bold font-mono text-slate-100 mt-1">
              {cluster.totalNodes}
            </div>
            <div className="text-[10px] text-slate-500 font-mono">
              {cluster.onlineCount} en línea • {cluster.awaitingPairCount} sin enlazar
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
              <span>Nodos Activos (ON)</span>
              <Power className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-lg font-bold font-mono text-emerald-300 mt-1">
              {cluster.activeCount}
            </div>
            <div className="text-[10px] text-slate-500 font-mono">
              {cluster.aggregateRemoteCores} vCPU remotos
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
              <span>RAM Remota Enlazada</span>
              <Gauge className="w-3.5 h-3.5 text-cyan-400" />
            </div>
            <div className="text-lg font-bold font-mono text-slate-100 mt-1">
              {cluster.aggregateRemoteRamMb > 0 ? `${Math.round(cluster.aggregateRemoteRamMb / 1024 * 10) / 10} GB` : "0 GB"}
            </div>
            <div className="text-[10px] text-slate-500 font-mono">
              {cluster.aggregateRemoteRamUsedMb} MB en uso
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
              <span>Procesos Remotos</span>
              <Activity className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <div className="text-lg font-bold font-mono text-amber-300 mt-1">
              {cluster.totalJobsCompleted}/{cluster.totalJobsDispatched}
            </div>
            <div className="text-[10px] text-slate-500 font-mono">
              {cluster.totalPendingJobs} en cola pendiente
            </div>
          </div>
        </div>
      </div>

      {/* Status Toast Banner */}
      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs font-mono ${
            banner.kind === "ok"
              ? "bg-emerald-950/60 border-emerald-500/40 text-emerald-200"
              : banner.kind === "error"
              ? "bg-rose-950/60 border-rose-500/40 text-rose-200"
              : "bg-cyan-950/60 border-cyan-500/40 text-cyan-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.kind === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Cerrar aviso"
            className="text-current/70 hover:text-current cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Script Creator Form */}
      {(showCreator || nodes.length === 0) && (
        <form
          onSubmit={handleCreateServerScript}
          className="rounded-2xl border border-emerald-500/35 bg-slate-900/90 p-5 space-y-4 shadow-lg"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold font-mono uppercase tracking-wider text-emerald-300">
                Nuevo Servidor de Cómputo (1 Script = 1 Servidor Individual)
              </h3>
            </div>
            {nodes.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCreator(false)}
                className="text-xs font-mono text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>

          <p className="text-xs text-slate-400">
            Al crear un servidor se genera su prompt completo con <span className="text-emerald-300 font-semibold">auto-handshake autónomo</span> (sin necesidad de copiar tokens) y sus fragmentos expertos <span className="text-indigo-300 font-semibold">MoE</span>. Solo pégalo en otra sesión y se enlazará apenas arranque.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-[11px] font-mono text-slate-300">Nombre del Servidor *</span>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej: Nodo-Alpha-Matrices"
                required
                maxLength={64}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[11px] font-mono text-slate-300">Especialización</span>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as ComputeNodeRole)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-cyan-400"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="block space-y-1.5" role="group" aria-label="Modo inicial de activación">
              <span className="text-[11px] font-mono text-slate-300">Modo Inicial de Activación</span>
              <div className="flex rounded-xl border border-slate-700 bg-slate-950 p-1">
                <button
                  type="button"
                  aria-pressed={newAutoMode}
                  onClick={() => setNewAutoMode(true)}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-mono font-bold transition-colors cursor-pointer ${
                    newAutoMode ? "bg-cyan-500 text-slate-950" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  AUTO
                </button>
                <button
                  type="button"
                  aria-pressed={!newAutoMode}
                  onClick={() => setNewAutoMode(false)}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-mono font-bold transition-colors cursor-pointer ${
                    !newAutoMode ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  MANUAL
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-[11px] font-mono text-slate-300">Descripción / Propósito (opcional)</span>
              <input
                type="text"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Descarga operaciones matriciales cuando el backend supera 65% CPU"
                maxLength={240}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-[11px] font-mono text-slate-300">URL Pública Directa (opcional, se completa al enlazar)</span>
              <input
                type="url"
                value={newDirectUrl}
                onChange={(e) => setNewDirectUrl(e.target.value)}
                placeholder="https://ais-dev-otro-servidor.run.app"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1">
            <label className="block space-y-1">
              <span className="text-[10px] font-mono text-slate-400">Auto-Activar CPU ≥ %</span>
              <input
                type="number"
                min={10}
                max={98}
                value={newThresholds.autoWakeCpuPercent}
                onChange={(e) =>
                  setNewThresholds((prev) => ({ ...prev, autoWakeCpuPercent: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-mono text-slate-400">Auto-Activar RAM ≥ %</span>
              <input
                type="number"
                min={15}
                max={98}
                value={newThresholds.autoWakeRamPercent}
                onChange={(e) =>
                  setNewThresholds((prev) => ({ ...prev, autoWakeRamPercent: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-mono text-slate-400">Máx. Jobs Concurrentes</span>
              <input
                type="number"
                min={1}
                max={32}
                value={newThresholds.maxConcurrentJobs}
                onChange={(e) =>
                  setNewThresholds((prev) => ({ ...prev, maxConcurrentJobs: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] font-mono text-slate-400">Límite RAM Remota (MB)</span>
              <input
                type="number"
                min={128}
                max={32768}
                step={128}
                value={newThresholds.ramLimitMb}
                onChange={(e) =>
                  setNewThresholds((prev) => ({ ...prev, ramLimitMb: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-100"
              />
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={busyAction === "create"}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-mono font-extrabold text-xs flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {busyAction === "create" ? "Generando Script..." : "Crear Servidor y Generar Script"}
            </button>
          </div>
        </form>
      )}

      {/* Main Split: 1 Metric Card per Server + Selected Node Control & Telemetry */}
      {loading ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-10 text-center text-sm font-mono text-slate-400">
          Cargando estado del clúster distribuido...
        </div>
      ) : nodes.length > 0 ? (
        <div className="space-y-6">
          {/* Individual Server Cards Grid (1 card = 1 created server) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-300">
                Servidores Registrados ({nodes.length}) — Métricas Individuales por Nodo
              </h3>
              <button
                type="button"
                onClick={handleAutoDispatchCluster}
                disabled={busyAction === "auto-dispatch"}
                className="px-3 py-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 text-[11px] font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                Auto-Despachar por Carga
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="compute-node-grid">
              {nodes.map((node) => {
                const statusInfo = linkStatusMeta(node.linkStatus);
                const isSelected = node.nodeId === selectedNodeId;
                const isPowerOn = node.desiredState === "active";
                const cpu = node.latestTelemetry?.cpuPercent ?? 0;
                const ram = node.latestTelemetry?.ramPercent ?? 0;

                return (
                  <div
                    key={node.nodeId}
                    data-testid={`compute-node-card-${node.nodeId}`}
                    className={`rounded-2xl border p-4 transition-all flex flex-col gap-3 ${
                      isSelected
                        ? "border-cyan-400 bg-slate-900/95 shadow-lg shadow-cyan-500/10"
                        : "border-slate-800 bg-slate-950/85 hover:border-slate-700"
                    }`}
                  >
                    {/* Card Top */}
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedNodeId(node.nodeId)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${statusInfo.dotClass}`} />
                          <h4 className="font-bold font-mono text-sm text-slate-100 truncate">
                            {node.name}
                          </h4>
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 mt-0.5 truncate">
                          ID: {node.nodeId} • {ROLE_OPTIONS.find((r) => r.value === node.role)?.label || node.role}
                        </div>
                      </button>

                      <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border shrink-0 ${statusInfo.className}`}>
                        {statusInfo.label}
                      </span>
                    </div>

                    {Array.isArray(node.expertShards) && node.expertShards.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {node.expertShards.map((shard) => (
                          <span
                            key={shard}
                            className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-indigo-500/35 bg-indigo-500/10 text-indigo-200"
                          >
                            MoE:{shard}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Resource Bars */}
                    <div className="grid grid-cols-2 gap-3 text-[11px] font-mono">
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-400">
                          <span>CPU Remota</span>
                          <span className="text-cyan-300">{node.latestTelemetry ? `${cpu}%` : "—"}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div className="h-full bg-cyan-400 transition-all" style={{ width: `${cpu}%` }} />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-slate-400">
                          <span>RAM Remota</span>
                          <span className="text-emerald-300">{node.latestTelemetry ? `${ram}%` : "—"}</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div className="h-full bg-emerald-400 transition-all" style={{ width: `${ram}%` }} />
                        </div>
                      </div>
                    </div>

                    {/* Per-Server Telemetry Numbers */}
                    <div className="grid grid-cols-3 gap-2 text-center rounded-xl bg-slate-950/80 border border-slate-800/80 p-2 font-mono">
                      <div>
                        <div className="text-[9px] text-slate-500 uppercase">Enviados</div>
                        <div className="text-xs font-bold text-slate-200">{node.metrics.totalJobsSent}</div>
                      </div>
                      <div>
                        <div className="text-[9px] text-slate-500 uppercase">En Cola</div>
                        <div className="text-xs font-bold text-amber-300">{node.pendingCount}</div>
                      </div>
                      <div>
                        <div className="text-[9px] text-slate-500 uppercase">Latencia</div>
                        <div className="text-xs font-bold text-cyan-300">
                          {node.metrics.avgLatencyMs > 0 ? `${node.metrics.avgLatencyMs}ms` : "—"}
                        </div>
                      </div>
                    </div>

                    {/* Quick AUTO/MANUAL + ON/OFF Toggle Row */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          void handleControlNode(
                            node.nodeId,
                            { autoMode: !node.autoMode },
                            `'${node.name}' cambiado a modo ${!node.autoMode ? "AUTO" : "MANUAL"}.`
                          )
                        }
                        aria-label={`Cambiar modo AUTO o MANUAL de ${node.name}`}
                        className={`flex-1 py-1.5 px-2.5 rounded-lg border text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                          node.autoMode
                            ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25"
                            : "border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                        }`}
                      >
                        {node.autoMode ? "AUTO" : "MANUAL"}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void handleControlNode(
                            node.nodeId,
                            { desiredState: isPowerOn ? "stopped" : "active" },
                            isPowerOn ? `'${node.name}' detenido (OFF).` : `'${node.name}' activado (ON).`
                          )
                        }
                        aria-label={`${isPowerOn ? "Apagar" : "Encender"} ${node.name}`}
                        className={`flex-1 py-1.5 px-2.5 rounded-lg border text-[11px] font-mono font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          isPowerOn
                            ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                            : "border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {isPowerOn ? "ON" : "OFF"}
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedNodeId(node.nodeId)}
                        className="py-1.5 px-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-[11px] font-mono cursor-pointer"
                      >
                        Ver Panel
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detailed Control & Telemetry Panel for Selected Server */}
          {selectedNode && (
            <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-5 md:p-6 space-y-6">
              {/* Top Control Bar */}
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-lg font-bold font-mono text-slate-100">{selectedNode.name}</h3>
                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${linkStatusMeta(selectedNode.linkStatus).className}`}>
                      {linkStatusMeta(selectedNode.linkStatus).label}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-emerald-950/60 border border-emerald-500/35 text-emerald-300">
                      {selectedNode.authMode === "auto_handshake"
                        ? "Auto-Handshake (sesión efímera)"
                        : `Token: ${selectedNode.tokenPrefix}••••`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {selectedNode.description || "Servidor remoto de cómputo enlazado por API propia con telemetría y cola de procesos."}
                    {" • "}
                    <span className="font-mono text-slate-500">
                      Último heartbeat: {formatRelativeTime(selectedNode.lastHeartbeatAt)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleControlNode(
                        selectedNode.nodeId,
                        { desiredState: "active" },
                        `Servidor '${selectedNode.name}' encendido (ON).`
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer ${
                      selectedNode.desiredState === "active"
                        ? "bg-emerald-500 text-slate-950 border-emerald-400"
                        : "bg-slate-900 text-emerald-300 border-emerald-500/40 hover:bg-emerald-950/50"
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    Activar
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void handleControlNode(
                        selectedNode.nodeId,
                        { desiredState: "paused" },
                        `Servidor '${selectedNode.name}' puesto en pausa.`
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer ${
                      selectedNode.desiredState === "paused"
                        ? "bg-amber-500 text-slate-950 border-amber-400"
                        : "bg-slate-900 text-amber-300 border-amber-500/40 hover:bg-amber-950/50"
                    }`}
                  >
                    <Pause className="w-3.5 h-3.5" />
                    Pausar
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void handleControlNode(
                        selectedNode.nodeId,
                        { desiredState: "stopped" },
                        `Servidor '${selectedNode.name}' detenido (OFF).`
                      )
                    }
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer ${
                      selectedNode.desiredState === "stopped"
                        ? "bg-rose-500 text-slate-950 border-rose-400"
                        : "bg-slate-900 text-rose-300 border-rose-500/40 hover:bg-rose-950/50"
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    Parar
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleRegenerateScript(selectedNode)}
                    disabled={busyAction === `regen-${selectedNode.nodeId}`}
                    className="px-3 py-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Regenerar Script
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDeleteNode(selectedNode)}
                    aria-label={`Eliminar servidor ${selectedNode.name}`}
                    className="px-2.5 py-1.5 rounded-lg border border-rose-500/35 bg-rose-950/30 hover:bg-rose-900/50 text-rose-300 text-xs font-mono flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Eliminar
                  </button>
                </div>
              </div>

              {/* Remote Telemetry Gauges + Sparkline */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">CPU Remota</div>
                    <div className="text-xl font-bold font-mono text-cyan-300 mt-1">
                      {selectedNode.latestTelemetry ? `${selectedNode.latestTelemetry.cpuPercent}%` : "Esperando"}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      {selectedNode.latestTelemetry
                        ? `${selectedNode.latestTelemetry.cpuCores} vCPU • load ${selectedNode.latestTelemetry.loadAvg1m}`
                        : "Sin enlace aún"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">RAM Remota</div>
                    <div className="text-xl font-bold font-mono text-emerald-300 mt-1">
                      {selectedNode.latestTelemetry ? `${selectedNode.latestTelemetry.ramPercent}%` : "Esperando"}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      {selectedNode.latestTelemetry
                        ? `${selectedNode.latestTelemetry.ramUsedMb}/${selectedNode.latestTelemetry.ramTotalMb} MB`
                        : "Sin enlace aún"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Heap / RSS</div>
                    <div className="text-base font-bold font-mono text-slate-200 mt-1">
                      {selectedNode.latestTelemetry
                        ? `${selectedNode.latestTelemetry.heapUsedMb} / ${selectedNode.latestTelemetry.rssMb} MB`
                        : "—"}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      Lag EL: {selectedNode.latestTelemetry ? `${selectedNode.latestTelemetry.eventLoopLagMs} ms` : "—"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Uptime / Éxito</div>
                    <div className="text-base font-bold font-mono text-slate-200 mt-1">
                      {selectedNode.latestTelemetry
                        ? formatDuration(selectedNode.latestTelemetry.uptimeSeconds)
                        : "—"}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                      Éxito {selectedNode.metrics.successRatePercent}% • {selectedNode.metrics.totalPayloadKb} KB
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <DistributedComputeSparkline history={selectedNode.telemetryHistory} />
                </div>
              </div>

              {/* Dispatch Workload + Threshold Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-mono font-bold uppercase text-cyan-300 flex items-center gap-2">
                      <Send className="w-3.5 h-3.5" />
                      Enviar Proceso al Servidor Remoto
                    </h4>
                    {selectedNode.pendingCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleClearQueue(selectedNode)}
                        className="text-[10px] font-mono text-rose-300 hover:text-rose-200 cursor-pointer"
                      >
                        Vaciar cola ({selectedNode.pendingCount})
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[10px] font-mono text-slate-400">Tipo de Cómputo</span>
                      <select
                        value={jobType}
                        onChange={(e) => setJobType(e.target.value as ComputeJobType)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
                      >
                        {JOB_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[10px] font-mono text-slate-400">Etiqueta (opcional)</span>
                      <input
                        type="text"
                        value={customJobLabel}
                        onChange={(e) => setCustomJobLabel(e.target.value)}
                        placeholder="Ej: Lote cognitivo #12"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDispatchToNode(selectedNode)}
                      disabled={busyAction === `dispatch-${selectedNode.nodeId}`}
                      className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-mono font-bold text-xs flex items-center gap-2 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Despachar a {selectedNode.name}
                    </button>
                    <span className="text-[11px] text-slate-500 self-center">
                      {selectedNode.linkStatus === "online"
                        ? "El servidor lo ejecutará en su próximo ciclo poll (≤2s)."
                        : "Quedará en cola y se ejecutará apenas el servidor remoto se enlace y active."}
                    </span>
                  </div>
                </div>

                {editingThresholds && (
                  <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                    <h4 className="text-xs font-mono font-bold uppercase text-emerald-300 flex items-center gap-2">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Umbrales de Auto-Activación
                    </h4>
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono text-slate-400">CPU ≥ %</span>
                        <input
                          type="number"
                          min={10}
                          max={98}
                          value={editingThresholds.autoWakeCpuPercent}
                          onChange={(e) =>
                            setEditingThresholds({ ...editingThresholds, autoWakeCpuPercent: Number(e.target.value) })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-slate-100"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono text-slate-400">RAM ≥ %</span>
                        <input
                          type="number"
                          min={15}
                          max={98}
                          value={editingThresholds.autoWakeRamPercent}
                          onChange={(e) =>
                            setEditingThresholds({ ...editingThresholds, autoWakeRamPercent: Number(e.target.value) })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-slate-100"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono text-slate-400">Concurrencia</span>
                        <input
                          type="number"
                          min={1}
                          max={32}
                          value={editingThresholds.maxConcurrentJobs}
                          onChange={(e) =>
                            setEditingThresholds({ ...editingThresholds, maxConcurrentJobs: Number(e.target.value) })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-slate-100"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono text-slate-400">Límite RAM MB</span>
                        <input
                          type="number"
                          min={128}
                          max={32768}
                          step={128}
                          value={editingThresholds.ramLimitMb}
                          onChange={(e) =>
                            setEditingThresholds({ ...editingThresholds, ramLimitMb: Number(e.target.value) })
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-slate-100"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleControlNode(
                          selectedNode.nodeId,
                          { thresholds: editingThresholds },
                          `Umbrales guardados para '${selectedNode.name}'.`
                        )
                      }
                      className="w-full py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-mono font-bold cursor-pointer"
                    >
                      Guardar Umbrales
                    </button>
                  </div>
                )}
              </div>

              {/* Process Telemetry Table + Event Log */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-8 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-mono font-bold uppercase text-slate-200">
                      Telemetría de Procesos Enviados ({filteredJobs.length})
                    </h4>
                    <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-0.5 text-[10px] font-mono">
                      {(["all", "queued", "completed", "failed"] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setJobFilter(f)}
                          className={`px-2 py-1 rounded-md cursor-pointer ${
                            jobFilter === f ? "bg-cyan-500 text-slate-950 font-bold" : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {f === "all" ? "Todos" : f === "queued" ? "En Cola" : f === "completed" ? "OK" : "Error"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredJobs.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/60 p-6 text-center text-xs font-mono text-slate-500">
                      No hay procesos registrados con este filtro. Usa el despachador de arriba para enviar el primer lote de cómputo.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-800">
                      <table className="w-full text-left text-xs font-mono">
                        <thead className="bg-slate-900/90 text-[10px] text-slate-400 uppercase">
                          <tr>
                            <th className="px-3 py-2.5">Proceso</th>
                            <th className="px-3 py-2.5">Estado</th>
                            <th className="px-3 py-2.5">Origen</th>
                            <th className="px-3 py-2.5">Duración</th>
                            <th className="px-3 py-2.5">CPU/RAM</th>
                            <th className="px-3 py-2.5 text-right">Detalle</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80 bg-slate-950/70">
                          {filteredJobs.map((job) => {
                            const isExpanded = expandedJobId === job.id;
                            return (
                              <React.Fragment key={job.id}>
                                <tr className="hover:bg-slate-900/50">
                                  <td className="px-3 py-2.5">
                                    <div className="font-semibold text-slate-200">{job.label}</div>
                                    <div className="text-[10px] text-slate-500">{job.id} • {job.type}</div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${renderJobStatusBadge(job.status)}`}>
                                      {job.status}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-400">
                                    {job.triggerSource === "auto_load" ? "AUTO" : job.triggerSource}
                                  </td>
                                  <td className="px-3 py-2.5 text-cyan-300">
                                    {typeof job.durationMs === "number" ? `${job.durationMs} ms` : "—"}
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-400">
                                    {typeof job.remoteCpuAtRun === "number"
                                      ? `${job.remoteCpuAtRun}% / ${job.remoteRamMbAtRun || 0}MB`
                                      : "—"}
                                  </td>
                                  <td className="px-3 py-2.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() => setExpandedJobId(isExpanded ? null : job.id)}
                                      aria-label={`${isExpanded ? "Ocultar" : "Ver"} detalle de ${job.id}`}
                                      className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 cursor-pointer"
                                    >
                                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                      {isExpanded ? "Ocultar" : "Ver"}
                                    </button>
                                  </td>
                                </tr>
                                {isExpanded && (
                                  <tr className="bg-slate-900/40">
                                    <td colSpan={6} className="px-4 py-3 text-[11px] space-y-2">
                                      <div className="text-slate-300">{job.payloadSummary}</div>
                                      {job.resultSummary && (
                                        <div className="text-emerald-300">Resultado: {job.resultSummary}</div>
                                      )}
                                      {job.error && (
                                        <div className="text-rose-300">Error: {job.error}</div>
                                      )}
                                      {job.resultPreview && (
                                        <pre className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[10px] text-slate-300 overflow-x-auto max-h-40">
                                          {JSON.stringify(job.resultPreview, null, 2)}
                                        </pre>
                                      )}
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="xl:col-span-4 space-y-3">
                  <h4 className="text-xs font-mono font-bold uppercase text-slate-200 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan-400" />
                    Eventos del Nodo
                  </h4>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 max-h-80 overflow-y-auto space-y-2 text-[11px] font-mono">
                    {selectedNode.events.length === 0 ? (
                      <div className="text-slate-500">Sin eventos registrados.</div>
                    ) : (
                      selectedNode.events.map((evt) => (
                        <div key={evt.id} className="border-b border-slate-800/70 pb-2 last:border-b-0 last:pb-0">
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span className="uppercase text-cyan-400">{evt.kind}</span>
                            <span>{new Date(evt.timestamp).toLocaleTimeString()}</span>
                          </div>
                          <div className="text-slate-300 mt-0.5">{evt.message}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Distributed Top-K MoE Orchestrator */}
      <MoEDistributedPanel
        ownerFetch={ownerFetch}
        onlineNodeCount={cluster.onlineCount}
      />

      {/* Blueprint Script Modal (Portal so it renders above sticky Header z-40) */}
      {activeScriptModal &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/90 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Script de servidor para ${activeScriptModal.nodeName}`}
          >
            <div className="w-full max-w-4xl max-h-[88vh] rounded-2xl border border-cyan-500/40 bg-slate-900 shadow-2xl flex flex-col overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-slate-950">
                <div>
                  <h3 className="text-sm font-bold font-mono text-cyan-300">
                    Script Completo — {activeScriptModal.nodeName} ({activeScriptModal.nodeId})
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Copia todo el texto y pégalo en una nueva sesión de Google AI Studio para levantar el servidor de cómputo enlazado.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveScriptModal(null)}
                  aria-label="Cerrar ventana de script"
                  className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-slate-900/90 border-b border-slate-800 text-[11px] font-mono">
                <div className="text-slate-300">
                  Backend Principal: <span className="text-emerald-300">{activeScriptModal.masterOrigin}</span>
                  {" • "}Enlace: <span className="text-cyan-300">Auto-Handshake autónomo (sin token manual)</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyScript()}
                    className="px-3.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedScript ? "Copiado" : "Copiar Script"}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadScript}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar .md
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-4 bg-slate-950">
                <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                  {activeScriptModal.script}
                </pre>
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
};
