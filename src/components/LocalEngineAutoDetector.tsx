import React, { useState, useEffect } from "react";
import {
  Terminal,
  Wifi,
  WifiOff,
  Zap,
  RefreshCw,
  Sparkles,
  Check,
  ChevronRight,
  ShieldCheck,
  Cpu,
  Bug,
  Code,
  AlertTriangle
} from "lucide-react";
import { clientEdgeEngine } from "../engine/clientEdgeEngine";
import { InferenceProvider } from "./InferenceProviderSelector";
import { TermuxWsDebugModal } from "./TermuxWsDebugModal";

interface LocalEngineAutoDetectorProps {
  inferenceProvider: InferenceProvider;
  onInferenceProviderChange: (provider: InferenceProvider) => void;
  autoLocalInteraction: boolean;
  onAutoLocalInteractionChange: (enabled: boolean) => void;
  onOpenTermuxGuide?: () => void;
  onOpenWsDebugModal?: () => void;
  className?: string;
  compact?: boolean;
}

export const LocalEngineAutoDetector: React.FC<LocalEngineAutoDetectorProps> = ({
  inferenceProvider,
  onInferenceProviderChange,
  autoLocalInteraction,
  onAutoLocalInteractionChange,
  onOpenTermuxGuide,
  onOpenWsDebugModal,
  className = "",
  compact = false
}) => {
  const [isOnline, setIsOnline] = useState<boolean>(false);
  const [channel, setChannel] = useState<"websocket" | "http" | "none">("none");
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [showDebugModal, setShowDebugModal] = useState<boolean>(false);

  const checkConnection = async () => {
    setIsChecking(true);
    try {
      const res = await clientEdgeEngine.autoDetectTermuxEngine();
      setIsOnline(res.online);
      setChannel(res.channel);
      setLatencyMs(res.latencyMs);

      // Si está activo y la interacción automática está habilitada, asegurar provider termux
      if (res.online && autoLocalInteraction && inferenceProvider !== "termux") {
        onInferenceProviderChange("termux");
      }
    } catch {
      setIsOnline(false);
      setChannel("none");
      setLatencyMs(null);
    } finally {
      setIsChecking(false);
    }
  };

  useEffect(() => {
    checkConnection();
    const interval = setInterval(checkConnection, 3000);
    return () => clearInterval(interval);
  }, [autoLocalInteraction, inferenceProvider]);

  const handleToggleSwitch = () => {
    if (!isOnline) return;
    const nextState = !autoLocalInteraction;
    onAutoLocalInteractionChange(nextState);
    if (nextState) {
      onInferenceProviderChange("termux");
    }
  };

  const handleOpenDebug = () => {
    if (onOpenWsDebugModal) {
      onOpenWsDebugModal();
    } else {
      setShowDebugModal(true);
    }
  };

  if (compact) {
    return (
      <>
        <div className={`flex items-center gap-2 p-2 rounded-xl border text-xs font-mono transition-all ${
          isOnline
            ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-300"
            : "bg-slate-900/60 border-slate-800 text-slate-400"
        } ${className}`}>
          <div className="flex items-center gap-1.5">
            {isOnline ? (
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
              </span>
            ) : (
              <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
            )}
            <span className="font-bold">
              {isOnline ? "Motor Local Conectado" : "Esperando 127.0.0.1:8080"}
            </span>
            {isOnline && latencyMs !== null && (
              <span className="text-[10px] text-emerald-400/80">({latencyMs}ms)</span>
            )}
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            {/* Botón Depurar WS */}
            <button
              onClick={handleOpenDebug}
              title="Abrir Depurador de Trazas Raw WebSocket (Termux)"
              className="px-2 py-1 rounded-lg text-[10px] font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Bug className="w-3 h-3 text-amber-400" />
              <span>Raw Logs</span>
            </button>

            {isOnline && (
              <button
                onClick={handleToggleSwitch}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  autoLocalInteraction
                    ? "bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30 font-black"
                    : "bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700"
                }`}
              >
                <Zap className="w-3 h-3" />
                <span>Interacción Auto: {autoLocalInteraction ? "ON" : "OFF"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Modal emergente de depuración incorporado */}
        <TermuxWsDebugModal
          isOpen={showDebugModal}
          onClose={() => setShowDebugModal(false)}
        />
      </>
    );
  }

  return (
    <>
      <div
        id="local-engine-auto-detector"
        className={`rounded-2xl border p-4 shadow-xl backdrop-blur-md transition-all font-mono ${
          isOnline
            ? "bg-gradient-to-r from-emerald-950/50 via-slate-900/90 to-sky-950/50 border-emerald-500/50 shadow-emerald-950/30"
            : "bg-slate-900/80 border-slate-800"
        } ${className}`}
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          {/* Left: Icon & Title */}
          <div className="flex items-start gap-3">
            <div className={`p-2.5 rounded-xl border ${
              isOnline
                ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.2)]"
                : "bg-slate-800 border-slate-700 text-slate-500"
            }`}>
              <Terminal className="w-5 h-5" />
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  DETECTOR DE MOTOR LOCAL C++ (TERMUX)
                </h4>

                {/* Status Badge with Pulse Animation */}
                {isOnline ? (
                  <div className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1.5 shadow-sm">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                    </span>
                    <span>Motor Local Conectado</span>
                    {latencyMs !== null && (
                      <span className="text-[9px] text-emerald-400 font-normal">({latencyMs}ms)</span>
                    )}
                  </div>
                ) : (
                  <div className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-400 border border-slate-700 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-slate-500" />
                    <span>Buscando servicio en 127.0.0.1:8080...</span>
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-400 mt-1">
                {isOnline
                  ? `Inferencia directa activa en ${channel === "websocket" ? "WebSocket ws://127.0.0.1:8080/ws" : "HTTP 127.0.0.1:8080"}. Respuestas nativas sin intermediarios.`
                  : "Abre Termux en tu dispositivo Android o Linux y ejecuta el script para iniciar el motor C++ local."}
              </p>
            </div>
          </div>

          {/* Right Actions: Manual Refresh & Raw Log Debugger Button */}
          <div className="flex items-center gap-2 self-end sm:self-auto">
            {/* BOTÓN DEPURADOR DE TRAZAS RAW WS */}
            <button
              onClick={handleOpenDebug}
              className="px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm hover:shadow-amber-500/10"
              title="Abrir ventana emergente de depuración de datos raw y logs de error"
            >
              <Bug className="w-4 h-4 text-amber-400 animate-pulse" />
              <span>Depurar Trazas WS</span>
            </button>

            <button
              onClick={checkConnection}
              disabled={isChecking}
              title="Comprobar 127.0.0.1:8080"
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? "animate-spin text-emerald-400" : ""}`} />
            </button>
          </div>
        </div>

        {/* Switch Control Section */}
        <div className="mt-4 pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Zap className={`w-4 h-4 ${autoLocalInteraction && isOnline ? "text-amber-400 fill-amber-400/20" : "text-slate-500"}`} />
              <span className="text-xs font-bold text-slate-200">
                Interacción Automática Local
              </span>
              {autoLocalInteraction && isOnline && (
                <span className="text-[10px] px-2 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold">
                  ENRUTADO DIRECTO WEBSOCKET
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 leading-tight">
              Al activarse, todas las consultas del chat (<span className="font-mono text-emerald-400 font-semibold">handleThink</span>) se enrutan automáticamente al WebSocket local de Termux sin configurar endpoints manualmente.
            </p>
          </div>

          {/* Toggle Switch UI */}
          <div className="flex items-center gap-3 shrink-0 self-end sm:self-auto">
            {isOnline ? (
              <button
                onClick={handleToggleSwitch}
                className={`relative inline-flex h-6 w-12 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${
                  autoLocalInteraction ? "bg-emerald-500" : "bg-slate-700"
                }`}
                title={autoLocalInteraction ? "Desactivar Interacción Automática Local" : "Activar Interacción Automática Local"}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-slate-950 transition-transform ${
                    autoLocalInteraction ? "translate-x-7" : "translate-x-1"
                  }`}
                />
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-amber-400 font-mono bg-amber-500/10 px-2 py-1 rounded border border-amber-500/20">
                  Inicia motor en Termux para activar
                </span>
                {onOpenTermuxGuide && (
                  <button
                    onClick={onOpenTermuxGuide}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold transition-all flex items-center gap-1"
                  >
                    <span>Script .sh</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal emergente de depuración incorporado */}
      <TermuxWsDebugModal
        isOpen={showDebugModal}
        onClose={() => setShowDebugModal(false)}
      />
    </>
  );
};

