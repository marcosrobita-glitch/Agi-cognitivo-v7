import React, { useState, useEffect, useRef } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  Volume2,
  VolumeX,
  ExternalLink,
  Sparkles,
  Brain,
  Cpu,
  Zap,
  Workflow,
  Activity,
  Box,
  Compass,
  Layers,
  ShieldCheck,
  Share2,
  Eye,
  Sliders,
  Terminal,
  Award,
  Clock,
  CheckCircle2,
  HelpCircle,
  Maximize2
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { speakText, stopSpeech } from "../utils/textToSpeech";

interface SlideData {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  quote?: string;
  content: string[];
  audioScript: string;
  targetTab?: string;
  targetTabLabel?: string;
  icon: any;
  color: string;
  bgGradient: string;
  diagramType: "cover" | "pillars" | "browser" | "quaternion" | "snn" | "pipeline" | "conclusion";
}

const PRESENTATION_SLIDES: SlideData[] = [
  {
    id: "genesis",
    badge: "HISTORIA & GÉNESIS • QUANTUM ARGENTUM",
    title: "Cognitive AGI v7.1",
    subtitle: "Sovereign Architect Edition",
    quote: "“Trabajo solitario de 2 amigos argentinos de 40 años... todo en 1 año.”",
    content: [
      "Dos amigos de 40 años sin experiencia previa en programación tradicional crearon en sólo doce meses una Inteligencia Artificial General totalmente descentralizada.",
      "Bautizado como 'Quantum Argentum', el proyecto rompe la dependencia de gigantes tecnológicos ejecutándose directamente en el navegador del usuario.",
      "Sovereign Architect Edition es una PWA autónoma capaz de percibir, razonar, planificar y actuar en tiempo real sin enviar datos a servidores externos."
    ],
    audioScript: "Hola. Empecemos esta explicación sobre un hito alucinante: una inteligencia artificial general totalmente descentralizada. Fijaos qué locura: dos amigos argentinos de 40 años, sin saber programar, crearon Quantum Argentum en solo un año. Increíble.",
    targetTab: "terminal",
    targetTabLabel: "Probar Terminal AGI",
    icon: Brain,
    color: "from-emerald-400 via-teal-300 to-cyan-400",
    bgGradient: "from-emerald-950/40 via-slate-900/80 to-slate-950",
    diagramType: "cover"
  },
  {
    id: "sovereign",
    badge: "ARQUITECTURA SOBERANA • PWA EDGE",
    title: "¿Qué es Sovereign Architect Edition?",
    subtitle: "PWA de navegador ejecutando IA General y razonamiento local sin APIs externas",
    quote: "“Al procesar todo localmente, alcanza una latencia cero, ni rastro de dependencia de la nube.”",
    content: [
      "Ejecución 100% en cliente: opera mediante WebAssembly, WebGL y soporte opcional para motores Termux C++ en localhost.",
      "Latencia Cero: las decisiones se procesan en microsegundos dentro de la memoria del navegador, garantizando privacidad absoluta.",
      "Monitoreo de Recursos en Tiempo Real: telemetría de VRAM, RAM, modelos destilados y transistores lógicos virtuales."
    ],
    audioScript: "¿Qué es Sovereign Architect Edition? Pues una IA autónoma que funciona directamente en el navegador, sin APIs externas. Toda esta magia ocurre 100% dentro de un entorno web tradicional con latencia cero y sin depender de servidores externos o la nube.",
    targetTab: "infrastructure",
    targetTabLabel: "Ver Mapa de Infraestructura",
    icon: Cpu,
    color: "from-cyan-400 via-sky-300 to-blue-400",
    bgGradient: "from-sky-950/40 via-slate-900/80 to-slate-950",
    diagramType: "browser"
  },
  {
    id: "pillars",
    badge: "ARQUITECTURA NEURO-SIMBÓLICA",
    title: "4 Pilares Fundamentales",
    subtitle: "La combinación de inferencia ultrarrápida con redes que imitan nuestra propia biología",
    content: [
      "1. Inferencia Local de Alta Fidelidad: modelos destilados integrados y puente C++ Termux sin cuellos de botella de red.",
      "2. Motor de Tensores Cuaterniónicos 4D: cálculo sobre la esfera S³ eliminando el colapso dimensional euclidiano.",
      "3. Red Neuromórfica (SNN) + STDP: 250 neuronas bio-inspiradas con plasticidad sináptica dependiente del tiempo de disparo.",
      "4. Grafo de Conocimiento Reescribible: auto-modificación recursiva del grafo y el código fuente en caliente sin reinicios."
    ],
    audioScript: "Todo esto se sostiene sobre cuatro pilares fundamentales. Combinan inferencia ultrarrápida local con redes que imitan nuestra propia biología: tensores cuaterniónicos 4D, red neuromórfica con plasticidad STDP y grafos de conocimiento reescribibles.",
    targetTab: "agicore",
    targetTabLabel: "Abrir AGICORE Cuaterniónico",
    icon: Layers,
    color: "from-amber-400 via-yellow-300 to-emerald-400",
    bgGradient: "from-amber-950/30 via-slate-900/80 to-slate-950",
    diagramType: "pillars"
  },
  {
    id: "quaternions",
    badge: "ESPACIO NO EUCLIDIANO 4D",
    title: "Motor Cuaterniónico 4D",
    subtitle: "Cálculos probabilísticos supercomplejos en tiempo real y con total autonomía",
    quote: "“Este motor cuaterniónico 4D es una bestia: realiza rotaciones conceptuales continuas sobre S³.”",
    content: [
      "Representación continua q = [w, x, y, z] que evita la pérdida semántica del producto escalar estándar en LLMs clásicos.",
      "Aceleración WebGL y tensores hiperdimensionales para evaluar millones de trayectorias cognitivas por segundo.",
      "Visualización inmersiva en 3D con trazabilidad de procesos cognitivos y auto-equilibrio normativo."
    ],
    audioScript: "Este motor cuaterniónico 4D es una bestia. Realiza cálculos probabilísticos supercomplejos en tiempo real y con total autonomía. Podemos ver los procesos cognitivos del sistema gracias a una trazabilidad en vivo y visualizaciones inmersivas en 3D.",
    targetTab: "grid",
    targetTabLabel: "Explorar Matriz Grid 4D",
    icon: Compass,
    color: "from-purple-400 via-pink-300 to-indigo-400",
    bgGradient: "from-purple-950/30 via-slate-900/80 to-slate-950",
    diagramType: "quaternion"
  },
  {
    id: "snn",
    badge: "BIOMIMÉTICA & PLASTICIDAD",
    title: "Red Neuromórfica & Rack 3D",
    subtitle: "Impulsos biológicos con plasticidad STDP y clasificación semántica de paradigmas",
    content: [
      "Red Neuromórfica SNN: 250 neuronas LIF (Leaky Integrate-and-Fire) que aprenden en tiempo real con Potenciación (LTP) y Depresión (LTD) a largo plazo.",
      "Rack Paradigmático 3D: clasificador dimensional que segmenta la ontología contextual del universo del usuario.",
      "Agencia Visio-Motora: integración con el Agente de Mano Virtual para desplazar el ratón e interactuar con la interfaz física."
    ],
    audioScript: "Funciona así: una red inspirada en la biología procesa los datos mediante impulsos y plasticidad STDP, mientras un clasificador 3D organiza la lógica semántica y contextual del sistema.",
    targetTab: "snn",
    targetTabLabel: "Ver Red SNN (250 Neuronas)",
    icon: Zap,
    color: "from-amber-400 via-rose-300 to-purple-400",
    bgGradient: "from-rose-950/30 via-slate-900/80 to-slate-950",
    diagramType: "snn"
  },
  {
    id: "pipeline",
    badge: "FLUJO MULTIETAPA • PASOS 1 AL 5",
    title: "Trazabilidad Criptográfica (1-8)",
    subtitle: "Cada resultado se verifica con registros inmutables, marcas de tiempo y hash final",
    content: [
      "Paso 1: Análisis paradigmático y modelo del mundo.",
      "Paso 2: Vectorización enriquecida en manifold cuaterniónica 4D.",
      "Paso 3: Agencia pragmática y bucle visio-motor de acción.",
      "Paso 4: SNN y Transformers destilados con STDP dinámico.",
      "Paso 5: Feedback recursivo al grafo de conocimiento y síntesis final con Hash inmutable en IPFS."
    ],
    audioScript: "Pasemos a ver este proceso de cinco pasos que garantiza que cada deducción tenga una coherencia lógica impecable. El propio sistema audita y rastrea visualmente cada paso de la inferencia hasta el registro final inmutable verificado con hash.",
    targetTab: "traceability",
    targetTabLabel: "Ver Trazabilidad de Inferencia",
    icon: Workflow,
    color: "from-teal-400 via-cyan-300 to-emerald-400",
    bgGradient: "from-teal-950/30 via-slate-900/80 to-slate-950",
    diagramType: "pipeline"
  },
  {
    id: "conclusion",
    badge: "REFLEXIÓN TRASCENDENTE • DEEP DIVE",
    title: "¿Cuáles son los límites reales de la innovación?",
    subtitle: "Democratización radical de la Inteligencia Artificial General de base",
    quote: "“Si dos novatos hicieron esto en un año, ¿cuáles son los verdaderos límites de la innovación tecnológica?”",
    content: [
      "Prueba empírica de que la innovación profunda no requiere presupuestos multimillonarios de Silicon Valley.",
      "Soberanía computacional: tecnología libre, descentralizada, auditable y con persistencia inmutable.",
      "Desarrollado con dedicación absoluta por el equipo de Quantum Argentum • Sovereign Architect Edition."
    ],
    audioScript: "Si dos novatos hicieron esto en solo un año, ¿cuáles son los verdaderos límites de la innovación tecnológica de base? La respuesta está en nuestras manos.",
    targetTab: "terminal",
    targetTabLabel: "Comenzar a Conversar con AGI",
    icon: Award,
    color: "from-yellow-400 via-amber-300 to-orange-400",
    bgGradient: "from-amber-950/40 via-slate-900/80 to-slate-950",
    diagramType: "conclusion"
  }
];

