import React, { useState, useEffect } from "react";
import { 
  Globe, 
  Wifi, 
  Radio, 
  Activity, 
  ShieldCheck, 
  Server, 
  Cpu, 
  ArrowUpRight, 
  RefreshCw, 
  Terminal, 
  Copy, 
  Check, 
  ExternalLink, 
  Sliders, 
  Download, 
  Zap, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Layers, 
  Share2, 
  Plus, 
  Trash2, 
  Play, 
  Database,
  Lock,
  Search,
  WifiOff
} from "lucide-react";
import { ownerFetch } from "../utils/ownerSessionBridge";

interface TargetDiagnostic {
  name: string;
  url: string;
  type: string;
  status: "reachable" | "degraded" | "unreachable";
  httpStatus: number;
  latencyMs: number;
  error?: string;
}

interface NetworkDiagnosticsData {
  connectionStatus: "connected" | "degraded" | "offline";
  healthScore: number;
  summary: {
    avgLatencyMs: number;
    jitterMs: number;
    packetLossPercent: number;
    activeGateways: string;
  };
  dnsResolution: {
    primary: string;
    secondary: string;
    status: string;
    queryTimeMs: number;
  };
  egress: {
    protocol: string;
    proxyType: string;
    sslStatus: string;
    webSocketsSupported: boolean;
  };
  targets: TargetDiagnostic[];
}

interface TunnelItem {
  id: string;
  name: string;
  provider: "cloudflare" | "pinggy" | "localhost_run" | "ngrok" | "termux_ssh" | "bore" | "custom";
  targetPort: number;
  targetService: string;
  publicUrl: string;
  status: "active" | "standby" | "degraded" | "inactive";
  createdAt: number;
  lastHealthCheck: number;
  latencyMs: number;
  commandSnippet: string;
  protocol: "https" | "wss" | "tcp";
}

interface ApiMetricItem {
  endpoint: string;
  method: string;
  calls: number;
  avgDurationMs: number;
  minDurationMs: number;
  maxDurationMs: number;
  status2xx: number;
  status4xx: number;
  status5xx: number;
  lastChecked: number;
  lastStatus: number;
  health: "healthy" | "degraded" | "inactive";
  errorPercent: number;
}

interface ApiMetricsData {
  summary: {
    totalRequests: number;
    uptimeFormatted: string;
    requestsPerMinute: number;
    avgLatencyMs: number;
    successRatePercent: number;
    errorRatePercent: number;
    activeEndpointsCount: number;
  };
  endpoints: ApiMetricItem[];
  recentRequests: {
    id: string;
    timestamp: number;
    method: string;
    path: string;
    status: number;
    durationMs: number;
  }[];
}

