import React, { useState, useEffect } from "react";
import { SystemStatus } from "../types";
import { Activity, Brain, GraduationCap, Zap, Server, Share2, Download, Globe, Database, Sparkles, Sliders, Cpu, ShieldAlert, Terminal, Workflow, RefreshCw, Link as LinkIcon, Eye, Box, Layers, Shield, Wifi, FolderGit2, Lock, Unlock, Network } from "lucide-react";
import { InferenceProviderSelector, InferenceProvider, OpenAiConfig, OpenRouterConfig } from "./InferenceProviderSelector";
import { PwaInstallModal } from "./PwaInstallModal";
import { AuthPanel } from "./AuthPanel";
import { useFirebase } from "../contexts/FirebaseContext";
import { repoContextBridge } from "../engine/repoContextBridge";
import { motion, AnimatePresence } from "motion/react";
import { AxiomaCoreEmblem } from "./BuddyMascotFace";

interface HeaderProps {
  status: SystemStatus | null;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  inferenceProvider: InferenceProvider;
  currentProviders?: InferenceProvider[];
  onInferenceProviderChange: (provider: InferenceProvider) => void;
  onProvidersChange?: (providers: InferenceProvider[]) => void;
  geminiModel: string;
  onGeminiModelChange: (model: string) => void;
  geminiCustomKey?: string;
  onGeminiCustomKeyChange?: (key: string) => void;
  openAiConfig: OpenAiConfig;
  onOpenAiConfigChange: (config: OpenAiConfig) => void;
  openRouterConfig?: OpenRouterConfig;
  onOpenRouterConfigChange?: (config: OpenRouterConfig) => void;
  onAutoConfigure?: () => void;
  autoLocalInteraction?: boolean;
  onAutoLocalInteractionChange?: (enabled: boolean) => void;
  onOpenTermuxGuide?: () => void;
  totalFilterActive?: boolean;
  onTotalFilterChange?: (active: boolean) => void;
  blendInferencesMode?: boolean;
  onBlendInferencesChange?: (enabled: boolean) => void;
  isArchitectInfraUnlocked?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  status,
  activeTab,
  setActiveTab,
  inferenceProvider,
  currentProviders,
  onInferenceProviderChange,
  onProvidersChange,
  geminiModel,
  onGeminiModelChange,
  geminiCustomKey,
  onGeminiCustomKeyChange,
  openAiConfig,
  onOpenAiConfigChange,
  openRouterConfig,
  onOpenRouterConfigChange,
  onAutoConfigure,
  autoLocalInteraction = true,
  onAutoLocalInteractionChange,
  onOpenTermuxGuide,
  totalFilterActive = false,
  onTotalFilterChange,
  blendInferencesMode = false,
  onBlendInferencesChange,
  isArchitectInfraUnlocked = false,
}) => {
  const { isSyncing, ipfsCid } = useFirebase();
  const [showPwaModal, setShowPwaModal] = useState(false);
  const [repoState, setRepoState] = useState(() => repoContextBridge.getState());

  useEffect(() => {
    const unsub = repoContextBridge.subscribe(setRepoState);
    void repoContextBridge.syncWithServerRepos();
    return unsub;
  }, []);

  const getOrganismStateBadge = (state?: string) => {
    switch (state) {
      case "emergencia":
        return "bg-rose-950/80 text-rose-400 border-rose-500/50 animate-pulse";
      case "alerta":
        return "bg-amber-950/80 text-amber-400 border-amber-500/50";
      case "adaptacion":
        return "bg-cyan-950/80 text-cyan-400 border-cyan-500/50";
      case "reflexion":
        return "bg-purple-950/80 text-purple-400 border-purple-500/50";
      default:
        return "bg-emerald-950/80 text-emerald-400 border-emerald-500/50";
    }
  };

  return (
    <>
      <header className="border-b border-emerald-500/30 bg-slate-950/75 backdrop-blur-md sticky top-0 z-40 px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-col gap-3">
          
          {/* Top Bar: Brand + Provider Selector + Download App Button */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-3">
            {/* Logo and Version */}
            <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-start">
              <div className="flex items-center gap-2">
                <div className="relative">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400 flex items-center justify-center shadow-[0_0_15px_rgba(16,185,129,0.3)]">
                    <Brain className="w-5 h-5 text-emerald-400 animate-pulse" />
                  </div>
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-400 rounded-full animate-ping" />
                </div>
                <div>
                  <h1 className="text-base sm:text-lg font-extrabold tracking-wider bg-gradient-to-r from-emerald-400 via-cyan-300 to-teal-200 bg-clip-text text-transparent uppercase font-mono flex items-center gap-2">
                    COGNITIVE AGI
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-normal">
                      v7.0
                    </span>
                  </h1>
                  <div className="flex items-center gap-2 text-[10px] text-emerald-400/80 font-mono">
                    <span className="inline-block w-1.5 h-1.5 bg-emerald-400 rounded-full" />
                    GRAFOS REESCRIBIBLES + TRANSFORMERS DESTILADOS
                  </div>
                </div>

                {/* IPFS Sync Status Indicator */}
                <div className="flex items-center gap-2 ml-4 px-2.5 py-1 bg-slate-900/50 border border-slate-800 rounded-full">
                  {isSyncing ? (
                    <RefreshCw className="w-3 h-3 text-amber-500 animate-spin" />
                  ) : (
                    <LinkIcon className={`w-3 h-3 ${ipfsCid ? "text-emerald-500" : "text-slate-600"}`} />
                  )}
                  <div className="flex flex-col">
                    <span className="text-[7px] font-black text-slate-500 uppercase leading-none">IPFS Persistence</span>
                    <span className={`text-[8px] font-bold uppercase leading-tight ${isSyncing ? "text-amber-500" : "text-emerald-400"}`}>
                      {isSyncing ? "Syncing..." : ipfsCid ? "Immutable" : "Standby"}
                    </span>
                  </div>
                  {ipfsCid && !isSyncing && (
                    <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full shadow-[0_0_5px_rgba(16,185,129,0.5)]" />
                  )}
                </div>

                {/* Termux C++ Engine Quick Status / Toggle */}
                <button
                  id="btn-termux-quick-toggle-header"
                  onClick={() => onInferenceProviderChange(inferenceProvider === "termux" ? "local" : "termux")}
                  className={`hidden sm:flex items-center gap-2 ml-2 px-2.5 py-1 rounded-full border transition-all cursor-pointer ${
                    inferenceProvider === "termux"
                      ? "bg-amber-500/20 border-amber-500/50 text-amber-300 shadow-sm shadow-amber-500/20"
                      : "bg-slate-900/50 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                  }`}
                  title="Conmutar interacción automática con Motor Termux C++ (127.0.0.1:8080)"
                >
                  <Terminal className="w-3 h-3 text-amber-400" />
                  <div className="flex flex-col text-left">
                    <span className="text-[7px] font-black uppercase leading-none">Motor Termux</span>
                    <span className={`text-[8px] font-bold uppercase leading-tight ${inferenceProvider === "termux" ? "text-amber-300" : "text-slate-400"}`}>
                      {inferenceProvider === "termux" ? "C++ ACTIVO" : "ZERO-CONFIG"}
                    </span>
                  </div>
                  <div className={`w-1.5 h-1.5 rounded-full ${inferenceProvider === "termux" ? "bg-emerald-400 animate-pulse shadow-[0_0_5px_rgba(16,185,129,0.7)]" : "bg-slate-600"}`} />
                </button>
              </div>

              {/* Install PWA Button on Header */}
              <button
                onClick={() => setShowPwaModal(true)}
                className="md:hidden px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-mono font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Instalar</span>
              </button>
            </div>

            {/* Inference Source Selector & Desktop Download PWA Button */}
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-between md:justify-end">
              <AuthPanel />
              <div className="h-8 w-px bg-emerald-500/20 hidden md:block" />
              <InferenceProviderSelector
                currentProvider={inferenceProvider}
                currentProviders={currentProviders}
                onProviderChange={onInferenceProviderChange}
                onProvidersChange={onProvidersChange}
                geminiModel={geminiModel}
                onGeminiModelChange={onGeminiModelChange}
                geminiCustomKey={geminiCustomKey}
                onGeminiCustomKeyChange={onGeminiCustomKeyChange}
                openAiConfig={openAiConfig}
                onOpenAiConfigChange={onOpenAiConfigChange}
                openRouterConfig={openRouterConfig}
                onOpenRouterConfigChange={onOpenRouterConfigChange}
                onAutoConfigure={onAutoConfigure}
                autoLocalInteraction={autoLocalInteraction}
                onAutoLocalInteractionChange={onAutoLocalInteractionChange}
                onOpenTermuxGuide={onOpenTermuxGuide}
                totalFilterActive={totalFilterActive}
                onTotalFilterChange={onTotalFilterChange}
                blendInferencesMode={blendInferencesMode}
                onBlendInferencesChange={onBlendInferencesChange}
              />

              <button
                data-hand-target="presentation-header-btn"
                onClick={() => setActiveTab("presentation")}
                className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500/20 via-cyan-500/20 to-teal-500/20 hover:from-emerald-500/30 hover:to-teal-500/30 text-emerald-300 border border-emerald-500/50 text-xs font-mono font-bold shadow-md transition-all hover:scale-105"
                title="Presentación del Sistema • Sovereign Architect Edition (NotebookLM Deep Dive)"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                <span>Presentación AGI</span>
              </button>

              <button
                onClick={() => setShowPwaModal(true)}
                className="hidden md:flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500/20 to-teal-500/20 hover:from-emerald-500/30 hover:to-teal-500/30 text-emerald-300 border border-emerald-500/50 text-xs font-mono font-bold shadow-md transition-all hover:scale-105"
              >
                <Download className="w-4 h-4 text-emerald-400" />
                <span>Bajar PWA App</span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs Bar */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-900 pt-2">
            <nav className="flex items-center gap-1 overflow-x-auto text-xs font-mono w-full scrollbar-none py-1">
              <button
                data-hand-target="presentation"
                onClick={() => setActiveTab("presentation")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "presentation"
                    ? "bg-gradient-to-r from-emerald-500/40 to-cyan-500/40 text-emerald-200 border border-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.4)] font-bold"
                    : "text-emerald-400/90 hover:text-emerald-300 hover:bg-emerald-950/40 border border-emerald-500/40 bg-emerald-950/20"
                }`}
                title="Presentación Interactiva del Sistema (Quantum Argentum)"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                🎬 Presentación del Sistema
              </button>

              <button
                data-hand-target="architect_infra"
                onClick={() => setActiveTab("architect_infra")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "architect_infra"
                    ? "bg-gradient-to-r from-amber-500/40 via-orange-500/35 to-emerald-500/30 text-amber-200 border border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.4)] font-bold"
                    : "text-amber-300/95 hover:text-amber-200 hover:bg-amber-950/40 border border-amber-500/40 bg-amber-950/20"
                }`}
                title="Canal protegido directo con El Arquitecto de la Infraestructura e historial de consultas"
              >
                {isArchitectInfraUnlocked ? (
                  <Unlock className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                )}
                <span>El Arquitecto de la Infraestructura</span>
                {isArchitectInfraUnlocked && (
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/25 text-emerald-300 border border-emerald-400/40 font-bold">
                    ACTIVO
                  </span>
                )}
              </button>

              <button
                data-hand-target="buddy_auditor"
                onClick={() => setActiveTab("buddy_auditor")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  activeTab === "buddy_auditor"
                    ? "bg-gradient-to-r from-cyan-500/35 via-sky-500/30 to-emerald-500/30 text-cyan-100 border border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.35)] font-bold"
                    : "text-cyan-300/95 hover:text-cyan-200 hover:bg-cyan-950/40 border border-cyan-500/35 bg-slate-900/70"
                }`}
                title="Axioma Asistente Generalista Encarnado: Enjambre paralelo, Sandbox Linux, MCP, Orbe y Control GUI"
              >
                <AxiomaCoreEmblem size={17} mood={activeTab === "buddy_auditor" ? "fired" : "idle"} />
                <span>Axioma Asistente</span>
              </button>

              <button
                data-hand-target="fss_matrix"
                onClick={() => setActiveTab("fss_matrix")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "fss_matrix"
                    ? "bg-gradient-to-r from-emerald-500/40 via-cyan-500/40 to-teal-500/40 text-emerald-200 border border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.4)] font-bold"
                    : "text-cyan-400/90 hover:text-cyan-300 hover:bg-cyan-950/40 border border-cyan-500/30"
                }`}
                title="Matriz FSS (5 Sentidos Destilados, Paginación de Tensores e Hitos Criptográficos)"
              >
                <Layers className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                🧠 Matriz FSS (5 Sentidos & Hitos DAG)
              </button>

              <button
                data-hand-target="network"
                onClick={() => setActiveTab("network")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "network"
                    ? "bg-gradient-to-r from-cyan-500/40 via-blue-500/40 to-indigo-500/40 text-cyan-200 border border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.4)] font-bold"
                    : "text-cyan-400/90 hover:text-cyan-300 hover:bg-cyan-950/40 border border-cyan-500/30"
                }`}
                title="Panel de Control de Red, Acceso a Internet, Generador de Túneles & Métricas de APIs"
              >
                <Wifi className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                🌐 Red, Túneles & APIs
              </button>

              <button
                data-hand-target="rig_cluster"
                onClick={() => setActiveTab("rig_cluster")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  activeTab === "rig_cluster"
                    ? "bg-gradient-to-r from-amber-500/40 via-orange-500/35 to-emerald-500/35 text-amber-200 border border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.4)] font-bold"
                    : "text-amber-300/90 hover:text-amber-200 hover:bg-amber-950/40 border border-amber-500/30"
                }`}
                title="Generar script autómata PowerShell para conectar Rig Minero Windows (6xGPU AMD / 4GB RAM) al backend en la nube"
              >
                <Server className="w-3.5 h-3.5 text-amber-400" />
                ⛏️ Rig Minero 6×GPU
              </button>

              <button
                data-hand-target="distributed_compute"
                onClick={() => setActiveTab("distributed_compute")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                  activeTab === "distributed_compute"
                    ? "bg-gradient-to-r from-cyan-500/40 via-teal-500/35 to-emerald-500/35 text-cyan-100 border border-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.4)] font-bold"
                    : "text-cyan-300/95 hover:text-cyan-200 hover:bg-cyan-950/40 border border-cyan-500/35 bg-cyan-950/20"
                }`}
                title="Cómputo distribuido bajo demanda: generar scripts de servidores remotos, enlazarlos por API propia y controlarlos en modo AUTO/MANUAL"
              >
                <Network className="w-3.5 h-3.5 text-cyan-400" />
                <span>Cómputo Distribuido</span>
              </button>

              <button
                data-hand-target="cryptographic_history"
                onClick={() => setActiveTab("CryptographicHistory")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "CryptographicHistory"
                    ? "bg-gradient-to-r from-indigo-500/40 via-purple-500/40 to-cyan-500/40 text-indigo-200 border border-indigo-400 shadow-[0_0_15px_rgba(99,102,241,0.4)] font-bold"
                    : "text-indigo-400/90 hover:text-indigo-300 hover:bg-indigo-950/40 border border-indigo-500/30"
                }`}
                title="Historial de Hitos Criptográficos & Grafo Dirigido en IndexedDB"
              >
                <Shield className="w-3.5 h-3.5 text-indigo-400 animate-pulse" />
                🛡️ CryptographicHistory
              </button>

              <button
                data-hand-target="agicore"
                onClick={() => setActiveTab("agicore")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "agicore"
                    ? "bg-amber-500/30 text-amber-300 border border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.3)] font-bold"
                    : "text-amber-400/90 hover:text-amber-300 hover:bg-amber-950/40 border border-amber-500/30"
                }`}
              >
                <Cpu className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                AGICORE Cuaterniónico v7.1
              </button>

              <button
                data-hand-target="reasoning"
                onClick={() => setActiveTab("reasoning")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "reasoning"
                    ? "bg-amber-500/30 text-amber-300 border border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.3)] font-bold"
                    : "text-amber-400/90 hover:text-amber-300 hover:bg-amber-950/40 border border-amber-500/30"
                }`}
              >
                <Terminal className="w-3.5 h-3.5 text-amber-400" />
                RAG Inyección
              </button>

              <button
                data-hand-target="browser"
                onClick={() => setActiveTab("browser")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "browser"
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                }`}
              >
                <Globe className="w-3.5 h-3.5 text-cyan-400" />
                🌐 Navegador Web
              </button>

              <button
                data-hand-target="terminal"
                onClick={() => setActiveTab("terminal")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "terminal"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                }`}
              >
                <Brain className="w-3.5 h-3.5" />
                Terminal
              </button>

              <button
                data-hand-target="repo"
                onClick={() => setActiveTab("repo")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "repo"
                    ? "bg-gradient-to-r from-cyan-500/35 to-emerald-500/35 text-cyan-200 border border-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.35)] font-bold"
                    : "text-cyan-300/90 hover:text-cyan-200 hover:bg-cyan-950/40 border border-cyan-500/30"
                }`}
                title="Clonar repositorio GitHub (ARTEX) y acoplarlo al sistema de inferencia LLM"
              >
                <FolderGit2 className="w-3.5 h-3.5 text-cyan-400" />
                <span>
                  {repoState.activeRepoMeta
                    ? `Repo: ${repoState.activeRepoMeta.name}`
                    : "Repo GitHub (ARTEX)"}
                </span>
                {repoState.activeRepoMeta && repoState.couplingEnabled && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
              </button>

              <button
                data-hand-target="vision"
                onClick={() => setActiveTab("vision")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "vision"
                    ? "bg-cyan-500/30 text-cyan-300 border border-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.3)] font-bold"
                    : "text-cyan-400/90 hover:text-cyan-300 hover:bg-cyan-950/40 border border-cyan-500/30"
                }`}
              >
                <Eye className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                👁️ Visión AGI Realtime
              </button>

              <button
                data-hand-target="ros_workbench"
                onClick={() => setActiveTab("ros_workbench")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "ros_workbench"
                    ? "bg-emerald-500/30 text-emerald-300 border border-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.3)] font-bold"
                    : "text-emerald-400/90 hover:text-emerald-300 hover:bg-emerald-950/40 border border-emerald-500/30"
                }`}
              >
                <Box className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                🤖 ROS 2 & Mandos Adaptativos
              </button>

              <button
                data-hand-target="debugger"
                onClick={() => setActiveTab("debugger")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "debugger"
                    ? "bg-purple-500/30 text-purple-300 border border-purple-400 shadow-[0_0_12px_rgba(168,85,247,0.3)] font-bold"
                    : "text-purple-400/90 hover:text-purple-300 hover:bg-purple-950/40 border border-purple-500/30"
                }`}
              >
                <Terminal className="w-3.5 h-3.5 text-purple-400 animate-pulse" />
                ⚡ Debugger C++ Termux
              </button>

              <button
                data-hand-target="infrastructure"
                onClick={() => setActiveTab("infrastructure")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "infrastructure"
                    ? "bg-sky-500/30 text-sky-300 border border-sky-400 shadow-[0_0_10px_rgba(14,165,233,0.2)] font-bold"
                    : "text-sky-400/90 hover:text-sky-300 hover:bg-sky-950/40 border border-sky-500/30"
                }`}
              >
                <Workflow className="w-3.5 h-3.5 text-sky-400" />
                Infraestructura
              </button>

              <button
                data-hand-target="pipeline"
                onClick={() => setActiveTab("pipeline")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "pipeline"
                    ? "bg-emerald-500/30 text-emerald-300 border border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.2)] font-bold"
                    : "text-emerald-400/90 hover:text-emerald-300 hover:bg-emerald-950/40 border border-emerald-500/30"
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                Camino Inferencia Control
              </button>

              <button
                onClick={() => setActiveTab("traceability")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "traceability"
                    ? "bg-cyan-500/30 text-cyan-300 border border-cyan-400 shadow-[0_0_10px_rgba(6,182,212,0.2)] font-bold"
                    : "text-cyan-400/90 hover:text-cyan-300 hover:bg-cyan-950/40 border border-cyan-500/30"
                }`}
              >
                <Activity className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                Trazabilidad (1-8)
              </button>

              <button
                onClick={() => setActiveTab("scraper")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "scraper"
                    ? "bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                }`}
              >
                <Globe className="w-3.5 h-3.5 text-teal-400" />
                Inyección Masiva CLI
              </button>

              <button
                onClick={() => setActiveTab("snn")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "snn"
                    ? "bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-yellow-400" />
                SNN (250 Neuronas)
              </button>

              <button
                onClick={() => setActiveTab("grid")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "grid"
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                Matriz Grid 4D
              </button>

              <button
                onClick={() => setActiveTab("grades")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "grades"
                    ? "bg-purple-500/20 text-purple-300 border border-purple-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Grados & Transformers
              </button>

              <button
                onClick={() => setActiveTab("rewrite")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "rewrite"
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                Reescritura Grafo
              </button>

              <button
                onClick={() => setActiveTab("rsi")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "rsi"
                    ? "bg-rose-500/20 text-rose-300 border border-rose-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                }`}
              >
                <Cpu className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
                Motor RSI (v2.6)
              </button>

              <button
                onClick={() => setActiveTab("memory")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "memory"
                    ? "bg-teal-500/20 text-teal-300 border border-teal-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                Nodos Inmutables
              </button>

              <button
                onClick={() => setActiveTab("ipfs")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "ipfs"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                }`}
              >
                <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                IPFS Sync
              </button>

              <button
                onClick={() => setActiveTab("admin")}
                className={`px-3 py-1.5 rounded-lg transition-all font-medium whitespace-nowrap flex items-center gap-1.5 ${
                  activeTab === "admin"
                    ? "bg-rose-500/30 text-rose-300 border border-rose-500/40 shadow-[0_0_12px_rgba(244,63,94,0.3)] font-bold"
                    : "text-rose-400/90 hover:text-rose-300 hover:bg-rose-950/40 border border-rose-500/30"
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
                HOST/ROOT ADMIN
              </button>
            </nav>
          </div>
        </div>
      </header>

      {/* PWA Install Modal */}
      <PwaInstallModal
        isOpen={showPwaModal}
        onClose={() => setShowPwaModal(false)}
      />
    </>
  );
};
