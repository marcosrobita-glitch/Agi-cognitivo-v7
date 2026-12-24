import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Lock,
  Unlock,
  ShieldCheck,
  Send,
  History,
  Search,
  Trash2,
  Plus,
  RefreshCw,
  Download,
  Cpu,
  HardDrive,
  Network,
  Copy,
  Check,
  Eye,
  EyeOff,
  AlertTriangle,
  Sparkles,
  Server,
  Clock,
  Terminal,
  MessageSquare,
  FolderGit2,
  ScanFace,
} from "lucide-react";
import { ownerFetch } from "../utils/ownerSessionBridge";
import { FaceRecognitionModal, type FaceVerificationResult } from "./FaceRecognitionModal";

export interface ArchitectTelemetrySummary {
  ramUsedMB: number;
  ramTotalMB: number;
  ramFreeMB: number;
  ramUsagePercent: number;
  processHeapUsedMB: number;
  processRssMB: number;
  cpuPercent: number;
  cores: number;
  memoryNodesCount: number;
  weightNodesCount: number;
  weightEdgesCount: number;
  transformersCount: number;
  activeSandboxModel: string | null;
  readySandboxModels: string[];
  activeRepo: string | null;
  uptimeSeconds: number;
}

export interface ArchitectChatMessage {
  id: string;
  sessionId: string;
  sessionTitle: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
  modelUsed?: string;
  latencyMs?: number;
  infraSummary?: {
    ramUsedMB: number;
    ramTotalMB: number;
    cpuPercent: number;
    weightNodesCount: number;
    activeSandboxModel: string | null;
  };
}

export interface ArchitectSessionSummary {
  sessionId: string;
  sessionTitle: string;
  messageCount: number;
  lastTimestamp: number;
  preview: string;
}

interface ArchitectInfraChatPanelProps {
  token: string | null;
  onTokenChange: (token: string | null) => void;
  customGeminiKey?: string;
  openRouterApiKey?: string;
  openRouterModel?: string;
}

async function parseJsonSafe(res: Response): Promise<any> {
  const raw = await res.text();
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`El servidor devolvió una respuesta vacía (HTTP ${res.status}).`);
  }
  if (trimmed.startsWith("<")) {
    throw new Error(
      `El servidor o proxy devolvió HTML en lugar de JSON (HTTP ${res.status}). Verifica que el backend esté activo y vuelve a intentar.`
    );
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    throw new Error(`Respuesta no válida del servidor (HTTP ${res.status}).`);
  }
}

const QUICK_PROMPTS = [
  "Analiza la telemetría actual de RAM, CPU y grafo de pesos y dime si existe algún cuello de botella en el backend.",
  "Evalúa la arquitectura Sandbox FSS + QNSS actual y sugiere optimizaciones concretas para reducir la latencia de inferencia.",
  "Propón una estrategia de resiliencia para el pipeline de inyección masiva, WebSockets y almacenamiento de nodos.",
  "¿Cómo puedo verificar de punta a punta la integridad de los modelos fragmentados y el historial criptográfico?",
];

function formatDateTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  // Split inline **bold** and `code` segments safely without dangerouslySetInnerHTML
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-bold text-emerald-200">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          className="px-1.5 py-0.5 rounded bg-slate-950/90 border border-emerald-500/30 text-cyan-300 font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

