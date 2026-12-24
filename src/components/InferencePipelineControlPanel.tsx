import React, { useState, useEffect } from "react";
import { 
  InferencePipelineConfig, 
  DEFAULT_PIPELINE_CONFIG, 
  ReasoningParadigm, 
  PipelineExecutionReport,
  PipelineStepTrace
} from "../engine/paradigmaticRack";
import { ThinkResponse } from "../types";
import { speakText, stopSpeech } from "../utils/textToSpeech";
import { 
  Sliders, 
  Cpu, 
  Brain, 
  Globe, 
  Zap, 
  CheckCircle2, 
  AlertTriangle, 
  Play, 
  RotateCcw, 
  CheckSquare, 
  Square, 
  Sparkles, 
  Layers, 
  ChevronDown, 
  ChevronRight, 
  Activity, 
  ShieldCheck, 
  ArrowRight,
  Gauge,
  Volume2,
  Copy,
  Check,
  Minimize2,
  Maximize2,
  Terminal,
  Compass,
  Code2,
  Key,
  RefreshCw,
  Shuffle
} from "lucide-react";

import { LocalEngineAutoDetector } from "./LocalEngineAutoDetector";
import { InferenceProvider, OpenRouterConfig, DEFAULT_OPENROUTER_CONFIG } from "./InferenceProviderSelector";

interface InferencePipelineControlPanelProps {
  pipelineConfig: InferencePipelineConfig;
  onConfigChange: (config: InferencePipelineConfig) => void;
  onExecuteQuery: (query: string, configOverride?: InferencePipelineConfig) => Promise<ThinkResponse | null>;
  latestResponse: ThinkResponse | null;
  loading: boolean;
  inferenceProvider?: InferenceProvider;
  currentProviders?: InferenceProvider[];
  onInferenceProviderChange?: (provider: InferenceProvider) => void;
  onProvidersChange?: (providers: InferenceProvider[]) => void;
  openRouterConfig?: OpenRouterConfig;
  onOpenRouterConfigChange?: (config: OpenRouterConfig) => void;
  autoLocalInteraction?: boolean;
  onAutoLocalInteractionChange?: (enabled: boolean) => void;
  onOpenTermuxGuide?: () => void;
  totalFilterActive?: boolean;
  onTotalFilterChange?: (active: boolean) => void;
  blendInferencesMode?: boolean;
  onBlendInferencesChange?: (enabled: boolean) => void;
}

import { grammarRulesEngine } from "../engine/grammarRulesEngine";
import { clientEdgeEngine, PipelineTelemetryState } from "../engine/clientEdgeEngine";
import { ownerFetch } from "../utils/ownerSessionBridge";

export const formatNaturalResponse = (text: string): string => {
  if (!text) return "";
  return grammarRulesEngine.cleanTechnicalMetadata(text);
};

