import React, { useState, useEffect, useRef } from "react";
import {
  Terminal,
  Copy,
  Check,
  Play,
  RotateCw,
  Square,
  Activity,
  Code2,
  Send,
  Trash2,
  Wifi,
  WifiOff,
  Radio,
  ExternalLink,
  Smartphone,
  Cpu,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Layers,
  FileCode,
  Download
} from "lucide-react";
import { COGNITIVE_ENGINE_CPP_SOURCE } from "../utils/termuxEngineSource";
import { safeStorage } from "../utils/safeStorage";
import { ownerFetch } from "../utils/ownerSessionBridge";

interface RemoteCommandHistoryItem {
  id: string;
  command: string;
  type: string;
  status: "pending" | "executing" | "completed" | "error";
  output?: string;
  exitCode?: number;
  createdAt: number;
  completedAt?: number;
}

interface TermuxSessionStatus {
  success: boolean;
  sessionId: string;
  isOnline: boolean;
  lastSeen: number;
  deviceInfo?: {
    hostname?: string;
    arch?: string;
    kernel?: string;
    uptime?: string;
  };
  sshTunnelUrl?: string;
  sshWebUrl?: string;
  pendingCount: number;
  history: RemoteCommandHistoryItem[];
}

export const TermuxRemoteConsole: React.FC = () => {
  // Session ID persistente en localStorage
  const [sessionId, setSessionId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = safeStorage.getItem("termux_remote_session_id");
      if (saved) return saved;
      const gen = "dev-" + Math.random().toString(36).substring(2, 8);
      safeStorage.setItem("termux_remote_session_id", gen);
      return gen;
    }
    return "dev-local";
  });

  const [sessionStatus, setSessionStatus] = useState<TermuxSessionStatus | null>(null);
  const [inputCommand, setInputCommand] = useState<string>("");
  const [isSending, setIsSending] = useState<boolean>(false);
  const [copiedAgentCmd, setCopiedAgentCmd] = useState<boolean>(false);
  const [copiedSshCmd, setCopiedSshCmd] = useState<boolean>(false);
  const [activeConsoleTab, setActiveConsoleTab] = useState<"terminal" | "deploy-code" | "ssh-tunnel">("terminal");

  // Editor de código C++ para despliegue
  const [customCppCode, setCustomCppCode] = useState<string>(COGNITIVE_ENGINE_CPP_SOURCE);
  const [isDeployingCode, setIsDeployingCode] = useState<boolean>(false);

  const logsEndRef = useRef<HTMLDivElement>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  // Comando de activación en Termux
  const agentOneLiner = `bash -c "$(curl -fsSL '${origin}/api/termux/remote/agent-script?session=${encodeURIComponent(sessionId)}')"`

  // Polling de estado de sesión
  const fetchSessionStatus = async () => {
    try {
      const res = await ownerFetch(`/api/termux/remote/session-status?session=${encodeURIComponent(sessionId)}`);
      if (res.ok) {
        const data: TermuxSessionStatus = await res.json();
        setSessionStatus(data);
      }
    } catch (err) {
      console.warn("Error consultando estado de sesión remota:", err);
    }
  };

  useEffect(() => {
    fetchSessionStatus();
    const interval = setInterval(fetchSessionStatus, 2500);
    return () => clearInterval(interval);
  }, [sessionId]);

  // Auto-scroll del historial al recibir comandos
  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [sessionStatus?.history]);

  // Enviar comando bash genérico
  const handleSendCommand = async (cmdText: string, type: string = "bash") => {
    if (!cmdText.trim() || isSending) return;
    setIsSending(true);
    try {
      await ownerFetch("/api/termux/remote/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          command: cmdText,
          type
        })
      });
      setInputCommand("");
      fetchSessionStatus();
    } catch (err) {
      console.error("Error enviando comando a Termux:", err);
    } finally {
      setIsSending(false);
    }
  };

  // Desplegar código C++
  const handleDeployCode = async () => {
    if (!customCppCode.trim() || isDeployingCode) return;
    setIsDeployingCode(true);
    try {
      await ownerFetch("/api/termux/remote/deploy-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          cppCode: customCppCode
        })
      });
      fetchSessionStatus();
      setActiveConsoleTab("terminal");
    } catch (err) {
      console.error("Error al desplegar código C++:", err);
    } finally {
      setIsDeployingCode(false);
    }
  };

  const copyToClipboard = (text: string, type: "agent" | "ssh") => {
    navigator.clipboard.writeText(text);
    if (type === "agent") {
      setCopiedAgentCmd(true);
      setTimeout(() => setCopiedAgentCmd(false), 2500);
    } else {
      setCopiedSshCmd(true);
      setTimeout(() => setCopiedSshCmd(false), 2500);
    }
  };

  const isOnline = sessionStatus?.isOnline ?? false;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Banner de Estado del Túnel & Dispositivo */}
      <div className="bg-slate-900/95 border border-slate-700/80 rounded-2xl p-5 shadow-xl backdrop-blur-md relative overflow-hidden">
        <div className="absolute -top-16 -right-16 w-64 h-64 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 relative z-10">
          <div className="flex items-start gap-3.5">
            <div className={`p-3 rounded-xl border shadow-inner ${
              isOnline
                ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400"
                : "bg-slate-800 border-slate-700 text-slate-400"
            }`}>
              <Radio className={`w-6 h-6 ${isOnline ? "animate-pulse" : ""}`} />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-base font-bold text-slate-100 font-mono tracking-tight">
                  ADMINISTRACIÓN Y DEPURACIÓN REMOTA TERMUX (CLOUD BRIDGE)
                </h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium border flex items-center gap-1.5 ${
                  isOnline
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    : "bg-amber-500/20 text-amber-300 border-amber-500/40"
                }`}>
                  {isOnline ? (
                    <>
                      <Wifi className="w-3 h-3 text-emerald-400 animate-pulse" />
                      <span>DISPOSITIVO EN LÍNEA</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3 h-3 text-amber-400" />
                      <span>ESPERANDO CONEXIÓN</span>
                    </>
                  )}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
                Controla, codifica, compila y depura tu entorno Termux en Android directamente desde la nube mediante un túnel bidireccional cifrado y soporte SSH.
              </p>
            </div>
          </div>

          {/* Configuración de Sesión ID */}
          <div className="flex items-center gap-2 bg-slate-950/80 p-2 rounded-xl border border-slate-800 text-xs font-mono w-full sm:w-auto">
            <span className="text-slate-400 pl-1">Sesión:</span>
            <input
              type="text"
              value={sessionId}
              onChange={(e) => {
                const val = e.target.value.trim();
                setSessionId(val);
                safeStorage.setItem("termux_remote_session_id", val);
              }}
              className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-sky-300 font-bold w-32 focus:outline-none focus:border-sky-500"
              title="ID único de sesión para enlazar tu dispositivo"
            />
            <button
              onClick={() => {
                const gen = "dev-" + Math.random().toString(36).substring(2, 8);
                setSessionId(gen);
                safeStorage.setItem("termux_remote_session_id", gen);
              }}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              title="Generar nueva ID"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Telemetría del Dispositivo si está en línea */}
        {isOnline && sessionStatus?.deviceInfo && (
          <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center gap-4 text-xs font-mono text-slate-300">
            <div className="flex items-center gap-1.5 bg-slate-950/60 px-2.5 py-1 rounded-lg border border-slate-800">
              <Smartphone className="w-3.5 h-3.5 text-sky-400" />
              <span>Host: <strong className="text-slate-100">{sessionStatus.deviceInfo.hostname || "android"}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-950/60 px-2.5 py-1 rounded-lg border border-slate-800">
              <Cpu className="w-3.5 h-3.5 text-emerald-400" />
              <span>Arquitectura: <strong className="text-emerald-300">{sessionStatus.deviceInfo.arch || "aarch64"}</strong></span>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-950/60 px-2.5 py-1 rounded-lg border border-slate-800">
              <Activity className="w-3.5 h-3.5 text-purple-400" />
              <span>Kernel: <strong className="text-slate-200">{sessionStatus.deviceInfo.kernel || "Linux"}</strong></span>
            </div>
            {sessionStatus.sshTunnelUrl && (
              <div className="flex items-center gap-1.5 bg-emerald-950/40 border border-emerald-500/40 px-2.5 py-1 rounded-lg text-emerald-300 font-bold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Túnel SSH Activo</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tarjeta de Activación de 1 Línea para Termux */}
      <div className="bg-gradient-to-r from-sky-950/40 via-slate-900 to-indigo-950/40 border border-sky-500/40 rounded-2xl p-5 shadow-xl relative">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-2.5">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            <h4 className="text-sm font-bold text-slate-100 font-mono">
              Comando de Activación del Agente Remoto (Copiar y pegar en tu Termux):
            </h4>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            Abre el túnel bidireccional y habilita SSH instantáneo
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 bg-slate-950/90 p-3 rounded-xl border border-slate-800 font-mono text-xs text-sky-300 overflow-x-auto">
          <code className="whitespace-nowrap select-all">{agentOneLiner}</code>
          <button
            onClick={() => copyToClipboard(agentOneLiner, "agent")}
            className="px-3.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 text-xs font-mono font-bold transition-all flex items-center gap-1.5 shrink-0 active:scale-95"
          >
            {copiedAgentCmd ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>¡Copiado!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar Comando</span>
              </>
            )}
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>💡 El agente corre en segundo plano en Termux con <strong className="text-slate-300">termux-wake-lock</strong>.</span>
          <span>Soporta comandos bash, compilación C++ y SSH tmate</span>
        </div>
      </div>

      {/* Navegación de Sub-Solapas de la Consola Remota */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
        <button
          onClick={() => setActiveConsoleTab("terminal")}
          className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 ${
            activeConsoleTab === "terminal"
              ? "bg-slate-800 text-sky-300 border border-slate-700 shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
          }`}
        >
          <Terminal className="w-4 h-4 text-sky-400" />
          <span>Consola & Depuración en Vivo</span>
        </button>

        <button
          onClick={() => setActiveConsoleTab("deploy-code")}
          className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 ${
            activeConsoleTab === "deploy-code"
              ? "bg-slate-800 text-emerald-300 border border-slate-700 shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
          }`}
        >
          <FileCode className="w-4 h-4 text-emerald-400" />
          <span>Codificar y Desplegar C++ desde la Nube</span>
        </button>

        <button
          onClick={() => setActiveConsoleTab("ssh-tunnel")}
          className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 ${
            activeConsoleTab === "ssh-tunnel"
              ? "bg-slate-800 text-purple-300 border border-slate-700 shadow-sm"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
          }`}
        >
          <ShieldCheck className="w-4 h-4 text-purple-400" />
          <span>Túnel SSH & Consola Web</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* SOLAPA 1: CONSOLA & ACCIONES RÁPIDAS */}
      {/* ========================================================================= */}
      {activeConsoleTab === "terminal" && (
        <div className="space-y-4">
          {/* Barra de Acciones Rápidas */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="text-slate-400 font-bold px-1">Acciones Rápidas:</span>

            <button
              onClick={() => handleSendCommand("pkg update -y && pkg install -y clang make cmake git curl tar binutils termux-tools")}
              disabled={isSending}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 transition-all flex items-center gap-1.5"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Instalar Dependencias</span>
            </button>

            <button
              onClick={() => handleSendCommand("clang++ --version && ls -lh $HOME/cognitive_engine_termux")}
              disabled={isSending}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all flex items-center gap-1.5"
            >
              <Cpu className="w-3.5 h-3.5 text-sky-400" />
              <span>Verificar Clang & Archivos</span>
            </button>

            <button
              onClick={() => handleSendCommand("", "status")}
              disabled={isSending}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 transition-all flex items-center gap-1.5"
            >
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              <span>Estado Motor 8080</span>
            </button>

            <button
              onClick={() => handleSendCommand("", "logs")}
              disabled={isSending}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-purple-300 border border-slate-700 transition-all flex items-center gap-1.5"
            >
              <Terminal className="w-3.5 h-3.5 text-purple-400" />
              <span>Ver Logs (engine.log)</span>
            </button>

            <button
              onClick={() => handleSendCommand("", "restart")}
              disabled={isSending}
              className="px-3 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 transition-all flex items-center gap-1.5"
            >
              <RotateCw className="w-3.5 h-3.5 text-amber-400" />
              <span>Reiniciar Motor</span>
            </button>

            <button
              onClick={() => handleSendCommand("", "stop")}
              disabled={isSending}
              className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 transition-all flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5 text-rose-400" />
              <span>Detener Motor</span>
            </button>
          </div>

          {/* Visualizador de Salida de Terminal */}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
            <div className="bg-slate-900/90 px-4 py-2.5 border-b border-slate-800 flex items-center justify-between text-xs font-mono">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-400" />
                <span className="font-bold text-slate-200">Terminal Remota Termux (Android Output)</span>
                {isOnline && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
              </div>
              <span className="text-slate-500">
                {sessionStatus?.history ? `${sessionStatus.history.length} comandos ejecutados` : "Sin actividad"}
              </span>
            </div>

            <div className="p-4 max-h-[420px] overflow-y-auto font-mono text-xs space-y-4">
              {(!sessionStatus?.history || sessionStatus.history.length === 0) ? (
                <div className="text-slate-500 py-12 text-center space-y-2">
                  <Terminal className="w-8 h-8 mx-auto opacity-30 text-slate-400" />
                  <p>Esperando comandos o conexión del dispositivo.</p>
                  <p className="text-[11px] text-slate-600">
                    Pega el comando de activación en tu Termux para iniciar la transmisión en vivo.
                  </p>
                </div>
              ) : (
                sessionStatus.history.map((item) => (
                  <div key={item.id} className="border-b border-slate-900 pb-3 last:border-b-0">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sky-400 font-bold">$ {item.command || item.type}</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-900 text-slate-400">
                          {item.type}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-600">
                          {new Date(item.createdAt).toLocaleTimeString()}
                        </span>
                        {item.status === "completed" && (
                          <span className="text-emerald-400 text-[10px] font-bold">✓ Éxito</span>
                        )}
                        {item.status === "error" && (
                          <span className="text-rose-400 text-[10px] font-bold">✗ Error ({item.exitCode})</span>
                        )}
                        {item.status === "executing" && (
                          <span className="text-amber-400 text-[10px] font-bold animate-pulse">⚙ Ejecutando...</span>
                        )}
                      </div>
                    </div>
                    {item.output ? (
                      <pre className="bg-slate-900/60 p-3 rounded-lg text-slate-200 overflow-x-auto whitespace-pre-wrap leading-relaxed text-[11.5px] border border-slate-800/60 select-all">
                        {item.output}
                      </pre>
                    ) : item.status === "pending" || item.status === "executing" ? (
                      <div className="text-slate-500 italic text-[11px] pl-2">Esperando respuesta del teléfono...</div>
                    ) : null}
                  </div>
                ))
              )}
              <div ref={logsEndRef} />
            </div>

            {/* Input de Comando Interactivo */}
            <div className="p-3 bg-slate-900/90 border-t border-slate-800">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendCommand(inputCommand);
                }}
                className="flex items-center gap-2"
              >
                <div className="flex items-center gap-1.5 text-sky-400 font-mono text-xs pl-2 font-bold shrink-0">
                  <span>termux@android:~$</span>
                </div>
                <input
                  type="text"
                  value={inputCommand}
                  onChange={(e) => setInputCommand(e.target.value)}
                  placeholder="Escribe cualquier comando bash (ej: ls -la, clang++ -v, curl 127.0.0.1:8080/health)..."
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 font-mono text-xs focus:outline-none focus:border-sky-500 transition-colors"
                />
                <button
                  type="submit"
                  disabled={!inputCommand.trim() || isSending}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-teal-500 hover:from-sky-400 hover:to-teal-400 text-slate-950 font-mono font-bold text-xs shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-slate-950" />
                  <span>Enviar</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SOLAPA 2: EDITOR Y DESPLIEGUE C++ DIRECTO DESDE LA NUBE */}
      {/* ========================================================================= */}
      {activeConsoleTab === "deploy-code" && (
        <div className="space-y-4">
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-100 font-mono flex items-center gap-2">
                <Code2 className="w-4 h-4 text-emerald-400" />
                <span>Editor C++ Nativo (cognitive_engine.cpp)</span>
              </h4>
              <p className="text-xs text-slate-400 mt-0.5">
                Edita o ajusta el código C++ aquí y envíalo directamente a Termux para compilar y ejecutar en tiempo real.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => setCustomCppCode(COGNITIVE_ENGINE_CPP_SOURCE)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-mono"
              >
                Restaurar Código Original
              </button>

              <button
                onClick={handleDeployCode}
                disabled={isDeployingCode}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold font-mono text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5 text-slate-950" />
                <span>{isDeployingCode ? "Enviando y Compilando..." : "🚀 Desplegar y Compilar en Termux"}</span>
              </button>
            </div>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
            <div className="bg-slate-900/80 px-4 py-2 border-b border-slate-800 flex items-center justify-between text-xs font-mono text-slate-400">
              <span>$HOME/cognitive_engine_termux/cognitive_engine.cpp</span>
              <span>C++17 • Clang++ -O3 -pthread</span>
            </div>
            <textarea
              value={customCppCode}
              onChange={(e) => setCustomCppCode(e.target.value)}
              rows={18}
              className="w-full bg-slate-950 text-emerald-300 font-mono text-xs p-4 focus:outline-none focus:ring-1 focus:ring-emerald-500/50 leading-relaxed resize-y"
              spellCheck={false}
            />
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SOLAPA 3: TÚNEL SSH & CONSOLA WEB TMATE */}
      {/* ========================================================================= */}
      {activeConsoleTab === "ssh-tunnel" && (
        <div className="space-y-4">
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-purple-500/20 border border-purple-500/40 text-purple-400">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-100 font-mono">
                  TÚNEL SSH DIRECTO A TERMUX (ACCESO INTERACTIVO COMPLETO)
                </h4>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  Cuando activas el agente en Termux, se inicia automáticamente un puente SSH seguro con tmate o túnel inverso. Esto te permite abrir una terminal interactiva completa en cualquier computadora o en tu navegador web.
                </p>
              </div>
            </div>

            {sessionStatus?.sshTunnelUrl ? (
              <div className="space-y-3 pt-3 border-t border-slate-800">
                <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-300 font-mono">
                      🔑 Comando de Conexión SSH Directo:
                    </span>
                    <button
                      onClick={() => copyToClipboard(sessionStatus.sshTunnelUrl!, "ssh")}
                      className="px-3 py-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-mono transition-all flex items-center gap-1.5"
                    >
                      {copiedSshCmd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSshCmd ? "¡Copiado!" : "Copiar"}</span>
                    </button>
                  </div>
                  <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 font-mono text-xs text-emerald-300 select-all overflow-x-auto">
                    <code>{sessionStatus.sshTunnelUrl}</code>
                  </div>
                </div>

                {sessionStatus.sshWebUrl && (
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-200 font-mono block">
                        🌐 Terminal Web SSH Interactiva (Navegador):
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        Abre una sesión de terminal completa sin necesidad de instalar un cliente SSH
                      </span>
                    </div>
                    <a
                      href={sessionStatus.sshWebUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 font-mono text-xs font-bold transition-all flex items-center gap-2"
                    >
                      <span>Abrir Terminal Web</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-slate-950 p-6 rounded-xl border border-slate-800 text-center space-y-3">
                <ShieldCheck className="w-8 h-8 mx-auto text-slate-500" />
                <p className="text-xs font-mono text-slate-300">
                  {isOnline
                    ? "El agente está conectado pero aún no ha reportado una URL de tmate. Ejecuta 'pkg install -y tmate' en el comando rápido."
                    : "Pega el comando de activación del agente en tu Termux para activar el túnel SSH automático."}
                </p>
                {isOnline && (
                  <button
                    onClick={() => handleSendCommand("pkg install -y tmate && tmate -S /tmp/tmate.sock new-session -d && sleep 2 && tmate -S /tmp/tmate.sock display -p '#{tmate_ssh}'")}
                    className="px-4 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 text-xs font-mono font-bold transition-all"
                  >
                    Instalar y Activar tmate SSH en Termux Ahora
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
