import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Sparkles, MessageSquare, Globe, Search, ShieldAlert, Upload, Mic, Terminal, 
  Zap, FileText, Send, User, Bot, RefreshCw, ExternalLink, Link as LinkIcon, 
  RotateCcw, Eye, Play, Smartphone, Cloud, Check, AlertCircle, ChevronDown, 
  ChevronUp, ShieldCheck, Layers, Shuffle 
} from "lucide-react";
import { ThinkResponse } from "../types";
import { formatNaturalResponse } from "./InferencePipelineControlPanel";
import { InteractiveCommandCard } from "./InteractiveCommandCard";
import { blendMultipleInferences } from "../engine/inferenceBlender";
import { InteractiveDagGraphVisualizer } from "./InteractiveDagGraphVisualizer";
import { clientEdgeEngine } from "../engine/clientEdgeEngine";
import { CognitiveNode } from "../types";
import { 
  extractCommandBlocks, 
  executeTerminalCommand, 
  CommandExecutionResult, 
  detectCommandTarget 
} from "../services/commandExecutionService";
import { safeStorage } from "../utils/safeStorage";

interface ModernChatViewProps {
  history: ThinkResponse[];
  latestResponse: ThinkResponse | null;
  loading: boolean;
  onStartChat: (query: string) => void;
  onFileUpload: (files: FileList) => void;
  onRetry?: (index: number) => void;
  onAddCustomResponse?: (res: ThinkResponse) => void;
}

const cleanUserQuery = (query: string): string => {
  if (!query) return "";
  return query
    .replace(/<<<SYSTEM_REASONING_CONTEXT>>>[\s\S]*?<<<END_SYSTEM_REASONING_CONTEXT>>>/gi, "")
    .replace(/\[USER_INPUT\]:/gi, "")
    .trim();
};

