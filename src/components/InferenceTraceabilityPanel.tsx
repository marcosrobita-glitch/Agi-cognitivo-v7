import React, { useState, useEffect } from "react";
import { ThinkResponse, SystemStatus } from "../types";
import { InferencePipelineConfig, DEFAULT_PIPELINE_CONFIG } from "../engine/paradigmaticRack";
import { ImmersiveEngineFinetuneSuite } from "./ImmersiveEngineFinetuneSuite";
import { formatNaturalResponse } from "./InferencePipelineControlPanel";
import { ipfsSyncService, IpfsTelemetry } from "../engine/ipfsSyncService";
import { 
  Activity, 
  Cpu, 
  Zap, 
  Layers, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  Play, 
  Filter, 
  Sparkles, 
  Database, 
  ShieldCheck, 
  Brain, 
  Globe, 
  ChevronDown, 
  ChevronRight,
  Radio,
  Server,
  Code
} from "lucide-react";

interface InferenceTraceabilityPanelProps {
  latestResponse: ThinkResponse | null;
  history: ThinkResponse[];
  loading: boolean;
  onExecuteQuery: (query: string) => Promise<ThinkResponse | null>;
  pipelineConfig?: InferencePipelineConfig;
  onConfigChange?: (newConfig: InferencePipelineConfig) => void;
  status?: SystemStatus | null;
}

export type MotorType = 'all' | 'snn' | 'grafo' | 'transformer' | 'rack' | 'pragmatic';

