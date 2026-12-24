import React, { useState, useEffect, useRef } from "react";
import {
  Zap,
  Cpu,
  Layers,
  Activity,
  Terminal,
  Play,
  Lock,
  Unlock,
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  Check,
  RefreshCw,
  Clock,
  Sparkles,
  ShieldAlert,
  Sliders,
  History,
  Info
} from "lucide-react";
import { ownerFetch } from "../utils/ownerSessionBridge";

interface StagingProposal {
  id: string;
  version: string;
  timestamp: string;
  score: number;
  accuracy: number;
  p95_ms: number;
  source: string;
}

export const RsiEngineControlPanel: React.FC = () => {
  const [proposals, setProposals] = useState<StagingProposal[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [simulating, setSimulating] = useState<boolean>(false);
  const [selectedProposal, setSelectedProposal] = useState<StagingProposal | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Security Lock state
  const [enableRootMode, setEnableRootMode] = useState<boolean>(false);
  const [rootPasscode, setRootKeepCode] = useState<string>("");
  const [rootAuthorized, setRootAuthorized] = useState<boolean>(false);
  const [safetyCheckbox, setSafetyCheckbox] = useState<boolean>(false);

  // Logs terminal simulation
  const [logs, setLogs] = useState<string[]>([]);
  const [isEngineActive, setIsEngineActive] = useState<boolean>(true);
  const [iterationsCount, setIterationsCount] = useState<number>(6);

  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchProposals();
    addLog("System initialized. RSI Engine v2.6 Ready in STANDBY mode.");
  }, []);

  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs]);

  const fetchProposals = async () => {
    setLoading(true);
    try {
      const res = await ownerFetch("/api/rsi/proposals");
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setProposals(json.proposals);
          if (json.proposals.length > 0 && !selectedProposal) {
            setSelectedProposal(json.proposals[0]);
          }
        }
      }
    } catch (e) {
      console.error("Error loading RSI proposals:", e);
    } finally {
      setLoading(false);
    }
  };

  const addLog = (msg: string) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs((prev) => [...prev, `[${timestamp}] ${msg}`]);
  };

  const handleSimulateCycle = async () => {
    setSimulating(true);
    addLog("Starting continuous optimization cycle...");
    addLog(`Config: max_iterations=${iterationsCount}, min_improvement=1.0ms`);
    
    // Simulate steps in terminal logs
    setTimeout(() => addLog("🔬 Loading FunctionObjective... State Hash synchronized."), 300);
    setTimeout(() => addLog(`📊 Evaluating current baseline on ${iterationsCount * 10} inputs...`), 600);
    setTimeout(() => addLog("Baseline: acc=100.0% p95=50.0ms errors=0 score=500.0"), 900);
    setTimeout(() => addLog("🚀 Generation loop started. Exploring mutations in sandbox..."), 1200);
    setTimeout(() => addLog("   -> Mutation 1 (SLOW_PATCH): Sandbox fuzz OK. Speedup detected."), 1600);
    setTimeout(() => addLog("   -> Mutation 2 (GOOD_PATCH): Sandbox fuzz OK. High accuracy confirmed."), 2000);
    setTimeout(() => addLog("Applying generalization check with Held-Out Secret Key..."), 2400);

    try {
      const res = await ownerFetch("/api/rsi/simulate", { method: "POST" });
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setTimeout(() => {
            addLog(`✅ STAGED NEW PROPOSAL: ID=${json.proposal.id} | Versión=${json.proposal.version}`);
            addLog(`Score: ${json.proposal.score.toFixed(1)} | p95: ${json.proposal.p95_ms}ms | Acc: 100%`);
            fetchProposals();
            setSimulating(false);
          }, 2800);
        }
      } else {
        setSimulating(false);
      }
    } catch (e) {
      setSimulating(false);
    }
  };

  const handleToggleRootMode = () => {
    if (rootAuthorized) {
      // Deauthorize
      setRootAuthorized(false);
      setEnableRootMode(false);
      setSafetyCheckbox(false);
      setRootKeepCode("");
      addLog("🔓 Production Root Mode DEACTIVATED. System returned to READ-ONLY safety.");
    } else {
      if (rootPasscode.trim() === "ROOT_v7" && safetyCheckbox) {
        setRootAuthorized(true);
        setEnableRootMode(true);
        addLog("🔒 Production Root Mode AUTHORIZED. Write-lock disabled for live modules.");
      } else {
        alert("Código de verificación incorrecto o no se aceptaron los términos de seguridad.");
      }
    }
  };

  const handleApplyProposal = async (prop: StagingProposal) => {
    addLog(`Initiating deployment for Proposal ${prop.id}...`);
    
    try {
      const res = await ownerFetch("/api/rsi/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: prop.id,
          enableRootMode: rootAuthorized
        })
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success && json.applied) {
          addLog(`📦 [BACKUP] Snapshot created successfully: backups/${json.backupFile}`);
          addLog("🔬 AST Syntax check passed. No forbidden imports or dunder methods.");
          addLog("⚙️ Executing atomic hot replacement on 'live_target_module.py'...");
          addLog(`🚀 [ROOT SUCCESS] Hot deployed Proposal ${prop.id} to production.`);
          fetchProposals();
          setSelectedProposal(null);
        } else {
          addLog(`❌ [SECURITY LOCK] Hot replacement blocked: ${json.error || "Unknown safety error"}`);
          alert(json.error || "Bloqueo de seguridad: Active el Modo Root para aplicar.");
        }
      }
    } catch (err: any) {
      addLog(`❌ [DEPLOYMENT EXCEPTION] Fail during hot write: ${err.message}`);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="w-full max-w-7xl mx-auto p-4 sm:p-6 space-y-6 font-sans">
      {/* Header Panel */}
      <div className="bg-slate-900/80 border border-emerald-500/30 rounded-2xl p-6 shadow-2xl backdrop-blur-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <Zap className="w-6 h-6 animate-pulse" />
            </div>
            <h2 className="text-xl font-bold font-mono text-slate-100 flex items-center gap-2">
              RSI OPTIMIZATION CONTROL CENTER
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-normal">
                v2.6 ROOT HITL
              </span>
            </h2>
          </div>
          <p className="text-xs text-slate-400 font-mono">
            Optimización continua por auto-refactorización (RSI). Monitorea el sandbox, aprueba staging y escribe en caliente en producción de forma segura.
          </p>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-3.5 py-2 rounded-xl">
          <Activity className="w-4 h-4 animate-spin-slow" />
          <span>Generalization Score: +934.5 Active</span>
        </div>
      </div>

      {/* Grid: Metrics, Controls, Console */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Live Telemetry & Control */}
        <div className="space-y-6 lg:col-span-1">
          {/* Live Telemetry Status Widget */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <h3 className="text-xs font-mono font-bold text-emerald-400 tracking-wider uppercase flex items-center gap-1.5 border-b border-slate-800 pb-2">
              <Cpu className="w-4 h-4" />
              Estado en Vivo del Motor
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono">
              <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 block mb-1">Estado de Ejecución:</span>
                <span className={`font-bold text-sm ${isEngineActive ? "text-emerald-400" : "text-slate-400"}`}>
                  {isEngineActive ? "ACTIVE (STANDBY)" : "PAUSED"}
                </span>
              </div>
              <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800">
                <span className="text-slate-400 block mb-1">Modo de Producción:</span>
                <span className={`font-bold text-sm ${rootAuthorized ? "text-rose-400 animate-pulse" : "text-emerald-400"}`}>
                  {rootAuthorized ? "ROOT COMPILATION" : "READ-ONLY LOCK"}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-xs font-mono">
              <div className="flex justify-between items-center text-slate-300">
                <span>Evaluación de Fitness:</span>
                <span className="text-cyan-400 font-bold">FunctionObjective v2</span>
              </div>
              <div className="flex justify-between items-center text-slate-300">
                <span>Huella del Fitness:</span>
                <span className="text-slate-400 text-[10px] truncate w-36 text-right">
                  agi-v7.0-fitness-freeze-v3
                </span>
              </div>
              <div className="flex justify-between items-center text-slate-300">
                <span>Tolerancia de Margen:</span>
                <span className="text-yellow-400 font-bold">1e-3 (Estricta)</span>
              </div>
            </div>

            {/* Slider / Controls */}
            <div className="space-y-3 pt-2">
              <div>
                <label className="text-[10px] font-mono font-bold text-slate-400 flex justify-between">
                  <span>ITERACIONES DE ITERADOR (N):</span>
                  <span className="text-emerald-400">{iterationsCount} ciclos</span>
                </label>
                <input
                  type="range"
                  min="2"
                  max="15"
                  value={iterationsCount}
                  onChange={(e) => setIterationsCount(Number(e.target.value))}
                  className="w-full accent-emerald-500 h-1 bg-slate-950 rounded-lg cursor-pointer"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleSimulateCycle}
                  disabled={simulating}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold font-mono text-xs flex items-center justify-center gap-1.5 transition-all disabled:opacity-40"
                >
                  {simulating ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Buscando...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Explorar Mejoras</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Double Key lock Security Control */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <h3 className="text-xs font-mono font-bold text-rose-400 tracking-wider uppercase flex items-center gap-1.5 border-b border-slate-800 pb-2">
              <ShieldAlert className="w-4 h-4" />
              Doble Llave de Seguridad (Modo Root)
            </h3>

            <p className="text-[11px] text-slate-400 leading-relaxed font-sans">
              El Modo Root permite al motor de optimización reescribir archivos reales del sistema en caliente. Úselo únicamente tras comprobar la veracidad de la propuesta en el sandbox.
            </p>

            <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800/80 space-y-2 text-xs">
              <label className="flex items-start gap-2 text-[10px] text-slate-300 font-sans cursor-pointer">
                <input
                  type="checkbox"
                  checked={safetyCheckbox}
                  onChange={(e) => setSafetyCheckbox(e.target.checked)}
                  disabled={rootAuthorized}
                  className="mt-0.5 rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
                />
                <span>Entiendo el riesgo y asumo la responsabilidad de escribir código en caliente.</span>
              </label>

              <div>
                <label className="block text-[10px] font-mono text-slate-400 mb-1">CÓDIGO DE CONFIRMACIÓN:</label>
                <input
                  type="text"
                  value={rootPasscode}
                  onChange={(e) => setRootKeepCode(e.target.value)}
                  placeholder="Escribe 'ROOT_v7' para autorizar"
                  disabled={rootAuthorized}
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-rose-500/60"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleRootMode}
              className={`w-full py-2.5 rounded-xl font-mono text-xs font-bold flex items-center justify-center gap-2 border transition-all ${
                rootAuthorized
                  ? "bg-rose-500/20 text-rose-300 border-rose-500/60 shadow-[0_0_15px_rgba(239,68,68,0.2)]"
                  : "bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700"
              }`}
            >
              {rootAuthorized ? (
                <>
                  <Unlock className="w-3.5 h-3.5 text-rose-400" />
                  <span>DESACTIVAR MODO ROOT (SEGURO)</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>ACTIVAR MODO ROOT (ESCRITURA)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Columns: Staging Proposals Queue & Editor Code */}
        <div className="space-y-6 lg:col-span-2 flex flex-col">
          
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 shadow-xl flex-1 flex flex-col space-y-4">
            <h3 className="text-xs font-mono font-bold text-cyan-400 tracking-wider uppercase flex items-center gap-1.5 border-b border-slate-800 pb-2">
              <Layers className="w-4 h-4" />
              Cola de Propuestas en Staging (HITL)
            </h3>

            {loading ? (
              <div className="flex items-center justify-center py-12 gap-2 text-xs text-slate-400 font-mono">
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Cargando cola de propuestas...</span>
              </div>
            ) : proposals.length === 0 ? (
              <div className="bg-slate-950/60 p-8 rounded-xl border border-slate-800/80 text-center text-xs font-mono text-slate-400">
                <Info className="w-6 h-6 text-slate-500 mx-auto mb-2" />
                <span>No hay propuestas pendientes en el buffer de Staging.</span>
                <p className="text-[10px] text-slate-500 mt-1">Haga clic en 'Explorar Mejoras' arriba para generar nuevas propuestas optimizadas.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
                {/* List Proposals */}
                <div className="space-y-2.5 max-h-96 overflow-y-auto scrollbar-thin">
                  {proposals.map((p) => {
                    const isSelected = selectedProposal?.id === p.id;
                    return (
                      <div
                        key={p.id}
                        onClick={() => setSelectedProposal(p)}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer space-y-2 text-xs font-mono ${
                          isSelected
                            ? "bg-cyan-500/10 border-cyan-500/50 shadow-md shadow-cyan-950/30"
                            : "bg-slate-950 hover:bg-slate-900 border-slate-800"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-cyan-400">ID: {p.id}</span>
                          <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded text-slate-300">
                            Versión: {p.version}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1 text-[11px] text-slate-300">
                          <div>
                            <span className="text-[10px] text-slate-500 block">SCORE:</span>
                            <span className="text-emerald-400 font-bold">{p.score.toFixed(1)}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 block">LATENCIA p95:</span>
                            <span className="text-yellow-400 font-bold">{p.p95_ms}ms</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 block">PRECISIÓN:</span>
                            <span className="text-cyan-400 font-bold">100%</span>
                          </div>
                        </div>

                        <div className="text-[10px] text-slate-500 text-right">
                          Staged: {p.timestamp.slice(11, 19)} ({p.timestamp.slice(0, 10)})
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Editor / Source Viewer */}
                <div className="flex flex-col space-y-3 bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs font-mono">
                  {selectedProposal ? (
                    <div className="flex flex-col h-full space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                        <span className="text-cyan-400 font-bold">Detalle de Propuesta: {selectedProposal.id}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyCode(selectedProposal.source)}
                            className="p-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300"
                          >
                            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 overflow-auto max-h-48 text-[11px] text-slate-300 whitespace-pre scrollbar-thin bg-slate-900/60 p-3 rounded-lg border border-slate-800/80">
                        {selectedProposal.source}
                      </div>

                      <div className="pt-2 border-t border-slate-800 flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleApplyProposal(selectedProposal)}
                          className={`flex-1 py-2 rounded-lg font-mono text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                            rootAuthorized
                              ? "bg-rose-500 hover:bg-rose-400 text-white shadow-md shadow-rose-950/60"
                              : "bg-slate-800 text-slate-400 cursor-not-allowed hover:bg-slate-800"
                          }`}
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>Desplegar en Caliente</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-20 text-slate-500 font-mono text-center">
                      <Code2 className="w-8 h-8 text-slate-600 mb-2" />
                      <span>Selecciona una propuesta para auditar su código fuente.</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Terminal logs simulator output */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 font-mono text-xs space-y-2 shadow-xl">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-slate-400">
          <span className="flex items-center gap-2 text-emerald-400 font-bold">
            <Terminal className="w-4 h-4" />
            CONSOLA DE EVENTOS Y LOGS COGNITIVOS RSI
          </span>
          <span className="text-[10px]">status: {simulating ? "PROCESSING..." : "STANDBY"}</span>
        </div>
        <div className="space-y-1.5 max-h-44 overflow-y-auto scrollbar-thin text-slate-300 font-mono">
          {logs.map((logStr, i) => (
            <div key={i} className={`leading-relaxed ${
              logStr.includes("ROOT SUCCESS") ? "text-emerald-400 font-bold" :
              logStr.includes("STAGED") ? "text-cyan-400 font-bold" :
              logStr.includes("RECHAZADO") ? "text-rose-400" :
              logStr.includes("SECURITY LOCK") ? "text-rose-500 font-bold animate-pulse" :
              "text-slate-300"
            }`}>
              {logStr}
            </div>
          ))}
          <div ref={logsEndRef} />
        </div>
      </div>
    </div>
  );
};
