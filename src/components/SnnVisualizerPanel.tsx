import React, { useState, useEffect, useRef } from "react";
import {
  Zap,
  Activity,
  Play,
  Pause,
  RefreshCw,
  Sparkles,
  Sliders,
  Maximize2,
  Info,
  Radio,
  Cpu,
  Layers,
  Wifi,
  WifiOff,
  Server,
  Heart,
  ArrowUpDown,
  CheckCircle2,
  RotateCw
} from "lucide-react";
import { clientEdgeEngine, CppWsTelemetry } from "../engine/clientEdgeEngine";

interface NeuronState {
  id: number;
  V: number;
  V_th: number;
  V_reset: number;
  spike: number;
  refractory: number;
  adaptation: number;
  last_spike: number;
  connections: Array<{ targetId: number; weight: number }>;
}

interface SnnVisualizerPanelProps {
  onGetSnnState: () => Promise<{ metrics: any; neurons: NeuronState[] }>;
  onStimulateSnn: (neuronId?: number, clusterSize?: number) => Promise<{ metrics: any; neurons: NeuronState[] }>;
  onStepSnn: (dt?: number) => Promise<{ spikedNeuronIds: number[]; totalActive: number; metrics: any; neurons: NeuronState[] }>;
  isEdgeMode: boolean;
}

