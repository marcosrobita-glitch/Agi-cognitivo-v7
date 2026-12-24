import React, { useEffect, useRef, useState } from "react";
import { 
  Eye, 
  Monitor, 
  Camera, 
  Square, 
  Camera as CameraIcon, 
  Search, 
  Sparkles, 
  Zap, 
  Activity, 
  Layers, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle,
  HelpCircle,
  Cpu,
  MousePointer2,
  Target,
  Play,
  MousePointerClick,
  Command,
  ArrowRight
} from "lucide-react";
import { visionSystem, VisionMetrics, VisionDetection } from "../engine/visionSystem";
import { virtualHandAgent, HandActionLog } from "../engine/virtualHandAgent";
import { motion, AnimatePresence } from "motion/react";

interface VisionRealtimePanelProps {
  onVisualContextInjected?: (text: string) => void;
}

export const VisionRealtimePanel: React.FC<VisionRealtimePanelProps> = ({ onVisualContextInjected }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [metrics, setMetrics] = useState<VisionMetrics>(visionSystem.getMetrics());
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");
  const [activeSnapshot, setActiveSnapshot] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  // Virtual Hand Agent States
  const [handLogs, setHandLogs] = useState<HandActionLog[]>(virtualHandAgent.getLogs());
  const [isHandIntervening, setIsHandIntervening] = useState(virtualHandAgent.getIsIntervening());
  const [interventionPrompt, setInterventionPrompt] = useState("");

  useEffect(() => {
    if (canvasRef.current) {
      visionSystem.setCanvasTarget(canvasRef.current);
    }

    const unsubscribeVision = visionSystem.subscribe((updated) => {
      setMetrics({ ...updated });
    });

    const unsubscribeHand = virtualHandAgent.subscribe((_pos, logs, intervening) => {
      setHandLogs([...logs]);
      setIsHandIntervening(intervening);
    });

    return () => {
      unsubscribeVision();
      unsubscribeHand();
      visionSystem.setCanvasTarget(null);
    };
  }, []);

  const handleExecuteHandClick = async (targetQuery: string) => {
    showNotification(`🎯 Mano virtual moviéndose hacia '${targetQuery}'...`);
    const ok = await virtualHandAgent.clickElement(targetQuery);
    if (ok) {
      showNotification(`✅ Click de mano virtual ejecutado en '${targetQuery}'`);
    } else {
      showNotification(`⚠️ Elemento '${targetQuery}' no localizado en pantalla`);
    }
  };

  const handleCustomHandIntervention = async () => {
    if (!interventionPrompt.trim()) return;
    const msg = await virtualHandAgent.autoIntervene(interventionPrompt);
    showNotification(msg);
    setInterventionPrompt("");
  };

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  };

  const handleStartScreen = async () => {
    const ok = await visionSystem.startScreen();
    if (ok) {
      const m = visionSystem.getMetrics();
      if (m.isVirtual) {
        showNotification("👁️ Visión AGI activa (Captura Virtual de Workspace)");
      } else {
        showNotification("👁️ Visión de pantalla compartida nativa activada");
      }
    } else {
      showNotification("⚠️ No se pudo acceder a la captura de pantalla");
    }
  };

  const handleStartCamera = async () => {
    const ok = await visionSystem.startCamera();
    if (ok) {
      const m = visionSystem.getMetrics();
      if (m.isVirtual) {
        showNotification("📷 Cámara en vivo AGI activa (Modo Virtual)");
      } else {
        showNotification("📷 Cámara en vivo conectada al sistema de visión");
      }
    } else {
      showNotification("⚠️ No se pudo acceder a la cámara");
    }
  };

  const handleStop = () => {
    visionSystem.stop();
    showNotification("⏸️ Flujo de visión detenido");
  };

  const handleSnapshot = () => {
    const snap = visionSystem.captureSnapshot();
    if (snap) {
      setActiveSnapshot(snap);
      showNotification("📸 Captura de fotograma guardada en memoria local");
    } else {
      showNotification("⚠️ Inicia primero la pantalla o cámara");
    }
  };

  const handleAnalyze = async (promptOverride?: string) => {
    if (!metrics.active) {
      await visionSystem.startScreen();
    }

    setIsAnalyzing(true);
    try {
      const prompt = promptOverride || customPrompt || "Analiza detalladamente lo que ves en esta captura. Describe ventanas, código, textos relevantes y elementos clave.";
      const result = await visionSystem.analyzeCurrentSnapshot(prompt);
      setActiveSnapshot(result.snapshotBase64 || null);
      if (onVisualContextInjected) {
        onVisualContextInjected(`[Contexto Visual AGI]: ${result.analysis}`);
      }
      showNotification("✅ Análisis visual multimodal completado");
    } catch (e: any) {
      showNotification(`❌ Error: ${e.message}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const [qw, qx, qy, qz] = metrics.quaternion;

  return (
    <div className="flex flex-col gap-4 max-w-7xl mx-auto p-4 font-mono text-xs">
      
      {/* Top Banner Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-emerald-950/60 via-slate-900/90 to-cyan-950/60 border border-emerald-500/30 shadow-lg backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.3)]">
            <Eye className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h2 className="text-sm font-black tracking-wider text-slate-100 flex items-center gap-2">
              SISTEMA DE VISIÓN REAL MULTIMODAL
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                v14.0 ViT + Gemini VLM
              </span>
            </h2>
            <p className="text-[11px] text-slate-400 font-sans mt-0.5">
              Captura continua de pantalla y cámara, fusión de vectores 4D en tiempo real y excitación de neuronas SNN.
            </p>
          </div>
        </div>

        {/* Status Indicators */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800">
            <span className={`w-2.5 h-2.5 rounded-full ${metrics.active ? "bg-emerald-400 animate-ping" : "bg-slate-600"}`} />
            <span className="text-[11px] font-bold text-slate-300 uppercase">
              {metrics.active ? `${metrics.source.toUpperCase()} ONLINE` : "STANDBY"}
            </span>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-400">
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-[11px] font-bold text-cyan-400">{metrics.fps} FPS</span>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-400">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-[11px] font-bold text-amber-400">Δ {metrics.deltaScore}%</span>
          </div>
        </div>
      </div>

      {/* Action Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-900/60 border border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          {!metrics.active ? (
            <>
              <button
                onClick={handleStartScreen}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-slate-950 font-bold flex items-center gap-2 shadow-md transition-all hover:scale-105 active:scale-95"
              >
                <Monitor className="w-4 h-4" />
                <span>Compartir Pantalla</span>
              </button>

              <button
                onClick={handleStartCamera}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 font-bold flex items-center gap-2 transition-all hover:scale-105 active:scale-95"
              >
                <Camera className="w-4 h-4" />
                <span>Activar Cámara</span>
              </button>
            </>
          ) : (
            <button
              onClick={handleStop}
              className="px-3.5 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-500/50 font-bold flex items-center gap-2 transition-all hover:scale-105 active:scale-95"
            >
              <Square className="w-4 h-4" />
              <span>Detener Visión</span>
            </button>
          )}

          <button
            onClick={handleSnapshot}
            disabled={!metrics.active}
            className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 disabled:opacity-40 font-medium flex items-center gap-1.5"
          >
            <CameraIcon className="w-3.5 h-3.5 text-amber-400" />
            <span>Foto / Snapshot</span>
          </button>

          <button
            onClick={() => handleAnalyze()}
            disabled={!metrics.active || isAnalyzing}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold flex items-center gap-2 shadow-md disabled:opacity-40 transition-all hover:scale-105 active:scale-95"
          >
            {isAnalyzing ? (
              <RefreshCw className="w-4 h-4 animate-spin text-white" />
            ) : (
              <Search className="w-4 h-4 text-cyan-200" />
            )}
            <span>{isAnalyzing ? "Analizando..." : "¿Qué Ves? (/what-see)"}</span>
          </button>
        </div>

        {/* Copilot Toggle */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800">
          <Sparkles className={`w-3.5 h-3.5 ${metrics.copilotEnabled ? "text-amber-400 animate-spin" : "text-slate-500"}`} />
          <span className="text-[11px] font-bold text-slate-300">Copiloto Proactivo:</span>
          <button
            onClick={() => visionSystem.toggleCopilotMode(!metrics.copilotEnabled)}
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all ${
              metrics.copilotEnabled 
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40" 
                : "bg-slate-800 text-slate-400 border border-slate-700"
            }`}
          >
            {metrics.copilotEnabled ? "ACTIVO" : "INACTIVO"}
          </button>
        </div>
      </div>

      {/* Main Grid: Live Canvas & Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* Left Column: Visual Viewport Canvas (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-3 p-4 rounded-2xl bg-slate-950/80 border border-slate-800 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <span className="text-slate-300 font-bold flex items-center gap-2">
              <Eye className="w-4 h-4 text-emerald-400" />
              FLUX ÓPTICO Y HUD CUATERNIÓNICO
            </span>
            <span className="text-[10px] text-slate-500">CANVAS 320x240 RETINA</span>
          </div>

          <div className="relative w-full aspect-video bg-black rounded-xl overflow-hidden border border-slate-800/80 flex items-center justify-center group shadow-inner">
            <canvas
              ref={canvasRef}
              className={`w-full h-full object-contain ${!metrics.active ? "hidden" : "block"}`}
            />

            {!metrics.active && (
              <div className="flex flex-col items-center justify-center p-6 text-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-600">
                  <Monitor className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-slate-300 font-bold text-sm">Visión Desactivada</h3>
                  <p className="text-slate-500 text-[11px] max-w-sm mt-1 font-sans">
                    Haz clic en "Compartir Pantalla" para permitir que la AGI supervise tu código, documentos o navegador, o "Activar Cámara" para visión física.
                  </p>
                </div>
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={handleStartScreen}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold"
                  >
                    Compartir Pantalla
                  </button>
                  <button
                    onClick={handleStartCamera}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 border border-slate-700 text-[11px] font-bold"
                  >
                    Cámara Web
                  </button>
                </div>
              </div>
            )}

            {/* Live Visual Indicators Badge */}
            {metrics.active && (
              <div className="absolute top-2 right-2 flex items-center gap-1.5 bg-black/80 backdrop-blur-md px-2.5 py-1 rounded-lg border border-emerald-500/30 text-[10px]">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-emerald-300 font-bold uppercase">
                  {metrics.source} {metrics.isVirtual ? "(VIRTUAL WORKSPACE)" : "(NATIVO)"}
                </span>
              </div>
            )}
          </div>

          {/* 4D Quaternion Telemetry Bars */}
          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-900">
            <div className="p-2 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col gap-1">
              <span className="text-[10px] text-slate-500">Energía / Δ (w)</span>
              <span className="text-emerald-400 font-bold">{qw.toFixed(3)}</span>
              <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-emerald-400" style={{ width: `${Math.max(5, (qw + 1) * 50)}%` }} />
              </div>
            </div>

            <div className="p-2 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col gap-1">
              <span className="text-[10px] text-slate-500">Acción / R (x)</span>
              <span className="text-rose-400 font-bold">{qx.toFixed(3)}</span>
              <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-rose-400" style={{ width: `${Math.max(5, (qx + 1) * 50)}%` }} />
              </div>
            </div>

            <div className="p-2 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col gap-1">
              <span className="text-[10px] text-slate-500">Coherencia / G (y)</span>
              <span className="text-cyan-400 font-bold">{qy.toFixed(3)}</span>
              <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-cyan-400" style={{ width: `${Math.max(5, (qy + 1) * 50)}%` }} />
              </div>
            </div>

            <div className="p-2 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col gap-1">
              <span className="text-[10px] text-slate-500">Lógica / B (z)</span>
              <span className="text-purple-400 font-bold">{qz.toFixed(3)}</span>
              <div className="h-1 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-purple-400" style={{ width: `${Math.max(5, (qz + 1) * 50)}%` }} />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Multimodal Insights & Detections (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          
          {/* Latest Multimodal Analysis Card */}
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 backdrop-blur-md flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-slate-200 font-bold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" />
                SÍNTESIS MULTIMODAL
              </span>
              {metrics.lastSnapshotTime > 0 && (
                <span className="text-[10px] text-slate-500">
                  {new Date(metrics.lastSnapshotTime).toLocaleTimeString()}
                </span>
              )}
            </div>

            <div className="min-h-[120px] max-h-[220px] overflow-y-auto p-3 rounded-xl bg-slate-900/70 border border-slate-800/80 text-slate-300 font-sans text-xs leading-relaxed">
              {metrics.lastAnalysis ? (
                metrics.lastAnalysis
              ) : (
                <div className="text-slate-500 flex flex-col items-center justify-center h-full py-6 text-center gap-2">
                  <Search className="w-6 h-6 text-slate-600" />
                  <span>Sin análisis reciente. Pulsa "¿Qué Ves?" o escribe una pregunta abajo.</span>
                </div>
              )}
            </div>

            {/* Detected Labels Tags */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[10px] text-slate-500 font-bold uppercase">Entidades Detectadas en Pantalla:</span>
              <div className="flex flex-wrap gap-1.5">
                {metrics.lastDetections.length > 0 ? (
                  metrics.lastDetections.map((det, idx) => (
                    <span 
                      key={idx} 
                      className="px-2.5 py-1 rounded-lg bg-cyan-950/60 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold flex items-center gap-1"
                    >
                      <span>{det.label}</span>
                      <span className="text-cyan-400/70 text-[9px]">({Math.round(det.confidence * 100)}%)</span>
                    </span>
                  ))
                ) : (
                  <span className="text-slate-600 text-[11px] italic">Esperando primera inspección...</span>
                )}
              </div>
            </div>

            {/* Neural Excitation Telemetry */}
            <div className="p-2.5 rounded-xl bg-slate-900/50 border border-slate-800/80 flex items-center justify-between text-[11px]">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-amber-400 animate-pulse" />
                <span className="text-slate-300">Estimulación SNN:</span>
              </div>
              <span className="text-amber-400 font-bold font-mono">
                {metrics.snnStimulatedCount} neuronas excitadas
              </span>
            </div>
          </div>

          {/* Interactive Visual Inquiry Box */}
          <div className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 flex flex-col gap-2">
            <span className="text-slate-300 font-bold text-[11px] flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-emerald-400" />
              Preguntar algo específico sobre la pantalla:
            </span>
            <div className="flex gap-2">
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAnalyze()}
                placeholder="Ej: ¿Qué error de compilación aparece en la consola?"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs focus:outline-none focus:border-emerald-500/50"
              />
              <button
                onClick={() => handleAnalyze()}
                disabled={!metrics.active || isAnalyzing}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-slate-950 font-bold transition-all"
              >
                {isAnalyzing ? <RefreshCw className="w-4 h-4 animate-spin" /> : "Consultar"}
              </button>
            </div>
          </div>

          {/* Snapshot Thumbnail Preview if available */}
          {activeSnapshot && (
            <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-3">
              <img 
                src={activeSnapshot} 
                alt="Última captura" 
                className="w-16 h-12 rounded-lg object-cover border border-slate-700" 
              />
              <div className="flex flex-col gap-0.5 overflow-hidden">
                <span className="text-slate-300 font-bold text-[10px]">Evidencia Visual Indexada</span>
                <span className="text-slate-500 text-[9px] truncate">
                  Almacenada en memoria cuaterniónica de corto plazo.
                </span>
              </div>
            </div>
          )}

        </div>

      </div>

      {/* VIRTUAL HAND / CYBERNETIC MOUSE AGENT CONTROL SUITE */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border border-cyan-500/30 shadow-xl flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.3)]">
              <MousePointer2 className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-100 flex items-center gap-2">
                MANO VIRTUAL CYBERNÉTICA & AGENTE DE INTERVENCIÓN UI
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] border border-cyan-500/30">
                  DOM + Optical Pointer
                </span>
              </h3>
              <p className="text-[11px] text-slate-400 font-sans mt-0.5">
                Permite a la AGI desplazarse por la pantalla con un puntero cybernético y hacer clic directamente sobre la interfaz para realizar cambios o navegar a pedido del usuario.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`px-3 py-1 rounded-full text-[10px] font-bold border flex items-center gap-1.5 ${
              isHandIntervening 
                ? "bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse"
                : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
            }`}>
              <span className={`w-2 h-2 rounded-full ${isHandIntervening ? "bg-amber-400 animate-ping" : "bg-emerald-400"}`} />
              {isHandIntervening ? "INTERVINIENDO..." : "MANO LISTA"}
            </span>
          </div>
        </div>

        {/* Quick Target Action Buttons */}
        <div className="flex flex-col gap-2">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Target className="w-3.5 h-3.5 text-cyan-400" />
            Acciones de Intervención Rápida (Click Simulado por la AGI):
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handleExecuteHandClick("pipeline")}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-emerald-300 border border-emerald-500/30 font-bold text-[11px] flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95"
            >
              <MousePointerClick className="w-3.5 h-3.5 text-emerald-400" />
              <span>Click: Inferencia Control</span>
            </button>

            <button
              onClick={() => handleExecuteHandClick("terminal")}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-500/30 font-bold text-[11px] flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95"
            >
              <MousePointerClick className="w-3.5 h-3.5 text-cyan-400" />
              <span>Click: Terminal Chat</span>
            </button>

            <button
              onClick={() => handleExecuteHandClick("accreditation")}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/30 font-bold text-[11px] flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95"
            >
              <MousePointerClick className="w-3.5 h-3.5 text-amber-400" />
              <span>Click: Acreditar Arquitecto</span>
            </button>

            <button
              onClick={() => handleExecuteHandClick("termux")}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/30 font-bold text-[11px] flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95"
            >
              <MousePointerClick className="w-3.5 h-3.5 text-amber-400" />
              <span>Click: Conmutar Motor Termux</span>
            </button>

            <button
              onClick={() => handleExecuteHandClick("infrastructure")}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-sky-300 border border-sky-500/30 font-bold text-[11px] flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95"
            >
              <MousePointerClick className="w-3.5 h-3.5 text-sky-400" />
              <span>Click: Infraestructura Map</span>
            </button>

            <button
              onClick={() => handleExecuteHandClick("rewrite")}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-purple-300 border border-purple-500/30 font-bold text-[11px] flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95"
            >
              <MousePointerClick className="w-3.5 h-3.5 text-purple-400" />
              <span>Click: Reescritura Grafo</span>
            </button>
          </div>
        </div>

        {/* Custom Natural Language Intervention Prompt Input */}
        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col gap-2">
          <span className="text-slate-300 font-bold text-[11px] flex items-center gap-1.5">
            <Command className="w-3.5 h-3.5 text-cyan-400" />
            Solicitar Intervención Visual Libre (Comando en Español / Natural):
          </span>
          <div className="flex gap-2">
            <input
              type="text"
              value={interventionPrompt}
              onChange={(e) => setInterventionPrompt(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCustomHandIntervention()}
              placeholder="Ej: Haz click en el botón de Acreditar Arquitecto o cambia a Infraestructura"
              className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 text-xs focus:outline-none focus:border-cyan-500/50"
            />
            <button
              onClick={handleCustomHandIntervention}
              disabled={isHandIntervening}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-all disabled:opacity-40"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Mover & Intervenir</span>
            </button>
          </div>
        </div>

        {/* Real-time Hand Action Log */}
        <div className="flex flex-col gap-2">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            Registro Auditor de Movimientos y Clicks de la Mano Virtual:
          </span>

          <div className="max-h-[140px] overflow-y-auto p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col gap-1.5 text-[10px] font-mono">
            {handLogs.length > 0 ? (
              handLogs.map((log) => (
                <div key={log.id} className="p-2 rounded-lg bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 overflow-hidden">
                    <span className="text-slate-500">{log.timestamp}</span>
                    <span className="px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-500/30 uppercase font-bold text-[9px]">
                      {log.type}
                    </span>
                    <span className="text-slate-200 font-bold truncate">{log.details}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="text-slate-500 text-[9px]">[X: {log.x}, Y: {log.y}]</span>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                      log.status === "success" 
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                        : log.status === "failed"
                        ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                        : "bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse"
                    }`}>
                      {log.status}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <span className="text-slate-600 italic py-2 text-center">
                Sin acciones recientes. Utiliza los botones de arriba para simular la intervención de la mano virtual.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Floating Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-emerald-300 border border-emerald-500/50 shadow-2xl backdrop-blur-md flex items-center gap-2 text-xs font-bold font-mono"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{notification}</span>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
};
