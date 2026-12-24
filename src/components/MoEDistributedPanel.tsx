import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Cpu,
  Layers,
  Loader2,
  Network,
  Play,
  RefreshCw,
  Server,
  Sparkles,
  Zap,
} from "lucide-react";

interface MoEExpertDef {
  id: string;
  label: string;
  specialty: string;
  nominalParamsB: number;
  accent: string;
}

interface MoEUtilizationItem {
  expertId: string;
  label: string;
  specialty: string;
  nominalParamsB: number;
  activations: number;
  accent: string;
}

interface MoEShardItem {
  expertId: string;
  label: string;
  specialty: string;
  nominalParamsB: number;
  assignedNodes: Array<{
    nodeId: string;
    name: string;
    linkStatus: string;
    desiredState: string;
    role: string;
  }>;
  fallbackMode: "local_qnss" | "local_compute";
}

interface MoERunTrace {
  id: string;
  timestamp: number;
  promptPreview: string;
  topK: number;
  sparsityPercent: number;
  auxiliaryBalanceLoss: number;
  activeParamsB: number;
  effectiveParamsB: number;
  totalLatencyMs: number;
  remoteRuns: number;
  localRuns: number;
  experts: Array<{
    expertId: string;
    label: string;
    weight: number;
    mode: "remote" | "local_qnss" | "local_compute";
    nodeName: string;
    latencyMs: number;
    status: string;
  }>;
}

interface MoEExecutionResult {
  expertId: string;
  label: string;
  weight: number;
  mode: "remote" | "local_qnss" | "local_compute";
  nodeId: string | null;
  nodeName: string;
  status: "completed" | "fallback_local";
  latencyMs: number;
  opsPerSecond: number;
  jobId: string | null;
  summary: string;
  metrics: Record<string, number | string>;
}

interface MoEGateScore {
  expertId: string;
  label: string;
  specialty: string;
  logit: number;
  probability: number;
  selected: boolean;
  normalizedWeight: number;
  matchedTerms: string[];
  targetMode: "remote" | "local_qnss" | "local_compute";
  targetNodeId: string | null;
  targetNodeName: string;
  nominalParamsB: number;
}

interface MoEInferResponse {
  success: boolean;
  traceId: string;
  totalLatencyMs: number;
  activeQnssModel: {
    id: string | null;
    name: string;
    ready: boolean;
    estimatedParamsB: number;
  };
  plan: {
    promptHash: string;
    topK: number;
    totalExperts: number;
    activeExperts: number;
    sparsityPercent: number;
    auxiliaryBalanceLoss: number;
    effectiveParamsB: number;
    activeParamsB: number;
    remoteExpertCount: number;
    localExpertCount: number;
    scores: MoEGateScore[];
    selected: MoEGateScore[];
  };
  executions: MoEExecutionResult[];
  synthesis: string;
  utilization: MoEUtilizationItem[];
  recentRuns: MoERunTrace[];
}

interface MoETopologyResponse {
  success: boolean;
  activeQnssModel: {
    id: string | null;
    name: string;
    ready: boolean;
    estimatedParamsB: number;
  };
  largestSupportedModel: {
    id: string;
    name: string;
    ggufSizeMb: number;
    estimatedRamMb: number;
    quantization: string;
  } | null;
  summary: {
    totalExperts: number;
    defaultTopK: number;
    onlineRemoteNodes: number;
    activeRemoteNodes: number;
    totalNodes: number;
    totalRuns: number;
    effectiveParamsB: number;
    maxSparsityPercent: number;
  };
  experts: MoEExpertDef[];
  shardMap: MoEShardItem[];
  utilization: MoEUtilizationItem[];
  recentRuns: MoERunTrace[];
}

const SAMPLE_PROMPTS = [
  "Analiza cómo escalar inferencia QNSS con expertos MoE y rotaciones cuaterniónicas 4D.",
  "Escribe un algoritmo en TypeScript para multiplicar una matriz densa y optimizar PageRank en el grafo.",
  "Compara estrategias de memoria vectorial y similitud coseno para un clúster distribuido.",
];

