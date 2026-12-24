import React from "react";
import { useGlobalTelemetry } from "../hooks/useGlobalTelemetry";
import { 
  Radio, 
  Cpu, 
  Thermometer, 
  Gauge, 
  Zap, 
  Wifi, 
  Sliders, 
  RefreshCw, 
  AlertTriangle, 
  Activity,
  Play,
  Pause,
  Clock
} from "lucide-react";

export const GlobalTelemetryControlPanel: React.FC = () => {
  const sessionId = "termux-dev-default";
  const {
    telemetry,
    latency,
    totalEstimatedLatency,
    syncStatus,
    updateTelemetryControl,
    forceSync
  } = useGlobalTelemetry(sessionId);

  // Clasificador de calidad de la latencia
  const getLatencyQuality = (ms: number) => {
    if (ms < 50) return { label: "Excelente (Bajo retardo)", color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10" };
    if (ms < 150) return { label: "Estable (Estándar)", color: "text-cyan-400 border-cyan-500/30 bg-cyan-500/10" };
    if (ms < 300) return { label: "Medio (Retardo tolerable)", color: "text-amber-400 border-amber-500/30 bg-amber-500/10" };
    return { label: "Crítico (Latencia alta)", color: "text-rose-400 border-rose-500/30 bg-rose-500/10" };
  };

  const latencyQuality = getLatencyQuality(totalEstimatedLatency);

  const toggleEngineStatus = () => {
    const nextStatus = telemetry.engineStatus === "running" ? "paused" : "running";
    updateTelemetryControl({ engineStatus: nextStatus });
  };

  return (
    <div id="global-telemetry-dashboard" className="max-w-6xl mx-auto p-4 space-y-6 font-mono text-slate-200">
      
      {/* Cabecera Telemétrica */}
      <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl p-5 shadow-xl backdrop-blur-md relative overflow-hidden">
        <div className="absolute -top-16 -right-16 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-gradient-to-br from-emerald-500/25 to-teal-500/25 border border-emerald-500/40 text-emerald-300 shadow-inner">
              <Activity className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-lg font-bold text-slate-100 font-mono tracking-tight">
                  MONITOR DE TELEMETRÍA GLOBAL & CONTROL DE MOTOR
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Sincronizado Bidireccional
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                Vincula en tiempo real las variables de inferencia y telemetría de hardware de tu dispositivo Termux físico con la interfaz en la nube. Cambios en cualquier extremo se sincronizan de inmediato.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
            <span className="text-[11px] text-slate-400">Canal:</span>
            <span className="text-xs text-emerald-300 font-bold bg-emerald-500/10 px-2.5 py-1 rounded-md border border-emerald-500/20 flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              ACTIVO
            </span>
            <button
              onClick={forceSync}
              className={`p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all ${syncStatus === "syncing" ? "animate-spin" : ""}`}
              title="Sincronizar ahora"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Grid del Monitor de Latencia y Estado de Hardware */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Card 1: Monitor de Latencia */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between shadow-lg">
          <div>
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3 mb-4">
              <Wifi className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold text-slate-300 tracking-wider">LATENCIA DE SINCRONIZACIÓN</span>
            </div>

            <div className="space-y-4">
              {/* Cliente -> Nube (RTT) */}
              <div className="flex justify-between items-center bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                <span className="text-xs text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  RTT Cliente - Nube:
                </span>
                <span className="text-xs text-slate-200 font-bold">{latency} ms</span>
              </div>

              {/* Nube -> Termux (Interno) */}
              <div className="flex justify-between items-center bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                <span className="text-xs text-slate-400 flex items-center gap-1">
                  <Cpu className="w-3 h-3" />
                  Demora Proceso Motor:
                </span>
                <span className="text-xs text-cyan-400 font-bold">{telemetry.latencyMs || 0} ms</span>
              </div>

              {/* Latencia Total Estimada */}
              <div className="flex justify-between items-center bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                <span className="text-xs text-slate-400">Latencia Total Extremo a Extremo:</span>
                <span className="text-sm text-emerald-400 font-bold underline decoration-dotted">{totalEstimatedLatency} ms</span>
              </div>

              {/* Calidad de Conexión */}
              <div className={`px-3 py-2 rounded-xl border text-[10px] text-center font-bold ${latencyQuality.color}`}>
                Conexión: {latencyQuality.label}
              </div>
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-800/80">
            <span className="text-[10px] text-slate-400">
              💡 RTT (Round Trip Time) mide el viaje completo de los datos entre la nube y el navegador de forma continua.
            </span>
          </div>
        </div>

        {/* Card 2: Telemetría de Hardware del Dispositivo */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 md:col-span-2 flex flex-col justify-between shadow-lg">
          <div>
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3 mb-4">
              <Gauge className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold text-slate-300 tracking-wider">MÉTRICAS DE HARDWARE EN TERMUX</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              {/* Uso de CPU */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Carga de CPU</span>
                  <span className="text-2xl font-bold text-slate-200 mt-1 block">{telemetry.cpuUsage || 12}%</span>
                </div>
                <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                  <div 
                    className="bg-emerald-500 h-full transition-all duration-500" 
                    style={{ width: `${telemetry.cpuUsage || 12}%` }} 
                  />
                </div>
              </div>

              {/* Temperatura */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider">Temperatura</span>
                    {(telemetry.temperature || 36.2) > 42 && (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 animate-pulse" title="Alta temperatura" />
                    )}
                  </div>
                  <span className="text-2xl font-bold text-slate-200 mt-1 block">{(telemetry.temperature || 36.2).toFixed(1)}°C</span>
                </div>
                <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                  <div 
                    className={`h-full transition-all duration-500 ${
                      (telemetry.temperature || 36.2) > 45 ? "bg-rose-500" : (telemetry.temperature || 36.2) > 40 ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                    style={{ width: `${Math.min(100, ((telemetry.temperature || 36.2) / 80) * 100)}%` }} 
                  />
                </div>
              </div>

              {/* Velocidad de Inferencia */}
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Generación</span>
                  <span className="text-2xl font-bold text-cyan-400 mt-1 block">{(telemetry.inferenceSpeed || 14.8).toFixed(1)} t/s</span>
                </div>
                <div className="w-full bg-slate-800 h-1.5 rounded-full mt-3 overflow-hidden">
                  <div 
                    className="bg-cyan-500 h-full transition-all duration-500" 
                    style={{ width: `${Math.min(100, ((telemetry.inferenceSpeed || 14.8) / 30) * 100)}%` }} 
                  />
                </div>
              </div>

            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 flex-wrap gap-2">
            <span>💻 Dispositivo Termux: **ACTIVO**</span>
            <span>Memoria Usada: **{(telemetry.memoryUsage || 48.2).toFixed(1)}%**</span>
          </div>
        </div>

      </div>

      {/* Panel de Controles del Motor C++ Sincronizados */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-6">
        
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-emerald-400" />
            <h3 className="text-xs font-bold text-slate-200 tracking-wider">VARIABLES DE INFERENCIA EN CALIENTE</h3>
          </div>

          <button
            onClick={toggleEngineStatus}
            className={`px-4 py-1.5 rounded-xl font-bold text-xs font-mono transition-all flex items-center gap-2 shadow-md ${
              telemetry.engineStatus === "running"
                ? "bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30"
                : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30"
            }`}
          >
            {telemetry.engineStatus === "running" ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>Pausar Motor C++</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Ejecutar Motor C++</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Columna 1: CPU Threads & Max Tokens */}
          <div className="space-y-4">
            {/* Control de Hilos (Threads) */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Hilos de CPU (C++ OpenMP):</span>
                <span className="text-emerald-400 font-bold">{telemetry.threads || 4} hilos</span>
              </div>
              <input
                type="range"
                min={1}
                max={32}
                step={1}
                value={telemetry.threads || 4}
                onChange={(e) => updateTelemetryControl({ threads: parseInt(e.target.value) })}
                className="w-full accent-emerald-500"
              />
              <p className="text-[10px] text-slate-500">Número de hilos concurrentes para procesamiento matemático de tensores.</p>
            </div>

            {/* Control de Max Tokens */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Máximo de Tokens de Salida:</span>
                <span className="text-emerald-400 font-bold">{telemetry.maxTokens || 512} tokens</span>
              </div>
              <input
                type="range"
                min={64}
                max={2048}
                step={64}
                value={telemetry.maxTokens || 512}
                onChange={(e) => updateTelemetryControl({ maxTokens: parseInt(e.target.value) })}
                className="w-full accent-emerald-500"
              />
              <p className="text-[10px] text-slate-500">Límite superior para la cantidad de tokens autogenerados.</p>
            </div>
          </div>

          {/* Columna 2: Hiperparámetros de Muestreo */}
          <div className="space-y-4">
            {/* Temperatura de Generación */}
            <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Temperatura (Creatividad):</span>
                <span className="text-cyan-400 font-bold">{(telemetry.temperatureControl || 0.7).toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={2.0}
                step={0.05}
                value={telemetry.temperatureControl || 0.7}
                onChange={(e) => updateTelemetryControl({ temperatureControl: parseFloat(e.target.value) })}
                className="w-full accent-cyan-500"
              />
              <p className="text-[10px] text-slate-500">Aumenta la creatividad o reduce el ruido de la inferencia.</p>
            </div>

            {/* Grid Top-K y Top-P */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-400">Top-K:</span>
                  <span className="text-slate-200 font-bold">{telemetry.topK || 40}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={100}
                  step={1}
                  value={telemetry.topK || 40}
                  onChange={(e) => updateTelemetryControl({ topK: parseInt(e.target.value) })}
                  className="w-full accent-emerald-500"
                />
              </div>

              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-400">Top-P:</span>
                  <span className="text-slate-200 font-bold">{(telemetry.topP || 0.9).toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  value={telemetry.topP || 0.9}
                  onChange={(e) => updateTelemetryControl({ topP: parseFloat(e.target.value) })}
                  className="w-full accent-emerald-500"
                />
              </div>

            </div>
          </div>

        </div>

      </div>

    </div>
  );
};