export const SnnVisualizerPanel: React.FC<SnnVisualizerPanelProps> = ({
  onGetSnnState,
  onStimulateSnn,
  onStepSnn,
  isEdgeMode
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [neurons, setNeurons] = useState<NeuronState[]>([]);
  const [metrics, setMetrics] = useState<any>({ total_neurons: 250, active_neurons: 0, last_spike_count: 0, plasticity_events: 0 });
  const [selectedNeuron, setSelectedNeuron] = useState<NeuronState | null>(null);

  const [isSimulating, setIsSimulating] = useState<boolean>(true);
  const [simSpeed, setSimSpeed] = useState<number>(1);
  const [showSynapses, setShowSynapses] = useState<boolean>(true);
  const [spikesHistory, setSpikesHistory] = useState<number[]>([]);

  // Telemetría de WebSocket Motor C++ Nativo (127.0.0.1:8080)
  const [cppTelemetry, setCppTelemetry] = useState<CppWsTelemetry>(() => clientEdgeEngine.getCppTelemetry());
  const [customWsUrl, setCustomWsUrl] = useState<string>(() => clientEdgeEngine.getCppTelemetry().url);
  const [showWsConfig, setShowWsConfig] = useState<boolean>(false);
  const [syncLoading, setSyncLoading] = useState<boolean>(false);

  // Suscripción a eventos en tiempo real desde el motor C++
  useEffect(() => {
    const unsub = clientEdgeEngine.subscribeToCppEngine((evt) => {
      setCppTelemetry(clientEdgeEngine.getCppTelemetry());
      if (evt.type === "snn_step" || evt.type === "snn_state") {
        if (evt.neurons && Array.isArray(evt.neurons) && evt.neurons.length > 0) {
          setNeurons(evt.neurons);
        }
        if (evt.metrics) {
          setMetrics(evt.metrics);
        }
        if (evt.type === "snn_step" && evt.spikedNeuronIds) {
          setSpikesHistory((prev) => [...prev, evt.spikedNeuronIds.length].slice(-40));
        }
      }
    });

    const interval = setInterval(() => {
      setCppTelemetry(clientEdgeEngine.getCppTelemetry());
    }, 2500);

    return () => {
      unsub();
      clearInterval(interval);
    };
  }, []);

  // Node 2D Positions mapped deterministically in a multi-ring cluster layout
  const positionsRef = useRef<Array<{ x: number; y: number }>>([]);

  // Animation Frame Loop Ref
  const animFrameRef = useRef<number | null>(null);
  const lastStepTimeRef = useRef<number>(performance.now());

  // Generate 2D circular/ring layout positions for 250 neurons
  useEffect(() => {
    const coords: Array<{ x: number; y: number }> = [];
    const total = 250;

    // Multi-concentric ring arrangement
    const rings = [
      { count: 18, radius: 0.15 },
      { count: 36, radius: 0.28 },
      { count: 54, radius: 0.42 },
      { count: 68, radius: 0.58 },
      { count: 74, radius: 0.74 }
    ];

    let allocated = 0;
    rings.forEach((ring) => {
      const ringCount = Math.min(ring.count, total - allocated);
      for (let i = 0; i < ringCount; i++) {
        const angle = (i / ringCount) * Math.PI * 2 + (ring.radius * 3);
        const rx = 0.5 + Math.cos(angle) * ring.radius * 0.45;
        const ry = 0.5 + Math.sin(angle) * ring.radius * 0.45;
        coords.push({ x: rx, y: ry });
        allocated++;
      }
    });

    // Fill remaining
    while (coords.length < total) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.1 + Math.random() * 0.38;
      coords.push({
        x: 0.5 + Math.cos(angle) * radius,
        y: 0.5 + Math.sin(angle) * radius
      });
    }

    positionsRef.current = coords;
  }, []);

  // Fetch initial SNN State
  const loadState = async () => {
    try {
      const data = await onGetSnnState();
      if (data && data.neurons) {
        setNeurons(data.neurons);
        setMetrics(data.metrics);
      }
    } catch (e) {
      console.error("Error loading SNN state:", e);
    }
  };

  useEffect(() => {
    loadState();
  }, [isEdgeMode]);

  // Main Simulation & Rendering Loop
  useEffect(() => {
    let active = true;

    const renderLoop = async () => {
      if (!active) return;

      const now = performance.now();
      const delta = now - lastStepTimeRef.current;

      // Simulation Step
      if (isSimulating && delta > 100 / simSpeed) {
        lastStepTimeRef.current = now;
        try {
          const stepData = await onStepSnn(0.1);
          if (stepData && stepData.neurons) {
            setNeurons(stepData.neurons);
            setMetrics(stepData.metrics);
            setSpikesHistory((prev) => {
              const updated = [...prev, stepData.spikedNeuronIds.length];
              return updated.slice(-40);
            });
          }
        } catch (e) {
          // ignore
        }
      }

      // Draw Canvas 2D frame
      drawCanvas();

      animFrameRef.current = requestAnimationFrame(renderLoop);
    };

    animFrameRef.current = requestAnimationFrame(renderLoop);

    return () => {
      active = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isSimulating, simSpeed, showSynapses, neurons, selectedNeuron]);

  // Canvas 2D Drawing function
  const drawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // Dark slate background
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, width, height);

    // Grid lines for aesthetic
    ctx.strokeStyle = "rgba(15, 23, 42, 0.8)";
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let x = 0; x < width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const positions = positionsRef.current;

    // 1. Draw Synaptic Connections (STDP Lines)
    if (showSynapses && neurons.length > 0) {
      neurons.forEach((neuron) => {
        const prePos = positions[neuron.id];
        if (!prePos) return;

        const px = prePos.x * width;
        const py = prePos.y * height;

        neuron.connections.forEach((conn) => {
          const postPos = positions[conn.targetId];
          if (!postPos) return;

          const qx = postPos.x * width;
          const qy = postPos.y * height;

          const weight = conn.weight; // 0.01 to 0.95
          const isSpiking = neuron.spike > 0;

          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(qx, qy);

          if (isSpiking) {
            ctx.strokeStyle = `rgba(16, 185, 129, ${Math.min(1, weight + 0.3)})`;
            ctx.lineWidth = 1.8;
          } else if (selectedNeuron && (selectedNeuron.id === neuron.id || selectedNeuron.id === conn.targetId)) {
            ctx.strokeStyle = "rgba(6, 182, 212, 0.6)";
            ctx.lineWidth = 1.2;
          } else {
            ctx.strokeStyle = `rgba(51, 65, 85, ${weight * 0.35})`;
            ctx.lineWidth = 0.6;
          }
          ctx.stroke();

          // Spiking Travelling Particle along Synapse
          if (isSpiking) {
            const timeRatio = (performance.now() % 600) / 600;
            const fx = px + (qx - px) * timeRatio;
            const fy = py + (qy - py) * timeRatio;

            ctx.beginPath();
            ctx.arc(fx, fy, 2, 0, Math.PI * 2);
            ctx.fillStyle = "#34d399";
            ctx.shadowColor = "#10b981";
            ctx.shadowBlur = 8;
            ctx.fill();
            ctx.shadowBlur = 0;
          }
        });
      });
    }

    // 2. Draw 250 Neurons
    neurons.forEach((neuron) => {
      const pos = positions[neuron.id];
      if (!pos) return;

      const nx = pos.x * width;
      const ny = pos.y * height;

      const isSpiking = neuron.spike > 0;
      const isSelected = selectedNeuron?.id === neuron.id;

      // Membrane potential normalized: -65mV -> 0.0, -50mV -> 1.0
      const normV = Math.max(0, Math.min(1, (neuron.V - (-65)) / (neuron.V_th - (-65))));

      ctx.beginPath();

      if (isSpiking) {
        // Glowing Firing Spike Halo
        ctx.arc(nx, ny, 8, 0, Math.PI * 2);
        ctx.fillStyle = "#10b981";
        ctx.shadowColor = "#34d399";
        ctx.shadowBlur = 16;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(nx, ny, 14, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(52, 211, 153, 0.6)";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else {
        // Resting / Depolarizing Neuron Body
        const radius = isSelected ? 7 : 4 + normV * 2;
        ctx.arc(nx, ny, radius, 0, Math.PI * 2);

        if (isSelected) {
          ctx.fillStyle = "#06b6d4";
          ctx.shadowColor = "#06b6d4";
          ctx.shadowBlur = 12;
        } else {
          // Color gradient based on voltage
          // Cool blue (-65mV) -> Cyan -> Yellow -> Green (-50mV)
          const r = Math.round(normV * 220);
          const g = Math.round(100 + normV * 155);
          const b = Math.round(200 - normV * 150);
          ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        }
        ctx.fill();
        ctx.shadowBlur = 0;

        if (isSelected) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    });
  };

  // Canvas Click Handler to select/inspect neuron
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const clickX = (e.clientX - rect.left) / rect.width;
    const clickY = (e.clientY - rect.top) / rect.height;

    const positions = positionsRef.current;
    let closestId = -1;
    let minDist = 0.05; // radius threshold in normalized scale

    positions.forEach((pos, idx) => {
      const dx = pos.x - clickX;
      const dy = pos.y - clickY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < minDist) {
        minDist = dist;
        closestId = idx;
      }
    });

    if (closestId !== -1) {
      const found = neurons.find((n) => n.id === closestId);
      if (found) {
        setSelectedNeuron(found);
      }
    } else {
      setSelectedNeuron(null);
    }
  };

  // Stimulate Cluster Action
  const handleStimulate = async (neuronId?: number) => {
    try {
      const data = await onStimulateSnn(neuronId, 20);
      if (data && data.neurons) {
        setNeurons(data.neurons);
        setMetrics(data.metrics);
      }
    } catch (e) {
      console.error("Stimulate error:", e);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Header Banner */}
      <div className="bg-slate-900/90 border border-emerald-500/40 rounded-2xl p-5 shadow-2xl backdrop-blur-md space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400">
              <Zap className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold font-mono text-slate-100 uppercase tracking-wider">
                  RED NEURONAL DE IMPULSOS (SNN 250 NEURONAS STDP)
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {isEdgeMode ? "CÓMPUTO REAL BORDE NAVEGADOR" : "SNN SERVIDOR"}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono mt-0.5">
                Modelado Leaky Integrate-and-Fire (LIF) con Plasticidad Sináptica STDP ejecutado dinámicamente en tiempo real.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsSimulating(!isSimulating)}
              className={`px-4 py-2 rounded-xl font-mono text-xs font-bold flex items-center gap-2 transition-all shadow-md ${
                isSimulating
                  ? "bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40"
                  : "bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40"
              }`}
            >
              {isSimulating ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {isSimulating ? "Pausar SNN" : "Continuar SNN"}
            </button>

            <button
              onClick={() => handleStimulate(selectedNeuron?.id)}
              className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 font-mono text-xs font-bold flex items-center gap-2 transition-all shadow-md shadow-emerald-950/40"
            >
              <Sparkles className="w-4 h-4 text-yellow-400 animate-spin" />
              {selectedNeuron ? `Inyectar a Neurona #${selectedNeuron.id}` : "Inyectar Impulso Eléctrico"}
            </button>
          </div>
        </div>

        {/* Live SNN Metrics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t border-slate-800 font-mono text-xs">
          <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
            <div className="text-[10px] text-slate-400 font-bold uppercase">Neuronas Totales SNN:</div>
            <div className="text-lg font-bold text-slate-100">{metrics?.total_neurons || 250} LIF Neurons</div>
          </div>

          <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
            <div className="text-[10px] text-slate-400 font-bold uppercase">Neuronas Despolarizadas:</div>
            <div className="text-lg font-bold text-emerald-400">{metrics?.active_neurons || 0} Activas (&gt; -55mV)</div>
          </div>

          <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
            <div className="text-[10px] text-slate-400 font-bold uppercase">Disparos de Impulso (Spikes):</div>
            <div className="text-lg font-bold text-cyan-400">{metrics?.last_spike_count || 0} Spikes Totales</div>
          </div>

          <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
            <div className="text-[10px] text-slate-400 font-bold uppercase">Eventos Plasticidad STDP:</div>
            <div className="text-lg font-bold text-yellow-400">{metrics?.plasticity_events || 0} Eventos Plasticidad</div>
          </div>
        </div>
      </div>

      {/* C++ Native Engine (Termux WebSocket 127.0.0.1:8080) Telemetry & Synchronization Card */}
      <div className={`border rounded-2xl p-4 shadow-xl backdrop-blur-md transition-all font-mono ${
        cppTelemetry.connected 
          ? "bg-slate-900/90 border-emerald-500/50" 
          : cppTelemetry.status === "reconnecting" || cppTelemetry.status === "connecting"
          ? "bg-slate-900/80 border-amber-500/40"
          : "bg-slate-900/70 border-slate-800"
      }`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl border ${
              cppTelemetry.connected 
                ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/40 animate-pulse" 
                : cppTelemetry.status === "reconnecting" || cppTelemetry.status === "connecting"
                ? "bg-amber-500/20 text-amber-400 border-amber-500/40"
                : "bg-slate-800 text-slate-500 border-slate-700"
            }`}>
              {cppTelemetry.connected ? <Server className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-200">
                  MOTOR C++ NATIVO TERMUX (RFC 6455 WEBSOCKET)
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  cppTelemetry.connected
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                    : cppTelemetry.status === "reconnecting"
                    ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                    : "bg-rose-500/10 text-rose-400 border-rose-500/30"
                }`}>
                  {cppTelemetry.connected
                    ? "CONECTADO EN VIVO"
                    : cppTelemetry.status === "reconnecting"
                    ? `RECONECTANDO (#${cppTelemetry.reconnectAttempts})`
                    : "DESCONECTADO (FALLBACK WASM)"}
                </span>

                {cppTelemetry.connected && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                    Ping: {cppTelemetry.lastPingLatencyMs}ms
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                <span>URL: <code className="text-slate-300">{cppTelemetry.url}</code></span>
                <span className="text-slate-600">•</span>
                <button
                  onClick={() => setShowWsConfig(!showWsConfig)}
                  className="text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
                >
                  {showWsConfig ? "Ocultar config" : "Cambiar Endpoint"}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={async () => {
                setSyncLoading(true);
                await clientEdgeEngine.syncGraphToCppEngine();
                setTimeout(() => setSyncLoading(false), 600);
              }}
              disabled={!cppTelemetry.connected || syncLoading}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 transition-all shadow"
            >
              <ArrowUpDown className={`w-3.5 h-3.5 text-cyan-400 ${syncLoading ? "animate-spin" : ""}`} />
              <span>Sincronizar Grafo ({cppTelemetry.graphSyncCount})</span>
            </button>

            <button
              onClick={() => {
                clientEdgeEngine.connectCppWebSocket();
              }}
              className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold flex items-center gap-1.5 transition-all shadow"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Reconectar</span>
            </button>
          </div>
        </div>

        {/* WebSocket Custom URL Configuration Form */}
        {showWsConfig && (
          <div className="mt-3 pt-3 border-t border-slate-800 flex flex-col sm:flex-row gap-2 items-center">
            <span className="text-xs text-slate-400">Endpoint WebSocket Motor C++:</span>
            <input
              type="text"
              value={customWsUrl}
              onChange={(e) => setCustomWsUrl(e.target.value)}
              placeholder="ws://127.0.0.1:8080/ws"
              className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1 text-xs text-slate-100 font-mono focus:border-emerald-500 outline-none w-full"
            />
            <button
              onClick={() => {
                clientEdgeEngine.setCppWebSocketUrl(customWsUrl);
                setShowWsConfig(false);
              }}
              className="px-3 py-1 bg-emerald-500 text-slate-950 font-bold rounded-lg text-xs hover:bg-emerald-400 transition"
            >
              Guardar y Conectar
            </button>
          </div>
        )}

        {/* Organism Homeostasis Vitals Grid (Received over C++ WebSocket) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3 pt-3 border-t border-slate-800/80 text-xs">
          <div className="bg-slate-950/80 p-2.5 rounded-xl border border-slate-800 flex items-center justify-between">
            <span className="text-slate-400 text-[10px] uppercase flex items-center gap-1">
              <Heart className={`w-3.5 h-3.5 text-rose-400 ${cppTelemetry.connected ? "animate-pulse" : ""}`} /> Ritmo Cardíaco:
            </span>
            <span className="font-bold text-rose-400 text-sm">{cppTelemetry.vitals.heart_rate} BPM</span>
          </div>

          <div className="bg-slate-950/80 p-2.5 rounded-xl border border-slate-800 flex items-center justify-between">
            <span className="text-slate-400 text-[10px] uppercase">Estrés Organismo:</span>
            <span className="font-bold text-amber-400 text-sm">{cppTelemetry.vitals.stress}%</span>
          </div>

          <div className="bg-slate-950/80 p-2.5 rounded-xl border border-slate-800 flex items-center justify-between">
            <span className="text-slate-400 text-[10px] uppercase">Energía Vital:</span>
            <span className="font-bold text-emerald-400 text-sm">{cppTelemetry.vitals.energy}%</span>
          </div>

          <div className="bg-slate-950/80 p-2.5 rounded-xl border border-slate-800 flex items-center justify-between">
            <span className="text-slate-400 text-[10px] uppercase">Estado C++:</span>
            <span className="font-bold text-cyan-300 text-sm uppercase">{cppTelemetry.vitals.state}</span>
          </div>
        </div>

        {/* Termux quick command banner if disconnected */}
        {!cppTelemetry.connected && (
          <div className="mt-3 p-2.5 rounded-xl bg-slate-950 border border-slate-800/80 text-[11px] text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-slate-200 font-bold">💡 Para iniciar el motor C++ en Termux: </span>
              <span>Ejecuta en Termux: </span>
              <code className="text-emerald-400 bg-slate-900 px-1.5 py-0.5 rounded font-mono">./cognitive_engine</code>
            </div>
            <span className="text-slate-500 text-[10px]">Escuchando automáticamente en 127.0.0.1:8080</span>
          </div>
        )}
      </div>

      {/* Main Canvas + Inspector Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Canvas 2D Live Neural Network Visualizer */}
        <div className="lg:col-span-2 bg-slate-950 border border-slate-800 rounded-2xl p-4 shadow-2xl relative space-y-3">
          <div className="flex items-center justify-between text-xs font-mono text-slate-300">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <span className="font-bold">CANVAS 2D • MAPA DE ACTIVIDAD SINÁPTICA EN TIEMPO REAL</span>
            </div>

            <div className="flex items-center gap-3 text-[11px]">
              <label className="flex items-center gap-1.5 cursor-pointer text-slate-400 hover:text-slate-200">
                <input
                  type="checkbox"
                  checked={showSynapses}
                  onChange={(e) => setShowSynapses(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-0"
                />
                Ver Conexiones Sinápticas
              </label>
              <span className="text-slate-500">|</span>
              <span className="text-emerald-400 font-bold">250 Nodos</span>
            </div>
          </div>

          {/* Interactive HTML5 Canvas 2D */}
          <div className="relative aspect-square md:aspect-[16/10] w-full bg-slate-950 rounded-xl overflow-hidden border border-slate-800/80 cursor-crosshair">
            <canvas
              ref={canvasRef}
              width={800}
              height={500}
              onClick={handleCanvasClick}
              className="w-full h-full object-cover block"
            />

            {/* Floating Overlay Hint */}
            <div className="absolute top-3 left-3 bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-1 text-[10px] font-mono text-slate-400 backdrop-blur-md">
              Haz clic en cualquier neurona para inspeccionar sus potenciales $V$ y conexiones STDP
            </div>
          </div>

          {/* Real-Time Spike Activity Frequency Histogram */}
          <div className="bg-slate-900/60 rounded-xl p-3 border border-slate-800/80 space-y-1.5 font-mono">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>HISTOGRAMA DE FRECUENCIA DE DISPARO (ÚLTIMOS TICKS)</span>
              <span className="text-cyan-400 font-bold">{spikesHistory[spikesHistory.length - 1] || 0} Spikes/tick</span>
            </div>

            <div className="h-10 flex items-end gap-1 bg-slate-950 p-1.5 rounded-lg border border-slate-900 overflow-hidden">
              {spikesHistory.map((count, i) => {
                const max = Math.max(...spikesHistory, 10);
                const pct = Math.min(100, Math.round((count / max) * 100));
                return (
                  <div
                    key={i}
                    className="flex-1 bg-gradient-to-t from-emerald-600 to-cyan-400 rounded-t transition-all duration-150"
                    style={{ height: `${Math.max(8, pct)}%` }}
                    title={`Tick ${i}: ${count} spikes`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Col: Selected Neuron Inspector & Explanation */}
        <div className="space-y-4">
          {/* Selected Neuron Inspector Panel */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-2xl font-mono space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="font-bold text-slate-100 text-xs flex items-center gap-2">
                <Radio className="w-4 h-4 text-cyan-400" />
                INSPECTOR DE NEURONA LIF #{selectedNeuron ? selectedNeuron.id : "---"}
              </h3>
              {selectedNeuron && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  SELECCIONADA
                </span>
              )}
            </div>

            {selectedNeuron ? (
              <div className="space-y-3.5 text-xs">
                {/* Voltage Meter */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Potencial de Membrana V:</span>
                    <span className="font-bold text-emerald-400">{selectedNeuron.V.toFixed(2)} mV</span>
                  </div>
                  <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div
                      className="bg-emerald-400 h-full transition-all duration-200"
                      style={{
                        width: `${Math.min(100, Math.max(0, ((selectedNeuron.V - (-65)) / 15) * 100))}%`
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[9px] text-slate-500">
                    <span>Reposo: -65mV</span>
                    <span>Umbral V_th: -50mV</span>
                  </div>
                </div>

                {/* State Badges */}
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                    <div className="text-[9px] text-slate-500 uppercase font-bold">Estado Disparo:</div>
                    <div className={`font-bold ${selectedNeuron.spike > 0 ? "text-emerald-400" : "text-slate-400"}`}>
                      {selectedNeuron.spike > 0 ? "⚡ SPIKING!" : "Reposo/Carga"}
                    </div>
                  </div>

                  <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                    <div className="text-[9px] text-slate-500 uppercase font-bold">Periodo Refractario:</div>
                    <div className="font-bold text-cyan-300">{selectedNeuron.refractory.toFixed(1)} ms</div>
                  </div>
                </div>

                {/* Outgoing Synapses List */}
                <div className="space-y-1.5 pt-2 border-t border-slate-800">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">
                    Conexiones Salientes STDP ({selectedNeuron.connections.length}):
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 bg-slate-950 p-2 rounded-lg border border-slate-900 text-[11px]">
                    {selectedNeuron.connections.map((c) => (
                      <div key={c.targetId} className="flex items-center justify-between text-slate-300">
                        <span>Neurona Objetivo #{c.targetId}</span>
                        <span className="font-bold text-yellow-400">Peso W: {c.weight.toFixed(3)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => handleStimulate(selectedNeuron.id)}
                  className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 shadow-lg transition-all"
                >
                  <Zap className="w-4 h-4" /> Disparar Neurona #{selectedNeuron.id}
                </button>
              </div>
            ) : (
              <div className="text-center py-8 text-slate-500 text-xs space-y-2">
                <Radio className="w-8 h-8 mx-auto text-slate-700" />
                <p>Haz clic en cualquier nodo del Canvas para inspeccionar sus parámetros fisiológicos en tiempo real.</p>
              </div>
            )}
          </div>

          {/* Real Edge Processing Clarification Box */}
          <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-4 space-y-2.5 font-mono text-xs">
            <div className="flex items-center gap-2 text-emerald-400 font-bold">
              <Cpu className="w-4 h-4" />
              <span>¿CÓMO EJECUTA EL NAVEGADOR ESTE CÓMPUTO?</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              El motor de la SNN no es una grabación ni datos del servidor. En el <strong>Modo Borde Browser PWA</strong>, cada iteración de las ecuaciones diferenciales dV/dt, la regla de plasticidad STDP y la multiplicación de matrices de las 250 neuronas se calcula en el hilo de ejecución JavaScript local de tu navegador web.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