export const MoEDistributedPanel: React.FC<{
  ownerFetch: (input: string, init?: RequestInit) => Promise<Response>;
  onlineNodeCount: number;
}> = ({ ownerFetch, onlineNodeCount }) => {
  const [topology, setTopology] = useState<MoETopologyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [prompt, setPrompt] = useState(SAMPLE_PROMPTS[0]);
  const [topK, setTopK] = useState<number>(2);
  const [useLocalQnss, setUseLocalQnss] = useState<boolean>(false);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<MoEInferResponse | null>(null);

  const loadTopology = useCallback(async () => {
    try {
      const res = await ownerFetch("/api/distributed/moe/topology");
      const data: MoETopologyResponse = await res.json();
      if (res.ok && data?.success) {
        setTopology(data);
      }
    } catch {
      // keep previous snapshot
    } finally {
      setLoading(false);
    }
  }, [ownerFetch]);

  useEffect(() => {
    void loadTopology();
    const timer = window.setInterval(() => {
      void loadTopology();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [loadTopology, onlineNodeCount]);

  const handleRunMoE = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!prompt.trim() || running) return;
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await ownerFetch("/api/distributed/moe/infer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          topK,
          useLocalQnss,
          temperature: 0.85,
        }),
      });
      const data: MoEInferResponse & { error?: string } = await res.json();
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error || "No se pudo ejecutar el enrutamiento MoE.");
        return;
      }
      setLastResult(data);
      setTopology((prev) =>
        prev
          ? {
              ...prev,
              utilization: data.utilization,
              recentRuns: data.recentRuns,
              summary: {
                ...prev.summary,
                totalRuns: data.recentRuns.length,
                effectiveParamsB: data.plan.effectiveParamsB,
              },
            }
          : prev
      );
    } catch (err: any) {
      setErrorMsg(err?.message || "Error de conexión ejecutando inferencia MoE.");
    } finally {
      setRunning(false);
    }
  };

  const utilizationList = lastResult?.utilization || topology?.utilization || [];
  const maxActivations = Math.max(1, ...utilizationList.map((u) => u.activations));
  const recentRuns = lastResult?.recentRuns || topology?.recentRuns || [];

  return (
    <div
      className="rounded-2xl border border-indigo-500/35 bg-slate-950/90 p-5 md:p-6 space-y-5 shadow-xl"
      data-testid="moe-distributed-panel"
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-400/40 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5 text-indigo-300" />
          </div>
          <div>
            <h3 className="text-lg font-bold font-mono tracking-wide text-slate-100">
              Orquestador MoE Distribuido (Top-K)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Enruta cada consulta hacia los expertos más afines (remotos enlazados por handshake autónomo o sandbox QNSS local), activando solo una fracción del banco de parámetros para escalar más allá de un único contenedor.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadTopology()}
          className="self-start px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Actualizar Mapa MoE
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
            <span>Expertos Totales</span>
            <Layers className="w-3.5 h-3.5 text-indigo-400" />
          </div>
          <div className="text-lg font-bold font-mono text-indigo-300 mt-1">
            {topology?.summary.totalExperts ?? 8}
          </div>
          <div className="text-[10px] text-slate-500 font-mono">Banco especializado</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
            <span>Activos / Token</span>
            <Zap className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div className="text-lg font-bold font-mono text-cyan-300 mt-1">
            Top-{lastResult?.plan.topK ?? topK}
          </div>
          <div className="text-[10px] text-slate-500 font-mono">
            {lastResult?.plan.activeParamsB ?? "—"}B activos
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
            <span>Dispersión</span>
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-lg font-bold font-mono text-emerald-300 mt-1">
            {lastResult?.plan.sparsityPercent ??
              Math.round((((topology?.summary.totalExperts ?? 8) - topK) / (topology?.summary.totalExperts ?? 8)) * 100)}
            %
          </div>
          <div className="text-[10px] text-slate-500 font-mono">Expertos omitidos</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
            <span>Escala Efectiva</span>
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-lg font-bold font-mono text-amber-300 mt-1">
            {lastResult?.plan.effectiveParamsB ?? topology?.summary.effectiveParamsB ?? "—"}B
          </div>
          <div className="text-[10px] text-slate-500 font-mono truncate">
            {topology?.largestSupportedModel
              ? `QNSS hasta ${topology.largestSupportedModel.name.replace(" Instruct", "")}`
              : "Capacidad combinada"}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
            <span>Shards Remotos</span>
            <Server className="w-3.5 h-3.5 text-teal-400" />
          </div>
          <div className="text-lg font-bold font-mono text-teal-300 mt-1">
            {topology?.summary.onlineRemoteNodes ?? 0}
          </div>
          <div className="text-[10px] text-slate-500 font-mono">
            {topology?.summary.activeRemoteNodes ?? 0} activos en línea
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 uppercase">
            <span>Balance Auxiliar</span>
            <Cpu className="w-3.5 h-3.5 text-rose-400" />
          </div>
          <div className="text-lg font-bold font-mono text-slate-100 mt-1">
            {lastResult ? lastResult.plan.auxiliaryBalanceLoss.toFixed(2) : "—"}
          </div>
          <div className="text-[10px] text-slate-500 font-mono">
            {topology?.activeQnssModel.ready
              ? `Base: ${topology.activeQnssModel.name}`
              : "Fallback Node local"}
          </div>
        </div>
      </div>

      {/* Interactive MoE Inference Tester */}
      <form
        onSubmit={handleRunMoE}
        className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-mono font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-2">
            <Network className="w-4 h-4" />
            Probar Inferencia y Enrutamiento MoE
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_PROMPTS.map((sample, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setPrompt(sample)}
                className="px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-950 hover:border-indigo-400/50 text-[10px] font-mono text-slate-300 cursor-pointer"
              >
                Ejemplo {idx + 1}
              </button>
            ))}
          </div>
        </div>

        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder="Escribe una consulta técnica para observar qué expertos MoE se activan..."
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
        />

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-slate-400">Expertos activos (Top-K):</span>
            <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
              {[1, 2, 3, 4].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTopK(k)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold cursor-pointer ${
                    topK === k
                      ? "bg-indigo-500 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  K={k}
                </button>
              ))}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-mono text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={useLocalQnss}
              onChange={(e) => setUseLocalQnss(e.target.checked)}
              className="rounded border-slate-600 bg-slate-950 text-indigo-500"
            />
            Usar modelo QNSS C++ local para experto #1 (si está listo)
          </label>

          <button
            type="submit"
            disabled={running || !prompt.trim()}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 disabled:opacity-60 text-slate-950 text-xs font-mono font-extrabold flex items-center gap-2 cursor-pointer"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {running ? "Enrutando Expertos..." : "Ejecutar Inferencia MoE"}
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs font-mono text-rose-200">
            {errorMsg}
          </div>
        )}
      </form>

      {/* Latest Routing Result: Softmax Gating Bars + Weighted Synthesis */}
      {lastResult && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4" data-testid="moe-last-result">
          <div className="xl:col-span-6 rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-mono font-bold uppercase text-cyan-300">
                Gating Softmax — Dispersión {lastResult.plan.sparsityPercent}%
              </h4>
              <span className="text-[10px] font-mono text-slate-400">
                #{lastResult.plan.promptHash} • {lastResult.totalLatencyMs} ms
              </span>
            </div>

            <div className="space-y-2.5">
              {lastResult.plan.scores.map((score) => {
                const exec = lastResult.executions.find((e) => e.expertId === score.expertId);
                return (
                  <div key={score.expertId} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono gap-2">
                      <span
                        className={`truncate ${
                          score.selected ? "text-slate-100 font-bold" : "text-slate-500"
                        }`}
                      >
                        {score.label}
                        {score.selected && exec && (
                          <span className="ml-2 text-[10px] text-emerald-300 font-normal">
                            ({exec.mode === "remote" ? `Remoto: ${exec.nodeName}` : exec.mode === "local_qnss" ? "QNSS Local" : "Local"})
                          </span>
                        )}
                      </span>
                      <span className={score.selected ? "text-cyan-300 shrink-0" : "text-slate-500 shrink-0"}>
                        {(score.probability * 100).toFixed(1)}%
                        {score.selected ? ` → w=${(score.normalizedWeight * 100).toFixed(0)}%` : ""}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          score.selected
                            ? exec?.mode === "remote"
                              ? "bg-emerald-400"
                              : "bg-indigo-400"
                            : "bg-slate-600/60"
                        }`}
                        style={{ width: `${Math.max(2, Math.round(score.probability * 100))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="xl:col-span-6 rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <h4 className="text-xs font-mono font-bold uppercase text-emerald-300">
              Síntesis Multi-Experto Combinada
            </h4>
            <pre className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-[11px] font-mono text-slate-200 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
              {lastResult.synthesis}
            </pre>
            <div className="flex flex-wrap gap-2 text-[10px] font-mono">
              {lastResult.executions.map((exec) => (
                <span
                  key={exec.expertId}
                  className={`px-2 py-1 rounded-md border ${
                    exec.mode === "remote"
                      ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                      : exec.mode === "local_qnss"
                      ? "bg-cyan-500/15 border-cyan-500/35 text-cyan-300"
                      : "bg-indigo-500/15 border-indigo-500/35 text-indigo-200"
                  }`}
                >
                  {exec.label.split(" · ")[0]}: {exec.latencyMs}ms · {exec.opsPerSecond} ops/s
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Shard Map + Historical Utilization */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 space-y-2.5">
          <h4 className="text-xs font-mono font-bold uppercase text-slate-300">
            Mapa de Fragmentación (Sharding) de Expertos
          </h4>
          {loading && !topology ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 text-xs font-mono text-slate-400">
              Cargando topología MoE...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(topology?.shardMap || []).map((shard) => {
                const onlineAssigned = shard.assignedNodes.filter((n) => n.linkStatus === "online");
                return (
                  <div
                    key={shard.expertId}
                    className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-bold text-slate-100 truncate">
                        {shard.label}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {shard.nominalParamsB}B
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug">{shard.specialty}</p>
                    <div className="text-[10px] font-mono pt-1">
                      {onlineAssigned.length > 0 ? (
                        <span className="text-emerald-300">
                          Remoto: {onlineAssigned.map((n) => n.name).join(", ")}
                        </span>
                      ) : shard.assignedNodes.length > 0 ? (
                        <span className="text-amber-300">
                          Registrado ({shard.assignedNodes[0].linkStatus}) → fallback local
                        </span>
                      ) : (
                        <span className="text-cyan-300/90">
                          {shard.fallbackMode === "local_qnss"
                            ? "Respaldo: Sandbox QNSS C++ local"
                            : "Respaldo: Motor Node.js local"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="xl:col-span-5 space-y-2.5">
          <h4 className="text-xs font-mono font-bold uppercase text-slate-300">
            Activaciones Acumuladas & Trazas Recientes
          </h4>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 space-y-2">
            {utilizationList.map((u) => (
              <div key={u.expertId} className="space-y-1">
                <div className="flex justify-between text-[10px] font-mono">
                  <span className="text-slate-300 truncate">{u.label}</span>
                  <span className="text-slate-400">{u.activations}x</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-indigo-400 transition-all"
                    style={{
                      width: `${u.activations > 0 ? Math.max(6, Math.round((u.activations / maxActivations) * 100)) : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          {recentRuns.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 space-y-2 max-h-48 overflow-y-auto">
              {recentRuns.slice(0, 6).map((run) => (
                <div
                  key={run.id}
                  className="border-b border-slate-800/70 pb-1.5 last:border-b-0 last:pb-0 text-[10px] font-mono space-y-0.5"
                >
                  <div className="flex justify-between text-slate-300 gap-2">
                    <span className="truncate">{run.promptPreview}</span>
                    <span className="text-cyan-300 shrink-0">{run.totalLatencyMs}ms</span>
                  </div>
                  <div className="text-slate-500">
                    Top-{run.topK} · {run.sparsityPercent}% disp · {run.remoteRuns} rem / {run.localRuns} loc ·{" "}
                    {run.experts.map((e) => e.label.split(" · ")[0]).join(", ")}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
