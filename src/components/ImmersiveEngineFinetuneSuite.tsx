import React, { useState, useEffect, useRef } from "react";
import { SystemStatus } from "../types";
import { OrganicSystemHealthIndicator } from "./OrganicSystemHealthIndicator";
import { 
  InferencePipelineConfig, 
  ReasoningParadigm,
  DEFAULT_PIPELINE_CONFIG 
} from "../engine/paradigmaticRack";
import { 
  Cpu, 
  Zap, 
  Database, 
  Sparkles, 
  Brain, 
  Sliders, 
  RefreshCw, 
  Play, 
  Pause, 
  Layers, 
  Globe, 
  ShieldCheck, 
  Activity, 
  SlidersHorizontal,
  CheckCircle2,
  AlertCircle,
  Radio,
  Flame,
  Settings,
  Eye
} from "lucide-react";

interface ImmersiveEngineFinetuneSuiteProps {
  pipelineConfig: InferencePipelineConfig;
  onConfigChange: (newConfig: InferencePipelineConfig) => void;
  status?: SystemStatus | null;
}

export const ImmersiveEngineFinetuneSuite: React.FC<ImmersiveEngineFinetuneSuiteProps> = ({
  pipelineConfig,
  onConfigChange,
  status,
}) => {
  const [activeEngineTab, setActiveEngineTab] = useState<'all' | 'rack' | 'pragmatic' | 'snn' | 'grafo' | 'transformer'>('all');

  // Live Fine-Tuning Parameters State for Each Engine
  // 1. Rack Parameters
  const [rackParadigm, setRackParadigm] = useState<ReasoningParadigm>(pipelineConfig.selectedParadigm);
  const [rackForce, setRackForce] = useState<boolean>(pipelineConfig.forceSelectedParadigm);
  const [rackCoherenceThreshold, setRackCoherenceThreshold] = useState<number>(pipelineConfig.enforceCoherenceThreshold);
  const [rackEntropyPenalty, setRackEntropyPenalty] = useState<number>(0.15);
  const [rackSemanticWeight, setRackSemanticWeight] = useState<number>(1.2);

  // 2. Pragmatic Parameters
  const [pragmaticAgents, setPragmaticAgents] = useState({
    causal: true,
    temporal: true,
    espacial: true,
    social: true,
    fisico: true,
  });
  const [commonSenseRigor, setCommonSenseRigor] = useState<number>(0.85);
  const [heuristicDepth, setHeuristicDepth] = useState<number>(6);
  const [agentConsensusWeight, setAgentConsensusWeight] = useState<number>(1.0);
  const [strictPragmatic, setStrictPragmatic] = useState<boolean>(pipelineConfig.enforcePragmaticRules);

  // 3. SNN Parameters
  const [snnActiveNeurons, setSnnActiveNeurons] = useState<number>(250);
  const [snnStdpRate, setSnnStdpRate] = useState<number>(0.015);
  const [snnSpikeThresh, setSnnSpikeThresh] = useState<number>(-50); // mV
  const [snnRefractoryMs, setSnnRefractoryMs] = useState<number>(3); // ms
  const [snnStimulationCount, setSnnStimulationCount] = useState<number>(0);

  // 4. Grafo Parameters
  const [graphGridSize, setGraphGridSize] = useState<'10x10' | '20x20' | '30x30'>('20x20');
  const [graphRewriteRate, setGraphRewriteRate] = useState<number>(0.12);
  const [graphPruningThresh, setGraphPruningThresh] = useState<number>(0.15);
  const [graphDimensionMode, setGraphDimensionMode] = useState<'3d' | '4d'>('4d');

  // 5. Transformer Parameters
  const [transfTemp, setTransfTemp] = useState<number>(0.7);
  const [transfTopK, setTransfTopK] = useState<number>(40);
  const [transfDistillAlpha, setTransfDistillAlpha] = useState<number>(0.65);
  const [transfContextWindow, setTransfContextWindow] = useState<number>(4096);
  const [transfFreqPenalty, setTransfFreqPenalty] = useState<number>(0.2);

  // Log of applied fine-tuning tweaks
  const [logMessages, setLogMessages] = useState<Array<{ id: number; engine: string; text: string; time: string }>>([
    { id: 1, engine: "GLOBAL", text: "Consola de Fine-Tuning en caliente inicializada con parámetros óptimos v6.1.", time: new Date().toLocaleTimeString() }
  ]);

  const addLog = (engine: string, text: string) => {
    setLogMessages(prev => [
      { id: Date.now(), engine, text, time: new Date().toLocaleTimeString() },
      ...prev.slice(0, 15)
    ]);
  };

  // Synchronize changes to main pipelineConfig when applicable
  useEffect(() => {
    onConfigChange({
      ...pipelineConfig,
      selectedParadigm: rackParadigm,
      forceSelectedParadigm: rackForce,
      enforceCoherenceThreshold: rackCoherenceThreshold,
      enforcePragmaticRules: strictPragmatic,
    });
  }, [rackParadigm, rackForce, rackCoherenceThreshold, strictPragmatic]);

  // Canvas Refs for 5 Immersive Animations
  const rackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pragmaticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const snnCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const graphCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const transformerCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Animation 1: Motor Rack Paradigmático (Rotating 3D Paradigm Prism)
  useEffect(() => {
    const canvas = rackCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let angle = 0;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const radius = 70 * (rackSemanticWeight / 1.0);

      angle += 0.015;

      // Draw glowing background grid
      ctx.strokeStyle = "rgba(245, 158, 11, 0.1)";
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 30) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }

      // 5 Paradigm Vertices in 3D rotation
      const paradigms = [
        { name: "Semántico", color: "#f59e0b" },
        { name: "Causal", color: "#10b981" },
        { name: "Estadístico", color: "#06b6d4" },
        { name: "Estructural", color: "#a855f7" },
        { name: "Temporal", color: "#ec4899" }
      ];

      const nodes: Array<{ x: number; y: number; z: number; name: string; color: string; isSelected: boolean }> = [];

      paradigms.forEach((p, idx) => {
        const theta = (idx / 5) * Math.PI * 2 + angle;
        const x = cx + Math.cos(theta) * radius;
        const y = cy + Math.sin(theta) * (radius * 0.5);
        const z = Math.sin(theta);
        const isSelected = p.name.toLowerCase() === rackParadigm;
        nodes.push({ x, y, z, name: p.name, color: isSelected ? "#f59e0b" : p.color, isSelected });
      });

      // Draw connecting edges between all nodes
      nodes.forEach((n1, i) => {
        nodes.forEach((n2, j) => {
          if (i < j) {
            ctx.beginPath();
            ctx.moveTo(n1.x, n1.y);
            ctx.lineTo(n2.x, n2.y);
            ctx.strokeStyle = n1.isSelected || n2.isSelected ? "rgba(245, 158, 11, 0.6)" : "rgba(100, 116, 139, 0.2)";
            ctx.lineWidth = n1.isSelected || n2.isSelected ? 2 : 1;
            ctx.stroke();
          }
        });
      });

      // Draw Central Core Node
      ctx.beginPath();
      ctx.arc(cx, cy, 14 + (rackCoherenceThreshold * 10), 0, Math.PI * 2);
      ctx.fillStyle = rackForce ? "#f59e0b" : "#d97706";
      ctx.shadowColor = "#f59e0b";
      ctx.shadowBlur = 18;
      ctx.fill();
      ctx.shadowBlur = 0;

      // Draw Nodes
      nodes.forEach((node) => {
        const size = node.isSelected ? 10 : 6;
        ctx.beginPath();
        ctx.arc(node.x, node.y, size, 0, Math.PI * 2);
        ctx.fillStyle = node.color;
        if (node.isSelected) {
          ctx.shadowColor = node.color;
          ctx.shadowBlur = 15;
        }
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.font = node.isSelected ? "bold 11px monospace" : "10px monospace";
        ctx.fillStyle = node.isSelected ? "#fef08a" : "#94a3b8";
        ctx.fillText(node.name, node.x + 12, node.y + 4);
      });

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [rackParadigm, rackForce, rackCoherenceThreshold, rackSemanticWeight]);

  // Animation 2: Agencia Pragmática (5 Cognitive Agents Constellation)
  useEffect(() => {
    const canvas = pragmaticCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let tick = 0;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      tick += 0.02;

      const agentsList = [
        { key: 'causal', label: 'Causal', active: pragmaticAgents.causal, color: '#10b981' },
        { key: 'temporal', label: 'Temporal', active: pragmaticAgents.temporal, color: '#ec4899' },
        { key: 'espacial', label: 'Espacial', active: pragmaticAgents.espacial, color: '#3b82f6' },
        { key: 'social', label: 'Social', active: pragmaticAgents.social, color: '#f59e0b' },
        { key: 'fisico', label: 'Físico', active: pragmaticAgents.fisico, color: '#a855f7' },
      ];

      // Central Orb (Sentido Común)
      ctx.beginPath();
      ctx.arc(cx, cy, 16 * commonSenseRigor, 0, Math.PI * 2);
      ctx.fillStyle = "#10b981";
      ctx.shadowColor = "#10b981";
      ctx.shadowBlur = 20 * commonSenseRigor;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = "#022c22";
      ctx.font = "bold 9px monospace";
      ctx.fillText("AGENCIA", cx - 20, cy + 3);

      agentsList.forEach((ag, idx) => {
        const angle = (idx / 5) * Math.PI * 2 + tick * 0.5;
        const dist = 75 + Math.sin(tick + idx) * 5;
        const ax = cx + Math.cos(angle) * dist;
        const ay = cy + Math.sin(angle) * dist;

        if (ag.active) {
          // Draw connecting signal ray
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(ax, ay);
          ctx.strokeStyle = ag.color;
          ctx.lineWidth = 1.5 * agentConsensusWeight;
          ctx.stroke();

          // Traveling data pulse packet
          const pProgress = (tick * (heuristicDepth / 3) + idx * 0.4) % 1;
          const px = cx + (ax - cx) * pProgress;
          const py = cy + (ay - cy) * pProgress;
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
        }

        // Agent Node
        ctx.beginPath();
        ctx.arc(ax, ay, ag.active ? 8 : 5, 0, Math.PI * 2);
        ctx.fillStyle = ag.active ? ag.color : "#475569";
        ctx.fill();

        ctx.font = ag.active ? "bold 10px monospace" : "9px monospace";
        ctx.fillStyle = ag.active ? "#a7f3d0" : "#64748b";
        ctx.fillText(ag.label, ax + 10, ay + 3);
      });

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [pragmaticAgents, commonSenseRigor, heuristicDepth, agentConsensusWeight]);

  // Animation 3: Motor SNN 250 Neuronas (Spiking Neural Network)
  useEffect(() => {
    const canvas = snnCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let frameCount = 0;

    // Generate positions for active neurons
    const neuronCoords: Array<{ x: number; y: number; v: number; isSpiking: boolean }> = [];
    const count = Math.min(snnActiveNeurons, 250);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 * 5 + i * 0.1;
      const r = 15 + Math.sqrt(i) * 5.2;
      neuronCoords.push({
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r * 0.7,
        v: -70 + Math.random() * 20,
        isSpiking: false
      });
    }

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      frameCount++;

      // Simulate spikes
      neuronCoords.forEach((n, idx) => {
        n.v += (Math.random() * 2.5 + (snnStdpRate * 100));
        if (n.v >= snnSpikeThresh) {
          n.isSpiking = true;
          n.v = -70; // Reset
        } else {
          n.isSpiking = false;
        }

        // Draw connections to nearby neurons
        if (idx % 4 === 0) {
          const targetIdx = (idx + 7) % count;
          const target = neuronCoords[targetIdx];
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(target.x, target.y);
          ctx.strokeStyle = n.isSpiking ? "rgba(234, 179, 8, 0.8)" : "rgba(51, 65, 85, 0.3)";
          ctx.lineWidth = n.isSpiking ? 1.5 : 0.5;
          ctx.stroke();
        }

        // Draw Neuron
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.isSpiking ? 4 : 2, 0, Math.PI * 2);
        ctx.fillStyle = n.isSpiking ? "#facc15" : "#475569";
        if (n.isSpiking) {
          ctx.shadowColor = "#facc15";
          ctx.shadowBlur = 10;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
      });

      // HUD Text
      ctx.font = "10px monospace";
      ctx.fillStyle = "#fef08a";
      ctx.fillText(`NEURONAS: ${snnActiveNeurons} | V_THRESH: ${snnSpikeThresh}mV | STDP: ${snnStdpRate}`, 10, 15);

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [snnActiveNeurons, snnStdpRate, snnSpikeThresh, snnRefractoryMs, snnStimulationCount]);

  // Animation 4: Motor Grafo Reescribible (20x20 Vectorial 4D Matrix Heatmap)
  useEffect(() => {
    const canvas = graphCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let tick = 0;
    const gridDim = graphGridSize === '10x10' ? 10 : graphGridSize === '30x30' ? 30 : 20;

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      tick += graphRewriteRate;

      const cellW = canvas.width / gridDim;
      const cellH = canvas.height / gridDim;

      for (let r = 0; r < gridDim; r++) {
        for (let c = 0; c < gridDim; c++) {
          const val = (Math.sin(r * 0.4 + tick) + Math.cos(c * 0.4 + tick * 0.8) + 2) / 4;
          
          if (val > graphPruningThresh) {
            ctx.fillStyle = graphDimensionMode === '4d' 
              ? `rgba(${Math.floor(val * 168)}, ${Math.floor(val * 85)}, 247, ${val})`
              : `rgba(6, 182, 212, ${val})`;
            ctx.fillRect(c * cellW + 1, r * cellH + 1, cellW - 2, cellH - 2);
          }
        }
      }

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [graphGridSize, graphRewriteRate, graphPruningThresh, graphDimensionMode]);

  // Animation 5: Motor Transformer & Attention Matrix
  useEffect(() => {
    const canvas = transformerCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let phase = 0;

    const tokens = ["SISTEMAS", "DISTRIBUIDOS", "TOLERANCIA", "FALLOS", "PAXOS", "CONSENSO"];

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      phase += 0.02 * (2.1 - transfTemp);

      const numTokens = tokens.length;
      const stepX = canvas.width / (numTokens + 1);
      const stepY = canvas.height / (numTokens + 1);

      // Attention Matrix Grid
      for (let i = 0; i < numTokens; i++) {
        for (let j = 0; j < numTokens; j++) {
          const attn = (Math.sin(i + j + phase) + 1) / 2 * transfDistillAlpha;
          ctx.fillStyle = `rgba(16, 185, 129, ${attn})`;
          ctx.fillRect((j + 1) * stepX - 12, (i + 1) * stepY - 12, 24, 24);
        }
      }

      // Draw Token Headers
      tokens.forEach((t, idx) => {
        ctx.font = "9px monospace";
        ctx.fillStyle = "#a7f3d0";
        ctx.fillText(t.slice(0, 4), (idx + 1) * stepX - 10, 15);
      });

      animId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [transfTemp, transfTopK, transfDistillAlpha, transfContextWindow, transfFreqPenalty]);

  // Reset parameters functions
  const handleResetRack = () => {
    setRackParadigm('semantico');
    setRackForce(false);
    setRackCoherenceThreshold(0.70);
    setRackEntropyPenalty(0.15);
    setRackSemanticWeight(1.2);
    addLog("RACK", "Parámetros del Rack Paradigmático restablecidos por defecto.");
  };

  const handleResetPragmatic = () => {
    setPragmaticAgents({ causal: true, temporal: true, espacial: true, social: true, fisico: true });
    setCommonSenseRigor(0.85);
    setHeuristicDepth(6);
    setAgentConsensusWeight(1.0);
    setStrictPragmatic(true);
    addLog("PRAGMÁTICO", "Parámetros de Agencia Pragmática restablecidos por defecto.");
  };

  const handleResetSnn = () => {
    setSnnActiveNeurons(250);
    setSnnStdpRate(0.015);
    setSnnSpikeThresh(-50);
    setSnnRefractoryMs(3);
    addLog("SNN", "Parámetros de Red Neuronal SNN restablecidos por defecto.");
  };

  const handleResetGraph = () => {
    setGraphGridSize('20x20');
    setGraphRewriteRate(0.12);
    setGraphPruningThresh(0.15);
    setGraphDimensionMode('4d');
    addLog("GRAFO", "Parámetros del Grafo Reescribible 4D restablecidos por defecto.");
  };

  const handleResetTransformer = () => {
    setTransfTemp(0.7);
    setTransfTopK(40);
    setTransfDistillAlpha(0.65);
    setTransfContextWindow(4096);
    setTransfFreqPenalty(0.2);
    addLog("TRANSFORMER", "Parámetros del Motor Transformer/LLM restablecidos por defecto.");
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Header */}
      <div className="bg-slate-900/90 border border-amber-500/40 rounded-xl p-5 shadow-2xl backdrop-blur-md">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.25)]">
              <Flame className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-100 font-mono flex items-center gap-2">
                SUITE DE VISUALIZACIÓN INMERSIVA & FINE-TUNING EN CALIENTE
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono">
                  HOT FINE-TUNING LIVE
                </span>
              </h2>
              <p className="text-xs text-slate-400 font-mono mt-0.5">
                Experimenta en tiempo real modificando los hiperparámetros preestablecidos de cada uno de los 5 motores cognitivos.
              </p>
            </div>
          </div>

          {/* Engine Filter Tabs */}
          <div className="flex flex-wrap gap-1.5 font-mono text-xs">
            {[
              { id: 'all', label: 'Todos los Motores' },
              { id: 'rack', label: '1. Rack' },
              { id: 'pragmatic', label: '2. Pragmático' },
              { id: 'snn', label: '3. SNN 250' },
              { id: 'grafo', label: '4. Grafo 4D' },
              { id: 'transformer', label: '5. Transformer' }
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveEngineTab(t.id as any)}
                className={`px-2.5 py-1.5 rounded-lg border transition-all ${
                  activeEngineTab === t.id
                    ? "bg-amber-500 text-slate-950 font-bold border-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.3)]"
                    : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Status Log Ticker */}
        <div className="mt-3 bg-slate-950 border border-slate-800 rounded-lg p-2.5 flex items-center gap-2 font-mono text-xs text-slate-300 overflow-x-auto">
          <Activity className="w-4 h-4 text-amber-400 shrink-0 animate-spin" />
          <span className="text-amber-400 font-bold">ÚLTIMO AJUSTE:</span>
          <span className="text-slate-200">{logMessages[0]?.time}</span>
          <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 text-[10px] font-bold">[{logMessages[0]?.engine}]</span>
          <span className="text-slate-300 truncate">{logMessages[0]?.text}</span>
        </div>
      </div>

      {/* Indicador de Salud del Sistema Orgánico (Monitoreo de Entropía del Grafo & Gráfico Circular) */}
      <OrganicSystemHealthIndicator status={status} />

      {/* Grid of 5 Cognitive Engines with Immersive Canvas Animation & Hot Fine-Tuning Console */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 font-mono">

        {/* ==================================================================== */}
        {/* MOTOR 1: RACK PARADIGMÁTICO */}
        {/* ==================================================================== */}
        {(activeEngineTab === 'all' || activeEngineTab === 'rack') && (
          <div className="bg-slate-900/90 border border-amber-500/40 rounded-xl p-5 shadow-xl space-y-4 flex flex-col justify-between">
            <div>
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Cpu className="w-5 h-5 text-amber-400" />
                  <h3 className="text-sm font-bold text-slate-100">1. MOTOR RACK PARADIGMÁTICO</h3>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-bold">
                  CLASIFICADOR 3D
                </span>
              </div>

              {/* Immersive Canvas Graphic */}
              <div className="relative mt-3 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden flex items-center justify-center p-2">
                <canvas ref={rackCanvasRef} width={340} height={180} className="w-full h-44" />
                <div className="absolute bottom-2 left-2 text-[10px] text-slate-400 bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800">
                  Prisma 3D Rotativo de Paradigmas
                </div>
              </div>

              {/* Hot Fine-Tuning Console */}
              <div className="mt-4 p-4 bg-slate-950/80 border border-slate-800 rounded-lg space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" />
                    CONSOLA DE FINE-TUNING EN CALIENTE
                  </span>
                  <button
                    onClick={handleResetRack}
                    className="text-[10px] text-slate-400 hover:text-amber-300 flex items-center gap-1 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Restablecer
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Paradigma Dominante */}
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Paradigma Dominante:</label>
                    <select
                      value={rackParadigm}
                      onChange={(e) => {
                        setRackParadigm(e.target.value as ReasoningParadigm);
                        addLog("RACK", `Paradigma cambiado a '${e.target.value}'.`);
                      }}
                      className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-amber-300 focus:outline-none focus:border-amber-500"
                    >
                      <option value="semantico">Semántico</option>
                      <option value="causal">Causal</option>
                      <option value="estadistico">Estadístico</option>
                      <option value="estructural">Estructural</option>
                      <option value="temporal">Temporal</option>
                    </select>
                  </div>

                  {/* Forzar Paradigma */}
                  <div className="flex items-center justify-between pt-4 sm:pt-0">
                    <span className="text-[11px] text-slate-400">Forzar Selección:</span>
                    <button
                      onClick={() => {
                        setRackForce(!rackForce);
                        addLog("RACK", `Forzar paradigma establecido en ${!rackForce}.`);
                      }}
                      className={`px-3 py-1 rounded text-xs font-bold border transition-all ${
                        rackForce ? "bg-amber-500 text-slate-950 border-amber-400" : "bg-slate-800 text-slate-400 border-slate-700"
                      }`}
                    >
                      {rackForce ? "SÍ (FORCE)" : "NO (AUTO)"}
                    </button>
                  </div>

                  {/* Umbral Coherencia Mínima */}
                  <div className="col-span-1 sm:col-span-2">
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Umbral de Coherencia Mínima:</span>
                      <strong className="text-amber-300">{(rackCoherenceThreshold * 100).toFixed(0)}%</strong>
                    </div>
                    <input
                      type="range"
                      min={0.10}
                      max={1.00}
                      step={0.05}
                      value={rackCoherenceThreshold}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setRackCoherenceThreshold(val);
                        addLog("RACK", `Coherencia mínima ajustada a ${val}.`);
                      }}
                      className="w-full accent-amber-500"
                    />
                  </div>

                  {/* Weight Infección Semántica */}
                  <div className="col-span-1 sm:col-span-2">
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Infección Semántica:</span>
                      <strong className="text-amber-300">{rackSemanticWeight.toFixed(1)}x</strong>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.5}
                      step={0.1}
                      value={rackSemanticWeight}
                      onChange={(e) => setRackSemanticWeight(parseFloat(e.target.value))}
                      className="w-full accent-amber-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* MOTOR 2: AGENCIA PRAGMÁTICA */}
        {/* ==================================================================== */}
        {(activeEngineTab === 'all' || activeEngineTab === 'pragmatic') && (
          <div className="bg-slate-900/90 border border-emerald-500/40 rounded-xl p-5 shadow-xl space-y-4 flex flex-col justify-between">
            <div>
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Brain className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-sm font-bold text-slate-100">2. AGENCIA PRAGMÁTICA & SENTIDO COMÚN</h3>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold">
                  5 AGENTES
                </span>
              </div>

              {/* Immersive Canvas Graphic */}
              <div className="relative mt-3 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden flex items-center justify-center p-2">
                <canvas ref={pragmaticCanvasRef} width={340} height={180} className="w-full h-44" />
                <div className="absolute bottom-2 left-2 text-[10px] text-slate-400 bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800">
                  Constelación de Agentes Cognitivos
                </div>
              </div>

              {/* Hot Fine-Tuning Console */}
              <div className="mt-4 p-4 bg-slate-950/80 border border-slate-800 rounded-lg space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" />
                    CONSOLA DE FINE-TUNING EN CALIENTE
                  </span>
                  <button
                    onClick={handleResetPragmatic}
                    className="text-[10px] text-slate-400 hover:text-emerald-300 flex items-center gap-1 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Restablecer
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  {/* Agentes Activos Toggle Switches */}
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1.5">Agentes Especializados Activos:</label>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.keys(pragmaticAgents).map((agKey) => {
                        const active = (pragmaticAgents as any)[agKey];
                        return (
                          <button
                            key={agKey}
                            onClick={() => {
                              const updated = { ...pragmaticAgents, [agKey]: !active };
                              setPragmaticAgents(updated);
                              addLog("PRAGMÁTICO", `Agente '${agKey}' ${!active ? 'activado' : 'desactivado'}.`);
                            }}
                            className={`px-2 py-1 rounded text-[10px] font-bold border transition-all ${
                              active
                                ? "bg-emerald-500/20 text-emerald-300 border-emerald-400"
                                : "bg-slate-900 text-slate-500 border-slate-800"
                            }`}
                          >
                            {agKey.toUpperCase()}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Rigor de Sentido Común */}
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Rigor de Sentido Común:</span>
                      <strong className="text-emerald-300">{(commonSenseRigor * 100).toFixed(0)}%</strong>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={1.0}
                      step={0.05}
                      value={commonSenseRigor}
                      onChange={(e) => setCommonSenseRigor(parseFloat(e.target.value))}
                      className="w-full accent-emerald-500"
                    />
                  </div>

                  {/* Profundidad Heurística */}
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Profundidad Heurística:</span>
                      <strong className="text-emerald-300">{heuristicDepth} Pasos</strong>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={1}
                      value={heuristicDepth}
                      onChange={(e) => setHeuristicDepth(parseInt(e.target.value))}
                      className="w-full accent-emerald-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* MOTOR 3: MOTOR SNN (250 NEURONAS STDP) */}
        {/* ==================================================================== */}
        {(activeEngineTab === 'all' || activeEngineTab === 'snn') && (
          <div className="bg-slate-900/90 border border-yellow-500/40 rounded-xl p-5 shadow-xl space-y-4 flex flex-col justify-between">
            <div>
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Zap className="w-5 h-5 text-yellow-400" />
                  <h3 className="text-sm font-bold text-slate-100">3. MOTOR SNN (250 NEURONAS STDP)</h3>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 font-bold">
                  SPIKING NETWORK
                </span>
              </div>

              {/* Immersive Canvas Graphic */}
              <div className="relative mt-3 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden flex items-center justify-center p-2">
                <canvas ref={snnCanvasRef} width={340} height={180} className="w-full h-44" />
                <div className="absolute bottom-2 left-2 text-[10px] text-slate-400 bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800">
                  Impulsos Neuronal Biológico STDP
                </div>
              </div>

              {/* Hot Fine-Tuning Console */}
              <div className="mt-4 p-4 bg-slate-950/80 border border-slate-800 rounded-lg space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-yellow-400 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" />
                    CONSOLA DE FINE-TUNING EN CALIENTE
                  </span>
                  <button
                    onClick={handleResetSnn}
                    className="text-[10px] text-slate-400 hover:text-yellow-300 flex items-center gap-1 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Restablecer
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Cantidad de Neuronas Activas */}
                  <div className="col-span-1 sm:col-span-2">
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Neuronas Activas:</span>
                      <strong className="text-yellow-300">{snnActiveNeurons} Neuronas</strong>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={250}
                      step={10}
                      value={snnActiveNeurons}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        setSnnActiveNeurons(val);
                        addLog("SNN", `Población neuronal ajustada a ${val}.`);
                      }}
                      className="w-full accent-yellow-500"
                    />
                  </div>

                  {/* Tasa de Aprendizaje STDP */}
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Tasa STDP (τ):</span>
                      <strong className="text-yellow-300">{snnStdpRate}</strong>
                    </div>
                    <input
                      type="range"
                      min={0.001}
                      max={0.050}
                      step={0.002}
                      value={snnStdpRate}
                      onChange={(e) => setSnnStdpRate(parseFloat(e.target.value))}
                      className="w-full accent-yellow-500"
                    />
                  </div>

                  {/* Umbral de Disparo V_thresh */}
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Umbral (V_thresh):</span>
                      <strong className="text-yellow-300">{snnSpikeThresh} mV</strong>
                    </div>
                    <input
                      type="range"
                      min={-60}
                      max={-35}
                      step={1}
                      value={snnSpikeThresh}
                      onChange={(e) => setSnnSpikeThresh(parseInt(e.target.value))}
                      className="w-full accent-yellow-500"
                    />
                  </div>

                  {/* Stimulate Pulse Button */}
                  <div className="col-span-1 sm:col-span-2 pt-1">
                    <button
                      onClick={() => {
                        setSnnStimulationCount(prev => prev + 1);
                        addLog("SNN", "Ráfaga de estimulación eléctrica inyectada (+25 spikes).");
                      }}
                      className="w-full bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-300 border border-yellow-400/50 py-1.5 rounded text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                    >
                      <Zap className="w-3.5 h-3.5 fill-current" /> Inyectar Ráfaga de Impulsos Manual
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* MOTOR 4: MOTOR GRAFO REESCRIBIBLE (4D) */}
        {/* ==================================================================== */}
        {(activeEngineTab === 'all' || activeEngineTab === 'grafo') && (
          <div className="bg-slate-900/90 border border-purple-500/40 rounded-xl p-5 shadow-xl space-y-4 flex flex-col justify-between">
            <div>
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Database className="w-5 h-5 text-purple-400" />
                  <h3 className="text-sm font-bold text-slate-100">4. MOTOR GRAFO REESCRIBIBLE 4D</h3>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40 font-bold">
                  MATRIZ HIPER-ESPACIAL
                </span>
              </div>

              {/* Immersive Canvas Graphic */}
              <div className="relative mt-3 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden flex items-center justify-center p-2">
                <canvas ref={graphCanvasRef} width={340} height={180} className="w-full h-44" />
                <div className="absolute bottom-2 left-2 text-[10px] text-slate-400 bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800">
                  Matriz Cuaterniónica 4D
                </div>
              </div>

              {/* Hot Fine-Tuning Console */}
              <div className="mt-4 p-4 bg-slate-950/80 border border-slate-800 rounded-lg space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-purple-400 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" />
                    CONSOLA DE FINE-TUNING EN CALIENTE
                  </span>
                  <button
                    onClick={handleResetGraph}
                    className="text-[10px] text-slate-400 hover:text-purple-300 flex items-center gap-1 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Restablecer
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Grid Dimensions */}
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Tamaño de Matriz:</label>
                    <div className="flex gap-1">
                      {['10x10', '20x20', '30x30'].map((g) => (
                        <button
                          key={g}
                          onClick={() => {
                            setGraphGridSize(g as any);
                            addLog("GRAFO", `Dimensión de retícula cambiada a ${g}.`);
                          }}
                          className={`flex-1 py-1 rounded text-[10px] font-bold border transition-all ${
                            graphGridSize === g
                              ? "bg-purple-500 text-slate-950 border-purple-400"
                              : "bg-slate-900 text-slate-400 border-slate-800"
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Mode 3D vs 4D */}
                  <div>
                    <label className="text-[11px] text-slate-400 block mb-1">Vector de Estado:</label>
                    <div className="flex gap-1">
                      {['3d', '4d'].map((m) => (
                        <button
                          key={m}
                          onClick={() => {
                            setGraphDimensionMode(m as any);
                            addLog("GRAFO", `Espacio vectorial cambiado a ${m.toUpperCase()}.`);
                          }}
                          className={`flex-1 py-1 rounded text-[10px] font-bold border transition-all ${
                            graphDimensionMode === m
                              ? "bg-purple-500 text-slate-950 border-purple-400"
                              : "bg-slate-900 text-slate-400 border-slate-800"
                          }`}
                        >
                          {m.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Tasa de Reescritura */}
                  <div className="col-span-1 sm:col-span-2">
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Tasa de Reescritura Dinámica:</span>
                      <strong className="text-purple-300">{graphRewriteRate.toFixed(2)}</strong>
                    </div>
                    <input
                      type="range"
                      min={0.01}
                      max={0.50}
                      step={0.02}
                      value={graphRewriteRate}
                      onChange={(e) => setGraphRewriteRate(parseFloat(e.target.value))}
                      className="w-full accent-purple-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================== */}
        {/* MOTOR 5: MOTOR TRANSFORMER & SÍNTESIS LLM */}
        {/* ==================================================================== */}
        {(activeEngineTab === 'all' || activeEngineTab === 'transformer') && (
          <div className="bg-slate-900/90 border border-cyan-500/40 rounded-xl p-5 shadow-xl space-y-4 flex flex-col justify-between">
            <div>
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-cyan-400" />
                  <h3 className="text-sm font-bold text-slate-100">5. MOTOR TRANSFORMER / LLM</h3>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold">
                  SÍNTESIS FINAL
                </span>
              </div>

              {/* Immersive Canvas Graphic */}
              <div className="relative mt-3 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden flex items-center justify-center p-2">
                <canvas ref={transformerCanvasRef} width={340} height={180} className="w-full h-44" />
                <div className="absolute bottom-2 left-2 text-[10px] text-slate-400 bg-slate-900/80 px-2 py-0.5 rounded border border-slate-800">
                  Matriz de Atención Multi-Cabeza (Self-Attention)
                </div>
              </div>

              {/* Hot Fine-Tuning Console */}
              <div className="mt-4 p-4 bg-slate-950/80 border border-slate-800 rounded-lg space-y-3.5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-cyan-400 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" />
                    CONSOLA DE FINE-TUNING EN CALIENTE
                  </span>
                  <button
                    onClick={handleResetTransformer}
                    className="text-[10px] text-slate-400 hover:text-cyan-300 flex items-center gap-1 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" /> Restablecer
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {/* Temperatura */}
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Temperatura (T):</span>
                      <strong className="text-cyan-300">{transfTemp.toFixed(2)}</strong>
                    </div>
                    <input
                      type="range"
                      min={0.0}
                      max={1.5}
                      step={0.05}
                      value={transfTemp}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setTransfTemp(val);
                        addLog("TRANSFORMER", `Temperatura ajustada a ${val}.`);
                      }}
                      className="w-full accent-cyan-500"
                    />
                  </div>

                  {/* Top K */}
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Top-K Sampling:</span>
                      <strong className="text-cyan-300">{transfTopK}</strong>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={100}
                      step={1}
                      value={transfTopK}
                      onChange={(e) => setTransfTopK(parseInt(e.target.value))}
                      className="w-full accent-cyan-500"
                    />
                  </div>

                  {/* Factor de Destilación */}
                  <div className="col-span-1 sm:col-span-2">
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Factor de Destilación (α):</span>
                      <strong className="text-cyan-300">{(transfDistillAlpha * 100).toFixed(0)}%</strong>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1.0}
                      step={0.05}
                      value={transfDistillAlpha}
                      onChange={(e) => setTransfDistillAlpha(parseFloat(e.target.value))}
                      className="w-full accent-cyan-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