export const ModernChatView: React.FC<ModernChatViewProps> = ({ 
  history, 
  latestResponse, 
  loading, 
  onStartChat, 
  onFileUpload,
  onRetry,
  onAddCustomResponse
}) => {
  const [input, setInput] = useState("");
  const [searchMode, setSearchMode] = useState<'standard' | 'deep' | 'dark'>('standard');
  const [isAdvancedSearch, setIsAdvancedSearch] = useState(false);
  const [isNaturalResponseMode, setIsNaturalResponseMode] = useState<boolean>(true);
  
  // Terminal and Root Mode State
  const [isRootMode, setIsRootMode] = useState<boolean>(() => {
    return safeStorage.getItem("chat_root_mode") === "true";
  });
  const [inputMode, setInputMode] = useState<'chat' | 'terminal'>('chat');
  const [directCommandTarget, setDirectCommandTarget] = useState<'termux' | 'host'>('termux');
  const [isExecutingDirectCommand, setIsExecutingDirectCommand] = useState(false);
  const [pendingConfirmCommand, setPendingConfirmCommand] = useState<string | null>(null);
  const [selectedSubTab, setSelectedSubTab] = useState<Record<string, number>>({});

  // Visual Graph System on Initial Screen
  const [homeGraphNodes, setHomeGraphNodes] = useState<CognitiveNode[]>([]);
  const [isGraphVisible, setIsGraphVisible] = useState<boolean>(true);

  useEffect(() => {
    const loadHomeNodes = async () => {
      try {
        const stored = await clientEdgeEngine.getNodes();
        if (stored && stored.length >= 3) {
          setHomeGraphNodes(stored as CognitiveNode[]);
          return;
        }
      } catch (e) {
        console.warn("Could not load from DB:", e);
      }

      // Default high-fidelity baseline cognitive nodes for initial screen visual graph
      const defaultCognitiveNodes: CognitiveNode[] = [
        {
          id: "node_quaternion_4d",
          cid: "bafy_quaternion_4d",
          user: "system_root",
          input_data: "Rotación Cuaterniónica en 3-Esfera S³",
          solution_path: "Mapeo de invariantes ortogonales [w, x, y, z] sin bloqueos de cardán en inferencia multivariada.",
          response_text: "Mapeo cuaterniónico completado con métrica geodésica óptima.",
          parent_id: null,
          timestamp: Date.now() - 3600000,
          vector: [0.707, 0, 0.707, 0],
          grid_position: [0, 0],
          confidence: 0.98,
          tags: ["cuaterniones", "geometria_4d"],
          metadata: { paradigm: "estructural", children: ["node_snn_stdp", "node_fss_senses"] }
        },
        {
          id: "node_fss_senses",
          cid: "bafy_fss_senses",
          user: "system_root",
          input_data: "Matriz FSS (5 Sentidos Destilados)",
          solution_path: "Fragmentación de modelos por sentidos: Visión, Código, Semántica, Pensamiento y RAG.",
          response_text: "Matriz FSS sincronizada con pesos no destructivos.",
          parent_id: "node_quaternion_4d",
          timestamp: Date.now() - 3200000,
          vector: [0.5, 0.5, 0.5, 0.5],
          grid_position: [1, 2],
          confidence: 0.96,
          tags: ["fss", "qnss", "5_sentidos"],
          metadata: { paradigm: "semantico", children: ["node_merkle_dag", "node_crypto_graph"] }
        },
        {
          id: "node_snn_stdp",
          cid: "bafy_snn_stdp",
          user: "system_root",
          input_data: "Red Neuronal Espicular SNN (250 Neuronas)",
          solution_path: "Plasticidad temporal STDP (Spike-Timing-Dependent Plasticity) con dinámica de disparo Izhikevich.",
          response_text: "Potenciales de acción calibrados y umbral refractario estable.",
          parent_id: "node_quaternion_4d",
          timestamp: Date.now() - 2800000,
          vector: [0.8, 0.2, 0.4, 0.3],
          grid_position: [3, 1],
          confidence: 0.94,
          tags: ["snn", "stdp", "neuromorfico"],
          metadata: { paradigm: "temporal", children: ["node_termux_cpp"] }
        },
        {
          id: "node_crypto_graph",
          cid: "bafy_crypto_graph",
          user: "system_root",
          input_data: "Cryptographic Memory Graph (IndexedDB)",
          solution_path: "Hitos criptográficos SHA-256 e inmutabilidad de resolución de variables emergentes.",
          response_text: "Hito sellado con firma dirigida Merkle DAG.",
          parent_id: "node_fss_senses",
          timestamp: Date.now() - 2400000,
          vector: [0.6, 0.3, 0.7, 0.2],
          grid_position: [2, 4],
          confidence: 0.99,
          tags: ["criptografia", "dag", "indexeddb"],
          metadata: { paradigm: "causal", children: ["node_merkle_dag"] }
        },
        {
          id: "node_merkle_dag",
          cid: "bafy_merkle_dag",
          user: "system_root",
          input_data: "Linaje Causal & Auditoría IPFS CID",
          solution_path: "Verificación de integridad sin estado simulado y trazabilidad criptográfica soberana.",
          response_text: "Auditoría de linaje verificada en anillo inmutable.",
          parent_id: "node_crypto_graph",
          timestamp: Date.now() - 2000000,
          vector: [0.4, 0.6, 0.5, 0.4],
          grid_position: [4, 5],
          confidence: 0.97,
          tags: ["ipfs", "merkle", "audit"],
          metadata: { paradigm: "estadistico", children: ["node_total_filter"] }
        },
        {
          id: "node_termux_cpp",
          cid: "bafy_termux_cpp",
          user: "system_root",
          input_data: "Kernel Nativo C++ Termux Android",
          solution_path: "Compilación nativa con clang++ sin dependencias externas ni telemetría oculta.",
          response_text: "Binario nativo compilado a arquitectura host.",
          parent_id: "node_snn_stdp",
          timestamp: Date.now() - 1600000,
          vector: [0.9, 0.1, 0.2, 0.3],
          grid_position: [5, 2],
          confidence: 0.95,
          tags: ["termux", "cpp", "edge"],
          metadata: { paradigm: "estructural", children: ["node_total_filter"] }
        },
        {
          id: "node_total_filter",
          cid: "bafy_total_filter",
          user: "system_root",
          input_data: "Total Filter Pipeline (Guardrails Cognitivos)",
          solution_path: "Pipeline de 8 etapas con esterilización, validación sintáctica e inyección de contexto situado.",
          response_text: "Inferencia sanitizada sin artefactos ni alucinaciones.",
          parent_id: "node_merkle_dag",
          timestamp: Date.now() - 1200000,
          vector: [0.7, 0.5, 0.3, 0.4],
          grid_position: [6, 6],
          confidence: 0.99,
          tags: ["pipeline", "filtro_total"],
          metadata: { paradigm: "general", children: [] }
        }
      ];
      setHomeGraphNodes(defaultCognitiveNodes);
    };

    loadHomeNodes();
  }, []);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const allMessages = history;
  const isGreeting = allMessages.length === 0 && !loading;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [allMessages, loading]);

  const toggleRootMode = () => {
    const next = !isRootMode;
    setIsRootMode(next);
    safeStorage.setItem("chat_root_mode", next ? "true" : "false");
  };

  const handleRetry = (idx: number) => {
    if (onRetry) {
      onRetry(idx);
    } else {
      onStartChat(allMessages[idx].query);
    }
  };

  const handleDirectCommandExecution = async (rawCmd: string, explicitTarget?: 'termux' | 'host') => {
    const cleanCmd = rawCmd.replace(/^\$\s*/, "").trim();
    if (!cleanCmd || isExecutingDirectCommand) return;

    const targetToUse = explicitTarget || directCommandTarget;
    setIsExecutingDirectCommand(true);
    setPendingConfirmCommand(null);

    try {
      const result = await executeTerminalCommand(cleanCmd, targetToUse, isRootMode);
      
      const outputMarkdown = [
        result.stdout ? `**Salida Estándar (stdout):**\n\`\`\`bash\n${result.stdout}\n\`\`\`` : "",
        result.stderr ? `**Error (stderr):**\n\`\`\`bash\n${result.stderr}\n\`\`\`` : "",
        !result.stdout && !result.stderr ? "*[Comando completado exitosamente sin salida de texto]*" : ""
      ].filter(Boolean).join("\n\n");

      const customRes: ThinkResponse = {
        query: rawCmd.startsWith("$") ? rawCmd : `$ ${cleanCmd}`,
        response: `Resultado de ejecución en **${result.target === 'termux' ? 'Termux Local (C++ WebSocket)' : 'Host Linux (/api/system/terminal)'}**:\n\n\`\`\`bash\n${cleanCmd}\n\`\`\`\n\n${outputMarkdown}`,
        timestamp: new Date().toISOString(),
        success: result.success,
        latency_ms: result.executionTimeMs,
        active_paradigm: "ROOT_SYSTEM_TERMINAL",
        thought_process: [
          `Validación y confirmación otorgada por el usuario`,
          `Objetivo de ejecución: ${result.target.toUpperCase()}`,
          `Código de salida (exit_code): ${result.exitCode}`,
          `Tiempo de ejecución: ${result.executionTimeMs}ms`
        ],
        confidence: result.success ? 1.0 : 0.3,
        solution_path: "ROOT_COMMAND_EXECUTION",
        tags: ["root", "terminal", result.target, result.success ? "success" : "failed"],
        vector: [0.95, 0.1, 0.05, 0.8],
        position: [0, 0]
      } as any;

      if (onAddCustomResponse) {
        onAddCustomResponse(customRes);
      } else {
        onStartChat(`$ ${cleanCmd}`);
      }
    } catch (err: any) {
      console.error("Error ejecutando comando:", err);
    } finally {
      setIsExecutingDirectCommand(false);
      setInput("");
    }
  };

  const isCommandInput = input.trim().startsWith("$") || inputMode === 'terminal';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading || isExecutingDirectCommand) return;

    // Si es comando de terminal, requerir validación explícita mediante el modal/botón
    if (isCommandInput) {
      setPendingConfirmCommand(input.trim());
      return;
    }

    let finalQuery = input;
    if (isAdvancedSearch) {
      finalQuery = `[WEB_SEARCH_MODE:${searchMode.toUpperCase()}] ${input}`;
    }
    onStartChat(finalQuery);
    setInput("");
  };

  const quickTerminalCommands = [
    { label: "Ver Modelos Ollama", cmd: "ollama list", target: 'termux' as const },
    { label: "Signos Vitales C++", cmd: "curl -s http://127.0.0.1:8080/api/vitals", target: 'termux' as const },
    { label: "Procesos Engine", cmd: "pgrep -a cognitive_engine || ps aux | grep cognitive", target: 'termux' as const },
    { label: "Espacio en Disco", cmd: "df -h", target: 'auto' as const },
  ];

  return (
    <div className="flex flex-col min-h-[85vh] max-w-4xl mx-auto w-full relative">
      {/* Root Mode & Terminal Status Top Bar */}
      {isRootMode && (
        <div className="mx-4 mt-2 px-3.5 py-2 bg-gradient-to-r from-rose-950/40 via-slate-900/90 to-slate-950/90 border border-rose-500/20 rounded-2xl flex flex-wrap items-center justify-between gap-2 shadow-lg backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <span className="flex h-2.5 w-2.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
            </span>
            <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-rose-300">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
              <span>Modo Root Chat Activo</span>
            </div>
            <span className="text-slate-400 text-[11px] hidden sm:inline">
              • Ejecución directa de comandos en Termux y Host sin cambiar de página
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <div className="inline-flex rounded-lg bg-slate-950 p-0.5 border border-slate-800 text-[10px]">
              <button
                type="button"
                onClick={() => setDirectCommandTarget('termux')}
                className={`px-2 py-0.5 rounded-md font-bold flex items-center gap-1 transition-all ${
                  directCommandTarget === 'termux'
                    ? "bg-emerald-500 text-slate-950 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
                title="Comandos dirigidos al entorno Termux (móvil) vía WebSocket C++"
              >
                <Smartphone className="w-3 h-3" />
                Termux
              </button>
              <button
                type="button"
                onClick={() => setDirectCommandTarget('host')}
                className={`px-2 py-0.5 rounded-md font-bold flex items-center gap-1 transition-all ${
                  directCommandTarget === 'host'
                    ? "bg-cyan-500 text-slate-950 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
                title="Comandos dirigidos al servidor Host Linux (/api/system/terminal)"
              >
                <Cloud className="w-3 h-3" />
                Host
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 px-4 py-6 space-y-8 overflow-y-auto pb-48 custom-scrollbar">
        <AnimatePresence mode="popLayout">
          {isGreeting ? (
            <motion.div
              key="greeting"
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -20, opacity: 0 }}
              className="space-y-8 py-8"
            >
              <div className="text-center space-y-4">
                <motion.div
                  initial={{ scale: 0.8 }}
                  animate={{ scale: 1 }}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500/10 border border-emerald-500/20 rounded-full mb-2"
                >
                  <Sparkles className="w-4 h-4 text-emerald-400 animate-pulse" />
                  <span className="text-xs font-black text-emerald-400 uppercase tracking-widest">
                    Cognitive Engine • Terminal Integrada
                  </span>
                </motion.div>
                <h1 className="text-4xl md:text-6xl font-black text-slate-100 tracking-tighter">
                  Terminal de Chat & <span className="text-emerald-500">Comandos Root</span>
                </h1>
                <p className="text-slate-400 font-medium text-xs max-w-xl mx-auto leading-relaxed">
                  Interpreta consultas o ejecuta comandos directos en el sistema operativo y Termux. Cada acción técnica incluye un botón de validación de ejecución para control soberano.
                </p>
              </div>

              {/* Sistema Visual de Grafos en la Pantalla Inicial */}
              <div className="max-w-4xl mx-auto space-y-2">
                <div className="flex items-center justify-between px-3 py-2 bg-slate-900/80 rounded-xl border border-slate-800 backdrop-blur-md">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-emerald-400 animate-pulse" />
                    <span className="text-xs font-bold text-slate-200 uppercase tracking-wider font-mono">
                      Red Visual de Memoria Cognitiva & Merkle DAG
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30 font-mono">
                      {homeGraphNodes.length} Nodos Activos
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsGraphVisible(!isGraphVisible)}
                    className="text-xs font-mono px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all flex items-center gap-1 border border-slate-700"
                  >
                    {isGraphVisible ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    <span>{isGraphVisible ? "Ocultar Grafo" : "Ver Grafo"}</span>
                  </button>
                </div>

                {isGraphVisible && homeGraphNodes.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="rounded-2xl overflow-hidden border border-slate-800 shadow-2xl"
                  >
                    <InteractiveDagGraphVisualizer
                      nodes={homeGraphNodes}
                      title="Grafo Visual Cognitivo de Inicialización"
                      subtitle="Topología Merkle DAG: Cuaterniones, Matriz FSS, SNN y Kernel C++"
                      height="380px"
                      onNodeSelect={(node) => {
                        const conceptName = node.prompt || node.label || node.id;
                        setInput(`Explícame el rol y conexiones del nodo cognitivo: ${conceptName}`);
                      }}
                    />
                  </motion.div>
                )}
              </div>

              {/* Quick Command Suggestions */}
              {isRootMode && (
                <div className="max-w-2xl mx-auto">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                    <Terminal className="w-3 h-3 text-emerald-400" />
                    <span>Acciones Rápidas de Terminal</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {quickTerminalCommands.map((item, qIdx) => (
                      <button
                        key={qIdx}
                        type="button"
                        onClick={() => {
                          setInput(`$ ${item.cmd}`);
                          setDirectCommandTarget(item.target === 'auto' ? 'termux' : item.target);
                        }}
                        className="flex items-center justify-between p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 hover:border-emerald-500/40 hover:bg-slate-800/50 transition-all text-left group"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-200 group-hover:text-emerald-400 transition-colors">
                            {item.label}
                          </div>
                          <div className="text-[11px] font-mono text-emerald-400/80 mt-0.5">
                            $ {item.cmd}
                          </div>
                        </div>
                        <span className="text-[9px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 group-hover:bg-emerald-500 group-hover:text-slate-950 font-bold transition-all">
                          Cargar
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          ) : (
            <div className="space-y-8">
              {allMessages.map((msg, idx) => {
                const isUserCommand = msg.query?.trim().startsWith("$");
                const commandBlocks = extractCommandBlocks(msg.response);
                const isDirectTerminalRes = msg.solution_path === "ROOT_COMMAND_EXECUTION";

                return (
                  <motion.div
                    key={msg.cid || msg.sha256 || `msg-${idx}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4"
                  >
                    {/* User Message */}
                    <div className="flex justify-end items-start gap-4">
                      <div className={`border px-5 py-3 rounded-2xl max-w-[85%] text-sm leading-relaxed shadow-sm ${
                        isUserCommand
                          ? "bg-slate-950 border-rose-500/40 text-rose-200 font-mono text-xs"
                          : "bg-slate-800/50 border-slate-700/50 text-slate-200"
                      }`}>
                        {isUserCommand && (
                          <div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-wider text-rose-400 mb-1">
                            <Terminal className="w-3 h-3" />
                            <span>Comando Root Solicitado</span>
                          </div>
                        )}
                        {cleanUserQuery(msg.query)}
                      </div>
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border ${
                        isUserCommand 
                          ? "bg-rose-500/10 border-rose-500/30 text-rose-400" 
                          : "bg-slate-800 border-slate-700 text-slate-400"
                      }`}>
                        <User className="w-4 h-4" />
                      </div>
                    </div>

                    {/* Bot / System Message */}
                    <div className="flex justify-start items-start gap-4">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border ${
                        isDirectTerminalRes
                          ? "bg-rose-500/10 border-rose-500/30 text-rose-400"
                          : "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                      }`}>
                        {isDirectTerminalRes ? <Terminal className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                      </div>

                      <div className="space-y-4 max-w-[90%] w-full">
                        {/* Multi-Provider Selector Tabs (when multiple paths were computed) */}
                        {msg.multi_responses && msg.multi_responses.length > 1 && (
                          <div className="flex flex-wrap items-center justify-between gap-2 p-1.5 bg-slate-900/90 border border-slate-800 rounded-xl mb-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[10px] font-bold text-slate-400 px-2 uppercase tracking-wider flex items-center gap-1">
                                <Layers className="w-3 h-3 text-cyan-400" />
                                Motores ({msg.multi_responses.length}):
                              </span>
                              {msg.multi_responses.map((sub, sIdx) => {
                                const currentIdx = selectedSubTab[msg.cid || `msg-${idx}`] ?? 0;
                                const isSelected = currentIdx === sIdx;
                                return (
                                  <button
                                    key={sIdx}
                                    type="button"
                                    onClick={() => setSelectedSubTab(prev => ({ ...prev, [msg.cid || `msg-${idx}`]: sIdx }))}
                                    className={`text-xs px-2.5 py-1 rounded-lg transition-all font-mono flex items-center gap-1.5 ${
                                      isSelected
                                        ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold shadow-sm"
                                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent"
                                    }`}
                                  >
                                    <span>{sub.label}</span>
                                    <span className="text-[10px] opacity-70">({sub.processing_time_ms}ms)</span>
                                  </button>
                                );
                              })}
                            </div>

                            {onAddCustomResponse && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (msg.multi_responses) {
                                    const blended = blendMultipleInferences(msg.query, msg.multi_responses, msg.active_grade);
                                    onAddCustomResponse(blended);
                                  }
                                }}
                                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 text-xs transition-all font-medium ml-auto shadow-sm"
                                title="Fusión Maestra: sintetizar y fusionar todas las respuestas en una sola"
                              >
                                <Shuffle className="w-3 h-3 text-amber-400" />
                                <span>Fusión Maestra</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* Blended Response Badge */}
                        {msg.is_blended_response && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold mb-2">
                            <Shuffle className="w-3.5 h-3.5 animate-pulse text-amber-400" />
                            <span>Fusión Maestra Sintetizada</span>
                            {msg.tags && msg.tags.length > 0 && (
                              <span className="text-[10px] text-amber-400/70 font-mono">
                                ({msg.tags.slice(0, 3).join(", ")})
                              </span>
                            )}
                          </div>
                        )}

                        {/* Text / Markdown Content */}
                        {(() => {
                          const activeSub = (msg.multi_responses && msg.multi_responses.length > 0)
                            ? msg.multi_responses[selectedSubTab[msg.cid || `msg-${idx}`] ?? 0]
                            : null;
                          const rawText = activeSub ? activeSub.response : msg.response;
                          return (
                            <div className={`text-sm leading-relaxed whitespace-pre-wrap ${msg.error ? "text-rose-400 font-medium" : "text-slate-200"}`}>
                              {msg.error 
                                ? `[ERROR_INFRAESTRUCTURA]: ${msg.error}` 
                                : (isNaturalResponseMode ? formatNaturalResponse(rawText) : rawText)}
                            </div>
                          );
                        })()}

                        {/* Interactive Command Execution Cards (Human-in-the-loop Validation) */}
                        {commandBlocks.length > 0 && !isDirectTerminalRes && (
                          <div className="space-y-3 pt-2">
                            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-emerald-400">
                              <Terminal className="w-3.5 h-3.5" />
                              <span>Comandos Sugeridos para Ejecución ({commandBlocks.length})</span>
                              <span className="text-slate-500 font-normal lowercase">• requiere pulsar para validar</span>
                            </div>

                            {commandBlocks.map((cmd) => (
                              <InteractiveCommandCard
                                key={cmd.id}
                                initialCommand={cmd.command}
                                defaultTarget={cmd.suggestedTarget}
                                isRootMode={isRootMode}
                                onExecuted={(res) => {
                                  console.log("[ChatView] Comando ejecutado con éxito:", res);
                                }}
                              />
                            ))}
                          </div>
                        )}

                        {/* Retry Button for Errors */}
                        {(msg.error || !msg.success) && (
                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={() => handleRetry(idx)}
                              className="flex items-center gap-2 px-4 py-2 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-[10px] font-black uppercase tracking-widest hover:bg-rose-500/20 transition-all"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reintentar Operación
                            </button>
                          </div>
                        )}

                        {/* Sources Section */}
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="pt-4 border-t border-slate-800/50 space-y-2">
                            <div className="flex items-center gap-2 text-[10px] font-black text-slate-500 uppercase tracking-widest">
                              <LinkIcon className="w-3 h-3" />
                              Fuentes Verificadas
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {msg.sources.map((source, sIdx) => (
                                <a
                                  key={sIdx}
                                  href={source.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-2 px-3 py-1.5 bg-slate-900/50 border border-slate-800 rounded-xl hover:border-sky-500/30 transition-all group"
                                >
                                  <Globe className="w-3 h-3 text-sky-400" />
                                  <span className="text-[10px] text-slate-400 group-hover:text-slate-200 truncate max-w-[150px]">
                                    {source.title}
                                  </span>
                                  <ExternalLink className="w-2 h-2 text-slate-600 group-hover:text-sky-400" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}

              {loading && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex justify-start items-start gap-4"
                >
                  <div className="w-8 h-8 rounded-full bg-emerald-500/10 flex items-center justify-center shrink-0 border border-emerald-500/20">
                    <Bot className="w-4 h-4 text-emerald-400 animate-pulse" />
                  </div>
                  <div className="flex items-center gap-2 text-slate-500 text-xs italic">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    Interpretando realidad y preparando respuestas...
                  </div>
                </motion.div>
              )}
            </div>
          )}
        </AnimatePresence>
        <div ref={messagesEndRef} />
      </div>

      {/* Human-in-the-loop Direct Command Confirmation Modal */}
      {pendingConfirmCommand && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2 text-emerald-400">
                <ShieldCheck className="w-5 h-5" />
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-100">
                  Validación de Ejecución en Terminal
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[10px] font-black uppercase">
                Root Host
              </span>
            </div>

            <p className="text-xs text-slate-300">
              Estás a punto de ejecutar un comando de sistema en tiempo real. Confirma el destino y presiona el botón de validación para proceder:
            </p>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-xs text-emerald-300 overflow-x-auto">
              <span className="text-slate-500 select-none">$ </span>
              {pendingConfirmCommand.replace(/^\$\s*/, '')}
            </div>

            {/* Target choice */}
            <div className="flex items-center justify-between bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
              <span className="text-xs text-slate-400 font-medium">Entorno de destino:</span>
              <div className="inline-flex rounded-lg bg-slate-900 p-0.5 border border-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setDirectCommandTarget('termux')}
                  className={`px-3 py-1 rounded-md font-bold flex items-center gap-1.5 transition-all ${
                    directCommandTarget === 'termux'
                      ? "bg-emerald-500 text-slate-950 shadow-sm"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Termux Local
                </button>
                <button
                  type="button"
                  onClick={() => setDirectCommandTarget('host')}
                  className={`px-3 py-1 rounded-md font-bold flex items-center gap-1.5 transition-all ${
                    directCommandTarget === 'host'
                      ? "bg-cyan-500 text-slate-950 shadow-sm"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Cloud className="w-3.5 h-3.5" />
                  Servidor Host
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPendingConfirmCommand(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleDirectCommandExecution(pendingConfirmCommand)}
                disabled={isExecutingDirectCommand}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-wider transition-all shadow-lg hover:shadow-emerald-500/20 active:scale-95"
              >
                {isExecutingDirectCommand ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Ejecutando...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>Validar y Ejecutar</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Floating Input Area */}
      <div className="absolute bottom-4 left-4 right-4 bg-gradient-to-t from-slate-950 via-slate-950 to-transparent pt-8 pb-2">
        <div className="relative group max-w-3xl mx-auto">
          <form 
            onSubmit={handleSubmit}
            className={`backdrop-blur-2xl border rounded-[2rem] p-4 shadow-2xl transition-all ${
              isCommandInput
                ? "bg-slate-950/95 border-emerald-500/50 shadow-emerald-950/30"
                : "bg-slate-900/85 border-slate-800 focus-within:border-emerald-500/50"
            }`}
          >
            <div className="flex items-center gap-3">
              {isCommandInput && (
                <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                  <Terminal className="w-4 h-4" />
                </div>
              )}
              <div className="flex-1">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    isCommandInput 
                      ? "Introduce comando bash (ej. pkg install, ollama list, ps aux)..."
                      : "Escribe una instrucción o introduce '$ comando' para ejecutar en terminal..."
                  }
                  className={`w-full bg-transparent border-none focus:ring-0 placeholder:text-slate-600 resize-none h-10 py-2 custom-scrollbar text-sm ${
                    isCommandInput ? "font-mono text-emerald-300" : "text-slate-200"
                  }`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit(e);
                    }
                  }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between mt-3 pt-3 border-t border-slate-800/50 gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="p-2 hover:bg-slate-800 rounded-full text-slate-500 hover:text-slate-300 transition-all cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <input type="file" multiple className="hidden" onChange={(e) => e.target.files && onFileUpload(e.target.files)} />
                </label>

                {/* Root Mode Toggle Button */}
                <button
                  type="button"
                  onClick={toggleRootMode}
                  className={`p-1.5 px-2.5 rounded-xl border transition-all flex items-center gap-1.5 text-[9px] font-black uppercase tracking-tighter ${
                    isRootMode
                      ? "border-rose-500/40 bg-rose-950/50 text-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.2)]"
                      : "border-slate-800 bg-slate-900/60 text-slate-500 hover:text-slate-300"
                  }`}
                  title={isRootMode ? "Modo Root Activo (comandos e intervenciones autorizadas)" : "Activar Modo Root para permitir comandos en chat"}
                >
                  <ShieldAlert className={`w-3.5 h-3.5 ${isRootMode ? "text-rose-400 animate-pulse" : ""}`} />
                  <span>Modo Root: {isRootMode ? "ON" : "OFF"}</span>
                </button>

                {/* Terminal / Chat Mode Switcher */}
                {isRootMode && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = inputMode === 'chat' ? 'terminal' : 'chat';
                      setInputMode(nextMode);
                      if (nextMode === 'terminal' && !input.startsWith("$")) {
                        setInput(prev => prev ? `$ ${prev}` : "$ ");
                      } else if (nextMode === 'chat' && input.startsWith("$")) {
                        setInput(prev => prev.replace(/^\$\s*/, ''));
                      }
                    }}
                    className={`p-1.5 px-2.5 rounded-xl border transition-all flex items-center gap-1 text-[9px] font-black uppercase tracking-tighter ${
                      isCommandInput
                        ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-300"
                        : "border-slate-800 bg-slate-900/60 text-slate-500 hover:text-slate-300"
                    }`}
                    title="Alternar entre modo Inferencia y modo Terminal Bash"
                  >
                    <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{isCommandInput ? "Terminal ($)" : "Modo Terminal"}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onStartChat("/what-see")}
                  title="Capturar pantalla y preguntar: ¿Qué ves? (/what-see)"
                  className="p-1.5 px-2.5 rounded-xl border border-cyan-500/30 bg-cyan-950/40 text-cyan-300 hover:bg-cyan-900/50 transition-all flex items-center gap-1.5 text-[9px] font-black uppercase tracking-tighter"
                >
                  <Eye className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                  <span>¿Qué Ves?</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsAdvancedSearch(!isAdvancedSearch)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition-all ${
                    isAdvancedSearch 
                      ? "bg-sky-500/20 border-sky-500/50 text-sky-400" 
                      : "bg-slate-800/50 border-slate-700 text-slate-500"
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span className="text-[9px] font-black uppercase tracking-tighter">Búsqueda Web</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsNaturalResponseMode(!isNaturalResponseMode)}
                  title={isNaturalResponseMode ? "Respuesta Natural activa: sin etiquetas ni metadatos" : "Mostrar respuesta con trazas y metadatos completos"}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition-all ${
                    isNaturalResponseMode 
                      ? "bg-amber-500/20 border-amber-500/50 text-amber-300 font-bold" 
                      : "bg-slate-800/50 border-slate-700 text-slate-500"
                  }`}
                >
                  <Sparkles className={`w-3.5 h-3.5 ${isNaturalResponseMode ? "text-amber-300 animate-pulse" : ""}`} />
                  <span className="text-[9px] font-black uppercase tracking-tighter">Resp. Natural: {isNaturalResponseMode ? "ON" : "OFF"}</span>
                </button>
              </div>

              {/* Submit / Execute Button with Human-In-The-Loop Validation */}
              <button
                type="submit"
                disabled={!input.trim() || loading || isExecutingDirectCommand}
                className={`font-black px-5 py-2 rounded-full flex items-center gap-2 transition-all shadow-md active:scale-95 disabled:opacity-30 disabled:pointer-events-none ${
                  isCommandInput
                    ? "bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20"
                    : "bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.2)]"
                }`}
                title={isCommandInput ? "Pulsar para validar y ejecutar comando en terminal" : "Interpretar consulta cognitiva"}
              >
                {isExecutingDirectCommand || loading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : isCommandInput ? (
                  <Play className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span className="text-xs">
                  {isExecutingDirectCommand ? "Ejecutando..." : isCommandInput ? "Validar y Ejecutar" : "Interpretar"}
                </span>
              </button>
            </div>
          </form>
          
          <div className="absolute -inset-1 bg-emerald-500/5 rounded-[2.1rem] blur-xl -z-10 group-focus-within:bg-emerald-500/10 transition-all" />
        </div>
      </div>
    </div>
  );
};
