import React, { useState, useEffect } from "react";
import {
  Brain,
  Sparkles,
  Server,
  Settings,
  Check,
  Globe,
  Cpu,
  Key,
  Database,
  Layers,
  AlertTriangle,
  Terminal,
  Zap,
  ShieldCheck,
  Compass,
  CheckCircle2,
  RefreshCw,
  Shuffle
} from "lucide-react";

export type InferenceProvider = "local" | "quaternion" | "axioma_native" | "google" | "openai" | "openrouter" | "edge" | "auto" | "termux" | "huggingface" | "nube_propia";

export interface OpenAiConfig {
  endpointUrl: string;
  apiKey: string;
  modelName: string;
}

export interface OpenRouterConfig {
  apiKey: string;
  modelName: string;
  siteUrl?: string;
  siteName?: string;
}

export const DEFAULT_OPENROUTER_CONFIG: OpenRouterConfig = {
  apiKey: "",
  modelName: "openrouter/free",
  siteUrl: typeof window !== "undefined" ? window.location.origin : "https://ais-dev-kq3uj2tsivrxjpbtll25jf-747010249607.us-east1.run.app",
  siteName: "Cognitive AGI v7.0"
};

import { LocalEngineAutoDetector } from "./LocalEngineAutoDetector";
import { safeStorage } from "../utils/safeStorage";
import { ownerFetch } from "../utils/ownerSessionBridge";

export interface InferenceProviderSelectorProps {
  currentProvider: InferenceProvider;
  currentProviders?: InferenceProvider[];
  onProviderChange: (provider: InferenceProvider) => void;
  onProvidersChange?: (providers: InferenceProvider[]) => void;
  geminiModel: string;
  onGeminiModelChange: (model: string) => void;
  openAiConfig: OpenAiConfig;
  onOpenAiConfigChange: (config: OpenAiConfig) => void;
  openRouterConfig?: OpenRouterConfig;
  onOpenRouterConfigChange?: (config: OpenRouterConfig) => void;
  geminiCustomKey?: string;
  onGeminiCustomKeyChange?: (key: string) => void;
  onAutoConfigure?: () => void;
  autoLocalInteraction?: boolean;
  onAutoLocalInteractionChange?: (enabled: boolean) => void;
  onOpenTermuxGuide?: () => void;
  totalFilterActive?: boolean;
  onTotalFilterChange?: (active: boolean) => void;
  blendInferencesMode?: boolean;
  onBlendInferencesChange?: (enabled: boolean) => void;
}

