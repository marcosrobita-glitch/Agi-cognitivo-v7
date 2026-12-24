import React, { useState, useEffect, useRef } from "react";
import { 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  Sparkles, 
  Send, 
  Terminal, 
  Zap, 
  Cpu, 
  Minimize2, 
  Maximize2,
  HelpCircle,
  Eye,
  MousePointer2,
  Box,
  Compass,
  CheckCircle2,
  ArrowRight,
  Bot,
  Activity,
  Layers,
  X,
  Square,
  Play
} from "lucide-react";
import { speakText, stopSpeech } from "../utils/textToSpeech";
import { motion, AnimatePresence } from "motion/react";
import { useFirebase } from "../contexts/FirebaseContext";
import { virtualHandAgent } from "../engine/virtualHandAgent";
import { cognitiveGUIAgent } from "../engine/cognitiveGUIAgent";
import { visionSystem } from "../engine/visionSystem";

interface FloatingVoiceMicProps {
  onTranscript: (text: string) => void;
  onAutoSubmit?: (text: string) => void;
  lastAiResponse?: string;
  activeTab?: string;
  onSelectTab?: (tabKey: string) => void;
}

const TAB_DESCRIPTIONS: Record<string, { title: string; icon: string; commands: string[] }> = {
  presentation: {
    title: "Presentación Sovereign Architect (NotebookLM Deep Dive)",
    icon: "Sparkles",
    commands: ["Abre la presentación", "Ver presentación", "Presentación del sistema", "Qué es sovereign architect", "Iniciar tour guiado"]
  },
  terminal: {
    title: "Terminal & Chat AGI",
    icon: "Brain",
    commands: ["Abre la visión", "Abre la terminal de ROS", "Pregunta a la IA", "Haz click en el botón de enviar"]
  },
  vision: {
    title: "Visión AGI Realtime",
    icon: "Eye",
    commands: ["Analiza la pantalla", "¿Qué ves en pantalla?", "Inicia visión", "Detén visión"]
  },
  ros_workbench: {
    title: "ROS 2 & Mandos Adaptativos",
    icon: "Box",
    commands: ["Compilar script ROS", "Ejecutar nodo agi", "Publicar mensaje ROS", "Abrir terminal ROS"]
  },
  debugger: {
    title: "Debugger C++ Termux",
    icon: "Terminal",
    commands: ["Ejecutar binario C++", "Ver logs Termux", "Intervenir terminal C++"]
  },
  infrastructure: {
    title: "Mapa de Infraestructura",
    icon: "Cpu",
    commands: ["Configura la infraestructura", "Acredita arquitecto", "Verificar servidores Cloud"]
  },
  pipeline: {
    title: "Camino Inferencia Control",
    icon: "Sliders",
    commands: ["Cambiar a Gemini 3.6 Flash", "Activar modo local Termux", "Probar inferencia de respuesta"]
  },
  rewrite: {
    title: "Reescritura de Grafo",
    icon: "Workflow",
    commands: ["Reescribir grafo", "Optimizar nodos", "Ver conexiones"]
  },
  ipfs: {
    title: "Persistencia IPFS Sync",
    icon: "Database",
    commands: ["Sincronizar estado IPFS", "Ver hash CID activo", "Forzar respaldo"]
  },
  snn: {
    title: "Red SNN 250 Neuronas",
    icon: "Activity",
    commands: ["Estimular cluster neuronal", "Ver frecuencia de disparo", "Aplicar plasticidad STDP"]
  },
  agicore: {
    title: "AGICORE Cuaterniónico 4D",
    icon: "Zap",
    commands: ["Rotación 4D cuaternión", "Ajustar eje W", "Normalizar vector de entrada"]
  },
  reasoning: {
    title: "Inyección RAG & Razonamiento",
    icon: "Sparkles",
    commands: ["Inyectar contexto RAG", "Consultar Firestore", "Ver historial"]
  },
  grid: {
    title: "Matriz Grid 4D",
    icon: "Layers",
    commands: ["Ver matriz de estados", "Coordenadas espaciales 4D"]
  },
  admin: {
    title: "Administración Host Root",
    icon: "ShieldAlert",
    commands: ["Acreditar arquitecto", "Modo Root", "Inspeccionar sistema"]
  }
};

