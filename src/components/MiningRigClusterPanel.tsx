import React, { useState, useEffect, useCallback } from "react";
import {
  Cpu,
  Terminal,
  Copy,
  Check,
  Download,
  RefreshCw,
  Play,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Zap,
  Server,
  HardDrive,
  Activity,
  Trash2,
  Wrench,
  Send,
} from "lucide-react";
import { ownerFetch } from "../utils/ownerSessionBridge";

interface RigGpuAudit {
  slotIndex: number;
  name: string;
  vendor: string;
  vramMb: number;
  pnpErrorCode: number;
  status: string;
  driverVersion: string;
  functional: boolean;
  blockerReason?: string;
}

interface RigHardwareAudit {
  hostname: string;
  osVersion: string;
  cpuName: string;
  cpuCores: number;
  totalRamMb: number;
  freeRamMb: number;
  pagefileTotalMb: number;
  pagefileFreeMb: number;
  vulkanAvailable: boolean;
  openclAvailable: boolean;
  llamaServerInstalled: boolean;
  llamaServerPath?: string;
  ollamaInstalled: boolean;
  localEngineActive: boolean;
  localEnginePort: number;
  detectedModelFile?: string;
  gpus: RigGpuAudit[];
}

interface RigBridgeDecision {
  activeBridge: string;
  functionalGpuCount: number;
  totalGpuCount: number;
  totalVramMb: number;
  usableVramMb: number;
  maxRecommendedModelB: string;
  llamaArgs: string[];
  blockers: string[];
  remediations: string[];
  summary: string;
}

interface RigJob {
  id: string;
  type: "infer" | "reaudit" | "bench";
  prompt?: string;
  status: "pending" | "executing" | "completed" | "error";
  createdAt: number;
  completedAt?: number;
  output?: string;
  error?: string;
  metrics?: Record<string, any>;
}

interface RigItem {
  rigId: string;
  name: string;
  isOnline: boolean;
  lastSeen: number;
  preferredMode: string;
  audit: RigHardwareAudit | null;
  decision: RigBridgeDecision | null;
  pendingCount: number;
  history: RigJob[];
}

