import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  Hammer,
  Play,
  RefreshCw,
  Server,
  Smartphone,
  Square,
  Terminal,
  Wifi,
  WifiOff,
} from "lucide-react";
import { ActiveRepoMetadata } from "../engine/repoContextBridge";
import { ownerFetch } from "../utils/ownerSessionBridge";

interface LaunchRecipe {
  id: string;
  label: string;
  phase: "install" | "build" | "start";
  target: "zambox" | "termux" | "both";
  description: string;
  commandPreview: string;
}

interface RepoLogLine {
  ts: string;
  stream: "stdout" | "stderr" | "system";
  text: string;
}

interface RepoRuntimeStatus {
  repoId: string;
  state: "idle" | "installing" | "running" | "stopped" | "error";
  pid: number | null;
  port: number | null;
  activeRecipeId: string | null;
  activeCommand: string | null;
  startedAt: string | null;
  stoppedAt: string | null;
  exitCode: number | null;
  lastError: string | null;
  httpReachable: boolean;
  logs: RepoLogLine[];
}

interface RepoInspection {
  repoId: string;
  owner: string;
  name: string;
  url: string;
  branch: string;
  stack: string;
  stackLabel: string;
  detectedFiles: string[];
  npmScripts: string[];
  entryCandidates: string[];
  availableInZambox: boolean;
  executionRecommendation: "zambox_ready" | "hybrid_termux_recommended";
  recommendationReason: string;
  zamboxTools: Record<string, boolean>;
  recipes: LaunchRecipe[];
  suggestedStartRecipeId: string | null;
  suggestedInstallRecipeId: string | null;
  runtime: RepoRuntimeStatus;
}

interface ProbeResult {
  status: number;
  contentType: string;
  isHtml: boolean;
  bodyText: string;
  latencyMs: number;
  url: string;
}

interface HybridRepoRunnerSectionProps {
  activeMeta: ActiveRepoMetadata | null;
  repoUrlInput: string;
  branchInput: string;
  onNotify: (notice: { type: "success" | "error" | "info"; text: string }) => void;
}

