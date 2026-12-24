import React, { useState, useEffect } from "react";
import {
  Terminal,
  Download,
  Copy,
  Check,
  Play,
  Cpu,
  Layers,
  Wifi,
  WifiOff,
  Code2,
  ShieldCheck,
  Activity,
  Sparkles,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  FileCode,
  Zap,
  Smartphone,
  Server,
  Box,
  CheckCircle2,
  Globe,
  Bug,
  Radio,
  AlertTriangle
} from "lucide-react";
import {
  generateTermuxInstallScript,
  generateTermuxStep1Script,
  generateTermuxStep2Script,
  generateTermuxStep3Script,
  downloadTermuxScriptFile,
  downloadTermuxInstallerFile,
  generateCompleteSystemTermuxScript,
  downloadCompleteSystemInstallerFile,
  generateTermuxCloudHandsAgentScript,
  downloadCloudHandsInstallerFile
} from "../utils/termuxScriptGenerator";
import {
  generateOllamaInstallScript,
  downloadOllamaInstallerFile,
  RECOMMENDED_SMALL_MODELS
} from "../utils/ollamaScriptGenerator";
import { clientEdgeEngine } from "../engine/clientEdgeEngine";
import { InferenceProvider, OpenAiConfig } from "./InferenceProviderSelector";
import { TermuxWsDebugModal } from "./TermuxWsDebugModal";
import { TermuxRemoteConsole } from "./TermuxRemoteConsole";
import { TermuxCommandControlPanel } from "./TermuxCommandControlPanel";

interface TermuxGuidePanelProps {
  onBackToTerminal?: () => void;
  inferenceProvider?: InferenceProvider;
  onInferenceProviderChange?: (provider: InferenceProvider) => void;
  openAiConfig?: OpenAiConfig;
  onOpenAiConfigChange?: (config: OpenAiConfig) => void;
}

