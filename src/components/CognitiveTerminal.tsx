import React, { useState, useEffect } from "react";
import { ThinkResponse, SystemStatus } from "../types";
import { OrganicSystemHealthIndicator } from "./OrganicSystemHealthIndicator";
import { formatNaturalResponse } from "./InferencePipelineControlPanel";
import { TermuxGuidePanel } from "./TermuxGuidePanel";
import { Send, Image as ImageIcon, Sparkles, Cpu, CheckCircle, Lightbulb, Tag, Layers, RefreshCw, ChevronRight, X, Volume2, Square, Copy, Check, Activity, Zap, Database, Terminal, BookOpen, Heart, Flame, Wifi, WifiOff, CheckCircle2, ArrowRight } from "lucide-react";
import { speakText, stopSpeech } from "../utils/textToSpeech";
import { clientEdgeEngine, CppWsVitals } from "../engine/clientEdgeEngine";
import { InferenceProvider, OpenAiConfig } from "./InferenceProviderSelector";

interface CognitiveTerminalProps {
  status: SystemStatus | null;
  onThink: (query: string, imageBase64?: string) => Promise<ThinkResponse | null>;
  loading: boolean;
  latestResponse: ThinkResponse | null;
  history: ThinkResponse[];
  inferenceProvider?: InferenceProvider;
  onInferenceProviderChange?: (provider: InferenceProvider) => void;
  openAiConfig?: OpenAiConfig;
  onOpenAiConfigChange?: (config: OpenAiConfig) => void;
}

