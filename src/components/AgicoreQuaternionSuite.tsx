import React, { useState, useEffect } from "react";
import { agicoreEngine, SequencePredictionResult, CandidateNode } from "../engine/agicoreEngine";
import { webglQuaternionAccelerator } from "../engine/webglQuaternionAccelerator";
import { useGpuCompute } from "../hooks/useGpuCompute";
import { MicroLLMEdgeControlPanel } from "./MicroLLMEdgeControlPanel";
import { Quaternion4DCanvasVisualizer } from "./Quaternion4DCanvasVisualizer";
import { 
  Cpu, 
  Zap, 
  Brain, 
  Layers, 
  Sliders, 
  Activity, 
  Sparkles, 
  Flame, 
  RefreshCw, 
  Search, 
  PlusCircle, 
  Database, 
  ShieldCheck, 
  ChevronRight,
  TrendingUp,
  BarChart2,
  Lock,
  Globe,
  Radio,
  Share2,
  Terminal,
  Play,
  RotateCcw
} from "lucide-react";

interface AgicoreQuaternionSuiteProps {
  className?: string;
}

export const AgicoreQuaternionSuite: React.FC<AgicoreQuaternionSuiteProps> = ({ className = "" }) => {
  // GPU Compute Hook
  const gpuCompute = useGpuCompute();

  // Local state
  const [isStandalone, setIsStandalone] = useState<boolean>(agicoreEngine.isStandaloneMode);
  const [testQuery, setTestQuery] = useState<string>("¿Cómo funciona el consenso en sistemas distribuidos?");
  const [temperature, setTemperature] = useState<number>(0.7);
  const [topK, setTopK] = useState<number>(8);
  const [predictionResult, setPredictionResult] = useState<SequencePredictionResult | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'inference' | 'micro_llm_edge' | 'weights_4d' | 'matrix' | 'webgl_gpu' | 'grades' | 'architecture'>('inference');

  // New 4D Weights Inspector State
  const [selectedSourceToken, setSelectedSourceToken] = useState<string>("consenso");

  // New LLM Weight Injection state
  const [customToken, setCustomToken] = useState<string>("");
  const [customWeight, setCustomWeight] = useState<number>(0.85);

  // Engine stats & 4D Space
  const [engineState, setEngineState] = useState(agicoreEngine.engine.getState());
  const [quaternion4dSpace, setQuaternion4dSpace] = useState(agicoreEngine.engine.getQuaternion4dSpace());

  // Update engine params when sliders move
  useEffect(() => {
    agicoreEngine.setEngineParams(temperature, topK);
    setEngineState(agicoreEngine.engine.getState());
    setQuaternion4dSpace(agicoreEngine.engine.getQuaternion4dSpace());
  }, [temperature, topK]);

  // Run prediction test
  const handleRunInference = () => {
    setIsGenerating(true);
    setTimeout(() => {
      const result = agicoreEngine.processQuery(testQuery, true, temperature);
      setPredictionResult(result);
      setEngineState(agicoreEngine.engine.getState());
      setQuaternion4dSpace(agicoreEngine.engine.getQuaternion4dSpace());
      setIsGenerating(false);
    }, 120);
  };

  // Run on mount once
  useEffect(() => {
    handleRunInference();
  }, []);

  // Handle Mode Switch
  const handleToggleStandalone = (mode: boolean) => {
    agicoreEngine.toggleStandaloneMode(mode);
    setIsStandalone(mode);
    handleRunInference();
  };

  // Inject custom LLM weight
  const handleInjectTokenWeight = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customToken.trim()) return;

    agicoreEngine.injectLlmWeights({
      [customToken.trim().toLowerCase()]: customWeight
    });

    setCustomToken("");
    setEngineState(agicoreEngine.engine.getState());
    setQuaternion4dSpace(agicoreEngine.engine.getQuaternion4dSpace());
    handleRunInference();
  };

  const selectedNode = agicoreEngine.engine.nodes[selectedSourceToken] || Object.values(agicoreEngine.engine.nodes)[0];

  return (
    <div className={`bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl font-mono text-slate-100 ${className}`}>
      
      {/* Top Banner Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="flex items-center gap-3.5">
          <div className="p-3 bg-gradient-to-br from-amber-500/20 to-orange-500/20 border border-amber-500/40 rounded-xl text-amber-400 shadow-lg">
            <Cpu className="w-7 h-7 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-black tracking-wider text-slate-100 uppercase">
                AGICORE v7.1: MOTOR CUATERNIÓNICO PROBABILÍSTICO
              </h2>
              <span className="px-2.5 py-0.5 rounded text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                4D HYPER-VECTOR
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl">
              Cálculo probabilístico cuaterniónico con atención simplificada Q · K^T / √d. Opera en modo autónomo CPU o en aprendizaje en caliente con LLM.
            </p>
          </div>
        </div>

        {/* Operational Mode Toggle */}
        <div className="flex items-center bg-slate-950 p-1.5 rounded-xl border border-slate-800 gap-1.5 shadow-inner">
          <button
            onClick={() => handleToggleStandalone(false)}
            className={`px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
              !isStandalone 
                ? "bg-amber-500 text-slate-950 shadow-md" 
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Aprendizaje en Caliente (LLM)</span>
          </button>

          <button
            onClick={() => handleToggleStandalone(true)}
            className={`px-3 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
              isStandalone 
                ? "bg-emerald-500 text-slate-950 shadow-md" 
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Standalone 4D (Sin LLM / CPU)</span>
          </button>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 mt-4 pb-2">
        <button
          onClick={() => setActiveTab('inference')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'inference'
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
          }`}
        >
          <Play className="w-3.5 h-3.5" />
          <span>Playground Inferencia</span>
        </button>

        <button
          onClick={() => setActiveTab('micro_llm_edge')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'micro_llm_edge'
              ? "bg-amber-500/25 text-amber-200 border border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.3)]"
              : "text-slate-400 hover:text-amber-300 hover:bg-slate-800/60"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
          <span>Micro-LLM en el Borde (Sandbox)</span>
        </button>

        <button
          onClick={() => setActiveTab('weights_4d')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'weights_4d'
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
          }`}
        >
          <Activity className="w-3.5 h-3.5 text-amber-400" />
          <span>Visualizador Pesos 4D & Sliders</span>
        </button>

        <button
          onClick={() => setActiveTab('matrix')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'matrix'
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Matriz Pesos 4x4</span>
        </button>

        <button
          onClick={() => setActiveTab('webgl_gpu')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'webgl_gpu'
              ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
          }`}
        >
          <Cpu className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
          <span>Acelerador WebGL GPU (Compute Shader)</span>
        </button>

        <button
          onClick={() => setActiveTab('grades')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'grades'
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          <span>Grados de Conocimiento ({engineState.nodes_count} Nodos)</span>
        </button>

        <button
          onClick={() => setActiveTab('architecture')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'architecture'
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Arquitectura AGI v7.1</span>
        </button>
      </div>

      {/* TAB: MICRO-LLM EDGE */}
      {activeTab === 'micro_llm_edge' && (
        <div className="mt-5">
          <MicroLLMEdgeControlPanel />
        </div>
      )}

      {/* TAB 1: INFERENCE PLAYGROUND */}
      {activeTab === 'inference' && (
        <div className="space-y-6 mt-5">
          
          {/* Query Input Box */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 shadow-inner">
            <label className="text-xs font-bold text-amber-400 flex items-center gap-2 mb-2">
              <Terminal className="w-4 h-4 text-amber-400" />
              CONSULTA EN TIEMPO REAL PARA EL MOTOR CUATERNIÓNICO:
            </label>
            <div className="flex flex-col sm:flex-row items-stretch gap-3">
              <input
                type="text"
                value={testQuery}
                onChange={(e) => setTestQuery(e.target.value)}
                placeholder="Escribe la pregunta o concepto a inferir..."
                className="flex-1 bg-slate-900 border border-slate-700/80 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500/80 transition-all"
              />
              <button
                onClick={handleRunInference}
                disabled={isGenerating}
                className="bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-extrabold px-5 py-2.5 rounded-lg text-xs transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
              >
                {isGenerating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                <span>EJECUTAR INFERENCIA 4D</span>
              </button>
            </div>

            {/* Controls: Temperature & K-Top */}
            <div className="flex flex-wrap items-center gap-6 mt-3 pt-3 border-t border-slate-900 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span>Temperatura: <strong>{temperature.toFixed(2)}</strong></span>
                <input
                  type="range"
                  min="0.01"
                  max="2.0"
                  step="0.05"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-24 accent-amber-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <span>Top-K: <strong>{topK}</strong></span>
                <input
                  type="range"
                  min="1"
                  max="25"
                  step="1"
                  value={topK}
                  onChange={(e) => setTopK(parseInt(e.target.value))}
                  className="w-24 accent-amber-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <span>Modo de Ejecución:</span>
                <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                  isStandalone ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                }`}>
                  {isStandalone ? "⚡ AUTÓNOMO STANDALONE 4D" : "🔥 APRENDIZAJE EN CALIENTE CON LLM"}
                </span>
              </div>
            </div>
          </div>

          {/* Results Output Console */}
          {predictionResult && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              
              {/* Left Column: Output Text & Latency (7 cols) */}
              <div className="lg:col-span-7 bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-slate-200 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-400" />
                    SECUENCIA SINTETIZADA
                  </span>
                  <span className="text-xs text-emerald-400 font-mono font-bold bg-emerald-950/80 px-2.5 py-0.5 rounded border border-emerald-800/60">
                    LATENCIA: {predictionResult.latency_ms} ms
                  </span>
                </div>

                <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3 text-xs text-slate-200 font-mono whitespace-pre-wrap leading-relaxed">
                  {predictionResult.response}
                </div>

                {/* Tokens Badges */}
                <div>
                  <span className="text-[11px] font-bold text-slate-400 block mb-2">
                    TOKENS AUTOREGRESIVOS GENERADOS:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {predictionResult.tokenDetails.map((t, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-1 bg-slate-900 border border-slate-800 rounded text-xs font-semibold text-amber-300 flex items-center gap-1.5"
                      >
                        <span>{t.token}</span>
                        <span className="text-[9px] text-slate-500 font-normal">{(t.probability * 100).toFixed(0)}%</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: Top Candidate Probabilities Chart (5 cols) */}
              <div className="lg:col-span-5 bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-amber-400 flex items-center gap-2">
                    <BarChart2 className="w-4 h-4" />
                    DISTRIBUCIÓN DE PROBABILIDAD DE CANDIDATOS
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  {predictionResult.tokenDetails.slice(0, 6).map((item, i) => (
                    <div key={i}>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-slate-300 font-semibold">{item.token}</span>
                        <span className="text-amber-400 font-bold">{(item.probability * 100).toFixed(1)}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                        <div 
                          className="h-full bg-gradient-to-r from-amber-500 to-orange-500 transition-all duration-500"
                          style={{ width: `${Math.max(5, item.probability * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          )}

        </div>
      )}

      {/* DEDICATED TAB: 4D WEIGHT VISUALIZER & INTERACTIVE SLIDERS */}
      {activeTab === 'weights_4d' && (
        <div className="space-y-6 mt-5">
          <Quaternion4DCanvasVisualizer 
            nodes={agicoreEngine.engine.nodes}
            selectedToken={selectedSourceToken}
            onSelectToken={setSelectedSourceToken}
            temperature={temperature}
            topK={topK}
            onTemperatureChange={setTemperature}
            onTopKChange={setTopK}
            className="w-full"
          />

          {/* Node detail and vector breakdown (Moved from old tab) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-slate-950 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h4 className="text-xs font-bold text-amber-400 uppercase flex items-center gap-2">
                  <Brain className="w-4 h-4" />
                  VECTOR FUENTE 4D (v_src)
                </h4>
                <span className="text-[10px] text-slate-400">Dimensión: [w, x, y, z]</span>
              </div>

              {selectedNode && (
                <div className="space-y-3 bg-slate-900 border border-slate-800 rounded-lg p-4 text-xs">
                  <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                    <span className="text-slate-400">Concepto:</span>
                    <span className="font-extrabold text-amber-300 text-sm">{selectedNode.token}</span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-slate-400">Peso en Grafo (Weight):</span>
                    <span className="font-bold text-emerald-400">{selectedNode.weight.toFixed(3)}</span>
                  </div>

                  {/* 4D Component breakdown bars */}
                  <div className="pt-2 border-t border-slate-800 space-y-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">
                      COMPONENTES VEC FUENTE [w, x, y, z]:
                    </span>
                    {['w', 'x', 'y', 'z'].map((comp, idx) => {
                      const val = selectedNode.vector[idx];
                      const pct = Math.min(100, Math.max(0, (val + 1) * 50));
                      return (
                        <div key={comp} className="space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="font-bold text-amber-400 uppercase">{comp}:</span>
                            <span className="font-mono text-slate-200">{val.toFixed(4)}</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                            <div
                              className="h-full bg-amber-500 transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-slate-950 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <h4 className="text-xs font-bold text-amber-400 uppercase flex items-center gap-2">
                  <Activity className="w-4 h-4" />
                  CONEXIONES 4D ACTIVAS EN HYPER-ESPACIO
                </h4>
                <span className="text-[10px] text-emerald-400 font-mono">
                  {quaternion4dSpace.vectorPairs.length} Pares Mapeados
                </span>
              </div>

              <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                {quaternion4dSpace.vectorPairs
                  .filter(p => !selectedSourceToken || p.sourceToken === selectedSourceToken || p.targetToken === selectedSourceToken)
                  .slice(0, 8)
                  .map((pair, idx) => (
                    <div
                      key={idx}
                      className="bg-slate-900 border border-slate-800 hover:border-amber-500/50 rounded-lg p-3 text-xs space-y-2 transition-all"
                    >
                      <div className="flex items-center justify-between border-b border-slate-800/80 pb-1.5">
                        <div className="flex items-center gap-1.5 font-bold">
                          <span className="text-amber-300">{pair.sourceToken}</span>
                          <span className="text-slate-500">➔</span>
                          <span className="text-emerald-300">{pair.targetToken}</span>
                        </div>
                        <span className="text-[10px] font-mono bg-slate-950 text-amber-400 px-2 py-0.5 rounded border border-slate-800">
                          Sim: {(pair.dotProduct * 100).toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: WEIGHT MATRIX & ATTENTION */}
      {activeTab === 'matrix' && (
        <div className="space-y-6 mt-5">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                <Sliders className="w-4 h-4" />
                MATRIZ DE PESOS CUATERNIÓNICOS Q · K^T / √d (DIMENSIÓN 4D)
              </h3>
              <span className="text-[10px] text-slate-400">Actualización en Caliente Hebbiana Activa</span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Esta matriz de pesos de dimensión 4x4 sustituye los proyectores densos de los Transformers tradicionales. Realiza transformaciones hiper-espaciales para proyectar vectores cuaterniónicos.
            </p>

            {/* Matrix Table */}
            <div className="grid grid-cols-4 gap-3 my-4">
              {agicoreEngine.engine.weight_matrix.map((row, rIdx) => (
                row.map((val, cIdx) => (
                  <div key={`${rIdx}-${cIdx}`} className="bg-slate-900 border border-slate-800 p-3 rounded-lg text-center">
                    <span className="text-[10px] text-slate-500 block">W[{rIdx}][{cIdx}]</span>
                    <span className="text-sm font-bold text-amber-300 font-mono">{val.toFixed(3)}</span>
                  </div>
                ))
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: WEBGL GPU COMPUTE SHADER BYPASS */}
      {activeTab === 'webgl_gpu' && (
        <div className="space-y-5 mt-5">
          {(() => {
            const gpuMetrics = webglQuaternionAccelerator.getHardwareMetrics();
            return (
              <>
                <div className="bg-slate-950 border border-cyan-500/30 rounded-2xl p-5 shadow-2xl relative overflow-hidden">
                  <div className="absolute -top-12 -right-12 w-48 h-48 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none"></div>

                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="px-2.5 py-1 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold text-xs flex items-center gap-1.5">
                          <Zap className="w-3.5 h-3.5 text-cyan-400" />
                          {gpuMetrics.bypassMode}
                        </span>
                        <h3 className="text-base font-bold text-slate-100 uppercase tracking-wide">
                          Aceleración por Hardware GPU (Browser Compute Bypass)
                        </h3>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Ejecuta operaciones de tensores cuaterniónicos y atención Q · K^T / sqrt(d) directamente en los shaders de la GPU del usuario.
                      </p>
                    </div>

                    <button
                      onClick={() => {
                        webglQuaternionAccelerator.fuseQuaternionsGpu([0.5, 0.5, 0.5, 0.5], [-0.5, 0.5, -0.5, 0.5], 0.7);
                        setEngineState(agicoreEngine.engine.getState());
                      }}
                      className="px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black text-xs rounded-xl shadow-lg transition-all flex items-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>EJECUTAR PRUEBA DE SHADER GPU</span>
                    </button>
                  </div>

                  {/* GPU Metrics Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1">PROCESADOR GRÁFICO (GPU)</span>
                      <p className="text-xs font-bold text-cyan-300 truncate">{gpuMetrics.glRenderer}</p>
                      <span className="text-[10px] text-slate-500 block mt-1">{gpuMetrics.vendor}</span>
                    </div>

                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1">ENTORNO PIPELINE WEBGL</span>
                      <p className="text-xs font-bold text-amber-300">{gpuMetrics.webglVersion}</p>
                      <span className="text-[10px] text-slate-500 block mt-1">Max Texture Size: {gpuMetrics.maxTextureSize}px</span>
                    </div>

                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1">OPERACIONES SHADER GPU</span>
                      <p className="text-sm font-black text-emerald-400">{gpuMetrics.totalGpuOpsCount.toLocaleString()} FLOPS</p>
                      <span className="text-[10px] text-emerald-500/80 block mt-1">~{gpuMetrics.estimatedGflops} GFLOPS Rendimiento</span>
                    </div>

                    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5">
                      <span className="text-[10px] text-slate-400 font-bold uppercase block mb-1">LATENCIA DESPACHO COMPUTE</span>
                      <p className="text-sm font-black text-purple-300">{gpuMetrics.lastLatencyMs} ms</p>
                      <span className="text-[10px] text-purple-400/80 block mt-1">Bypass Directo en el Borde</span>
                    </div>
                  </div>

                  {/* GLSL Shader Code Preview */}
                  <div className="mt-4 bg-slate-900/80 border border-slate-800 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-slate-300 flex items-center gap-2">
                        <Terminal className="w-3.5 h-3.5 text-cyan-400" />
                        GLSL FRAGMENT SHADER: Hamilton Product & Attention Q · K^T
                      </span>
                      <span className="text-[10px] bg-cyan-950 text-cyan-400 border border-cyan-800 px-2 py-0.5 rounded font-mono">
                        Compute Mode: Active
                      </span>
                    </div>
                    <pre className="text-[11px] font-mono text-cyan-200/90 bg-slate-950 p-3 rounded-lg overflow-x-auto leading-relaxed border border-slate-800/80">
{`precision highp float;
uniform vec4 u_query;
uniform mat4 u_weightMatrix;
uniform vec4 u_contextKey;

vec4 hamiltonMultiply(vec4 q1, vec4 q2) {
  return vec4(
    q1.x*q2.x - q1.y*q2.y - q1.z*q2.z - q1.w*q2.w,
    q1.x*q2.y + q1.y*q2.x + q1.z*q2.w - q1.w*q2.z,
    q1.x*q2.z - q1.y*q2.w + q1.z*q2.x + q1.w*q2.y,
    q1.x*q2.w + q1.y*q2.z - q1.z*q2.y + q1.w*q2.x
  );
}

void main() {
  vec4 weightedQuery = u_weightMatrix * u_query;
  float score = dot(weightedQuery, u_contextKey) / 2.0;
  gl_FragColor = vec4(exp(score / 0.7), score, weightedQuery.x, weightedQuery.y);
}`}
                    </pre>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* TAB 4: KNOWLEDGE GRADES */}
      {activeTab === 'grades' && (
        <div className="space-y-5 mt-5">
          
          {/* Inject LLM Weight Form */}
          <form onSubmit={handleInjectTokenWeight} className="bg-slate-950 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-center gap-3">
            <div className="flex-1">
              <label className="text-[11px] font-bold text-slate-300 block mb-1">
                INYECTAR / REESCRIBIR PESO LLM AL CONTEXTO:
              </label>
              <input
                type="text"
                placeholder="ej. consenso, paxos, cuaterniones..."
                value={customToken}
                onChange={(e) => setCustomToken(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="w-full sm:w-36">
              <label className="text-[11px] font-bold text-slate-300 block mb-1">
                PESO (0.0 - 1.0):
              </label>
              <input
                type="number"
                step="0.05"
                min="0.1"
                max="1.0"
                value={customWeight}
                onChange={(e) => setCustomWeight(parseFloat(e.target.value))}
                className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <button
              type="submit"
              className="w-full sm:w-auto mt-4 sm:mt-auto bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold px-4 py-2 rounded text-xs transition-all flex items-center justify-center gap-1.5 shadow-md"
            >
              <PlusCircle className="w-4 h-4" />
              <span>INYECTAR CONOCIMIENTO</span>
            </button>
          </form>

          {/* Active Nodes Table */}
          <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
            <div className="p-3 bg-slate-900 border-b border-slate-800 text-xs font-bold text-slate-200 flex justify-between items-center">
              <span>NODOS EN EL GRADO ACTIVO ({engineState.active_grade})</span>
              <span className="text-[10px] text-slate-400">Total Nodos: {Object.keys(agicoreEngine.engine.nodes).length}</span>
            </div>

            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase">
                    <th className="p-2.5">Token Concepto</th>
                    <th className="p-2.5">Vector Cuaterniónico 4D</th>
                    <th className="p-2.5">Probabilidad</th>
                    <th className="p-2.5">Peso Ponderado</th>
                    <th className="p-2.5">Uso</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {Object.values(agicoreEngine.engine.nodes).map((node, idx) => (
                    <tr key={idx} className="hover:bg-slate-900/50">
                      <td className="p-2.5 font-bold text-amber-300">{node.token}</td>
                      <td className="p-2.5 text-slate-400 font-mono text-[11px]">
                        [{node.vector.map(v => v.toFixed(2)).join(", ")}]
                      </td>
                      <td className="p-2.5 text-emerald-400 font-bold">{(node.probability * 100).toFixed(0)}%</td>
                      <td className="p-2.5 text-slate-300 font-bold">{node.weight.toFixed(2)}</td>
                      <td className="p-2.5 text-slate-400">{node.usage_count} veces</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* TAB 5: ARCHITECTURE DIAGRAM */}
      {activeTab === 'architecture' && (
        <div className="space-y-4 mt-5">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 text-xs text-slate-300 space-y-4 font-mono">
            <h3 className="font-bold text-amber-400 uppercase tracking-wider text-sm flex items-center gap-2">
              <Layers className="w-4 h-4" /> FLUJO DE ARQUITECTURA DE INFERENCIA AGICORE v7.1
            </h3>

            <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 leading-relaxed text-[11px] text-amber-200 overflow-x-auto">
              {`┌─────────────────────────────────────────────────────────────────┐
│                         AGICORE v7.1                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────┐    ┌──────────────┐    ┌──────────────────┐  │
│  │   Usuario   │───▶│  Query Parser│───▶│ Modelo del Mundo │  │
│  │  (Pregunta) │    │              │    │   (Scraping Web) │  │
│  └─────────────┘    └──────────────┘    └────────┬─────────┘  │
│                                                    │            │
│                                                    ▼            │
│  ┌─────────────┐    ┌──────────────┐    ┌──────────────────┐  │
│  │   LLM Base  │───▶│  Pesos LLM   │───▶│   Asignación de  │  │
│  │(Entrenado)  │    │  (Estáticos) │    │   Pesos al Contexto│  │
│  └─────────────┘    └──────────────┘    └────────┬─────────┘  │
│                                                    │            │
│                                                    ▼            │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │         Motor Cuaterniónico Probabilístico               │  │
│  │   (Matriz de Pesos + Mecanismo de Atención Simplificado) │  │
│  └─────────────────────────┬────────────────────────────────┘  │
│                             │                                   │
│                             ▼                                   │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │   Grados de Conocimiento (Knowledge Grades)              │  │
│  │   - Nodos con pesos probabilísticos                      │  │
│  │   - Conexiones ponderadas                                │  │
│  │   - Evolución continua                                   │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘`}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
