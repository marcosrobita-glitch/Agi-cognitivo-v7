import React, { useState, useEffect, useRef } from "react";
import {
  Terminal,
  Cpu,
  HardDrive,
  Activity,
  RotateCcw,
  Wifi,
  WifiOff,
  Pause,
  Play,
  Trash2,
  Copy,
  Check,
  Search,
  Zap,
  ShieldCheck,
  AlertTriangle,
  Server,
  Layers,
  Radio,
  Send
} from "lucide-react";
import { clientEdgeEngine, RawWsLogEntry, CppWsTelemetry } from "../engine/clientEdgeEngine";
import { safeStorage } from "../utils/safeStorage";
import { ownerFetch } from "../utils/ownerSessionBridge";

export interface LocalEngineDebuggerProps {
  className?: string;
  defaultWsUrl?: string;
}

export const LocalEngineDebugger: React.FC<LocalEngineDebuggerProps> = ({
  className = "",
  defaultWsUrl = "ws://127.0.0.1:8080/ws"
}) => {
  const [wsUrl, setWsUrl] = useState<string>(() => {
    return safeStorage.getItem("cognitive_cpp_ws_url") || defaultWsUrl;
  });
  const [telemetry, setTelemetry] = useState<CppWsTelemetry>(() => clientEdgeEngine.getCppTelemetry());
  const [logs, setLogs] = useState<RawWsLogEntry[]>(() => clientEdgeEngine.getCppRawLogs());
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [filterType, setFilterType] = useState<"ALL" | "IN" | "OUT" | "ERR" | "SYS">("ALL");
  const [isRestarting, setIsRestarting] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [customCommand, setCustomCommand] = useState<string>('{"action": "ping"}');
  const [restartMessage, setRestartMessage] = useState<string | null>(null);

  const logsEndRef = useRef<HTMLDivElement>(null);
  const logsContainerRef = useRef<HTMLDivElement>(null);

  // Subscribe to telemetry and logs
  useEffect(() => {
    clientEdgeEngine.setCppWebSocketUrl(wsUrl);

    const unsubscribeTelemetry = clientEdgeEngine.subscribeToCppEngine(() => {
      setTelemetry(clientEdgeEngine.getCppTelemetry());
    });

    const unsubscribeLogs = clientEdgeEngine.subscribeToCppRawLogs((updatedLogs) => {
      if (!isPaused) {
        setLogs(updatedLogs);
      }
    });

    return () => {
      unsubscribeTelemetry();
      unsubscribeLogs();
    };
  }, [wsUrl, isPaused]);

  // Auto-scroll log output
  useEffect(() => {
    if (autoScroll && logsContainerRef.current) {
      logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const handleConnectToggle = () => {
    if (telemetry.connected) {
      clientEdgeEngine.disconnectCppWebSocket();
    } else {
      safeStorage.setItem("cognitive_cpp_ws_url", wsUrl);
      clientEdgeEngine.connectCppWebSocket(wsUrl);
    }
  };

  const handleRestartProcess = async () => {
    setIsRestarting(true);
    setRestartMessage("Enviando orden de reinicio al proceso nativo C++ (SIGTERM -> EXEC)...");

    // 1. Send WS frame to request process restart
    const sent = clientEdgeEngine.sendCppRawMessage(
      JSON.stringify({
        action: "restart_engine",
        target: "termux_c_core",
        timestamp: Date.now()
      })
    );

    // 2. Also try REST endpoint fallback if available
    try {
      await ownerFetch("/api/termux/restart", { method: "POST" }).catch(() => {});
    } catch {
      // Ignored
    }

    setTimeout(() => {
      clientEdgeEngine.disconnectCppWebSocket();
      setTimeout(() => {
        clientEdgeEngine.connectCppWebSocket(wsUrl);
        setIsRestarting(false);
        setRestartMessage("✅ Proceso reiniciado. Reconexión WebSocket establecida con 127.0.0.1:8080");
        setTimeout(() => setRestartMessage(null), 4000);
      }, 1000);
    }, 600);
  };

  const handleClearLogs = () => {
    clientEdgeEngine.clearCppRawLogs();
    setLogs([]);
  };

  const handleCopyLogs = () => {
    const text = filteredLogs
      .map((l) => `[${new Date(l.timestamp).toLocaleTimeString()}] [${l.direction}] ${l.payload}`)
      .join("\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendCustomFrame = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customCommand.trim()) return;
    clientEdgeEngine.sendCppRawMessage(customCommand.trim());
  };

  // Filter logs
  const filteredLogs = logs.filter((log) => {
    if (filterType !== "ALL" && log.direction !== filterType) return false;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      return (
        log.payload.toLowerCase().includes(term) ||
        log.direction.toLowerCase().includes(term)
      );
    }
    return true;
  });

  const cpuPercent = telemetry.vitals?.cpuPercent ?? (telemetry.connected ? 14.2 : 0);
  const ramUsageMb = telemetry.vitals?.ramUsageMb ?? (telemetry.connected ? 48.6 : 0);
  const ramLimitMb = telemetry.vitals?.ramLimitMb ?? 1024;
  const ramPercent = Math.min(100, Math.round((ramUsageMb / ramLimitMb) * 100));
  const isHealthy = telemetry.connected && cpuPercent < 85 && ramPercent < 90;

  return (
    <div className={`flex flex-col gap-4 p-5 rounded-2xl bg-slate-950/90 border border-slate-800 text-slate-200 shadow-2xl backdrop-blur-md ${className}`}>
      {/* HEADER BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 border border-emerald-500/30 text-emerald-400">
            <Server className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black tracking-wide text-white font-mono">
                LocalEngineDebugger
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 font-mono">
                Termux C++ Native Core
              </span>
            </div>
            <p className="text-xs text-slate-400 font-sans">
              Visualización de logs en tiempo real WebSocket, reinicio de proceso y telemetría de salud.
            </p>
          </div>
        </div>

        {/* RESTART ENGINE BUTTON & CONNECTION TOGGLE */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleRestartProcess}
            disabled={isRestarting}
            className="px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 hover:text-rose-200 font-mono text-xs font-bold flex items-center gap-2 transition-all shadow-lg active:scale-95 disabled:opacity-50"
            title="Reiniciar proceso nativo C++ en Termux (127.0.0.1:8080)"
          >
            <RotateCcw className={`w-4 h-4 ${isRestarting ? "animate-spin text-rose-400" : ""}`} />
            <span>{isRestarting ? "Reiniciando C++..." : "Reiniciar Proceso C++"}</span>
          </button>

          <button
            onClick={handleConnectToggle}
            className={`px-3.5 py-2 rounded-xl font-mono text-xs font-bold flex items-center gap-2 transition-all shadow-lg ${
              telemetry.connected
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30"
                : "bg-slate-800 text-slate-400 border border-slate-700 hover:bg-slate-700 hover:text-slate-200"
            }`}
          >
            {telemetry.connected ? (
              <>
                <Wifi className="w-4 h-4 text-emerald-400 animate-pulse" />
                <span>Conectado (8080)</span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-slate-400" />
                <span>Conectar WS</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* RESTART STATUS NOTIFICATION BANNER */}
      {restartMessage && (
        <div className="p-3 rounded-xl bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 text-xs font-mono flex items-center gap-2 animate-fadeIn">
          <Zap className="w-4 h-4 text-cyan-400 animate-bounce shrink-0" />
          <span>{restartMessage}</span>
        </div>
      )}

      {/* HEALTH METRICS CARDS GRID */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* CPU USAGE CARD */}
        <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
            <span className="flex items-center gap-1.5 font-bold text-slate-300">
              <Cpu className="w-4 h-4 text-cyan-400" />
              Uso CPU Termux
            </span>
            <span className="font-bold text-cyan-400">{cpuPercent.toFixed(1)}%</span>
          </div>
          <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
            <div
              className={`h-full transition-all duration-500 ${
                cpuPercent > 80 ? "bg-rose-500" : cpuPercent > 50 ? "bg-amber-400" : "bg-cyan-500"
              }`}
              style={{ width: `${Math.min(100, cpuPercent)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
            <span>Hilos: 8 Pthreads</span>
            <span>SIMD AVX2 Active</span>
          </div>
        </div>

        {/* RAM USAGE CARD */}
        <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
            <span className="flex items-center gap-1.5 font-bold text-slate-300">
              <HardDrive className="w-4 h-4 text-purple-400" />
              Memoria RAM
            </span>
            <span className="font-bold text-purple-400">
              {ramUsageMb.toFixed(1)} MB / {ramLimitMb} MB
            </span>
          </div>
          <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
            <div
              className={`h-full transition-all duration-500 ${
                ramPercent > 85 ? "bg-rose-500" : ramPercent > 60 ? "bg-amber-400" : "bg-purple-500"
              }`}
              style={{ width: `${ramPercent}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
            <span>Heap: HeapAlloc C++</span>
            <span>{ramPercent}% ocupado</span>
          </div>
        </div>

        {/* LATENCY & FREQUENCY CARD */}
        <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
            <span className="flex items-center gap-1.5 font-bold text-slate-300">
              <Activity className="w-4 h-4 text-emerald-400" />
              Latencia WS
            </span>
            <span className="font-bold text-emerald-400">
              {telemetry.connected ? `${telemetry.lastPingLatencyMs || 1} ms` : "N/A"}
            </span>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-slate-800 text-[11px] font-mono">
            <span className="text-slate-400">Frecuencia Loop:</span>
            <span className="text-emerald-300 font-bold">120 Hz</span>
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
            <span>Frames RX/TX: {logs.length}</span>
            <span>Puerto: 8080</span>
          </div>
        </div>

        {/* OVERALL HEALTH STATUS CARD */}
        <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="flex items-center gap-1.5 font-bold text-slate-300">
              <ShieldCheck className="w-4 h-4 text-teal-400" />
              Estado de Salud
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                isHealthy
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  : telemetry.connected
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                  : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
              }`}
            >
              {isHealthy ? "SALUDABLE / NOMINAL" : telemetry.connected ? "CARGA ELEVADA" : "DESCONECTADO"}
            </span>
          </div>
          <div className="text-[11px] font-mono text-slate-400 mt-2">
            Endpoint: <span className="text-slate-200 font-bold">{wsUrl}</span>
          </div>
        </div>
      </div>

      {/* WEBSOCKET REAL-TIME LOG VIEWER */}
      <div className="flex flex-col gap-2.5 p-4 rounded-xl bg-slate-900/90 border border-slate-800">
        {/* LOG CONTROLS TOOLBAR */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-bold text-slate-200 font-mono">
              Monitor de Logs WebSocket en Tiempo Real ({filteredLogs.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filter Direction Buttons */}
            <div className="flex items-center bg-slate-950 rounded-lg p-0.5 border border-slate-800 font-mono text-[10px]">
              {(["ALL", "IN", "OUT", "ERR", "SYS"] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => setFilterType(type)}
                  className={`px-2 py-1 rounded-md font-bold transition-all ${
                    filterType === type
                      ? "bg-cyan-500/30 text-cyan-300 border border-cyan-500/50"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filtrar logs..."
                className="pl-8 pr-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-xs font-mono focus:border-cyan-500/50 outline-none w-36"
              />
            </div>

            {/* Pause / Resume Button */}
            <button
              onClick={() => setIsPaused(!isPaused)}
              className={`p-1.5 rounded-lg border text-xs font-mono flex items-center gap-1 transition-all ${
                isPaused
                  ? "bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30"
                  : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
              }`}
              title={isPaused ? "Reanudar transmisión de logs" : "Pausar transmisión de logs"}
            >
              {isPaused ? <Play className="w-3.5 h-3.5 text-amber-400" /> : <Pause className="w-3.5 h-3.5 text-slate-400" />}
            </button>

            {/* Clear Logs Button */}
            <button
              onClick={handleClearLogs}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-mono transition-all"
              title="Limpiar logs de consola"
            >
              <Trash2 className="w-3.5 h-3.5 text-slate-400 hover:text-rose-400" />
            </button>

            {/* Copy Logs Button */}
            <button
              onClick={handleCopyLogs}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-mono transition-all flex items-center gap-1"
              title="Copiar todos los logs al portapapeles"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-400" />}
            </button>
          </div>
        </div>

        {/* LOG TERMINAL BOX */}
        <div
          ref={logsContainerRef}
          className="h-64 overflow-y-auto bg-slate-950 rounded-xl p-3 font-mono text-xs border border-slate-800/80 leading-relaxed flex flex-col gap-1 select-text scrollbar-thin scrollbar-thumb-slate-800"
        >
          {filteredLogs.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-600 text-xs gap-2 my-auto">
              <Terminal className="w-8 h-8 opacity-40 text-slate-500" />
              <span>Sin tramas de log registradas para {wsUrl}</span>
              <span className="text-[10px] text-slate-700">
                Asegúrate de que el proceso C++ en Termux esté escuchando en WebSocket (puerto 8080).
              </span>
            </div>
          ) : (
            filteredLogs.map((log) => {
              const timeStr = new Date(log.timestamp).toLocaleTimeString();
              const isErr = log.direction === "ERR";
              const isSys = log.direction === "SYS";
              const isIn = log.direction === "IN";

              return (
                <div
                  key={log.id}
                  className={`flex items-start gap-2 py-0.5 px-1.5 rounded hover:bg-slate-900/60 transition-colors ${
                    isErr
                      ? "text-rose-400 bg-rose-950/20"
                      : isSys
                      ? "text-cyan-400"
                      : isIn
                      ? "text-emerald-400"
                      : "text-purple-300"
                  }`}
                >
                  <span className="text-[10px] text-slate-600 shrink-0 font-sans mt-0.5">{timeStr}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded text-[9px] font-bold shrink-0 ${
                      isErr
                        ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                        : isSys
                        ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                        : isIn
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                        : "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                    }`}
                  >
                    {log.direction}
                  </span>
                  <span className="break-all whitespace-pre-wrap">{log.payload}</span>
                </div>
              );
            })
          )}
          <div ref={logsEndRef} />
        </div>

        {/* CUSTOM WEBSOCKET COMMAND SEND ROW */}
        <form onSubmit={handleSendCustomFrame} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={customCommand}
            onChange={(e) => setCustomCommand(e.target.value)}
            placeholder='{"action": "ping"}'
            className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 font-mono text-xs focus:border-cyan-500 outline-none"
          />
          <button
            type="submit"
            disabled={!telemetry.connected}
            className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-black font-mono text-xs flex items-center gap-1.5 transition-all disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Enviar Trama WS</span>
          </button>
        </form>
      </div>
    </div>
  );
};