export const TermuxGuidePanel: React.FC<TermuxGuidePanelProps> = ({
  onBackToTerminal,
  inferenceProvider,
  onInferenceProviderChange,
  openAiConfig,
  onOpenAiConfigChange
}) => {
  // Solapa activa principal
  const [panelTab, setPanelTab] = useState<"termux-cpp" | "termux-remote" | "ollama-serve" | "complete-system" | "cloud-hands" | "command-control">("command-control");

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  // Estado para Agente Cloud Hands
  const [generatedCloudAgentScript, setGeneratedCloudAgentScript] = useState<string>("");
  const [isCloudAgentGenerated, setIsCloudAgentGenerated] = useState<boolean>(false);
  const [copiedCloudOneLiner, setCopiedCloudOneLiner] = useState<boolean>(false);
  const [copiedCloudFullScript, setCopiedCloudFullScript] = useState<boolean>(false);
  const [showCloudCodePreview, setShowCloudCodePreview] = useState<boolean>(false);

  const cloudAgentOneLiner = `curl -sL '${origin}/api/termux/cloud-hands-script' | bash`;

  // Modo de instalación C++: 3 pasos modulares vs Todo-en-Uno
  const [cppInstallMode, setCppInstallMode] = useState<"modular-3-steps" | "all-in-one">("modular-3-steps");

  // Estado para Script de Sistema Completo
  const [generatedCompleteScript, setGeneratedCompleteScript] = useState<string>("");
  const [isCompleteGenerated, setIsCompleteGenerated] = useState<boolean>(false);
  const [copiedCompleteOneLiner, setCopiedCompleteOneLiner] = useState<boolean>(false);
  const [copiedCompleteFullScript, setCopiedCompleteFullScript] = useState<boolean>(false);
  const [showCompleteCodePreview, setShowCompleteCodePreview] = useState<boolean>(false);

  // Estado para Scripts Modulares de 3 Pasos
  const [copiedStep1, setCopiedStep1] = useState<boolean>(false);
  const [copiedStep2, setCopiedStep2] = useState<boolean>(false);
  const [copiedStep3, setCopiedStep3] = useState<boolean>(false);
  const [showStep1Preview, setShowStep1Preview] = useState<boolean>(false);
  const [showStep2Preview, setShowStep2Preview] = useState<boolean>(false);
  const [showStep3Preview, setShowStep3Preview] = useState<boolean>(false);

  // Estado para Script Unificado de Termux C++
  const [generatedCppScript, setGeneratedCppScript] = useState<string>("");
  const [isCppGenerated, setIsCppGenerated] = useState<boolean>(false);
  const [copiedCppOneLiner, setCopiedCppOneLiner] = useState<boolean>(false);
  const [copiedCppFullScript, setCopiedCppFullScript] = useState<boolean>(false);
  const [copiedDirectOneLiner, setCopiedDirectOneLiner] = useState<boolean>(false);
  const [showCppCodePreview, setShowCppCodePreview] = useState<boolean>(false);
  const [cppEngineConnected, setCppEngineConnected] = useState<boolean>(false);
  const [cppEngineLatency, setCppEngineLatency] = useState<number | null>(null);

  // Estado para Script de Ollama Serve
  const [selectedOllamaModel, setSelectedOllamaModel] = useState<string>("qwen2.5:1.5b");
  const [generatedOllamaScript, setGeneratedOllamaScript] = useState<string>("");
  const [isOllamaGenerated, setIsOllamaGenerated] = useState<boolean>(false);
  const [copiedOllamaOneLiner, setCopiedOllamaOneLiner] = useState<boolean>(false);
  const [copiedOllamaFullScript, setCopiedOllamaFullScript] = useState<boolean>(false);
  const [showOllamaCodePreview, setShowOllamaCodePreview] = useState<boolean>(false);
  const [showDebugModal, setShowDebugModal] = useState<boolean>(false);
  
  // Conexión y modelos instalados en Ollama local (127.0.0.1:11434)
  const [ollamaConnected, setOllamaConnected] = useState<boolean>(false);
  const [ollamaLatency, setOllamaLatency] = useState<number | null>(null);
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [isCheckingOllama, setIsCheckingOllama] = useState<boolean>(false);
  const [isCheckingCpp, setIsCheckingCpp] = useState<boolean>(false);

  // Comandos de 1 Clic para los 3 Pasos y Comando Directo
  const directInstallOneLiner = `curl -fsSL '${origin}/api/install.sh' | bash`;
  const step1OneLiner = `bash -c "$(curl -fsSL '${origin}/api/termux/download-script?step=1')"`;
  const step2OneLiner = `bash -c "$(curl -fsSL '${origin}/api/termux/download-script?step=2')"`;
  const step3OneLiner = `bash -c "$(curl -fsSL '${origin}/api/termux/download-script?step=3')"`;
  const cppOneLiner = `bash -c "$(curl -fsSL '${origin}/api/termux/download-script')"`;
  const ollamaOneLiner = `bash -c "$(curl -fsSL '${origin}/api/ollama/download-script?model=${encodeURIComponent(selectedOllamaModel)}')"`;
  const completeSystemOneLiner = `curl -sL '${origin}/complete-install.sh' | bash`;

  const handleGenerateCompleteScript = () => {
    const script = generateCompleteSystemTermuxScript({ ollamaModel: selectedOllamaModel });
    setGeneratedCompleteScript(script);
    setIsCompleteGenerated(true);
  };

  // Check C++ Engine (127.0.0.1:8080)
  const checkCppEngineStatus = async () => {
    setIsCheckingCpp(true);
    const start = performance.now();
    try {
      const isNative = clientEdgeEngine.isNativeEngineConnected();
      if (isNative) {
        setCppEngineConnected(true);
        setCppEngineLatency(Math.round(performance.now() - start));
        setIsCheckingCpp(false);
        return;
      }
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1200);
      const res = await fetch("http://127.0.0.1:8080/health", {
        signal: controller.signal,
        mode: "cors"
      }).catch(() => null);
      clearTimeout(timeoutId);

      if (res && res.ok) {
        setCppEngineConnected(true);
        setCppEngineLatency(Math.round(performance.now() - start));
      } else {
        setCppEngineConnected(false);
        setCppEngineLatency(null);
      }
    } catch {
      setCppEngineConnected(false);
      setCppEngineLatency(null);
    } finally {
      setIsCheckingCpp(false);
    }
  };

  // Check Ollama Local Status (127.0.0.1:11434)
  const checkOllamaStatus = async () => {
    setIsCheckingOllama(true);
    const start = performance.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1500);
      const res = await fetch("http://127.0.0.1:11434/api/tags", {
        signal: controller.signal,
        mode: "cors"
      }).catch(() => null);
      clearTimeout(timeoutId);

      if (res && res.ok) {
        const data = await res.json();
        setOllamaConnected(true);
        setOllamaLatency(Math.round(performance.now() - start));
        if (data && Array.isArray(data.models)) {
          setOllamaModels(data.models.map((m: any) => m.name || m.model));
        }
      } else {
        setOllamaConnected(false);
        setOllamaLatency(null);
        setOllamaModels([]);
      }
    } catch {
      setOllamaConnected(false);
      setOllamaLatency(null);
      setOllamaModels([]);
    } finally {
      setIsCheckingOllama(false);
    }
  };

  useEffect(() => {
    checkCppEngineStatus();
    checkOllamaStatus();
    const interval = setInterval(() => {
      checkCppEngineStatus();
      checkOllamaStatus();
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  // Generar Script Termux C++
  const handleGenerateCppScript = () => {
    const script = generateTermuxInstallScript();
    setGeneratedCppScript(script);
    setIsCppGenerated(true);
  };

  // Generar Script Ollama
  const handleGenerateOllamaScript = () => {
    const script = generateOllamaInstallScript({ primaryModel: selectedOllamaModel });
    setGeneratedOllamaScript(script);
    setIsOllamaGenerated(true);
  };

  // Auto-Conectar PWA a Ollama
  const handleConnectPwaToOllama = () => {
    if (onOpenAiConfigChange) {
      onOpenAiConfigChange({
        endpointUrl: "http://127.0.0.1:11434/v1",
        apiKey: "ollama",
        modelName: selectedOllamaModel
      });
    }
    if (onInferenceProviderChange) {
      onInferenceProviderChange("openai");
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    if (label === "step1") {
      setCopiedStep1(true);
      setTimeout(() => setCopiedStep1(false), 2500);
    } else if (label === "step2") {
      setCopiedStep2(true);
      setTimeout(() => setCopiedStep2(false), 2500);
    } else if (label === "step3") {
      setCopiedStep3(true);
      setTimeout(() => setCopiedStep3(false), 2500);
    } else if (label === "cpp-one") {
      setCopiedCppOneLiner(true);
      setTimeout(() => setCopiedCppOneLiner(false), 2500);
    } else if (label === "cpp-full") {
      setCopiedCppFullScript(true);
      setTimeout(() => setCopiedCppFullScript(false), 2500);
    } else if (label === "ollama-one") {
      setCopiedOllamaOneLiner(true);
      setTimeout(() => setCopiedOllamaOneLiner(false), 2500);
    } else if (label === "ollama-full") {
      setCopiedOllamaFullScript(true);
      setTimeout(() => setCopiedOllamaFullScript(false), 2500);
    } else if (label === "direct-one") {
      setCopiedDirectOneLiner(true);
      setTimeout(() => setCopiedDirectOneLiner(false), 2500);
    }
  };

  return (
    <div id="termux-guide-panel" className="space-y-6">
      {/* Selector de Sub-Solapa: Motor C++ vs Administración Remota vs Ollama Serve */}
      <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-4 shadow-xl backdrop-blur-md">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 p-1 bg-slate-950/80 rounded-xl border border-slate-800 w-full sm:w-auto overflow-x-auto">
            <button
              onClick={() => setPanelTab("termux-cpp")}
              className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all flex items-center justify-center gap-2 shrink-0 ${
                panelTab === "termux-cpp"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Terminal className="w-4 h-4 text-emerald-400" />
              <span>⚡ Motor C++ (3 Pasos / 1 Clic)</span>
            </button>

            <button
              onClick={() => setPanelTab("termux-remote")}
              className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all flex items-center justify-center gap-2 shrink-0 ${
                panelTab === "termux-remote"
                  ? "bg-sky-500/20 text-sky-300 border border-sky-500/50 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Radio className="w-4 h-4 text-sky-400" />
              <span>🛰️ Administración & SSH Remoto</span>
              <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
            </button>

            <button
              onClick={() => setPanelTab("ollama-serve")}
              className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all flex items-center justify-center gap-2 shrink-0 ${
                panelTab === "ollama-serve"
                  ? "bg-purple-500/20 text-purple-300 border border-purple-500/50 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Server className="w-4 h-4 text-purple-400" />
              <span>🦙 Ollama Serve (LLMs)</span>
            </button>

            <button
              onClick={() => setPanelTab("cloud-hands")}
              className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all flex items-center justify-center gap-2 shrink-0 ${
                panelTab === "cloud-hands"
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Cpu className="w-4 h-4 text-cyan-400" />
              <span>🤖 Agente Cloud Hands (Manos & Telemetría)</span>
            </button>

            <button
              onClick={() => setPanelTab("complete-system")}
              className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all flex items-center justify-center gap-2 shrink-0 ${
                panelTab === "complete-system"
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/50 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>🚀 Sistema Completo & Red Local</span>
            </button>

            <button
              onClick={() => setPanelTab("command-control")}
              className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition-all flex items-center justify-center gap-2 shrink-0 ${
                panelTab === "command-control"
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/50 shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
              }`}
            >
              <Terminal className="w-4 h-4 text-amber-400" />
              <span>🎛️ Control de Comandos</span>
            </button>
          </div>

          {/* Enlace o Volver */}
          {onBackToTerminal && (
            <button
              onClick={onBackToTerminal}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-mono transition-all flex items-center gap-1.5 self-end sm:self-auto"
            >
              <Code2 className="w-3.5 h-3.5 text-slate-400" />
              <span>Volver a Consola</span>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SOLAPA AGENTE CLOUD HANDS (MANOS Y TELEMETRÍA REMOTA PARA TERMUX)         */}
      {/* ========================================================================= */}
      {panelTab === "cloud-hands" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <div className="bg-slate-900/90 border border-cyan-500/40 rounded-2xl p-5 shadow-xl backdrop-blur-md relative overflow-hidden">
            <div className="absolute -top-16 -right-16 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 relative z-10">
              <div className="flex items-start gap-3.5">
                <div className="p-3 rounded-xl bg-gradient-to-br from-cyan-500/25 to-blue-500/25 border border-cyan-500/40 text-cyan-300 shadow-inner">
                  <Cpu className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-lg font-bold text-slate-100 font-mono tracking-tight">
                      AGENTE CLOUD HANDS (MANOS Y TELEMETRÍA REMOTA PARA TERMUX)
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center gap-1.5">
                      <Wifi className="w-3 h-3 text-cyan-400" />
                      WebSocket & Remote Execution
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
                    Este agente ultraligero se ejecuta en el Termux del usuario. <span className="font-mono text-cyan-300">No requiere razonamiento local</span> (no descarga modelos pesados). Su única función es proporcionar telemetría en tiempo real del dispositivo y actuar como las <span className="font-mono text-emerald-400">"manos y terminal"</span> de la IA en la nube. A través de WebSocket, la IA en la nube puede ejecutar comandos directamente, instalar dependencias, crear código y gestionar archivos de forma remota y segura.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-4 pt-4 border-t border-slate-800">
              <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-slate-300 flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-cyan-400" />
                    Comando de Instalación de 1 Clic (One-Liner):
                  </span>
                  <button
                    onClick={() => {
                      copyToClipboard(cloudAgentOneLiner, "cloud-one-liner");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-xs font-mono transition-all flex items-center gap-1.5"
                  >
                    {copiedCloudOneLiner ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCloudOneLiner ? "¡Copiado!" : "Copiar Comando"}</span>
                  </button>
                </div>
                <div className="bg-slate-900 px-4 py-3 rounded-lg border border-slate-800 text-xs font-mono text-cyan-300 select-all overflow-x-auto">
                  {cloudAgentOneLiner}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => {
                    const s = generateTermuxCloudHandsAgentScript({ serverOrigin: origin });
                    setGeneratedCloudAgentScript(s);
                    copyToClipboard(s, "cloud-full");
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-mono transition-all flex items-center gap-2"
                >
                  <Copy className="w-4 h-4 text-slate-400" />
                  <span>{copiedCloudFullScript ? "¡Script Completo Copiado!" : "Copiar Código Python & Bash"}</span>
                </button>

                <button
                  onClick={() => {
                    downloadCloudHandsInstallerFile();
                  }}
                  className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs font-mono transition-all flex items-center gap-2 shadow-lg shadow-cyan-950/50"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar install_cloud_hands_agent.sh</span>
                </button>

                <button
                  onClick={() => {
                    if (!generatedCloudAgentScript) {
                      setGeneratedCloudAgentScript(generateTermuxCloudHandsAgentScript({ serverOrigin: origin }));
                    }
                    setShowCloudCodePreview(!showCloudCodePreview);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700 text-xs font-mono transition-all flex items-center gap-2 ml-auto"
                >
                  <Code2 className="w-4 h-4 text-cyan-400" />
                  <span>{showCloudCodePreview ? "Ocultar Código" : "Inspeccionar Código Agente"}</span>
                  {showCloudCodePreview ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>

              {showCloudCodePreview && (
                <div className="mt-3 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden text-xs font-mono">
                  <pre className="p-4 max-h-96 overflow-y-auto text-cyan-300/90 leading-relaxed select-all">
                    {generatedCloudAgentScript || generateTermuxCloudHandsAgentScript({ serverOrigin: origin })}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {panelTab === "command-control" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          <TermuxCommandControlPanel />
        </div>
      )}

      {/* ========================================================================= */}
      {/* SOLAPA SISTEMA COMPLETO Y RED LOCAL (AUTO-INSTALADOR TODO-EN-UNO TERMUX)  */}
      {/* ========================================================================= */}
      {panelTab === "complete-system" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Header Banner Complete System */}
          <div className="bg-slate-900/90 border border-amber-500/40 rounded-2xl p-5 shadow-xl backdrop-blur-md relative overflow-hidden">
            <div className="absolute -top-16 -right-16 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 relative z-10">
              <div className="flex items-start gap-3.5">
                <div className="p-3 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 border border-amber-500/40 text-amber-300 shadow-inner">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-lg font-bold text-slate-100 font-mono tracking-tight">
                      AUTO-INSTALADOR DEL SISTEMA COMPLETO Y COMPARTIDO EN TERMUX
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
                      <Globe className="w-3 h-3 text-amber-400" />
                      Inferencia Compartida en Red Local
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
                    Genera un script maestro de auto-instalación (<span className="font-mono text-amber-300">auto_install_complete_system.sh</span>) que despliega en Termux la infraestructura completa:
                    Node.js, Clang C++, Motor Cognitivo (puerto 8080), Ollama Local con <span className="font-mono text-emerald-400">OLLAMA_ORIGINS="*"</span> (puerto 11434 para compartir inferencia con otros dispositivos del hogar o red Wi-Fi), y la interfaz gráfica web full-stack (puerto 3000).
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Panel Principal Generador de Script Completo */}
          <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-orange-950/40 border-2 border-amber-500/40 rounded-2xl p-6 shadow-2xl relative overflow-hidden space-y-5">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
              <div className="space-y-1.5 text-center sm:text-left">
                <h3 className="text-base font-bold text-slate-100 flex items-center justify-center sm:justify-start gap-2">
                  <Zap className="w-5 h-5 text-amber-400 fill-amber-400/20" />
                  Script Maestro de Auto-Instalación Integral
                </h3>
                <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
                  Con un solo comando o clic, configura todo en tu dispositivo Termux para que empiece a funcionar la interfaz gráfica, el motor cognitivo y el servidor de inferencia compartido localmente.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                <button
                  id="btn-generar-script-completo"
                  onClick={handleGenerateCompleteScript}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-slate-950 font-bold text-sm font-mono shadow-lg shadow-amber-950/50 active:scale-95 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <Zap className="w-4 h-4 text-slate-950" />
                  <span>{isCompleteGenerated ? "Regenerar Script Completo" : "Generar script completo"}</span>
                </button>

                {isCompleteGenerated && (
                  <button
                    onClick={() => downloadCompleteSystemInstallerFile()}
                    className="w-full sm:w-auto px-5 py-3.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 text-amber-300 border border-amber-500/40 font-mono text-xs font-semibold shadow-md transition-all flex items-center justify-center gap-2"
                    title="Descargar auto_install_complete_system.sh"
                  >
                    <Download className="w-4 h-4" />
                    <span>Descargar .sh</span>
                  </button>
                )}
              </div>
            </div>

            {/* Comando de 1 Clic Directo e Instalador */}
            <div className="bg-slate-950/90 border border-amber-500/30 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-bold text-slate-200 font-mono">
                    Comando de 1 Clic para Instalar Todo en Termux:
                  </span>
                </div>
                <span className="text-[10px] font-mono text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                  Infra + UI + Inferencia Compartida
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 bg-slate-900/90 p-2.5 rounded-lg border border-slate-800 font-mono text-xs text-amber-300 overflow-x-auto">
                <code className="whitespace-nowrap select-all">{completeSystemOneLiner}</code>
                <button
                  onClick={() => copyToClipboard(completeSystemOneLiner, "direct-one")}
                  className="px-3 py-1.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-mono transition-all flex items-center gap-1.5 shrink-0"
                >
                  {copiedDirectOneLiner ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>¡Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Los 3 Scripts Simples Solicitados (Preparación -> Creación -> Ejecución) */}
            <div className="bg-slate-950/90 border border-cyan-500/30 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  <span className="text-xs font-bold text-slate-200 font-mono">
                    Método Modular en 3 Scripts Simples (Recomendado para Termux):
                  </span>
                </div>
                <span className="text-[10px] font-mono text-cyan-300 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                  Paso a Paso
                </span>
              </div>
              
              <div className="space-y-2 text-xs font-mono">
                {/* Script 1 */}
                <div className="flex items-center justify-between gap-3 bg-slate-900/90 p-2.5 rounded-lg border border-slate-800 text-cyan-300">
                  <div className="truncate">
                    <span className="text-slate-400 font-bold mr-2">1. Prep:</span>
                    <code className="select-all">curl -sL '{origin}/script1.sh' | bash</code>
                  </div>
                  <button
                    onClick={() => copyToClipboard(`curl -sL '${origin}/script1.sh' | bash`, "s1")}
                    className="px-2.5 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 shrink-0"
                  >
                    Copiar
                  </button>
                </div>

                {/* Script 2 */}
                <div className="flex items-center justify-between gap-3 bg-slate-900/90 p-2.5 rounded-lg border border-slate-800 text-cyan-300">
                  <div className="truncate">
                    <span className="text-slate-400 font-bold mr-2">2. Crea Archivo & Código:</span>
                    <code className="select-all">curl -sL '${origin}/script2.sh' | bash</code>
                  </div>
                  <button
                    onClick={() => copyToClipboard(`curl -sL '${origin}/script2.sh' | bash`, "s2")}
                    className="px-2.5 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 shrink-0"
                  >
                    Copiar
                  </button>
                </div>

                {/* Script 3 */}
                <div className="flex items-center justify-between gap-3 bg-slate-900/90 p-2.5 rounded-lg border border-slate-800 text-cyan-300">
                  <div className="truncate">
                    <span className="text-slate-400 font-bold mr-2">3. Permisos & Ejecución:</span>
                    <code className="select-all">curl -sL '${origin}/script3.sh' | bash</code>
                  </div>
                  <button
                    onClick={() => copyToClipboard(`curl -sL '${origin}/script3.sh' | bash`, "s3")}
                    className="px-2.5 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 shrink-0"
                  >
                    Copiar
                  </button>
                </div>
              </div>
            </div>

            {/* SECCIÓN ESPECIAL: CLONACIÓN Y SISTEMA FULL-STACK COMPLETO EN TERMUX */}
            <div className="bg-gradient-to-r from-purple-950/40 via-slate-900 to-indigo-950/40 border-2 border-purple-500/40 rounded-2xl p-5 shadow-xl space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Globe className="w-5 h-5 text-purple-400" />
                  <h4 className="text-sm font-bold text-slate-100 font-mono">
                    Clonación Completa y Backend + UI Web en Termux (Mismas Capacidades Cloud)
                  </h4>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">
                  Full-Stack Local
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Este conjunto de 3 scripts clona el repositorio completo del sistema cloud, instala el servidor Express, compila el motor C++ y arranca la interfaz gráfica web en Termux, permitiendo usar modelos locales (Ollama) y de borde con la misma potencia.
              </p>

              <div className="space-y-2 text-xs font-mono">
                {/* Full Script 1 */}
                <div className="flex items-center justify-between gap-3 bg-slate-900/90 p-2.5 rounded-lg border border-purple-500/30 text-purple-300">
                  <div className="truncate">
                    <span className="text-slate-400 font-bold mr-2">Full 1 (Prep):</span>
                    <code className="select-all">curl -sL '{origin}/full-script1.sh' | bash</code>
                  </div>
                  <button
                    onClick={() => copyToClipboard(`curl -sL '${origin}/full-script1.sh' | bash`, "fs1")}
                    className="px-2.5 py-1 rounded bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 shrink-0"
                  >
                    Copiar
                  </button>
                </div>

                {/* Full Script 2 */}
                <div className="flex items-center justify-between gap-3 bg-slate-900/90 p-2.5 rounded-lg border border-purple-500/30 text-purple-300">
                  <div className="truncate">
                    <span className="text-slate-400 font-bold mr-2">Full 2 (Clone & Build):</span>
                    <code className="select-all">curl -sL '{origin}/full-script2.sh' | bash</code>
                  </div>
                  <button
                    onClick={() => copyToClipboard(`curl -sL '${origin}/full-script2.sh' | bash`, "fs2")}
                    className="px-2.5 py-1 rounded bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 shrink-0"
                  >
                    Copiar
                  </button>
                </div>

                {/* Full Script 3 */}
                <div className="flex items-center justify-between gap-3 bg-slate-900/90 p-2.5 rounded-lg border border-purple-500/30 text-purple-300">
                  <div className="truncate">
                    <span className="text-slate-400 font-bold mr-2">Full 3 (Run UI + C++ + Ollama):</span>
                    <code className="select-all">curl -sL '{origin}/full-script3.sh' | bash</code>
                  </div>
                  <button
                    onClick={() => copyToClipboard(`curl -sL '${origin}/full-script3.sh' | bash`, "fs3")}
                    className="px-2.5 py-1 rounded bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 shrink-0"
                  >
                    Copiar
                  </button>
                </div>
              </div>
            </div>

            {/* Acciones si ya está generado el script completo */}
            {isCompleteGenerated && (
              <div className="pt-2 flex flex-wrap items-center gap-2.5 animate-in fade-in duration-300">
                <button
                  onClick={() => copyToClipboard(generatedCompleteScript, "cpp-full")}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-xs font-mono transition-all flex items-center gap-2"
                >
                  {copiedCppFullScript ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>¡Script Completo Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      <span>Copiar Código Completo del Script</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => setShowCompleteCodePreview(!showCompleteCodePreview)}
                  className="px-4 py-2 rounded-lg bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700 text-xs font-mono transition-all flex items-center gap-2 ml-auto"
                >
                  <Code2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>{showCompleteCodePreview ? "Ocultar Código" : "Inspeccionar Código del Script Maestro"}</span>
                  {showCompleteCodePreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}

            {/* Código Preview */}
            {showCompleteCodePreview && isCompleteGenerated && (
              <div className="mt-3 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden text-xs font-mono">
                <div className="bg-slate-900/90 px-4 py-2 border-b border-slate-800 flex items-center justify-between text-slate-400 text-[11px]">
                  <span>auto_install_complete_system.sh (~{(generatedCompleteScript.length / 1024).toFixed(1)} KB)</span>
                  <span>Ollama Local + Motor C++ 8080 + UI 3000</span>
                </div>
                <pre className="p-4 max-h-96 overflow-y-auto text-amber-300/90 leading-relaxed select-all">
                  {generatedCompleteScript}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SOLAPA OLLAMA SERVE (MODELOS PEQUEÑOS EN STREAMING PARA PWA) */}
      {/* ========================================================================= */}
      {panelTab === "ollama-serve" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Header Banner Ollama */}
          <div className="bg-slate-900/90 border border-purple-500/40 rounded-2xl p-5 shadow-xl backdrop-blur-md relative overflow-hidden">
            <div className="absolute -top-16 -right-16 w-64 h-64 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 relative z-10">
              <div className="flex items-start gap-3.5">
                <div className="p-3 rounded-xl bg-gradient-to-br from-purple-500/20 to-indigo-500/20 border border-purple-500/40 text-purple-300 shadow-inner">
                  <Server className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-lg font-bold text-slate-100 font-mono tracking-tight">
                      AUTO-INSTALADOR Y SERVIDOR OLLAMA EN STREAMING
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-purple-500/20 text-purple-300 border border-purple-500/30 flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3 text-purple-400" />
                      Inferencia PWA Local
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
                    Instala <span className="font-mono text-purple-300 font-semibold">ollama serve</span> en tu dispositivo Android (Termux), Linux o Mac.
                    Configura automáticamente CORS (<span className="font-mono text-emerald-400">OLLAMA_ORIGINS="*"</span>) y puerto (<span className="font-mono text-emerald-400">127.0.0.1:11434</span>) para transmitir respuestas en tiempo real directamente a la PWA.
                  </p>
                </div>
              </div>

              {/* Status Indicator Ollama */}
              <div className="flex items-center gap-2 self-stretch sm:self-auto justify-between sm:justify-end">
                <div className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-mono transition-all ${
                  ollamaConnected
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 shadow-sm shadow-emerald-500/10"
                    : "bg-slate-800/80 border-slate-700 text-slate-400"
                }`}>
                  {ollamaConnected ? (
                    <>
                      <Wifi className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                      <span>OLLAMA ACTIVO {ollamaLatency ? `(${ollamaLatency}ms)` : ""}</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3.5 h-3.5 text-slate-500" />
                      <span>OLLAMA INACTIVO (127.0.0.1:11434)</span>
                    </>
                  )}
                  <button
                    onClick={checkOllamaStatus}
                    disabled={isCheckingOllama}
                    title="Comprobar Ollama"
                    className="ml-1 p-1 hover:text-slate-200 transition-colors"
                  >
                    <RefreshCw className={`w-3 h-3 ${isCheckingOllama ? "animate-spin text-purple-400" : ""}`} />
                  </button>
                </div>
              </div>
            </div>

            {/* Sub-banner con modelos detectados si Ollama está activo */}
            {ollamaConnected && ollamaModels.length > 0 && (
              <div className="mt-4 pt-3 border-t border-slate-800 flex items-center gap-2 flex-wrap text-xs font-mono">
                <span className="text-slate-400 font-bold">Modelos listos en Ollama local:</span>
                {ollamaModels.map((m, idx) => (
                  <span key={idx} className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40">
                    {m}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* SELECTOR DE MODELOS PEQUEÑOS SUGERIDOS */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-200 font-mono flex items-center gap-2">
                <Box className="w-4 h-4 text-purple-400" />
                SELECCIONA EL MODELO COMPACTO SUGERIDO
              </h3>
              <span className="text-xs text-slate-400 font-mono">Optimizado para PWA y Móvil</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {RECOMMENDED_SMALL_MODELS.map((model) => {
                const isSelected = selectedOllamaModel === model.id;
                return (
                  <div
                    key={model.id}
                    onClick={() => setSelectedOllamaModel(model.id)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between space-y-2 ${
                      isSelected
                        ? "bg-purple-950/50 border-purple-500 text-slate-100 shadow-md shadow-purple-950/50"
                        : "bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-xs text-purple-300 flex items-center gap-1.5">
                          {model.name}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono border border-slate-700">
                          {model.size}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1.5 leading-relaxed">
                        {model.desc}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/60 text-[10px] font-mono">
                      <span className="text-slate-500">{model.id}</span>
                      {isSelected ? (
                        <span className="text-emerald-400 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Seleccionado
                        </span>
                      ) : (
                        <span className="text-slate-500">Haz clic para elegir</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* PANEL PRINCIPAL GENERADOR DE SCRIPT PARA OLLAMA SERVE */}
          <div className="bg-gradient-to-r from-purple-950/40 via-slate-900 to-indigo-950/40 border-2 border-purple-500/40 rounded-2xl p-6 shadow-2xl relative overflow-hidden space-y-5">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
              <div className="space-y-1.5 text-center sm:text-left">
                <h3 className="text-base font-bold text-slate-100 flex items-center justify-center sm:justify-start gap-2">
                  <Zap className="w-5 h-5 text-purple-400 fill-purple-400/20" />
                  Generador Automatizado de Script Ollama Serve
                </h3>
                <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
                  Crea un script shell <span className="font-mono text-purple-300 font-semibold">install_ollama_serve.sh</span> que instala Ollama, configura CORS (<span className="font-mono text-emerald-400">OLLAMA_ORIGINS="*"</span>), inicia el demonio y descarga <span className="font-mono text-purple-300 font-bold">{selectedOllamaModel}</span>.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                <button
                  id="btn-generar-script-ollama"
                  onClick={handleGenerateOllamaScript}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-sm font-mono shadow-lg shadow-purple-950/50 active:scale-95 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                >
                  <Zap className="w-4 h-4 text-amber-300" />
                  <span>{isOllamaGenerated ? "Regenerar Script Ollama" : "Generar script para Ollama"}</span>
                </button>

                {isOllamaGenerated && (
                  <button
                    onClick={() => downloadOllamaInstallerFile("install_ollama_serve.sh", { primaryModel: selectedOllamaModel })}
                    className="w-full sm:w-auto px-5 py-3.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 text-purple-300 border border-purple-500/40 font-mono text-xs font-semibold shadow-md transition-all flex items-center justify-center gap-2"
                    title="Descargar install_ollama_serve.sh"
                  >
                    <Download className="w-4 h-4" />
                    <span>Descargar .sh</span>
                  </button>
                )}

                {/* Botón de Auto-Conexión Directa */}
                {onInferenceProviderChange && (
                  <button
                    onClick={handleConnectPwaToOllama}
                    className="w-full sm:w-auto px-5 py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-mono text-xs font-bold shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                    title="Configurar el proveedor OpenAI a http://127.0.0.1:11434/v1 en la PWA"
                  >
                    <Globe className="w-4 h-4 text-slate-950" />
                    <span>⚡ Auto-Conectar PWA</span>
                  </button>
                )}
              </div>
            </div>

            {/* Despliegue de Comandos y Script para Ollama */}
            {isOllamaGenerated && (
              <div className="pt-4 border-t border-slate-700/80 space-y-4 animate-in fade-in duration-300">
                {/* Comando 1-Clic */}
                <div className="bg-slate-950/90 border border-purple-500/30 rounded-xl p-4">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <Terminal className="w-4 h-4 text-purple-400" />
                      <span className="text-xs font-bold text-slate-200 font-mono">
                        Comando de 1 Clic (Copiar y Pegar en Termux/Linux):
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/20">
                      Auto-Desatendido
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 bg-slate-900/90 p-2.5 rounded-lg border border-slate-800 font-mono text-xs text-purple-300 overflow-x-auto">
                    <code className="whitespace-nowrap select-all">{ollamaOneLiner}</code>
                    <button
                      onClick={() => copyToClipboard(ollamaOneLiner, "ollama-one")}
                      className="px-3 py-1.5 rounded-md bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 text-xs font-mono transition-all flex items-center gap-1.5 shrink-0"
                    >
                      {copiedOllamaOneLiner ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>¡Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Acciones Secundarias */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => copyToClipboard(generatedOllamaScript, "ollama-full")}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-xs font-mono transition-all flex items-center gap-2"
                  >
                    {copiedOllamaFullScript ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>¡Script Ollama Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                        <span>Copiar Script Completo Ollama</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => setShowOllamaCodePreview(!showOllamaCodePreview)}
                    className="px-4 py-2 rounded-lg bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700 text-xs font-mono transition-all flex items-center gap-2 ml-auto"
                  >
                    <Code2 className="w-3.5 h-3.5 text-purple-400" />
                    <span>{showOllamaCodePreview ? "Ocultar Script Ollama" : "Inspeccionar Código Script Ollama"}</span>
                    {showOllamaCodePreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Código Script Ollama */}
                {showOllamaCodePreview && (
                  <div className="mt-3 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden text-xs font-mono">
                    <div className="bg-slate-900/90 px-4 py-2 border-b border-slate-800 flex items-center justify-between text-slate-400 text-[11px]">
                      <span>install_ollama_serve.sh (~{(generatedOllamaScript.length / 1024).toFixed(1)} KB)</span>
                      <span>Modelo: {selectedOllamaModel} • Port: 11434 • CORS: *</span>
                    </div>
                    <pre className="p-4 max-h-96 overflow-y-auto text-purple-300/90 leading-relaxed select-all">
                      {generatedOllamaScript}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SOLAPA MOTOR C++ NATIVO EN TERMUX (127.0.0.1:8080) - 3 PASOS O TODO-EN-UNO */}
      {/* ========================================================================= */}
      {panelTab === "termux-cpp" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Banner Principal C++ */}
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-5 shadow-xl backdrop-blur-md relative overflow-hidden">
            <div className="absolute -top-16 -right-16 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 relative z-10">
              <div className="flex items-start gap-3.5">
                <div className="p-3 rounded-xl bg-gradient-to-br from-emerald-500/20 to-sky-500/20 border border-emerald-500/40 text-emerald-400 shadow-inner">
                  <Terminal className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-lg font-bold text-slate-100 font-mono tracking-tight">
                      INSTALACIÓN DEL MOTOR C++ NATIVO & MEDIADOR DE OLLAMA EN TERMUX
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3 text-emerald-400" />
                      Mediación Soberana Ollama (11434)
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
                    Despliega el motor cognitivo C++ como <strong>guardián y mediador local de Ollama Serve</strong>.
                    La consulta de la nube viaja por WebSocket hacia el motor C++ (<code>ws://127.0.0.1:8080/ws</code>).
                    El motor C++ la traslada en loopback a Ollama (<code>http://127.0.0.1:11434</code>).
                    <strong className="text-emerald-400"> Ollama nunca se conecta directamente a la nube</strong>:
                    el motor C++ filtra la inferencia por sus 11 filtros de aumento de calidad (SNN 250 neuronas, álgebra cuaterniónica 4D, reducción de alucinaciones) y devuelve la respuesta por WebSocket.
                  </p>
                </div>
              </div>

              {/* Estado C++ */}
              <div className="flex items-center gap-2 flex-wrap self-stretch sm:self-auto justify-between sm:justify-end">
                <button
                  onClick={() => setShowDebugModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-mono font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                  title="Depurar tramas WebSocket y copiar logs de error"
                >
                  <Bug className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                  <span>Depurar Trazas WS</span>
                </button>

                <div className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-mono transition-all ${
                  cppEngineConnected
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 shadow-sm shadow-emerald-500/10"
                    : "bg-slate-800/80 border-slate-700 text-slate-400"
                }`}>
                  {cppEngineConnected ? (
                    <>
                      <Wifi className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                      <span>MOTOR C++ ACTIVO {cppEngineLatency ? `(${cppEngineLatency}ms)` : ""}</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3.5 h-3.5 text-slate-500" />
                      <span>ESPERANDO MOTOR (127.0.0.1:8080)</span>
                    </>
                  )}
                  <button
                    onClick={checkCppEngineStatus}
                    disabled={isCheckingCpp}
                    title="Comprobar conexión"
                    className="ml-1 p-1 hover:text-slate-200 transition-colors"
                  >
                    <RefreshCw className={`w-3 h-3 ${isCheckingCpp ? "animate-spin text-emerald-400" : ""}`} />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Selector de Modo de Instalación: 3 Pasos vs Todo-en-Uno */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900/60 p-3 rounded-2xl border border-slate-800">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-mono font-bold text-slate-200">
                Selecciona la modalidad de instalación:
              </span>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => setCppInstallMode("modular-3-steps")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all flex items-center gap-1.5 ${
                  cppInstallMode === "modular-3-steps"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>3 Scripts Modulares (Paso a Paso)</span>
              </button>

              <button
                onClick={() => setCppInstallMode("all-in-one")}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-all flex items-center gap-1.5 ${
                  cppInstallMode === "all-in-one"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Terminal className="w-3.5 h-3.5 text-sky-400" />
                <span>Todo-en-Uno (1 Sola Línea)</span>
              </button>
            </div>
          </div>

          {/* ================================================================= */}
          {/* MODALIDAD 1: 3 SCRIPTS MODULARES PASO A PASO                     */}
          {/* ================================================================= */}
          {cppInstallMode === "modular-3-steps" && (
            <div className="space-y-4">
              {/* PASO 1 */}
              <div className="bg-slate-900/95 border border-emerald-500/30 rounded-2xl p-5 shadow-xl space-y-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 flex items-center justify-center font-mono font-black text-sm">
                      1
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-100 font-mono flex items-center gap-2">
                        <span>PASO 1: Preparación del Entorno y Auditoría Inteligente</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                          Auditoría de Paquetes
                        </span>
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Analiza qué herramientas ya están en tu Termux (Clang, CMake, Make, Git, etc.). Instala <strong className="text-slate-300">únicamente lo que falta</strong> y activa <code>termux-wake-lock</code>.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <button
                      onClick={() => downloadTermuxScriptFile(1)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-mono flex items-center gap-1.5 transition-all"
                      title="Descargar 1_preparar_entorno.sh"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-400" />
                      <span>Descargar .sh</span>
                    </button>
                    <button
                      onClick={() => setShowStep1Preview(!showStep1Preview)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-mono flex items-center gap-1 transition-all"
                    >
                      <Code2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>{showStep1Preview ? "Ocultar" : "Ver Código"}</span>
                    </button>
                  </div>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex items-center justify-between gap-3 font-mono text-xs text-emerald-300 overflow-x-auto">
                  <code className="whitespace-nowrap select-all">{step1OneLiner}</code>
                  <button
                    onClick={() => copyToClipboard(step1OneLiner, "step1")}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-mono font-bold transition-all flex items-center gap-1.5 shrink-0"
                  >
                    {copiedStep1 ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedStep1 ? "¡Copiado!" : "Copiar Paso 1"}</span>
                  </button>
                </div>

                {showStep1Preview && (
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 max-h-60 overflow-y-auto text-xs font-mono text-slate-300 select-all">
                    <pre>{generateTermuxStep1Script()}</pre>
                  </div>
                )}
              </div>

              {/* PASO 2 */}
              <div className="bg-slate-900/95 border border-sky-500/30 rounded-2xl p-5 shadow-xl space-y-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-500/40 text-sky-300 flex items-center justify-center font-mono font-black text-sm">
                      2
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-100 font-mono flex items-center gap-2">
                        <span>PASO 2: Creación de Archivos y Código Fuente C++</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/30">
                          cognitive_engine.cpp + scripts
                        </span>
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Crea el directorio <code>$HOME/cognitive_engine_termux</code>, inyecta el código C++ nativo completo y genera los scripts auxiliares (<code>start.sh</code>, <code>stop.sh</code>, <code>status.sh</code>).
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <button
                      onClick={() => downloadTermuxScriptFile(2)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-mono flex items-center gap-1.5 transition-all"
                      title="Descargar 2_crear_codigo.sh"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-400" />
                      <span>Descargar .sh</span>
                    </button>
                    <button
                      onClick={() => setShowStep2Preview(!showStep2Preview)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-mono flex items-center gap-1 transition-all"
                    >
                      <Code2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>{showStep2Preview ? "Ocultar" : "Ver Código"}</span>
                    </button>
                  </div>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex items-center justify-between gap-3 font-mono text-xs text-sky-300 overflow-x-auto">
                  <code className="whitespace-nowrap select-all">{step2OneLiner}</code>
                  <button
                    onClick={() => copyToClipboard(step2OneLiner, "step2")}
                    className="px-3.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-500/40 text-xs font-mono font-bold transition-all flex items-center gap-1.5 shrink-0"
                  >
                    {copiedStep2 ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedStep2 ? "¡Copiado!" : "Copiar Paso 2"}</span>
                  </button>
                </div>

                {showStep2Preview && (
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 max-h-60 overflow-y-auto text-xs font-mono text-slate-300 select-all">
                    <pre>{generateTermuxStep2Script()}</pre>
                  </div>
                )}
              </div>

              {/* PASO 3 */}
              <div className="bg-slate-900/95 border border-purple-500/30 rounded-2xl p-5 shadow-xl space-y-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-purple-500/20 border border-purple-500/40 text-purple-300 flex items-center justify-center font-mono font-black text-sm">
                      3
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-100 font-mono flex items-center gap-2">
                        <span>PASO 3: Permisos de Ejecución, Compilación Clang y Arranque</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/30">
                          clang++ -O3 -pthread
                        </span>
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Aplica <code>chmod +x</code> a los scripts, compila el binario C++ a máxima optimización (-O3 multihilo) y pone a correr el motor en segundo plano en <code>127.0.0.1:8080</code>.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <button
                      onClick={() => downloadTermuxScriptFile(3)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-mono flex items-center gap-1.5 transition-all"
                      title="Descargar 3_compilar_y_ejecutar.sh"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-400" />
                      <span>Descargar .sh</span>
                    </button>
                    <button
                      onClick={() => setShowStep3Preview(!showStep3Preview)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-mono flex items-center gap-1 transition-all"
                    >
                      <Code2 className="w-3.5 h-3.5 text-purple-400" />
                      <span>{showStep3Preview ? "Ocultar" : "Ver Código"}</span>
                    </button>
                  </div>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex items-center justify-between gap-3 font-mono text-xs text-purple-300 overflow-x-auto">
                  <code className="whitespace-nowrap select-all">{step3OneLiner}</code>
                  <button
                    onClick={() => copyToClipboard(step3OneLiner, "step3")}
                    className="px-3.5 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 text-xs font-mono font-bold transition-all flex items-center gap-1.5 shrink-0"
                  >
                    {copiedStep3 ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedStep3 ? "¡Copiado!" : "Copiar Paso 3"}</span>
                  </button>
                </div>

                {showStep3Preview && (
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 max-h-60 overflow-y-auto text-xs font-mono text-slate-300 select-all">
                    <pre>{generateTermuxStep3Script()}</pre>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* MODALIDAD 2: INSTALACIÓN INTEGRAL TODO-EN-UNO                     */}
          {/* ================================================================= */}
          {cppInstallMode === "all-in-one" && (
            <div className="bg-gradient-to-r from-emerald-950/40 via-slate-900 to-sky-950/40 border-2 border-emerald-500/40 rounded-2xl p-6 shadow-2xl relative overflow-hidden space-y-4">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="space-y-1.5 text-center sm:text-left">
                  <h3 className="text-base font-bold text-slate-100 flex items-center justify-center sm:justify-start gap-2">
                    <Zap className="w-5 h-5 text-amber-400 fill-amber-400/20" />
                    Script Automatizado Todo-en-Uno para Termux
                  </h3>
                  <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
                    Si prefieres no ejecutar los pasos 1, 2 y 3 por separado, este comando único concatena los 3 pasos de forma totalmente desatendida y automática.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                  <button
                    onClick={handleGenerateCppScript}
                    className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-sm font-mono shadow-lg shadow-emerald-500/25 active:scale-95 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    <Zap className="w-4 h-4 text-slate-950" />
                    <span>{isCppGenerated ? "Regenerar Script Completo" : "Generar Script Todo-en-Uno"}</span>
                  </button>

                  <button
                    onClick={() => downloadTermuxInstallerFile()}
                    className="w-full sm:w-auto px-5 py-3.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 text-emerald-400 border border-emerald-500/40 font-mono text-xs font-semibold shadow-md transition-all flex items-center justify-center gap-2"
                    title="Descargar archivo install_termux_agi.sh"
                  >
                    <Download className="w-4 h-4" />
                    <span>Descargar .sh</span>
                  </button>
                </div>
              </div>

              {/* Panel Desplegable Todo-en-Uno */}
              <div className="mt-4 pt-4 border-t border-slate-700/80 space-y-4">
                {/* Diagrama de Flujo de Mediación Soberana */}
                <div className="bg-slate-950/80 border border-emerald-500/20 rounded-xl p-3.5 text-xs font-mono space-y-2">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Arquitectura de Flujo Protegido (Ollama Aislado de la Nube):</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] text-slate-300">
                    <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                      <strong className="text-sky-400 block mb-1">1. Nube / PWA</strong>
                      Consulta enviada por WebSocket nativo RFC 6455 hacia <code>ws://127.0.0.1:8080/ws</code>.
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-900 border border-emerald-500/40">
                      <strong className="text-emerald-400 block mb-1">2. Motor C++ (Mediador)</strong>
                      Traslada la pregunta localmente a Ollama (<code>127.0.0.1:11434</code>). Ollama <strong>nunca</strong> toca la nube.
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-900 border border-purple-500/40">
                      <strong className="text-purple-400 block mb-1">3. Filtros y Respuesta</strong>
                      El C++ pasa la inferencia por 11 filtros de calidad (SNN 250, Cuaterniones 4D) y la devuelve vía WebSocket.
                    </div>
                  </div>
                </div>

                {/* Explicación y Métodos Infalibles de Ejecución */}
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 text-xs font-mono space-y-2.5">
                  <div className="flex items-center gap-2 text-amber-300 font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>¿Por qué curl da error `&lt;!doctype html&gt;` en Termux?</span>
                  </div>
                  <p className="text-slate-300 leading-relaxed text-[11px]">
                    Los servidores Cloud Run de Google AI Studio protegen las URLs públicas con una comprobación de cookies de sesión (<code>__cookie_check.html</code>). Como Termux no tiene tus credenciales de navegador, <code>curl</code> descarga la pantalla de autenticación HTML de Google en vez del script.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <div className="p-2.5 rounded-lg bg-slate-900/90 border border-emerald-500/30">
                      <strong className="text-emerald-400 block mb-1">Método A: Descarga en 1 Clic (Recomendado)</strong>
                      <span className="text-[11px] text-slate-300 block mb-1.5">
                        Pulsa el botón verde <strong>"Descargar .sh"</strong> de arriba. Luego en Termux ejecuta:
                      </span>
                      <code className="text-[10px] bg-slate-950 px-2 py-1 rounded text-emerald-300 block font-mono select-all">
                        bash /sdcard/Download/install_termux_agi.sh
                      </code>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-900/90 border border-sky-500/30">
                      <strong className="text-sky-400 block mb-1">Método B: Portapapeles Android</strong>
                      <span className="text-[11px] text-slate-300 block mb-1.5">
                        Pulsa <strong>"Copiar Código del Script Completo"</strong> y en Termux ejecuta:
                      </span>
                      <code className="text-[10px] bg-slate-950 px-2 py-1 rounded text-sky-300 block font-mono select-all">
                        termux-clipboard-get &gt; install.sh &amp;&amp; bash install.sh
                      </code>
                    </div>
                  </div>
                </div>

                {/* Opción A: Comando Directo en 1 sola línea desde la nube */}
                <div className="bg-slate-950/90 border border-emerald-500/40 rounded-xl p-4 shadow-md">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <Zap className="w-4 h-4 text-emerald-400" />
                      <span className="text-xs font-bold text-slate-200 font-mono">
                        Comando Rápido desde la Nube (Copiar y pegar en Termux):
                      </span>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono">
                      Recomendado
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 bg-slate-900/90 p-2.5 rounded-lg border border-slate-800 font-mono text-xs text-emerald-300 overflow-x-auto">
                    <code className="whitespace-nowrap select-all">{directInstallOneLiner}</code>
                    <button
                      onClick={() => copyToClipboard(directInstallOneLiner, "direct-one")}
                      className="px-3 py-1.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-mono transition-all flex items-center gap-1.5 shrink-0"
                    >
                      {copiedDirectOneLiner ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>¡Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Opción B: Con bash -c download-script */}
                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <Terminal className="w-3.5 h-3.5 text-slate-400" />
                      <span className="text-xs text-slate-300 font-mono">
                        Comando Alternativo (vía API endpoint):
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 bg-slate-900/90 p-2 rounded-lg border border-slate-800 font-mono text-xs text-slate-300 overflow-x-auto">
                    <code className="whitespace-nowrap select-all">{cppOneLiner}</code>
                    <button
                      onClick={() => copyToClipboard(cppOneLiner, "cpp-one")}
                      className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-mono transition-all flex items-center gap-1.5 shrink-0"
                    >
                      {copiedCppOneLiner ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>¡Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={() => {
                      if (!generatedCppScript) {
                        const s = generateTermuxInstallScript();
                        setGeneratedCppScript(s);
                        copyToClipboard(s, "cpp-full");
                      } else {
                        copyToClipboard(generatedCppScript, "cpp-full");
                      }
                    }}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-xs font-mono transition-all flex items-center gap-2"
                  >
                    {copiedCppFullScript ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>¡Script Completo Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-400" />
                        <span>Copiar Código del Script Completo</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      if (!generatedCppScript) {
                        setGeneratedCppScript(generateTermuxInstallScript());
                      }
                      setShowCppCodePreview(!showCppCodePreview);
                    }}
                    className="px-4 py-2 rounded-lg bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700 text-xs font-mono transition-all flex items-center gap-2 ml-auto"
                  >
                    <Code2 className="w-3.5 h-3.5 text-sky-400" />
                    <span>{showCppCodePreview ? "Ocultar Script" : "Inspeccionar Código Completo"}</span>
                    {showCppCodePreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {showCppCodePreview && (
                  <div className="mt-3 rounded-xl bg-slate-950 border border-slate-800 overflow-hidden text-xs font-mono">
                    <pre className="p-4 max-h-96 overflow-y-auto text-emerald-300/90 leading-relaxed select-all">
                      {generatedCppScript || generateTermuxInstallScript()}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SOLAPA ADMINISTRACIÓN REMOTA Y TÚNEL SSH (NUBE ⇄ TERMUX)                 */}
      {/* ========================================================================= */}
      {panelTab === "termux-remote" && (
        <TermuxRemoteConsole />
      )}

      {/* Modal de Depuración WebSocket Raw */}
      <TermuxWsDebugModal
        isOpen={showDebugModal}
        onClose={() => setShowDebugModal(false)}
      />
    </div>
  );
};
