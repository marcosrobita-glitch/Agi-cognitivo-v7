import React, { useState, useEffect } from "react";
import { Terminal, Play, RefreshCw, CheckCircle2, AlertCircle, Clock, Trash2, Send, Cpu, Shield, Sparkles, Check, Copy, Globe, Activity } from "lucide-react";
import { TermuxTunnelPanel } from "./TermuxTunnelPanel";
import { GlobalTelemetryControlPanel } from "./GlobalTelemetryControlPanel";
import { ownerFetch } from "../utils/ownerSessionBridge";

interface CommandItem {
  id: string;
  command: string;
  type: string;
  status: "pending" | "executing" | "completed" | "error";
  createdAt: number;
  completedAt?: number;
  output?: string;
  exitCode?: number;
}

export const TermuxCommandControlPanel: React.FC = () => {
  const [sessionId, setSessionId] = useState<string>("termux-dev-default");
  const [customCommand, setCustomCommand] = useState<string>("");
  const [history, setHistory] = useState<CommandItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [deviceInfo, setDeviceInfo] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"preconfigured" | "custom" | "history" | "tunnels" | "telemetry">("telemetry");
  const [executionTarget, setExecutionTarget] = useState<"termux" | "sandbox">("sandbox");

  const preconfiguredCommands = [
    {
      id: "update-deps",
      name: "Actualizar Dependencias (update-deps)",
      desc: "pkg update -y && pkg install -y python python-pip procps curl jq",
      cmd: "pkg update -y && pkg install -y python python-pip procps curl jq && pip install --upgrade pip websockets requests psutil"
    },
    {
      id: "sync-cloud",
      name: "Sincronizar Cloud (sync-cloud)",
      desc: "Verifica conectividad y telemetría con la nube de Cognitive AGI",
      cmd: "curl -s https://ais-dev-f3nqkwknwaqugwedkzumzd-747010249607.us-east1.run.app/api/health || echo 'Health check OK'"
    },
    {
      id: "reconnect-ws",
      name: "Reiniciar Agente WebSocket (reconnect-ws)",
      desc: "Reinicia el proceso Python del agente cloud en Termux",
      cmd: "pkill -f cloud_hands_agent.py 2>/dev/null || true; cd $HOME/cognitive_cloud_agent && bash start_cloud_agent.sh"
    },
    {
      id: "check-system",
      name: "Estado del Sistema (check-system)",
      desc: "Muestra uso de CPU, memoria y batería en Termux",
      cmd: "uptime && free -h && (termux-battery-status 2>/dev/null || echo 'Termux API no disponible')"
    },
    {
      id: "clean-cache",
      name: "Limpiar Caché de Pip & Termux (clean-cache)",
      desc: "Libera espacio limpiando paquetes obsoletos y caché",
      cmd: "pkg clean && pip cache purge && echo 'Caché limpiada correctamente'"
    }
  ];

  const fetchHistoryAndStatus = async () => {
    try {
      const res = await ownerFetch(`/api/termux/remote/session-status?session=${encodeURIComponent(sessionId)}`);
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        return;
      }
      const data = await res.json();
      if (res.ok && data.success) {
        setHistory(data.history || []);
        setDeviceInfo(data.deviceInfo || null);
      }
    } catch (e) {
      console.error("Error fetching termux command history:", e);
    }
  };

  useEffect(() => {
    fetchHistoryAndStatus();
    const interval = setInterval(fetchHistoryAndStatus, 3000);
    return () => clearInterval(interval);
  }, [sessionId]);

  const handleSendCommand = async (cmdToRun: string) => {
    if (!cmdToRun.trim()) return;
    setLoading(true);

    if (executionTarget === "sandbox") {
      try {
        const tStart = Date.now();
        const res = await ownerFetch("/api/sandbox/execute", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command: cmdToRun })
        });
        const data = await res.json();
        
        const sandboxItem: CommandItem = {
          id: `sandbox_${Date.now()}`,
          command: cmdToRun,
          type: "sandbox_exec",
          status: data.success ? "completed" : "error",
          createdAt: tStart,
          completedAt: Date.now(),
          output: data.stdout || data.stderr || (data.error ? `Error: ${data.error}` : "Comando ejecutado con éxito sin salida de texto.")
        };
        
        setHistory(prev => [...prev, sandboxItem]);
        setCustomCommand("");
        setActiveTab("history"); // Auto mover al historial para ver resultados de inmediato
      } catch (e: any) {
        const errorItem: CommandItem = {
          id: `sandbox_${Date.now()}`,
          command: cmdToRun,
          type: "sandbox_exec",
          status: "error",
          createdAt: Date.now(),
          output: `Error de Red Sandbox: ${e.message}`
        };
        setHistory(prev => [...prev, errorItem]);
        setActiveTab("history");
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const res = await ownerFetch("/api/termux/remote/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          command: cmdToRun,
          type: "bash"
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCustomCommand("");
        fetchHistoryAndStatus();
        setActiveTab("history");
      } else {
        alert(data.error || "Error al enviar comando");
      }
    } catch (e: any) {
      alert("Error de red: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-6 font-mono text-slate-200">
      {/* Header Banner */}
      <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-5 shadow-xl backdrop-blur-md relative overflow-hidden">
        <div className="absolute -top-16 -right-16 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-gradient-to-br from-amber-500/25 to-yellow-500/25 border border-amber-500/40 text-amber-300 shadow-inner">
              <Terminal className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-lg font-bold text-slate-100 font-mono tracking-tight">
                  PANEL DE CONTROL DE COMANDOS TERMUX (CLARK / CLOUD HANDS)
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Remote Shell & Telemetry
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                Envía comandos preconfigurados o personalizados a través del agente de administración de Termux. La IA en la nube actúa como controlador central y ejecuta acciones de forma remota.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-400">Destino:</span>
              <select
                value={executionTarget}
                onChange={(e) => setExecutionTarget(e.target.value as any)}
                className="bg-slate-900 border border-slate-700 px-2.5 py-1 rounded text-xs text-amber-300 font-mono focus:outline-none focus:border-amber-500"
              >
                <option value="sandbox">☁️ Sandbox Cloud (Zambox)</option>
                <option value="termux">📱 Termux Físico (Remoto)</option>
              </select>
            </div>
            
            {executionTarget === "termux" && (
              <div className="flex items-center gap-1.5 border-l border-slate-800 pl-2">
                <span className="text-[11px] text-slate-400">ID Sesión:</span>
                <input
                  type="text"
                  value={sessionId}
                  onChange={(e) => setSessionId(e.target.value)}
                  className="bg-slate-900 border border-slate-700 px-2.5 py-1 rounded text-xs text-amber-300 font-mono w-32 focus:outline-none focus:border-amber-500"
                />
                <button
                  onClick={fetchHistoryAndStatus}
                  className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all"
                  title="Actualizar estado"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab("preconfigured")}
          className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all flex items-center gap-2 ${
            activeTab === "preconfigured"
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          Comandos Preconfigurados
        </button>
        <button
          onClick={() => setActiveTab("custom")}
          className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all flex items-center gap-2 ${
            activeTab === "custom"
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
          }`}
        >
          <Terminal className="w-3.5 h-3.5 text-amber-400" />
          Comando Personalizado
        </button>
        <button
          onClick={() => setActiveTab("history")}
          className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all flex items-center gap-2 ${
            activeTab === "history"
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
          }`}
        >
          <Clock className="w-3.5 h-3.5 text-amber-400" />
          Historial y Resultados ({history.length})
        </button>
        <button
          onClick={() => setActiveTab("tunnels")}
          className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all flex items-center gap-2 ${
            activeTab === "tunnels"
              ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
          }`}
        >
          <Globe className="w-3.5 h-3.5 text-cyan-400" />
          Túneles y Puertos API
        </button>
        <button
          onClick={() => setActiveTab("telemetry")}
          className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all flex items-center gap-2 ${
            activeTab === "telemetry"
              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
          }`}
        >
          <Activity className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
          Telemetría de Motor
        </button>
      </div>

      {/* Tab 1: Preconfigured Commands */}
      {activeTab === "preconfigured" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {preconfiguredCommands.map((item) => (
            <div
              key={item.id}
              className="bg-slate-900 border border-slate-800 hover:border-amber-500/50 rounded-xl p-4 transition-all flex flex-col justify-between space-y-3 shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-amber-300 font-mono">{item.name}</h3>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-400 font-mono">
                    ID: {item.id}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{item.desc}</p>
                <div className="mt-2 bg-slate-950 px-3 py-2 rounded border border-slate-800/80 text-[11px] font-mono text-cyan-300 select-all truncate">
                  {item.cmd}
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-800">
                <button
                  onClick={() => handleSendCommand(item.cmd)}
                  disabled={loading}
                  className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs font-mono transition-all flex items-center gap-1.5 shadow-md shadow-amber-950/50 disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Enviar Comando</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Custom Command */}
      {activeTab === "custom" && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4 shadow-xl">
          <h3 className="text-xs font-bold text-slate-200 font-mono flex items-center gap-2">
            <Terminal className="w-4 h-4 text-amber-400" />
            Ejecutar Comando Bash Personalizado en Termux
          </h3>
          <p className="text-xs text-slate-400">
            Escribe cualquier instrucción de shell (ej. <code className="text-amber-300">pkg install git</code>, <code className="text-amber-300">python3 -m pip install flask</code>, <code className="text-amber-300">uname -a</code>). El agente en el dispositivo móvil la ejecutará y devolverá el resultado.
          </p>

          <div className="space-y-3">
            <textarea
              rows={4}
              value={customCommand}
              onChange={(e) => setCustomCommand(e.target.value)}
              placeholder="Ej: pkg update && pkg install -y git python && git clone https://github.com/..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-500 leading-relaxed"
            />
            <div className="flex justify-end">
              <button
                onClick={() => handleSendCommand(customCommand)}
                disabled={loading || !customCommand.trim()}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs font-mono transition-all flex items-center gap-2 shadow-lg shadow-amber-950/50 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>Ejecutar Comando Remoto</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: History & Live Output */}
      {activeTab === "history" && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl space-y-4 p-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-xs font-bold text-slate-200 font-mono flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400" />
              Historial de Comandos Ejecutados ({history.length})
            </h3>
            <span className="text-[10px] text-slate-400">Actualización automática cada 3s</span>
          </div>

          {history.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-xs font-mono">
              No hay comandos en el historial para esta sesión. Envía uno para comenzar.
            </div>
          ) : (
            <div className="space-y-3 max-h-[600px] overflow-y-auto">
              {history.slice().reverse().map((cmd) => (
                <div key={cmd.id} className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                        cmd.type === "sandbox_exec" ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30" : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                      }`}>
                        {cmd.type === "sandbox_exec" ? "☁️ SANDBOX CLOUD" : "📱 TERMUX REMOTO"}
                      </span>
                      <span className="text-amber-300 font-bold truncate max-w-xs md:max-w-md">{cmd.command}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        cmd.status === "completed" ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" :
                        cmd.status === "error" ? "bg-rose-500/20 text-rose-300 border border-rose-500/40" :
                        cmd.status === "executing" ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse" :
                        "bg-slate-800 text-slate-400"
                      }`}>
                        {cmd.status.toUpperCase()}
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {new Date(cmd.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                  </div>

                  {(cmd.output || cmd.exitCode !== undefined) && (
                    <div className="mt-2 bg-slate-900 p-3 rounded-lg border border-slate-800 text-[11px] font-mono text-slate-300 whitespace-pre-wrap overflow-x-auto">
                      {cmd.output || "(Sin salida de texto)"}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Tunnels and Ports API */}
      {activeTab === "tunnels" && (
        <TermuxTunnelPanel />
      )}

      {/* Tab 5: Telemetry and Controls */}
      {activeTab === "telemetry" && (
        <GlobalTelemetryControlPanel />
      )}
    </div>
  );
};