export const FloatingVoiceMic: React.FC<FloatingVoiceMicProps> = ({
  onTranscript,
  onAutoSubmit,
  lastAiResponse,
  activeTab = "terminal",
  onSelectTab
}) => {
  const { user, config } = useFirebase();
  const [isListening, setIsListening] = useState(false);
  const [transcriptPreview, setTranscriptPreview] = useState("");
  const [speechSupported, setSpeechSupported] = useState(true);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [isWidgetMinimized, setIsWidgetMinimized] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [actionStatusMsg, setActionStatusMsg] = useState<string | null>(null);

  const isListeningRef = useRef(false);
  const recognitionRef = useRef<any>(null);
  const voiceBufferRef = useRef<string>("");

  const onSelectTabRef = useRef(onSelectTab);
  const onTranscriptRef = useRef(onTranscript);
  const onAutoSubmitRef = useRef(onAutoSubmit);
  const activeTabRef = useRef(activeTab);

  useEffect(() => {
    onSelectTabRef.current = onSelectTab;
    onTranscriptRef.current = onTranscript;
    onAutoSubmitRef.current = onAutoSubmit;
    activeTabRef.current = activeTab;
  }, [onSelectTab, onTranscript, onAutoSubmit, activeTab]);

  const activeTabInfo = TAB_DESCRIPTIONS[activeTab] || TAB_DESCRIPTIONS.terminal;

  const showStatusNotify = (msg: string) => {
    setActionStatusMsg(msg);
    setTimeout(() => setActionStatusMsg(null), 4000);
  };

  /**
   * Reconocedor Avanzado de Intenciones del Usuario y Ejecutor Visio-Motor
   */
  const processVoiceCommand = async (rawText: string) => {
    const text = rawText.trim().toLowerCase();
    if (!text) return;

    console.log(`[VoiceMicEngine] 🎙️ Procesando orden e intenciones del usuario: "${text}"`);

    // A. RECONOCIMIENTO DE INTENCIONES DE NAVEGACIÓN DE SOLAPAS Y PANELES
    const selectTab = onSelectTabRef.current;
    if (selectTab) {
      if (
        text.includes("presentación") || 
        text.includes("presentacion") || 
        text.includes("sovereign architect") || 
        text.includes("quantum argentum") || 
        text.includes("presentar") ||
        text.includes("tour") ||
        text.includes("explicación del sistema") ||
        text.includes("notebooklm")
      ) {
        selectTab("presentation");
        speakText("Abriendo la presentación del sistema Cognitive AGI Sovereign Architect Edition.");
        showStatusNotify("🎬 Navegando a: Presentación del Sistema");
        return;
      }

      if (text.includes("visión") || text.includes("vision") || text.includes("cámara") || text.includes("camara")) {
        selectTab("vision");
        speakText("Cambiando a solapa de Visión AGI en tiempo real.");
        showStatusNotify("👁️ Navegando a: Visión AGI Realtime");
        if (text.includes("analiz") || text.includes("observ")) {
          setTimeout(async () => {
            await cognitiveGUIAgent.executeAutonomousInteraction(rawText);
          }, 600);
        }
        return;
      }

      if (text.includes("ros") || text.includes("robot") || text.includes("nodo") || text.includes("workbench")) {
        selectTab("ros_workbench");
        speakText("Abriendo Workbench de ROS 2 y Mandos Adaptativos.");
        showStatusNotify("🤖 Navegando a: ROS 2 Workbench");
        if (text.includes("compil") || text.includes("ejecut") || text.includes("terminal")) {
          setTimeout(async () => {
            if (text.includes("terminal")) {
              await virtualHandAgent.moveToAndClickTarget("launch_terminal_btn");
            } else {
              await virtualHandAgent.moveToAndClickTarget("run_script_btn");
            }
          }, 800);
        }
        return;
      }

      if (text.includes("infraestructura") || text.includes("servidor") || text.includes("arquitecto")) {
        selectTab("infrastructure");
        speakText("Desplegando Mapa de Infraestructura del sistema.");
        showStatusNotify("🗺️ Navegando a: Infraestructura");
        if (text.includes("configur") || text.includes("acredit")) {
          setTimeout(async () => {
            await cognitiveGUIAgent.executeAutonomousInteraction("configurar infraestructura o acreditar arquitecto");
          }, 800);
        }
        return;
      }

      if (text.includes("terminal") || text.includes("chat") || text.includes("pregunta")) {
        selectTab("terminal");
        speakText("Navegando a la Terminal de Chat AGI.");
        showStatusNotify("🧠 Navegando a: Terminal AGI");
        return;
      }

      if (text.includes("inferencia") || text.includes("pipeline") || text.includes("modelo")) {
        selectTab("pipeline");
        speakText("Abriendo control de Camino de Inferencia.");
        showStatusNotify("⚙️ Navegando a: Camino de Inferencia");
        return;
      }

      if (text.includes("debugger") || text.includes("termux") || text.includes("c++")) {
        selectTab("debugger");
        speakText("Abriendo Debugger C++ Termux.");
        showStatusNotify("⚡ Navegando a: Debugger Termux");
        return;
      }

      if (text.includes("reescritura") || text.includes("grafo")) {
        selectTab("rewrite");
        speakText("Abriendo Reescritura de Grafo.");
        showStatusNotify("🔄 Navegando a: Reescritura de Grafo");
        return;
      }

      if (text.includes("ipfs") || text.includes("sincroniz")) {
        selectTab("ipfs");
        speakText("Abriendo Persistencia e Integración IPFS.");
        showStatusNotify("🌐 Navegando a: IPFS Sync");
        return;
      }

      if (text.includes("snn") || text.includes("red neuronal") || text.includes("neurona")) {
        selectTab("snn");
        speakText("Abriendo Red Neuronal SNN de 250 Neuronas LIF.");
        showStatusNotify("🧠 Navegando a: Red SNN");
        return;
      }

      if (text.includes("matriz") || text.includes("grid")) {
        selectTab("grid");
        speakText("Abriendo Matriz Grid Cuaterniónica 4D.");
        showStatusNotify("📊 Navegando a: Matriz Grid 4D");
        return;
      }

      if (text.includes("admin") || text.includes("root")) {
        selectTab("admin");
        speakText("Abriendo Administración Host Root.");
        showStatusNotify("🛡️ Navegando a: Administración Host");
        return;
      }
    }

    // B. RECONOCIMIENTO DE INTENCIONES MOTORAS VISUALES CON MANO VIRTUAL
    if (
      text.includes("haz click") || 
      text.includes("hacer click") || 
      text.includes("clic en") || 
      text.includes("presiona") ||
      text.includes("interven") ||
      text.includes("configurar") ||
      text.includes("acreditar")
    ) {
      speakText("Iniciando ratón virtual para intervención visio-motora autónoma.");
      showStatusNotify(`🖱️ Ratón Virtual desplazándose para: "${rawText}"`);
      const record = await cognitiveGUIAgent.executeAutonomousInteraction(rawText);
      if (record.success) {
        speakText(`Acción visio-motora ejecutada en ${record.latencyMs} milisegundos.`);
      }
      return;
    }

    // C. ENVÍO AUTÓNOMO A CHAT TERMINAL ESCRITA
    console.log(`[VoiceMicEngine] 🚀 Enviando mensaje acumulado a la terminal automáticamente: "${rawText}"`);
    showStatusNotify(`🚀 Enviado a Terminal: "${rawText}"`);
    if (onTranscriptRef.current) {
      onTranscriptRef.current(rawText);
    }
    if (onAutoSubmitRef.current) {
      if (activeTabRef.current !== "terminal" && selectTab) {
        selectTab("terminal");
      }
      onAutoSubmitRef.current(rawText);
    }
  };

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechSupported(false);
      return;
    }

    try {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "es-ES";

      rec.onstart = () => {
        setIsListening(true);
        isListeningRef.current = true;
        voiceBufferRef.current = "";
        setTranscriptPreview("");
      };

      rec.onresult = (event: any) => {
        let fullText = "";
        for (let i = 0; i < event.results.length; i++) {
          fullText += event.results[i][0].transcript + " ";
        }
        voiceBufferRef.current = fullText.trim();
        setTranscriptPreview(fullText.trim());
      };

      rec.onerror = (e: any) => {
        console.warn("Speech recognition error:", e);
        if (e.error === 'not-allowed') {
          alert("Permiso de micrófono denegado. Por favor, actívalo en tu navegador.");
        }
        setIsListening(false);
        isListeningRef.current = false;
      };

      rec.onend = () => {
        setIsListening(false);
        isListeningRef.current = false;
      };

      recognitionRef.current = rec;

      return () => {
        try {
          rec.abort();
        } catch {}
      };
    } catch (e) {
      setSpeechSupported(false);
    }
  }, []);

  useEffect(() => {
    if (autoSpeak && lastAiResponse) {
      speakText(lastAiResponse, (speaking) => setIsSpeaking(speaking));
    }
  }, [lastAiResponse, autoSpeak]);

  /**
   * Encender Micrófono de forma explícita
   */
  const startListening = () => {
    if (!speechSupported || !recognitionRef.current) {
      alert("El reconocimiento de voz no está disponible en este navegador.");
      return;
    }
    if (isListening || isListeningRef.current) return;

    try {
      voiceBufferRef.current = "";
      setTranscriptPreview("");
      recognitionRef.current.start();
      showStatusNotify("🎙️ Micrófono activado. Escuchando...");
    } catch (e) {
      console.warn("Speech recognition already running:", e);
    }
  };

  /**
   * Detener Micrófono y enviar comando de voz
   */
  const stopListening = () => {
    if (!recognitionRef.current) return;
    try {
      recognitionRef.current.stop();
    } catch (e) {
      console.warn("Error stopping speech recognition:", e);
    }
    setIsListening(false);
    isListeningRef.current = false;

    const finalMessage = voiceBufferRef.current || transcriptPreview;
    if (finalMessage.trim()) {
      processVoiceCommand(finalMessage.trim());
    } else {
      showStatusNotify("⏹️ Micrófono detenido. Sin comando detectado.");
    }
    voiceBufferRef.current = "";
    setTranscriptPreview("");
  };

  /**
   * Alternador de Grabación por Voz (Pulsar para Escuchar -> Pulsar para Enviar Autónomamente)
   */
  const toggleListen = () => {
    if (isListening || isListeningRef.current) {
      stopListening();
    } else {
      startListening();
    }
  };

  const handleTextSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!textInput.trim()) return;
    processVoiceCommand(textInput);
    setTextInput("");
  };

  if (isWidgetMinimized) {
    return (
      <div className="fixed top-1/2 -translate-y-1/2 right-4 z-50 font-sans">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.8, opacity: 0 }}
          className="bg-slate-950/90 border border-emerald-500/50 p-2 rounded-2xl shadow-2xl backdrop-blur-md flex flex-col items-center gap-2 group"
        >
          {/* Dedicated Start / Stop Button in Minimized Mode */}
          {isListening ? (
            <button
              id="btn-voice-mic-stop-minimized"
              onClick={stopListening}
              className="p-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-400 text-white shadow-lg animate-pulse cursor-pointer"
              title="Detener y Enviar mensaje"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          ) : (
            <button
              id="btn-voice-mic-start-minimized"
              onClick={startListening}
              className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-400 text-slate-950 shadow-lg cursor-pointer"
              title="Iniciar grabación de voz"
            >
              <Play className="w-4 h-4 fill-current" />
            </button>
          )}

          <button
            onClick={toggleListen}
            className={`p-3 rounded-xl border shadow-lg transition-all ${
              isListening
                ? "bg-rose-600 border-rose-400 text-white animate-pulse"
                : "bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-400 text-slate-950 hover:scale-105"
            }`}
            title={isListening ? "Detener y Enviar mensaje automáticamente" : "Iniciar micrófono por voz"}
          >
            {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <button
            onClick={() => setIsWidgetMinimized(false)}
            className="p-1.5 text-slate-400 hover:text-emerald-300 transition-colors rounded-lg hover:bg-slate-800/60"
            title="Expandir Control de Voz AGI"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="fixed top-1/2 -translate-y-1/2 right-6 z-50 flex flex-col items-end gap-3 font-sans">
      
      {/* FLOATING LEGEND & QUICK VOICE COMMANDS CARD */}
      <AnimatePresence>
        {showLegend && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, x: 20 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.9, x: 20 }}
            className="bg-slate-950/95 border border-cyan-500/40 rounded-3xl shadow-[0_0_40px_rgba(6,182,212,0.25)] overflow-hidden w-80 max-h-[80vh] flex flex-col backdrop-blur-xl z-50"
          >
            {/* Legend Header */}
            <div className="bg-gradient-to-r from-slate-900 via-cyan-950 to-slate-900 px-4 py-3 flex items-center justify-between border-b border-cyan-500/30">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-cyan-400 animate-spin" />
                <span className="text-xs font-black text-slate-100 uppercase tracking-wider">
                  Comandos de Voz AGI
                </span>
              </div>
              <button
                onClick={() => setShowLegend(false)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex flex-col gap-4 overflow-y-auto font-sans text-xs">
              
              {/* Active Context Section */}
              <div className="p-3 rounded-2xl bg-cyan-950/40 border border-cyan-500/30 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-cyan-400 uppercase tracking-widest flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-cyan-400" /> Pestaña Activa
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-mono text-[9px] font-bold">
                    {activeTab}
                  </span>
                </div>
                <h4 className="text-xs font-extrabold text-slate-100">{activeTabInfo.title}</h4>
                <div className="flex flex-col gap-1.5 mt-1">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Órdenes sugeridas en esta solapa:</span>
                  {activeTabInfo.commands.map((cmd, i) => (
                    <button
                      key={i}
                      onClick={() => processVoiceCommand(cmd)}
                      className="text-left px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-cyan-900/40 border border-slate-800 hover:border-cyan-500/40 text-cyan-200 font-mono text-[11px] flex items-center justify-between transition-all group"
                    >
                      <span>"{cmd}"</span>
                      <ArrowRight className="w-3 h-3 text-cyan-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Navigation Voice Commands */}
              <div className="flex flex-col gap-2">
                <span className="text-[10px] font-black text-emerald-400 uppercase tracking-widest flex items-center gap-1">
                  <Bot className="w-3.5 h-3.5 text-emerald-400" /> Navegación entre Solapas por Voz
                </span>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                  {[
                    { label: "Presentación", cmd: "Abre la presentación", tab: "presentation" },
                    { label: "Visión", cmd: "Abre la visión", tab: "vision" },
                    { label: "ROS 2", cmd: "Abre ROS", tab: "ros_workbench" },
                    { label: "Terminal", cmd: "Abre terminal", tab: "terminal" },
                    { label: "Inferencia", cmd: "Abre inferencia", tab: "pipeline" },
                    { label: "Termux C++", cmd: "Abre debugger", tab: "debugger" },
                    { label: "Infraestructura", cmd: "Abre infraestructura", tab: "infrastructure" },
                    { label: "Reescritura", cmd: "Abre reescritura", tab: "rewrite" },
                    { label: "IPFS", cmd: "Abre IPFS", tab: "ipfs" },
                  ].map((nav, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        if (onSelectTab) onSelectTab(nav.tab);
                        speakText(`Navegando a solapa ${nav.label}`);
                      }}
                      className="p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/40 text-slate-300 hover:text-emerald-300 text-left transition-all"
                    >
                      <div className="font-bold text-slate-200">{nav.label}</div>
                      <div className="text-[9px] text-slate-500 font-mono">"{nav.cmd}"</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Visual Autonomous Mouse Actions */}
              <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col gap-2">
                <span className="text-[10px] font-black text-amber-400 uppercase tracking-widest flex items-center gap-1">
                  <MousePointer2 className="w-3.5 h-3.5 text-amber-400" /> Acciones Visuales con Ratón Virtual
                </span>
                <p className="text-[10px] text-slate-400 font-sans">
                  El sistema capturará la pantalla y guiará el puntero cybernético autónomamente para presionar elementos o configurar la infraestructura:
                </p>
                <div className="flex flex-col gap-1 font-mono text-[10px]">
                  <button
                    onClick={() => processVoiceCommand("Analiza la pantalla")}
                    className="p-2 rounded-xl bg-slate-950 hover:bg-amber-950/40 border border-slate-800 hover:border-amber-500/40 text-amber-300 text-left transition-all"
                  >
                    "Analiza la pantalla"
                  </button>
                  <button
                    onClick={() => processVoiceCommand("Configura la infraestructura")}
                    className="p-2 rounded-xl bg-slate-950 hover:bg-amber-950/40 border border-slate-800 hover:border-amber-500/40 text-amber-300 text-left transition-all"
                  >
                    "Configura la infraestructura"
                  </button>
                  <button
                    onClick={() => processVoiceCommand("Acredita arquitecto")}
                    className="p-2 rounded-xl bg-slate-950 hover:bg-amber-950/40 border border-slate-800 hover:border-amber-500/40 text-amber-300 text-left transition-all"
                  >
                    "Acredita arquitecto"
                  </button>
                </div>
              </div>

            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* PWA Terminal Input (Expanded Mode) */}
      <AnimatePresence>
        {isTerminalOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="bg-slate-950 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden w-80 mb-2"
          >
            <div className="bg-slate-900 px-4 py-2 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Terminal className="w-3 h-3 text-emerald-400" />
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">PWA Chat Terminal</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className={`w-1.5 h-1.5 rounded-full ${user ? "bg-emerald-500 animate-pulse" : "bg-slate-600"}`} />
                <span className="text-[9px] font-bold text-slate-500 uppercase">{user ? "Auth Active" : "Guest"}</span>
              </div>
            </div>
            
            <div className="p-4 space-y-3">
              <form onSubmit={handleTextSubmit} className="relative">
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Inyectar instrucción de voz o texto..."
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500/50 transition-all pr-10"
                />
                <button
                  type="submit"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-emerald-400 transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>

              <div className="flex items-center justify-between text-[9px] font-black uppercase text-slate-500">
                <div className="flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-500" />
                  <span>RAG Inyección: <span className="text-amber-400">{config ? "ACTIVA" : "DEFAULT"}</span></span>
                </div>
                <div className="flex items-center gap-1">
                  <Cpu className="w-3 h-3 text-sky-400" />
                  <span>Modo: <span className="text-sky-400">PERSISTENTE</span></span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ACTION STATUS FLOATING TOAST */}
      <AnimatePresence>
        {actionStatusMsg && (
          <motion.div
            initial={{ opacity: 0, x: 20, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 0, scale: 1 }}
            className="bg-slate-950/95 border border-cyan-400/60 text-cyan-200 px-4 py-2.5 rounded-2xl text-xs font-bold shadow-[0_0_25px_rgba(6,182,212,0.3)] backdrop-blur-xl flex items-center gap-2 max-w-xs z-50"
          >
            <Bot className="w-4 h-4 text-cyan-400 animate-bounce" />
            <span>{actionStatusMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center gap-3">
        {/* Toggle Voice Commands Legend Modal */}
        <button
          onClick={() => setShowLegend(!showLegend)}
          className={`p-3 rounded-2xl border transition-all duration-300 shadow-xl backdrop-blur-md flex items-center gap-1.5 ${
            showLegend
              ? "bg-cyan-500/30 border-cyan-400 text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.4)]"
              : "bg-slate-900/90 border-slate-800 text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40"
          }`}
          title="Abrir Leyenda de Comandos de Voz AGI"
        >
          <HelpCircle className="w-5 h-5" />
        </button>

        {/* Minimize Button for Entire Mic Bar */}
        <button
          onClick={() => setIsWidgetMinimized(true)}
          className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800 text-slate-400 hover:text-emerald-300 hover:border-emerald-500/40 transition-all shadow-xl backdrop-blur-md"
          title="Minimizar Micrófono Flotante"
        >
          <Minimize2 className="w-5 h-5" />
        </button>

        {/* Toggle Terminal Input */}
        <button
          onClick={() => setIsTerminalOpen(!isTerminalOpen)}
          className={`p-3 rounded-2xl border transition-all duration-300 shadow-xl backdrop-blur-md ${
            isTerminalOpen
              ? "bg-emerald-500/20 border-emerald-500 text-emerald-400"
              : "bg-slate-900/90 border-slate-800 text-slate-400 hover:text-slate-200"
          }`}
          title="Abrir Terminal Chat PWA"
        >
          <Terminal className="w-5 h-5" />
        </button>

        {/* Auto-Speak Toggle */}
        <button
          onClick={() => setAutoSpeak(!autoSpeak)}
          className={`p-3 rounded-2xl border transition-all duration-300 shadow-xl backdrop-blur-md ${
            autoSpeak
              ? "bg-cyan-500/20 border-cyan-500 text-cyan-400"
              : "bg-slate-900/90 border-slate-800 text-slate-400 hover:text-slate-200"
          }`}
          title={autoSpeak ? "Desactivar Auto-Lector" : "Activar Auto-Lector"}
        >
          {autoSpeak ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
        </button>

        {/* Dedicated Stop / Send Button (Botón de Parada de Micrófono) */}
        {isListening ? (
          <button
            id="btn-voice-mic-stop-action"
            onClick={stopListening}
            className="p-3.5 rounded-2xl bg-rose-600/90 hover:bg-rose-500 border border-rose-400 text-white shadow-xl shadow-rose-950/60 transition-all duration-300 flex items-center gap-1.5 font-mono text-xs font-black animate-pulse cursor-pointer"
            title="Detener grabación y procesar comando de voz"
          >
            <Square className="w-4 h-4 fill-current text-white" />
            <span className="hidden sm:inline">PARAR</span>
          </button>
        ) : (
          <button
            id="btn-voice-mic-start-action"
            onClick={startListening}
            className="p-3.5 rounded-2xl bg-emerald-600/90 hover:bg-emerald-500 border border-emerald-400 text-slate-950 shadow-xl shadow-emerald-950/60 transition-all duration-300 flex items-center gap-1.5 font-mono text-xs font-black cursor-pointer"
            title="Activar e iniciar grabación de voz"
          >
            <Play className="w-4 h-4 fill-current text-slate-950" />
            <span className="hidden sm:inline">GRABAR</span>
          </button>
        )}

        {/* Main Microphone Button (Toggle Listen / Mic Icon) */}
        <button
          id="btn-voice-mic-main-toggle"
          onClick={toggleListen}
          className={`relative p-5 rounded-3xl border shadow-2xl transition-all duration-500 transform hover:scale-105 active:scale-95 cursor-pointer ${
            isListening
              ? "bg-rose-600 border-rose-400 text-white shadow-rose-900/50 animate-pulse"
              : "bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-400 text-slate-950 shadow-emerald-900/50"
          }`}
          title={isListening ? "Detener y ENVIAR mensaje automáticamente" : "Iniciar grabación de voz"}
        >
          {isListening && (
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1.25, opacity: 1 }}
              transition={{ repeat: Infinity, duration: 1.2, repeatType: "reverse" }}
              className="absolute -inset-2 bg-rose-500/20 rounded-full pointer-events-none"
            />
          )}
          {isListening ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
        </button>
      </div>

      {/* Transcript Preview & Status */}
      <AnimatePresence>
        {isListening && (
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="bg-slate-900/95 border border-emerald-500/30 text-emerald-300 px-4 py-2.5 rounded-2xl text-[11px] font-mono shadow-2xl backdrop-blur-md max-w-xs flex flex-col gap-1"
          >
            <div className="flex items-center justify-between text-[9px] font-black text-emerald-400 uppercase">
              <span>Grabando audio...</span>
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
            </div>
            <div className="text-slate-200 italic">
              {transcriptPreview || "Escuchando voz... (presiona el micrófono para detener y enviar)"}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
