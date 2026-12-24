import React from "react";
import { 
  Globe, 
  Cpu, 
  Database, 
  Zap, 
  Server, 
  Shield, 
  Cloud, 
  Network,
  Activity,
  Workflow,
  Share2,
  HardDrive
} from "lucide-react";
import { motion } from "motion/react";
import { useFirebase } from "../contexts/FirebaseContext";

export const InfrastructureMap: React.FC = () => {
  const { user, isAdminMode, ipfsCid, isSyncing } = useFirebase();

  const nodes = [
    { 
      id: "edge", 
      label: "Edge Simulation Layer", 
      type: "simulated", 
      icon: <Cpu className="w-6 h-6" />, 
      details: "IndexedDB + SNN + 4D Quaternions",
      pos: { x: "20%", y: "50%" },
      color: "text-emerald-400",
      bg: "bg-emerald-500/10",
      border: "border-emerald-500/30"
    },
    { 
      id: "server", 
      label: "Cloud Run Host", 
      type: "real", 
      icon: <Server className="w-6 h-6" />, 
      details: "Node.js Express + Cognitive Engine",
      pos: { x: "50%", y: "30%" },
      color: "text-sky-400",
      bg: "bg-sky-500/10",
      border: "border-sky-500/30"
    },
    { 
      id: "gemini", 
      label: "Google Gemini 1.5/2.0", 
      type: "real", 
      icon: <Zap className="w-6 h-6" />, 
      details: "Primary LLM Inference Provider",
      pos: { x: "80%", y: "20%" },
      color: "text-amber-400",
      bg: "bg-amber-500/10",
      border: "border-amber-500/30"
    },
    { 
      id: "firestore", 
      label: "Firebase Cloud DB", 
      type: "real", 
      icon: <Database className="w-6 h-6" />, 
      details: "Persistent User Memory & Configs",
      pos: { x: "80%", y: "50%" },
      color: "text-orange-400",
      bg: "bg-orange-500/10",
      border: "border-orange-500/30"
    },
    { 
      id: "ipfs", 
      label: "IPFS Network", 
      type: "real", 
      icon: <Globe className="w-6 h-6" />, 
      details: isSyncing 
        ? "Sincronizando estado inmutable..." 
        : ipfsCid 
          ? `Inmutable: ${ipfsCid.substring(0, 12)}...` 
          : "Distributed Inmutable Memory",
      pos: { x: "50%", y: "70%" },
      color: isSyncing ? "text-amber-400" : "text-indigo-400",
      bg: isSyncing ? "bg-amber-500/10" : "bg-indigo-500/10",
      border: isSyncing ? "border-amber-500/50" : "border-indigo-500/30"
    }
  ];

  return (
    <div className="space-y-6 mt-8">
      {/* Header Info */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-100 flex items-center gap-2 uppercase tracking-tight">
            <Workflow className="w-6 h-6 text-emerald-400" />
            Mapa de Infraestructura AGI
          </h2>
          <p className="text-xs text-slate-500 font-bold uppercase mt-1">
            Visualización en tiempo real de nodos simulados (Edge) vs. Componentes de Producción (Real)
          </p>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/5 border border-emerald-500/20 rounded-full">
            <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
            <span className="text-[10px] font-black text-emerald-400 uppercase">Simulación Local Activa</span>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 bg-sky-500/5 border border-sky-500/20 rounded-full">
            <div className="w-2 h-2 bg-sky-500 rounded-full animate-pulse" />
            <span className="text-[10px] font-black text-sky-400 uppercase">Cloud Sync En Línea</span>
          </div>
        </div>
      </div>

      {/* Main Visualizer Stage */}
      <div className="relative w-full h-[600px] bg-slate-950 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
        {/* Background Grid & FX */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,#1e293b_0%,transparent_70%)] opacity-20" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] bg-[size:2rem_2rem] opacity-20" />

        {/* Connection Lines (Static SVG layer) */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          <defs>
            <linearGradient id="lineGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#0ea5e9" />
            </linearGradient>
          </defs>
          <motion.line x1="25%" y1="50%" x2="45%" y2="35%" stroke="url(#lineGrad)" strokeWidth="1" strokeDasharray="5,5" animate={{ strokeDashoffset: [0, -20] }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }} />
          <motion.line x1="55%" y1="35%" x2="75%" y2="25%" stroke="#6366f1" strokeWidth="1" strokeDasharray="5,5" animate={{ strokeDashoffset: [0, -20] }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }} />
          <motion.line x1="25%" y1="55%" x2="45%" y2="65%" stroke="#10b981" strokeWidth="1" strokeDasharray="5,5" animate={{ strokeDashoffset: [0, -20] }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }} />
          <motion.line x1="55%" y1="65%" x2="75%" y2="55%" stroke="#6366f1" strokeWidth="1" strokeDasharray="5,5" animate={{ strokeDashoffset: [0, -20] }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }} />
          <motion.line x1="50%" y1="40%" x2="50%" y2="65%" stroke="#0ea5e9" strokeWidth="1" strokeDasharray="5,5" animate={{ strokeDashoffset: [0, -20] }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }} />
        </svg>

        {/* Interactive Nodes */}
        {nodes.map((node) => (
          <motion.div
            key={node.id}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            whileHover={{ scale: 1.05 }}
            className={`absolute p-5 rounded-2xl border shadow-xl backdrop-blur-md cursor-pointer group transition-all ${node.bg} ${node.border} w-64`}
            style={{ left: node.pos.x, top: node.pos.y, transform: "translate(-50%, -50%)" }}
          >
            <div className="flex items-center gap-3 mb-3">
              <div className={`${node.color} p-2 bg-slate-900/80 rounded-xl border ${node.border}`}>
                {node.icon}
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">{node.type}</span>
                <span className={`text-sm font-black ${node.color} uppercase tracking-tight`}>{node.label}</span>
              </div>
            </div>
            
            <p className="text-[11px] text-slate-400 font-mono leading-relaxed">
              {node.details}
            </p>

            <div className="mt-4 pt-3 border-t border-slate-800/50 flex items-center justify-between">
              <div className="flex items-center gap-1">
                <Activity className="w-3 h-3 text-emerald-500 animate-pulse" />
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-tighter">Status: Active</span>
              </div>
              <span className="text-[9px] font-black text-slate-600">v7.2.1</span>
            </div>

            {/* Hover Tooltip/Detail Layer */}
            <div className="absolute -inset-0.5 bg-gradient-to-r from-transparent via-slate-500/10 to-transparent opacity-0 group-hover:opacity-100 rounded-2xl transition-opacity pointer-events-none" />
          </motion.div>
        ))}

        {/* Legend */}
        <div className="absolute bottom-6 left-6 bg-slate-900/80 border border-slate-800 p-4 rounded-2xl backdrop-blur-md space-y-3 shadow-2xl">
          <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Simbología del Sistema</h4>
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
            <span className="text-[10px] font-bold text-slate-300 uppercase">Inferencia Local (Edge)</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-sky-500 shadow-[0_0_8px_rgba(14,165,233,0.5)]" />
            <span className="text-[10px] font-bold text-slate-300 uppercase">Cloud Processing</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.5)]" />
            <span className="text-[10px] font-bold text-slate-300 uppercase">Persistencia Firestore</span>
          </div>
        </div>

        {/* Root Shield Indicator if Admin */}
        {isAdminMode && (
          <div className="absolute top-6 right-6 flex items-center gap-3 px-4 py-2 bg-rose-500/10 border border-rose-500/30 rounded-2xl backdrop-blur-md shadow-2xl">
            <Shield className="w-5 h-5 text-rose-500 animate-pulse" />
            <div className="flex flex-col">
              <span className="text-[10px] font-black text-rose-400 uppercase leading-tight">Root Host Protocol</span>
              <span className="text-[8px] text-rose-600 font-bold uppercase leading-tight">Direct Hardware Access Enabled</span>
            </div>
          </div>
        )}
      </div>

      {/* Infrastructure Details Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
          <div className="flex items-center gap-3 mb-4">
            <Cloud className="w-5 h-5 text-sky-400" />
            <h3 className="text-sm font-black text-slate-200 uppercase tracking-tight">Capa de Persistencia</h3>
          </div>
          <ul className="space-y-3 text-[11px] text-slate-400 font-medium">
            <li className="flex items-center justify-between">
              <span>Firebase Firestore</span>
              <span className="text-emerald-400 font-bold uppercase">Online</span>
            </li>
            <li className="flex items-center justify-between">
              <span>IPFS Network Nodes</span>
              <span className="text-sky-400 font-bold uppercase">Syncing</span>
            </li>
            <li className="flex items-center justify-between">
              <span>IndexedDB Cache</span>
              <span className="text-amber-400 font-bold uppercase">42MB Used</span>
            </li>
          </ul>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
          <div className="flex items-center gap-3 mb-4">
            <Activity className="w-5 h-5 text-emerald-400" />
            <h3 className="text-sm font-black text-slate-200 uppercase tracking-tight">Motores de Inferencia</h3>
          </div>
          <ul className="space-y-3 text-[11px] text-slate-400 font-medium">
            <li className="flex items-center justify-between">
              <span>Gemini 1.5 Flash</span>
              <span className="text-emerald-400 font-bold uppercase">Latency: 420ms</span>
            </li>
            <li className="flex items-center justify-between">
              <span>SNN Edge Engine</span>
              <span className="text-emerald-400 font-bold uppercase">250 Neurons</span>
            </li>
            <li className="flex items-center justify-between">
              <span>Paradigm Rack</span>
              <span className="text-sky-400 font-bold uppercase">Quaternions Active</span>
            </li>
          </ul>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl">
          <div className="flex items-center gap-3 mb-4">
            <Network className="w-5 h-5 text-indigo-400" />
            <h3 className="text-sm font-black text-slate-200 uppercase tracking-tight">Comunicación Flux</h3>
          </div>
          <ul className="space-y-3 text-[11px] text-slate-400 font-medium">
            <li className="flex items-center justify-between">
              <span>WebSocket Gateway</span>
              <span className="text-emerald-400 font-bold uppercase">Stable</span>
            </li>
            <li className="flex items-center justify-between">
              <span>API REST Hooks</span>
              <span className="text-emerald-400 font-bold uppercase">2ms RT</span>
            </li>
            <li className="flex items-center justify-between">
              <span>RAG Context Injection</span>
              <span className="text-amber-400 font-bold uppercase">Active</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
