import React, { useState, useEffect, useRef } from "react";
import {
  Cpu,
  HardDrive,
  Activity,
  Zap,
  Wifi,
  WifiOff,
  ChevronDown,
  ChevronUp,
  Download,
  Gauge,
  Sparkles,
  RefreshCw,
  Server,
  Laptop,
  CheckCircle2,
  Trash2,
  Layers,
  ShieldCheck,
  Maximize2,
  Compass,
  Play
} from "lucide-react";
import { clientEdgeEngine, QuaternionResourceMetrics } from "../engine/clientEdgeEngine";
import { ownerFetch } from "../utils/ownerSessionBridge";

interface CloudBackendTelemetry {
  timestamp: number;
  realtime?: {
    ram: {
      usedMB: number;
      totalMB: number;
      freeMB: number;
      usagePercent: number;
      processHeapUsedMB: number;
      processHeapTotalMB: number;
      processRssMB: number;
      externalMB?: number;
      source: string;
    };
    cpu: {
      systemCpuPercent: number;
      processCpuPercent: number;
      effectiveCpuPercent: number;
      stressLevel: "optimal" | "moderate" | "high";
      eventLoopLagMs: number;
      cores: number;
      model: string;
      loadAvg1m: number;
      loadAvg5m: number;
      loadAvg15m: number;
    };
    engineReadiness?: {
      targetFootprintMB: number;
      availableHeadroomMB: number;
      safetyMarginMB: number;
      canRunCpu500MbEngine: boolean;
    };
  };
  sandbox?: {
    containerMemoryLimitMB: number;
    containerMemoryUsedMB?: number;
    containerMemoryFreeMB?: number;
    ramUsagePercent?: number;
    processHeapUsedMB: number;
    processHeapTotalMB: number;
    processRssMB: number;
    vCpuCount: number;
    cpuModel: string;
    realtimeCpuPercent?: number;
    processCpuPercent?: number;
    eventLoopLagMs?: number;
    uptimeSeconds: number;
    recommendation?: string;
  };
}

interface EdgeResourceDrawerProps {
  isEdgeMode: boolean;
  setIsEdgeMode: (val: boolean) => void;
  edgeInferenceCount: number;
  lastEdgeLatencyMs: number;
  onClearCache?: () => void;
}

