import React, { useState, useEffect } from "react";
import { Link2, Copy, Check, Download, AlertCircle, CheckCircle2, ShieldAlert, Wifi, Globe, Terminal, RefreshCw, Radio } from "lucide-react";
import { ownerFetch } from "../utils/ownerSessionBridge";

interface TunnelStatus {
  success: boolean;
  sessionId: string;
  sshTunnelUrl: string | null;
  sshWebUrl: string | null;
  lastSeen: number;
}

export const TermuxTunnelPanel: React.FC = () => {
  const [sessionId, setSessionId] = useState<string>("termux-dev-default");
  const [status, setStatus] = useState<TunnelStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const fetchTunnelStatus = async () => {
    try {
      const res = await ownerFetch(`/api/termux/remote/session-status?sessionId=${encodeURIComponent(sessionId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setStatus(data);
        }
      }
    } catch (e) {
      console.error("Error consultando estado del túnel:", e);
    }
  };

  useEffect(() => {
    fetchTunnelStatus();
    const interval = setInterval(fetchTunnelStatus, 3000);
    return () => clearInterval(interval);
  }, [sessionId]);

  const handleDownloadScript = () => {
    if (typeof window === "undefined") return;
    const link = document.createElement("a");
    link.href = `/api/termux/tunnel-script?session=${encodeURIComponent(sessionId)}`;
    link.download = `start_termux_tunnels.sh`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadAdvancedScript = () => {
    if (typeof window === "undefined") return;
    const link = document.createElement("a");
    link.href = `/api/termux/advanced-tunnel-script?session=${encodeURIComponent(sessionId)}`;
    link.download = `start_advanced_termux_tunnels.sh`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyCommand = (command: string, label: string) => {
    navigator.clipboard.writeText(command);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const oneClickCommand = `curl -sL "https://${window.location.host}/api/termux/tunnel-script?session=${sessionId}" | bash`;
  const advancedOneClickCommand = `curl -sL "https://${window.location.host}/api/termux/advanced-tunnel-script?session=${sessionId}" | bash`;

  const isOnline = status && Date.now() - status.lastSeen < 15000;

  return (
    <div id="termux-tunnel-panel" className="max-w-6xl mx-auto p-4 space-y-6 font-mono text-slate-200">
      {/* Banner de Cabecera */}
      <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl p-5 shadow-xl backdrop-blur-md relative overflow-hidden">
        <div className="absolute -top-16 -right-16 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-500/25 to-blue-500/25 border border-cyan-500/40 text-cyan-300 shadow-inner">
              <Globe className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-lg font-bold text-slate-100 font-mono tracking-tight">
                  SISTEMA DE AUTO-TUNNELING & VISUALIZACIÓN API
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  Zero Config Tunneling
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                Expón la API e inferencia del Motor C++ y Ollama ejecutándose de forma soberana en tu Termux local hacia la nube. Sincroniza dinámicamente las rutas HTTPS y WSS seguras con un solo clic.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
            <span className="text-[11px] text-slate-400">ID de Sesión:</span>
            <input
              type="text"
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
              className="bg-slate-900 border border-slate-700 px-2.5 py-1 rounded text-xs text-cyan-300 font-mono w-40 focus:outline-none focus:border-cyan-500"
            />
            <button
              onClick={fetchTunnelStatus}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all"
              title="Actualizar estado"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Grid de Estado y Acceso de Túneles */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Card 1: Estado del Túnel */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between shadow-lg relative overflow-hidden">
          <div>
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <span className="text-xs font-bold text-slate-300 tracking-wider">CANAL TELEMÉTRICO</span>
              <div className="flex items-center gap-1.5">
                {isOnline ? (
                  <span className="flex h-2.5 w-2.5 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                  </span>
                ) : (
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
                )}
                <span className={`text-[10px] font-bold ${isOnline ? "text-emerald-400" : "text-slate-400"}`}>
                  {isOnline ? "CONECTADO EN CALIENTE" : "SIN CONEXIÓN ACTIVA"}
                </span>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex justify-between items-center bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                <span className="text-xs text-slate-400">Última Sincronización:</span>
                <span className="text-xs text-slate-200">
                  {status && status.lastSeen > 0 ? new Date(status.lastSeen).toLocaleTimeString() : "Nunca"}
                </span>
              </div>

              <div className="flex justify-between items-center bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                <span className="text-xs text-slate-400">Canal de WebSocket:</span>
                <span className="text-xs text-cyan-400 font-bold">{isOnline ? "ACTIVO" : "STANDBY"}</span>
              </div>

              <div className="text-[11px] text-slate-400 leading-relaxed bg-slate-950/60 p-3 rounded-xl border border-slate-800/40">
                El motor C++ en Termux utiliza el script de auto-tunneling para conectarse a Serveo/Pinggy y publicar las direcciones dinámicamente en este panel de control.
              </div>
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-800/80 flex flex-col gap-2.5">
            <button
              onClick={handleDownloadScript}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs font-mono transition-all flex items-center justify-center gap-1.5 border border-slate-700"
            >
              <Download className="w-3.5 h-3.5 text-cyan-400" />
              Descargar Túnel SSH Básico
            </button>
            <button
              onClick={handleDownloadAdvancedScript}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-slate-950 font-bold text-xs font-mono transition-all flex items-center justify-center gap-1.5 shadow-md shadow-cyan-950/50"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar Túnel Alta Disp. (CF)
            </button>
          </div>
        </div>

        {/* Card 2: Endpoints Detectados en Vivo */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 md:col-span-2 flex flex-col justify-between shadow-lg">
          <div>
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <span className="text-xs font-bold text-slate-300 tracking-wider">ENDPOINTS DEL TÚNEL PUBLICO DISPONIBLES</span>
              <span className="text-[10px] text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded">
                HTTPS & WSS Encriptado
              </span>
            </div>

            <div className="space-y-4">
              {/* Endpoint Web UI */}
              <div className="space-y-1.5">
                <span className="text-xs text-slate-400">URL Pública Web UI (Express API / Frontend):</span>
                <div className="flex items-center gap-2 bg-slate-950 px-3 py-2.5 rounded-xl border border-slate-800">
                  <Globe className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                  <input
                    type="text"
                    readOnly
                    value={status?.sshTunnelUrl || "Túnel inactivo. Genera o arranca el túnel en Termux."}
                    className="bg-transparent text-xs text-slate-200 focus:outline-none w-full font-mono"
                  />
                  {status?.sshTunnelUrl && (
                    <div className="flex items-center gap-1.5">
                      <a
                        href={status.sshTunnelUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-cyan-400 transition-all"
                        title="Abrir en pestaña nueva"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                      </a>
                      <button
                        onClick={() => handleCopyCommand(status.sshTunnelUrl || "", "ui")}
                        className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all"
                      >
                        {copiedText === "ui" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Endpoint WebSocket C++ */}
              <div className="space-y-1.5">
                <span className="text-xs text-slate-400">URL Pública WebSocket (Motor C++):</span>
                <div className="flex items-center gap-2 bg-slate-950 px-3 py-2.5 rounded-xl border border-slate-800">
                  <Radio className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                  <input
                    type="text"
                    readOnly
                    value={status?.sshWebUrl || "Túnel inactivo. Genera o arranca el túnel en Termux."}
                    className="bg-transparent text-xs text-slate-200 focus:outline-none w-full font-mono"
                  />
                  {status?.sshWebUrl && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleCopyCommand(status.sshWebUrl || "", "ws")}
                        className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all"
                      >
                        {copiedText === "ws" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-800/80">
            <span className="text-[11px] text-slate-400">
              💡 **Acceso Seguro**: Los túneles utilizan claves SSH temporales y seguras. Toda la inferencia del motor C++ fluye de manera exclusiva a través del canal de WebSocket cifrado, aislando los servicios locales de cualquier intrusión externa.
            </span>
          </div>
        </div>
      </div>

      {/* Panel de comando rápido en un click */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-6">
        <div className="flex items-center gap-2.5">
          <Terminal className="w-5 h-5 text-cyan-400" />
          <h3 className="text-xs font-bold text-slate-200 tracking-wider">EJECUTAR EN UN UNICO COMANDO EN TERMUX</h3>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Opción 1: SSH Liviano */}
          <div className="space-y-2.5 bg-slate-950/60 p-4 rounded-xl border border-slate-800/60 flex flex-col justify-between">
            <div className="space-y-1">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                Opción A: Túnel SSH Liviano (Sin dependencias)
              </span>
              <p className="text-[10px] text-slate-400">
                Usa SSH reverso con Serveo/Pinggy. Ideal para conexiones rápidas sin instalar software adicional.
              </p>
            </div>
            <div className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-lg border border-slate-800 mt-2">
              <code className="text-[10px] text-cyan-300 whitespace-nowrap select-all flex-1 overflow-hidden truncate">{oneClickCommand}</code>
              <button
                onClick={() => handleCopyCommand(oneClickCommand, "oneclick")}
                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all flex-shrink-0"
                title="Copiar comando"
              >
                {copiedText === "oneclick" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Opción 2: Cloudflare Alta Disponibilidad */}
          <div className="space-y-2.5 bg-slate-950/60 p-4 rounded-xl border border-emerald-500/20 flex flex-col justify-between">
            <div className="space-y-1">
              <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                Opción B: Túnel Alta Disponibilidad (Cloudflared Daemon)
              </span>
              <p className="text-[10px] text-slate-400">
                Lógica autorecuperable en bucle daemon con reconexión infinita, verificación de salud y re-sincronización en caliente.
              </p>
            </div>
            <div className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-lg border border-emerald-500/30 mt-2">
              <code className="text-[10px] text-emerald-300 whitespace-nowrap select-all flex-1 overflow-hidden truncate">{advancedOneClickCommand}</code>
              <button
                onClick={() => handleCopyCommand(advancedOneClickCommand, "advoneclick")}
                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all flex-shrink-0"
                title="Copiar comando"
              >
                {copiedText === "advoneclick" ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};