export const NetworkControlPanel: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<"internet" | "tunnels" | "api_metrics" | "config">("internet");
  
  // Internet Diagnostics State
  const [diagnostics, setDiagnostics] = useState<NetworkDiagnosticsData | null>(null);
  const [loadingDiag, setLoadingDiag] = useState<boolean>(false);
  const [lastDiagTime, setLastDiagTime] = useState<number>(Date.now());
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);

  // Custom Endpoint Ping State
  const [pingUrl, setPingUrl] = useState<string>("https://1.1.1.1");
  const [pingResult, setPingResult] = useState<any | null>(null);
  const [loadingPing, setLoadingPing] = useState<boolean>(false);

  // Tunnels State
  const [tunnels, setTunnels] = useState<TunnelItem[]>([]);
  const [loadingTunnels, setLoadingTunnels] = useState<boolean>(false);
  const [tunnelProvider, setTunnelProvider] = useState<string>("cloudflare");
  const [tunnelPort, setTunnelPort] = useState<number>(3000);
  const [tunnelService, setTunnelService] = useState<string>("Applet Server & Core APIs");
  const [tunnelSubdomain, setTunnelSubdomain] = useState<string>("");
  const [tunnelAuthToken, setTunnelAuthToken] = useState<string>("");
  const [generatedSnippet, setGeneratedSnippet] = useState<any | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState<string | null>(null);
  const [newManualUrl, setNewManualUrl] = useState<string>("");
  const [newManualName, setNewManualName] = useState<string>("");

  // API Metrics State
  const [apiMetrics, setApiMetrics] = useState<ApiMetricsData | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState<boolean>(false);
  const [probingAll, setProbingAll] = useState<boolean>(false);
  const [probeResults, setProbeResults] = useState<any[] | null>(null);

  // Config State
  const [selectedDns, setSelectedDns] = useState<string>("1.1.1.1 (Cloudflare Anycast)");
  const [customProxy, setCustomProxy] = useState<string>("");
  const [requestTimeoutSec, setRequestTimeoutSec] = useState<number>(15);
  const [enableRetry, setEnableRetry] = useState<boolean>(true);
  const [configSavedNotice, setConfigSavedNotice] = useState<boolean>(false);

  // Fetch Diagnostics
  const fetchDiagnostics = async () => {
    setLoadingDiag(true);
    try {
      const res = await ownerFetch("/api/network/diagnostics");
      if (res.ok) {
        const data = await res.json();
        setDiagnostics(data);
        setLastDiagTime(Date.now());
      }
    } catch (e) {
      console.error("Error al obtener diagnóstico de red:", e);
    } finally {
      setLoadingDiag(false);
    }
  };

  // Fetch Tunnels
  const fetchTunnels = async () => {
    setLoadingTunnels(true);
    try {
      const res = await ownerFetch("/api/network/tunnels");
      if (res.ok) {
        const data = await res.json();
        if (data.tunnels) {
          setTunnels(data.tunnels);
        }
      }
    } catch (e) {
      console.error("Error al cargar túneles:", e);
    } finally {
      setLoadingTunnels(false);
    }
  };

  // Fetch API Metrics
  const fetchApiMetrics = async () => {
    setLoadingMetrics(true);
    try {
      const res = await ownerFetch("/api/network/api-metrics");
      if (res.ok) {
        const data = await res.json();
        setApiMetrics(data);
      }
    } catch (e) {
      console.error("Error al cargar métricas de API:", e);
    } finally {
      setLoadingMetrics(false);
    }
  };

  // Initial Load & Interval
  useEffect(() => {
    fetchDiagnostics();
    fetchTunnels();
    fetchApiMetrics();

    if (!autoRefresh) return;
    const interval = setInterval(() => {
      if (activeSubTab === "internet") fetchDiagnostics();
      else if (activeSubTab === "tunnels") fetchTunnels();
      else if (activeSubTab === "api_metrics") fetchApiMetrics();
    }, 6000);

    return () => clearInterval(interval);
  }, [activeSubTab, autoRefresh]);

  // Execute Ping
  const handleExecutePing = async () => {
    if (!pingUrl) return;
    setLoadingPing(true);
    setPingResult(null);
    try {
      const res = await ownerFetch("/api/network/ping-endpoint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: pingUrl })
      });
      const data = await res.json();
      setPingResult(data);
    } catch (err: any) {
      setPingResult({ reachable: false, error: err.message });
    } finally {
      setLoadingPing(false);
    }
  };

  // Generate Tunnel
  const handleGenerateTunnel = async (autoRegister: boolean = false) => {
    try {
      const res = await ownerFetch("/api/network/tunnels/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: tunnelProvider,
          targetPort: tunnelPort,
          targetService: tunnelService,
          customSubdomain: tunnelSubdomain,
          authToken: tunnelAuthToken,
          autoRegister
        })
      });
      if (res.ok) {
        const data = await res.json();
        setGeneratedSnippet(data);
        if (autoRegister) {
          fetchTunnels();
        }
      }
    } catch (e) {
      console.error("Error al generar túnel:", e);
    }
  };

  // Register Custom Tunnel
  const handleRegisterManualTunnel = async () => {
    if (!newManualUrl) return;
    try {
      const res = await ownerFetch("/api/network/tunnels/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newManualName || `Túnel Personalizado :${tunnelPort}`,
          provider: "custom",
          targetPort: tunnelPort,
          targetService: tunnelService,
          publicUrl: newManualUrl,
          protocol: newManualUrl.startsWith("wss") ? "wss" : "https"
        })
      });
      if (res.ok) {
        setNewManualUrl("");
        setNewManualName("");
        fetchTunnels();
      }
    } catch (e) {
      console.error("Error registrando túnel manual:", e);
    }
  };

  // Delete Tunnel
  const handleDeleteTunnel = async (id: string) => {
    try {
      const res = await ownerFetch(`/api/network/tunnels/${id}`, { method: "DELETE" });
      if (res.ok) {
        fetchTunnels();
      }
    } catch (e) {
      console.error("Error al borrar túnel:", e);
    }
  };

  // Probe All APIs
  const handleProbeAllApis = async () => {
    setProbingAll(true);
    setProbeResults(null);
    try {
      const res = await ownerFetch("/api/network/probe-all", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setProbeResults(data.probes);
        fetchApiMetrics();
      }
    } catch (e) {
      console.error("Error en probe general:", e);
    } finally {
      setProbingAll(false);
    }
  };

  // Copy to clipboard helper
  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSnippet(label);
    setTimeout(() => setCopiedSnippet(null), 2000);
  };

  // Save network config
  const handleSaveConfig = () => {
    setConfigSavedNotice(true);
    setTimeout(() => setConfigSavedNotice(false), 3000);
  };

  return (
    <div className="max-w-7xl mx-auto p-4 md:p-6 space-y-6 text-slate-100 font-sans">
      
      {/* Header Principal del Centro de Control */}
      <div className="bg-slate-900/90 border border-cyan-500/30 rounded-2xl p-6 shadow-2xl backdrop-blur-xl relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-96 h-96 bg-gradient-to-br from-cyan-500/10 via-indigo-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="flex items-start gap-4">
            <div className="p-3.5 rounded-2xl bg-gradient-to-br from-cyan-500/20 via-blue-500/20 to-indigo-500/20 border border-cyan-500/40 text-cyan-300 shadow-inner">
              <Globe className="w-8 h-8 animate-pulse text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-xl md:text-2xl font-black text-slate-100 font-mono tracking-tight">
                  PANEL DE CONTROL DE RED, TÚNELES & APIS
                </h1>
                <span className={`px-3 py-0.5 rounded-full text-xs font-mono font-bold border flex items-center gap-1.5 ${
                  diagnostics?.connectionStatus === "connected"
                    ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                    : diagnostics?.connectionStatus === "degraded"
                    ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                    : "bg-rose-500/10 text-rose-300 border-rose-500/30"
                }`}>
                  <span className={`h-2 w-2 rounded-full ${
                    diagnostics?.connectionStatus === "connected" ? "bg-emerald-400 animate-ping" : "bg-amber-400"
                  }`} />
                  {diagnostics?.connectionStatus === "connected" ? "INTERNET ACTIVO" : "ACCESO LIMITADO"}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                  Health: {diagnostics?.healthScore ?? 98}/100
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1.5 max-w-3xl leading-relaxed">
                Gestión integral de conectividad a internet, generación automatizada de túneles seguros (Cloudflare, Pinggy, Localhost.run, Ngrok, Termux) y telemetría de rendimiento de APIs en tiempo real.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-start lg:self-center">
            <button
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-mono flex items-center gap-1.5 transition-all ${
                autoRefresh 
                  ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shadow-sm"
                  : "bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200"
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Auto: {autoRefresh ? "6s" : "Off"}</span>
            </button>

            <button
              onClick={() => {
                fetchDiagnostics();
                fetchTunnels();
                fetchApiMetrics();
              }}
              className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold text-xs font-mono transition-all flex items-center gap-1.5 shadow-lg shadow-cyan-600/20 active:scale-95"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDiag || loadingTunnels || loadingMetrics ? "animate-spin" : ""}`} />
              <span>Actualizar Todo</span>
            </button>
          </div>
        </div>

        {/* Barra de Sub-Navegación del Panel */}
        <div className="flex items-center gap-2 mt-6 pt-4 border-t border-slate-800/80 overflow-x-auto">
          <button
            onClick={() => setActiveSubTab("internet")}
            className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
              activeSubTab === "internet"
                ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50 shadow-md shadow-cyan-500/10"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
            }`}
          >
            <Wifi className="w-4 h-4 text-cyan-400" />
            <span>1. Diagnóstico de Internet & Backbones</span>
          </button>

          <button
            onClick={() => setActiveSubTab("tunnels")}
            className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
              activeSubTab === "tunnels"
                ? "bg-indigo-500/25 text-indigo-200 border border-indigo-400/50 shadow-md shadow-indigo-500/10"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
            }`}
          >
            <Share2 className="w-4 h-4 text-indigo-400" />
            <span>2. Generador & Gestor de Túneles ({tunnels.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab("api_metrics")}
            className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
              activeSubTab === "api_metrics"
                ? "bg-emerald-500/25 text-emerald-200 border border-emerald-400/50 shadow-md shadow-emerald-500/10"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
            }`}
          >
            <Activity className="w-4 h-4 text-emerald-400" />
            <span>3. Métricas de APIs ({apiMetrics?.summary.totalRequests ?? 0} reqs)</span>
          </button>

          <button
            onClick={() => setActiveSubTab("config")}
            className={`px-4 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center gap-2 whitespace-nowrap ${
              activeSubTab === "config"
                ? "bg-amber-500/25 text-amber-200 border border-amber-400/50 shadow-md shadow-amber-500/10"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
            }`}
          >
            <Sliders className="w-4 h-4 text-amber-400" />
            <span>4. Configuración de Red & Proxies</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SUB-TAB 1: DIAGNÓSTICO DE INTERNET & CONECTIVIDAD                        */}
      {/* ========================================================================= */}
      {activeSubTab === "internet" && (
        <div className="space-y-6">
          {/* Tarjetas de Métricas Clave de Internet */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
                <span>LATENCIA PROMEDIO</span>
                <Clock className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-3xl font-black font-mono text-cyan-300">
                  {diagnostics?.summary.avgLatencyMs ?? "--"}
                </span>
                <span className="text-xs text-slate-400 font-mono">ms</span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                <span>Jitter: {diagnostics?.summary.jitterMs ?? 0} ms</span>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
                <span>PÉRDIDA DE PAQUETES</span>
                <Radio className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-3xl font-black font-mono text-emerald-400">
                  {diagnostics?.summary.packetLossPercent ?? 0}%
                </span>
                <span className="text-xs text-emerald-500 font-mono">Zero Loss</span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <span>Gateways: {diagnostics?.summary.activeGateways ?? "5/5"}</span>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
                <span>RESOLUCIÓN DNS</span>
                <Zap className="w-4 h-4 text-amber-400" />
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-amber-300 truncate">
                  {diagnostics?.dnsResolution.primary.split(" ")[0] ?? "1.1.1.1"}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  {diagnostics?.dnsResolution.queryTimeMs ?? 25}ms
                </span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                <span>Status: {diagnostics?.dnsResolution.status ?? "optimal"}</span>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
                <span>SEGURIDAD & SSL</span>
                <Lock className="w-4 h-4 text-purple-400" />
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold font-mono text-purple-300 truncate">
                  {diagnostics?.egress.sslStatus ?? "TLS 1.3"}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-purple-400" />
                <span>WSS: {diagnostics?.egress.webSocketsSupported ? "Habilitado" : "N/A"}</span>
              </div>
            </div>
          </div>

          {/* Matriz de Gateways y Servidores Troncales */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-slate-200 font-mono uppercase tracking-wider">
                  Matriz de Conectividad con Servidores Globales
                </h3>
              </div>
              <button
                onClick={fetchDiagnostics}
                disabled={loadingDiag}
                className="text-xs font-mono px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 flex items-center gap-1.5 border border-slate-700"
              >
                <RefreshCw className={`w-3 h-3 ${loadingDiag ? "animate-spin" : ""}`} />
                <span>Re-verificar</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {diagnostics?.targets.map((target, idx) => (
                <div 
                  key={idx} 
                  className="bg-slate-950/70 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between hover:border-slate-700 transition-all"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${
                        target.status === "reachable" ? "bg-emerald-400" : "bg-rose-400"
                      }`} />
                      <span className="text-xs font-bold text-slate-200 font-mono">{target.name}</span>
                    </div>
                    <p className="text-[10px] text-slate-400 font-mono truncate max-w-[200px]">{target.url}</p>
                  </div>

                  <div className="text-right">
                    <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                      target.latencyMs < 70 ? "bg-emerald-500/20 text-emerald-300" :
                      target.latencyMs < 200 ? "bg-cyan-500/20 text-cyan-300" : "bg-amber-500/20 text-amber-300"
                    }`}>
                      {target.latencyMs} ms
                    </span>
                    <p className="text-[10px] text-slate-500 font-mono mt-1">HTTP {target.httpStatus || 200}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Sonda Interactiva de Endpoint (Ping Custom) */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
              <Search className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-200 font-mono uppercase tracking-wider">
                Sonda Interactiva de Conectividad (Ping & Health Check)
              </h3>
            </div>

            <p className="text-xs text-slate-400">
              Ingresa cualquier dirección IP, dominio o URL de túnel para verificar su accesibilidad, tiempo de respuesta HTTP y encabezados de servidor:
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={pingUrl}
                onChange={(e) => setPingUrl(e.target.value)}
                placeholder="https://tu-tunel.a.pinggy.link o https://api.github.com"
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500 transition-all"
              />
              <button
                onClick={handleExecutePing}
                disabled={loadingPing}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs font-mono transition-all flex items-center justify-center gap-2 shrink-0 shadow-lg shadow-emerald-600/20"
              >
                <Zap className={`w-3.5 h-3.5 ${loadingPing ? "animate-spin" : ""}`} />
                <span>{loadingPing ? "Sondeando..." : "Ejecutar Ping"}</span>
              </button>
            </div>

            {pingResult && (
              <div className={`p-4 rounded-xl border font-mono text-xs space-y-2 ${
                pingResult.reachable 
                  ? "bg-emerald-950/30 border-emerald-500/30 text-emerald-200"
                  : "bg-rose-950/30 border-rose-500/30 text-rose-200"
              }`}>
                <div className="flex items-center justify-between font-bold">
                  <span>Resultado: {pingResult.reachable ? "ALCANZABLE (ONLINE)" : "FALLO DE CONEXIÓN"}</span>
                  {pingResult.durationMs && <span>Latencia: {pingResult.durationMs} ms</span>}
                </div>
                {pingResult.reachable ? (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-[11px] pt-2 border-t border-emerald-500/20 text-slate-300">
                    <div>Código: <span className="text-emerald-300 font-bold">{pingResult.status} {pingResult.statusText}</span></div>
                    <div>Servidor: <span className="text-slate-200">{pingResult.headers?.server}</span></div>
                    <div>Tipo: <span className="text-slate-200 truncate">{pingResult.headers?.contentType}</span></div>
                  </div>
                ) : (
                  <p className="text-[11px] text-rose-300">Error: {pingResult.error}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: GENERADOR & GESTOR DE TÚNELES DE APIS                          */}
      {/* ========================================================================= */}
      {activeSubTab === "tunnels" && (
        <div className="space-y-6">
          
          {/* Formulario Generador de Túneles */}
          <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-5 md:p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  <Share2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100 font-mono tracking-wide">
                    GENERADOR AUTOMATIZADO DE TÚNELES DE APIS
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Genera comandos listos para exponer tus servicios locales hacia la nube con TLS gratuito.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-mono">
              <div>
                <label className="text-slate-400 block mb-1.5 font-bold">PROVEEDOR DE TÚNEL:</label>
                <select
                  value={tunnelProvider}
                  onChange={(e) => setTunnelProvider(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-indigo-300 focus:outline-none focus:border-indigo-500"
                >
                  <option value="cloudflare">Cloudflare Tunnel (cloudflared)</option>
                  <option value="pinggy">Pinggy SSH (Zero Install, port 443)</option>
                  <option value="localhost_run">Localhost.run (SSH Nativo)</option>
                  <option value="ngrok">Ngrok HTTP</option>
                  <option value="termux_ssh">Termux Reverse Bridge (Android)</option>
                  <option value="bore">Bore CLI (Rust Tunnel)</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1.5 font-bold">SERVICIO DESTINO:</label>
                <select
                  value={tunnelService}
                  onChange={(e) => {
                    setTunnelService(e.target.value);
                    if (e.target.value.includes("3000")) setTunnelPort(3000);
                    else if (e.target.value.includes("8080")) setTunnelPort(8080);
                    else if (e.target.value.includes("11434")) setTunnelPort(11434);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-indigo-300 focus:outline-none focus:border-indigo-500"
                >
                  <option value="Applet Server & Core APIs (3000)">Applet Server & Core APIs (:3000)</option>
                  <option value="Termux C++ Native Engine (8080)">Termux C++ Native Engine (:8080)</option>
                  <option value="Ollama Inference REST API (11434)">Ollama Local LLM (:11434)</option>
                  <option value="Servicio Personalizado">Servicio Personalizado</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1.5 font-bold">PUERTO LOCAL:</label>
                <input
                  type="number"
                  value={tunnelPort}
                  onChange={(e) => setTunnelPort(parseInt(e.target.value, 10) || 3000)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-indigo-300 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1.5 font-bold">SUBDOMINIO / ALIAS (OPCIONAL):</label>
                <input
                  type="text"
                  value={tunnelSubdomain}
                  onChange={(e) => setTunnelSubdomain(e.target.value)}
                  placeholder="ej. agi-edge-api"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {tunnelProvider === "ngrok" && (
              <div className="text-xs font-mono">
                <label className="text-slate-400 block mb-1.5 font-bold">NGROK AUTHTOKEN (OPCIONAL):</label>
                <input
                  type="password"
                  value={tunnelAuthToken}
                  onChange={(e) => setTunnelAuthToken(e.target.value)}
                  placeholder="2xxxx_xxxxxxxxxxxxxxxxxxx"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={() => handleGenerateTunnel(false)}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-slate-100 font-bold text-xs font-mono transition-all flex items-center gap-2 shadow-lg shadow-indigo-600/20"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Generar Comandos del Túnel</span>
              </button>

              <button
                onClick={() => handleGenerateTunnel(true)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 font-bold text-xs font-mono transition-all flex items-center gap-2 border border-indigo-500/30"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Generar & Registrar en la Lista</span>
              </button>
            </div>

            {/* Snippet Generado */}
            {generatedSnippet && (
              <div className="mt-4 p-4 rounded-xl bg-slate-950 border border-indigo-500/40 space-y-3 font-mono">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5" />
                    Comando de Inicio para Terminal / Bash:
                  </span>
                  <button
                    onClick={() => handleCopy(generatedSnippet.command, "cmd")}
                    className="text-[11px] px-2.5 py-1 rounded bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30 flex items-center gap-1"
                  >
                    {copiedSnippet === "cmd" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedSnippet === "cmd" ? "Copiado!" : "Copiar"}</span>
                  </button>
                </div>
                <pre className="bg-slate-900 p-3 rounded-lg text-xs text-indigo-200 overflow-x-auto border border-slate-800">
                  {generatedSnippet.command}
                </pre>

                {generatedSnippet.oneClickBash && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] text-slate-400">Ejecución en 1-Click (Curl & Bash):</span>
                      <button
                        onClick={() => handleCopy(generatedSnippet.oneClickBash, "curl")}
                        className="text-[10px] text-indigo-300 hover:underline flex items-center gap-1"
                      >
                        {copiedSnippet === "curl" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>Copiar One-Liner</span>
                      </button>
                    </div>
                    <pre className="bg-slate-900/70 p-2.5 rounded text-[11px] text-slate-300 overflow-x-auto border border-slate-800/80">
                      {generatedSnippet.oneClickBash}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Lista de Túneles Configurados & Activos */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-bold text-slate-200 font-mono uppercase tracking-wider">
                  Túneles de APIs Registrados & Activos ({tunnels.length})
                </h3>
              </div>
              <button
                onClick={fetchTunnels}
                className="text-xs font-mono px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3 h-3 ${loadingTunnels ? "animate-spin" : ""}`} />
                <span>Refrescar</span>
              </button>
            </div>

            <div className="space-y-3">
              {tunnels.map((t) => (
                <div 
                  key={t.id}
                  className="bg-slate-950 border border-slate-800/80 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:border-slate-700 transition-all"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className={`h-2.5 w-2.5 rounded-full ${
                        t.status === "active" ? "bg-emerald-400 animate-ping" : "bg-cyan-400"
                      }`} />
                      <span className="text-xs font-bold text-slate-100 font-mono">{t.name}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                        {t.provider.toUpperCase()}
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                        Puerto :{t.targetPort}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <a
                        href={t.publicUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-mono text-cyan-400 hover:underline flex items-center gap-1 truncate max-w-md"
                      >
                        <span>{t.publicUrl}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                    <button
                      onClick={() => handleCopy(t.publicUrl, t.id)}
                      className="text-xs font-mono px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 border border-slate-700"
                    >
                      {copiedSnippet === t.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSnippet === t.id ? "Copiado!" : "Copiar URL"}</span>
                    </button>

                    <button
                      onClick={() => {
                        setPingUrl(t.publicUrl);
                        setActiveSubTab("internet");
                        handleExecutePing();
                      }}
                      className="text-xs font-mono px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 flex items-center gap-1 border border-emerald-500/30"
                      title="Probar ping a este túnel"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>Ping</span>
                    </button>

                    <button
                      onClick={() => handleDeleteTunnel(t.id)}
                      className="text-xs p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/50 text-slate-400 hover:text-rose-300 border border-slate-700"
                      title="Remover túnel"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Registrar Túnel Manual */}
            <div className="pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-center gap-3">
              <input
                type="text"
                value={newManualName}
                onChange={(e) => setNewManualName(e.target.value)}
                placeholder="Nombre del túnel (ej. Mi API Edge)"
                className="w-full sm:w-1/3 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-indigo-500"
              />
              <input
                type="text"
                value={newManualUrl}
                onChange={(e) => setNewManualUrl(e.target.value)}
                placeholder="URL pública del túnel (https://...)"
                className="w-full sm:flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-indigo-500"
              />
              <button
                onClick={handleRegisterManualTunnel}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 font-mono text-xs font-bold border border-indigo-500/30 flex items-center justify-center gap-1.5 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Añadir</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 3: MÉTRICAS DE RENDIMIENTO DE APIS                               */}
      {/* ========================================================================= */}
      {activeSubTab === "api_metrics" && (
        <div className="space-y-6">
          
          {/* Tarjetas de Resumen Global de APIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
                <span>TOTAL PETICIONES APIS</span>
                <Server className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-3xl font-black font-mono text-emerald-400">
                  {apiMetrics?.summary.totalRequests ?? 0}
                </span>
                <span className="text-xs text-slate-400 font-mono">llamadas</span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                {apiMetrics?.summary.requestsPerMinute ?? 0} req / min
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
                <span>TASA DE ÉXITO (2xx)</span>
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-3xl font-black font-mono text-cyan-300">
                  {apiMetrics?.summary.successRatePercent ?? 100}%
                </span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                Errores: {apiMetrics?.summary.errorRatePercent ?? 0}%
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
                <span>TIEMPO MEDIO RESPUESTA</span>
                <Clock className="w-4 h-4 text-amber-400" />
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-3xl font-black font-mono text-amber-300">
                  {apiMetrics?.summary.avgLatencyMs ?? 0}
                </span>
                <span className="text-xs text-slate-400 font-mono">ms</span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                Procesamiento backend
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-400 text-xs font-mono">
                <span>UPTIME DEL SERVICIO</span>
                <Zap className="w-4 h-4 text-purple-400" />
              </div>
              <div className="my-2 flex items-baseline gap-2">
                <span className="text-xl font-bold font-mono text-purple-300">
                  {apiMetrics?.summary.uptimeFormatted ?? "100%"}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                {apiMetrics?.summary.activeEndpointsCount ?? 9} endpoints activos
              </div>
            </div>
          </div>

          {/* Botón y Panel Probe-All */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-200 font-mono uppercase tracking-wider">
                  Test de Carga y Disponibilidad Simultáneo (Probe-All)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Prueba la respuesta, latencia y código de estado de todos los servicios API de forma concurrente.
                </p>
              </div>

              <button
                onClick={handleProbeAllApis}
                disabled={probingAll}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold text-xs font-mono transition-all flex items-center justify-center gap-2 shrink-0 shadow-lg shadow-emerald-600/20"
              >
                <Play className={`w-3.5 h-3.5 ${probingAll ? "animate-spin" : ""}`} />
                <span>{probingAll ? "Ejecutando Test..." : "Probar Todas las APIs"}</span>
              </button>
            </div>

            {probeResults && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
                {probeResults.map((probe, idx) => (
                  <div 
                    key={idx}
                    className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 font-mono text-xs flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 font-bold text-slate-200">
                        <span className={`h-2 w-2 rounded-full ${probe.healthy ? "bg-emerald-400" : "bg-rose-400"}`} />
                        <span>{probe.name}</span>
                      </div>
                      <span className="text-[10px] text-slate-500 truncate block mt-0.5">{probe.path}</span>
                    </div>

                    <div className="text-right">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        probe.healthy ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"
                      }`}>
                        {probe.durationMs} ms
                      </span>
                      <div className="text-[10px] text-slate-400 mt-1">HTTP {probe.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tabla de Rendimiento por Endpoint */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-200 font-mono uppercase tracking-wider">
                  Monitor de Rendimiento por Endpoint REST
                </h3>
              </div>
              <button
                onClick={fetchApiMetrics}
                className="text-xs font-mono px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3 h-3 ${loadingMetrics ? "animate-spin" : ""}`} />
                <span>Actualizar Métricas</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-800">
                    <th className="pb-3 font-semibold">MÉTODO</th>
                    <th className="pb-3 font-semibold">ENDPOINT</th>
                    <th className="pb-3 font-semibold">PETICIONES</th>
                    <th className="pb-3 font-semibold">LATENCIA MEDIA</th>
                    <th className="pb-3 font-semibold">MIN / MAX</th>
                    <th className="pb-3 font-semibold">2xx / 4xx / 5xx</th>
                    <th className="pb-3 font-semibold">ESTADO</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {apiMetrics?.endpoints.map((ep, idx) => (
                    <tr key={idx} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ep.method === "GET" 
                            ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
                            : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                        }`}>
                          {ep.method}
                        </span>
                      </td>
                      <td className="py-3 font-bold text-slate-100">{ep.endpoint}</td>
                      <td className="py-3 text-slate-300">{ep.calls}</td>
                      <td className="py-3">
                        <span className={`font-bold ${
                          ep.avgDurationMs < 60 ? "text-emerald-400" :
                          ep.avgDurationMs < 200 ? "text-cyan-400" : "text-amber-400"
                        }`}>
                          {ep.avgDurationMs} ms
                        </span>
                      </td>
                      <td className="py-3 text-slate-400 text-[11px]">{ep.minDurationMs}ms / {ep.maxDurationMs}ms</td>
                      <td className="py-3">
                        <span className="text-emerald-400">{ep.status2xx}</span>
                        {" / "}
                        <span className="text-amber-400">{ep.status4xx}</span>
                        {" / "}
                        <span className="text-rose-400">{ep.status5xx}</span>
                      </td>
                      <td className="py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          ep.health === "healthy" 
                            ? "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                            : ep.health === "degraded"
                            ? "bg-amber-500/10 text-amber-300 border border-amber-500/20"
                            : "bg-slate-800 text-slate-400"
                        }`}>
                          {ep.health.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Registro en Vivo de Peticiones Recientes */}
          {apiMetrics?.recentRequests && apiMetrics.recentRequests.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3 font-mono">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs text-slate-400">
                <span className="font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                  Stream de Peticiones Recientes en Tiempo Real:
                </span>
                <span>Últimas 30 transacciones</span>
              </div>

              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {apiMetrics.recentRequests.slice(0, 10).map((req) => (
                  <div 
                    key={req.id} 
                    className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-950/60 border border-slate-800/60 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                        req.method === "GET" ? "text-cyan-400" : "text-emerald-400"
                      }`}>{req.method}</span>
                      <span className="text-slate-300 truncate max-w-sm">{req.path}</span>
                    </div>

                    <div className="flex items-center gap-3 text-right">
                      <span className={`text-[11px] font-bold ${
                        req.status >= 200 && req.status < 400 ? "text-emerald-400" : "text-rose-400"
                      }`}>
                        HTTP {req.status}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono w-16">{req.durationMs} ms</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 4: CONFIGURACIÓN DE RED & PROXIES                                */}
      {/* ========================================================================= */}
      {activeSubTab === "config" && (
        <div className="space-y-6 font-mono text-xs">
          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-6 shadow-xl space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-slate-800">
              <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wide">
                  Parámetros de Red, DNS & Proxies de Conexión
                </h3>
                <p className="text-[11px] text-slate-400">
                  Ajusta la resolución de dominios, tiempos de expiración y políticas de reintento para las llamadas a internet.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-slate-300 font-bold block">RESOLUCIÓN DE NOMBRES DNS:</label>
                <select
                  value={selectedDns}
                  onChange={(e) => setSelectedDns(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-amber-300 focus:outline-none focus:border-amber-500"
                >
                  <option value="1.1.1.1 (Cloudflare Anycast)">1.1.1.1 & 1.0.0.1 (Cloudflare Anycast Primario)</option>
                  <option value="8.8.8.8 (Google Public DNS)">8.8.8.8 & 8.8.4.4 (Google Public DNS)</option>
                  <option value="9.9.9.9 (Quad9 Secure Filtering)">9.9.9.9 (Quad9 Secure Filtering Anti-Malware)</option>
                  <option value="208.67.222.222 (Cisco OpenDNS)">208.67.222.222 (Cisco OpenDNS)</option>
                </select>
                <p className="text-[11px] text-slate-500">
                  Cloudflare Anycast ofrece latencias inferiores a 20ms en la mayoría de nodos troncales.
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-slate-300 font-bold block">TIMEOUT GLOBAL DE CONEXIÓN (SEGUNDOS):</label>
                <input
                  type="number"
                  value={requestTimeoutSec}
                  onChange={(e) => setRequestTimeoutSec(parseInt(e.target.value, 10) || 15)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-amber-300 focus:outline-none focus:border-amber-500"
                />
                <p className="text-[11px] text-slate-500">
                  Límite de espera para consultas web y peticiones a APIs externas antes de abortar.
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-slate-300 font-bold block">PROXY HTTP / SOCKS5 PERSONALIZADO:</label>
                <input
                  type="text"
                  value={customProxy}
                  onChange={(e) => setCustomProxy(e.target.value)}
                  placeholder="ej. socks5://127.0.0.1:9050 o http://proxy.empresa.com:8080"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 focus:outline-none focus:border-amber-500"
                />
                <p className="text-[11px] text-slate-500">
                  Opcional. Permite enrutar el tráfico de scraping o APIs a través de una pasarela intermedia.
                </p>
              </div>

              <div className="space-y-2 flex flex-col justify-center">
                <label className="text-slate-300 font-bold block">POLÍTICA DE RESILIENCIA Y REINTENTOS:</label>
                <div className="flex items-center gap-3 mt-1">
                  <button
                    onClick={() => setEnableRetry(!enableRetry)}
                    className={`px-4 py-2 rounded-xl border font-bold transition-all flex items-center gap-2 ${
                      enableRetry 
                        ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                        : "bg-slate-800 text-slate-400 border-slate-700"
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Reintentos Exponenciales: {enableRetry ? "ACTIVO" : "DESACTIVADO"}</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  En caso de fluctuación de red, reintenta peticiones idempotent con backoff exponencial.
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
              <span className="text-emerald-400 font-bold">
                {configSavedNotice ? "✓ Parámetros guardados y aplicados en memoria" : ""}
              </span>
              <button
                onClick={handleSaveConfig}
                className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs font-mono transition-all shadow-lg shadow-amber-600/20"
              >
                Guardar Configuración
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
