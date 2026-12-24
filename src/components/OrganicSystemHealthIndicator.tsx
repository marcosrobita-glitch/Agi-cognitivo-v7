import React, { useState, useEffect, useRef } from "react";
import { SystemStatus } from "../types";
import { 
  Activity, 
  Brain, 
  Zap, 
  RefreshCw, 
  ShieldCheck, 
  AlertTriangle, 
  Flame, 
  Sparkles, 
  Layers, 
  Sliders, 
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Cpu,
  Database,
  Radio,
  PlusCircle,
  Scissors,
  CheckCircle2
} from "lucide-react";

interface OrganicSystemHealthIndicatorProps {
  status: SystemStatus | null;
  onSynapseInjection?: (count: number) => void;
  className?: string;
  isCompact?: boolean;
}

export const OrganicSystemHealthIndicator: React.FC<OrganicSystemHealthIndicatorProps> = ({
  status,
  onSynapseInjection,
  className = "",
  isCompact = false
}) => {
  // Local state for interactive graph entropy monitoring
  const [injectedSynapses, setInjectedSynapses] = useState<number>(1850);
  const [plasticityRate, setPlasticityRate] = useState<number>(0.024);
  const [prunedNoiseCount, setPrunedNoiseCount] = useState<number>(420);
  const [autoOrganize, setAutoOrganize] = useState<boolean>(true);
  
  // Graph Entropy H(G) in bits/node (lower is better organized)
  // Base entropy calculation from status or interactive state
  const [manualEntropyShift, setManualEntropyShift] = useState<number>(0.0);
  
  // Calculate raw graph entropy (range 0.05 to 0.95)
  const baseGraphEntropy = status?.graph?.density 
    ? Math.max(0.1, Math.min(0.9, (1 - status.graph.density) * 0.6 + 0.15))
    : 0.22;

  const rawEntropy = Math.max(0.05, Math.min(0.95, baseGraphEntropy + manualEntropyShift));
  
  // Optimization Level Percentage (0% to 100%)
  const optimizationLevel = Math.max(0, Math.min(100, Math.round((1 - rawEntropy) * 100)));

  // Determine System Health Theme and Color according to Optimization Level
  const getHealthTheme = (opt: number) => {
    if (opt >= 80) {
      return {
        label: "ÓPTIMO Y SINTONIZADO",
        sublabel: "Entropía Mínima - Conexiones Mielinizadas Estables",
        badgeBg: "bg-emerald-500/20",
        badgeText: "text-emerald-300",
        badgeBorder: "border-emerald-500/50",
        strokeColor: "#10b981", // Emerald 500
        secondaryStroke: "#34d399", // Emerald 400
        gradientFrom: "from-emerald-500/20",
        gradientTo: "to-teal-500/10",
        glowColor: "rgba(16, 185, 129, 0.4)",
        icon: ShieldCheck,
        pieColors: ["#10b981", "#34d399", "#059669", "#047857"]
      };
    } else if (opt >= 60) {
      return {
        label: "ADAPTACIÓN Y REFLUJO",
        sublabel: "Entropía Moderada - Plastificación Activa",
        badgeBg: "bg-amber-500/20",
        badgeText: "text-amber-300",
        badgeBorder: "border-amber-500/50",
        strokeColor: "#f59e0b", // Amber 500
        secondaryStroke: "#facc15", // Yellow 400
        gradientFrom: "from-amber-500/20",
        gradientTo: "to-yellow-500/10",
        glowColor: "rgba(245, 158, 11, 0.4)",
        icon: Activity,
        pieColors: ["#f59e0b", "#facc15", "#d97706", "#b45309"]
      };
    } else if (opt >= 40) {
      return {
        label: "ENTROPÍA ELEVADA",
        sublabel: "Dispersión Sináptica - Requiere Reorganización",
        badgeBg: "bg-orange-500/20",
        badgeText: "text-orange-300",
        badgeBorder: "border-orange-500/50",
        strokeColor: "#f97316", // Orange 500
        secondaryStroke: "#fb923c", // Orange 400
        gradientFrom: "from-orange-500/20",
        gradientTo: "to-amber-500/10",
        glowColor: "rgba(249, 115, 22, 0.4)",
        icon: AlertTriangle,
        pieColors: ["#f97316", "#fb923c", "#ea580c", "#c2410c"]
      };
    } else {
      return {
        label: "DESORGANIZACIÓN CRÍTICA",
        sublabel: "Alta Entropía - Inyección Sináptica Urgente",
        badgeBg: "bg-rose-500/20",
        badgeText: "text-rose-300",
        badgeBorder: "border-rose-500/50",
        strokeColor: "#ef4444", // Rose 500
        secondaryStroke: "#f43f5e", // Rose 500
        gradientFrom: "from-rose-500/20",
        gradientTo: "to-red-500/10",
        glowColor: "rgba(239, 68, 68, 0.5)",
        icon: Flame,
        pieColors: ["#ef4444", "#f43f5e", "#dc2626", "#b91c1c"]
      };
    }
  };

  const theme = getHealthTheme(optimizationLevel);
  const StatusIcon = theme.icon;

  // Auto-Adaptation Loop
  useEffect(() => {
    if (!autoOrganize) return;
    const interval = setInterval(() => {
      setManualEntropyShift(prev => {
        // Slowly decay entropy towards optimal if auto-organizing
        if (prev > -0.15) return prev - 0.008;
        return prev;
      });
    }, 2000);
    return () => clearInterval(interval);
  }, [autoOrganize]);

  // Handle Synapse Reinforcement Injection
  const handleInjectReinforcement = () => {
    setInjectedSynapses(prev => prev + 180);
    setManualEntropyShift(prev => Math.max(-0.25, prev - 0.12)); // Reduces entropy significantly
    if (onSynapseInjection) onSynapseInjection(180);
  };

  // Handle Prune Noise
  const handlePruneNoise = () => {
    setPrunedNoiseCount(prev => prev + 95);
    setManualEntropyShift(prev => Math.max(-0.25, prev - 0.08)); // Reduces entropy
  };

  // Handle Induce Perturbation (Disturbance test)
  const handleInducePerturbation = () => {
    setManualEntropyShift(prev => Math.min(0.55, prev + 0.28)); // Increases entropy sharply
  };

  // Handle Reset to Normal
  const handleResetHealth = () => {
    setManualEntropyShift(0);
    setInjectedSynapses(1850);
  };

  // Pie Chart Data Breakdown
  // Total 100% slices: [Mielinizadas, Plásticas, Inyectadas Recientes, Ruido Residual]
  const sliceMielinized = Math.round(optimizationLevel * 0.55);
  const slicePlastic = Math.round(optimizationLevel * 0.30);
  const sliceInjected = Math.round(optimizationLevel * 0.15);
  const sliceNoise = Math.max(0, 100 - (sliceMielinized + slicePlastic + sliceInjected));

  // Circular gauge SVG parameters
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (optimizationLevel / 100) * circumference;

  return (
    <div className={`bg-slate-900/95 border border-slate-800 rounded-xl p-5 shadow-2xl backdrop-blur-md font-mono ${className}`}>
      
      {/* Top Header Row */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-xl border ${theme.badgeBg} ${theme.badgeBorder} ${theme.badgeText} shadow-md`}>
            <Brain className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider flex items-center gap-2">
                SALUD DEL SISTEMA ORGÁNICO
              </h3>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}>
                ENTROPÍA {rawEntropy.toFixed(2)} bits/nodo
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Monitoreo continuo de la entropía del grafo y calibración de conexiones sinápticas inyectadas.
            </p>
          </div>
        </div>

        {/* Status Badge */}
        <div className={`px-3 py-1.5 rounded-lg border flex items-center gap-2 text-xs font-bold ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}>
          <StatusIcon className="w-4 h-4 animate-bounce" />
          <span>{theme.label}</span>
        </div>
      </div>

      {/* Main Interactive Grid: Donut Gauge + Pie Chart Breakdown + Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 mt-4 items-center">
        
        {/* Column 1: Main Circular Donut Gauge with Dynamic Color Shifts (5 cols) */}
        <div className="md:col-span-5 bg-slate-950 border border-slate-800/80 rounded-xl p-4 flex flex-col items-center justify-center relative overflow-hidden group">
          
          {/* Background Ambient Glow matching theme color */}
          <div 
            className="absolute inset-0 opacity-15 blur-2xl pointer-events-none transition-all duration-700"
            style={{ backgroundColor: theme.strokeColor }}
          />

          <div className="relative w-44 h-44 flex items-center justify-center">
            {/* SVG Ring Gauge */}
            <svg className="w-full h-full transform -rotate-90 drop-shadow-lg" viewBox="0 0 130 130">
              {/* Background Track */}
              <circle
                cx="65"
                cy="65"
                r={radius}
                className="stroke-slate-800/80"
                strokeWidth="10"
                fill="transparent"
              />
              {/* Secondary Outer Accent Ring */}
              <circle
                cx="65"
                cy="65"
                r={radius + 6}
                className="stroke-slate-900"
                strokeWidth="2"
                strokeDasharray="4 4"
                fill="transparent"
              />
              {/* Main Dynamic Progress Ring */}
              <circle
                cx="65"
                cy="65"
                r={radius}
                stroke={theme.strokeColor}
                strokeWidth="10"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                fill="transparent"
                style={{
                  transition: "stroke-dashoffset 0.8s ease-in-out, stroke 0.8s ease-in-out",
                  filter: `drop-shadow(0 0 8px ${theme.strokeColor})`
                }}
              />
            </svg>

            {/* Inner Ring Center Information */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-2">
              <span className="text-3xl font-extrabold font-mono tracking-tight transition-colors duration-500" style={{ color: theme.strokeColor }}>
                {optimizationLevel}%
              </span>
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">
                OPTIMIZACIÓN
              </span>
              <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-900 border border-slate-800 text-slate-300 font-mono mt-1">
                H(G) = {rawEntropy.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="mt-2 text-center">
            <span className="text-xs text-slate-300 font-semibold block">{theme.sublabel}</span>
            <span className="text-[10px] text-slate-500 block mt-0.5">Resonancia Orgánica: <strong>{((1 - rawEntropy * 0.8) * 100).toFixed(1)}%</strong></span>
          </div>
        </div>

        {/* Column 2: Synaptic Connections & Pie Chart Breakdown (4 cols) */}
        <div className="md:col-span-4 bg-slate-950/80 border border-slate-800/80 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              DESGLOSE DE SINAPSIS Y ENTROPÍA
            </span>
            <span className="text-[10px] text-slate-400">Total: {injectedSynapses + 3200}</span>
          </div>

          {/* Slices Bar Representation */}
          <div className="space-y-2 text-xs">
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-emerald-400 font-semibold flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                  Mielinizadas (Baja Entropía):
                </span>
                <span className="text-slate-200 font-bold">{sliceMielinized}%</span>
              </div>
              <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-400 transition-all duration-500" style={{ width: `${sliceMielinized}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-cyan-400 font-semibold flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-cyan-400 inline-block" />
                  Plásticas / STDP Activas:
                </span>
                <span className="text-slate-200 font-bold">{slicePlastic}%</span>
              </div>
              <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                <div className="h-full bg-cyan-400 transition-all duration-500" style={{ width: `${slicePlastic}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-amber-400 font-semibold flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
                  Inyectadas Recientes:
                </span>
                <span className="text-slate-200 font-bold">{sliceInjected}%</span>
              </div>
              <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                <div className="h-full bg-amber-400 transition-all duration-500" style={{ width: `${sliceInjected}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-rose-400 font-semibold flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-rose-400 inline-block" />
                  Ruido Entrópico Residual:
                </span>
                <span className="text-slate-200 font-bold">{sliceNoise}%</span>
              </div>
              <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                <div className="h-full bg-rose-500 transition-all duration-500" style={{ width: `${sliceNoise}%` }} />
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800 grid grid-cols-2 gap-2 text-[10px] text-slate-400">
            <div>
              <span>Sinapsis Inyectadas:</span>
              <strong className="text-amber-300 block text-xs">{injectedSynapses} sinapsis</strong>
            </div>
            <div>
              <span>Ruido Purgado:</span>
              <strong className="text-emerald-300 block text-xs">{prunedNoiseCount} aristas</strong>
            </div>
          </div>
        </div>

        {/* Column 3: Live Interactive Controls & Injection Console (3 cols) */}
        <div className="md:col-span-3 bg-slate-950/80 border border-slate-800/80 rounded-xl p-4 space-y-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-3">
              <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5" />
                CALIBRACIÓN EN CALIENTE
              </span>
              <button
                onClick={handleResetHealth}
                className="text-[10px] text-slate-400 hover:text-amber-300 flex items-center gap-1 hover:underline"
              >
                <RefreshCw className="w-3 h-3" /> Restablecer
              </button>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2">
              <button
                onClick={handleInjectReinforcement}
                className="w-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-between shadow-sm group"
              >
                <span className="flex items-center gap-1.5">
                  <PlusCircle className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform" />
                  Inyectar Sinapsis (+180)
                </span>
                <span className="text-[10px] bg-emerald-950 px-1.5 py-0.5 rounded text-emerald-400 font-mono">-Entropía</span>
              </button>

              <button
                onClick={handlePruneNoise}
                className="w-full bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-between shadow-sm group"
              >
                <span className="flex items-center gap-1.5">
                  <Scissors className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform" />
                  Purgar Ruido Sináptico
                </span>
                <span className="text-[10px] bg-cyan-950 px-1.5 py-0.5 rounded text-cyan-400 font-mono">Consolidar</span>
              </button>

              <button
                onClick={handleInducePerturbation}
                className="w-full bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-between shadow-sm group"
              >
                <span className="flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-rose-400 group-hover:scale-110 transition-transform" />
                  Inducir Perturbación
                </span>
                <span className="text-[10px] bg-rose-950 px-1.5 py-0.5 rounded text-rose-400 font-mono">+Entropía</span>
              </button>
            </div>
          </div>

          {/* Auto-Organize Switch */}
          <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-400 text-[11px] flex items-center gap-1">
              <Radio className={`w-3.5 h-3.5 ${autoOrganize ? 'text-emerald-400 animate-pulse' : 'text-slate-600'}`} />
              Auto-Homeostasis Orgánica:
            </span>
            <button
              onClick={() => setAutoOrganize(!autoOrganize)}
              className={`px-2.5 py-1 rounded text-[10px] font-bold border transition-all ${
                autoOrganize ? "bg-emerald-500 text-slate-950 border-emerald-400" : "bg-slate-900 text-slate-500 border-slate-800"
              }`}
            >
              {autoOrganize ? "ACTIVO" : "INACTIVO"}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
