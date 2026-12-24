import React, { useState, useEffect, useRef } from "react";
import {
  Terminal,
  X,
  Copy,
  Check,
  RefreshCw,
  Trash2,
  Pause,
  Play,
  Search,
  Zap,
  AlertTriangle,
  Send,
  Wifi,
  WifiOff,
  Cpu,
  ChevronDown,
  ChevronRight,
  ShieldAlert,
  Code
} from "lucide-react";
import { clientEdgeEngine, RawWsLogEntry, CppWsTelemetry } from "../engine/clientEdgeEngine";

interface TermuxWsDebugModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TermuxWsDebugModal: React.FC<TermuxWsDebugModalProps> = ({
  isOpen,
  onClose
}) => {
  const [logs, setLogs] = useState<RawWsLogEntry[]>([]);
  const [telemetry, setTelemetry] = useState<CppWsTelemetry>(clientEdgeEngine.getCppTelemetry());
  const [filterDirection, setFilterDirection] = useState<"ALL" | "IN" | "OUT" | "ERR" | "SYS">("ALL");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [copiedType, setCopiedType] = useState<"error" | "all" | string | null>(null);
  const [customFrameInput, setCustomFrameInput] = useState<string>('{"action": "ping"}');
  const [expandedLogIds, setExpandedLogIds] = useState<Set<string>>(new Set());

  const logEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Suscribirse a logs de tramas raw y telemetría
  useEffect(() => {
    if (!isOpen) return;

    // Cargar logs iniciales
    setLogs(clientEdgeEngine.getCppRawLogs());
    setTelemetry(clientEdgeEngine.getCppTelemetry());

    const unsubscribeLogs = clientEdgeEngine.subscribeToCppRawLogs((updatedLogs) => {
      setLogs(updatedLogs);
    });

    const unsubscribeTelemetry = clientEdgeEngine.subscribeToCppEngine(() => {
      setTelemetry(clientEdgeEngine.getCppTelemetry());
    });

    const interval = setInterval(() => {
      setTelemetry(clientEdgeEngine.getCppTelemetry());
    }, 1500);

    return () => {
      unsubscribeLogs();
      unsubscribeTelemetry();
      clearInterval(interval);
    };
  }, [isOpen]);

  // Auto-scroll al final cuando llegan nuevos mensajes si autoScroll está activo
  useEffect(() => {
    if (autoScroll && logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs, autoScroll]);

  if (!isOpen) return null;

  // Filtrar logs según dirección y término de búsqueda
  const filteredLogs = logs.filter((log) => {
    if (filterDirection === "IN" && log.direction !== "IN") return false;
    if (filterDirection === "OUT" && log.direction !== "OUT") return false;
    if (filterDirection === "SYS" && log.direction !== "SYS") return false;
    if (filterDirection === "ERR" && !log.isError && log.direction !== "ERR") return false;

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      const rawMatches = log.raw.toLowerCase().includes(term);
      const parsedMatches = log.parsed ? JSON.stringify(log.parsed).toLowerCase().includes(term) : false;
      return rawMatches || parsedMatches || log.direction.toLowerCase().includes(term);
    }
    return true;
  });

  // Conteo de tipos de logs
  const countIn = logs.filter((l) => l.direction === "IN").length;
  const countOut = logs.filter((l) => l.direction === "OUT").length;
  const countErr = logs.filter((l) => l.isError || l.direction === "ERR").length;
  const countSys = logs.filter((l) => l.direction === "SYS").length;

  const handleClearLogs = () => {
    clientEdgeEngine.clearCppRawLogs();
  };

  const handleReconnect = () => {
    clientEdgeEngine.connectCppWebSocket();
  };

  const handleSendCustomFrame = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!customFrameInput.trim()) return;

    try {
      // Validar si es JSON
      const parsed = JSON.parse(customFrameInput);
      clientEdgeEngine.sendCppRawMessage(JSON.stringify(parsed));
    } catch {
      // Si no es JSON válido, enviar como string raw
      clientEdgeEngine.sendCppRawMessage(customFrameInput);
    }
  };

  const handleQuickSend = (payloadObj: object) => {
    const jsonStr = JSON.stringify(payloadObj);
    setCustomFrameInput(jsonStr);
    clientEdgeEngine.sendCppRawMessage(jsonStr);
  };

  const toggleExpand = (id: string) => {
    setExpandedLogIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // =========================================================================
  // COPIAR LOG DE ERRORES AL PORTAPAPELES
  // =========================================================================
  const copyErrorLogsToClipboard = () => {
    const errorLogs = logs.filter((l) => l.isError || l.direction === "ERR");
    
    const timeString = new Date().toISOString();
    let report = `=================================================================\n`;
    report += `DIAGNOSTICO DE ERRORES Y FLUJO RAW WEBSOCKET - TERMUX C++ ENGINE\n`;
    report += `Fecha/Hora: ${timeString}\n`;
    report += `URL WebSocket: ${telemetry.url}\n`;
    report += `Estado de Conexión: ${telemetry.status.toUpperCase()}\n`;
    report += `Conectado: ${telemetry.connected ? "SÍ" : "NO"}\n`;
    report += `Latencia Ping: ${telemetry.lastPingLatencyMs} ms\n`;
    report += `Intentos de Reconexión: ${telemetry.reconnectAttempts}\n`;
    report += `Total de Errores Capturados: ${errorLogs.length}\n`;
    report += `=================================================================\n\n`;

    if (errorLogs.length === 0) {
      report += `[SIN ERRORES] No se registraron eventos de error explícitos en el buffer de la sesión actual.\n`;
      report += `Últimos 10 eventos generales capturados:\n\n`;
      logs.slice(-10).forEach((l) => {
        const dateStr = new Date(l.timestamp).toLocaleTimeString();
        report += `[${dateStr}] [${l.direction}] ${l.raw}\n`;
      });
    } else {
      report += `--- DETALLE DE EVENTOS DE ERROR (RAW) ---\n\n`;
      errorLogs.forEach((l, idx) => {
        const dateStr = new Date(l.timestamp).toLocaleTimeString();
        report += `#${idx + 1} [${dateStr}] [${l.direction}] RAW PAYLOAD:\n`;
        report += `${l.raw}\n`;
        if (l.parsed) {
          report += `PARSED OBJECT:\n${JSON.stringify(l.parsed, null, 2)}\n`;
        }
        report += `-----------------------------------------------------------------\n`;
      });
    }

    report += `\nINSTRUCCIONES DE RESOLUCIÓN DE PROBLEMAS EN TERMUX:\n`;
    report += `1. Verifica que el ejecutable C++ esté corriendo en Termux: ./agile_termux_node\n`;
    report += `2. Confirma que la interfaz escuche en 127.0.0.1 puerto 8080 (WebSocket path /ws).\n`;
    report += `3. Si usas Android 10+, desactiva el ahorro de batería agresivo para Termux.\n`;

    navigator.clipboard.writeText(report);
    setCopiedType("error");
    setTimeout(() => setCopiedType(null), 2500);
  };

  // =========================================================================
  // COPIAR TODO EL LOG RAW AL PORTAPAPELES
  // =========================================================================
  const copyAllLogsToClipboard = () => {
    let report = `=== TRAZAS RAW WEBSOCKET DEPURADOR (127.0.0.1:8080) ===\n`;
    report += `Total Tramas: ${logs.length} | Estado: ${telemetry.status}\n\n`;

    logs.forEach((l) => {
      const dateStr = new Date(l.timestamp).toLocaleTimeString();
      report += `[${dateStr}] [${l.direction}] ${l.raw}\n`;
    });

    navigator.clipboard.writeText(report);
    setCopiedType("all");
    setTimeout(() => setCopiedType(null), 2500);
  };

  const copySingleLog = (rawText: string, logId: string) => {
    navigator.clipboard.writeText(rawText);
    setCopiedType(logId);
    setTimeout(() => setCopiedType(null), 1500);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3 sm:p-6 animate-fade-in font-mono">
      <div className="relative w-full max-w-5xl max-h-[92vh] bg-slate-900 border border-emerald-500/40 rounded-2xl shadow-2xl shadow-emerald-950/50 flex flex-col overflow-hidden">
        
        {/* HEADER MODAL */}
        <div className="px-5 py-4 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  DEPURADOR DE TRAZAS RAW WEBSOCKET
                </h3>
                
                {/* Connection Status Badge */}
                <div className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1.5 ${
                  telemetry.connected
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    : telemetry.status === "connecting" || telemetry.status === "reconnecting"
                    ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                    : "bg-rose-500/20 text-rose-300 border-rose-500/40"
                }`}>
                  <span className="relative flex h-2 w-2">
                    {telemetry.connected && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />}
                    <span className={`relative inline-flex rounded-full h-2 w-2 ${
                      telemetry.connected ? "bg-emerald-400" : telemetry.status === "reconnecting" ? "bg-amber-400" : "bg-rose-500"
                    }`} />
                  </span>
                  <span>{telemetry.connected ? "CONECTADO" : telemetry.status.toUpperCase()}</span>
                  {telemetry.connected && (
                    <span className="text-[9px] text-emerald-400/80 font-normal">({telemetry.lastPingLatencyMs}ms)</span>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Flujo sin procesar en tiempo real desde el motor Termux C++ (<span className="text-emerald-400">{telemetry.url}</span>)
              </p>
            </div>
          </div>

          {/* Action buttons top right */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleReconnect}
              title="Reconectar / Ping"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Reconectar</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* TOOLBAR CONTROLS & COPY BUTTONS */}
        <div className="p-4 bg-slate-900/90 border-b border-slate-800 flex flex-col gap-3 shrink-0">
          
          {/* Top Row: Filter Tabs & Copy Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            
            {/* Filter Direction Tabs */}
            <div className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800 text-xs">
              <button
                onClick={() => setFilterDirection("ALL")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  filterDirection === "ALL" ? "bg-slate-800 text-slate-100 shadow-sm" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                TODOS ({logs.length})
              </button>
              <button
                onClick={() => setFilterDirection("IN")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                  filterDirection === "IN" ? "bg-emerald-950 text-emerald-300 border border-emerald-500/30" : "text-slate-400 hover:text-emerald-300"
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span>IN ({countIn})</span>
              </button>
              <button
                onClick={() => setFilterDirection("OUT")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                  filterDirection === "OUT" ? "bg-sky-950 text-sky-300 border border-sky-500/30" : "text-slate-400 hover:text-sky-300"
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                <span>OUT ({countOut})</span>
              </button>
              <button
                onClick={() => setFilterDirection("ERR")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                  filterDirection === "ERR" ? "bg-rose-950 text-rose-300 border border-rose-500/30" : "text-slate-400 hover:text-rose-300"
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                <span>ERRORES ({countErr})</span>
              </button>
              <button
                onClick={() => setFilterDirection("SYS")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                  filterDirection === "SYS" ? "bg-purple-950 text-purple-300 border border-purple-500/30" : "text-slate-400 hover:text-purple-300"
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                <span>SYS ({countSys})</span>
              </button>
            </div>

            {/* Prominent Action Buttons: COPY ERROR LOG & COPY ALL */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* Copiar Log de Errores al Portapapeles */}
              <button
                onClick={copyErrorLogsToClipboard}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-md ${
                  copiedType === "error"
                    ? "bg-emerald-500 text-slate-950 shadow-emerald-500/30"
                    : countErr > 0
                    ? "bg-rose-600 hover:bg-rose-500 text-white shadow-rose-900/40 animate-pulse"
                    : "bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40"
                }`}
              >
                {copiedType === "error" ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>¡Log de Errores Copiado!</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4" />
                    <span>Copiar Log de Errores</span>
                    {countErr > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-slate-950 text-rose-300 text-[10px] font-black">
                        {countErr}
                      </span>
                    )}
                  </>
                )}
              </button>

              {/* Copiar Todo el Log Raw */}
              <button
                onClick={copyAllLogsToClipboard}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {copiedType === "all" ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">¡Todo Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                    <span>Copiar Log Raw</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Bottom Row: Search, AutoScroll, Clear */}
          <div className="flex items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar palabra clave, acción o error en trama raw..."
                className="w-full bg-slate-950/80 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500/60"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="absolute right-2.5 top-2 text-slate-500 hover:text-slate-300 text-xs"
                >
                  ×
                </button>
              )}
            </div>

            {/* Controls Right */}
            <div className="flex items-center gap-2 shrink-0">
              {/* AutoScroll Toggle */}
              <button
                onClick={() => setAutoScroll(!autoScroll)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-mono transition-colors flex items-center gap-1.5 border ${
                  autoScroll
                    ? "bg-emerald-950/60 border-emerald-500/40 text-emerald-300"
                    : "bg-slate-800 border-slate-700 text-slate-400"
                }`}
                title={autoScroll ? "Desplazamiento automático activo" : "Desplazamiento automático pausado"}
              >
                {autoScroll ? <Play className="w-3 h-3 fill-emerald-400" /> : <Pause className="w-3 h-3" />}
                <span className="hidden sm:inline">{autoScroll ? "Auto-scroll" : "Pausado"}</span>
              </button>

              {/* Clear Logs */}
              <button
                onClick={handleClearLogs}
                title="Limpiar log de la consola"
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-rose-400 border border-slate-700 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* LOG STREAM CONSOLE VIEW */}
        <div
          ref={containerRef}
          className="flex-1 bg-slate-950 p-4 overflow-y-auto space-y-2 font-mono text-xs select-text scrollbar-thin scrollbar-thumb-slate-800"
        >
          {filteredLogs.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-slate-500 space-y-3">
              <Code className="w-10 h-10 text-slate-700" />
              <div className="text-center">
                <p className="text-sm font-bold text-slate-400">Sin tramas registradas</p>
                <p className="text-xs text-slate-600 mt-1">
                  {searchTerm
                    ? `No se encontraron tramas con el filtro "${searchTerm}"`
                    : "Envía una solicitud desde el chat o realiza un Ping para ver los datos raw."}
                </p>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button
                  onClick={() => handleQuickSend({ action: "ping" })}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Enviar Ping de Prueba</span>
                </button>
                <button
                  onClick={() => handleQuickSend({ action: "vitals" })}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs transition-colors cursor-pointer"
                >
                  <span>Pedir Signos Vitales</span>
                </button>
              </div>
            </div>
          ) : (
            filteredLogs.map((log) => {
              const isExpanded = expandedLogIds.has(log.id);
              const dateStr = new Date(log.timestamp).toLocaleTimeString() + "." + String(log.timestamp % 1000).padStart(3, "0");

              let badgeBg = "bg-slate-800 text-slate-300 border-slate-700";
              if (log.direction === "IN") badgeBg = "bg-emerald-950/80 text-emerald-300 border-emerald-500/40";
              if (log.direction === "OUT") badgeBg = "bg-sky-950/80 text-sky-300 border-sky-500/40";
              if (log.direction === "SYS") badgeBg = "bg-purple-950/80 text-purple-300 border-purple-500/40";
              if (log.isError || log.direction === "ERR") badgeBg = "bg-rose-950/90 text-rose-300 border-rose-500/50 shadow-sm shadow-rose-950/50";

              return (
                <div
                  key={log.id}
                  className={`p-2.5 rounded-xl border transition-all ${
                    log.isError
                      ? "bg-rose-950/30 border-rose-500/40 hover:border-rose-500/60"
                      : "bg-slate-900/60 border-slate-800/80 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Direction Badge */}
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${badgeBg}`}>
                        {log.direction}
                      </span>

                      {/* Timestamp */}
                      <span className="text-[11px] text-slate-500">{dateStr}</span>

                      {/* Summary / Action if JSON */}
                      {log.parsed && log.parsed.action && (
                        <span className="text-[11px] font-bold text-amber-400">
                          action: {log.parsed.action}
                        </span>
                      )}
                      {log.parsed && log.parsed.type && (
                        <span className="text-[11px] font-bold text-sky-400">
                          type: {log.parsed.type}
                        </span>
                      )}
                      {log.parsed && log.parsed.requestId && (
                        <span className="text-[10px] text-slate-500 font-mono">
                          id: {log.parsed.requestId}
                        </span>
                      )}
                    </div>

                    {/* Copy single entry & toggle JSON view */}
                    <div className="flex items-center gap-1 shrink-0">
                      {log.parsed && (
                        <button
                          onClick={() => toggleExpand(log.id)}
                          className="p-1 rounded text-slate-400 hover:text-slate-200 transition-colors"
                          title={isExpanded ? "Colapsar JSON" : "Expandir JSON formateado"}
                        >
                          {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        </button>
                      )}
                      <button
                        onClick={() => copySingleLog(log.raw, log.id)}
                        className="p-1 rounded text-slate-500 hover:text-emerald-400 transition-colors"
                        title="Copiar payload de esta trama"
                      >
                        {copiedType === log.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Body Raw Content */}
                  <div className="mt-1.5 text-slate-200 break-all leading-relaxed">
                    {isExpanded && log.parsed ? (
                      <pre className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-emerald-300 overflow-x-auto">
                        {JSON.stringify(log.parsed, null, 2)}
                      </pre>
                    ) : (
                      <div className="text-[11px] text-slate-300 line-clamp-3">
                        {log.raw}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={logEndRef} />
        </div>

        {/* QUICK TEST FRAME TRANSMITTER FOOTER */}
        <div className="p-3 bg-slate-950 border-t border-slate-800 shrink-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400 font-bold flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Transmisor Manual de Tramas Raw C++:</span>
            </span>

            {/* Preset quick buttons */}
            <div className="flex items-center gap-1.5 overflow-x-auto text-[10px]">
              <button
                onClick={() => handleQuickSend({ action: "ping" })}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-mono transition-colors"
              >
                ping
              </button>
              <button
                onClick={() => handleQuickSend({ action: "vitals" })}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-mono transition-colors"
              >
                vitals
              </button>
              <button
                onClick={() => handleQuickSend({ action: "snn_state" })}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-mono transition-colors"
              >
                snn_state
              </button>
            </div>
          </div>

          <form onSubmit={handleSendCustomFrame} className="flex items-center gap-2">
            <input
              type="text"
              value={customFrameInput}
              onChange={(e) => setCustomFrameInput(e.target.value)}
              placeholder='Ej: {"action":"think","query":"test"}'
              className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-emerald-400 font-mono focus:outline-none focus:border-emerald-500/60"
            />
            <button
              type="submit"
              disabled={!telemetry.connected}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                telemetry.connected
                  ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/20"
                  : "bg-slate-800 text-slate-500 cursor-not-allowed"
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar</span>
            </button>
          </form>
        </div>

      </div>
    </div>
  );
};
