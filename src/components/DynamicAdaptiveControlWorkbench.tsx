// components/DynamicAdaptiveControlWorkbench.tsx
import React, { useState, useEffect } from "react";
import { 
  rosScriptEngine, 
  RosNode, 
  ScriptExecutionLog, 
  AdaptiveControlState, 
  PRELOADED_ROS_TEMPLATES 
} from "../engine/rosScriptEngine";
import { virtualHandAgent } from "../engine/virtualHandAgent";
import { cognitiveGUIAgent, AgentExecutionRecord } from "../engine/cognitiveGUIAgent";
import { visionGroundingEngine } from "../engine/visionGroundingEngine";
import { 
  Terminal, 
  Play, 
  Square, 
  Cpu, 
  Code2, 
  Radio, 
  Layers, 
  Activity, 
  Sparkles, 
  MousePointer2, 
  CheckCircle2, 
  AlertCircle, 
  Download, 
  Send, 
  Zap, 
  Box, 
  Copy, 
  RefreshCw,
  Eye,
  Target,
  Bot,
  Power
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { LocalEngineDebugger } from "./LocalEngineDebugger";

export const DynamicAdaptiveControlWorkbench: React.FC = () => {
  const [nodes, setNodes] = useState<RosNode[]>(rosScriptEngine.getNodes());
  const [logs, setLogs] = useState<ScriptExecutionLog[]>(rosScriptEngine.getLogs());
  const [state, setState] = useState<AdaptiveControlState>(rosScriptEngine.getState());
  const [selectedTemplate, setSelectedTemplate] = useState<string>("ros2_vision_node");
  const [publishTopicInput, setPublishTopicInput] = useState<string>("/agi/telemetry");
  const [publishPayloadInput, setPublishPayloadInput] = useState<string>('{"command": "NAVIGATE", "target": [10.5, 20.2]}');
  const [copied, setCopied] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);

  // Closed Loop Visio-Motor GUI Agent State
  const [guiPromptInput, setGuiPromptInput] = useState<string>("hacer click en el botón de la terminal");
  const [agentHistory, setAgentHistory] = useState<AgentExecutionRecord[]>(cognitiveGUIAgent.getHistory());
  const [isAgentRunning, setIsAgentRunning] = useState<boolean>(cognitiveGUIAgent.getIsRunning());

  useEffect(() => {
    const unsubscribeRos = rosScriptEngine.subscribe((updatedNodes, updatedLogs, updatedState) => {
      setNodes([...updatedNodes]);
      setLogs([...updatedLogs]);
      setState({ ...updatedState });
    });

    const unsubscribeGui = cognitiveGUIAgent.subscribe((records, isRunning) => {
      setAgentHistory([...records]);
      setIsAgentRunning(isRunning);
    });

    return () => {
      unsubscribeRos();
      unsubscribeGui();
    };
  }, []);

  const showNotify = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3500);
  };

  const handleRunAutonomousGuiLoop = async () => {
    if (!guiPromptInput.trim()) return;
    showNotify(`👁️ Iniciando Bucle Visio-Motor para: "${guiPromptInput}"`);
    const record = await cognitiveGUIAgent.executeAutonomousInteraction(guiPromptInput.trim());
    if (record.success) {
      showNotify(`✅ Intervención GUI Visio-Motora completada (${record.latencyMs}ms)`);
    } else {
      showNotify(`⚠️ Bucle completado con advertencias (${record.latencyMs}ms)`);
    }
  };

  const handleSelectTemplate = (key: string) => {
    setSelectedTemplate(key);
    rosScriptEngine.selectTemplate(key);
    showNotify(`Plantilla ROS cargada: ${PRELOADED_ROS_TEMPLATES[key]?.title}`);
  };

  const handleExecuteScript = async () => {
    const targetNodeName = PRELOADED_ROS_TEMPLATES[selectedTemplate]?.title.toLowerCase().includes("visión") 
      ? "agi_vision_node" 
      : `agi_node_${Math.floor(Math.random() * 800 + 100)}`;
    
    // Animate virtual hand to execute button if available
    await virtualHandAgent.moveToAndClickTarget("run_script_btn");
    const ok = await rosScriptEngine.executeCurrentScript(targetNodeName);
    if (ok) {
      showNotify(`🚀 Script / Nodo ROS 2 '${targetNodeName}' ejecutado con éxito`);
    }
  };

  const handleStopNode = (nodeId: string, nodeName: string) => {
    rosScriptEngine.stopNode(nodeId);
    showNotify(`🛑 Nodo '${nodeName}' detenido`);
  };

  const handlePublishSyntheticMsg = () => {
    try {
      const parsed = JSON.parse(publishPayloadInput);
      rosScriptEngine.publishSyntheticTopicMessage(publishTopicInput, parsed);
      showNotify(`📡 Mensaje publicado en topic '${publishTopicInput}'`);
    } catch (e) {
      rosScriptEngine.publishSyntheticTopicMessage(publishTopicInput, publishPayloadInput);
      showNotify(`📡 Mensaje texto publicado en topic '${publishTopicInput}'`);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(state.activeScriptCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div 
      data-hand-target="ros_workbench"
      className="p-5 rounded-3xl bg-slate-950/95 border border-cyan-500/30 shadow-[0_0_50px_rgba(6,182,212,0.15)] flex flex-col gap-6 relative overflow-hidden backdrop-blur-xl"
    >
      {/* Background Cyber Effect */}
      <div className="absolute -right-20 -top-20 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -left-20 -bottom-20 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* HEADER SECTION: Dynamic Context Title & Mode Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500/30 via-teal-500/20 to-emerald-500/30 border border-cyan-400/50 flex items-center justify-center text-cyan-300 shadow-[0_0_20px_rgba(6,182,212,0.3)]">
            <Box className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black text-slate-100 uppercase tracking-wide">
                CONTROL VISUAL ADAPTATIVO & WORKBENCH ROS 2
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                ACOPLAMIENTO IA ACTIVO
              </span>
            </div>
            <p className="text-xs text-slate-400 font-sans mt-0.5">
              {state.activeContextTitle} — Entorno de interpretación de mandos, ejecución de scripts C++/Python y demonio middleware ROS.
            </p>
          </div>
        </div>

        {/* Mode Selector Buttons & Master ROS 2 Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {/* BOTÓN DE ACTIVACIÓN O PARADA DEL SISTEMA ROS 2 */}
          <button
            id="btn-ros2-master-power"
            onClick={() => rosScriptEngine.toggleSystemRunning()}
            className={`px-4 py-2 rounded-2xl font-black text-xs font-mono transition-all flex items-center gap-2 cursor-pointer shadow-lg ${
              state.systemRunning
                ? "bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/50 shadow-rose-950/50"
                : "bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/50 shadow-emerald-950/50"
            }`}
            title={state.systemRunning ? "Detener todos los nodos y middleware ROS 2" : "Activar e iniciar el sistema ROS 2"}
          >
            <Power className={`w-4 h-4 ${state.systemRunning ? "text-rose-400" : "text-emerald-400"}`} />
            <span>{state.systemRunning ? "🛑 DETENER ROS 2" : "⚡ ACTIVAR ROS 2"}</span>
          </button>

          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-900 border border-slate-800">
            <button
              data-hand-target="mode_ros_btn"
              onClick={() => rosScriptEngine.parseAndCouplePrompt("ros node terminal")}
              className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 ${
                state.activeMode === "ros_terminal"
                  ? "bg-cyan-500 text-slate-950 shadow-[0_0_15px_rgba(6,182,212,0.4)]"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Terminal ROS 2</span>
            </button>

            <button
              data-hand-target="mode_script_btn"
              onClick={() => rosScriptEngine.parseAndCouplePrompt("script python c++ runner")}
              className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 ${
                state.activeMode === "script_runner"
                  ? "bg-emerald-500 text-slate-950 shadow-[0_0_15px_rgba(16,185,129,0.4)]"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Ejecutor Scripts</span>
            </button>
          </div>
        </div>
      </div>

      {/* QUICK PRELOADED ROS / SYSTEM TEMPLATES BAR */}
      <div className="flex flex-col gap-2">
        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          Mandos Precargados ROS 2 & Automatización Disponible:
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {Object.entries(PRELOADED_ROS_TEMPLATES).map(([key, tpl]) => {
            const isSelected = selectedTemplate === key;
            return (
              <button
                key={key}
                data-hand-target={`template_${key}`}
                onClick={() => handleSelectTemplate(key)}
                className={`p-3 rounded-2xl border text-left flex flex-col justify-between gap-2 transition-all ${
                  isSelected
                    ? "bg-gradient-to-br from-cyan-950/80 to-slate-900 border-cyan-400/60 shadow-[0_0_20px_rgba(6,182,212,0.25)] scale-[1.02]"
                    : "bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase ${
                    tpl.lang === "python" ? "bg-amber-500/20 text-amber-300 border border-amber-500/30" :
                    tpl.lang === "cpp" ? "bg-sky-500/20 text-sky-300 border border-sky-500/30" :
                    "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                  }`}>
                    {tpl.lang}
                  </span>
                  {isSelected && <CheckCircle2 className="w-4 h-4 text-cyan-400 animate-bounce" />}
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-200 line-clamp-1">{tpl.title}</h4>
                  <p className="text-[10px] text-slate-400 line-clamp-2 mt-0.5">{tpl.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* MAIN TWO-COLUMN WORKBENCH GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

        {/* LEFT COLUMN: ACTIVE SCRIPT CODE EDITOR & EXECUTION TRIGGER (7 Cols) */}
        <div className="lg:col-span-7 flex flex-col gap-3 p-4 rounded-2xl bg-slate-900/80 border border-slate-800">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Code2 className="w-4 h-4 text-cyan-400" />
              <span className="text-xs font-bold text-slate-200">
                Editor / Script ROS 2 en ejecución [{state.activeLanguage.toUpperCase()}]
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleCopyCode}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold flex items-center gap-1 transition-all"
              >
                <Copy className="w-3 h-3" />
                <span>{copied ? "Copiado" : "Copiar"}</span>
              </button>
            </div>
          </div>

          {/* Editable Script Code Area */}
          <div className="relative">
            <textarea
              value={state.activeScriptCode}
              onChange={(e) => rosScriptEngine.updateActiveScript(e.target.value, state.activeLanguage)}
              className="w-full h-64 p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-emerald-400 font-mono text-xs leading-relaxed focus:outline-none focus:border-cyan-500/50 resize-none selection:bg-cyan-900/60"
              spellCheck={false}
            />
          </div>

          {/* Primary Action Row: Run, Launch, Virtual Hand Integration */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2">
              <button
                data-hand-target="run_script_btn"
                onClick={handleExecuteScript}
                disabled={state.isExecuting}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-slate-950 font-black text-xs flex items-center gap-2 shadow-[0_0_20px_rgba(16,185,129,0.3)] transition-all hover:scale-105 active:scale-95 disabled:opacity-50"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{state.isExecuting ? "COMPILANDO / INICIANDO..." : "COMPILAR Y EJECUTAR EN ROS 2"}</span>
              </button>

              <button
                data-hand-target="launch_terminal_btn"
                onClick={() => {
                  virtualHandAgent.moveToAndClickTarget("launch_terminal_btn");
                  rosScriptEngine.addLog("system", "Terminal_ROS", "💻 Terminal de ROS 2 instanciada en entorno dinámico AGI.");
                  showNotify("💻 Terminal de ROS 2 abierta");
                }}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-1.5 transition-all"
              >
                <Terminal className="w-4 h-4 text-cyan-400" />
                <span>Abrir Terminal ROS</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
              <MousePointer2 className="w-3.5 h-3.5 text-cyan-400 animate-bounce" />
              <span>Puntero de Mano Virtual acoplado</span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: ACTIVE ROS NODES MONITOR & TOPIC PUBLISHER (5 Cols) */}
        <div className="lg:col-span-5 flex flex-col gap-4">

          {/* Active Nodes Card */}
          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold text-slate-200">
                  Nodos ROS 2 Activos en Middleware ({nodes.length})
                </span>
              </div>
              <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-mono text-[9px] font-bold">
                Domain ID: 0
              </span>
            </div>

            <div className="flex flex-col gap-2 max-h-48 overflow-y-auto">
              {nodes.map((node) => (
                <div 
                  key={node.id} 
                  className={`p-3 rounded-xl border flex flex-col gap-1.5 transition-all ${
                    node.status === "running"
                      ? "bg-slate-950/80 border-emerald-500/30"
                      : "bg-slate-950/40 border-slate-800 opacity-60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${node.status === "running" ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`} />
                      <span className="text-xs font-bold text-slate-200 font-mono">/{node.name}</span>
                    </div>

                    {node.status === "running" ? (
                      <button
                        onClick={() => handleStopNode(node.id, node.name)}
                        className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-[9px] font-bold flex items-center gap-1 transition-all"
                      >
                        <Square className="w-2.5 h-2.5 fill-current" />
                        <span>Detener</span>
                      </button>
                    ) : (
                      <span className="text-[9px] text-slate-500 font-mono uppercase">Detenido</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                    <span>Topic: {node.topicsPublished[0] || "ninguno"}</span>
                    <span>CPU: {node.cpuUsage}% | Msg: {node.messageCount}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Synthetic Topic Publisher Widget */}
          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col gap-2.5">
            <span className="text-xs font-bold text-slate-200 flex items-center gap-2">
              <Radio className="w-3.5 h-3.5 text-cyan-400" />
              Publicador de Mensajes ROS en Tiempo Real:
            </span>

            <div className="flex flex-col gap-2">
              <input
                type="text"
                value={publishTopicInput}
                onChange={(e) => setPublishTopicInput(e.target.value)}
                placeholder="Topic: /agi/telemetry"
                className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 text-xs font-mono focus:outline-none focus:border-cyan-500/50"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={publishPayloadInput}
                  onChange={(e) => setPublishPayloadInput(e.target.value)}
                  placeholder='Payload JSON: {"key": "val"}'
                  className="flex-1 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 text-xs font-mono focus:outline-none focus:border-cyan-500/50"
                />
                <button
                  onClick={handlePublishSyntheticMsg}
                  className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold text-xs flex items-center gap-1 transition-all"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Publicar</span>
                </button>
              </div>
            </div>
          </div>

          {/* Autonomous Visio-Motor GUI Driver Card */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-900/90 to-cyan-950/40 border border-cyan-500/30 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-cyan-400 animate-pulse" />
                <span className="text-xs font-bold text-slate-100 uppercase tracking-wide">
                  Bucle Visio-Motor Autónomo (Perceive ➔ Plan ➔ Act ➔ Verify)
                </span>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-mono font-bold">
                Closed-Loop STDP
              </span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={guiPromptInput}
                onChange={(e) => setGuiPromptInput(e.target.value)}
                placeholder="Ej. hacer click en el botón de la terminal"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 text-xs font-sans focus:outline-none focus:border-cyan-500"
              />
              <button
                onClick={handleRunAutonomousGuiLoop}
                disabled={isAgentRunning}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 hover:from-cyan-400 hover:to-teal-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-[0_0_15px_rgba(6,182,212,0.3)] transition-all disabled:opacity-50"
              >
                <Target className="w-3.5 h-3.5 fill-current" />
                <span>{isAgentRunning ? "EJECUTANDO..." : "INTERVENIR GUI"}</span>
              </button>
            </div>

            {agentHistory.length > 0 && (
              <div className="mt-1 flex flex-col gap-1 text-[10px] font-mono text-slate-300 bg-slate-950/80 p-2.5 rounded-xl border border-slate-800 max-h-24 overflow-y-auto">
                <span className="text-[9px] text-cyan-400 font-bold uppercase">Últimas Intervenciones Autónomas:</span>
                {agentHistory.slice(0, 3).map((rec) => (
                  <div key={rec.id} className="flex items-center justify-between border-b border-slate-900 pb-1">
                    <span className="text-slate-400">"{rec.goalPrompt}"</span>
                    <span className={rec.success ? "text-emerald-400 font-bold" : "text-amber-400"}>
                      {rec.success ? `✅ (${rec.latencyMs}ms)` : `⚠️ (${rec.latencyMs}ms)`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

      </div>

      {/* BOTTOM SECTION: REAL-TIME CONSOLE & LOG STREAMS */}
      <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-col gap-2.5">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-bold text-slate-200">
              Consola Unificada ROS 2 / Stdout / Stderr / System Logs
            </span>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            {logs.length} registros capturados
          </span>
        </div>

        <div className="max-h-36 overflow-y-auto p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col gap-1.5 font-mono text-[11px]">
          {logs.map((log) => (
            <div key={log.id} className="flex items-start justify-between gap-3 border-b border-slate-900/60 pb-1">
              <div className="flex items-start gap-2 overflow-hidden">
                <span className="text-slate-500 text-[10px] whitespace-nowrap">{log.timestamp}</span>
                <span className={`px-1.5 py-0.2 rounded text-[9px] uppercase font-bold ${
                  log.stream === "rosout" ? "bg-cyan-950 text-cyan-300 border border-cyan-500/30" :
                  log.stream === "stderr" ? "bg-rose-950 text-rose-300 border border-rose-500/30" :
                  log.stream === "stdout" ? "bg-emerald-950 text-emerald-300 border border-emerald-500/30" :
                  "bg-purple-950 text-purple-300 border border-purple-500/30"
                }`}>
                  {log.stream}
                </span>
                <span className="text-slate-400 font-bold">[{log.nodeOrScript}]:</span>
                <span className="text-slate-200 break-all">{log.message}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Embedded C++ LocalEngineDebugger */}
      <LocalEngineDebugger wsUrl="ws://127.0.0.1:8080" />

      {/* Floating Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            className="absolute bottom-4 right-4 px-4 py-2.5 rounded-xl bg-cyan-950 border border-cyan-500/50 text-cyan-200 font-bold text-xs shadow-2xl flex items-center gap-2 z-50"
          >
            <Zap className="w-4 h-4 text-cyan-400 animate-bounce" />
            <span>{notification}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