export const InferenceProviderSelector: React.FC<InferenceProviderSelectorProps> = ({
  currentProvider,
  currentProviders,
  onProviderChange,
  onProvidersChange,
  geminiModel,
  onGeminiModelChange,
  openAiConfig,
  onOpenAiConfigChange,
  openRouterConfig = DEFAULT_OPENROUTER_CONFIG,
  onOpenRouterConfigChange = (_config: OpenRouterConfig) => {},
  onAutoConfigure,
  geminiCustomKey = "",
  onGeminiCustomKeyChange,
  autoLocalInteraction = true,
  onAutoLocalInteractionChange = () => {},
  onOpenTermuxGuide,
  totalFilterActive = false,
  onTotalFilterChange = (_active: boolean) => {},
  blendInferencesMode = false,
  onBlendInferencesChange = (_enabled: boolean) => {}
}) => {
  // Normalize active providers set
  const activeProviders: InferenceProvider[] = currentProviders && currentProviders.length > 0 
    ? currentProviders 
    : [currentProvider];

  const [termuxExclusive, setTermuxExclusive] = useState(() => {
    return safeStorage.getItem("cognitive_termux_exclusive") === "true";
  });

  const isProviderActive = (p: InferenceProvider) => activeProviders.includes(p);

  const toggleProvider = (p: InferenceProvider) => {
    if (termuxExclusive) {
      // Bloqueado en modo exclusivo Termux
      return;
    }
    let newProviders: InferenceProvider[];
    if (activeProviders.includes(p)) {
      if (activeProviders.length > 1) {
        newProviders = activeProviders.filter(item => item !== p);
      } else {
        // Keep at least one provider active
        newProviders = [p];
      }
    } else {
      newProviders = [...activeProviders, p];
    }

    if (onProvidersChange) {
      onProvidersChange(newProviders);
    }
    // Set first active provider as primary
    onProviderChange(newProviders[0]);
  };

  const toggleTermuxExclusive = () => {
    const newVal = !termuxExclusive;
    setTermuxExclusive(newVal);
    safeStorage.setItem("cognitive_termux_exclusive", newVal ? "true" : "false");
    
    if (newVal) {
      if (onProvidersChange) {
        onProvidersChange(["termux"]);
      }
      onProviderChange("termux");
    } else {
      if (onProvidersChange) {
        onProvidersChange(["local"]);
      }
      onProviderChange("local");
    }
  };

  useEffect(() => {
    const isOnlyTermux = activeProviders.length === 1 && activeProviders[0] === "termux";
    if (isOnlyTermux) {
      setTermuxExclusive(true);
      safeStorage.setItem("cognitive_termux_exclusive", "true");
    } else {
      setTermuxExclusive(false);
      safeStorage.setItem("cognitive_termux_exclusive", "false");
    }
  }, [currentProviders, currentProvider]);
  const [geminiBypass, setGeminiBypass] = useState(
    () => safeStorage.getItem("cognitive_gemini_bypass") === "true"
  );
  const [showSettings, setShowSettings] = useState(false);
  const [showOpenRouterSettings, setShowOpenRouterSettings] = useState(false);
  const [showNubePropiaSettings, setShowNubePropiaSettings] = useState(false);

  const [nubePropiaConfig, setNubePropiaConfig] = useState(() => {
    try {
      const saved = safeStorage.getItem("cognitive_nube_propia_config");
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      endpointUrl: typeof window !== "undefined" ? window.location.origin : "",
      endpointType: "think" as "think" | "chat_completions",
      apiKey: "",
      modelName: "gpt-4o"
    };
  });

  const [tempNubePropiaUrl, setTempNubePropiaUrl] = useState(nubePropiaConfig.endpointUrl);
  const [tempNubePropiaType, setTempNubePropiaType] = useState<"think" | "chat_completions">(nubePropiaConfig.endpointType);
  const [tempNubePropiaApiKey, setTempNubePropiaApiKey] = useState(nubePropiaConfig.apiKey);
  const [tempNubePropiaModel, setTempNubePropiaModel] = useState(nubePropiaConfig.modelName);

  const handleSaveNubePropiaConfig = () => {
    const newConfig = {
      endpointUrl: tempNubePropiaUrl,
      endpointType: tempNubePropiaType,
      apiKey: tempNubePropiaApiKey,
      modelName: tempNubePropiaModel
    };
    setNubePropiaConfig(newConfig);
    safeStorage.setItem("cognitive_nube_propia_config", JSON.stringify(newConfig));
    setShowNubePropiaSettings(false);
  };

  const toggleBypass = () => {
    const newVal = !geminiBypass;
    setGeminiBypass(newVal);
    safeStorage.setItem("cognitive_gemini_bypass", newVal.toString());
    if (newVal && currentProvider === "google") {
      onProviderChange("local");
    }
  };
  const [tempConfig, setTempConfig] = useState<OpenAiConfig>(openAiConfig);
  const [tempOpenRouterConfig, setTempOpenRouterConfig] = useState<OpenRouterConfig>(openRouterConfig);
  const [isTestingOpenRouter, setIsTestingOpenRouter] = useState(false);
  const [openRouterTestResult, setOpenRouterTestResult] = useState<{ success: boolean; msg: string; latency?: number } | null>(null);

  const [tempGeminiKey, setTempGeminiKey] = useState<string>(geminiCustomKey);
  const [tempGeminiModel, setTempGeminiModel] = useState<string>(geminiModel);
  const [showGeminiSettings, setShowGeminiSettings] = useState(false);

  useEffect(() => {
    setTempConfig(openAiConfig);
    setTempOpenRouterConfig(openRouterConfig);
    setTempGeminiKey(geminiCustomKey);
    setTempGeminiModel(geminiModel);
    setTempNubePropiaUrl(nubePropiaConfig.endpointUrl);
    setTempNubePropiaType(nubePropiaConfig.endpointType);
    setTempNubePropiaApiKey(nubePropiaConfig.apiKey);
    setTempNubePropiaModel(nubePropiaConfig.modelName);
  }, [openAiConfig, openRouterConfig, geminiModel, geminiCustomKey, nubePropiaConfig]);

  const handleSaveConfig = () => {
    onOpenAiConfigChange(tempConfig);
    setShowSettings(false);
  };

  const handleSaveOpenRouterConfig = () => {
    onOpenRouterConfigChange(tempOpenRouterConfig);
    setShowOpenRouterSettings(false);
  };

  const testOpenRouterConnection = async () => {
    setIsTestingOpenRouter(true);
    setOpenRouterTestResult(null);
    try {
      const res = await ownerFetch("/api/openrouter/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: tempOpenRouterConfig.apiKey,
          modelName: tempOpenRouterConfig.modelName,
          siteUrl: tempOpenRouterConfig.siteUrl,
          siteName: tempOpenRouterConfig.siteName
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setOpenRouterTestResult({
          success: true,
          msg: `¡Conexión exitosa! (${data.latencyMs}ms) Respuesta: "${data.message}"`,
          latency: data.latencyMs
        });
      } else {
        setOpenRouterTestResult({
          success: false,
          msg: data.error || "Error al verificar conexión con OpenRouter"
        });
      }
    } catch (e: any) {
      setOpenRouterTestResult({
        success: false,
        msg: e.message || "Fallo en la llamada de red a OpenRouter"
      });
    } finally {
      setIsTestingOpenRouter(false);
    }
  };
  
  const handleSaveGeminiConfig = () => {
    if (onGeminiCustomKeyChange) onGeminiCustomKeyChange(tempGeminiKey);
    onGeminiModelChange(tempGeminiModel);
    setShowGeminiSettings(false);
  };

  return (
    <div className="relative font-mono">
      {/* Selector Pill Buttons */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-900/90 border border-slate-800 shadow-inner">
        {/* Toggle Modo Exclusivo Termux */}
        <button
          id="btn-termux-exclusive-mode"
          onClick={toggleTermuxExclusive}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
            termuxExclusive
              ? "bg-gradient-to-r from-amber-500/25 to-orange-500/25 text-amber-300 border border-amber-500/60 shadow-md shadow-amber-950/50 animate-pulse font-mono"
              : "bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-slate-700/50"
          }`}
          title="CONEXIÓN SOBERANA TERMUX: Fuerza el canal de inferencia de manera exclusiva y directa a través del WebSocket de Termux, apagando los otros motores para evitar duplicados."
        >
          <Terminal className={`w-3.5 h-3.5 ${termuxExclusive ? "text-amber-400 animate-pulse" : "text-slate-400"}`} />
          <span>{termuxExclusive ? "🔒 Exclusivo Termux [ACTIVO]" : "🔓 Exclusivo Termux"}</span>
          <span className={`w-2 h-2 rounded-full ${termuxExclusive ? "bg-amber-400 shadow-sm shadow-amber-400 animate-ping" : "bg-slate-600"}`} />
        </button>

        {/* Master Total Filter Toggle Button */}
        <button
          id="btn-total-filter"
          onClick={() => !termuxExclusive && onTotalFilterChange && onTotalFilterChange(!totalFilterActive)}
          disabled={termuxExclusive}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
            termuxExclusive
              ? "opacity-30 cursor-not-allowed text-slate-500 bg-slate-800/20 border-transparent"
              : totalFilterActive
                ? "bg-gradient-to-r from-rose-500/30 via-purple-500/30 to-cyan-500/30 text-rose-300 border border-rose-500/60 shadow-md shadow-rose-950/50 animate-pulse"
                : "bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-slate-700/50"
          }`}
          title={
            termuxExclusive
              ? "No disponible en Modo Exclusivo Termux"
              : totalFilterActive
                ? "FILTRO TOTAL AGI ACTIVO: Obliga a cualquier respuesta (Gemini, Termux, Edge, OpenAI) a filtrarse por TODOS los motores del sistema (SNN + Cuaterniones + Paradigmas + IPFS DAG)"
                : "Activar Filtro Total AGI (Pasa las respuestas de cualquier modelo por TODOS los filtros y motores del sistema)"
          }
        >
          <ShieldCheck className={`w-3.5 h-3.5 ${totalFilterActive && !termuxExclusive ? "text-rose-400 animate-spin" : "text-slate-400"}`} />
          <span>{totalFilterActive ? "🛡️ Filtro Total [ACTIVO]" : "🛡️ Filtro Total"}</span>
          <span className={`w-2 h-2 rounded-full ${totalFilterActive && !termuxExclusive ? "bg-rose-400 shadow-sm shadow-rose-400" : "bg-slate-600"}`} />
        </button>

        {/* Master Inference Blend Toggle Button */}
        <button
          id="btn-blend-inferences"
          onClick={() => !termuxExclusive && onBlendInferencesChange && onBlendInferencesChange(!blendInferencesMode)}
          disabled={termuxExclusive}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
            termuxExclusive
              ? "opacity-30 cursor-not-allowed text-slate-500 bg-slate-800/20 border-transparent"
              : blendInferencesMode
                ? "bg-gradient-to-r from-cyan-500/30 via-indigo-500/30 to-purple-500/30 text-cyan-300 border border-cyan-400/60 shadow-md shadow-cyan-950/50"
                : "bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-slate-700/50"
          }`}
          title={
            termuxExclusive
              ? "No disponible en Modo Exclusivo Termux"
              : blendInferencesMode
                ? "FUSIÓN MAESTRA ACTIVA: Sintetiza y armoniza todas las inferencias activas en 1 sola respuesta limpia y sin redundancias"
                : "Activar Fusión Maestra: Mezclar todas las inferencias seleccionadas en una sola respuesta unificada"
          }
        >
          <Shuffle className={`w-3.5 h-3.5 ${blendInferencesMode && !termuxExclusive ? "text-cyan-400 animate-pulse" : "text-slate-400"}`} />
          <span>{blendInferencesMode ? "🔀 Mezcla Maestra [1 Sola]" : "🔀 Mezclar en 1"}</span>
          <span className={`w-2 h-2 rounded-full ${blendInferencesMode && !termuxExclusive ? "bg-cyan-400 shadow-sm shadow-cyan-400" : "bg-slate-600"}`} />
        </button>

        {/* Local Graph / SNN Provider */}
        <button
          onClick={() => !termuxExclusive && toggleProvider("local")}
          disabled={termuxExclusive}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
            termuxExclusive
              ? "opacity-35 cursor-not-allowed text-slate-500 bg-slate-800/20 border-transparent"
              : isProviderActive("local")
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 shadow-sm"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
          }`}
          title={termuxExclusive ? "Suspendido en modo Exclusivo Termux" : "Sistema Local de Grafos Reescribibles & Red SNN (Click para activar/desactivar)"}
        >
          <Brain className="w-3.5 h-3.5 text-emerald-400" />
          <span>Local (Grafos)</span>
          {isProviderActive("local") && <Check className="w-3 h-3 text-emerald-400" />}
        </button>

        {/* Motor de Cuaterniones V2 (QRNN Hamilton + WebWorker) */}
        <button
          id="btn-provider-quaternion"
          onClick={() => !termuxExclusive && toggleProvider("quaternion")}
          disabled={termuxExclusive}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
            termuxExclusive
              ? "opacity-35 cursor-not-allowed text-slate-500 bg-slate-800/20 border-transparent"
              : isProviderActive("quaternion")
                ? "bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/50 shadow-sm shadow-fuchsia-500/20"
                : "text-slate-400 hover:text-fuchsia-300 hover:bg-slate-800/50"
          }`}
          title={termuxExclusive ? "Suspendido en modo Exclusivo Termux" : "Motor de Cuaterniones V2 (QRNN Producto de Hamilton + BPTT + Adam en WebWorker)"}
        >
          <Compass className="w-3.5 h-3.5 text-fuchsia-400" />
          <span>Cuaterniones V2</span>
          {isProviderActive("quaternion") && <Check className="w-3 h-3 text-fuchsia-400" />}
        </button>

        {/* AXIOMA-QNSS Native Sandbox CPU + FSS (Qwen2.5-0.5B) */}
        <button
          id="btn-provider-axioma-native"
          onClick={() => !termuxExclusive && toggleProvider("axioma_native")}
          disabled={termuxExclusive}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
            termuxExclusive
              ? "opacity-35 cursor-not-allowed text-slate-500 bg-slate-800/20 border-transparent"
              : isProviderActive("axioma_native")
                ? "bg-teal-500/20 text-teal-300 border border-teal-500/50 shadow-sm shadow-teal-500/20"
                : "text-slate-400 hover:text-teal-300 hover:bg-slate-800/50"
          }`}
          title={termuxExclusive ? "Suspendido en modo Exclusivo Termux" : "AXIOMA-QNSS C++ Nativo en Backend Sandbox (Qwen2.5-0.5B FSS bajo demanda, <100 MB RAM, CPU-only)"}
        >
          <Zap className="w-3.5 h-3.5 text-teal-400" />
          <span>QNSS Sandbox C++</span>
          {isProviderActive("axioma_native") && <Check className="w-3 h-3 text-teal-400" />}
        </button>

        {/* Termux C++ Native Engine Direct Provider (Zero-Config, WebSocket Soberano Mediado con Ollama) */}
        <button
          id="btn-provider-termux"
          onClick={() => toggleProvider("termux")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
            isProviderActive("termux")
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/50 shadow-sm shadow-amber-500/10"
              : "text-slate-400 hover:text-amber-300 hover:bg-slate-800/50"
          }`}
          title="Motor Nativo C++ en Termux + Ollama Local vía WebSocket (ws://127.0.0.1:8080/ws - Sin Cloudflare)"
        >
          <Terminal className="w-3.5 h-3.5 text-amber-400" />
          <span>Termux C++ & Ollama</span>
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          {isProviderActive("termux") && <Check className="w-3 h-3 text-amber-400" />}
        </button>

        {/* Hugging Face Free Serverless Inference Provider */}
        <button
          onClick={() => !termuxExclusive && toggleProvider("huggingface")}
          disabled={termuxExclusive}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
            termuxExclusive
              ? "opacity-35 cursor-not-allowed text-slate-500 bg-slate-800/20 border-transparent"
              : isProviderActive("huggingface")
                ? "bg-yellow-500/20 text-yellow-300 border border-yellow-500/50 shadow-sm"
                : "text-slate-400 hover:text-yellow-300 hover:bg-slate-800/50"
          }`}
          title={termuxExclusive ? "Suspendido en modo Exclusivo Termux" : "Hugging Face API de Inferencia Serverless Gratuita (Qwen, Llama, Mistral, Gemma)"}
        >
          <Sparkles className="w-3.5 h-3.5 text-yellow-400" />
          <span>Hugging Face [Gratis]</span>
          {isProviderActive("huggingface") && <Check className="w-3 h-3 text-yellow-400" />}
        </button>

        {/* Gemini Bypass Toggle */}
        <button
          onClick={() => !termuxExclusive && toggleBypass()}
          disabled={termuxExclusive}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
            termuxExclusive
              ? "opacity-35 cursor-not-allowed text-slate-500 bg-slate-800/20 border-transparent"
              : geminiBypass
                ? "bg-rose-500/20 text-rose-300 border border-rose-500/50 shadow-sm"
                : "bg-slate-800/50 text-slate-400 hover:text-slate-200 border border-transparent"
          }`}
          title={termuxExclusive ? "Suspendido en modo Exclusivo Termux" : geminiBypass ? "Reactivar Gemini" : "Activar Bypass (Ignorar API Gemini)"}
        >
          {geminiBypass ? <Server className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">{geminiBypass ? "Bypassed" : "Bypass G"}</span>
        </button>

        {/* Google Gemini Provider */}
        {!geminiBypass && (
          <div className={`flex items-center gap-1 ${termuxExclusive ? "opacity-35 cursor-not-allowed" : ""}`}>
            <button
              onClick={() => !termuxExclusive && toggleProvider("google")}
              disabled={termuxExclusive}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                termuxExclusive
                  ? "text-slate-500"
                  : isProviderActive("google")
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
              title={termuxExclusive ? "Suspendido en modo Exclusivo Termux" : "Google Gemini (API Server / Server Proxy - Click para activar/desactivar)"}
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>Google Gemini</span>
              {isProviderActive("google") && <Check className="w-3 h-3 text-cyan-400" />}
            </button>
            <button
              onClick={() => !termuxExclusive && setShowGeminiSettings(!showGeminiSettings)}
              disabled={termuxExclusive}
              className="p-1.5 text-slate-400 hover:text-cyan-300 transition-colors ml-0.5 rounded-lg hover:bg-slate-800 disabled:pointer-events-none"
              title="Configurar API Key propia de Gemini (BYOK)"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Edge LLM Provider */}
        <button
          onClick={() => {
            if (termuxExclusive) return;
            toggleProvider("edge");
            // Initiate Edge LLM download if not loaded
            import("../engine/clientEdgeLLM").then((m) => {
              if (!m.clientEdgeLLMEngine.getStatus().modelId || m.clientEdgeLLMEngine.getStatus().status === 'idle') {
                m.clientEdgeLLMEngine.loadModel();
              }
            });
          }}
          disabled={termuxExclusive}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
            termuxExclusive
              ? "opacity-35 cursor-not-allowed text-slate-500 bg-slate-800/20 border-transparent"
              : isProviderActive("edge")
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/50 shadow-sm"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
          }`}
          title={termuxExclusive ? "Suspendido en modo Exclusivo Termux" : "Inferencia de Borde (WASM en Navegador - Click para activar/desactivar)"}
        >
          <Cpu className="w-3.5 h-3.5 text-amber-400" />
          <span>Edge LLM</span>
          {isProviderActive("edge") && <Check className="w-3 h-3 text-amber-400" />}
        </button>

        {/* Auto Fallback Provider */}
        <button
          onClick={() => !termuxExclusive && toggleProvider("auto")}
          disabled={termuxExclusive}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
            termuxExclusive
              ? "opacity-35 cursor-not-allowed text-slate-500 bg-slate-800/20 border-transparent"
              : isProviderActive("auto")
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 shadow-sm shadow-emerald-500/20"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
          }`}
          title={termuxExclusive ? "Suspendido en modo Exclusivo Termux" : "Auto: Fallback a Gemini si Edge falla o necesita más capacidad (Click para activar/desactivar)"}
        >
          <Sparkles className={`w-3.5 h-3.5 ${isProviderActive('auto') && !termuxExclusive ? 'text-emerald-400 animate-pulse' : 'text-slate-400'}`} />
          <span>Auto</span>
          {isProviderActive("auto") && <Check className="w-3 h-3 text-emerald-400" />}
        </button>

        {/* Third-Party OpenAI-Compatible Provider */}
        <div className={`flex items-center ${termuxExclusive ? "opacity-35 cursor-not-allowed" : ""}`}>
          <button
            onClick={() => !termuxExclusive && toggleProvider("openai")}
            disabled={termuxExclusive}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              termuxExclusive
                ? "text-slate-500"
                : isProviderActive("openai")
                  ? "bg-purple-500/20 text-purple-300 border border-purple-500/50 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
            }`}
            title={termuxExclusive ? "Suspendido en modo Exclusivo Termux" : "API de Terceros Compatible OpenAI (DeepSeek, Groq, Ollama, OpenAI - Click para activar/desactivar)"}
          >
            <Globe className="w-3.5 h-3.5 text-purple-400" />
            <span>OpenAI API</span>
            {isProviderActive("openai") && <Check className="w-3 h-3 text-purple-400" />}
          </button>

          <button
            onClick={() => !termuxExclusive && setShowSettings(!showSettings)}
            disabled={termuxExclusive}
            className="p-1.5 text-slate-400 hover:text-purple-300 transition-colors ml-0.5 rounded-lg hover:bg-slate-800 disabled:pointer-events-none"
            title="Configurar Endpoint, API Key y Modelo de OpenAI/DeepSeek/Groq"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Inferencia Ágil en la Nube Propia dedicated provider */}
        <div className={`flex items-center ${termuxExclusive ? "opacity-35 cursor-not-allowed" : ""}`}>
          <button
            onClick={() => {
              if (termuxExclusive) return;
              toggleProvider("nube_propia");
            }}
            disabled={termuxExclusive}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              termuxExclusive
                ? "text-slate-500 bg-slate-800/20 border-transparent"
                : isProviderActive("nube_propia")
                  ? "bg-rose-500/20 text-rose-300 border border-rose-500/50 shadow-sm"
                  : "bg-slate-800/60 text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-slate-700/50"
            }`}
            title="INFERENCIA ÁGIL EN LA NUBE PROPIA: Utiliza tu propio motor de inferencia de Cognitive AGI en la nube de forma directa y desacoplada."
          >
            <Cpu className="w-3.5 h-3.5 text-rose-400 animate-spin-slow" />
            <span>☁️ Inferencia Ágil Nube Propia</span>
            {isProviderActive("nube_propia") && (
              <Check className="w-3 h-3 text-rose-400" />
            )}
          </button>

          <button
            onClick={() => !termuxExclusive && setShowNubePropiaSettings(!showNubePropiaSettings)}
            disabled={termuxExclusive}
            className="p-1.5 text-slate-400 hover:text-rose-300 transition-colors ml-0.5 rounded-lg hover:bg-slate-800 disabled:pointer-events-none"
            title="Configurar Endpoint y Formato de la Nube Propia"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* OpenRouter Inference Provider */}
        <div className={`flex items-center ${termuxExclusive ? "opacity-35 cursor-not-allowed" : ""}`}>
          <button
            onClick={() => !termuxExclusive && toggleProvider("openrouter")}
            disabled={termuxExclusive}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              termuxExclusive
                ? "text-slate-500"
                : isProviderActive("openrouter")
                  ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/50 shadow-sm shadow-indigo-500/20"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
            }`}
            title={termuxExclusive ? "Suspendido en modo Exclusivo Termux" : "OpenRouter AI (Multi-Modelo: GPT-4o, Claude, DeepSeek, Llama 3.3 - Click para activar/desactivar)"}
          >
            <Compass className="w-3.5 h-3.5 text-indigo-400" />
            <span>OpenRouter</span>
            {isProviderActive("openrouter") && <Check className="w-3 h-3 text-indigo-400" />}
          </button>

          <button
            onClick={() => !termuxExclusive && setShowOpenRouterSettings(!showOpenRouterSettings)}
            disabled={termuxExclusive}
            className="p-1.5 text-slate-400 hover:text-indigo-300 transition-colors ml-0.5 rounded-lg hover:bg-slate-800 disabled:pointer-events-none"
            title="Configurar Modelo, Clave API y Cabeceras de OpenRouter"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Auto-Configure Button */}
        {onAutoConfigure && (
          <button
            onClick={onAutoConfigure}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all bg-gradient-to-r from-amber-500/20 to-emerald-500/20 text-amber-300 border border-amber-500/50 hover:from-amber-500/30 hover:to-emerald-500/30 shadow-sm ml-1"
            title="Autoconfigurar el sistema completo de la manera más óptima (Hardware + Inferencia + Tubería AGI)"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
            <span className="hidden sm:inline">⚡ Auto-Configurar</span>
          </button>
        )}
      </div>

      {/* Gemini Settings Dropdown / Modal */}
      {showGeminiSettings && (
        <div className="absolute left-0 sm:left-auto right-0 top-11 z-50 w-80 p-4 bg-slate-950/95 border border-cyan-500/40 rounded-2xl shadow-2xl backdrop-blur-xl space-y-3 animate-in fade-in slide-in-from-top-2 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="font-bold text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              API Key de Gemini
            </span>
            <span className="text-[10px] text-slate-400">Bring Your Own Key</span>
          </div>
          <div className="space-y-2">
            <p className="text-[10px] text-slate-300 leading-tight">
              Para no depender de la cuota del sistema, puedes usar tu propia llave de Gemini (gratuita).
              <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="text-cyan-400 hover:underline ml-1 block mt-1 font-bold">
                Obtener API Key Gratis &rarr;
              </a>
            </p>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1 font-sans mt-2">API KEY:</label>
              <input
                type="password"
                value={tempGeminiKey}
                onChange={(e) => setTempGeminiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-cyan-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1 font-sans mt-1">MODELO GEMINI:</label>
              <select
                value={tempGeminiModel}
                onChange={(e) => setTempGeminiModel(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-cyan-500 outline-none text-[11px]"
              >
                <option value="gemini-3.8-flash">gemini-3.8-flash (Recomendado - Multimodal & Rápido)</option>
                <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Ultra Rápido / Baja Latencia)</option>
                <option value="gemini-3.6-flash">gemini-3.6-flash</option>
                <option value="gemini-3.1-pro-preview">gemini-3.1-pro-preview (Razonamiento Complejo - Key de Pago)</option>
              </select>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              onClick={() => setShowGeminiSettings(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-slate-200"
            >
              Cancelar
            </button>
            <button
              onClick={handleSaveGeminiConfig}
              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold flex items-center gap-1 shadow-md shadow-cyan-950/50"
            >
              <Check className="w-3.5 h-3.5" />
              Guardar
            </button>
          </div>
        </div>
      )}

      {/* Nube Propia Settings Dropdown / Modal */}
      {showNubePropiaSettings && (
        <div className="absolute left-0 sm:left-auto right-0 top-11 z-50 w-80 p-4 bg-slate-950/95 border border-rose-500/40 rounded-2xl shadow-2xl backdrop-blur-xl space-y-3 animate-in fade-in slide-in-from-top-2 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="font-bold text-rose-300 flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-rose-400" />
              Configurar Nube Propia
            </span>
            <span className="text-[10px] text-rose-400 font-bold">Motor Desacoplado</span>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block text-[10px] text-slate-400 mb-1 font-sans">ENDPOINT URL (BASE):</label>
              <input
                type="text"
                value={tempNubePropiaUrl}
                onChange={(e) => setTempNubePropiaUrl(e.target.value)}
                placeholder="https://tu-api-en-la-nube.run.app"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-rose-500 outline-none font-sans"
              />
              <p className="text-[9px] text-slate-500 mt-1">
                La dirección base de tu motor de inferencia. Si se deja en blanco, usará el origen actual.
              </p>
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1 font-sans">TIPO DE ENDPOINT:</label>
              <select
                value={tempNubePropiaType}
                onChange={(e) => setTempNubePropiaType(e.target.value as "think" | "chat_completions")}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-rose-500 outline-none text-[11px]"
              >
                <option value="think">Formato Cognitivo AGI (/api/think)</option>
                <option value="chat_completions">Formato Estándar OpenAI (/v1/chat/completions)</option>
              </select>
            </div>

            {tempNubePropiaType === "chat_completions" && (
              <>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1 font-sans">MODELO (LLM):</label>
                  <input
                    type="text"
                    value={tempNubePropiaModel}
                    onChange={(e) => setTempNubePropiaModel(e.target.value)}
                    placeholder="gpt-4o"
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-rose-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-1 font-sans">API KEY (OPCIONAL):</label>
                  <input
                    type="password"
                    value={tempNubePropiaApiKey}
                    onChange={(e) => setTempNubePropiaApiKey(e.target.value)}
                    placeholder="Sin clave requerida"
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-rose-500 outline-none"
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              onClick={() => setShowNubePropiaSettings(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-slate-200"
            >
              Cancelar
            </button>
            <button
              onClick={handleSaveNubePropiaConfig}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold flex items-center gap-1 shadow-md shadow-rose-950/50"
            >
              <Check className="w-3.5 h-3.5" />
              Guardar
            </button>
          </div>
        </div>
      )}

      {/* OpenAI Settings Dropdown / Modal */}
      {showSettings && (
        <div className="absolute right-0 top-11 z-50 w-80 p-4 bg-slate-950/95 border border-purple-500/40 rounded-2xl shadow-2xl backdrop-blur-xl space-y-3 animate-in fade-in slide-in-from-top-2 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="font-bold text-purple-300 flex items-center gap-1.5">
              <Settings className="w-4 h-4 text-purple-400" />
              API Compatible OpenAI
            </span>
            <span className="text-[10px] text-slate-400">DeepSeek / Groq / Ollama</span>
          </div>

          <div className="space-y-2">
            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5 pb-1">
              <button
                type="button"
                onClick={() => setTempConfig({
                  endpointUrl: "https://api.groq.com/openai/v1",
                  apiKey: tempConfig.apiKey.startsWith("gsk_") ? tempConfig.apiKey : "",
                  modelName: "llama-3.3-70b-versatile"
                })}
                className="px-2 py-1 rounded bg-orange-500/20 text-orange-300 border border-orange-500/40 hover:bg-orange-500/30 text-[10px] font-bold flex items-center gap-1"
                title="Groq Cloud (Súper Rápido)"
              >
                🚀 Groq (gsk_...)
              </button>
              <button
                type="button"
                onClick={() => setTempConfig({
                  endpointUrl: "https://api.deepseek.com/v1",
                  apiKey: "",
                  modelName: "deepseek-chat"
                })}
                className="px-2 py-1 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/30 text-[10px] font-bold flex items-center gap-1"
                title="DeepSeek AI"
              >
                🐋 DeepSeek
              </button>
              <button
                type="button"
                onClick={() => setTempConfig({
                  endpointUrl: "https://api.openai.com/v1",
                  apiKey: tempConfig.apiKey.startsWith("sk-") ? tempConfig.apiKey : "",
                  modelName: "gpt-4o-mini"
                })}
                className="px-2 py-1 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40 hover:bg-purple-500/30 text-[10px] font-bold flex items-center gap-1"
                title="OpenAI Oficial"
              >
                🌐 OpenAI
              </button>
              <button
                type="button"
                onClick={() => setTempConfig({
                  endpointUrl: "https://openrouter.ai/api/v1",
                  apiKey: tempConfig.apiKey.startsWith("sk-or-") ? tempConfig.apiKey : "",
                  modelName: "openrouter/free"
                })}
                className="px-2 py-1 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 hover:bg-indigo-500/30 text-[10px] font-bold flex items-center gap-1"
                title="OpenRouter Router Multi-Modelo"
              >
                🧭 OpenRouter
              </button>
              <button
                type="button"
                onClick={() => setTempConfig({
                  endpointUrl: "http://127.0.0.1:8080/v1",
                  apiKey: "termux-local",
                  modelName: "qwen2.5:0.5b"
                })}
                className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 text-[10px] font-bold flex items-center gap-1"
                title="Qwen 2.5 0.5B (Ultrarrápido y liviano en Termux)"
              >
                ⚡ Qwen 0.5B
              </button>
              <button
                type="button"
                onClick={() => setTempConfig({
                  endpointUrl: "http://127.0.0.1:8080/v1",
                  apiKey: "termux-local",
                  modelName: "qwen2.5:1.5b"
                })}
                className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 text-[10px] font-bold flex items-center gap-1"
                title="Qwen 2.5 1.5B (Equilibrio de razonamiento en Termux)"
              >
                ⚡ Qwen 1.5B
              </button>
              <button
                type="button"
                onClick={() => setTempConfig({
                  endpointUrl: "http://127.0.0.1:8080/v1",
                  apiKey: "termux-local",
                  modelName: "llama3.2:1b"
                })}
                className="px-2 py-1 rounded bg-slate-800 text-slate-300 hover:bg-slate-700 text-[10px]"
                title="Llama 3.2 1B de Meta en Termux"
              >
                🦙 Llama 3.2 1B
              </button>
            </div>

            <div className="p-2 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-[11px] text-emerald-300/90 leading-relaxed">
              <span className="font-bold text-emerald-200">🚀 Canal Soberano sin Cloudflare:</span> Para direcciones <code className="text-amber-300">127.0.0.1</code> o <code className="text-amber-300">localhost</code>, la inferencia se canaliza directamente por el WebSocket del motor C++ (<code className="text-emerald-300">ws://127.0.0.1:8080/ws</code>) con mediación y 11 filtros de calidad cognitiva, sin necesidad de túneles externos.
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1 font-sans">ENDPOINT BASE URL:</label>
              <input
                type="text"
                value={tempConfig.endpointUrl}
                onChange={(e) => setTempConfig({ ...tempConfig, endpointUrl: e.target.value })}
                placeholder="https://api.openai.com/v1"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-purple-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1 font-sans">API KEY (Secret Key):</label>
              <input
                type="password"
                value={tempConfig.apiKey}
                onChange={(e) => {
                  const val = e.target.value;
                  const updates: Partial<OpenAiConfig> = { apiKey: val };
                  if (val.trim().startsWith("gsk_")) {
                    if (!tempConfig.endpointUrl || tempConfig.endpointUrl.includes("openai.com")) {
                      updates.endpointUrl = "https://api.groq.com/openai/v1";
                    }
                    if (!tempConfig.modelName || tempConfig.modelName === "gpt-4o-mini") {
                      updates.modelName = "llama-3.3-70b-versatile";
                    }
                  }
                  setTempConfig({ ...tempConfig, ...updates });
                }}
                placeholder="sk-... o gsk_..."
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-purple-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1 font-sans">NOMBRE DEL MODELO:</label>
              <input
                type="text"
                value={tempConfig.modelName}
                onChange={(e) => setTempConfig({ ...tempConfig, modelName: e.target.value })}
                placeholder="gpt-4o-mini / deepseek-chat / llama3"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-purple-500 outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              onClick={() => setShowSettings(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-slate-200"
            >
              Cancelar
            </button>
            <button
              onClick={handleSaveConfig}
              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold flex items-center gap-1 shadow-md shadow-purple-950/50"
            >
              <Check className="w-3.5 h-3.5" />
              Guardar
            </button>
          </div>
        </div>
      )}

      {/* OpenRouter Settings Dropdown / Modal */}
      {showOpenRouterSettings && (
        <div className="absolute right-0 top-11 z-50 w-88 p-4 bg-slate-950/95 border border-indigo-500/40 rounded-2xl shadow-2xl backdrop-blur-xl space-y-3 animate-in fade-in slide-in-from-top-2 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="font-bold text-indigo-300 flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-indigo-400" />
              Configuración OpenRouter AI
            </span>
            <span className="text-[10px] text-slate-400 font-mono">openrouter.ai/api/v1</span>
          </div>

          <div className="space-y-2.5">
            {/* Quick Model Presets */}
            <div>
              <span className="text-[10px] text-slate-400 font-sans block mb-1">MODELOS POPULARES:</span>
              <div className="flex flex-wrap gap-1">
                {[
                  { name: "openrouter/free", label: "Auto Free Router (Gratis)" },
                  { name: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B (Gratis)" },
                  { name: "mistralai/mistral-small-3.1-24b-instruct:free", label: "Mistral Small 3.1 (Gratis)" },
                  { name: "google/gemma-3-27b-it:free", label: "Gemma 3 27B (Gratis)" },
                  { name: "openai/gpt-4o", label: "GPT-4o (Saldo)" },
                  { name: "anthropic/claude-3.5-sonnet", label: "Claude 3.5 (Saldo)" }
                ].map(m => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => setTempOpenRouterConfig(prev => ({ ...prev, modelName: m.name }))}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                      tempOpenRouterConfig.modelName === m.name
                        ? "bg-indigo-500/30 text-indigo-300 border-indigo-500/60 shadow-sm"
                        : "bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1 font-sans">MODELO (ID OpenRouter):</label>
              <input
                type="text"
                value={tempOpenRouterConfig.modelName}
                onChange={(e) => setTempOpenRouterConfig({ ...tempOpenRouterConfig, modelName: e.target.value })}
                placeholder="openai/gpt-4o"
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-indigo-500 outline-none font-mono"
              />
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1 font-sans">CLAVE API OPENROUTER (Bearer Key):</label>
              <input
                type="password"
                value={tempOpenRouterConfig.apiKey}
                onChange={(e) => setTempOpenRouterConfig({ ...tempOpenRouterConfig, apiKey: e.target.value })}
                placeholder="sk-or-v1-..."
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-indigo-500 outline-none font-mono text-[11px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1 font-sans">HTTP-REFERER:</label>
                <input
                  type="text"
                  value={tempOpenRouterConfig.siteUrl || ""}
                  onChange={(e) => setTempOpenRouterConfig({ ...tempOpenRouterConfig, siteUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-slate-300 focus:border-indigo-500 outline-none text-[10px]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1 font-sans">X-TITLE:</label>
                <input
                  type="text"
                  value={tempOpenRouterConfig.siteName || ""}
                  onChange={(e) => setTempOpenRouterConfig({ ...tempOpenRouterConfig, siteName: e.target.value })}
                  placeholder="Cognitive AGI"
                  className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-slate-300 focus:border-indigo-500 outline-none text-[10px]"
                />
              </div>
            </div>

            {/* Test Connection Button & Result */}
            <div className="pt-1">
              <button
                type="button"
                onClick={testOpenRouterConnection}
                disabled={isTestingOpenRouter}
                className="w-full py-1.5 px-3 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {isTestingOpenRouter ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                ) : (
                  <Zap className="w-3.5 h-3.5 text-indigo-400" />
                )}
                <span>{isTestingOpenRouter ? "Verificando conexión..." : "Probar Conexión con OpenRouter"}</span>
              </button>

              {openRouterTestResult && (
                <div
                  className={`mt-1.5 p-2 rounded-lg text-[10px] font-mono leading-tight border ${
                    openRouterTestResult.success
                      ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/40"
                      : "bg-rose-950/40 text-rose-300 border-rose-500/40"
                  }`}
                >
                  {openRouterTestResult.msg}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              onClick={() => setShowOpenRouterSettings(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-slate-200 text-xs"
            >
              Cancelar
            </button>
            <button
              onClick={handleSaveOpenRouterConfig}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center gap-1 shadow-md shadow-indigo-950/50 text-xs"
            >
              <Check className="w-3.5 h-3.5" />
              Guardar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