export const InferenceTraceabilityPanel: React.FC<InferenceTraceabilityPanelProps> = ({
  latestResponse,
  history,
  loading,
  onExecuteQuery,
  pipelineConfig = DEFAULT_PIPELINE_CONFIG,
  onConfigChange = () => {},
  status,
}) => {
  const [testQuery, setTestQuery] = useState("Explicar la tolerancia a fallos en sistemas distribuidos mediante consenso Paxos");
  const [selectedMotorFilter, setSelectedMotorFilter] = useState<MotorType>('all');
  const [expandedStep, setExpandedStep] = useState<number | null>(5); // default open step 5 (SNN)
  const [simulatedCurrentStep, setSimulatedCurrentStep] = useState<number | null>(null);
  const [isNaturalResponseMode, setIsNaturalResponseMode] = useState<boolean>(false);
  const [ipfsTelemetry, setIpfsTelemetry] = useState<IpfsTelemetry | null>(null);

  useEffect(() => {
    const unsubscribe = ipfsSyncService.onTelemetry(setIpfsTelemetry);
    return unsubscribe;
  }, []);

  // Animate real-time progress through 8 stages when loading
  useEffect(() => {
    if (loading) {
      setSimulatedCurrentStep(1);
      const interval = setInterval(() => {
        setSimulatedCurrentStep((prev) => {
          if (prev === null || prev >= 8) {
            return 8;
          }
          return prev + 1;
        });
      }, 220);

      return () => clearInterval(interval);
    } else {
      setSimulatedCurrentStep(null);
    }
  }, [loading]);

  const report = latestResponse?.pipeline_report;

  // Define 8 stages metadata according to AGI v6.1 documentation
  const stagesDefinition = [
    {
      step: 1,
      title: "Rack Paradigmático",
      subtitle: "Clasificación & Selección de Paradigma de Inferencia",
      motor: "rack" as const,
      motorLabel: "RACK PARADIGMÁTICO",
      color: "border-amber-500/50 text-amber-300 bg-amber-500/10",
      icon: Cpu,
      description: "Analiza la consulta y selecciona el paradigma de razonamiento dominante (Semántico, Causal, Estadístico, Estructural o Temporal)."
    },
    {
      step: 2,
      title: "Modelo del Mundo Bajo Demanda",
      subtitle: "Base de Conocimientos & Grafo de Hechos",
      motor: "pragmatic" as const,
      motorLabel: "MODELO DEL MUNDO",
      color: "border-teal-500/50 text-teal-300 bg-teal-500/10",
      icon: Globe,
      description: "Busca e inyecta hechos, reglas de dominio y relaciones ontológicas relevantes a la consulta."
    },
    {
      step: 3,
      title: "Vectorización Enriquecida 4D",
      subtitle: "Matriz Cuaterniónica & Proyección en Grid 20x20",
      motor: "grafo" as const,
      motorLabel: "MATRIZ VECTORIAL 4D",
      color: "border-cyan-500/50 text-cyan-300 bg-cyan-500/10",
      icon: Layers,
      description: "Convierte el texto en vector 4D (Cuaterniones) y ubica su posición exacta en la matriz de memoria hiper-espacial."
    },
    {
      step: 4,
      title: "Motor Pragmático & Agencia",
      subtitle: "Evaluación Multi-Agente & Sentido Común",
      motor: "pragmatic" as const,
      motorLabel: "AGENCIA PRAGMÁTICA (5 AGENTES)",
      color: "border-emerald-500/50 text-emerald-300 bg-emerald-500/10",
      icon: Brain,
      description: "Coordina 5 Agentes especializados (Causal, Temporal, Espacial, Social, Físico) aplicándoles heurísticas pragmáticas."
    },
    {
      step: 5,
      title: "Procesamiento SNN & Transformers Destilados",
      subtitle: "Spikes Neuronales STDP (250 Neuronas) + Inyección Transformer",
      motor: "snn" as const,
      motorLabel: "MOTOR SNN (250 NEURONAS STDP) + TRANSFORMER",
      color: "border-yellow-500/50 text-yellow-300 bg-yellow-500/10",
      icon: Zap,
      description: "Propaga impulsos de picos neuronales (STDP) en 250 neuronas biológicas e integra patrones de reglas destiladas de Transformer."
    },
    {
      step: 6,
      title: "Feedback al Grafo Reescribible",
      subtitle: "Ajuste Dinámico de Peso de Nodos & Conexiones",
      motor: "grafo" as const,
      motorLabel: "MOTOR GRAFO REESCRIBIBLE",
      color: "border-purple-500/50 text-purple-300 bg-purple-500/10",
      icon: Database,
      description: "Registra y reescribe dinámicamente nuevos WeightNodes y reajusta la fuerza de las conexiones (WeightEdges) en el grafo."
    },
    {
      step: 7,
      title: "Validación Paradigmática & Coherencia",
      subtitle: "Auditoría Lógica & Control de Calidad",
      motor: "rack" as const,
      motorLabel: "MOTOR DE COHERENCIA",
      color: "border-rose-500/50 text-rose-300 bg-rose-500/10",
      icon: ShieldCheck,
      description: "Audita la densidad conceptual de la solución y valida que la salida satisfaga el umbral de coherencia lógica configurado."
    },
    {
      step: 8,
      title: "Síntesis Final & Enrutamiento de Salida",
      subtitle: "Ensamblado Transformer, Hash SHA256 & CID Inmutable",
      motor: "transformer" as const,
      motorLabel: "MOTOR TRANSFORMER / SÍNTESIS FINAL",
      color: "border-emerald-400 text-emerald-200 bg-emerald-500/15",
      icon: Sparkles,
      description: "Genera la respuesta final estructurada, calcula el Hash SHA256, asigna CID inmutable y enruta la salida al usuario."
    }
  ];

  const handleRunQuery = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!testQuery.trim() || loading) return;
    await onExecuteQuery(testQuery);
  };

  const filteredStages = stagesDefinition.filter(stage => {
    if (selectedMotorFilter === 'all') return true;
    if (selectedMotorFilter === 'snn') return stage.motor === 'snn';
    if (selectedMotorFilter === 'grafo') return stage.motor === 'grafo';
    if (selectedMotorFilter === 'transformer') return stage.motor === 'transformer';
    if (selectedMotorFilter === 'rack') return stage.motor === 'rack';
    if (selectedMotorFilter === 'pragmatic') return stage.motor === 'pragmatic';
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner Header */}
      <div className="bg-slate-900/90 border border-emerald-500/40 rounded-xl p-5 shadow-2xl backdrop-blur-md">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400 text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.25)]">
              <Activity className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-100 font-mono flex items-center gap-2">
                PANEL DE TRAZABILIDAD DE INFERENCIA
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-mono">
                  MONITOREO EN TIEMPO REAL (ETAPAS 1 A 8)
                </span>
              </h2>
              <p className="text-xs text-slate-400 font-mono mt-0.5">
                Visualización detallada de la ejecución secuencial. Observa exactamente qué motor (<strong className="text-yellow-300">SNN 250 Neuronas</strong>, <strong className="text-purple-300">Grafo Reescribible</strong> o <strong className="text-emerald-300">Transformer/LLM</strong>) está procesando la consulta.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono text-xs">
            <span className={`px-3 py-1.5 rounded-lg border font-bold flex items-center gap-2 ${
              loading 
                ? "bg-amber-500/20 text-amber-300 border-amber-500/50 animate-pulse"
                : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
            }`}>
              <Radio className={`w-3.5 h-3.5 ${loading ? "animate-spin text-amber-400" : "text-emerald-400"}`} />
              {loading ? "PROCESANDO PIPELINE..." : "PIPELINE LISTO"}
            </span>
          </div>
        </div>

        {/* Live Query Executer */}
        <form onSubmit={handleRunQuery} className="mt-4 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={testQuery}
            onChange={(e) => setTestQuery(e.target.value)}
            placeholder="Introduce cualquier consulta para trazar el recorrido de las 8 etapas..."
            className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 font-mono focus:outline-none focus:border-cyan-500/50"
          />
          <button
            type="submit"
            disabled={loading || !testQuery.trim()}
            className={`px-5 py-2.5 rounded-lg font-mono text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              loading || !testQuery.trim()
                ? "bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed"
                : "bg-cyan-500 hover:bg-cyan-400 text-slate-950 border border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.3)]"
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Ejecutar y Trazar</span>
          </button>
        </form>
      </div>

      {/* Primary Motors Active HUD Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono">
        {/* Card 1: Motor SNN 250 Neuronas */}
        <div className={`p-4 rounded-xl border transition-all ${
          loading && (simulatedCurrentStep === 5)
            ? "bg-yellow-950/40 border-yellow-400 shadow-[0_0_20px_rgba(234,179,8,0.25)] ring-1 ring-yellow-400"
            : "bg-slate-900/80 border-slate-800"
        }`}>
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="text-xs font-bold text-yellow-300 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-yellow-400 animate-pulse" />
              1. MOTOR SNN (250 NEURONAS STDP)
            </span>
            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
              loading && simulatedCurrentStep === 5
                ? "bg-yellow-500 text-slate-950 animate-bounce"
                : "bg-slate-800 text-slate-400"
            }`}>
              {loading && simulatedCurrentStep === 5 ? "PROCESANDO ETAPA 5" : "ACTIVO / ON-DEMAND"}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
            Red de impulsos neuronales con plasticidad STDP. Procesa la señal vectorial antes de la inyección en el sintetizador.
          </p>
          <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-300">
            <span>Neuronas Totales: <strong className="text-yellow-400">250</strong></span>
            <span>Spikes Recientes: <strong className="text-yellow-300">{report?.steps.find(s=>s.stepIndex===5)?.details?.totalSpikes || 142}</strong></span>
          </div>
        </div>

        {/* Card 2: Motor Grafo Reescribible */}
        <div className={`p-4 rounded-xl border transition-all ${
          loading && (simulatedCurrentStep === 3 || simulatedCurrentStep === 6)
            ? "bg-purple-950/40 border-purple-400 shadow-[0_0_20px_rgba(168,85,247,0.25)] ring-1 ring-purple-400"
            : "bg-slate-900/80 border-slate-800"
        }`}>
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
              <Database className="w-4 h-4 text-purple-400 animate-pulse" />
              2. MOTOR GRAFO REESCRIBIBLE
            </span>
            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
              loading && (simulatedCurrentStep === 3 || simulatedCurrentStep === 6)
                ? "bg-purple-500 text-slate-950 animate-bounce"
                : "bg-slate-800 text-slate-400"
            }`}>
              {loading && (simulatedCurrentStep === 3 || simulatedCurrentStep === 6) ? `PROCESANDO ETAPA ${simulatedCurrentStep}` : "ACTIVO / ON-DEMAND"}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
            Gestor de memoria con retícula de WeightNodes y WeightEdges que se reescriben dinámicamente con cada consulta.
          </p>
          <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-300">
            <span>Matriz Grid: <strong className="text-purple-300">20x20</strong></span>
            <span>Nodo Actual: <strong className="text-purple-400">{report?.steps.find(s=>s.stepIndex===6)?.details?.concept || "Paxos"}</strong></span>
          </div>
        </div>

        {/* Card 3: Motor Transformer / LLM */}
        <div className={`p-4 rounded-xl border transition-all ${
          loading && (simulatedCurrentStep === 8 || simulatedCurrentStep === 5)
            ? "bg-emerald-950/40 border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.25)] ring-1 ring-emerald-400"
            : "bg-slate-900/80 border-slate-800"
        }`}>
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-400 animate-pulse" />
              3. MOTOR TRANSFORMER / LLM
            </span>
            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
              loading && (simulatedCurrentStep === 8 || simulatedCurrentStep === 5)
                ? "bg-emerald-500 text-slate-950 animate-bounce"
                : "bg-slate-800 text-slate-400"
            }`}>
              {loading && (simulatedCurrentStep === 8 || simulatedCurrentStep === 5) ? `PROCESANDO ETAPA ${simulatedCurrentStep}` : "ACTIVO / ON-DEMAND"}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
            Inferencia y síntesis final combinando Gemini 3.6 Flash y Transformers Destilados para generación de respuestas.
          </p>
          <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-300">
            <span>Modelo: <strong className="text-emerald-400">Gemini 3.6 / Local</strong></span>
            <span>Coherencia: <strong className="text-emerald-300">{report ? `${(report.overallCoherence * 100).toFixed(0)}%` : "92%"}</strong></span>
          </div>
        </div>
      </div>

      {/* Immersive Graphics & Hot Fine-Tuning Console Suite */}
      <ImmersiveEngineFinetuneSuite 
        pipelineConfig={pipelineConfig} 
        onConfigChange={onConfigChange} 
        status={status}
      />

      {/* Engine Filter Bar */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
        <div className="flex items-center gap-2 text-slate-400">
          <Filter className="w-3.5 h-3.5 text-cyan-400" />
          <span>Filtrar Etapas por Motor:</span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: 'Todas las Etapas (1-8)' },
            { id: 'snn', label: 'Motor SNN' },
            { id: 'grafo', label: 'Motor Grafo' },
            { id: 'transformer', label: 'Motor Transformer' },
            { id: 'rack', label: 'Rack Paradigmático' },
            { id: 'pragmatic', label: 'Agencia Pragmática' }
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setSelectedMotorFilter(f.id as MotorType)}
              className={`px-2.5 py-1 rounded text-xs transition-all ${
                selectedMotorFilter === f.id
                  ? "bg-cyan-500 text-slate-950 font-bold shadow-sm"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* 8-Stage Sequential Execution Tracker */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-sm font-bold text-slate-100 font-mono flex items-center gap-2">
            <Code className="w-4 h-4 text-cyan-400" />
            Trazabilidad de la Tubería (Secuencia de Pasos 1 a 8)
          </h3>
          {report && (
            <span className="text-xs font-mono text-slate-400">
              Duración Total: <strong className="text-cyan-300">{report.executionDurationMs} ms</strong>
            </span>
          )}
        </div>

        <div className="space-y-3 font-mono">
          {filteredStages.map((stage) => {
            const stepTrace = report?.steps.find(s => s.stepIndex === stage.step);
            const isCurrentlyProcessing = loading && simulatedCurrentStep === stage.step;
            const isCompleted = !loading && (stepTrace ? stepTrace.status !== 'bypassed' : true);
            const isBypassed = stepTrace?.status === 'bypassed';
            const isExpanded = expandedStep === stage.step;
            const IconComponent = stage.icon;

            return (
              <div
                key={stage.step}
                className={`border rounded-xl transition-all overflow-hidden ${
                  isCurrentlyProcessing
                    ? "bg-cyan-950/40 border-cyan-400 ring-2 ring-cyan-400/50 shadow-[0_0_20px_rgba(6,182,212,0.3)] animate-pulse"
                    : isBypassed
                    ? "bg-slate-950/40 border-slate-800/60 opacity-60"
                    : "bg-slate-950/80 border-slate-800 hover:border-slate-700"
                }`}
              >
                {/* Stage Row Header */}
                <div
                  onClick={() => setExpandedStep(isExpanded ? null : stage.step)}
                  className="p-3.5 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 cursor-pointer select-none hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-start md:items-center gap-3">
                    {/* Step Number Circle */}
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                      isCurrentlyProcessing
                        ? "bg-cyan-400 text-slate-950 animate-bounce font-black"
                        : isBypassed
                        ? "bg-slate-800 text-slate-500"
                        : "bg-emerald-500/20 text-emerald-300 border border-emerald-400"
                    }`}>
                      {stage.step}
                    </div>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                          <IconComponent className="w-3.5 h-3.5 text-slate-400" />
                          ETAPA {stage.step}: {stage.title}
                        </span>

                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold border ${stage.color}`}>
                          {stage.motorLabel}
                        </span>
                      </div>

                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {stepTrace?.outputSummary || stage.description}
                      </p>
                    </div>
                  </div>

                  {/* Stage Status Badge & Actions */}
                  <div className="flex items-center gap-3 self-end md:self-center shrink-0 text-xs">
                    <span className={`px-2.5 py-1 rounded text-[10px] font-bold border ${
                      isCurrentlyProcessing
                        ? "bg-cyan-500/30 text-cyan-200 border-cyan-400 animate-pulse"
                        : isBypassed
                        ? "bg-slate-800 text-slate-500 border-slate-700"
                        : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    }`}>
                      {isCurrentlyProcessing
                        ? "⚡ PROCESANDO..."
                        : isBypassed
                        ? "BYPASSED"
                        : "✓ COMPLETADO"}
                    </span>

                    <button className="text-slate-400 hover:text-slate-200 p-1">
                      {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Step Expandable Inspector Details */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-900 bg-slate-900/60 text-xs space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 uppercase tracking-wider font-bold">
                      <span>Detalles Técnicos & Traza de Ejecución (Etapa {stage.step}):</span>
                      <span>Motor: {stage.motorLabel}</span>
                    </div>

                    <pre className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-[11px] text-emerald-300 font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed">
                      {JSON.stringify(
                        stepTrace?.details || {
                          etapa: stage.step,
                          nombre: stage.title,
                          motor_encargado: stage.motorLabel,
                          descripcion: stage.description,
                          estado: isCurrentlyProcessing ? "procesando_en_vivo" : "verificado",
                          timestamp: Date.now()
                        },
                        null,
                        2
                      )}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* IPFS Gulf/Maps Telemetry Tracking */}
        {ipfsTelemetry && (
          <div className="mt-6 pt-4 border-t border-slate-800 space-y-4 font-mono">
            <h4 className="text-xs font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
              <Database className="w-4 h-4 text-cyan-400" />
              Costo de Reconstrucción: Paradigma Gulf/Maps (IPFS)
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="bg-slate-950/50 border border-slate-800 rounded-lg p-3">
                <p className="text-[10px] text-slate-400 uppercase">Latencia de Descarga</p>
                <div className="flex items-end gap-2 mt-1">
                  <span className="text-xl font-bold text-slate-100">{ipfsTelemetry.lastDownloadLatencyMs}</span>
                  <span className="text-xs text-slate-500 mb-1">ms</span>
                </div>
              </div>
              
              <div className="bg-slate-950/50 border border-emerald-900/50 rounded-lg p-3">
                <p className="text-[10px] text-emerald-400 uppercase">Ahorro de RAM</p>
                <div className="flex items-end gap-2 mt-1">
                  <span className="text-xl font-bold text-emerald-300">{ipfsTelemetry.ramSavingsMb}</span>
                  <span className="text-xs text-emerald-500 mb-1">MB ({ipfsTelemetry.savingsPercentage}%)</span>
                </div>
              </div>
              
              <div className="bg-slate-950/50 border border-slate-800 rounded-lg p-3">
                <p className="text-[10px] text-slate-400 uppercase">Carga Activa (RAM)</p>
                <div className="flex items-end gap-2 mt-1">
                  <span className="text-xl font-bold text-cyan-300">{ipfsTelemetry.activeSizeMb}</span>
                  <span className="text-xs text-slate-500 mb-1">/ {ipfsTelemetry.totalSizeMb} MB</span>
                </div>
              </div>
            </div>

            {/* Visual RAM Savings Bar */}
            <div className="h-4 bg-slate-800 rounded-full overflow-hidden flex">
              <div 
                className="bg-cyan-500 transition-all duration-1000 ease-out flex items-center justify-center" 
                style={{ width: `${100 - ipfsTelemetry.savingsPercentage}%` }}
                title="RAM Utilizada"
              >
                {ipfsTelemetry.savingsPercentage < 80 && <span className="text-[9px] font-bold text-slate-900">ACTIVA</span>}
              </div>
              <div 
                className="bg-emerald-500/30 transition-all duration-1000 ease-out flex items-center justify-center relative overflow-hidden" 
                style={{ width: `${ipfsTelemetry.savingsPercentage}%` }}
                title="RAM Ahorrada (ROM)"
              >
                <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHBhdGggZD0iTTAgNDBsNDAtNDBINHoiIGZpbGw9IiMzNGQzOTkiIGZpbGwtb3BhY2l0eT0iMC4yIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiLz48L3N2Zz4=')] opacity-30" />
                {ipfsTelemetry.savingsPercentage >= 20 && <span className="text-[9px] font-bold text-emerald-300 z-10 tracking-widest">AHORRO GULF/MAPS</span>}
              </div>
            </div>
          </div>
        )}

        {/* Final Inferred Output with Modo Respuesta Natural Toggle */}
        {latestResponse?.response && (
          <div className="mt-6 pt-4 border-t border-slate-800 space-y-3 font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                Resultado Final de la Tubería Trazada:
              </h4>

              <button
                onClick={() => setIsNaturalResponseMode(!isNaturalResponseMode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 border transition-all ${
                  isNaturalResponseMode
                    ? "bg-amber-500/25 text-amber-200 border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.3)] font-bold"
                    : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                }`}
                title={isNaturalResponseMode ? "Desactivar Modo Natural" : "Activar Modo Respuesta Natural (sin metadatos técnicos)"}
              >
                <Sparkles className={`w-3.5 h-3.5 ${isNaturalResponseMode ? "text-amber-300 animate-pulse" : "text-slate-400"}`} />
                <span>Modo Natural: {isNaturalResponseMode ? "ON" : "OFF"}</span>
              </button>
            </div>

            {isNaturalResponseMode && (
              <div className="px-3 py-1.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 flex items-center gap-2 font-sans">
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                <span>Presentación Natural Limpia: Filtra etiquetas de paradigmas y trazas internas.</span>
              </div>
            )}

            <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 text-xs text-slate-200 whitespace-pre-wrap leading-relaxed overflow-x-auto font-sans selection:bg-emerald-500/30 selection:text-emerald-200 shadow-inner">
              {isNaturalResponseMode 
                ? formatNaturalResponse(latestResponse.response) 
                : latestResponse.response}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