export const EdgeResourceDrawer: React.FC<EdgeResourceDrawerProps> = ({
  isEdgeMode,
  setIsEdgeMode,
  edgeInferenceCount,
  lastEdgeLatencyMs,
  onClearCache
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [fps, setFps] = useState(60);

  // Real-time Browser CPU Stress (rAF inter-frame delta)
  const [avgFrameDeltaMs, setAvgFrameDeltaMs] = useState<number>(16.7);
  const [peakFrameDeltaMs, setPeakFrameDeltaMs] = useState<number>(16.7);
  const [browserCpuStressPct, setBrowserCpuStressPct] = useState<number>(4);
  const [frameDeltaHistory, setFrameDeltaHistory] = useState<number[]>([]);

  // Real browser hardware metrics state (performance.memory)
  const [hardwareCores, setHardwareCores] = useState<number>(4);
  const [jsHeapUsed, setJsHeapUsed] = useState<number | null>(null);
  const [jsHeapTotal, setJsHeapTotal] = useState<number | null>(null);
  const [jsHeapLimit, setJsHeapLimit] = useState<number | null>(null);
  const [jsHeapLimitMB, setJsHeapLimitMB] = useState<number | null>(null);
  const [memoryApiSupported, setMemoryApiSupported] = useState<boolean>(true);

  // Real-time Cloud Backend RAM & CPU telemetry
  const [cloudTelemetry, setCloudTelemetry] = useState<CloudBackendTelemetry | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const [gpuInfo, setGpuInfo] = useState<string>("WebGL 2.0 (Acelerado por GPU)");
  const [gpuVendor, setGpuVendor] = useState<string>("Genérico");

  const [storageUsageMB, setStorageUsageMB] = useState<number>(0);
  const [storageQuotaGB, setStorageQuotaGB] = useState<number>(0);

  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [networkType, setNetworkType] = useState<string>("4g");
  const [downlinkMbps, setDownlinkMbps] = useState<number | null>(null);
  const [rttMs, setRttMs] = useState<number | null>(null);

  const [swActive, setSwActive] = useState<boolean>(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);

  const [benchmarkRunning, setBenchmarkRunning] = useState(false);
  const [benchmarkScore, setBenchmarkScore] = useState<number | null>(null);

  const [quaternionMetrics, setQuaternionMetrics] = useState<QuaternionResourceMetrics>(() =>
    clientEdgeEngine.getQuaternionResourceMetrics()
  );
  const [qrnnPulseRunning, setQrnnPulseRunning] = useState(false);

  // Sandbox FSS + QNSS CPU Models State (PWA -> Sandbox Downloader & Fragmenter)
  const [sandboxModels, setSandboxModels] = useState<any[]>([]);
  const [activeSandboxModelId, setActiveSandboxModelId] = useState<string | null>(null);
  const [sandboxInstallProgress, setSandboxInstallProgress] = useState<{
    inProgress: boolean;
    modelId: string | null;
    stage: string;
    progressPercent: number;
    downloadedMB: number;
    totalMB: number;
    message: string;
    error: string | null;
  } | null>(null);
  const [sandboxActionError, setSandboxActionError] = useState<string | null>(null);
  const [sandboxProbeRunning, setSandboxProbeRunning] = useState(false);
  const [sandboxProbeResult, setSandboxProbeResult] = useState<{
    modelName: string;
    ramPeakMB: number;
    totalMs: number;
    fssFragmentsCount: number;
    response: string;
  } | null>(null);

  const fetchSandboxModels = async () => {
    try {
      const res = await ownerFetch("/api/axioma/native/models");
      if (!res.ok) return;
      const data = await res.json();
      if (data.success) {
        setSandboxModels(Array.isArray(data.catalog) ? data.catalog : []);
        setActiveSandboxModelId(data.activeModelId || null);
        if (data.installProgress) {
          setSandboxInstallProgress(data.installProgress);
          if (data.installProgress.error) {
            setSandboxActionError(data.installProgress.error);
          }
        }
      }
    } catch {
      // ignore transient network errors
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    void fetchSandboxModels();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !sandboxInstallProgress?.inProgress) return;
    const poll = setInterval(() => {
      void fetchSandboxModels();
    }, 700);
    return () => clearInterval(poll);
  }, [isOpen, sandboxInstallProgress?.inProgress]);

  // Suscripción en tiempo real a telemetría RAM/CPU del Motor de Cuaterniones V2 cuando el drawer está abierto
  useEffect(() => {
    if (!isOpen) return;
    const unsub = clientEdgeEngine.subscribeQuaternionResourceMetrics((metrics) => {
      setQuaternionMetrics(metrics);
    });
    return () => unsub();
  }, [isOpen]);

  // FPS & rAF Inter-Frame CPU Stress Counter Refs
  const frameCountRef = useRef(0);
  const lastWindowTimeRef = useRef(performance.now());
  const prevFrameTimeRef = useRef(performance.now());
  const frameDeltasRef = useRef<number[]>([]);
  const windowPeakDeltaRef = useRef<number>(16.7);

  // Real FPS + requestAnimationFrame Inter-Frame Time CPU Stress Probe
  useEffect(() => {
    let animId: number;
    const loop = (now: number) => {
      const frameDelta = Math.max(0.5, now - prevFrameTimeRef.current);
      prevFrameTimeRef.current = now;

      frameCountRef.current++;
      if (frameDelta > windowPeakDeltaRef.current) {
        windowPeakDeltaRef.current = frameDelta;
      }

      const buf = frameDeltasRef.current;
      buf.push(frameDelta);
      if (buf.length > 24) buf.shift();

      const windowElapsed = now - lastWindowTimeRef.current;
      if (windowElapsed >= 500) {
        const measuredFps = Math.round((frameCountRef.current * 1000) / windowElapsed);
        setFps(measuredFps);

        const avgDelta =
          buf.reduce((acc, val) => acc + val, 0) / Math.max(1, buf.length);
        const peakDelta = windowPeakDeltaRef.current;

        // Baseline ~16.67ms (60Hz) or adaptive idle frame budget; excess frame time indicates main-thread CPU stress
        const targetBudgetMs = 16.67;
        const avgExcessMs = Math.max(0, avgDelta - targetBudgetMs);
        const peakExcessMs = Math.max(0, peakDelta - targetBudgetMs);
        const rawStress = Math.min(
          100,
          Math.max(
            2,
            (avgExcessMs / 25) * 68 + (peakExcessMs / 55) * 32 + (avgDelta > 18 ? 6 : 2)
          )
        );

        setAvgFrameDeltaMs(Number(avgDelta.toFixed(1)));
        setPeakFrameDeltaMs(Number(peakDelta.toFixed(1)));
        setBrowserCpuStressPct(Math.round(rawStress));
        setFrameDeltaHistory([...buf.slice(-18)]);

        frameCountRef.current = 0;
        windowPeakDeltaRef.current = 16.7;
        lastWindowTimeRef.current = now;
      }
      animId = requestAnimationFrame(loop);
    };
    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, []);

  // Inspect Real Browser Hardware & Memory
  useEffect(() => {
    // 1. CPU Cores
    if (navigator.hardwareConcurrency) {
      setHardwareCores(navigator.hardwareConcurrency);
    }

    // 2. Real WebGL / GPU Inspection
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
      if (gl) {
        const debugInfo = (gl as any).getExtension("WEBGL_debug_renderer_info");
        if (debugInfo) {
          const renderer = (gl as any).getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
          const vendor = (gl as any).getParameter(debugInfo.UNMASKED_VENDOR_WEBGL);
          if (renderer) setGpuInfo(renderer);
          if (vendor) setGpuVendor(vendor);
        } else {
          setGpuInfo("WebGL 2.0 / Aceleración por Hardware");
        }
      }
    } catch (e) {
      console.warn("GPU WebGL probe fallback:", e);
    }

    // 3. Online/Offline & Connection
    const updateOnline = () => setIsOnline(navigator.onLine);
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);

    const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    if (conn) {
      const updateConn = () => {
        if (conn.effectiveType) setNetworkType(conn.effectiveType);
        if (conn.downlink) setDownlinkMbps(conn.downlink);
        if (conn.rtt) setRttMs(conn.rtt);
      };
      updateConn();
      if (conn.addEventListener) conn.addEventListener("change", updateConn);
    }

    // 4. Service Worker Registration status
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (reg && reg.active) {
          setSwActive(true);
        }
      });
    }

    // 5. PWA Install Prompt Handler
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  // Poll Browser RAM (performance.memory) + Storage + Cloud Backend (/api/system/resources)
  useEffect(() => {
    const updateMetrics = async () => {
      // 1. Browser performance.memory API (Chromium / Edge / Android WebView)
      const mem = (performance as any).memory;
      if (mem && typeof mem.usedJSHeapSize === "number") {
        setMemoryApiSupported(true);
        setJsHeapUsed(Math.round(mem.usedJSHeapSize / (1024 * 1024)));
        setJsHeapTotal(Math.round(mem.totalJSHeapSize / (1024 * 1024)));
        setJsHeapLimitMB(Math.round(mem.jsHeapSizeLimit / (1024 * 1024)));
        setJsHeapLimit(Math.round((mem.jsHeapSizeLimit / (1024 * 1024 * 1024)) * 10) / 10);
      } else {
        setMemoryApiSupported(false);
      }

      // 2. Storage Estimate API
      if (navigator.storage && navigator.storage.estimate) {
        try {
          const estimate = await navigator.storage.estimate();
          if (estimate.usage !== undefined) {
            setStorageUsageMB(Math.round(estimate.usage / (1024 * 1024) * 10) / 10);
          }
          if (estimate.quota !== undefined) {
            setStorageQuotaGB(Math.round(estimate.quota / (1024 * 1024 * 1024) * 10) / 10);
          }
        } catch {
          // ignore
        }
      }

      // 3. Real-time Cloud Backend RAM & CPU (/api/system/resources)
      try {
        const res = await ownerFetch("/api/system/resources");
        if (res.ok) {
          const data: CloudBackendTelemetry = await res.json();
          setCloudTelemetry(data);
          setCloudError(null);
        } else {
          setCloudError(`HTTP ${res.status}`);
        }
      } catch (err: any) {
        setCloudError(err?.message || "Sin conexión al backend");
      }
    };

    void updateMetrics();
    const interval = setInterval(updateMetrics, isOpen ? 1200 : 3000);
    return () => clearInterval(interval);
  }, [isOpen]);

  // Trigger PWA Install
  const handleInstallPWA = async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === "accepted") {
        setDeferredInstallPrompt(null);
      }
    }
  };

  // Run Real Edge CPU Benchmark
  const runEdgeBenchmark = () => {
    setBenchmarkRunning(true);
    setBenchmarkScore(null);

    setTimeout(() => {
      const start = performance.now();
      let sum = 0;
      for (let i = 0; i < 5000000; i++) {
        sum += Math.sqrt(i) * Math.sin(i);
      }
      const duration = performance.now() - start;
      const score = Math.round((10000 / Math.max(duration, 1)) * (hardwareCores / 4));
      setBenchmarkScore(score);
      setBenchmarkRunning(false);
    }, 50);
  };

  const ramPercentage =
    jsHeapUsed !== null && jsHeapLimitMB && jsHeapLimitMB > 0
      ? Math.min(100, Math.max(1, Math.round((jsHeapUsed / jsHeapLimitMB) * 100)))
      : 15;

  const browserStressLabel =
    browserCpuStressPct >= 70
      ? "ALTO ESTRÉS"
      : browserCpuStressPct >= 35
      ? "MODERADO"
      : "ÓPTIMO";

  const cloudRam = cloudTelemetry?.realtime?.ram;
  const cloudCpu = cloudTelemetry?.realtime?.cpu;
  const cloudReady = cloudTelemetry?.realtime?.engineReadiness;

  return (
    <div className="fixed bottom-4 right-4 z-50 font-sans">
      {/* Floating Toggle Pill Button when collapsed */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="group relative flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-slate-900/95 hover:bg-slate-800 text-slate-100 border border-emerald-500/50 hover:border-emerald-400 shadow-xl shadow-emerald-950/40 backdrop-blur-md transition-all transform hover:scale-105 cursor-pointer"
        >
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-emerald-400">
            <Cpu className="w-4 h-4 text-emerald-400 animate-pulse" />
            <span>RECURSOS EDGE &amp; NUBE</span>
          </div>
          <span className="hidden sm:inline-flex text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950 text-cyan-300 border border-cyan-500/30">
            NAV {jsHeapUsed !== null ? `${jsHeapUsed}MB` : "N/A"} · {browserCpuStressPct}%
          </span>
          {cloudRam && cloudCpu && (
            <span className="hidden md:inline-flex text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-500/30">
              NUBE {cloudRam.usedMB}MB · {cloudCpu.effectiveCpuPercent}%
            </span>
          )}
          <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-emerald-400 transition-transform" />
        </button>
      )}

      {/* Expanded Floating Drawer Modal Panel */}
      {isOpen && (
        <div className="w-[360px] sm:w-[420px] max-h-[85vh] overflow-y-auto bg-slate-950/95 border border-emerald-500/40 rounded-2xl shadow-2xl shadow-emerald-950/60 backdrop-blur-xl flex flex-col text-slate-100 divide-y divide-slate-800/80 animate-in fade-in slide-in-from-bottom-4 duration-200">
          
          {/* Panel Header */}
          <div className="p-4 bg-slate-900/80 rounded-t-2xl flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                <Gauge className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold font-mono text-slate-100 flex items-center gap-1.5">
                  RECURSOS DE BORDE PWA
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-normal">
                    REAL METRICS
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400 font-mono">
                  Hardware y Cómputo Local en Navegador
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsOpen(false)}
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-100 transition-colors"
            >
              <ChevronDown className="w-5 h-5" />
            </button>
          </div>

          {/* Edge / Cloud Engine Mode Switcher Banner */}
          <div className="p-3.5 bg-slate-900/40">
            <div className="text-[11px] font-mono text-slate-400 mb-2 flex items-center justify-between">
              <span>MODO DE INFERENCIA COGNITIVA:</span>
              <span className="text-emerald-400 font-bold">{isEdgeMode ? "BORDE NAVEGADOR" : "HÍBRIDO SERVIDOR"}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setIsEdgeMode(true)}
                className={`py-2 px-3 rounded-lg text-xs font-mono font-bold flex items-center justify-center gap-1.5 transition-all border ${
                  isEdgeMode
                    ? "bg-emerald-500/20 border-emerald-500/60 text-emerald-300 shadow-md shadow-emerald-950/40"
                    : "bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                <Laptop className="w-3.5 h-3.5" />
                Edge Browser (0ms)
              </button>
              <button
                onClick={() => setIsEdgeMode(false)}
                className={`py-2 px-3 rounded-lg text-xs font-mono font-bold flex items-center justify-center gap-1.5 transition-all border ${
                  !isEdgeMode
                    ? "bg-cyan-500/20 border-cyan-500/60 text-cyan-300 shadow-md shadow-cyan-950/40"
                    : "bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                Híbrido Server
              </button>
            </div>
          </div>

          {/* Real Metrics Section */}
          <div className="p-4 space-y-3.5">
            {/* 0. BACKEND EN LA NUBE (RAM & CPU EN TIEMPO REAL) */}
            <div className="bg-slate-900/90 rounded-xl p-3 border border-cyan-500/40 space-y-2.5 font-mono">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                  <Server className="w-4 h-4 text-cyan-400" />
                  Backend Nube (RAM &amp; CPU Real)
                </span>
                {cloudCpu ? (
                  <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase border ${
                    cloudCpu.stressLevel === "high"
                      ? "bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse"
                      : cloudCpu.stressLevel === "moderate"
                      ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                      : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  }`}>
                    {cloudCpu.stressLevel === "high" ? "ESTRÉS ALTO" : cloudCpu.stressLevel === "moderate" ? "CARGA MEDIA" : "ÓPTIMO"}
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-400">{cloudError || "Consultando..."}</span>
                )}
              </div>

              {cloudRam && cloudCpu ? (
                <>
                  {/* Cloud RAM */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">RAM Contenedor ({cloudRam.source}):</span>
                      <span className="text-cyan-300 font-bold">
                        {cloudRam.usedMB} / {cloudRam.totalMB} MB ({cloudRam.usagePercent}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                      <div
                        className={`h-full transition-all duration-500 ${
                          cloudRam.usagePercent > 85
                            ? "bg-rose-500"
                            : cloudRam.usagePercent > 65
                            ? "bg-amber-400"
                            : "bg-gradient-to-r from-cyan-500 to-emerald-400"
                        }`}
                        style={{ width: `${Math.max(2, Math.min(100, cloudRam.usagePercent))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>Node RSS: {cloudRam.processRssMB} MB (Heap {cloudRam.processHeapUsedMB}/{cloudRam.processHeapTotalMB} MB)</span>
                      <span className="text-emerald-300">Libre: {cloudRam.freeMB} MB</span>
                    </div>
                  </div>

                  {/* Cloud CPU */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">CPU Nube ({cloudCpu.cores} vCPU):</span>
                      <span className="text-emerald-300 font-bold">
                        Sis {cloudCpu.systemCpuPercent}% · Proc {cloudCpu.processCpuPercent}%
                      </span>
                    </div>
                    <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                      <div
                        className={`h-full transition-all duration-500 ${
                          cloudCpu.effectiveCpuPercent > 80
                            ? "bg-rose-500"
                            : cloudCpu.effectiveCpuPercent > 45
                            ? "bg-amber-400"
                            : "bg-gradient-to-r from-emerald-500 to-cyan-400"
                        }`}
                        style={{ width: `${Math.max(2, Math.min(100, cloudCpu.effectiveCpuPercent))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>Load Avg: {cloudCpu.loadAvg1m} / {cloudCpu.loadAvg5m} / {cloudCpu.loadAvg15m}</span>
                      <span>Loop Lag: {cloudCpu.eventLoopLagMs} ms</span>
                    </div>
                  </div>

                  {/* 500 MB CPU Engine Readiness */}
                  {cloudReady && (
                    <div className={`rounded-lg px-2.5 py-1.5 border text-[10px] flex items-center justify-between ${
                      cloudReady.canRunCpu500MbEngine
                        ? "bg-emerald-950/40 border-emerald-500/35 text-emerald-300"
                        : "bg-amber-950/40 border-amber-500/35 text-amber-300"
                    }`}>
                      <span>Margen Motor CPU (~500 MB):</span>
                      <span className="font-bold">
                        {cloudReady.canRunCpu500MbEngine ? "APTO" : "AJUSTADO"} (+{cloudReady.safetyMarginMB} MB)
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-[11px] text-slate-400">
                  {cloudError ? `Error leyendo /api/system/resources: ${cloudError}` : "Sincronizando métricas de la nube..."}
                </div>
              )}
            </div>

            {/* 1. NAVEGADOR: CPU Stress via requestAnimationFrame inter-frame time */}
            <div className="bg-slate-900/80 rounded-xl p-3 border border-emerald-500/30 space-y-2 font-mono">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-slate-200 font-bold">
                  <Cpu className="w-4 h-4 text-emerald-400" />
                  Estrés CPU Navegador (rAF):
                </span>
                <span className={`text-[10px] px-2 py-0.5 rounded font-bold border ${
                  browserCpuStressPct >= 70
                    ? "bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse"
                    : browserCpuStressPct >= 35
                    ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                    : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                }`}>
                  {browserCpuStressPct}% · {browserStressLabel}
                </span>
              </div>

              <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                <div
                  className={`h-full transition-all duration-300 ${
                    browserCpuStressPct >= 70
                      ? "bg-rose-500"
                      : browserCpuStressPct >= 35
                      ? "bg-amber-400"
                      : "bg-gradient-to-r from-emerald-500 to-cyan-400"
                  }`}
                  style={{ width: `${Math.max(3, browserCpuStressPct)}%` }}
                />
              </div>

              {/* Inter-frame latency bars */}
              {frameDeltaHistory.length > 0 && (
                <div className="flex items-end gap-0.5 h-6 pt-1">
                  {frameDeltaHistory.map((dt, idx) => {
                    const heightPct = Math.min(100, Math.max(15, Math.round((dt / 50) * 100)));
                    const barColor =
                      dt > 33 ? "bg-rose-400" : dt > 20 ? "bg-amber-400" : "bg-emerald-400/80";
                    return (
                      <div
                        key={idx}
                        className={`flex-1 rounded-t ${barColor} transition-all duration-150`}
                        style={{ height: `${heightPct}%` }}
                        title={`Frame delta: ${dt.toFixed(1)} ms`}
                      />
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5 text-[10px] text-slate-400 pt-0.5">
                <div>Prom: <span className="text-slate-200 font-bold">{avgFrameDeltaMs} ms</span></div>
                <div>Pico: <span className="text-amber-300 font-bold">{peakFrameDeltaMs} ms</span></div>
                <div className="text-right">Hilos: <span className="text-emerald-300 font-bold">{hardwareCores}</span></div>
              </div>

              <div className="bg-slate-950/70 rounded-lg px-2.5 py-1.5 border border-slate-800 text-[10px] flex items-center justify-between">
                <span className="text-slate-400">Inferencias en Borde:</span>
                <span className="text-emerald-300 font-bold">{edgeInferenceCount} Ejecuciones</span>
              </div>
            </div>

            {/* 2. NAVEGADOR: RAM / performance.memory JS Heap */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <Activity className="w-4 h-4 text-cyan-400" />
                  RAM Heap Navegador (performance.memory):
                </span>
                <span className="font-bold text-cyan-400">
                  {memoryApiSupported && jsHeapUsed !== null
                    ? `${jsHeapUsed} MB / ${jsHeapLimit ?? "?"} GB`
                    : "API no disponible"}
                </span>
              </div>
              <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-800">
                <div
                  className="bg-gradient-to-r from-emerald-500 to-cyan-400 h-full transition-all duration-500"
                  style={{ width: `${ramPercentage}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>
                  Asignado: {jsHeapTotal !== null ? `${jsHeapTotal} MB` : "N/A"}
                  {jsHeapLimitMB !== null ? ` · Límite: ${jsHeapLimitMB} MB` : ""}
                </span>
                <span>Uso Heap: {memoryApiSupported ? `${ramPercentage}%` : "N/A"}</span>
              </div>
            </div>

            {/* 3. GPU Acceleration & Renderer */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <Zap className="w-4 h-4 text-yellow-400" />
                  GPU & Aceleración Gráfica:
                </span>
                <span className="text-[10px] font-bold text-yellow-300">{gpuVendor}</span>
              </div>
              <div className="bg-slate-900/80 rounded-lg p-2.5 border border-slate-800 text-[10px] font-mono text-slate-300 truncate">
                {gpuInfo}
              </div>
            </div>

            {/* 4. Local Storage & IndexedDB Quota */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <HardDrive className="w-4 h-4 text-purple-400" />
                  Almacenamiento Cuota PWA:
                </span>
                <span className="font-bold text-purple-300">
                  {storageUsageMB} MB {storageQuotaGB ? `/ ${storageQuotaGB} GB` : ""}
                </span>
              </div>
              <div className="bg-slate-900/80 rounded-lg p-2.5 border border-slate-800 text-[11px] font-mono flex items-center justify-between">
                <span className="text-slate-400">IndexedDB Persistencia:</span>
                <span className="text-purple-300 font-bold">Activa (Offline OK)</span>
              </div>
            </div>

            {/* 5. Network Speed & RTT */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="flex items-center gap-1.5 text-slate-300">
                  {isOnline ? (
                    <Wifi className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <WifiOff className="w-4 h-4 text-rose-400" />
                  )}
                  Estado de Red PWA:
                </span>
                <span className={`font-bold ${isOnline ? "text-emerald-400" : "text-rose-400"}`}>
                  {isOnline ? "CONECTADO (ONLINE)" : "MODO OFFLINE"}
                </span>
              </div>
              <div className="bg-slate-900/80 rounded-lg p-2.5 border border-slate-800 text-[11px] font-mono grid grid-cols-3 gap-1 text-center">
                <div>
                  <div className="text-slate-400 text-[9px]">TIPO RED</div>
                  <div className="text-slate-200 font-bold uppercase">{networkType}</div>
                </div>
                <div>
                  <div className="text-slate-400 text-[9px]">VELOCIDAD</div>
                  <div className="text-emerald-300 font-bold">
                    {downlinkMbps !== null ? `${downlinkMbps} Mbps` : "N/A"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 text-[9px]">LATENCIA RTT</div>
                  <div className="text-cyan-300 font-bold">
                    {rttMs !== null ? `${rttMs} ms` : "0 ms"}
                  </div>
                </div>
              </div>
            </div>

            {/* 6. Real FPS & Latency */}
            <div className="bg-slate-900/80 rounded-lg p-3 border border-slate-800 grid grid-cols-2 gap-2 text-center font-mono">
              <div>
                <div className="text-[10px] text-slate-400">FPS RENDER NAVEGADOR</div>
                <div className="text-base font-bold text-emerald-400">{fps} FPS</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">LATENCIA INFERENCIA BORDE</div>
                <div className="text-base font-bold text-cyan-400">{lastEdgeLatencyMs} ms</div>
              </div>
            </div>

            {/* 6b. Telemetría en Tiempo Real: Motor de Cuaterniones V2 (QRNN WebWorker) */}
            <div className="bg-slate-900/90 rounded-xl p-3 border border-fuchsia-500/35 space-y-2.5 font-mono">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-fuchsia-300">
                  <Compass className={`w-4 h-4 text-fuchsia-400 ${quaternionMetrics.isQuaternionActive ? "animate-spin" : ""}`} />
                  Telemetría Cuaterniones V2
                </span>
                <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase border ${
                  quaternionMetrics.executionPhase === "training"
                    ? "bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse"
                    : quaternionMetrics.executionPhase === "inferring"
                    ? "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40 animate-pulse"
                    : quaternionMetrics.executionPhase === "suspended"
                    ? "bg-slate-800 text-slate-400 border-slate-700"
                    : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                }`}>
                  {quaternionMetrics.executionPhase}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="bg-slate-950/80 rounded-lg p-2 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">RAM QRNN / JS HEAP</div>
                  <div className="text-fuchsia-300 font-bold">
                    {quaternionMetrics.jsHeapUsedMB !== null ? `${quaternionMetrics.jsHeapUsedMB} MB` : "Restringida"}
                  </div>
                  <div className="text-[9px] text-slate-500">
                    Delta: {quaternionMetrics.ramDeltaMB !== null ? `${quaternionMetrics.ramDeltaMB >= 0 ? "+" : ""}${quaternionMetrics.ramDeltaMB} MB` : "N/A"}
                  </div>
                </div>
                <div className="bg-slate-950/80 rounded-lg p-2 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase">CPU & EVENT LOOP LAG</div>
                  <div className="text-cyan-300 font-bold">
                    {quaternionMetrics.estimatedCpuPercent.toFixed(1)}% ({quaternionMetrics.hardwareConcurrency}T)
                  </div>
                  <div className="text-[9px] text-slate-500">
                    Lag UI: {quaternionMetrics.eventLoopLagMs.toFixed(1)} ms
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Carga CPU estimada</span>
                  <span>{quaternionMetrics.workerActive ? "WebWorker Activo" : "Hilo Asíncrono"}</span>
                </div>
                <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden border border-slate-800">
                  <div
                    className="bg-gradient-to-r from-fuchsia-500 to-cyan-400 h-full transition-all duration-300"
                    style={{ width: `${Math.max(4, Math.min(100, quaternionMetrics.estimatedCpuPercent))}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-center bg-slate-950/70 rounded-lg p-2 border border-slate-800/80 text-[10px]">
                <div>
                  <div className="text-slate-500 text-[9px]">ÉPOCAS / ADAM</div>
                  <div className="text-slate-200 font-bold">{quaternionMetrics.epochsTrained} / {quaternionMetrics.totalSteps}</div>
                </div>
                <div>
                  <div className="text-slate-500 text-[9px]">MSE LOSS</div>
                  <div className="text-emerald-300 font-bold">
                    {quaternionMetrics.lastLoss !== null ? quaternionMetrics.lastLoss.toFixed(4) : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 text-[9px]">CACHÉ PESOS</div>
                  <div className="text-purple-300 font-bold uppercase">{quaternionMetrics.cacheSource}</div>
                </div>
              </div>

              <button
                type="button"
                disabled={qrnnPulseRunning}
                onClick={async () => {
                  setQrnnPulseRunning(true);
                  try {
                    await clientEdgeEngine.thinkWithQuaternionEngine(
                      "telemetria hamiltoniana en espacio cuaternionico",
                      "resource_drawer_probe",
                      undefined,
                      { maxQuaternions: 12, trainEpochs: 1 }
                    );
                  } finally {
                    setQrnnPulseRunning(false);
                  }
                }}
                className="w-full py-1.5 px-2.5 rounded-lg bg-fuchsia-600/25 hover:bg-fuchsia-600/40 border border-fuchsia-500/40 text-fuchsia-200 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Activity className={`w-3.5 h-3.5 ${qrnnPulseRunning ? "animate-spin" : ""}`} />
                <span>{qrnnPulseRunning ? "Ejecutando ciclo QRNN V2..." : "Probar Ciclo QRNN V2 en Vivo"}</span>
              </button>
            </div>

            {/* 7. Realistic Sandbox Models (Download -> Fragment FSS -> Run QNSS CPU) */}
            <div className="space-y-2.5 pt-2 border-t border-slate-800/50">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="flex items-center gap-1.5 text-slate-300 font-semibold">
                  <Layers className="w-4 h-4 text-emerald-400" />
                  Modelos Sandbox (FSS + QNSS CPU):
                </span>
                {sandboxInstallProgress?.inProgress ? (
                  <span className="text-[10px] text-cyan-400 font-bold animate-pulse">
                    {sandboxInstallProgress.stage.toUpperCase()} {Math.round(sandboxInstallProgress.progressPercent || 0)}%
                  </span>
                ) : activeSandboxModelId ? (
                  <span className="text-[10px] text-emerald-400 font-bold truncate max-w-[130px]" title={activeSandboxModelId}>
                    {activeSandboxModelId}
                  </span>
                ) : null}
              </div>

              {sandboxInstallProgress?.inProgress && (
                <div className="bg-cyan-950/30 border border-cyan-500/30 rounded-lg p-2 space-y-1.5 font-mono">
                  <div className="flex items-center justify-between text-[10px] text-cyan-200">
                    <span className="truncate pr-2">{sandboxInstallProgress.message}</span>
                    <span className="font-bold shrink-0">{sandboxInstallProgress.progressPercent}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300"
                      style={{ width: `${Math.max(4, Math.min(100, sandboxInstallProgress.progressPercent || 0))}%` }}
                    />
                  </div>
                </div>
              )}

              {sandboxActionError && (
                <div className="bg-rose-950/30 border border-rose-500/35 rounded-lg p-2 text-[10px] font-mono text-rose-300">
                  {sandboxActionError}
                </div>
              )}

              <div className="space-y-2">
                {sandboxModels.map((model) => {
                  const isInstallingThis =
                    sandboxInstallProgress?.inProgress && sandboxInstallProgress.modelId === model.id;
                  const anyInstallBusy = Boolean(sandboxInstallProgress?.inProgress);
                  const pct = isInstallingThis ? sandboxInstallProgress?.progressPercent || 0 : 0;

                  return (
                    <div
                      key={model.id}
                      className={`bg-slate-900/80 rounded-lg p-2.5 border flex flex-col gap-1.5 relative overflow-hidden ${
                        model.active
                          ? "border-emerald-500/50 bg-emerald-950/15"
                          : "border-slate-800"
                      }`}
                    >
                      {isInstallingThis && (
                        <div
                          className="absolute inset-y-0 left-0 bg-cyan-500/10 pointer-events-none transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      )}

                      <div className="flex justify-between items-start gap-2 z-10">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-200">{model.name}</span>
                            {model.recommended && !model.ready && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono">
                                RECOMENDADO
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                            {model.description}
                          </div>
                        </div>
                        <div className="text-right font-mono shrink-0">
                          <div className="text-[10px] text-slate-300 font-bold">{model.ggufSizeMb} MB</div>
                          <div className="text-[9px] text-emerald-400">~{model.estimatedRamMb} MB RAM</div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 z-10 pt-1">
                        <div className="flex items-center gap-1.5 flex-wrap font-mono">
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                            {model.quantization}
                          </span>
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-400 border border-slate-700/70">
                            CPU FSS
                          </span>
                          {model.ready && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                              {model.fragmentCount} frag · {model.diskMB} MB
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {model.ready && !model.active && (
                            <button
                              type="button"
                              title="Eliminar fragmentos de disco sandbox"
                              disabled={anyInstallBusy}
                              onClick={async () => {
                                setSandboxActionError(null);
                                try {
                                  const res = await ownerFetch(
                                    `/api/axioma/native/models/${encodeURIComponent(model.id)}`,
                                    { method: "DELETE" }
                                  );
                                  const data = await res.json();
                                  if (!data.success) setSandboxActionError(data.error || "Error eliminando");
                                  await fetchSandboxModels();
                                } catch (e: any) {
                                  setSandboxActionError(e?.message || "Error eliminando modelo");
                                }
                              }}
                              className="p-1 rounded bg-slate-800 hover:bg-rose-950/60 text-slate-400 hover:text-rose-300 border border-slate-700 transition-colors disabled:opacity-40"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={anyInstallBusy || model.active}
                            onClick={async () => {
                              setSandboxActionError(null);
                              setSandboxProbeResult(null);
                              try {
                                if (model.ready) {
                                  const res = await ownerFetch("/api/axioma/native/models/activate", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ modelId: model.id }),
                                  });
                                  const data = await res.json();
                                  if (!data.success) {
                                    setSandboxActionError(data.error || "No se pudo activar el modelo");
                                  }
                                } else {
                                  const res = await ownerFetch("/api/axioma/native/models/install", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ modelId: model.id }),
                                  });
                                  const data = await res.json();
                                  if (!res.ok || !data.success) {
                                    setSandboxActionError(data.error || "Error descargando/fragmentando");
                                  }
                                }
                                await fetchSandboxModels();
                              } catch (e: any) {
                                setSandboxActionError(e?.message || "Error conectando con sandbox");
                              }
                            }}
                            className={`px-2 py-1 text-[10px] font-bold rounded flex items-center gap-1 transition-colors font-mono ${
                              model.active
                                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                : model.ready
                                  ? "bg-teal-600/25 hover:bg-teal-600/40 text-teal-200 border border-teal-500/40"
                                  : isInstallingThis
                                    ? "bg-cyan-600/25 text-cyan-200 border border-cyan-500/40"
                                    : "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-40"
                            }`}
                          >
                            {model.active ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                ACTIVO QNSS
                              </>
                            ) : model.ready ? (
                              <>
                                <Play className="w-3 h-3" />
                                ACTIVAR FSS
                              </>
                            ) : isInstallingThis ? (
                              <>
                                <RefreshCw className="w-3 h-3 animate-spin" />
                                {pct}%
                              </>
                            ) : (
                              <>
                                <Download className="w-3 h-3" />
                                DESCARGAR + FSS
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {activeSandboxModelId && (
                <div className="space-y-1.5 pt-1">
                  <button
                    type="button"
                    disabled={sandboxProbeRunning || Boolean(sandboxInstallProgress?.inProgress)}
                    onClick={async () => {
                      setSandboxProbeRunning(true);
                      setSandboxActionError(null);
                      try {
                        const res = await ownerFetch("/api/think/axioma_native", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            modelId: activeSandboxModelId,
                            query: "Explica brevemente en una frase qué es la memoria cuaterniónica 4D.",
                            maxTokens: 36,
                            temp: 0.3,
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok || !data.success) {
                          setSandboxActionError(data.error || "Error ejecutando inferencia en QNSS");
                        } else if (data.native_telemetry) {
                          setSandboxProbeResult({
                            modelName: data.native_telemetry.modelName,
                            ramPeakMB: data.native_telemetry.ramPeakMB,
                            totalMs: data.native_telemetry.totalMs,
                            fssFragmentsCount: data.native_telemetry.fssFragmentsCount,
                            response: data.response,
                          });
                        }
                      } catch (e: any) {
                        setSandboxActionError(e?.message || "Fallo al probar QNSS");
                      } finally {
                        setSandboxProbeRunning(false);
                      }
                    }}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold font-mono flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <Play className={`w-3.5 h-3.5 ${sandboxProbeRunning ? "animate-pulse" : ""}`} />
                    <span>
                      {sandboxProbeRunning
                        ? `Inferiendo en QNSS/FSS (${activeSandboxModelId})...`
                        : `Probar ${activeSandboxModelId} en QNSS + FSS`}
                    </span>
                  </button>

                  {sandboxProbeResult && (
                    <div className="bg-slate-950/90 border border-emerald-500/30 rounded-lg p-2 text-[10px] font-mono space-y-1">
                      <div className="flex items-center justify-between text-emerald-300 font-bold">
                        <span>{sandboxProbeResult.modelName}</span>
                        <span>
                          {sandboxProbeResult.ramPeakMB} MB RAM · {sandboxProbeResult.totalMs} ms ·{" "}
                          {sandboxProbeResult.fssFragmentsCount} frag FSS
                        </span>
                      </div>
                      <p className="text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {sandboxProbeResult.response}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* PWA & Actions Footer */}
          <div className="p-4 bg-slate-900/60 rounded-b-2xl space-y-2.5 font-mono">
            {/* Service Worker Status */}
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className={`w-3.5 h-3.5 ${swActive ? "text-emerald-400" : "text-slate-500"}`} />
                PWA Service Worker:
              </span>
              <span className={swActive ? "text-emerald-400 font-bold" : "text-amber-400"}>
                {swActive ? "REGISTRADO Y ACTIVO" : "EN SEGUNDO PLANO"}
              </span>
            </div>

            {/* Install PWA Button if prompt available */}
            {deferredInstallPrompt && (
              <button
                onClick={handleInstallPWA}
                className="w-full py-2.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/50 transition-all"
              >
                <Download className="w-4 h-4" />
                INSTALAR PWA EN EL DISPOSITIVO (DESKTOP / MOBILE)
              </button>
            )}

            {/* Benchmarking & Clear Cache */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={runEdgeBenchmark}
                disabled={benchmarkRunning}
                className="py-2 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-emerald-500/50 text-slate-200 text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Sparkles className={`w-3.5 h-3.5 text-yellow-400 ${benchmarkRunning ? "animate-spin" : ""}`} />
                {benchmarkRunning ? "Testeando..." : "Test Speed Edge"}
              </button>

              {onClearCache && (
                <button
                  onClick={onClearCache}
                  className="py-2 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-rose-500/50 text-rose-300 text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Limpiar Cache
                </button>
              )}
            </div>

            {benchmarkScore !== null && (
              <div className="text-center text-xs text-yellow-300 font-bold bg-yellow-950/30 border border-yellow-500/30 rounded-lg p-1.5">
                ⚡ Score de Cómputo Borde: {benchmarkScore} pts
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