export const InferencePipelineControlPanel: React.FC<InferencePipelineControlPanelProps> = ({
  pipelineConfig,
  onConfigChange,
  onExecuteQuery,
  latestResponse,
  loading,
  inferenceProvider = "local",
  currentProviders,
  onInferenceProviderChange = (_p: InferenceProvider) => {},
  onProvidersChange = (_ps: InferenceProvider[]) => {},
  openRouterConfig = DEFAULT_OPENROUTER_CONFIG,
  onOpenRouterConfigChange = (_cfg: OpenRouterConfig) => {},
  autoLocalInteraction = true,
  onAutoLocalInteractionChange = (_enabled: boolean) => {},
  onOpenTermuxGuide,
  totalFilterActive = false,
  onTotalFilterChange = (_active: boolean) => {},
  blendInferencesMode = false,
  onBlendInferencesChange = (_enabled: boolean) => {}
}) => {
  const [testQuery, setTestQuery] = useState("¿Qué son los sistemas distribuidos y cómo garantizan tolerancia a fallos?");
  const [expandedStepIndex, setExpandedStepIndex] = useState<number | null>(1);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isPanelMinimized, setIsPanelMinimized] = useState<boolean>(false);
  const [isNaturalResponseMode, setIsNaturalResponseMode] = useState<boolean>(false);
  const [openRouterTestStatus, setOpenRouterTestStatus] = useState<{ loading: boolean; result?: string; success?: boolean; latency?: number } | null>(null);
  const [showOpenRouterDetails, setShowOpenRouterDetails] = useState<boolean>(false);
  const [autoConfigSummary, setAutoConfigSummary] = useState<{
    show: boolean;
    deviceUsed: string;
    modulesCount: number;
    msg: string;
    provider: string;
  } | null>(null);

  const pipelineReport: PipelineExecutionReport | undefined = latestResponse?.pipeline_report;

  const handleAutoConfigure = async () => {
    const result = await clientEdgeEngine.autoConfigureOptimalSystem(
      pipelineConfig.overrideLLMProvider || "local"
    );
    onConfigChange(result.recommendedPipelineConfig);
    setAutoConfigSummary({
      show: true,
      deviceUsed: result.summary.deviceUsed,
      modulesCount: result.summary.activeModulesCount,
      msg: result.summary.recommendationMsg,
      provider: result.recommendedProvider
    });
  };

  const [pipelineMutexState, setPipelineMutexState] = useState<PipelineTelemetryState>(() => {
    return clientEdgeEngine.getInferencePipelineTelemetry();
  });

  useEffect(() => {
    const unsub = clientEdgeEngine.subscribeInferencePipelineTelemetry((state) => {
      setPipelineMutexState(state);
    });
    return unsub;
  }, []);

  useEffect(() => {
    stopSpeech();
    setIsSpeaking(false);
  }, [latestResponse]);

  const handleToggleSpeak = () => {
    if (isSpeaking) {
      stopSpeech();
      setIsSpeaking(false);
    } else if (latestResponse?.response) {
      speakText(latestResponse.response, (speaking) => {
        setIsSpeaking(speaking);
      });
    }
  };

  const handleCopy = () => {
    if (latestResponse?.response) {
      navigator.clipboard.writeText(latestResponse.response);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleToggleModule = (key: keyof InferencePipelineConfig) => {
    if (totalFilterActive) {
      alert("🛡️ Filtro Total AGI está ACTIVO: Todos los módulos, motores (SNN, Cuaterniones, Paradigmas, Grafos Merkle DAG) y filtros del sistema están obligados a ejecutarse en serie para cualquier modelo. Desactiva el Filtro Total si deseas personalizar módulos individuales.");
      return;
    }
    onConfigChange({
      ...pipelineConfig,
      [key]: !pipelineConfig[key]
    });
  };

  const handleParadigmChange = (paradigm: ReasoningParadigm) => {
    onConfigChange({
      ...pipelineConfig,
      selectedParadigm: paradigm
    });
  };

  const handleResetToDefaults = () => {
    onConfigChange(DEFAULT_PIPELINE_CONFIG);
  };

  const handleRunExperiment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!testQuery.trim() || loading) return;
    await onExecuteQuery(testQuery, pipelineConfig);
  };

  const paradigms: Array<{ id: ReasoningParadigm; name: string; desc: string; iconColor: string }> = [
    { id: "semantico", name: "Semántico", desc: "Mapeo de conceptos y ontología de dominio", iconColor: "text-emerald-400" },
    { id: "causal", name: "Causal", desc: "Cadenas antecedente ➔ consecuente", iconColor: "text-amber-400" },
    { id: "estadistico", name: "Estadístico", desc: "Inferencia probabilística Bayesiana", iconColor: "text-cyan-400" },
    { id: "estructural", name: "Estructural", desc: "Descomposición jerárquica de sistemas", iconColor: "text-purple-400" },
    { id: "temporal", name: "Temporal", desc: "Proyección irreversible de estados t+1", iconColor: "text-rose-400" }
  ];

  const modulesList = [
    {
      key: "rackParadigmaticoEnabled" as const,
      name: "[1] Rack Paradigmático",
      desc: "Clasificación y selección de modo de razonamiento (Semántico, Causal, Estadístico, Estructural, Temporal)",
      icon: Cpu,
      color: "border-amber-500/40 text-amber-300 bg-amber-500/10"
    },
    {
      key: "worldModelEnabled" as const,
      name: "[2] Modelo del Mundo Bajo Demanda",
      desc: "Extracción automática de entidades, relaciones y hechos de dominio",
      icon: Globe,
      color: "border-teal-500/40 text-teal-300 bg-teal-500/10"
    },
    {
      key: "vectorizationEnabled" as const,
      name: "[3] Vectorización Enriquecida (Cuaterniones 4D)",
      desc: "Fusión vectorial hiper-espacial y mapeo en retícula 20x20",
      icon: Layers,
      color: "border-cyan-500/40 text-cyan-300 bg-cyan-500/10"
    },
    {
      key: "pragmaticAgencyEnabled" as const,
      name: "[4] Motor Pragmático & Agentes",
      desc: "Razonamiento con 5 Agentes (Causal, Temporal, Espacial, Social, Físico)",
      icon: Brain,
      color: "border-emerald-500/40 text-emerald-300 bg-emerald-500/10"
    },
    {
      key: "snnProcessingEnabled" as const,
      name: "[5] Procesamiento SNN (250 Neuronas) & Transformers",
      desc: "Propagación de picos neuronales STDP e inyección de reglas destiladas",
      icon: Zap,
      color: "border-yellow-500/40 text-yellow-300 bg-yellow-500/10"
    },
    {
      key: "worldModelFeedbackEnabled" as const,
      name: "[6] Feedback al Modelo del Mundo & Grafo",
      desc: "Reescritura activa de WeightNodes y reajuste dinámico de aristas",
      icon: Activity,
      color: "border-purple-500/40 text-purple-300 bg-purple-500/10"
    },
    {
      key: "paradigmaticValidationEnabled" as const,
      name: "[7] Validación Paradigmática & Coherencia",
      desc: "Auditoría de consistencia lógica y recomendación de auto-conmutación",
      icon: ShieldCheck,
      color: "border-rose-500/40 text-rose-300 bg-rose-500/10"
    }
  ];

  return (
    <div className="space-y-6">
      {/* FLOATING COMPACT STATUS BAR WHEN MINIMIZED */}
      {isPanelMinimized && (
        <div className="fixed bottom-6 left-6 z-40 bg-slate-950/95 border border-emerald-500/50 rounded-2xl p-3 shadow-2xl backdrop-blur-md font-mono flex items-center gap-4 text-xs animate-in fade-in slide-in-from-bottom-4 duration-300">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.3)]">
              <Sliders className="w-4 h-4 animate-pulse" />
            </div>
            <div>
              <span className="font-bold text-slate-100 block">Tubería AGI</span>
              <span className="text-[9px] text-emerald-400 font-bold uppercase tracking-wider">Modo Minimizado</span>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-3 border-l border-slate-800 pl-3">
            <div className="text-[10px] text-slate-400">
              Motores: <strong className="text-emerald-300">{Object.values(pipelineConfig).filter(v => v === true).length}/7 Activos</strong>
            </div>
            <div className="text-[10px] text-slate-400">
              Provider: <strong className="text-amber-300 uppercase">{pipelineConfig.overrideLLMProvider}</strong>
            </div>
            <div className="text-[10px] text-slate-400">
              Coherencia: <strong className="text-cyan-300">{(pipelineConfig.enforceCoherenceThreshold * 100).toFixed(0)}%</strong>
            </div>
          </div>

          <button
            onClick={() => setIsPanelMinimized(false)}
            className="px-3.5 py-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black rounded-xl text-xs flex items-center gap-1.5 shadow-lg transition-all"
            title="Expandir Panel de Control Principal"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Expandir Panel</span>
          </button>
        </div>
      )}

      {/* Inline Compact Card when Minimized */}
      {isPanelMinimized ? (
        <div className="bg-slate-900/90 border border-emerald-500/30 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xl font-mono text-xs backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
              <Sliders className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <span className="font-bold text-slate-200">Panel de Control del Camino de la Inferencia (Minimizado)</span>
              <p className="text-[11px] text-slate-400 mt-0.5">
                El panel está minimizado. La barra flotante de estado en la esquina inferior mantiene el control rápido en vivo.
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsPanelMinimized(false)}
            className="px-4 py-2 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-xl font-bold flex items-center gap-2 transition-all shrink-0"
          >
            <Maximize2 className="w-4 h-4 text-emerald-400" />
            <span>Expandir Panel de Control</span>
          </button>
        </div>
      ) : (
        /* Full Panel Header */
        <div className="bg-slate-900/90 border border-emerald-500/40 rounded-xl p-5 shadow-2xl backdrop-blur-md">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
                <Sliders className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-100 font-mono flex items-center gap-2">
                  PANEL DE CONTROL DEL CAMINO DE LA INFERENCIA
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                    ARQUITECTURA PRÁCTICA REAL
                  </span>
                </h2>
                <p className="text-xs text-slate-400 font-mono mt-0.5">
                  Configura y obliga de manera estructural cada motor de la tubería de razonamiento. Alterna módulos para experimentar nuevos paradigmas.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Master Total Filter Toggle Button */}
              <button
                id="btn-control-panel-total-filter"
                onClick={() => onTotalFilterChange && onTotalFilterChange(!totalFilterActive)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 transition-all shadow-md ${
                  totalFilterActive
                    ? "bg-gradient-to-r from-rose-500/30 via-purple-500/30 to-cyan-500/30 text-rose-300 border border-rose-500/60 shadow-rose-950/50 animate-pulse"
                    : "bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                }`}
                title="Filtro Total AGI: Obliga a que las respuestas de cualquier proveedor pasen por TODOS los motores del sistema"
              >
                <ShieldCheck className={`w-3.5 h-3.5 ${totalFilterActive ? "text-rose-400 animate-spin" : "text-slate-400"}`} />
                <span>{totalFilterActive ? "🛡️ Filtro Total [ACTIVO]" : "🛡️ Filtro Total"}</span>
              </button>

              {/* Master Inference Blend Toggle Button */}
              <button
                id="btn-control-panel-blend-inferences"
                onClick={() => onBlendInferencesChange && onBlendInferencesChange(!blendInferencesMode)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 transition-all shadow-md ${
                  blendInferencesMode
                    ? "bg-gradient-to-r from-cyan-500/30 via-indigo-500/30 to-purple-500/30 text-cyan-300 border border-cyan-400/60 shadow-cyan-950/50"
                    : "bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                }`}
                title={
                  blendInferencesMode
                    ? "FUSIÓN MAESTRA ACTIVA: Mezcla y armoniza todas las inferencias en 1 sola respuesta limpia y sin redundancias"
                    : "Activar Fusión Maestra: Mezclar todas las inferencias activas en 1 sola respuesta en vez de múltiples caminos"
                }
              >
                <Shuffle className={`w-3.5 h-3.5 ${blendInferencesMode ? "text-cyan-400 animate-pulse" : "text-slate-400"}`} />
                <span>{blendInferencesMode ? "🔀 Mezcla Maestra [1 Sola]" : "🔀 Mezclar en 1"}</span>
              </button>

              <button
                onClick={handleAutoConfigure}
                className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-500/30 to-emerald-500/30 hover:from-amber-500/40 hover:to-emerald-500/40 text-amber-200 border border-amber-500/50 text-xs font-mono font-bold flex items-center gap-1.5 transition-all shadow-md shadow-amber-950/40"
                title="Autoconfigurar el sistema completo independientemente del origen de inferencia (Local, Gemini u OpenAI API)"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                <span>⚡ Auto-Configurar Sistema</span>
              </button>

              <button
                onClick={handleResetToDefaults}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-mono flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restablecer Valores
              </button>

              <button
                onClick={() => setIsPanelMinimized(!isPanelMinimized)}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-mono flex items-center gap-1.5 transition-all shadow-sm"
                title={isPanelMinimized ? "Expandir Panel de Control" : "Minimizar Panel de Control"}
              >
                {isPanelMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
                <span>{isPanelMinimized ? "Expandir" : "Minimizar"}</span>
              </button>
            </div>
          </div>

          {/* TOTAL FILTER ACTIVE BANNER */}
          {totalFilterActive && (
            <div className="mt-4 p-3.5 bg-gradient-to-r from-rose-950/80 via-purple-950/70 to-slate-900 border border-rose-500/60 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-mono shadow-lg shadow-rose-950/50">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-rose-400 animate-spin shrink-0" />
                <div>
                  <span className="font-bold text-rose-200 block text-sm">🛡️ FILTRO TOTAL AGI ACTIVADO</span>
                  <p className="text-slate-300 text-[11px] mt-0.5">
                    Independientemente del origen de inferencia elegido (Google Gemini, Termux C++, Edge LLM, OpenAI), las respuestas son obligadas a filtrarse en serie por <strong>TODOS</strong> los módulos del sistema (SNN 250 Neuronas + Cuaterniones 4D + Rack Paradigmático + Merkle DAG + Modelo del Mundo).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onTotalFilterChange && onTotalFilterChange(false)}
                className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/50 text-xs font-bold transition-all shrink-0"
              >
                Desactivar Filtro Total
              </button>
            </div>
          )}

          {/* Quick Test Bar inside Panel */}
          <form onSubmit={handleRunExperiment} className="mt-4 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={testQuery}
              onChange={(e) => setTestQuery(e.target.value)}
              placeholder="Introduce consulta para probar la tubería configurada..."
              className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500/50"
            />
            <button
              type="submit"
              disabled={loading || !testQuery.trim()}
              className={`px-4 py-2 rounded-lg font-mono text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                loading || !testQuery.trim()
                  ? "bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed"
                  : "bg-emerald-500 hover:bg-emerald-400 text-slate-950 border border-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.3)]"
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Ejecutar Inferencia Con esta Tubería</span>
            </button>
          </form>
        </div>
      )}

      {!isPanelMinimized && (
        <>
          {/* Orígenes de Inferencia Múltiple / Concurrente */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow-lg font-mono">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3 mb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-emerald-400" />
                  Orígenes de Inferencia (Selección Múltiple Activa)
                </h3>
                <p className="text-[11px] text-slate-400 font-sans mt-0.5">
                  Puedes seleccionar <strong>más de un origen a la vez</strong>. El sistema consultará o fusionará los motores activos en cada razonamiento.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  {((currentProviders && currentProviders.length > 0) ? currentProviders : [inferenceProvider]).length} ACTIVO(S)
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
              {[
                { id: "local" as InferenceProvider, label: "Local (Grafos)", icon: Brain, color: "text-emerald-400" },
                { id: "quaternion" as InferenceProvider, label: "Cuaterniones V2", icon: Compass, color: "text-fuchsia-400" },
                { id: "axioma_native" as InferenceProvider, label: "QNSS Sandbox C++", icon: Zap, color: "text-teal-400 font-bold" },
                { id: "termux" as InferenceProvider, label: "Termux C++", icon: Terminal, color: "text-amber-400" },
                { id: "google" as InferenceProvider, label: "Google Gemini", icon: Sparkles, color: "text-cyan-400" },
                { id: "nube_propia" as InferenceProvider, label: "☁️ Nube Propia", icon: Cpu, color: "text-rose-400 font-bold" },
                { id: "openrouter" as InferenceProvider, label: "OpenRouter", icon: Compass, color: "text-indigo-400" },
                { id: "openai" as InferenceProvider, label: "OpenAI API", icon: Globe, color: "text-purple-400" },
                { id: "edge" as InferenceProvider, label: "Edge LLM", icon: Cpu, color: "text-amber-400" },
                { id: "auto" as InferenceProvider, label: "Auto Fallback", icon: Sparkles, color: "text-emerald-400" }
              ].map((prov) => {
                const activeList = (currentProviders && currentProviders.length > 0) ? currentProviders : [inferenceProvider];
                const isSelected = activeList.includes(prov.id);
                const IconComp = prov.icon;
                return (
                  <button
                    key={prov.id}
                    type="button"
                    onClick={() => {
                      let next: InferenceProvider[];
                      if (isSelected) {
                        if (activeList.length > 1) {
                          next = activeList.filter(p => p !== prov.id);
                        } else {
                          next = [prov.id];
                        }
                      } else {
                        next = [...activeList, prov.id];
                      }
                      onProvidersChange(next);
                      onInferenceProviderChange(next[0]);
                    }}
                    className={`p-2 rounded-lg border text-left flex items-center justify-between gap-1.5 transition-all cursor-pointer ${
                      isSelected
                        ? "bg-slate-950 border-indigo-500/60 shadow-sm shadow-indigo-500/20 font-bold"
                        : "bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <IconComp className={`w-3.5 h-3.5 ${prov.color} shrink-0`} />
                      <span className="text-xs truncate">{prov.label}</span>
                    </div>
                    {isSelected ? (
                      <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-slate-700 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* SECCIÓN DE EXCLUSIÓN MUTUA DE TUBERÍAS Y SUSPENSIÓN ACTIVA */}
            <div className="mt-4 pt-3 border-t border-slate-800/80">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${pipelineMutexState.isLocked ? "bg-amber-400 animate-ping" : "bg-emerald-400"}`} />
                  <span className="text-xs font-bold text-slate-200">
                    Middleware de Exclusión Mutua de Tuberías
                  </span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
                    pipelineMutexState.isLocked 
                      ? "bg-amber-500/20 text-amber-300 border border-amber-500/40" 
                      : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  }`}>
                    {pipelineMutexState.isLocked ? "🔒 MUTEX BLOQUEADO (Inferencia en curso)" : "🔓 MUTEX LIBRE (Canal Aislado)"}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Cola FIFO: <strong className="text-slate-200">{pipelineMutexState.queueLength ?? 0} pendientes</strong> • Total ejecuciones: <strong className="text-emerald-300">{pipelineMutexState.executionCount ?? 0}</strong>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                {/* Motor Activo */}
                <div className="p-2.5 bg-slate-950/80 border border-emerald-500/30 rounded-lg flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider block">
                      Tubería Activa
                    </span>
                    <span className="font-bold text-slate-100 uppercase">
                      {pipelineMutexState.selectedEngine || pipelineMutexState.currentSelectedEngine || "local"}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/40">
                    EXCLUSIVO
                  </span>
                </div>

                {/* Motores Suspendidos */}
                <div className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-lg flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                      Tuberías Suspendidas
                    </span>
                    <span className="text-amber-400 font-mono text-[11px]">
                      {(pipelineMutexState.suspendedEngines?.length ?? 0) > 0
                        ? pipelineMutexState.suspendedEngines.join(", ").toUpperCase()
                        : "Ninguna"}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 text-[10px] border border-amber-500/30">
                    0% CPU / SUSPENDIDO
                  </span>
                </div>

                {/* Telemetría de Latencia */}
                <div className="p-2.5 bg-slate-950/80 border border-slate-800 rounded-lg flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                      Latencia de Última Inferencia
                    </span>
                    <span className="text-cyan-300 font-mono text-[11px] font-bold">
                      {(pipelineMutexState.lastExecutionMs ?? 0) > 0 ? `${pipelineMutexState.lastExecutionMs} ms` : "En espera"}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500">
                    Aislamiento estricto
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Panel de Inferencia OpenRouter AI */}
          <div className="bg-slate-900/90 border border-indigo-500/30 rounded-xl p-4 shadow-lg font-mono">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-indigo-400">
                  <Compass className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-indigo-300">
                      OpenRouter AI (Inferencia Multi-Modelo)
                    </h3>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/40">
                      {((currentProviders && currentProviders.includes("openrouter")) || inferenceProvider === "openrouter") ? "ACTIVO EN PIPELINE" : "STANDBY"}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-sans mt-0.5">
                    Endpoint: <code className="text-indigo-300 text-[10px] bg-slate-950 px-1 py-0.5 rounded">https://openrouter.ai/api/v1/chat/completions</code> • Modelo actual: <span className="text-slate-200 font-bold">{openRouterConfig.modelName}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowOpenRouterDetails(!showOpenRouterDetails)}
                  className="px-2.5 py-1 text-xs rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 hover:text-white transition-colors flex items-center gap-1"
                >
                  <Code2 className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{showOpenRouterDetails ? "Ocultar Código Fetch" : "Ver Código Fetch"}</span>
                </button>
              </div>
            </div>

            {/* Código Fetch interactivo de la API OpenRouter solicitado por el usuario */}
            {showOpenRouterDetails && (
              <div className="mb-4 bg-slate-950 p-3 rounded-lg border border-indigo-500/20 text-[11px] font-mono text-slate-300 relative">
                <div className="text-[10px] text-indigo-400 font-bold uppercase mb-1.5 flex items-center justify-between">
                  <span>Estructura de Llamada OpenRouter API</span>
                  <span className="text-slate-500 font-normal">POST /api/v1/chat/completions</span>
                </div>
                <pre className="overflow-x-auto text-[10px] text-slate-300 leading-relaxed font-mono">
{`fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ${openRouterConfig.apiKey.slice(0, 14)}...',
    'HTTP-Referer': '${openRouterConfig.siteUrl || "https://ais-dev-f3nqkwknwaqugwedkzumzd-747010249607.us-east1.run.app"}',
    'X-Title': '${openRouterConfig.siteName || "Cognitive AGI v7.0"}',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    model: '${openRouterConfig.modelName}',
    messages: [
      { role: 'user', content: 'What is the meaning of life?' }
    ]
  })
});`}
                </pre>
              </div>
            )}

            {/* Quick Model Selector Pills */}
            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-sans text-slate-400 uppercase tracking-wider block mb-1.5">
                  Seleccionar Modelo de OpenRouter:
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "google/gemini-2.0-flash-exp:free", label: "Gemini 2.0 Flash (Gratis)", provider: "Google (Free)" },
                    { id: "meta-llama/llama-3.2-3b-instruct:free", label: "Llama 3.2 3B (Gratis)", provider: "Meta (Free)" },
                    { id: "openai/gpt-4o", label: "OpenAI GPT-4o", provider: "OpenAI" },
                    { id: "anthropic/claude-3.5-sonnet", label: "Claude 3.5 Sonnet", provider: "Anthropic" },
                    { id: "deepseek/deepseek-chat", label: "DeepSeek V3", provider: "DeepSeek" },
                    { id: "meta-llama/llama-3.3-70b-instruct", label: "Llama 3.3 70B", provider: "Meta" },
                    { id: "qwen/qwen-2.5-72b-instruct:free", label: "Qwen 2.5 72B (Gratis)", provider: "Alibaba (Free)" }
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onOpenRouterConfigChange({ ...openRouterConfig, modelName: m.id })}
                      className={`px-2.5 py-1 rounded-lg text-xs transition-all flex items-center gap-1.5 border ${
                        openRouterConfig.modelName === m.id
                          ? "bg-indigo-500/20 text-indigo-200 border-indigo-500/60 font-bold shadow-sm"
                          : "bg-slate-950/60 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-200"
                      }`}
                    >
                      <span>{m.label}</span>
                      {openRouterConfig.modelName === m.id && (
                        <Check className="w-3 h-3 text-indigo-400" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Advanced Inputs & Live Test */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
                <div className="md:col-span-4">
                  <label className="text-[10px] font-sans text-slate-400 block mb-1">
                    ID del Modelo (o escribe uno personalizado):
                  </label>
                  <input
                    type="text"
                    value={openRouterConfig.modelName}
                    onChange={(e) => onOpenRouterConfigChange({ ...openRouterConfig, modelName: e.target.value })}
                    placeholder="openai/gpt-4o"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-indigo-200 font-mono focus:border-indigo-500 outline-none"
                  />
                </div>

                <div className="md:col-span-5">
                  <label className="text-[10px] font-sans text-slate-400 block mb-1">
                    Clave API OpenRouter (Bearer Token):
                  </label>
                  <div className="relative">
                    <input
                      type="password"
                      value={openRouterConfig.apiKey}
                      onChange={(e) => onOpenRouterConfigChange({ ...openRouterConfig, apiKey: e.target.value })}
                      placeholder="sk-or-v1-..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-2.5 pr-8 py-1.5 text-xs text-slate-200 font-mono focus:border-indigo-500 outline-none"
                    />
                    <Key className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-2" />
                  </div>
                </div>

                <div className="md:col-span-3 flex items-end">
                  <button
                    type="button"
                    onClick={async () => {
                      setOpenRouterTestStatus({ loading: true });
                      try {
                        const res = await ownerFetch("/api/openrouter/test", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            apiKey: openRouterConfig.apiKey,
                            modelName: openRouterConfig.modelName,
                            siteUrl: openRouterConfig.siteUrl,
                            siteName: openRouterConfig.siteName
                          })
                        });
                        const data = await res.json();
                        if (res.ok && data.success) {
                          setOpenRouterTestStatus({
                            loading: false,
                            success: true,
                            result: `Conectado exitosamente (${data.latencyMs}ms): "${data.message}"`,
                            latency: data.latencyMs
                          });
                        } else {
                          setOpenRouterTestStatus({
                            loading: false,
                            success: false,
                            result: data.error || "Error al conectar con OpenRouter"
                          });
                        }
                      } catch (err: any) {
                        setOpenRouterTestStatus({
                          loading: false,
                          success: false,
                          result: err.message || "Error de red al conectar con OpenRouter"
                        });
                      }
                    }}
                    disabled={openRouterTestStatus?.loading}
                    className="w-full py-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md shadow-indigo-950/50 transition-all disabled:opacity-50"
                  >
                    {openRouterTestStatus?.loading ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Zap className="w-3.5 h-3.5 text-amber-300" />
                    )}
                    <span>{openRouterTestStatus?.loading ? "Probando..." : "Probar OpenRouter"}</span>
                  </button>
                </div>
              </div>

              {openRouterTestStatus && (
                <div
                  className={`p-2.5 rounded-lg text-xs font-mono leading-relaxed border ${
                    openRouterTestStatus.success
                      ? "bg-emerald-950/40 text-emerald-300 border-emerald-500/40"
                      : "bg-rose-950/40 text-rose-300 border-rose-500/40"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    {openRouterTestStatus.success ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                    <span>{openRouterTestStatus.success ? "Prueba de Inferencia Exitosa" : "Fallo en Prueba OpenRouter"}</span>
                  </div>
                  <p className="mt-1 text-[11px] opacity-90">{openRouterTestStatus.result}</p>
                </div>
              )}
            </div>
          </div>

          {/* Detector de Motor Local C++ (127.0.0.1:8080) & Interacción Automática */}
          <LocalEngineAutoDetector
            inferenceProvider={inferenceProvider}
            onInferenceProviderChange={onInferenceProviderChange}
            autoLocalInteraction={autoLocalInteraction}
            onAutoLocalInteractionChange={onAutoLocalInteractionChange}
            onOpenTermuxGuide={onOpenTermuxGuide}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Toggles & Motor Controls (5 Cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Gestión Independiente de Proveedores de Inferencia */}
          <div className="bg-slate-900/90 border border-cyan-500/30 rounded-xl p-4 shadow-lg space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-sm font-bold text-cyan-300 font-mono flex items-center gap-2">
                <Globe className="w-4 h-4 text-cyan-400" />
                Gestión Independiente de Motores
              </h3>
              <span className="text-[10px] font-mono text-cyan-400/80 bg-cyan-950/50 px-2 py-0.5 rounded border border-cyan-500/30">
                {(currentProviders && currentProviders.length > 0 ? currentProviders : [inferenceProvider]).length} Activo(s)
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-400 leading-relaxed">
              Habilita o deshabilita los proveedores de forma independiente para evitar alternancias no deseadas.
            </p>

            <div className="space-y-2">
              {[
                { id: "axioma_native", name: "QNSS Sandbox C++ (Qwen2.5 FSS)", icon: Zap, color: "text-teal-400", desc: "C++ mmap bajo demanda en backend (<100 MB RAM, CPU)" },
                { id: "quaternion", name: "Cuaterniones V2 (QRNN WebWorker)", icon: Compass, color: "text-fuchsia-400", desc: "QRNN Hamiltoniano + BPTT + Adam en navegador" },
                { id: "google", name: "Google Gemini", icon: Sparkles, color: "text-purple-400", desc: "API Oficial de Gemini (Flash / Pro)" },
                { id: "huggingface", name: "Hugging Face [Gratis]", icon: Zap, color: "text-yellow-400", desc: "API Serverless Gratuita (Qwen, Llama)" },
                { id: "termux", name: "Termux Local (C++ & Ollama)", icon: Terminal, color: "text-amber-400", desc: "WebSocket Soberano local" },
                { id: "openai", name: "OpenAI / Custom API", icon: Cpu, color: "text-indigo-400", desc: "Endpoints compatibles con OpenAI" },
                { id: "openrouter", name: "OpenRouter", icon: Brain, color: "text-emerald-400", desc: "Agregador multimodelo OpenRouter" },
              ].map((provItem) => {
                const activeList = currentProviders && currentProviders.length > 0 ? currentProviders : [inferenceProvider];
                const isEnabled = activeList.includes(provItem.id as InferenceProvider);
                const IconComp = provItem.icon;

                return (
                  <div
                    key={provItem.id}
                    onClick={() => {
                      let nextList: InferenceProvider[];
                      if (isEnabled) {
                        if (activeList.length > 1) {
                          nextList = activeList.filter(p => p !== provItem.id);
                        } else {
                          nextList = activeList;
                        }
                      } else {
                        nextList = [...activeList, provItem.id as InferenceProvider];
                      }
                      onProvidersChange(nextList);
                      onInferenceProviderChange(nextList[0]);
                    }}
                    className={`p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isEnabled
                        ? "bg-slate-950/90 border-cyan-500/50 shadow-sm"
                        : "bg-slate-950/30 border-slate-800/80 opacity-60 hover:opacity-80"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <IconComp className={`w-4 h-4 shrink-0 ${provItem.color}`} />
                      <div className="truncate">
                        <div className="text-xs font-mono font-bold text-slate-200 truncate">{provItem.name}</div>
                        <div className="text-[10px] font-mono text-slate-400 truncate">{provItem.desc}</div>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      <span className={`text-[10px] px-2 py-0.5 rounded font-mono font-bold ${
                        isEnabled ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40" : "bg-slate-800 text-slate-500"
                      }`}>
                        {isEnabled ? "HABILITADO" : "DESHABILITADO"}
                      </span>
                      <div className={`w-8 h-4.5 rounded-full transition-all relative p-0.5 ${isEnabled ? "bg-cyan-500" : "bg-slate-700"}`}>
                        <div className={`w-3.5 h-3.5 rounded-full bg-white transition-all shadow-sm ${isEnabled ? "translate-x-3.5" : "translate-x-0"}`} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 shadow-lg space-y-4">
            <h3 className="text-sm font-bold text-slate-200 font-mono flex items-center gap-2 border-b border-slate-800 pb-2">
              <Cpu className="w-4 h-4 text-emerald-400" />
              1. Interruptores de Motores de la Tubería
            </h3>

            <div className="space-y-2.5">
              {modulesList.map((mod) => {
                const isChecked = pipelineConfig[mod.key];
                const IconComp = mod.icon;
                return (
                  <div
                    key={mod.key}
                    onClick={() => handleToggleModule(mod.key)}
                    className={`p-3 rounded-lg border transition-all cursor-pointer flex items-start gap-3 ${
                      isChecked
                        ? "bg-slate-950/80 border-emerald-500/50 shadow-sm"
                        : "bg-slate-950/30 border-slate-800/80 opacity-60 hover:opacity-80"
                    }`}
                  >
                    <div className="mt-0.5">
                      {isChecked ? (
                        <CheckSquare className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-600" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-mono font-bold ${isChecked ? "text-slate-100" : "text-slate-400"}`}>
                          {mod.name}
                        </span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${isChecked ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-slate-800 text-slate-500"}`}>
                          {isChecked ? "ACTIVO" : "BYPASSED"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 font-mono mt-0.5 leading-tight">
                        {mod.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Paradigm Rack Controls */}
          <div className="bg-slate-900/80 border border-amber-500/30 rounded-xl p-4 shadow-lg space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h3 className="text-sm font-bold text-amber-300 font-mono flex items-center gap-2">
                <Brain className="w-4 h-4 text-amber-400" />
                2. Selección de Paradigma de Razonamiento
              </h3>

              <label className="flex items-center gap-1.5 text-[11px] font-mono text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pipelineConfig.forceSelectedParadigm}
                  onChange={() => handleToggleModule("forceSelectedParadigm")}
                  className="rounded bg-slate-950 border-amber-500/50 text-amber-500 focus:ring-0"
                />
                <span>Obligar Paradigma</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {paradigms.map((p) => {
                const isSelected = pipelineConfig.selectedParadigm === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => handleParadigmChange(p.id)}
                    className={`p-2.5 rounded-lg border text-left transition-all ${
                      isSelected
                        ? "bg-amber-500/15 border-amber-500 text-slate-100 shadow-sm"
                        : "bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-mono font-bold ${p.iconColor}`}>
                        {p.name}
                      </span>
                      {isSelected && <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />}
                    </div>
                    <p className="text-[10px] text-slate-400 font-mono mt-1 leading-tight">
                      {p.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Architectural Constraints Controls */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 shadow-lg space-y-3 font-mono text-xs">
            <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2 border-b border-slate-800 pb-2">
              <Gauge className="w-4 h-4 text-cyan-400" />
              3. Reglas & Restricciones Arquitectónicas
            </h3>

            {/* Toggle Configuration Button for Respuesta Natural */}
            <label 
              onClick={() => {
                const updatedMode = !isNaturalResponseMode;
                setIsNaturalResponseMode(updatedMode);
                onConfigChange({ ...pipelineConfig, naturalResponseMode: updatedMode });
              }}
              className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition-all ${
                isNaturalResponseMode
                  ? "bg-amber-500/15 border-amber-400 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.2)] font-bold"
                  : "bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-900"
              }`}
            >
              <div className="flex items-center gap-2">
                <Sparkles className={`w-4 h-4 ${isNaturalResponseMode ? "text-amber-400 animate-pulse" : "text-slate-400"}`} />
                <div>
                  <span className="text-xs font-mono block">Respuesta Natural (Limpia)</span>
                  <span className="text-[10px] text-slate-400 font-sans block">Oculta metadatos y explicaciones técnicas de la tubería</span>
                </div>
              </div>
              <div className={`px-2 py-0.5 rounded text-[10px] font-mono border ${isNaturalResponseMode ? "bg-amber-500/20 text-amber-300 border-amber-400" : "bg-slate-800 text-slate-500 border-slate-700"}`}>
                {isNaturalResponseMode ? "ACTIVADO" : "DESACTIVADO"}
              </div>
            </label>

            <label className="flex items-center justify-between p-2 rounded bg-slate-950 border border-slate-800 cursor-pointer">
              <span className="text-slate-300">Obligar Reglas Pragmáticas en Agentes</span>
              <input
                type="checkbox"
                checked={pipelineConfig.enforcePragmaticRules}
                onChange={() => handleToggleModule("enforcePragmaticRules")}
                className="rounded text-emerald-500 bg-slate-900 border-slate-700"
              />
            </label>

            <div className="space-y-1 p-2 rounded bg-slate-950 border border-slate-800">
              <div className="flex justify-between text-slate-300">
                <span>Umbral Coherencia Mínima:</span>
                <span className="text-emerald-400 font-bold">{(pipelineConfig.enforceCoherenceThreshold * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min="0.50"
                max="0.95"
                step="0.05"
                value={pipelineConfig.enforceCoherenceThreshold}
                onChange={(e) => onConfigChange({ ...pipelineConfig, enforceCoherenceThreshold: parseFloat(e.target.value) })}
                className="w-full accent-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Interactive Step-by-Step Execution Inspector (7 Cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <h3 className="text-sm font-bold text-slate-100 font-mono flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-400" />
                Auditoría del Camino de la Inferencia (Trace en Vivo)
              </h3>
              {pipelineReport && (
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span className="text-slate-400">Coherencia:</span>
                  <span className={`font-bold px-2 py-0.5 rounded border ${pipelineReport.isValidated ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" : "bg-rose-500/20 text-rose-300 border-rose-500/40"}`}>
                    {(pipelineReport.overallCoherence * 100).toFixed(0)}%
                  </span>
                  <span className="text-slate-500">({pipelineReport.executionDurationMs}ms)</span>
                </div>
              )}
            </div>

            {/* Stepper Pipeline Flow */}
            {pipelineReport ? (
              <div className="space-y-3 font-mono">
                {pipelineReport.steps.map((step) => {
                  const isExpanded = expandedStepIndex === step.stepIndex;
                  return (
                    <div
                      key={step.stepIndex}
                      className={`border rounded-lg transition-all ${
                        step.status === "active" || step.status === "validated"
                          ? "bg-slate-950/90 border-emerald-500/40"
                          : step.status === "warning"
                          ? "bg-amber-950/30 border-amber-500/50"
                          : "bg-slate-950/30 border-slate-800/80 opacity-60"
                      }`}
                    >
                      {/* Step Header */}
                      <div
                        onClick={() => setExpandedStepIndex(isExpanded ? null : step.stepIndex)}
                        className="p-3 flex items-center justify-between cursor-pointer hover:bg-slate-800/40 rounded-lg"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                            step.enabled ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400" : "bg-slate-800 text-slate-500"
                          }`}>
                            {step.stepIndex}
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-200">
                                {step.stepName}
                              </span>
                              <span className={`text-[10px] px-1.5 py-0.2 rounded ${
                                step.status === "active" || step.status === "validated"
                                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                  : step.status === "warning"
                                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                                  : "bg-slate-800 text-slate-500"
                              }`}>
                                {step.status.toUpperCase()}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 truncate max-w-md mt-0.5">
                              {step.outputSummary}
                            </p>
                          </div>
                        </div>

                        <div>
                          {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                        </div>
                      </div>

                      {/* Step Details Body */}
                      {isExpanded && step.details && Object.keys(step.details).length > 0 && (
                        <div className="px-3 pb-3 pt-1 border-t border-slate-900 bg-slate-950/60 rounded-b-lg text-xs space-y-1.5">
                          <div className="text-[11px] text-slate-400 uppercase tracking-wider font-bold">Detalles de Ejecución Real:</div>
                          <pre className="bg-slate-900/90 p-2.5 rounded border border-slate-800 text-[11px] text-emerald-300 overflow-x-auto whitespace-pre-wrap">
                            {JSON.stringify(step.details, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 text-center text-slate-500 font-mono space-y-3">
                <Brain className="w-10 h-10 mx-auto text-slate-600 animate-pulse" />
                <p className="text-xs">
                  Aún no se ha ejecutado ninguna inferencia con la tubería actual.
                </p>
                <p className="text-[11px] text-slate-600">
                  Haz clic en "Ejecutar Inferencia Con esta Tubería" arriba para observar el rastreo paso a paso del camino cognitivo.
                </p>
              </div>
            )}

            {/* Generated Solution Display with Auto-Lector, Copiar & Modo Natural */}
            {latestResponse?.response && (
              <div className="mt-5 pt-4 border-t border-slate-800 space-y-2 font-mono">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Resultado de la Inferencia:
                  </h4>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Modo Respuesta Natural Button */}
                    <button
                      onClick={() => setIsNaturalResponseMode(!isNaturalResponseMode)}
                      title={isNaturalResponseMode ? "Ver con prefijos técnicos" : "Ocultar traza y ver respuesta en lenguaje natural limpio"}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 border transition-all ${
                        isNaturalResponseMode
                          ? "bg-amber-500/25 text-amber-200 border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.3)] font-bold"
                          : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                      }`}
                    >
                      <Sparkles className={`w-3.5 h-3.5 ${isNaturalResponseMode ? "text-amber-300 animate-pulse" : "text-slate-400"}`} />
                      <span>Modo Natural: {isNaturalResponseMode ? "ON" : "OFF"}</span>
                    </button>

                    <button
                      onClick={handleToggleSpeak}
                      title={isSpeaking ? "Detener lectura" : "Escuchar respuesta en voz alta"}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 border transition-all ${
                        isSpeaking
                          ? "bg-cyan-500/25 text-cyan-200 border-cyan-400 animate-pulse shadow-[0_0_12px_rgba(6,182,212,0.4)] font-bold"
                          : "bg-slate-800 text-cyan-300 border-slate-700 hover:bg-slate-700"
                      }`}
                    >
                      {isSpeaking ? (
                        <>
                          <Square className="w-3.5 h-3.5 text-cyan-300 fill-current" />
                          <span>Detener Lectura</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Auto Lector</span>
                        </>
                      )}
                    </button>

                    <button
                      onClick={handleCopy}
                      title="Copiar respuesta al portapapeles"
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 border transition-all ${
                        copied
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-400 font-bold"
                          : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700 hover:text-white"
                      }`}
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>¡Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-400" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {isNaturalResponseMode && (
                  <div className="px-3 py-1.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 flex items-center gap-2 font-sans">
                    <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                    <span>Modo Respuesta Natural Activo: Presentación limpia sin prefijos ni detalles de generación técnica de la tubería.</span>
                  </div>
                )}

                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed overflow-x-auto font-sans selection:bg-emerald-500/30 selection:text-emerald-200">
                  {isNaturalResponseMode 
                    ? formatNaturalResponse(latestResponse.response) 
                    : latestResponse.response}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
        </>
      )}

      {/* AUTO-CONFIGURATION OPTIMAL SYSTEM MODAL */}
      {autoConfigSummary?.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-md p-6 bg-slate-950 border border-amber-500/50 rounded-2xl shadow-2xl space-y-4 font-mono text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  <Sparkles className="w-5 h-5 text-amber-400 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-amber-300">SISTEMA AUTOCONFIGURADO</h3>
                  <span className="text-[10px] text-emerald-400 font-bold uppercase">Optimización Real de Borde</span>
                </div>
              </div>
              <button
                onClick={() => setAutoConfigSummary(null)}
                className="text-slate-400 hover:text-slate-100 p-1"
              >
                ✕
              </button>
            </div>

            <p className="text-slate-300 leading-relaxed font-sans">
              {autoConfigSummary.msg}
            </p>

            <div className="space-y-2 p-3 bg-slate-900/90 rounded-xl border border-slate-800 text-slate-300">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Motor de Hardware:</span>
                <span className="font-bold text-cyan-300">{autoConfigSummary.deviceUsed}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Módulos AGI Activados:</span>
                <span className="font-bold text-emerald-400">{autoConfigSummary.modulesCount} de 7 Módulos</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Origen Inferencia Cruda:</span>
                <span className="font-bold text-amber-300 uppercase">{autoConfigSummary.provider}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Modo de Respuesta:</span>
                <span className="font-bold text-emerald-300">Sintético Natural & Directo</span>
              </div>
            </div>

            <button
              onClick={() => setAutoConfigSummary(null)}
              className="w-full py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black rounded-xl shadow-lg transition-all text-xs"
            >
              ¡Entendido! Aplicar Configuración
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