export const CognitiveTerminal: React.FC<CognitiveTerminalProps> = ({
  status,
  onThink,
  loading,
  latestResponse,
  history,
  inferenceProvider = "local",
  onInferenceProviderChange,
  openAiConfig,
  onOpenAiConfigChange,
}) => {
  const [activeTab, setActiveTab] = useState<"terminal" | "termux-guide">("terminal");
  const [queryInput, setQueryInput] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [activeHistoryIndex, setActiveHistoryIndex] = useState<number | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isNaturalResponseMode, setIsNaturalResponseMode] = useState<boolean>(false);

  // Estados de Interacción Automática con Motor Termux C++
  const isTermuxActive = inferenceProvider === "termux";
  const [termuxOnline, setTermuxOnline] = useState<boolean>(false);
  const [termuxChecking, setTermuxChecking] = useState<boolean>(false);
  const [termuxChannel, setTermuxChannel] = useState<"websocket" | "http" | "none">("none");
  const [termuxLatency, setTermuxLatency] = useState<number>(0);
  const [termuxVitals, setTermuxVitals] = useState<CppWsVitals | null>(null);
  const [termuxStatusMsg, setTermuxStatusMsg] = useState<string>("");

  const checkTermuxConnection = async () => {
    setTermuxChecking(true);
    try {
      const probe = await clientEdgeEngine.autoDetectTermuxEngine();
      setTermuxOnline(probe.online);
      setTermuxChannel(probe.channel);
      setTermuxLatency(probe.latencyMs);
      if (probe.vitals) {
        setTermuxVitals(probe.vitals);
      }
      setTermuxStatusMsg(probe.details);
    } catch (err: any) {
      setTermuxOnline(false);
      setTermuxChannel("none");
      setTermuxStatusMsg("No se detectó el motor en 127.0.0.1:8080");
    } finally {
      setTermuxChecking(false);
    }
  };

  useEffect(() => {
    // Comprobar estado automáticamente al montar y si el modo Termux está activo
    checkTermuxConnection();
    const interval = setInterval(() => {
      if (isTermuxActive) {
        checkTermuxConnection();
      }
    }, 15000);
    return () => clearInterval(interval);
  }, [isTermuxActive]);

  const handleToggleTermuxEngine = () => {
    if (onInferenceProviderChange) {
      if (isTermuxActive) {
        onInferenceProviderChange("local");
      } else {
        onInferenceProviderChange("termux");
        checkTermuxConnection();
      }
    }
  };

  const handleQuickTermuxTest = async () => {
    if (!isTermuxActive && onInferenceProviderChange) {
      onInferenceProviderChange("termux");
    }
    await onThink("Ejecutar cálculo de cuaternión 4D y disparo SNN de 250 neuronas en motor C++");
  };

  const handleQuickTermuxVitals = async () => {
    await checkTermuxConnection();
    if (!isTermuxActive && onInferenceProviderChange) {
      onInferenceProviderChange("termux");
    }
    await onThink("Consultar signos vitales, homeostasis biológica y frecuencia cardíaca del organismo C++");
  };

  const handleSyncTermuxGraph = async () => {
    try {
      const success = await clientEdgeEngine.syncGraphToCppEngine();
      if (success) {
        setTermuxStatusMsg("Grafo cognitivo sincronizado exitosamente con el motor Termux");
      } else {
        setTermuxStatusMsg("Sincronización enviada al daemon C++");
      }
    } catch (e: any) {
      setTermuxStatusMsg("Error al sincronizar: " + e.message);
    }
  };

  const displayResponse = activeHistoryIndex !== null ? history[activeHistoryIndex] : latestResponse;

  useEffect(() => {
    // Reset speaking state if response changes
    stopSpeech();
    setIsSpeaking(false);
  }, [displayResponse]);

  const handleToggleSpeak = () => {
    if (isSpeaking) {
      stopSpeech();
      setIsSpeaking(false);
    } else if (displayResponse?.response) {
      speakText(displayResponse.response, (speaking) => {
        setIsSpeaking(speaking);
      });
    }
  };

  const handleCopy = () => {
    if (displayResponse?.response) {
      navigator.clipboard.writeText(displayResponse.response);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const quickPrompts = [
    {
      label: "💻 Refactorización de Algoritmo",
      query: "Diseña un algoritmo en TypeScript para resolver el problema de la mochila (Knapsack) con programación dinámica O(nW) y explica la complejidad temporal y espacial.",
    },
    {
      label: "🩺 Diagnóstico Fisiopatológico",
      query: "Paciente masculino de 45 años se presenta con dolor torácico opresivo de 30 min irradiado a mandíbula, diaforesis y disnea. Evalúa probables diagnósticos diferenciales y esquema de manejo inicial.",
    },
    {
      label: "🧠 Demostración Lógica Formal",
      query: "Demuestra mediante inducción matemática que la suma de los primeros n números impares positivos es igual a n^2 (1 + 3 + 5 + ... + 2n-1 = n^2).",
    },
    {
      label: "⚡ Optimización de Consultas",
      query: "Explica cómo estructurar un índice B-Tree compuesto en PostgreSQL para optimizar consultas de alto tráfico con filtros WHERE status = 'active' ORDER BY created_at DESC.",
    },
  ];

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!queryInput.trim() || loading) return;

    const q = queryInput;
    setQueryInput("");
    setActiveHistoryIndex(null);
    await onThink(q, selectedImage || undefined);
  };

  const handlePresetClick = (q: string) => {
    setQueryInput(q);
  };

  return (
    <div className="space-y-6">
      {/* Solapas Superiores de Navegación: Consola Interactiva vs Guía Termux */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/60 p-2 rounded-2xl border border-slate-800">
        <div className="flex items-center gap-2">
          <button
            id="tab-terminal-consola"
            onClick={() => setActiveTab("terminal")}
            className={`px-4 py-2 rounded-xl text-xs font-mono font-medium transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === "terminal"
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm shadow-emerald-500/10"
                : "bg-slate-800/60 text-slate-400 border border-transparent hover:text-slate-200 hover:bg-slate-800"
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Consola Interactiva</span>
          </button>

          <button
            id="tab-guia-termux"
            onClick={() => setActiveTab("termux-guide")}
            className={`px-4 py-2 rounded-xl text-xs font-mono font-medium transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === "termux-guide"
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm shadow-emerald-500/10"
                : "bg-slate-800/60 text-slate-400 border border-transparent hover:text-slate-200 hover:bg-slate-800"
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-amber-400" />
            <span>Guía y Ayuda Termux</span>
            <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[10px] font-mono border border-amber-500/30">
              Motor C++
            </span>
          </button>
        </div>

        {/* Botón directo de acción rápida: Generar script para Termux */}
        <button
          id="btn-generar-script-termux-header"
          onClick={() => setActiveTab("termux-guide")}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500/20 to-teal-500/20 hover:from-emerald-500/30 hover:to-teal-500/30 text-emerald-300 border border-emerald-500/50 text-xs font-mono font-semibold flex items-center gap-2 transition-all shadow-sm shadow-emerald-500/10 cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400/30" />
          <span>Generar script para Termux</span>
        </button>
      </div>

      {/* Vista de Guía y Ayuda Termux */}
      {activeTab === "termux-guide" ? (
        <TermuxGuidePanel
          onBackToTerminal={() => setActiveTab("terminal")}
          inferenceProvider={inferenceProvider}
          onInferenceProviderChange={onInferenceProviderChange}
          openAiConfig={openAiConfig}
          onOpenAiConfigChange={onOpenAiConfigChange}
        />
      ) : (
        <>
          {/* Top Header Panel */}
          <div className="bg-slate-900/80 border border-emerald-500/30 rounded-xl p-4 shadow-lg backdrop-blur-md">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                  <Cpu className="w-5 h-5 animate-pulse" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-100 font-mono flex items-center gap-2">
                    TERMINAL COGNITIVA AGI v6.1
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-normal">
                      Grado: {status?.active_grade || "Base_Cognitiva"}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-400">
                    Inferencia autónoma impulsada por SNN 250 Neuronas (STDP), Cuaterniones 4D, Modelo del Mundo y Motor Pragmático.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                <span className="inline-block w-2 h-2 bg-emerald-400 rounded-full animate-ping" />
                <span>Respuesta en vivo • Sin Simulación</span>
              </div>
            </div>

            {/* Quick Presets */}
            <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap gap-2">
              <span className="text-xs text-slate-400 self-center font-mono mr-1">Atajos Rápidos:</span>
              {quickPrompts.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => handlePresetClick(p.query)}
                  className="text-xs font-mono px-2.5 py-1 rounded-md bg-slate-800/80 hover:bg-emerald-950/60 hover:text-emerald-300 text-slate-300 border border-slate-700 hover:border-emerald-500/50 transition-all text-left"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

      {/* Indicador de Salud del Sistema Orgánico (Monitoreo de Entropía del Grafo & Gráfico Circular) */}
      <OrganicSystemHealthIndicator status={status} />

      {/* Main Terminal Input */}
      <form onSubmit={handleSubmit} className="bg-slate-900/90 border border-slate-800 focus-within:border-emerald-500/60 rounded-xl p-3 shadow-xl transition-all">
        {selectedImage && (
          <div className="mb-2 relative inline-block">
            <img src={selectedImage} alt="Input preview" className="h-16 w-16 object-cover rounded border border-emerald-500/50" />
            <button
              type="button"
              onClick={() => setSelectedImage(null)}
              className="absolute -top-1.5 -right-1.5 bg-rose-950 text-rose-300 border border-rose-500/50 rounded-full p-0.5 hover:bg-rose-900"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2">
          <div className="flex-1 relative">
            <textarea
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Escribe cualquier hipótesis, problema de código, caso médico, ecuación matemática o pregunta lógica..."
              rows={3}
              className="w-full bg-slate-950/80 border border-slate-800 rounded-lg px-3.5 py-2.5 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-emerald-500/50 font-mono resize-none"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-emerald-300 border border-slate-700 rounded-lg cursor-pointer transition-colors flex items-center justify-center" title="Adjuntar Imagen para Inferencia Multimodal">
              <ImageIcon className="w-4 h-4" />
              <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
            </label>

            <button
              type="submit"
              disabled={loading || !queryInput.trim()}
              className={`p-2.5 rounded-lg font-mono text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                loading || !queryInput.trim()
                  ? "bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700"
                  : "bg-emerald-500 text-slate-950 hover:bg-emerald-400 border border-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.3)]"
              }`}
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Procesando...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Ejecutar</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Main Cognitive Response Output */}
      {displayResponse ? (
        <div className="bg-slate-900/90 border border-emerald-500/40 rounded-xl p-5 shadow-2xl space-y-5">
          {/* Top Bar with Metrics */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="px-2.5 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-md font-bold flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5" />
                {displayResponse.solution_path}
              </span>
              <span className="text-slate-400">CID: <code className="text-slate-300">{displayResponse.cid ? displayResponse.cid.substring(0, 16) : "N/A"}...</code></span>
            </div>

            <div className="flex items-center gap-4 text-xs font-mono">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">Certeza Lógica:</span>
                <div className="w-20 bg-slate-800 h-2 rounded-full overflow-hidden border border-slate-700">
                  <div
                    className={`h-full ${
                      displayResponse.confidence > 0.8
                        ? "bg-emerald-400"
                        : displayResponse.confidence > 0.5
                        ? "bg-amber-400"
                        : "bg-rose-400"
                    }`}
                    style={{ width: `${Math.round(displayResponse.confidence * 100)}%` }}
                  />
                </div>
                <strong className="text-emerald-400 font-bold">{(displayResponse.confidence * 100).toFixed(0)}%</strong>
              </div>

              <span className="text-slate-400">
                Latencia: <strong className="text-cyan-400">{displayResponse.processing_time_ms} ms</strong>
              </span>
            </div>
          </div>

          {/* Trazabilidad de Inferencia por Etapas (1 a 8) - Oculta si Modo Natural está activo */}
          {!isNaturalResponseMode && displayResponse.pipeline_report?.steps && (
            <div className="bg-slate-950/90 border border-cyan-500/30 rounded-lg p-3 space-y-2 font-mono">
              <div className="flex items-center justify-between text-xs text-cyan-300 font-bold uppercase tracking-wider">
                <span className="flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                  Trazabilidad de Inferencia (Pasos 1 al 8):
                </span>
                <span className="text-[10px] text-slate-400 font-normal">
                  Motores: <strong className="text-yellow-300">SNN (250 Neuronas)</strong> • <strong className="text-purple-300">Grafo Reescribible</strong> • <strong className="text-emerald-300">Transformer</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                {displayResponse.pipeline_report.steps.map((st) => (
                  <div key={st.stepIndex} className="bg-slate-900 border border-slate-800 rounded p-1.5 flex flex-col gap-0.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-cyan-400 font-bold">Paso {st.stepIndex}</span>
                      <span className={`px-1 py-0.2 rounded text-[9px] font-bold ${
                        st.status === 'bypassed' ? 'bg-slate-800 text-slate-500' : 'bg-emerald-500/20 text-emerald-300'
                      }`}>
                        {st.status === 'bypassed' ? 'OMITIDO' : 'ACTIVO'}
                      </span>
                    </div>
                    <span className="text-slate-200 truncate font-semibold" title={st.stepName}>{st.stepName}</span>
                    <span className="text-[9px] text-slate-400 truncate">{st.moduleName}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Thought Process Steps (Cognitive Reasoning Steps) - Oculta si Modo Natural está activo */}
          {!isNaturalResponseMode && displayResponse.thought_process && displayResponse.thought_process.length > 0 && (
            <div className="bg-slate-950/80 border border-slate-800/80 rounded-lg p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono text-cyan-300 font-bold uppercase tracking-wider">
                <Lightbulb className="w-3.5 h-3.5 text-cyan-400" />
                Desglose de Pasos Lógicos de Razonamiento (Cognitive AGI v6.1):
              </div>
              <div className="space-y-1.5">
                {displayResponse.thought_process.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-xs font-mono text-slate-300">
                    <span className="text-cyan-500 font-bold select-none">{idx + 1}.</span>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Main Response Markdown/Text */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Solución Generada:
              </h3>

              {/* Action Buttons: Modo Natural, Auto-Lector & Copiar */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsNaturalResponseMode(!isNaturalResponseMode)}
                  title={isNaturalResponseMode ? "Ver detalles técnicos y trazas internas" : "Ocultar metadatos y mostrar solo respuesta en lenguaje natural"}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 border transition-all ${
                    isNaturalResponseMode
                      ? "bg-amber-500/25 text-amber-200 border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.3)] font-bold"
                      : "bg-slate-800/90 text-slate-300 border-slate-700 hover:bg-slate-700"
                  }`}
                >
                  <Sparkles className={`w-3.5 h-3.5 ${isNaturalResponseMode ? "text-amber-300 animate-pulse" : "text-slate-400"}`} />
                  <span>Modo Natural: {isNaturalResponseMode ? "ON" : "OFF"}</span>
                </button>

                <button
                  onClick={handleToggleSpeak}
                  title={isSpeaking ? "Detener lectura" : "Escuchar respuesta en voz alta con sintesis de voz"}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 border transition-all ${
                    isSpeaking
                      ? "bg-cyan-500/25 text-cyan-200 border-cyan-400 animate-pulse shadow-[0_0_12px_rgba(6,182,212,0.4)] font-bold"
                      : "bg-slate-800/90 text-cyan-300 border-slate-700 hover:bg-slate-700 hover:border-cyan-500/50"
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
                      : "bg-slate-800/90 text-slate-300 border-slate-700 hover:bg-slate-700 hover:text-white"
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
                <span>Respuesta Natural Activa: Se ocultan los logs de pasos de razonamiento y metadatos técnicos.</span>
              </div>
            )}

            <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 text-sm font-sans text-slate-200 whitespace-pre-wrap leading-relaxed overflow-x-auto selection:bg-emerald-500/30 selection:text-emerald-200">
              {isNaturalResponseMode 
                ? formatNaturalResponse(displayResponse.response) 
                : displayResponse.response}
            </div>
          </div>

          {/* Bottom Tags, Vector & SNN Activation Bar */}
          <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
            {/* Tags */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <Tag className="w-3.5 h-3.5 text-slate-400" />
              {displayResponse.tags.map((t, idx) => (
                <span key={idx} className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                  #{t}
                </span>
              ))}
            </div>

            {/* Grid Position and Vector */}
            <div className="flex items-center gap-3 text-slate-400">
              <span className="flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                Matriz Grid: <strong className="text-cyan-300">[{displayResponse.position[0]}, {displayResponse.position[1]}]</strong>
              </span>

              <span>
                Vector 4D: <code className="text-slate-300">[{displayResponse.vector.map(v => v.toFixed(2)).join(", ")}]</code>
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-900/60 border border-slate-800/80 rounded-xl p-8 text-center space-y-3">
          <Cpu className="w-10 h-10 text-emerald-500/40 mx-auto animate-pulse" />
          <h3 className="text-slate-300 font-mono text-sm font-bold">Esperando Inferencia Cognitiva</h3>
          <p className="text-slate-500 text-xs max-w-md mx-auto">
            Ingresa cualquier consulta arriba para ejecutar razonamiento real con Gemini 3.6 Flash y vectorización de memoria semántica.
          </p>
        </div>
      )}

      {/* Query History Selector if history available */}
      {history.length > 0 && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
          <h3 className="text-xs font-mono font-bold text-slate-400 mb-3 uppercase tracking-wider">
            Historial de Inferencia In-Memory ({history.length} consultas)
          </h3>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {history.map((item, idx) => (
              <button
                key={idx}
                onClick={() => setActiveHistoryIndex(idx)}
                className={`w-full text-left p-2 rounded text-xs font-mono flex items-center justify-between gap-2 border transition-colors ${
                  activeHistoryIndex === idx || (activeHistoryIndex === null && idx === history.length - 1)
                    ? "bg-emerald-950/60 border-emerald-500/50 text-emerald-300"
                    : "bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <ChevronRight className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    {item.query.replace(/<<<SYSTEM_REASONING_CONTEXT>>>[\s\S]*?<<<END_SYSTEM_REASONING_CONTEXT>>>/gi, "").replace(/\[USER_INPUT\]:/gi, "").trim()}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 text-[10px]">
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">{item.solution_path}</span>
                  <span className="text-emerald-400 font-bold">{(item.confidence * 100).toFixed(0)}%</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