const SafeMarkdownContent: React.FC<{ content: string }> = ({ content }) => {
  const [copiedBlockIdx, setCopiedBlockIdx] = useState<number | null>(null);
  const segments = content.split(/(```[\s\S]*?```)/g);

  const handleCopyCode = async (codeText: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopiedBlockIdx(idx);
      setTimeout(() => setCopiedBlockIdx(null), 1500);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-slate-200 break-words">
      {segments.map((segment, segIdx) => {
        if (!segment) return null;

        if (segment.startsWith("```") && segment.endsWith("```")) {
          const inner = segment.slice(3, -3);
          const firstNewline = inner.indexOf("\n");
          const lang = firstNewline > -1 ? inner.slice(0, firstNewline).trim() : "";
          const codeBody = firstNewline > -1 ? inner.slice(firstNewline + 1) : inner;

          return (
            <div
              key={`code-${segIdx}`}
              className="rounded-xl overflow-hidden border border-slate-700/80 bg-slate-950/95 my-2"
            >
              <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900/90 border-b border-slate-800 text-[10px] font-mono text-slate-400">
                <span className="uppercase tracking-wider text-cyan-400">
                  {lang || "código"}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(codeBody, segIdx)}
                  className="flex items-center gap-1 text-slate-400 hover:text-emerald-300 transition-colors cursor-pointer"
                >
                  {copiedBlockIdx === segIdx ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-400">Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3 overflow-x-auto text-xs font-mono text-emerald-200 leading-relaxed">
                <code>{codeBody}</code>
              </pre>
            </div>
          );
        }

        const lines = segment.split("\n");
        return (
          <div key={`txt-${segIdx}`} className="space-y-1.5">
            {lines.map((line, lineIdx) => {
              const trimmed = line.trim();
              if (!trimmed) {
                return <div key={`sp-${lineIdx}`} className="h-1" />;
              }
              if (trimmed.startsWith("### ")) {
                return (
                  <h4
                    key={`h3-${lineIdx}`}
                    className="text-sm font-bold text-cyan-300 pt-1"
                  >
                    {renderInlineFormatting(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith("## ")) {
                return (
                  <h3
                    key={`h2-${lineIdx}`}
                    className="text-base font-bold text-emerald-300 pt-1.5 border-b border-slate-800 pb-1"
                  >
                    {renderInlineFormatting(trimmed.slice(3))}
                  </h3>
                );
              }
              if (trimmed.startsWith("# ")) {
                return (
                  <h2
                    key={`h1-${lineIdx}`}
                    className="text-base font-extrabold text-emerald-200 pt-1.5"
                  >
                    {renderInlineFormatting(trimmed.slice(2))}
                  </h2>
                );
              }
              if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
                return (
                  <div key={`li-${lineIdx}`} className="flex items-start gap-2 pl-1">
                    <span className="text-emerald-400 font-bold mt-0.5">•</span>
                    <span className="flex-1">
                      {renderInlineFormatting(trimmed.slice(2))}
                    </span>
                  </div>
                );
              }
              return (
                <p key={`p-${lineIdx}`}>{renderInlineFormatting(line)}</p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

export const ArchitectInfraChatPanel: React.FC<ArchitectInfraChatPanelProps> = ({
  token,
  onTokenChange,
  customGeminiKey,
  openRouterApiKey,
  openRouterModel,
}) => {
  // Auth / Gate states
  const [passwordInput, setPasswordInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [unlockLoading, setUnlockLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [faceModal, setFaceModal] = useState<{ open: boolean; mode: "verify" | "enroll" }>({
    open: false,
    mode: "verify",
  });

  // Telemetry & History states
  const [telemetry, setTelemetry] = useState<ArchitectTelemetrySummary | null>(null);
  const [messages, setMessages] = useState<ArchitectChatMessage[]>([]);
  const [sessions, setSessions] = useState<ArchitectSessionSummary[]>([]);
  const [totalMessages, setTotalMessages] = useState<number>(0);
  const [activeSessionId, setActiveSessionId] = useState<string>(() => `arch-${Date.now()}`);
  const [viewAllHistory, setViewAllHistory] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

  // Chat composer states
  const [composerText, setComposerText] = useState<string>("");
  const [selectedModel, setSelectedModel] = useState<
    "gemini-4-hydrogen" | "gemini-3.8-flash" | "gemini-3.1-flash-lite" | "gemini-3.6-flash"
  >("gemini-4-hydrogen");
  const [includeInfraContext, setIncludeInfraContext] = useState<boolean>(true);
  const [sending, setSending] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const fetchHistory = useCallback(
    async (authToken: string, search?: string) => {
      setHistoryLoading(true);
      try {
        const params = new URLSearchParams();
        if (search && search.trim()) {
          params.set("search", search.trim());
        }
        const qs = params.toString() ? `?${params.toString()}` : "";
        const res = await ownerFetch(`/api/architect/history${qs}`, {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        });
        if (res.status === 401) {
          onTokenChange(null);
          setAuthError("La sesión ha expirado. Ingresa la clave única nuevamente.");
          return;
        }
        const data = await parseJsonSafe(res);
        if (res.ok && data.success) {
          setMessages(Array.isArray(data.messages) ? data.messages : []);
          setSessions(Array.isArray(data.sessions) ? data.sessions : []);
          setTotalMessages(typeof data.totalMessages === "number" ? data.totalMessages : 0);
        }
      } catch (err: any) {
        setChatError(`No se pudo cargar el historial de interacción: ${err?.message || err}`);
      } finally {
        setHistoryLoading(false);
      }
    },
    [onTokenChange]
  );

  const verifySessionAndTelemetry = useCallback(
    async (authToken: string) => {
      try {
        const res = await ownerFetch("/api/architect/verify", {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        });
        if (res.status === 401) {
          onTokenChange(null);
          setAuthError("Tu sesión expiró. Ingresa la clave única para continuar.");
          return false;
        }
        const data = await parseJsonSafe(res);
        if (res.ok && data.success) {
          setTelemetry(data.telemetry || null);
          if (typeof data.expiresAt === "number") {
            setExpiresAt(data.expiresAt);
          }
          return true;
        }
      } catch {
        // Ignore transient network errors on telemetry poll
      }
      return false;
    },
    [onTokenChange]
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      const ok = await verifySessionAndTelemetry(token);
      if (ok && !cancelled) {
        await fetchHistory(token);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, verifySessionAndTelemetry, fetchHistory]);

  useEffect(() => {
    if (!token) return;
    const handle = setTimeout(() => {
      void fetchHistory(token, searchQuery);
    }, 250);
    return () => clearTimeout(handle);
  }, [token, searchQuery, fetchHistory]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeSessionId, viewAllHistory, sending]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput) {
      setAuthError("Ingresa la clave única de la solapa para activar el modo arquitecto.");
      return;
    }
    setUnlockLoading(true);
    setAuthError(null);
    try {
      const res = await ownerFetch("/api/architect/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data.success || !data.token) {
        setAuthError(data.error || "Clave incorrecta o acceso denegado.");
        return;
      }
      setPasswordInput("");
      setTelemetry(data.telemetry || null);
      setExpiresAt(typeof data.expiresAt === "number" ? data.expiresAt : null);
      onTokenChange(data.token);
    } catch (err: any) {
      setAuthError(`Error de conexión con el servidor: ${err?.message || err}`);
    } finally {
      setUnlockLoading(false);
    }
  };

  const handleLock = async () => {
    const currentToken = token;
    onTokenChange(null);
    setMessages([]);
    setSessions([]);
    setTelemetry(null);
    setChatError(null);
    setAuthError(null);
    if (currentToken) {
      try {
        await ownerFetch("/api/architect/lock", {
          method: "POST",
          headers: { Authorization: `Bearer ${currentToken}` },
        });
      } catch {
        // Already cleared locally
      }
    }
  };

  const handleStartNewSession = () => {
    const freshId = `arch-${Date.now()}`;
    setActiveSessionId(freshId);
    setViewAllHistory(false);
    setChatError(null);
  };

  const handleSendMessage = async (overridePrompt?: string) => {
    if (!token) return;
    const text = (overridePrompt !== undefined ? overridePrompt : composerText).trim();
    if (!text || sending) return;

    setSending(true);
    setChatError(null);
    setViewAllHistory(false);

    try {
      const res = await ownerFetch("/api/architect/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: text,
          sessionId: activeSessionId,
          model: selectedModel,
          includeInfraContext,
          customGeminiKey: customGeminiKey || undefined,
          openRouterApiKey: openRouterApiKey || undefined,
          openRouterModel: openRouterModel || undefined,
        }),
      });

      if (res.status === 401) {
        onTokenChange(null);
        setAuthError("La sesión de Arquitecto expiró. Ingresa la clave nuevamente.");
        return;
      }

      const data = await parseJsonSafe(res);
      if (!res.ok || !data.success) {
        setChatError(data.error || "Error procesando la consulta con el Arquitecto.");
        return;
      }

      if (overridePrompt === undefined) {
        setComposerText("");
      }
      if (data.telemetry) {
        setTelemetry(data.telemetry);
      }
      if (data.sessionId) {
        setActiveSessionId(data.sessionId);
      }
      await fetchHistory(token, searchQuery);
    } catch (err: any) {
      setChatError(`Fallo de red consultando al Arquitecto: ${err?.message || err}`);
    } finally {
      setSending(false);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!token) return;
    try {
      const res = await ownerFetch(
        `/api/architect/history?sessionId=${encodeURIComponent(sessionId)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (res.status === 401) {
        onTokenChange(null);
        return;
      }
      setDeletingSessionId(null);
      if (activeSessionId === sessionId) {
        setActiveSessionId(`arch-${Date.now()}`);
      }
      await fetchHistory(token, searchQuery);
    } catch (err: any) {
      setChatError(`No se pudo eliminar la sesión: ${err?.message || err}`);
    }
  };

  const handleClearAllHistory = async () => {
    if (!token) return;
    try {
      const res = await ownerFetch("/api/architect/history", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onTokenChange(null);
        return;
      }
      setConfirmClearAll(false);
      setActiveSessionId(`arch-${Date.now()}`);
      await fetchHistory(token, "");
    } catch (err: any) {
      setChatError(`No se pudo limpiar el historial: ${err?.message || err}`);
    }
  };

  const handleExportHistory = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      totalMessages,
      sessions,
      messages,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `architect_infra_history_${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMessage = async (msg: ArchitectChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId(null), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  // LOCKED GATE VIEW
  if (!token) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-lg rounded-2xl border border-amber-500/40 bg-slate-950/90 shadow-[0_0_50px_rgba(245,158,11,0.12)] backdrop-blur-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(245,158,11,0.2)]">
              <Lock className="w-6 h-6 text-amber-400" />
            </div>
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-[10px] font-mono uppercase tracking-widest text-amber-300">
                Acceso Protegido • Infraestructura
              </div>
              <h2 className="text-xl font-extrabold tracking-tight text-slate-100">
                El Arquitecto de la Infraestructura
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Canal directo de ingeniería con telemetría del servidor en tiempo real e historial persistente de consultas. Ingresa la clave única de activación para desbloquear esta solapa.
              </p>
            </div>
          </div>

          {authError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/50 bg-rose-950/50 p-3 text-xs text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleUnlock} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="architect-password-input"
                className="block text-[11px] font-mono uppercase tracking-wider text-slate-400"
              >
                Clave Única de Activación
              </label>
              <div className="relative">
                <input
                  id="architect-password-input"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Ingresa la clave única de la solapa..."
                  className="w-full rounded-xl bg-slate-900/90 border border-slate-700 focus:border-amber-400 focus:outline-none px-4 py-3 pr-11 text-sm font-mono text-slate-100 placeholder:text-slate-600 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                  title={showPassword ? "Ocultar clave" : "Mostrar clave"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={unlockLoading}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-[0_0_20px_rgba(245,158,11,0.3)] cursor-pointer"
            >
              {unlockLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Verificando Clave...</span>
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4" />
                  <span>Activar Modo Arquitecto de la Infraestructura</span>
                </>
              )}
            </button>
          </form>

          <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => setFaceModal({ open: true, mode: "verify" })}
              className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-amber-500/15 border border-amber-500/40 text-amber-200 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <ScanFace className="w-4 h-4 text-amber-400" />
              <span>Desbloquear con Reconocimiento Facial (Cámara Delantera)</span>
            </button>
            <button
              type="button"
              onClick={() => setFaceModal({ open: true, mode: "enroll" })}
              className="w-full py-2 px-4 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-800 text-slate-300 text-[11px] font-medium transition-colors cursor-pointer"
            >
              Registrar o actualizar rostro biométrico
            </button>
          </div>

          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-500">
            <span>Verificación criptográfica en servidor</span>
            <span>Historial cifrado por sesión Bearer</span>
          </div>
        </div>

        <FaceRecognitionModal
          isOpen={faceModal.open}
          onClose={() => setFaceModal((prev) => ({ ...prev, open: false }))}
          scope="architect"
          initialMode={faceModal.mode}
          architectToken={token}
          onVerified={(result: FaceVerificationResult) => {
            if (result.scope === "architect" && result.token) {
              setAuthError(null);
              if (typeof result.expiresAt === "number") {
                setExpiresAt(result.expiresAt);
              }
              onTokenChange(result.token);
              void verifySessionAndTelemetry(result.token);
            }
          }}
        />
      </div>
    );
  }

  // Visible messages in main pane (either all search/global messages or only active session)
  const visibleMessages = viewAllHistory
    ? messages
    : messages.filter((m) => m.sessionId === activeSessionId);

  const activeSessionMeta = sessions.find((s) => s.sessionId === activeSessionId);

  return (
    <div className="space-y-4">
      {/* TOP BAR: STATUS, TELEMETRY & ACTIONS */}
      <div className="rounded-2xl border border-emerald-500/30 bg-slate-950/85 backdrop-blur-md p-4 space-y-3 shadow-[0_0_30px_rgba(16,185,129,0.08)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/50 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-100 tracking-tight">
                  El Arquitecto de la Infraestructura
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-mono font-bold text-emerald-300 uppercase">
                  Modo Activo
                </span>
                {expiresAt && (
                  <span className="text-[10px] font-mono text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Expira {new Date(expiresAt).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Comunicación directa con ingeniería de infraestructura y telemetría real del backend + Sandbox FSS/QNSS.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedModel}
              onChange={(e) =>
                setSelectedModel(
                  e.target.value as
                    | "gemini-4-hydrogen"
                    | "gemini-3.8-flash"
                    | "gemini-3.1-flash-lite"
                    | "gemini-3.6-flash"
                )
              }
              className="rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-cyan-300 px-3 py-1.5 focus:border-emerald-400 focus:outline-none"
              title="Modelo de razonamiento del Arquitecto"
            >
              <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Profundo)</option>
              <option value="gemini-3.8-flash">Gemini 3.8 Flash (Estable)</option>
              <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (Rápido)</option>
              <option value="gemini-3.6-flash">Gemini 3.6 Flash (Alternativo)</option>
            </select>

            <button
              type="button"
              onClick={() => void verifySessionAndTelemetry(token)}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Actualizar telemetría en vivo"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
              <span>Telemetría</span>
            </button>

            <button
              type="button"
              onClick={handleStartNewSession}
              className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-mono font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva Consulta</span>
            </button>

            <button
              type="button"
              onClick={handleExportHistory}
              disabled={messages.length === 0}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-slate-300 text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Exportar historial completo en JSON"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>JSON</span>
            </button>

            {confirmClearAll ? (
              <div className="flex items-center gap-1.5 bg-rose-950/70 border border-rose-500/50 rounded-xl px-2.5 py-1">
                <span className="text-[10px] font-mono text-rose-200">¿Borrar todo?</span>
                <button
                  type="button"
                  onClick={handleClearAllHistory}
                  className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                >
                  Sí
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] cursor-pointer"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                disabled={totalMessages === 0}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-rose-950/50 disabled:opacity-40 border border-slate-700 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Limpiar historial completo"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpiar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setFaceModal({ open: true, mode: "enroll" })}
              className="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-mono font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Registrar o gestionar rostro biométrico de Arquitecto"
            >
              <ScanFace className="w-3.5 h-3.5" />
              <span>Rostro Biométrico</span>
            </button>

            <button
              type="button"
              onClick={handleLock}
              className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-mono font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Cerrar sesión y bloquear esta solapa"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Bloquear Solapa</span>
            </button>
          </div>
        </div>

        <FaceRecognitionModal
          isOpen={faceModal.open}
          onClose={() => setFaceModal((prev) => ({ ...prev, open: false }))}
          scope="architect"
          initialMode={faceModal.mode}
          architectToken={token}
          onVerified={(result: FaceVerificationResult) => {
            if (result.scope === "architect" && result.token) {
              if (typeof result.expiresAt === "number") {
                setExpiresAt(result.expiresAt);
              }
              onTokenChange(result.token);
              void verifySessionAndTelemetry(result.token);
            }
          }}
        />

        {/* Live Server Telemetry Strip */}
        {telemetry && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-2 border-t border-slate-800/80 text-[11px] font-mono">
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[9px] text-slate-500 uppercase">RAM Contenedor</div>
                <div className="text-emerald-300 font-bold truncate">
                  {telemetry.ramUsedMB}/{telemetry.ramTotalMB} MB ({telemetry.ramUsagePercent}%)
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-cyan-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[9px] text-slate-500 uppercase">CPU / Heap</div>
                <div className="text-cyan-300 font-bold truncate">
                  {telemetry.cpuPercent}% • {telemetry.processHeapUsedMB} MB
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2 flex items-center gap-2">
              <Network className="w-4 h-4 text-purple-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[9px] text-slate-500 uppercase">Grafo de Pesos</div>
                <div className="text-purple-300 font-bold truncate">
                  {telemetry.weightNodesCount}N / {telemetry.weightEdgesCount}E
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2 flex items-center gap-2">
              <Server className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[9px] text-slate-500 uppercase">Sandbox FSS+QNSS</div>
                <div className="text-amber-300 font-bold truncate">
                  {telemetry.activeSandboxModel || "En espera"}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2 flex items-center gap-2">
              <FolderGit2 className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[9px] text-slate-500 uppercase">Repo Activo</div>
                <div className="text-sky-300 font-bold truncate">
                  {telemetry.activeRepo || "Ninguno"}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-teal-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[9px] text-slate-500 uppercase">Memoria / Uptime</div>
                <div className="text-teal-300 font-bold truncate">
                  {telemetry.memoryNodesCount} nodos • {telemetry.uptimeSeconds}s
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MAIN TWO-COLUMN WORKSPACE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT COLUMN: INTERACTION HISTORY */}
        <aside className="lg:col-span-4 rounded-2xl border border-slate-800 bg-slate-950/85 backdrop-blur-md flex flex-col h-[540px] lg:h-[640px] overflow-hidden">
          <div className="p-3.5 border-b border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-cyan-400" />
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-slate-200">
                  Historial de Interacción
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-slate-800 text-cyan-300 text-[10px] font-mono font-bold">
                {totalMessages} msgs
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar en el historial..."
                className="w-full rounded-xl bg-slate-900 border border-slate-800 focus:border-cyan-500/60 focus:outline-none pl-8 pr-3 py-1.5 text-xs font-mono text-slate-200 placeholder:text-slate-600"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewAllHistory(false)}
                className={`flex-1 py-1.5 rounded-lg text-[10px] font-mono font-bold uppercase transition-colors cursor-pointer ${
                  !viewAllHistory
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200"
                }`}
              >
                Por Sesión ({sessions.length})
              </button>
              <button
                type="button"
                onClick={() => setViewAllHistory(true)}
                className={`flex-1 py-1.5 rounded-lg text-[10px] font-mono font-bold uppercase transition-colors cursor-pointer ${
                  viewAllHistory
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                    : "bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200"
                }`}
              >
                Todo Cronológico
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {historyLoading && sessions.length === 0 ? (
              <div className="py-12 text-center text-xs font-mono text-slate-500">
                Cargando historial...
              </div>
            ) : sessions.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-2">
                <MessageSquare className="w-8 h-8 text-slate-700 mx-auto" />
                <p className="text-xs text-slate-500 font-mono">
                  Aún no hay interacciones registradas en el historial.
                </p>
              </div>
            ) : (
              sessions.map((sess) => {
                const isSelected = !viewAllHistory && activeSessionId === sess.sessionId;
                return (
                  <div
                    key={sess.sessionId}
                    className={`rounded-xl border p-3 transition-all ${
                      isSelected
                        ? "bg-emerald-950/35 border-emerald-500/50 shadow-[0_0_12px_rgba(16,185,129,0.12)]"
                        : "bg-slate-900/60 border-slate-800/80 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSessionId(sess.sessionId);
                          setViewAllHistory(false);
                        }}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-slate-200 truncate">
                          {sess.sessionTitle}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 mt-0.5 flex items-center gap-2">
                          <span>{formatDateTime(sess.lastTimestamp)}</span>
                          <span>•</span>
                          <span className="text-cyan-400">{sess.messageCount} msgs</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1.5 line-clamp-2">
                          {sess.preview}
                        </p>
                      </button>

                      {deletingSessionId === sess.sessionId ? (
                        <div className="flex flex-col gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDeleteSession(sess.sessionId)}
                            className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-bold cursor-pointer"
                          >
                            Borrar
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingSessionId(null)}
                            className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[9px] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setDeletingSessionId(sess.sessionId)}
                          className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors shrink-0 cursor-pointer"
                          title="Eliminar sesión del historial"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT COLUMN: DIRECT ARCHITECT CHAT */}
        <section className="lg:col-span-8 rounded-2xl border border-slate-800 bg-slate-950/85 backdrop-blur-md flex flex-col h-[600px] lg:h-[640px] overflow-hidden">
          {/* Chat Header */}
          <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-900/40">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-xs font-mono font-bold text-slate-200 truncate">
                {viewAllHistory
                  ? "Vista Global Cronológica (Todas las consultas)"
                  : activeSessionMeta
                  ? activeSessionMeta.sessionTitle
                  : "Nueva Sesión con el Arquitecto"}
              </span>
            </div>

            <label className="flex items-center gap-2 text-[11px] font-mono text-slate-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeInfraContext}
                onChange={(e) => setIncludeInfraContext(e.target.checked)}
                className="accent-emerald-500 rounded"
              />
              <span>Adjuntar telemetría en vivo</span>
            </label>
          </div>

          {/* Messages List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {visibleMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-5 py-6">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
                  <Terminal className="w-7 h-7 text-emerald-400" />
                </div>
                <div className="space-y-1.5">
                  <h4 className="text-base font-bold text-slate-100">
                    Canal Directo con el Arquitecto de la Infraestructura
                  </h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Consulta directamente sobre arquitectura del backend, rendimiento RAM/CPU, motores Sandbox FSS+QNSS, grafos cuaterniónicos o fallos en producción. Todas tus consultas quedan guardadas en el historial.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full text-left">
                  {QUICK_PROMPTS.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void handleSendMessage(prompt)}
                      disabled={sending}
                      className="p-3 rounded-xl bg-slate-900/80 hover:bg-emerald-950/40 border border-slate-800 hover:border-emerald-500/40 text-xs text-slate-300 transition-all cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              visibleMessages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[92%] sm:max-w-[85%] rounded-2xl border p-3.5 space-y-2 ${
                        isUser
                          ? "bg-emerald-950/45 border-emerald-500/40 text-slate-100"
                          : "bg-slate-900/90 border-slate-700/80 text-slate-200"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 border-b border-slate-800/70 pb-1.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-bold uppercase ${
                              isUser ? "text-emerald-300" : "text-cyan-300"
                            }`}
                          >
                            {isUser ? "Arquitecto (Tú)" : "Arquitecto IA"}
                          </span>
                          <span>•</span>
                          <span>{formatDateTime(msg.timestamp)}</span>
                          {msg.modelUsed && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">
                              {msg.modelUsed}
                            </span>
                          )}
                          {typeof msg.latencyMs === "number" && (
                            <span className="text-emerald-400">{msg.latencyMs}ms</span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleCopyMessage(msg)}
                          className="text-slate-500 hover:text-emerald-300 transition-colors flex items-center gap-1 cursor-pointer"
                          title="Copiar mensaje"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-400">Copiado</span>
                            </>
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>

                      {isUser ? (
                        <p className="text-sm text-slate-100 whitespace-pre-wrap break-words">
                          {msg.content}
                        </p>
                      ) : (
                        <SafeMarkdownContent content={msg.content} />
                      )}

                      {msg.infraSummary && (
                        <div className="pt-1 border-t border-slate-800/70 flex flex-wrap gap-2 text-[9px] font-mono text-slate-500">
                          <span>
                            RAM: {msg.infraSummary.ramUsedMB}/{msg.infraSummary.ramTotalMB}MB
                          </span>
                          <span>• CPU: {msg.infraSummary.cpuPercent}%</span>
                          <span>• Nodos: {msg.infraSummary.weightNodesCount}</span>
                          {msg.infraSummary.activeSandboxModel && (
                            <span>• FSS: {msg.infraSummary.activeSandboxModel}</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/80 px-4 py-3 flex items-center gap-2.5 text-xs font-mono text-cyan-300">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>El Arquitecto está analizando la infraestructura y generando respuesta...</span>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Error Banner */}
          {chatError && (
            <div className="mx-4 mb-2 rounded-xl border border-rose-500/50 bg-rose-950/60 px-3 py-2 flex items-center justify-between gap-2 text-xs text-rose-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{chatError}</span>
              </div>
              <button
                type="button"
                onClick={() => setChatError(null)}
                className="text-rose-300 hover:text-white font-mono text-[10px] cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          )}

          {/* Composer */}
          <div className="p-3.5 border-t border-slate-800 bg-slate-900/50 space-y-2">
            <div className="flex gap-2 items-end">
              <textarea
                rows={2}
                value={composerText}
                maxLength={24000}
                onChange={(e) => setComposerText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendMessage();
                  }
                }}
                placeholder="Escribe tu consulta técnica o directiva para el Arquitecto de la Infraestructura... (Enter para enviar, Shift+Enter nueva línea)"
                className="flex-1 rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 focus:outline-none px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 resize-none"
              />
              <button
                type="button"
                onClick={() => void handleSendMessage()}
                disabled={sending || !composerText.trim()}
                className="px-4 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-40 text-slate-950 font-extrabold text-xs uppercase tracking-wider flex items-center gap-2 transition-all cursor-pointer shrink-0"
              >
                {sending ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">Consultar</span>
              </button>
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
              <span>Historial persistente en servidor • Enter envía</span>
              <span>{composerText.length} / 24000</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