interface SystemPresentationViewProps {
  onSelectTab?: (tabKey: string) => void;
  onClose?: () => void;
  isModal?: boolean;
}

export const SystemPresentationView: React.FC<SystemPresentationViewProps> = ({
  onSelectTab,
  onClose,
  isModal = false
}) => {
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [autoAdvanceTour, setAutoAdvanceTour] = useState(false);
  const currentSlide = PRESENTATION_SLIDES[currentSlideIndex];

  const timerRef = useRef<any>(null);

  const playSlideAudio = (index: number) => {
    const slide = PRESENTATION_SLIDES[index];
    stopSpeech();
    setIsPlayingAudio(true);
    speakText(slide.audioScript, (speaking, paused) => {
      setIsPlayingAudio(speaking && !paused);
      if (!speaking && autoAdvanceTour) {
        // Auto advance after speaking finishes
        timerRef.current = setTimeout(() => {
          if (index < PRESENTATION_SLIDES.length - 1) {
            handleNextSlide(true);
          } else {
            setAutoAdvanceTour(false);
          }
        }, 1500);
      }
    });
  };

  const handleStopAudio = () => {
    stopSpeech();
    setIsPlayingAudio(false);
    if (timerRef.current) clearTimeout(timerRef.current);
  };

  const handleToggleAudio = () => {
    if (isPlayingAudio) {
      handleStopAudio();
    } else {
      playSlideAudio(currentSlideIndex);
    }
  };

  const handleToggleAutoTour = () => {
    if (autoAdvanceTour) {
      setAutoAdvanceTour(false);
      handleStopAudio();
    } else {
      setAutoAdvanceTour(true);
      playSlideAudio(currentSlideIndex);
    }
  };

  const handleNextSlide = (keepPlaying = false) => {
    if (currentSlideIndex < PRESENTATION_SLIDES.length - 1) {
      const nextIdx = currentSlideIndex + 1;
      setCurrentSlideIndex(nextIdx);
      if (keepPlaying || isPlayingAudio || autoAdvanceTour) {
        playSlideAudio(nextIdx);
      }
    }
  };

  const handlePrevSlide = () => {
    if (currentSlideIndex > 0) {
      const prevIdx = currentSlideIndex - 1;
      setCurrentSlideIndex(prevIdx);
      if (isPlayingAudio || autoAdvanceTour) {
        playSlideAudio(prevIdx);
      }
    }
  };

  const handleSelectSlide = (idx: number) => {
    setCurrentSlideIndex(idx);
    if (isPlayingAudio || autoAdvanceTour) {
      playSlideAudio(idx);
    }
  };

  useEffect(() => {
    return () => {
      stopSpeech();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") handleNextSlide();
      if (e.key === "ArrowLeft") handlePrevSlide();
      if (e.key === " ") {
        e.preventDefault();
        handleToggleAudio();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentSlideIndex, isPlayingAudio, autoAdvanceTour]);

  return (
    <div
      id="system-presentation-container"
      className={`w-full flex flex-col font-sans text-slate-100 ${
        isModal ? "p-4 md:p-6" : "min-h-[82vh] py-2"
      }`}
    >
      {/* Presentation Top Control Banner */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-3xl bg-slate-900/90 border border-emerald-500/30 backdrop-blur-xl shadow-2xl mb-6">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500/30 to-cyan-500/30 border border-emerald-400 flex items-center justify-center shadow-[0_0_15px_rgba(16,185,129,0.3)]">
            <Sparkles className="w-5 h-5 text-emerald-400 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black tracking-widest text-emerald-400 uppercase font-mono">
                Presentación Interactiva AGI
              </span>
              <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[9px] font-bold font-mono">
                NotebookLM Deep Dive
              </span>
            </div>
            <h2 className="text-sm font-extrabold text-slate-200">
              Cognitive AGI v7.1 • Sovereign Architect
            </h2>
          </div>
        </div>

        {/* Audio & Tour Controls */}
        <div className="flex items-center flex-wrap gap-2 w-full sm:w-auto justify-end">
          {/* Audio narration button */}
          <button
            onClick={handleToggleAudio}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono flex items-center gap-2 border transition-all ${
              isPlayingAudio
                ? "bg-rose-500/20 border-rose-500 text-rose-300 shadow-[0_0_15px_rgba(244,63,94,0.3)] animate-pulse"
                : "bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-500/40 text-emerald-300"
            }`}
            title={isPlayingAudio ? "Pausar audio narrador" : "Escuchar narración con voz AGI"}
          >
            {isPlayingAudio ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            <span>{isPlayingAudio ? "Silenciar Voz" : "Escuchar Narración"}</span>
          </button>

          {/* Auto-Tour Button */}
          <button
            onClick={handleToggleAutoTour}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold font-mono flex items-center gap-2 border transition-all ${
              autoAdvanceTour
                ? "bg-cyan-500/30 border-cyan-400 text-cyan-200 shadow-[0_0_15px_rgba(6,182,212,0.4)]"
                : "bg-slate-800/80 hover:bg-slate-800 border-slate-700 text-slate-300 hover:text-cyan-300"
            }`}
            title="Recorrer todas las diapositivas automáticamente con narración de voz"
          >
            <Play className={`w-3.5 h-3.5 ${autoAdvanceTour ? "text-cyan-400 animate-spin" : "text-slate-400"}`} />
            <span>{autoAdvanceTour ? "Modo Tour Activo" : "Auto-Tour Guiado"}</span>
          </button>

          {/* Close button if modal */}
          {onClose && (
            <button
              onClick={() => {
                handleStopAudio();
                onClose();
              }}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors"
              title="Cerrar presentación"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Chapter Pills Carousel */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-4 mb-4">
        {PRESENTATION_SLIDES.map((slide, idx) => {
          const isActive = idx === currentSlideIndex;
          const IconComp = slide.icon;
          return (
            <button
              key={slide.id}
              onClick={() => handleSelectSlide(idx)}
              className={`px-3 py-2 rounded-2xl text-xs font-mono font-bold whitespace-nowrap flex items-center gap-2 border transition-all ${
                isActive
                  ? "bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.3)] scale-102"
                  : "bg-slate-900/60 hover:bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
              }`}
            >
              <span className={`w-5 h-5 rounded-lg flex items-center justify-center text-[10px] ${
                isActive ? "bg-emerald-400 text-slate-950 font-black" : "bg-slate-800 text-slate-400"
              }`}>
                {idx + 1}
              </span>
              <IconComp className={`w-3.5 h-3.5 ${isActive ? "text-emerald-400" : "text-slate-500"}`} />
              <span>{slide.title.length > 22 ? slide.title.slice(0, 20) + "..." : slide.title}</span>
            </button>
          );
        })}
      </div>

      {/* Main Presentation Stage */}
      <div className="relative flex-1 rounded-3xl overflow-hidden border border-slate-800 shadow-2xl bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 p-6 md:p-10 flex flex-col justify-between">
        
        {/* Background Ambient Glow */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide.id}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.35 }}
            className="flex flex-col gap-6 relative z-10"
          >
            {/* Slide Header */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-mono text-[10px] font-black tracking-widest uppercase">
                  {currentSlide.badge}
                </span>
                <span className="text-slate-500 font-mono text-xs">
                  Página {currentSlideIndex + 1} de {PRESENTATION_SLIDES.length}
                </span>
              </div>
              <h1 className={`text-2xl md:text-4xl font-extrabold tracking-tight bg-gradient-to-r ${currentSlide.color} bg-clip-text text-transparent`}>
                {currentSlide.title}
              </h1>
              <p className="text-sm md:text-base text-slate-300 font-medium max-w-3xl">
                {currentSlide.subtitle}
              </p>
            </div>

            {/* Quote Callout if present */}
            {currentSlide.quote && (
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/40 via-slate-900/60 to-cyan-950/40 border-l-4 border-emerald-400 text-sm md:text-base font-serif italic text-emerald-200">
                {currentSlide.quote}
              </div>
            )}

            {/* Visual Diagram & Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-2">
              
              {/* Bullet Points / Explanation */}
              <div className="lg:col-span-7 flex flex-col gap-3.5">
                {currentSlide.content.map((point, i) => (
                  <div
                    key={i}
                    className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-emerald-500/30 transition-all flex items-start gap-3"
                  >
                    <div className="w-6 h-6 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5 font-mono text-xs font-bold">
                      {i + 1}
                    </div>
                    <p className="text-xs md:text-sm text-slate-300 leading-relaxed font-sans">
                      {point}
                    </p>
                  </div>
                ))}

                {/* Direct Action: Jump to this module in the app */}
                {currentSlide.targetTab && onSelectTab && (
                  <div className="pt-2">
                    <button
                      onClick={() => {
                        handleStopAudio();
                        onSelectTab(currentSlide.targetTab!);
                      }}
                      className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-mono text-xs font-black flex items-center gap-2 shadow-lg shadow-emerald-950/50 transition-all hover:scale-105 active:scale-95"
                    >
                      <span>{currentSlide.targetTabLabel || "Probar en Vivo"}</span>
                      <ExternalLink className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Graphical Visualizer for this Slide */}
              <div className="lg:col-span-5 flex flex-col justify-center items-center p-6 rounded-3xl bg-slate-950/80 border border-slate-800/80 relative overflow-hidden">
                
                {/* 1. COVER DIAGRAM */}
                {currentSlide.diagramType === "cover" && (
                  <div className="flex flex-col items-center text-center gap-4 py-4">
                    <div className="relative">
                      <div className="w-28 h-28 rounded-3xl bg-gradient-to-br from-emerald-400 to-cyan-500 p-0.5 shadow-[0_0_40px_rgba(16,185,129,0.35)]">
                        <div className="w-full h-full bg-slate-950 rounded-[22px] flex items-center justify-center">
                          <Brain className="w-14 h-14 text-emerald-400 animate-pulse" />
                        </div>
                      </div>
                      <div className="absolute -top-2 -right-2 px-2.5 py-0.5 rounded-full bg-cyan-400 text-slate-950 text-[10px] font-black font-mono">
                        v7.1
                      </div>
                    </div>
                    <div className="font-mono text-xs text-emerald-400 font-bold">
                      QUANTUM ARGENTUM
                    </div>
                    <p className="text-[11px] text-slate-400 max-w-xs font-sans">
                      Arquitectura Bio-Inspirada con inferencia descentralizada y bidiplomacia cognitiva.
                    </p>
                  </div>
                )}

                {/* 2. PILLARS DIAGRAM */}
                {currentSlide.diagramType === "pillars" && (
                  <div className="w-full grid grid-cols-2 gap-2.5 font-mono text-[10px]">
                    <div className="p-3 rounded-2xl bg-slate-900 border border-emerald-500/40 flex flex-col gap-1 text-emerald-300">
                      <Zap className="w-4 h-4 text-emerald-400" />
                      <span className="font-black">Inferencia Local</span>
                      <span className="text-[9px] text-slate-400">Sin APIs externas</span>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-900 border border-purple-500/40 flex flex-col gap-1 text-purple-300">
                      <Compass className="w-4 h-4 text-purple-400" />
                      <span className="font-black">Cuaterniones 4D</span>
                      <span className="text-[9px] text-slate-400">Esfera S³ Continua</span>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-900 border border-amber-500/40 flex flex-col gap-1 text-amber-300">
                      <Activity className="w-4 h-4 text-amber-400" />
                      <span className="font-black">SNN + STDP</span>
                      <span className="text-[9px] text-slate-400">Plasticidad biológica</span>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-900 border border-cyan-500/40 flex flex-col gap-1 text-cyan-300">
                      <Workflow className="w-4 h-4 text-cyan-400" />
                      <span className="font-black">Grafo Reescribible</span>
                      <span className="text-[9px] text-slate-400">Auto-mejora en caliente</span>
                    </div>
                  </div>
                )}

                {/* 3. BROWSER ZERO-LATENCY DIAGRAM */}
                {currentSlide.diagramType === "browser" && (
                  <div className="w-full flex flex-col gap-3 font-mono text-xs">
                    <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                      <span className="text-slate-400">Latencia de Inferencia:</span>
                      <span className="text-emerald-400 font-bold">~0 ms (Edge Local)</span>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                      <span className="text-slate-400">Dependencia Cloud:</span>
                      <span className="text-cyan-400 font-bold">0% (Independiente)</span>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                      <span className="text-slate-400">Soporte PWA Móvil:</span>
                      <span className="text-amber-400 font-bold">100% Offline Ready</span>
                    </div>
                  </div>
                )}

                {/* 4. QUATERNION 4D DIAGRAM */}
                {currentSlide.diagramType === "quaternion" && (
                  <div className="flex flex-col items-center gap-3 text-center">
                    <div className="w-24 h-24 rounded-full border-2 border-dashed border-purple-400/60 flex items-center justify-center relative animate-spin-slow">
                      <div className="w-16 h-16 rounded-full border border-purple-300 flex items-center justify-center">
                        <div className="w-6 h-6 rounded-full bg-purple-500 animate-ping" />
                      </div>
                      <span className="absolute -top-2 text-[9px] font-mono text-purple-300 font-bold">W</span>
                      <span className="absolute -bottom-2 text-[9px] font-mono text-purple-300 font-bold">Z</span>
                      <span className="absolute -left-2 text-[9px] font-mono text-purple-300 font-bold">X</span>
                      <span className="absolute -right-2 text-[9px] font-mono text-purple-300 font-bold">Y</span>
                    </div>
                    <span className="font-mono text-xs text-purple-300 font-black">
                      q = w + xi + yj + zk ∈ S³
                    </span>
                    <span className="text-[10px] text-slate-400 font-sans">
                      Preservación continua de la fase semántica sin colapso euclidiano
                    </span>
                  </div>
                )}

                {/* 5. SNN DIAGRAM */}
                {currentSlide.diagramType === "snn" && (
                  <div className="w-full flex flex-col gap-2 font-mono text-xs">
                    <div className="flex items-center justify-between text-[10px] text-amber-400">
                      <span>CLUSTER NEURONAL LIF</span>
                      <span>250 NODOS</span>
                    </div>
                    <div className="h-16 flex items-end gap-1 px-2 py-1 bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
                      {[40, 75, 20, 90, 60, 30, 85, 45, 95, 25, 70, 50, 80, 65, 35, 90].map((h, i) => (
                        <div
                          key={i}
                          className="flex-1 bg-gradient-to-t from-amber-600 to-amber-400 rounded-t-sm animate-pulse"
                          style={{ height: `${h}%`, animationDelay: `${i * 80}ms` }}
                        />
                      ))}
                    </div>
                    <div className="flex justify-between text-[9px] text-slate-400">
                      <span>LTP (+Δw)</span>
                      <span>Potencial Membrana: -70 mV</span>
                      <span>LTD (-Δw)</span>
                    </div>
                  </div>
                )}

                {/* 6. PIPELINE DIAGRAM */}
                {currentSlide.diagramType === "pipeline" && (
                  <div className="w-full flex flex-col gap-1.5 font-mono text-[10px]">
                    {[
                      "1. Análisis Paradigmático & Mundo",
                      "2. Vectorización Cuaterniónica 4D",
                      "3. Agencia Pragmática & Ratón Virtual",
                      "4. SNN 250 Neuronas + STDP",
                      "5. Síntesis Final & CID Inmutable"
                    ].map((step, i) => (
                      <div
                        key={i}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-teal-500/30 text-teal-300 flex items-center justify-between"
                      >
                        <span>{step}</span>
                        <CheckCircle2 className="w-3 h-3 text-teal-400" />
                      </div>
                    ))}
                  </div>
                )}

                {/* 7. CONCLUSION DIAGRAM */}
                {currentSlide.diagramType === "conclusion" && (
                  <div className="flex flex-col items-center text-center gap-3 py-2">
                    <Award className="w-16 h-16 text-amber-400 animate-bounce" />
                    <div className="text-xs font-mono font-bold text-amber-300 uppercase">
                      Soberanía Tecnológica Total
                    </div>
                    <p className="text-[11px] text-slate-300 font-sans max-w-xs">
                      La AGI del futuro no pertenece a las corporaciones, pertenece a quienes se atreven a crearla.
                    </p>
                  </div>
                )}

              </div>

            </div>

          </motion.div>
        </AnimatePresence>

        {/* Bottom Navigation Bar */}
        <div className="border-t border-slate-800/80 pt-6 mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevSlide}
              disabled={currentSlideIndex === 0}
              className={`px-4 py-2 rounded-2xl border text-xs font-mono font-bold flex items-center gap-2 transition-all ${
                currentSlideIndex === 0
                  ? "bg-slate-900/40 border-slate-800 text-slate-600 cursor-not-allowed"
                  : "bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Anterior</span>
            </button>

            <button
              onClick={() => handleNextSlide()}
              disabled={currentSlideIndex === PRESENTATION_SLIDES.length - 1}
              className={`px-4 py-2 rounded-2xl border text-xs font-mono font-bold flex items-center gap-2 transition-all ${
                currentSlideIndex === PRESENTATION_SLIDES.length - 1
                  ? "bg-slate-900/40 border-slate-800 text-slate-600 cursor-not-allowed"
                  : "bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-500/50 text-emerald-300"
              }`}
            >
              <span>Siguiente</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono text-slate-500">
            <span>Usa las teclas de dirección (← / →) o espacio para reproducir audio</span>
          </div>
        </div>

      </div>

    </div>
  );
};