export const MiningRigClusterPanel: React.FC = () => {
  const [rigs, setRigs] = useState<RigItem[]>([]);
  const [onlineCount, setOnlineCount] = useState(0);
  const [totalUsableVramMb, setTotalUsableVramMb] = useState(0);
  const [selectedRigId, setSelectedRigId] = useState<string | null>(null);

  // Script Generator State
  const [rigName, setRigName] = useState("Mining-Rig-6xAMD");
  const [preferredMode, setPreferredMode] = useState<"auto" | "vulkan-pipeline" | "vulkan-swarm" | "opencl-fallback">("auto");
  const [autoBootstrapLlama, setAutoBootstrapLlama] = useState(true);
  const [ggufPath, setGgufPath] = useState("");
  const [generatedScript, setGeneratedScript] = useState<string>("");
  const [generatedRigId, setGeneratedRigId] = useState<string>("");
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Dispatch State
  const [promptInput, setPromptInput] = useState("Verifica el estado del puente Vulkan y resume la capacidad de cómputo disponible.");
  const [dispatching, setDispatching] = useState(false);

  const fetchRigs = useCallback(async () => {
    try {
      const res = await ownerFetch("/api/rig/list");
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && Array.isArray(data.rigs)) {
        setRigs(data.rigs);
        setOnlineCount(data.onlineCount || 0);
        setTotalUsableVramMb(data.totalUsableVramMb || 0);
        if (!selectedRigId && data.rigs.length > 0) {
          setSelectedRigId(data.rigs[0].rigId);
        }
      }
    } catch {
      // Ignore transient poll error
    }
  }, [selectedRigId]);

  useEffect(() => {
    void fetchRigs();
    const timer = setInterval(() => {
      void fetchRigs();
    }, 3500);
    return () => clearInterval(timer);
  }, [fetchRigs]);

  const handleGenerateScript = async () => {
    setGenerating(true);
    setErrorBanner(null);
    try {
      const res = await ownerFetch("/api/rig/generate-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rigId: generatedRigId || undefined,
          rigName,
          preferredMode,
          autoBootstrapLlama,
          ggufPath: ggufPath.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setErrorBanner(data?.error || "No se pudo generar el script PowerShell.");
        return;
      }
      setGeneratedScript(data.script);
      setGeneratedRigId(data.rigId);
      setSelectedRigId(data.rigId);
      await fetchRigs();
    } catch (err: any) {
      setErrorBanner(err?.message || "Error de red generando script.");
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyScript = async () => {
    if (!generatedScript) return;
    try {
      await navigator.clipboard.writeText(generatedScript);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorBanner("No se pudo copiar automáticamente; usa el botón Descargar .ps1.");
    }
  };

  const handleDownloadScript = () => {
    if (!generatedScript) return;
    const blob = new Blob([generatedScript], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rig_automaton_${generatedRigId || "windows"}.ps1`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDispatch = async (type: "infer" | "reaudit" | "bench") => {
    if (!selectedRigId) return;
    setDispatching(true);
    setErrorBanner(null);
    try {
      const res = await ownerFetch(`/api/rig/${encodeURIComponent(selectedRigId)}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          prompt: type === "infer" ? promptInput : undefined,
          waitForResult: true,
          timeoutMs: 22000,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        setErrorBanner(data?.error || "Error enviando orden al rig.");
      }
      await fetchRigs();
    } catch (err: any) {
      setErrorBanner(err?.message || "Error comunicando con el rig.");
    } finally {
      setDispatching(false);
    }
  };

  const handleRevokeRig = async (rigId: string) => {
    try {
      await ownerFetch(`/api/rig/${encodeURIComponent(rigId)}/revoke`, { method: "POST" });
      await fetchRigs();
    } catch {
      // Ignore
    }
  };

  const selectedRig = rigs.find((r) => r.rigId === selectedRigId) || rigs[0] || null;

  return (
    <div className="space-y-6 font-mono text-slate-100">
      {/* Header Summary */}
      <div className="rounded-2xl border border-amber-500/40 bg-slate-900/90 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300">
            <Server className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-amber-300 uppercase tracking-wide">
              Autómata Rig Minero Windows (6×GPU AMD / 4 GB RAM)
            </h2>
            <p className="text-xs text-slate-400 font-sans mt-1 max-w-3xl">
              Genera un script PowerShell sin Python ni Docker para auditar BIOS/drivers, sortear límites de 4 GB de RAM y PCIe x1 usando Vulkan multi-GPU y enlazar las placas con el backend en la nube.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            onlineCount > 0
              ? "bg-emerald-950/60 border-emerald-500/50 text-emerald-300"
              : "bg-slate-950 border-slate-700 text-slate-400"
          }`}>
            <span className={`w-2 h-2 rounded-full ${onlineCount > 0 ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`} />
            <span>{onlineCount > 0 ? `${onlineCount} Rig Online (${Math.round(totalUsableVramMb / 1024)} GB VRAM)` : "Sin Rigs Conectados"}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchRigs()}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer"
            title="Actualizar estado"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {errorBanner && (
        <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 p-3 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Script Generator */}
        <div className="lg:col-span-5 rounded-2xl border border-cyan-500/30 bg-slate-900/90 p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-cyan-300">
            <Terminal className="w-4 h-4" />
            <span>1. Generar Script PowerShell para Windows</span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">Nombre del Rig</label>
              <input
                type="text"
                value={rigName}
                onChange={(e) => setRigName(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Estrategia de Puente GPU</label>
              <select
                value={preferredMode}
                onChange={(e) => setPreferredMode(e.target.value as any)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100 focus:border-cyan-400 focus:outline-none"
              >
                <option value="auto">Auto-Adaptativo (Recomendado)</option>
                <option value="vulkan-pipeline">Pipeline Vulkan 6×GPU (1 modelo grande hasta 48 GB VRAM)</option>
                <option value="vulkan-swarm">Enjambre Vulkan (GPUs independientes)</option>
                <option value="opencl-fallback">Respaldo OpenCL / CPU Seguro</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Ruta archivo .gguf en Windows (Opcional)</label>
              <input
                type="text"
                value={ggufPath}
                onChange={(e) => setGgufPath(e.target.value)}
                placeholder="Ej: C:\modelos\qwen2.5-32b-q4_k_m.gguf (o déjalo en %USERPROFILE%\.cogni-rig\models)"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2 text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={autoBootstrapLlama}
                onChange={(e) => setAutoBootstrapLlama(e.target.checked)}
                className="accent-cyan-400"
              />
              <span className="font-sans">Auto-descargar binario portable Vulkan (llama.cpp ~25 MB, cero Python)</span>
            </label>

            <button
              type="button"
              onClick={handleGenerateScript}
              disabled={generating}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 hover:from-cyan-500 hover:to-emerald-500 disabled:opacity-50 text-white font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              <span>{generating ? "Generando..." : "Generar Script Autómata"}</span>
            </button>
          </div>

          {generatedScript && (
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-emerald-300 font-bold">
                  Listo para pegar en PowerShell (Rig ID: {generatedRigId})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? "Copiado" : "Copiar"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadScript}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>.ps1</span>
                  </button>
                </div>
              </div>
              <pre className="max-h-72 overflow-auto rounded-xl bg-slate-950 border border-slate-800 p-3 text-[10px] text-cyan-200 whitespace-pre">
                {generatedScript}
              </pre>
            </div>
          )}
        </div>

        {/* Right: Live Audit & Control */}
        <div className="lg:col-span-7 space-y-5">
          {rigs.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {rigs.map((r) => (
                <button
                  key={r.rigId}
                  type="button"
                  onClick={() => setSelectedRigId(r.rigId)}
                  className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2 cursor-pointer ${
                    selectedRig?.rigId === r.rigId
                      ? "bg-amber-500/20 border-amber-400 text-amber-200"
                      : "bg-slate-900 border-slate-700 text-slate-400"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${r.isOnline ? "bg-emerald-400" : "bg-slate-600"}`} />
                  <span>{r.name}</span>
                </button>
              ))}
            </div>
          )}

          {!selectedRig || !selectedRig.audit ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center space-y-3">
              <Cpu className="w-10 h-10 text-slate-600 mx-auto" />
              <div className="text-sm font-bold text-slate-300">
                {selectedRig
                  ? `Rig "${selectedRig.name}" creado (${selectedRig.rigId}). Esperando ejecución en PowerShell...`
                  : "Genera el script PowerShell a la izquierda y pégalo en la terminal de tu PC minero Windows."}
              </div>
              <p className="text-xs text-slate-500 font-sans max-w-lg mx-auto">
                En cuanto lo ejecutes, el autómata auditará tus GPUs AMD, códigos de BIOS/driver (Error 12 / 43), RAM y pagefile, negociará el mejor puente disponible sin bloquearse y aparecerá aquí en tiempo real.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Hardware Overview */}
              <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/90 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${selectedRig.isOnline ? "bg-emerald-400 animate-pulse" : "bg-rose-500"}`} />
                      <h3 className="text-sm font-extrabold text-emerald-300">
                        {selectedRig.name} ({selectedRig.audit.hostname})
                      </h3>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {selectedRig.audit.cpuName} • {selectedRig.audit.cpuCores} núcleos • {selectedRig.audit.osVersion}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 text-[11px] font-bold">
                      Puente: {selectedRig.decision?.activeBridge || "evaluando"}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleRevokeRig(selectedRig.rigId)}
                      className="px-2.5 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/60 border border-rose-500/40 text-rose-300 text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Revocar</span>
                    </button>
                  </div>
                </div>

                {/* Metrics Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                    <div className="text-[10px] text-slate-500">VRAM Útil / Total</div>
                    <div className="text-sm font-bold text-emerald-300">
                      {Math.round((selectedRig.decision?.usableVramMb || 0) / 1024)} / {Math.round((selectedRig.decision?.totalVramMb || 0) / 1024)} GB
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                    <div className="text-[10px] text-slate-500">RAM Libre / Host</div>
                    <div className="text-sm font-bold text-amber-300">
                      {selectedRig.audit.freeRamMb} / {selectedRig.audit.totalRamMb} MB
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                    <div className="text-[10px] text-slate-500">Pagefile SSD</div>
                    <div className="text-sm font-bold text-cyan-300">
                      {selectedRig.audit.pagefileTotalMb} MB
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                    <div className="text-[10px] text-slate-500">Runtimes / Puerto 8089</div>
                    <div className="text-[11px] font-bold text-slate-200 mt-0.5">
                      Vulkan: {selectedRig.audit.vulkanAvailable ? "SÍ" : "NO"} • Motor: {selectedRig.audit.localEngineActive ? "ACTIVO" : "STANDBY"}
                    </div>
                  </div>
                </div>

                {/* Per-GPU Audit Cards */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-slate-400 uppercase">
                    Auditoría por Ranura GPU ({selectedRig.decision?.functionalGpuCount}/{selectedRig.decision?.totalGpuCount} funcionales)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedRig.audit.gpus.map((gpu) => (
                      <div
                        key={gpu.slotIndex}
                        className={`rounded-xl border p-3 text-xs flex items-start gap-2.5 ${
                          gpu.functional
                            ? "bg-emerald-950/20 border-emerald-500/35"
                            : "bg-rose-950/25 border-rose-500/40"
                        }`}
                      >
                        {gpu.functional ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-slate-100 truncate">
                            Slot #{gpu.slotIndex} • {gpu.name}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {gpu.vendor} • {gpu.vramMb} MB VRAM • PnP Code: {gpu.pnpErrorCode} • Driver: {gpu.driverVersion || "N/A"}
                          </div>
                          {gpu.blockerReason && (
                            <div className="text-[10px] text-rose-300 mt-1 font-sans">
                              {gpu.blockerReason}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Remediation & Bridge Plan */}
                {selectedRig.decision && (
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center gap-2 font-bold text-amber-300">
                      <Wrench className="w-4 h-4" />
                      <span>Plan de Adaptación y Puentes ({selectedRig.decision.maxRecommendedModelB})</span>
                    </div>
                    <p className="text-slate-300 font-sans">{selectedRig.decision.summary}</p>
                    {selectedRig.decision.remediations.length > 0 && (
                      <ul className="space-y-1 text-[11px] text-slate-400 font-sans list-disc pl-4">
                        {selectedRig.decision.remediations.map((rem, i) => (
                          <li key={i}>{rem}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              {/* Remote Job Dispatch */}
              <div className="rounded-2xl border border-slate-700 bg-slate-900/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
                    <Activity className="w-4 h-4" />
                    <span>Despacho Directo desde la Nube hacia el Rig</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={dispatching || !selectedRig.isOnline}
                      onClick={() => void handleDispatch("reaudit")}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-600 text-[11px] cursor-pointer"
                    >
                      Re-Auditar HW
                    </button>
                    <button
                      type="button"
                      disabled={dispatching || !selectedRig.isOnline}
                      onClick={() => void handleDispatch("bench")}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-600 text-[11px] cursor-pointer"
                    >
                      Benchmark Puente
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promptInput}
                    onChange={(e) => setPromptInput(e.target.value)}
                    className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                    placeholder="Enviar consulta o carga de inferencia al clúster 6xGPU..."
                  />
                  <button
                    type="button"
                    disabled={dispatching || !selectedRig.isOnline || !promptInput.trim()}
                    onClick={() => void handleDispatch("infer")}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {dispatching ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Ejecutar</span>
                  </button>
                </div>

                {selectedRig.history.length > 0 && (
                  <div className="space-y-2 max-h-56 overflow-y-auto pt-2">
                    {selectedRig.history
                      .slice()
                      .reverse()
                      .map((job) => (
                        <div key={job.id} className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-[11px] space-y-1">
                          <div className="flex items-center justify-between text-slate-400">
                            <span className="font-bold text-cyan-300 uppercase">[{job.type}] {job.id}</span>
                            <span className={job.status === "completed" ? "text-emerald-400" : job.status === "error" ? "text-rose-400" : "text-amber-300"}>
                              {job.status}
                            </span>
                          </div>
                          {job.prompt && <div className="text-slate-400 truncate">Prompt: {job.prompt}</div>}
                          {job.output && <div className="text-slate-200 whitespace-pre-wrap font-sans">{job.output}</div>}
                          {job.error && <div className="text-rose-300">{job.error}</div>}
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