export const HybridRepoRunnerSection: React.FC<HybridRepoRunnerSectionProps> = ({
  activeMeta,
  repoUrlInput,
  branchInput,
  onNotify,
}) => {
  const [execTab, setExecTab] = useState<"zambox" | "termux">("zambox");
  const [inspection, setInspection] = useState<RepoInspection | null>(null);
  const [hybridStatus, setHybridStatus] = useState<any>(null);
  const [loadingInspect, setLoadingInspect] = useState(false);

  const [selectedInstallRecipe, setSelectedInstallRecipe] = useState<string>("");
  const [selectedStartRecipe, setSelectedStartRecipe] = useState<string>("");
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Zambox HTTP probe state
  const [probePath, setProbePath] = useState("/");
  const [probeResult, setProbeResult] = useState<ProbeResult | null>(null);
  const [showHtmlPreview, setShowHtmlPreview] = useState(true);

  // Termux Hybrid Script state
  const [termuxDeviceId, setTermuxDeviceId] = useState("termux-repo-1");
  const [termuxPort, setTermuxPort] = useState(8787);
  const [includeWsBridge, setIncludeWsBridge] = useState(true);
  const [generatedScript, setGeneratedScript] = useState<{
    repoId: string;
    url: string;
    port: number;
    detectedStack: string;
    script: string;
    wsBridgeUrl: string | null;
  } | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);

  // Remote Termux WS dispatch readout
  const [remoteLogs, setRemoteLogs] = useState<string>("");
  const [remoteProbe, setRemoteProbe] = useState<any>(null);

  const refreshHybridOverview = async () => {
    try {
      const res = await ownerFetch("/api/repo/runtime/list");
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && data.hybridStatus) {
        setHybridStatus(data.hybridStatus);
      }
    } catch {}
  };

  const inspectActiveRepo = async (repoId: string, preserveSelections = false) => {
    setLoadingInspect(true);
    try {
      const res = await ownerFetch(`/api/repo/runtime/inspect?repoId=${encodeURIComponent(repoId)}`);
      const data = await res.json();
      if (res.ok && data.success && data.inspection) {
        const next: RepoInspection = data.inspection;
        setInspection(next);
        if (data.hybridStatus) setHybridStatus(data.hybridStatus);
        if (!preserveSelections) {
          setSelectedInstallRecipe(next.suggestedInstallRecipeId || "");
          setSelectedStartRecipe(next.suggestedStartRecipeId || "");
          if (next.executionRecommendation === "hybrid_termux_recommended") {
            setExecTab("termux");
          }
        }
      }
    } catch {
      // ignore inspect error
    } finally {
      setLoadingInspect(false);
    }
  };

  useEffect(() => {
    setProbeResult(null);
    if (activeMeta?.repoId) {
      void inspectActiveRepo(activeMeta.repoId, false);
    } else {
      setInspection(null);
      void refreshHybridOverview();
    }
  }, [activeMeta?.repoId, activeMeta?.commitHash]);

  // Poll Zambox process logs while installing/running
  useEffect(() => {
    if (!activeMeta?.repoId) return;
    const state = inspection?.runtime?.state;
    if (state !== "running" && state !== "installing") return;
    const timer = setInterval(() => {
      void inspectActiveRepo(activeMeta.repoId, true);
    }, 2500);
    return () => clearInterval(timer);
  }, [activeMeta?.repoId, inspection?.runtime?.state]);

  // Refresh Termux hybrid hub status periodically when viewing Termux tab
  useEffect(() => {
    if (execTab !== "termux") return;
    const timer = setInterval(() => {
      if (activeMeta?.repoId) {
        void inspectActiveRepo(activeMeta.repoId, true);
      } else {
        void refreshHybridOverview();
      }
    }, 4500);
    return () => clearInterval(timer);
  }, [execTab, activeMeta?.repoId]);

  const handleInstallZambox = async () => {
    if (!activeMeta) return;
    setBusyAction("install");
    onNotify({ type: "info", text: `Instalando/compilando dependencias en Zambox para ${activeMeta.name}...` });
    try {
      const res = await ownerFetch("/api/repo/runtime/install", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoId: activeMeta.repoId,
          recipeId: selectedInstallRecipe || undefined,
        }),
      });
      const data = await res.json();
      await inspectActiveRepo(activeMeta.repoId, true);
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Fallo instalando dependencias en Zambox.");
      }
      onNotify({ type: "success", text: `Dependencias de ${activeMeta.name} preparadas en Zambox.` });
    } catch (err: any) {
      onNotify({ type: "error", text: err?.message || "Error en preparación Zambox." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleStartZambox = async () => {
    if (!activeMeta) return;
    setBusyAction("start");
    setProbeResult(null);
    try {
      const res = await ownerFetch("/api/repo/runtime/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoId: activeMeta.repoId,
          recipeId: selectedStartRecipe || undefined,
        }),
      });
      const data = await res.json();
      await inspectActiveRepo(activeMeta.repoId, true);
      if (!res.ok || !data.success) {
        throw new Error(data.error || "No se pudo arrancar en Zambox.");
      }
      onNotify({
        type: "success",
        text: `Repositorio ${activeMeta.name} en marcha en Zambox (127.0.0.1:${data.runtime?.port || "?"}).`,
      });
    } catch (err: any) {
      onNotify({ type: "error", text: err?.message || "Error iniciando en Zambox." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleStopZambox = async () => {
    if (!activeMeta) return;
    setBusyAction("stop");
    try {
      const res = await ownerFetch("/api/repo/runtime/stop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoId: activeMeta.repoId }),
      });
      const data = await res.json();
      await inspectActiveRepo(activeMeta.repoId, true);
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Error deteniendo proceso.");
      }
      onNotify({ type: "info", text: `Proceso Zambox de ${activeMeta.name} detenido.` });
    } catch (err: any) {
      onNotify({ type: "error", text: err?.message || "Error al detener." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleProbeZambox = async () => {
    if (!activeMeta) return;
    setBusyAction("probe");
    try {
      const res = await ownerFetch("/api/repo/runtime/probe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoId: activeMeta.repoId,
          subpath: probePath || "/",
          method: "GET",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "No respondió el puerto HTTP en Zambox.");
      }
      setProbeResult(data.probe);
    } catch (err: any) {
      onNotify({ type: "error", text: err?.message || "Error consultando HTTP local en Zambox." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateTermuxScript = async () => {
    const targetUrl = (activeMeta?.url || repoUrlInput).trim();
    if (!targetUrl) {
      onNotify({ type: "error", text: "Ingresa una URL pública de GitHub primero." });
      return;
    }
    setBusyAction("termux_script");
    try {
      const res = await ownerFetch("/api/repo/termux-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: targetUrl,
          repoId: activeMeta?.repoId || undefined,
          branch: branchInput.trim() || activeMeta?.branch || undefined,
          deviceId: termuxDeviceId.trim() || "termux-repo-1",
          port: Number(termuxPort) || 8787,
          enableWsBridge: includeWsBridge,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "No se pudo generar el script de Termux.");
      }
      setGeneratedScript(data);
      setExecTab("termux");
      onNotify({
        type: "success",
        text: `Script Termux Híbrido generado para ${data.repoId} (Puerto local ${data.port}).`,
      });
    } catch (err: any) {
      onNotify({ type: "error", text: err?.message || "Error generando script Termux." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyScript = async () => {
    if (!generatedScript?.script) return;
    try {
      await navigator.clipboard.writeText(generatedScript.script);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      onNotify({ type: "error", text: "No se pudo copiar al portapapeles." });
    }
  };

  const handleDownloadScript = () => {
    if (!generatedScript?.script) return;
    const blob = new Blob([generatedScript.script], { type: "text/x-shellscript" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `termux_run_${generatedScript.repoId.replace(/[^a-zA-Z0-9_-]/g, "_")}.sh`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleRemoteTermuxDispatch = async (action: "clone_and_start" | "stop" | "logs" | "probe_http") => {
    const targetUrl = (activeMeta?.url || repoUrlInput).trim();
    if (!targetUrl) return;
    setBusyAction(`remote_${action}`);
    try {
      const res = await ownerFetch("/api/repo/hybrid/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          repoUrl: targetUrl,
          port: Number(termuxPort) || 8787,
          probePath: probePath || "/",
        }),
      });
      const data = await res.json();
      if (data.hybridStatus) setHybridStatus(data.hybridStatus);
      if (!res.ok || !data.success) {
        throw new Error(data.error || "El enlace Termux WS no pudo completar la acción.");
      }
      if (typeof data.result?.logs === "string") {
        setRemoteLogs(data.result.logs);
      }
      if (action === "probe_http") {
        setRemoteProbe(data.result);
      }
      onNotify({
        type: "success",
        text: `Termux (${data.peerLabel}) ejecutó '${action}' correctamente.`,
      });
    } catch (err: any) {
      onNotify({ type: "error", text: err?.message || "Error comunicando con Termux remoto." });
    } finally {
      setBusyAction(null);
    }
  };

  const installRecipes = (inspection?.recipes || []).filter(
    (r) => r.phase === "install" || r.phase === "build"
  );
  const startRecipes = (inspection?.recipes || []).filter((r) => r.phase === "start");
  const rt = inspection?.runtime;
  const termuxOnline = Boolean(hybridStatus?.userRepoRunnerOnline || hybridStatus?.userTermuxOnline);
  const activePeerLabel = hybridStatus?.activeRepoPeerLabel || hybridStatus?.activePeerLabel;

  return (
    <div className="bg-slate-900/90 border border-indigo-500/35 rounded-2xl p-4 shadow-lg space-y-4">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/50 flex items-center justify-center">
            <Terminal className="w-5 h-5 text-indigo-300" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-extrabold text-indigo-300 uppercase tracking-wide flex flex-wrap items-center gap-2">
              <span>Puesta en Marcha Híbrida (Zambox Linux ↔ Termux WS)</span>
              {inspection && (
                <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] text-cyan-300 font-bold normal-case">
                  Stack: {inspection.stackLabel}
                </span>
              )}
            </h3>
            <p className="text-[11px] text-slate-400">
              Ejecuta el repositorio directamente en la sandbox Linux del backend o genera un script híbrido para clonarlo y correrlo en Termux conectado por WebSocket.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setExecTab("zambox")}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              execTab === "zambox"
                ? "bg-indigo-500/25 border-indigo-400 text-indigo-200"
                : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>Zambox Backend</span>
            {rt?.state === "running" && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            )}
          </button>

          <button
            onClick={() => setExecTab("termux")}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              execTab === "termux"
                ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Termux Híbrido</span>
            {termuxOnline ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-slate-500" />
            )}
          </button>

          <button
            onClick={() => void handleGenerateTermuxScript()}
            disabled={busyAction === "termux_script"}
            className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Genera el script Termux listo para copiar o descargar para cualquier repo de GitHub"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{busyAction === "termux_script" ? "Generando..." : "Generar Script Termux"}</span>
          </button>
        </div>
      </div>

      {/* ZAMBOX BACKEND EXECUTION TAB */}
      {execTab === "zambox" && (
        <>
          {!activeMeta ? (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 text-xs text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span>
                Para arrancar un proyecto dentro del backend <strong className="text-indigo-300">Zambox Linux</strong>, presiona primero <strong className="text-cyan-300">Clonar / Sync</strong> arriba. Si prefieres ejecutarlo directo en tu teléfono, usa <strong className="text-amber-300">Generar Script Termux</strong>.
              </span>
            </div>
          ) : loadingInspect && !inspection ? (
            <div className="text-xs text-cyan-400 animate-pulse p-2">
              Auditando stack, scripts y entrypoints del repositorio en Zambox...
            </div>
          ) : inspection ? (
            <div className="space-y-3">
              {/* Compatibility Banner */}
              <div
                className={`px-3 py-2 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  inspection.executionRecommendation === "zambox_ready"
                    ? "bg-emerald-950/30 border-emerald-500/35 text-emerald-200"
                    : "bg-amber-950/35 border-amber-500/40 text-amber-200"
                }`}
              >
                <div className="flex items-start gap-2">
                  {inspection.executionRecommendation === "zambox_ready" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <span className="font-bold">
                      {inspection.executionRecommendation === "zambox_ready"
                        ? "Compatible con Zambox Linux: "
                        : "Recomendado Modo Híbrido / Termux: "}
                    </span>
                    <span className="text-slate-300">{inspection.recommendationReason}</span>
                  </div>
                </div>
                {inspection.executionRecommendation !== "zambox_ready" && (
                  <button
                    onClick={() => void handleGenerateTermuxScript()}
                    className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] shrink-0 cursor-pointer hover:bg-amber-400"
                  >
                    Crear Script Termux
                  </button>
                )}
              </div>

              {/* Controls Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                {/* Install / Build Step */}
                <div className="lg:col-span-5 bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-2">
                  <div className="text-[11px] font-bold text-slate-300 uppercase flex items-center gap-1.5">
                    <Hammer className="w-3.5 h-3.5 text-amber-300" />
                    <span>1. Preparación / Dependencias</span>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={selectedInstallRecipe}
                      onChange={(e) => setSelectedInstallRecipe(e.target.value)}
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-400"
                    >
                      {installRecipes.length === 0 ? (
                        <option value="">Sin paso de compilación/instalación</option>
                      ) : (
                        installRecipes.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.label} ({r.target === "termux" ? "Solo Termux" : r.commandPreview})
                          </option>
                        ))
                      )}
                    </select>
                    <button
                      onClick={handleInstallZambox}
                      disabled={busyAction !== null || installRecipes.length === 0}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-bold disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      {busyAction === "install" ? "Instalando..." : "Instalar / Build"}
                    </button>
                  </div>
                </div>

                {/* Start / Stop Step */}
                <div className="lg:col-span-7 bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-300 uppercase flex items-center gap-1.5">
                      <Play className="w-3.5 h-3.5 text-emerald-400" />
                      <span>2. Puesta en Marcha en Zambox</span>
                    </span>
                    <div className="flex items-center gap-2 text-[10px]">
                      <span
                        className={`px-2 py-0.5 rounded font-bold uppercase ${
                          rt?.state === "running"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : rt?.state === "installing"
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                            : rt?.state === "error"
                            ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {rt?.state || "idle"}
                      </span>
                      {rt?.pid && <span className="text-slate-400">PID {rt.pid}</span>}
                      {rt?.port && (
                        <span className="text-cyan-300">
                          127.0.0.1:{rt.port} {rt.httpReachable ? "(HTTP OK)" : ""}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <select
                      value={selectedStartRecipe}
                      onChange={(e) => setSelectedStartRecipe(e.target.value)}
                      className="flex-1 min-w-[200px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-400"
                    >
                      {startRecipes.length === 0 ? (
                        <option value="">No se detectó entrypoint ejecutable</option>
                      ) : (
                        startRecipes.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.label} ({r.commandPreview})
                          </option>
                        ))
                      )}
                    </select>

                    <button
                      onClick={handleStartZambox}
                      disabled={busyAction !== null || !inspection.availableInZambox || startRecipes.length === 0}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{busyAction === "start" ? "Arrancando..." : "Arrancar"}</span>
                    </button>

                    {rt?.state === "running" && (
                      <button
                        onClick={handleStopZambox}
                        disabled={busyAction === "stop"}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span>Detener</span>
                      </button>
                    )}

                    <button
                      onClick={() => void inspectActiveRepo(activeMeta.repoId, true)}
                      title="Refrescar logs y estado"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingInspect ? "animate-spin" : ""}`} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Live Zambox Terminal Logs */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-indigo-300 font-bold flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5" />
                    Consola en Vivo Zambox ({rt?.activeCommand || "en espera"})
                  </span>
                  {rt?.lastError && <span className="text-rose-400">{rt.lastError}</span>}
                </div>
                <div className="max-h-44 overflow-y-auto font-mono text-[11px] space-y-0.5 bg-black/40 rounded-lg p-2 border border-slate-900">
                  {!rt || rt.logs.length === 0 ? (
                    <div className="text-slate-500">
                      Sin salida todavía. Presiona "Instalar / Build" o "Arrancar" para ejecutar el repositorio en Zambox.
                    </div>
                  ) : (
                    rt.logs.map((line, idx) => (
                      <div
                        key={idx}
                        className={
                          line.stream === "stderr"
                            ? "text-rose-300"
                            : line.stream === "system"
                            ? "text-cyan-300"
                            : "text-slate-200"
                        }
                      >
                        <span className="text-slate-600 mr-2">{line.ts.slice(11, 19)}</span>
                        <span>{line.text}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* HTTP Probe & Sandboxed Web Preview */}
              {rt?.state === "running" && rt.port && (
                <div className="bg-slate-950/90 border border-cyan-500/30 rounded-xl p-3 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                      <Globe className="w-4 h-4" />
                      Probar Servicio Web / API en Zambox (127.0.0.1:{rt.port})
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={probePath}
                        onChange={(e) => setProbePath(e.target.value)}
                        placeholder="/"
                        className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-100 w-44 focus:outline-none focus:border-cyan-400"
                      />
                      <button
                        onClick={handleProbeZambox}
                        disabled={busyAction === "probe"}
                        className="px-3 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer"
                      >
                        {busyAction === "probe" ? "Consultando..." : "Probar HTTP"}
                      </button>
                    </div>
                  </div>

                  {probeResult && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>
                          Estado: <strong className="text-emerald-300">HTTP {probeResult.status}</strong> •{" "}
                          {probeResult.contentType} • {probeResult.latencyMs}ms
                        </span>
                        {probeResult.isHtml && (
                          <button
                            onClick={() => setShowHtmlPreview(!showHtmlPreview)}
                            className="text-cyan-300 hover:underline cursor-pointer"
                          >
                            {showHtmlPreview ? "Ver HTML fuente" : "Ver vista previa"}
                          </button>
                        )}
                      </div>
                      {probeResult.isHtml && showHtmlPreview ? (
                        <iframe
                          title="Vista previa aislada Zambox"
                          sandbox="allow-scripts allow-forms"
                          srcDoc={probeResult.bodyText}
                          className="w-full h-72 rounded-lg border border-slate-800 bg-white"
                        />
                      ) : (
                        <pre className="max-h-56 overflow-auto bg-black/50 border border-slate-800 rounded-lg p-2.5 text-[11px] text-emerald-200 whitespace-pre-wrap">
                          {probeResult.bodyText}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}
        </>
      )}

      {/* TERMUX HYBRID TAB */}
      {execTab === "termux" && (
        <div className="space-y-3">
          {/* Termux WS Link Status & Config */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              {termuxOnline ? (
                <>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-bold flex items-center gap-1.5">
                    <Wifi className="w-3.5 h-3.5" />
                    Termux Enlazado por WS: {activePeerLabel}
                  </span>
                </>
              ) : (
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-400 flex items-center gap-1.5">
                  <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                  Sin terminal Termux conectado todavía — genera y pega el script abajo para enlazar tu dispositivo
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 text-slate-400">
                <span>ID:</span>
                <input
                  type="text"
                  value={termuxDeviceId}
                  onChange={(e) => setTermuxDeviceId(e.target.value)}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 w-32"
                />
              </label>
              <label className="flex items-center gap-1.5 text-slate-400">
                <span>Puerto:</span>
                <input
                  type="number"
                  min={1024}
                  max={65535}
                  value={termuxPort}
                  onChange={(e) => setTermuxPort(Number(e.target.value))}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 w-20"
                />
              </label>
              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeWsBridge}
                  onChange={(e) => setIncludeWsBridge(e.target.checked)}
                />
                <span className="text-[11px]">Enlace WS Bidireccional</span>
              </label>
            </div>
          </div>

          {/* Remote Hybrid Control Buttons when Termux Worker is Connected */}
          {termuxOnline && (
            <div className="bg-emerald-950/20 border border-emerald-500/35 rounded-xl p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-300">
                  Control Remoto Directo en Termux ({activePeerLabel})
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => void handleRemoteTermuxDispatch("clone_and_start")}
                    disabled={busyAction !== null}
                    className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                  >
                    Clonar y Arrancar en Termux
                  </button>
                  <button
                    onClick={() => void handleRemoteTermuxDispatch("logs")}
                    disabled={busyAction !== null}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-bold cursor-pointer"
                  >
                    Leer Logs Termux
                  </button>
                  <button
                    onClick={() => void handleRemoteTermuxDispatch("probe_http")}
                    disabled={busyAction !== null}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-xs font-bold cursor-pointer"
                  >
                    Probar HTTP Termux
                  </button>
                  <button
                    onClick={() => void handleRemoteTermuxDispatch("stop")}
                    disabled={busyAction !== null}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 text-xs font-bold cursor-pointer"
                  >
                    Detener en Termux
                  </button>
                </div>
              </div>

              {remoteLogs && (
                <pre className="max-h-40 overflow-auto bg-black/50 border border-slate-800 rounded-lg p-2 text-[11px] text-slate-200 whitespace-pre-wrap">
                  {remoteLogs}
                </pre>
              )}

              {remoteProbe && (
                <pre className="max-h-40 overflow-auto bg-black/50 border border-cyan-500/30 rounded-lg p-2 text-[11px] text-cyan-200 whitespace-pre-wrap">
                  {`HTTP ${remoteProbe.status} (${remoteProbe.contentType}):\n${remoteProbe.bodyText}`}
                </pre>
              )}
            </div>
          )}

          {/* Generated Termux Bash Script Box */}
          {generatedScript ? (
            <div className="bg-slate-950 border border-amber-500/35 rounded-xl p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  <span className="text-amber-300 font-bold">Script Termux Generado: </span>
                  <span className="text-slate-300">{generatedScript.url}</span>
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 text-[10px]">
                    {generatedScript.detectedStack} • :{generatedScript.port}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyScript}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedScript ? "Copiado" : "Copiar"}</span>
                  </button>
                  <button
                    onClick={handleDownloadScript}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descargar .sh</span>
                  </button>
                </div>
              </div>
              <pre className="max-h-64 overflow-auto bg-black/60 border border-slate-800 rounded-lg p-3 text-[11px] text-emerald-200 whitespace-pre-wrap font-mono">
                {generatedScript.script}
              </pre>
            </div>
          ) : (
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 text-xs text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span>
                Presiona <strong className="text-amber-300">Generar Script Termux</strong> para obtener un script Bash autónomo que instala las herramientas necesarias en Android Termux, clona{" "}
                <code className="text-cyan-300">{activeMeta?.url || repoUrlInput}</code>, instala sus dependencias, arranca el proyecto y conecta el enlace WebSocket híbrido con este backend.
              </span>
              <button
                onClick={() => void handleGenerateTermuxScript()}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shrink-0 cursor-pointer"
              >
                Generar Ahora
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
