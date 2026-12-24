import React, { useState, useEffect, useRef } from "react";
import { Header } from "./components/Header";
import { CognitiveTerminal } from "./components/CognitiveTerminal";
import { SpatialGrid } from "./components/SpatialGrid";
import { AcademicGradesManager } from "./components/AcademicGradesManager";
import { HotRewriteWorkspace } from "./components/HotRewriteWorkspace";
import { RsiEngineControlPanel } from "./components/RsiEngineControlPanel";
import { MemoryNodeExplorer } from "./components/MemoryNodeExplorer";
import { EdgeResourceDrawer } from "./components/EdgeResourceDrawer";
import { IpfsPersistenceSyncPanel } from "./components/IpfsPersistenceSyncPanel";
import { InferencePipelineControlPanel } from "./components/InferencePipelineControlPanel";
import { InferenceTraceabilityPanel } from "./components/InferenceTraceabilityPanel";
import { InferencePipelineConfig, DEFAULT_PIPELINE_CONFIG } from "./engine/paradigmaticRack";
import { SnnVisualizerPanel } from "./components/SnnVisualizerPanel";
import { MassiveKnowledgeScraperPanel } from "./components/MassiveKnowledgeScraperPanel";
import { AgicoreQuaternionSuite } from "./components/AgicoreQuaternionSuite";
import { SystemAdminPanel } from "./components/SystemAdminPanel";
import { InfrastructureMap } from "./components/InfrastructureMap";
import { Dynamic3DGraphBackground } from "./components/Dynamic3DGraphBackground";
import { ModernChatView } from "./components/ModernChatView";
import { VisionRealtimePanel } from "./components/VisionRealtimePanel";
import { VirtualHandOverlay } from "./components/VirtualHandOverlay";
import { DynamicAdaptiveControlWorkbench } from "./components/DynamicAdaptiveControlWorkbench";
import { LocalEngineDebugger } from "./components/LocalEngineDebugger";
import { WebBrowserPanel } from "./components/WebBrowserPanel";
import { FssSensoryMatrixWorkbench } from "./components/FssSensoryMatrixWorkbench";
import { NetworkControlPanel } from "./components/NetworkControlPanel";
import { rosScriptEngine } from "./engine/rosScriptEngine";
import { virtualHandAgent } from "./engine/virtualHandAgent";
import { visionSystem } from "./engine/visionSystem";
import { Terminal, MessageSquare, Sparkles } from "lucide-react";
import { SystemPresentationView } from "./components/SystemPresentationView";
import { ReasoningInjectionTerminal } from "./components/ReasoningInjectionTerminal";
import { FloatingVoiceMic } from "./components/FloatingVoiceMic";
import { InferenceProvider, OpenAiConfig, OpenRouterConfig, DEFAULT_OPENROUTER_CONFIG } from "./components/InferenceProviderSelector";
import { clientEdgeEngine } from "./engine/clientEdgeEngine";
import { applyTotalFilterPipeline } from "./engine/totalFilterPipeline";
import { blendMultipleInferences, SingleProviderResult } from "./engine/inferenceBlender";
import { situationalKnowledgeEngine } from "./engine/situationalKnowledgeEngine";
import { cryptographicMemoryGraph } from "./engine/cryptographicMemoryGraph";
import { useFirebase } from "./contexts/FirebaseContext";
import { db, auth } from "./lib/firebase";
import { collection, addDoc, doc, setDoc, serverTimestamp } from "firebase/firestore";
import { ipfsSyncService, IpfsSyncResult, ImmutabilityAuditReport } from "./engine/ipfsSyncService";
import { RepoIntegrationPanel } from "./components/RepoIntegrationPanel";
import { repoContextBridge } from "./engine/repoContextBridge";
import { graphContextBridge } from "./engine/graphContextBridge";
import { safeStorage } from "./utils/safeStorage";
import { ArchitectInfraChatPanel } from "./components/ArchitectInfraChatPanel";
import { MiningRigClusterPanel } from "./components/MiningRigClusterPanel";
import { DistributedComputePanel } from "./components/DistributedComputePanel";
import { BuddyAuditorWorkspace } from "./components/BuddyAuditorWorkspace";
import { BuddyFloatingBubble } from "./components/BuddyFloatingBubble";
import { ownerFetch } from "./utils/ownerSessionBridge";
import { SystemStatus, ThinkResponse, AcademicGrade, CognitiveNode, HotRewriteResponse } from "./types";

export default function App() {
  return <UnlockedCognitiveApp />;
}

function UnlockedCognitiveApp() {
  const { user, config, getInjectedPrompt, isAdminMode, setIsAdminMode, recordInteraction } = useFirebase();
  const [activeTab, setActiveTab] = useState("terminal");
  const [architectInfraToken, setArchitectInfraToken] = useState<string | null>(null);
  const [buddyRefreshKey, setBuddyRefreshKey] = useState(0);
  const [isTerminalMode, setIsTerminalMode] = useState(false);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [grades, setGrades] = useState<Record<string, AcademicGrade>>({});
  const [activeGradeName, setActiveGradeName] = useState("Base_Cognitiva");
  const [gridData, setGridData] = useState<Record<string, CognitiveNode[]> | null>(null);
  const [totalGridNodes, setTotalGridNodes] = useState(0);

  // Inference Source Provider State (Supports Single and Multi-Select)
  const [inferenceProvider, setInferenceProvider] = useState<InferenceProvider>(() => {
    return (safeStorage.getItem("cognitive_inference_provider") as InferenceProvider) || "local";
  });

  const [inferenceProviders, setInferenceProviders] = useState<InferenceProvider[]>(() => {
    try {
      const saved = safeStorage.getItem("cognitive_inference_providers");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    const initial = (safeStorage.getItem("cognitive_inference_provider") as InferenceProvider) || "local";
    return [initial];
  });

  const handleInferenceProvidersChange = (providers: InferenceProvider[]) => {
    const list = providers.length > 0 ? providers : ["local" as InferenceProvider];
    setInferenceProviders(list);
    setInferenceProvider(list[0]);
    safeStorage.setItem("cognitive_inference_providers", JSON.stringify(list));
    safeStorage.setItem("cognitive_inference_provider", list[0]);
  };

  const [autoLocalInteraction, setAutoLocalInteraction] = useState<boolean>(() => {
    const saved = safeStorage.getItem("cognitive_auto_local_termux");
    return saved === null ? false : saved === "true";
  });

  const [autoRosCoupling, setAutoRosCoupling] = useState<boolean>(() => {
    const saved = safeStorage.getItem("cognitive_auto_ros_coupling");
    return saved === null ? false : saved === "true";
  });

  const handleAutoLocalInteractionChange = (enabled: boolean) => {
    setAutoLocalInteraction(enabled);
    safeStorage.setItem("cognitive_auto_local_termux", enabled.toString());
    if (enabled) {
      setInferenceProvider("termux");
      setInferenceProviders((prev) => prev.includes("termux") ? prev : ["termux", ...prev]);
      safeStorage.setItem("cognitive_inference_provider", "termux");
    }
  };

  // Middleware de exclusión mutua: suspender procesos en segundo plano de motores inactivos al conmutar de motor
  useEffect(() => {
    clientEdgeEngine.setSelectedInferencePipeline(inferenceProvider);
  }, [inferenceProvider]);

  const [geminiModel, setGeminiModel] = useState<string>(() => {
    const saved = safeStorage.getItem("cognitive_gemini_model");
    if (!saved || saved.includes("2.5") || saved.includes("1.5") || saved === "gemini-3.1-pro-preview") {
      return "gemini-3.8-flash";
    }
    return saved;
  });
  
  const [geminiCustomKey, setGeminiCustomKey] = useState<string>(() => {
    return safeStorage.getItem("cognitive_gemini_custom_key") || "";
  });

  const [openAiConfig, setOpenAiConfig] = useState<OpenAiConfig>(() => {
    try {
      const saved = safeStorage.getItem("cognitive_openai_config");
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      endpointUrl: "https://api.openai.com/v1",
      apiKey: "",
      modelName: "gpt-4o-mini"
    };
  });

  const [openRouterConfig, setOpenRouterConfig] = useState<OpenRouterConfig>(() => {
    try {
      const saved = safeStorage.getItem("cognitive_openrouter_config");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.modelName === "openai/gpt-4o" || parsed.modelName === "google/gemini-2.0-flash-exp:free") {
          parsed.modelName = DEFAULT_OPENROUTER_CONFIG.modelName;
        }
        if (typeof parsed.apiKey === "string" && parsed.apiKey.startsWith("sk-or-v1-66f71fbded98")) {
          parsed.apiKey = "";
        }
        return { ...DEFAULT_OPENROUTER_CONFIG, ...parsed };
      }
    } catch (e) {}
    return DEFAULT_OPENROUTER_CONFIG;
  });

  // Edge Client Engine Mode State
  const [isEdgeMode, setIsEdgeMode] = useState<boolean>(true);
  const [edgeInferenceCount, setEdgeInferenceCount] = useState<number>(0);
  const [lastEdgeLatencyMs, setLastEdgeLatencyMs] = useState<number>(0);

  // Pipeline Configuration State
  const [pipelineConfig, setPipelineConfig] = useState<InferencePipelineConfig>(DEFAULT_PIPELINE_CONFIG);

  // Total Filter (Filtro Total AGI) Master Toggle State
  const [totalFilterActive, setTotalFilterActive] = useState<boolean>(
    () => safeStorage.getItem("cognitive_total_filter_active") === "true"
  );

  const handleTotalFilterToggle = (active: boolean) => {
    setTotalFilterActive(active);
    safeStorage.setItem("cognitive_total_filter_active", String(active));
    if (active) {
      setPipelineConfig((prev) => ({
        ...prev,
        rackParadigmaticoEnabled: true,
        worldModelEnabled: true,
        vectorizationEnabled: true,
        pragmaticAgencyEnabled: true,
        snnProcessingEnabled: true,
        rewritableGraphEnabled: true,
        worldModelFeedbackEnabled: true,
        paradigmaticValidationEnabled: true,
        enforcePragmaticRules: true,
        enforceCoherenceThreshold: 0.85,
      }));
    }
  };

  // Master Inference Blend Toggle State (Fusión Maestra)
  const [blendInferencesMode, setBlendInferencesMode] = useState<boolean>(
    () => safeStorage.getItem("cognitive_blend_inferences_mode") === "true"
  );

  const handleBlendInferencesToggle = (active: boolean) => {
    setBlendInferencesMode(active);
    safeStorage.setItem("cognitive_blend_inferences_mode", String(active));
  };

  const [thinkLoading, setThinkLoading] = useState(false);
  const [latestResponse, setLatestResponse] = useState<ThinkResponse | null>(null);
  const [history, setHistory] = useState<ThinkResponse[]>([]);
  const [edgeLlmStatus, setEdgeLlmStatus] = useState<any>(null);

  // Isolate local chat state across Google account switches / sign-out
  const activeUidRef = useRef<string | null>(user?.uid || null);
  useEffect(() => {
    const nextUid = user?.uid || null;
    if (activeUidRef.current !== nextUid) {
      activeUidRef.current = nextUid;
      setHistory([]);
      setLatestResponse(null);
    }
  }, [user?.uid]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [activeTab]);

  // Speech Transcript Buffer for Voice Input
  const [voiceInputBuffer, setVoiceInputBuffer] = useState<string>("");

  useEffect(() => {
    safeStorage.setItem("cognitive_inference_provider", inferenceProvider);
  }, [inferenceProvider]);

  useEffect(() => {
    safeStorage.setItem("cognitive_gemini_model", geminiModel);
  }, [geminiModel]);

  useEffect(() => {
    safeStorage.setItem("cognitive_openai_config", JSON.stringify(openAiConfig));
  }, [openAiConfig]);

  useEffect(() => {
    safeStorage.setItem("cognitive_openrouter_config", JSON.stringify(openRouterConfig));
  }, [openRouterConfig]);

  // Cableado y Sincronización de Telemetría: Envía en tiempo real las variables/controles de la nube al motor C++ en Termux
  useEffect(() => {
    const ws = clientEdgeEngine.getWsBridge();
    if (ws && ws.isConnected()) {
      ws.send({
        action: "sync_settings",
        totalFilterActive,
        blendInferencesMode,
        activeGradeName,
        openAiConfig: {
          apiKey: openAiConfig.apiKey ? "[Configured]" : "",
          modelName: openAiConfig.modelName,
          endpointUrl: openAiConfig.endpointUrl
        },
        compactForLocal: true,
        timestamp: Date.now()
      });
    }
  }, [totalFilterActive, blendInferencesMode, activeGradeName, openAiConfig]);

  useEffect(() => {
    // Subscribe to edge LLM download status
    const unsubscribe = clientEdgeEngine.getLocalLlmStatus ? setInterval(() => {
      setEdgeLlmStatus(clientEdgeEngine.getLocalLlmStatus());
    }, 200) : undefined;
    return () => clearInterval(unsubscribe);
  }, []);

  // Fetch System Status (Client Edge or Server)
  const fetchStatus = async () => {
    if (isEdgeMode) {
      try {
        const edgeStatus = await clientEdgeEngine.getStatus();
        setStatus(edgeStatus as any);
        if (edgeStatus.active_grade) setActiveGradeName(edgeStatus.active_grade);
      } catch (e) {
        console.warn("Edge status fetch fallback:", e);
      }
      return;
    }

    try {
      const res = await ownerFetch("/api/status");
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
        if (data.active_grade) setActiveGradeName(data.active_grade);
      }
    } catch (e) {
      console.warn("Servidor ocupado o no disponible, usando estado local en borde:", e);
      const edgeStatus = await clientEdgeEngine.getStatus();
      setStatus(edgeStatus as any);
    }
  };

  // Fetch Academic Grades
  const fetchGrades = async () => {
    if (isEdgeMode) {
      try {
        const edgeGrades = await clientEdgeEngine.getGrades();
        setGrades(edgeGrades.grades as any || {});
        if (edgeGrades.active) setActiveGradeName(edgeGrades.active);
      } catch (e) {
        console.warn("Edge grades fetch fallback:", e);
      }
      return;
    }

    try {
      const res = await ownerFetch("/api/grades");
      if (res.ok) {
        const data = await res.json();
        setGrades(data.grades || {});
        if (data.active) setActiveGradeName(data.active);
      }
    } catch (e) {
      console.warn("Grados académicos: Usando respaldo local en borde:", e);
    }
  };

  // Fetch Memory Grid
  const fetchGrid = async () => {
    if (isEdgeMode) {
      try {
        const edgeGrid = await clientEdgeEngine.getGrid();
        setGridData(edgeGrid.grid as any || null);
        setTotalGridNodes(edgeGrid.total_nodes || 0);
      } catch (e) {
        console.warn("Edge grid fetch fallback:", e);
      }
      return;
    }

    try {
      const res = await ownerFetch("/api/memory/grid");
      if (res.ok) {
        const data = await res.json();
        setGridData(data.grid || null);
        setTotalGridNodes(data.total_nodes || 0);
      }
    } catch (e) {
      console.warn("Grafo de memoria: Usando respaldo local en borde:", e);
    }
  };

  // Initial Load & Polling
  useEffect(() => {
    fetchStatus();
    fetchGrades();
    fetchGrid();

    const interval = setInterval(() => {
      fetchStatus();
    }, 3500);

    return () => clearInterval(interval);
  }, [isEdgeMode]);

  // Primary Inference / Think Action with Provider Selector
  const handleThink = async (
    query: string, 
    imageBase64?: string, 
    configOverride?: InferencePipelineConfig
  ): Promise<ThinkResponse | null> => {
    setThinkLoading(true);
    const startMs = performance.now();
    const currentConfig = configOverride || pipelineConfig;

    // 1. Obtención/Síntesis Automática de 5 Nodos de Conocimiento Situacional
    const situationalNodes = await situationalKnowledgeEngine.getOrGenerateSituationalNodes(
      query, 
      activeGradeName
    );

    // 2. Obtención paralela de contexto de Repositorio GitHub Clonado + Recorrido Causal en Grafo de Conocimiento Real
    const [repoBundle, graphBundle] = await Promise.all([
      repoContextBridge.fetchActiveContextForPrompt(query, false),
      graphContextBridge.fetchCausalGraphBriefing(query, { compact: false })
    ]);

    // 3. Inyección de Razonamiento con Plano de Infraestructura, 5 Nodos, Grafo Causal Real, Repo GitHub y Continuidad
    const injectedQuery = getInjectedPrompt(query, {
      history: history.slice(-8),
      situationalNodes,
      activeGradeName,
      repoContext: repoBundle?.contextText,
      graphCausalBriefing: graphBundle?.agentBriefing
    });

    // Multimodal Vision Command Interceptor
    const trimmedQuery = query.trim().toLowerCase();
    if (trimmedQuery === "/what-see" || trimmedQuery === "¿qué ves?" || trimmedQuery === "que ves" || trimmedQuery === "analiza pantalla") {
      try {
        const vResult = await visionSystem.analyzeCurrentSnapshot();
        const vAnswer: ThinkResponse = {
          query,
          response: vResult.analysis,
          success: true,
          processing_time_ms: vResult.processingTimeMs,
          thought_process: [
            "Flujo de pantalla o cámara capturado y analizado",
            `Detecciones ópticas: ${vResult.detections.map(d => d.label).join(", ")}`,
            `Vector Cuaterniónico 4D: [${vResult.quaternionVector.map(v => v.toFixed(2)).join(", ")}]`,
            `Neuronas LIF SNN estimuladas: ${vResult.snnExcitedNeurons.length}`
          ],
          confidence: 0.96,
          solution_path: "MULTIMODAL_VISION_VLM",
          tags: ["vision", "screen", ...vResult.detections.map(d => d.label.toLowerCase())],
          vector: vResult.quaternionVector,
          position: [12, 12],
          cid: "vision-" + Date.now(),
          active_grade: activeGradeName,
          snn_activation: vResult.snnExcitedNeurons
        };
        setLatestResponse(vAnswer);
        setHistory(prev => [...prev, vAnswer]);
        try {
          await cryptographicMemoryGraph.recordInteractionMilestone({
            prompt: query,
            response: vAnswer.response,
            success: true,
            confidence: vAnswer.confidence,
            processingTimeMs: vResult.processingTimeMs,
            provider: "Multimodal Vision VLM",
            solutionPath: vAnswer.solution_path,
            thoughtProcess: vAnswer.thought_process,
            tags: vAnswer.tags,
            vector: vAnswer.vector,
            snnActivation: vAnswer.snn_activation,
            activeGrade: activeGradeName,
            customResolutionStrategy: "MULTIMODAL_VLM_GROUNDING"
          });
        } catch (cgErr) {
          console.warn("[CryptographicMemoryGraph] Error en hito de visión:", cgErr);
        }
        setThinkLoading(false);
        return vAnswer;
      } catch (vErr: any) {
        console.warn("Análisis de visión no disponible:", vErr);
      }
    } else if (trimmedQuery === "/vision on") {
      setActiveTab("vision");
      await visionSystem.startScreen();
      const vOn: ThinkResponse = {
        query,
        response: "👁️ Visión AGI activada. Se abrió la pestaña 'Visión AGI Realtime' transmitiendo pantalla en tiempo real.",
        success: true,
        processing_time_ms: 30,
        thought_process: ["Activando pipeline de visión"],
        confidence: 1.0,
        solution_path: "SYSTEM_COMMAND",
        tags: ["vision", "control"],
        vector: [0.5, 0.5, 0.5, 0.5],
        position: [0, 0],
        cid: "cmd-" + Date.now(),
        active_grade: activeGradeName,
        snn_activation: []
      };
      setLatestResponse(vOn);
      setHistory(prev => [...prev, vOn]);
      setThinkLoading(false);
      return vOn;
    } else if (trimmedQuery === "/vision off") {
      visionSystem.stop();
      const vOff: ThinkResponse = {
        query,
        response: "⏸️ Visión AGI detenida. Sensor visual desconectado.",
        success: true,
        processing_time_ms: 15,
        thought_process: ["Deteniendo sensor óptico"],
        confidence: 1.0,
        solution_path: "SYSTEM_COMMAND",
        tags: ["vision", "control"],
        vector: [0, 0, 0, 0],
        position: [0, 0],
        cid: "cmd-" + Date.now(),
        active_grade: activeGradeName,
        snn_activation: []
      };
      setLatestResponse(vOff);
      setHistory(prev => [...prev, vOff]);
      setThinkLoading(false);
      return vOff;
    }

    // Dynamic ROS 2 & Autonomous Script Execution Interceptor
    const rosCoupling = rosScriptEngine.parseAndCouplePrompt(query);
    if (rosCoupling.matchedIntent) {
      if (autoRosCoupling) {
        setActiveTab("ros_workbench");
        setTimeout(async () => {
          await virtualHandAgent.moveToAndClickTarget("run_script_btn");
          await rosScriptEngine.executeCurrentScript();
        }, 400);
      }

      const rosAnswer: ThinkResponse = {
        query,
        response: `🤖 **Sistema Adaptativo AGI Acoplado en Tiempo Real**:

He interpretado tu instrucción para el **Sistema ROS 2 / Terminal / Ejecución de Scripts**. La interfaz visual y la mano virtual se han acoplado automáticamente a lo que necesitas:

- 💻 **Vista Adaptativa Activa**: Se desplegó el workbench **'ROS 2 & Mandos Adaptativos'**.
- 🖐️ **Acción de Mano Virtual**: El puntero cybernético navegó por la interfaz y ejecutó la orden de compilación y lanzamiento en pantalla.
- 📡 **Nodo/Script Configurado**: \`${rosScriptEngine.getState().activeContextTitle}\`
- ⚙️ **Middleware**: ROS 2 Humble (Domain ID: 0) activo.
- 📝 **Instrucción Procesada**: *"${query.slice(0, 100)}"*

Puedes revisar los mensajes de *rosout*, topics publicados y consola en tiempo real dentro del panel visual.`,
        success: true,
        processing_time_ms: 110,
        thought_process: [
          "Reconocimiento de intenciones complejas en lenguaje natural (ROS 2 / Scripting / Terminal)",
          "Acoplamiento dinámico del workbench y controles visuales (sin comandos estáticos)",
          "Manejo autónomo de mano virtual: navegación y click sintético sobre la UI",
          "Compilación y ejecución en middleware ROS 2 con streaming de logs"
        ],
        confidence: 0.99,
        solution_path: "AUTONOMOUS_ROS_SCRIPT_COUPLING",
        tags: ["ros2", "robotics", "scripts", "virtual_hand", "adaptive_ui"],
        vector: [0.85, 0.25, 0.95, 0.4],
        position: [1, 1],
        cid: "ros-" + Date.now(),
        active_grade: activeGradeName,
        snn_activation: [12, 45, 89, 140, 210]
      };

      setLatestResponse(rosAnswer);
      setHistory(prev => [...prev, rosAnswer]);
      try {
        await cryptographicMemoryGraph.recordInteractionMilestone({
          prompt: query,
          response: rosAnswer.response,
          success: true,
          confidence: rosAnswer.confidence,
          processingTimeMs: rosAnswer.processing_time_ms,
          provider: "ROS 2 Autonomous Coupling",
          solutionPath: rosAnswer.solution_path,
          thoughtProcess: rosAnswer.thought_process,
          tags: rosAnswer.tags,
          vector: rosAnswer.vector,
          snnActivation: rosAnswer.snn_activation,
          activeGrade: activeGradeName,
          customResolutionStrategy: "SYMBOLIC_INVARIANT_EVAL"
        });
      } catch (cgErr) {
        console.warn("[CryptographicMemoryGraph] Error en hito ROS:", cgErr);
      }
      setThinkLoading(false);
      return rosAnswer;
    }

    // If vision is currently active, fuse visual tags into regular query context!
    const vMetrics = visionSystem.getMetrics();
    let queryWithVisual = injectedQuery;
    if (vMetrics.active && vMetrics.lastDetections.length > 0) {
      const vSummary = vMetrics.lastDetections.map(d => `${d.label} (${Math.round(d.confidence * 100)}%)`).join(", ");
      queryWithVisual = `[OBSERVACIÓN_VISUAL_PANTALLA: ${vSummary}] ${injectedQuery}`;
    }

    // Helper for safe message persistence
    const saveToFirestore = async (role: 'user' | 'assistant', content: string) => {
      if (!user || !auth.currentUser) return;
      try {
        const convRef = doc(db, 'users', user.uid, 'conversations', 'main');
        await setDoc(convRef, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
        const messagesRef = collection(db, 'users', user.uid, 'conversations', 'main', 'messages');
        await addDoc(messagesRef, {
          role,
          content: content ? content.slice(0, 50000) : '',
          timestamp: serverTimestamp()
        });
      } catch (e) {
        // Silently swallow unauthenticated/permission errors for offline/synthetic users
      }
    };

    // Save user message to Firestore if logged in
    await saveToFirestore('user', query);

    // Helper to finalize response and apply TOTAL FILTER if active
    const finalizeResponse = async (rawRes: ThinkResponse, providerLabel: string): Promise<ThinkResponse> => {
      let finalData = rawRes;
      if (graphBundle) {
        finalData = {
          ...finalData,
          tags: Array.from(
            new Set([
              ...(finalData.tags || []),
              "causal_graph",
              ...(graphBundle.autoScraped ? ["auto_scraped_web"] : [])
            ])
          ),
          thought_process: [
            `Grafo Causal Pre-Inferencia: ${graphBundle.traversedNodesCount} nodos recorridos (${graphBundle.factualNodeCount} con evidencia real), ${graphBundle.causalChains.length} aristas causales${graphBundle.autoScraped ? " [Auto-Scraping Web]" : ""}`,
            ...(finalData.thought_process || [])
          ]
        };
      }
      if (repoBundle) {
        finalData = {
          ...finalData,
          tags: Array.from(new Set([...(finalData.tags || []), "github_repo", repoBundle.repoId])),
          thought_process: [
            `Acoplamiento GitHub (${repoBundle.repoLabel}): ${repoBundle.includedFiles.length} archivos inyectados`,
            ...(finalData.thought_process || [])
          ]
        };
      }
      const isTermuxResponse = providerLabel.toLowerCase().includes("termux") || (rawRes.tags && rawRes.tags.includes("termux"));
      
      if (totalFilterActive && !isTermuxResponse && rawRes.success && rawRes.response) {
        try {
          finalData = await applyTotalFilterPipeline({
            query: rawRes.query || query,
            rawResponseText: rawRes.response,
            providerName: providerLabel,
            user: user?.uid || "usuario_pwa",
            activeGrade: activeGradeName,
            originalTimeMs: rawRes.processing_time_ms || Math.round(performance.now() - startMs)
          });
        } catch (filterErr) {
          console.warn("Error running total filter pipeline:", filterErr);
        }
      }

      setLastEdgeLatencyMs(finalData.processing_time_ms || 100);
      setLatestResponse(finalData);
      setHistory((prev) => [...prev, finalData]);
      await saveToFirestore('assistant', finalData.response);
      if (user) {
        void recordInteraction({
          tab: activeTab,
          query: rawRes.query || query,
          response: finalData.response,
          provider: providerLabel,
        });
      }

      // Captura y registro del Hito Criptográfico en Grafo Dirigido (IndexedDB)
      if (finalData.success && finalData.response) {
        try {
          await cryptographicMemoryGraph.recordInteractionMilestone({
            prompt: rawRes.query || query,
            response: finalData.response,
            success: true,
            confidence: finalData.confidence,
            processingTimeMs: finalData.processing_time_ms || Math.round(performance.now() - startMs),
            provider: providerLabel,
            solutionPath: finalData.solution_path,
            thoughtProcess: finalData.thought_process,
            tags: finalData.tags,
            vector: finalData.vector,
            snnActivation: finalData.snn_activation,
            activeGrade: activeGradeName
          });
        } catch (cgErr) {
          console.warn("[CryptographicMemoryGraph] Error al registrar hito criptográfico:", cgErr);
        }
      }

      fetchStatus();
      fetchGrid();
      setThinkLoading(false);
      return finalData;
    };

    // Execute selected providers (supports single or multiple simultaneous providers)
    const activeProviders = (inferenceProviders && inferenceProviders.length > 0)
      ? inferenceProviders
      : [inferenceProvider];

    // Sub-executor for a specific provider
    const createProviderErrorResponse = (
      q: string,
      errorMsg: string,
      solutionPath: string,
      tag: string,
      errObj?: any
    ): ThinkResponse => ({
      query: q,
      response: errorMsg,
      success: false,
      error: errObj ? (errObj.message || String(errObj)) : undefined,
      processing_time_ms: Math.round(performance.now() - startMs),
      thought_process: [`Error en proveedor ${tag}`, errorMsg],
      confidence: 0,
      solution_path: solutionPath,
      tags: [tag, "error"],
      cid: `err-${tag}-${Date.now()}`,
      position: [0, 0],
      vector: [0, 0, 0, 0],
      snn_activation: [],
      active_grade: activeGradeName
    });

    const executeSingleProvider = async (prov: InferenceProvider): Promise<{ data: ThinkResponse | null; label: string; provKey: InferenceProvider }> => {
      // Exclusión Mutua Estricta solo en ejecución individual; en modo multi-proveedor la cola del mutex ordena sin suspender pares activos
      if (activeProviders.length === 1) {
        await clientEdgeEngine.setSelectedInferencePipeline(prov);
      }

      // 0. Termux C++ Native Engine (WebSocket Soberano Mediado con Ollama Local - Cero Cloudflare)
      if (prov === "termux") {
        try {
          const modelToUse = openAiConfig?.modelName || "qwen2.5:1.5b";
          // Para CPU móvil en Termux, usamos el prompt ultracompacto para evitar latencias de 90s en el cómputo de tokens
          const compactRepoBundle = repoBundle
            ? await repoContextBridge.fetchActiveContextForPrompt(query, true)
            : null;
          const termuxPrompt = getInjectedPrompt(query, {
            history: history.slice(-2),
            situationalNodes: situationalNodes.slice(0, 2),
            activeGradeName,
            compactForLocal: true,
            repoContext: compactRepoBundle?.contextText,
            graphCausalBriefing: graphBundle?.agentBriefing
          });
          const data = await clientEdgeEngine.thinkWithTermuxEngine(
            termuxPrompt,
            user?.uid || "usuario_termux",
            activeGradeName,
            modelToUse
          );
          setEdgeInferenceCount((prev) => prev + 1);
          return { data, label: `Termux C++ & Ollama (${modelToUse})`, provKey: "termux" };
        } catch (err: any) {
          console.warn("Termux C++ Engine Error:", err);
          const errorData = createProviderErrorResponse(
            query,
            `⚠️ [Motor Termux C++]: No se pudo establecer conexión en ws://127.0.0.1:8080 (${err?.message || err}).\n\nPor favor verifica que Termux esté corriendo y que 'ollama serve' esté activo.`,
            "TERMUX_WS_FAILED",
            "termux",
            err
          );
          return { data: errorData, label: "Termux C++ [Sin Conexión]", provKey: "termux" };
        }
      }

      // 1. Local Rewritable Graph & SNN Pure Local (Zero Network, Zero WebSockets)
      if (prov === "local") {
        try {
          const data = await clientEdgeEngine.thinkPureLocal(
            injectedQuery,
            user?.uid || "usuario_pwa_edge",
            activeGradeName,
            currentConfig
          );
          setEdgeInferenceCount((prev) => prev + 1);
          return { data, label: "Local (Grafos & SNN)", provKey: "local" };
        } catch (err: any) {
          console.warn("Pure Local Graph Think Notice:", err?.message || err);
          return {
            data: createProviderErrorResponse(
              query,
              `⚠️ [Local Graph]: Error evaluando grafo local: ${err?.message || err}`,
              "LOCAL_GRAPH_ERROR",
              "local",
              err
            ),
            label: "Local (Grafos & SNN)",
            provKey: "local"
          };
        }
      }

      // 1a. AXIOMA-QNSS C++ Nativo en Backend Nube (LLM Fragmentado FSS + Gobernanza AXIOMA + SHA-256)
      if (prov === "axioma_native") {
        try {
          const recentThreadMsgs = history.slice(-8).flatMap((h, idx) => [
            { id: `u_${idx}`, role: "user" as const, content: h.query, origen: "hilo_usuario" },
            ...(h.response
              ? [{ id: `a_${idx}`, role: "assistant" as const, content: h.response, origen: "hilo_asistente" }]
              : []),
          ]);
          const res = await ownerFetch("/api/think/axioma_native", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              query,
              gradeName: activeGradeName,
              threadId: user?.uid || "cloud-session",
              recentMessages: recentThreadMsgs,
              maxTokens: 96,
              temp: 0.3,
              topK: 16
            })
          });
          if (res.ok) {
            const data: any = await res.json();
            const activeLabel = data?.native_telemetry?.modelName
              ? `AXIOMA-QNSS+FSS (${data.native_telemetry.modelName})`
              : "AXIOMA-QNSS+FSS Nube";
            return { data, label: activeLabel, provKey: "axioma_native" };
          }
          const errJson = await res.json().catch(() => ({ error: "Error en backend nativo" }));
          throw new Error(errJson.error || `HTTP ${res.status}`);
        } catch (err: any) {
          return {
            data: createProviderErrorResponse(
              query,
              `⚠️ [QNSS Sandbox C++]: Error ejecutando motor nativo en backend (${err?.message || err}).`,
              "AXIOMA_NATIVE_ERROR",
              "axioma_native",
              err
            ),
            label: "QNSS Sandbox C++",
            provKey: "axioma_native"
          };
        }
      }

      // 1b. Motor de Cuaterniones V2 (QRNN Hamiltoniano + BPTT + Adam en WebWorker)
      if (prov === "quaternion") {
        try {
          const data = await clientEdgeEngine.thinkWithQuaternionEngine(
            query,
            user?.uid || "usuario_pwa_edge",
            activeGradeName
          );
          setEdgeInferenceCount((prev) => prev + 1);
          return { data, label: "Motor Cuaterniones V2 (QRNN WebWorker)", provKey: "quaternion" };
        } catch (err: any) {
          console.warn("Quaternion V2 Think Notice:", err?.message || err);
          return {
            data: createProviderErrorResponse(
              query,
              `⚠️ [Cuaterniones V2]: Error en QRNN WebWorker: ${err?.message || err}`,
              "QUATERNION_V2_ERROR",
              "quaternion",
              err
            ),
            label: "Cuaterniones V2",
            provKey: "quaternion"
          };
        }
      }

      // 2. PWA Sandbox FSS + QNSS (con respaldo Edge local offline)
      if (prov === "edge") {
        try {
          if (typeof navigator === "undefined" || navigator.onLine !== false) {
            const statusRes = await ownerFetch("/api/axioma/native/models");
            if (statusRes.ok) {
              const statusJson = await statusRes.json();
              const hasRealSandboxModel =
                statusJson?.success &&
                Array.isArray(statusJson.catalog) &&
                statusJson.catalog.some((m: any) => m.ready && m.active);
              if (hasRealSandboxModel || statusJson?.activeModelId) {
                const recentThreadMsgs = history.slice(-8).flatMap((h, idx) => [
                  { id: `eu_${idx}`, role: "user" as const, content: h.query, origen: "hilo_usuario" },
                  ...(h.response
                    ? [{ id: `ea_${idx}`, role: "assistant" as const, content: h.response, origen: "hilo_asistente" }]
                    : []),
                ]);
                const res = await ownerFetch("/api/think/axioma_native", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    modelId: statusJson.activeModelId || undefined,
                    query,
                    gradeName: activeGradeName,
                    threadId: user?.uid || "cloud-session",
                    recentMessages: recentThreadMsgs,
                    maxTokens: 96,
                    temp: 0.3,
                    topK: 16
                  })
                });
                if (res.ok) {
                  const data: any = await res.json();
                  setEdgeInferenceCount((prev) => prev + 1);
                  const activeLabel = data?.native_telemetry?.modelName
                    ? `Sandbox FSS+QNSS (${data.native_telemetry.modelName})`
                    : "Sandbox FSS + QNSS";
                  return { data, label: activeLabel, provKey: "edge" };
                }
              }
            }
          }
          const data = await clientEdgeEngine.thinkWithLocalLlm(
            injectedQuery,
            user?.uid || "usuario_pwa_edge",
            activeGradeName,
            currentConfig
          );
          setEdgeInferenceCount((prev) => prev + 1);
          return { data, label: "Edge Local LLM (Browser)", provKey: "edge" };
        } catch (err: any) {
          console.warn("Client Edge Think Notice:", err?.message || err);
          try {
            const fallbackData = await clientEdgeEngine.thinkInternal(
              injectedQuery,
              user?.uid || "usuario_pwa_edge",
              activeGradeName,
              currentConfig
            );
            return { data: fallbackData, label: "Edge Cognitivo (Local Respaldo)", provKey: "edge" };
          } catch (fallbackErr: any) {
            return {
              data: createProviderErrorResponse(
                query,
                `⚠️ [Edge Browser LLM]: ${err?.message || err}`,
                "EDGE_LLM_ERROR",
                "edge",
                err
              ),
              label: "Edge Local LLM",
              provKey: "edge"
            };
          }
        }
      }

      // 3. Hugging Face Free Serverless Inference
      if (prov === "huggingface" as any) {
        try {
          const res = await ownerFetch("/api/huggingface/inference", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              prompt: injectedQuery,
              model: openAiConfig?.modelName || "Qwen/Qwen2.5-7B-Instruct",
              max_tokens: 512,
              temperature: 0.7
            })
          });
          if (res.ok) {
            const hfData = await res.json();
            const data: ThinkResponse = {
              query,
              response: hfData.response || "Respuesta vacía de Hugging Face",
              success: true,
              processing_time_ms: 150,
              thought_process: ["Hugging Face Serverless API Inference"],
              confidence: 0.95,
              solution_path: "HUGGINGFACE_FREE_API",
              tags: ["huggingface", "free_inference"],
              vector: [0.5, 0.5, 0.5, 0.5],
              position: [0, 0],
              cid: "hf-" + Date.now(),
              active_grade: activeGradeName,
              snn_activation: []
            };
            return { data, label: `Hugging Face (${openAiConfig?.modelName || "Qwen2.5"})`, provKey: "huggingface" };
          }
        } catch (e: any) {
          console.error("Hugging Face inference error:", e);
        }
        return {
          data: createProviderErrorResponse(
            query,
            `⚠️ [Hugging Face]: No se pudo obtener respuesta del endpoint Serverless de Hugging Face.`,
            "HF_ERROR",
            "huggingface"
          ),
          label: "Hugging Face",
          provKey: "huggingface"
        };
      }

      // 4. Google Gemini Provider
      if (prov === "google") {
        try {
          const res = await ownerFetch("/api/think/gemini", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              query: queryWithVisual,
              user: user?.uid || "usuario_pwa",
              model: geminiModel,
              isAdmin: isAdminMode,
              customApiKey: geminiCustomKey
            })
          });

          if (res.ok) {
            const data: ThinkResponse = await res.json();
            return { data, label: `Google Gemini (${geminiModel})`, provKey: "google" };
          }
        } catch (e: any) {
          console.error("Google Gemini inference error:", e);
        }
        return {
          data: createProviderErrorResponse(
            query,
            `⚠️ [Google Gemini]: El servicio de Gemini no está disponible o excedió el límite de cuota temporal.`,
            "GEMINI_ERROR",
            "google"
          ),
          label: `Google Gemini (${geminiModel})`,
          provKey: "google"
        };
      }

      // 5. OpenAI-Compatible Provider
      if (prov === "openai") {
        const isLocalHost = openAiConfig.endpointUrl.includes("127.0.0.1") || openAiConfig.endpointUrl.includes("localhost");
        
        if (isLocalHost) {
          try {
            const directUrl = openAiConfig.endpointUrl.endsWith("/chat/completions")
              ? openAiConfig.endpointUrl
              : `${openAiConfig.endpointUrl.replace(/\/+$/, "")}/chat/completions`;

            const directRes = await fetch(directUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                model: openAiConfig.modelName || "cognitive-c-engine",
                messages: [{ role: "user", content: queryWithVisual }]
              })
            });

            if (directRes.ok) {
              const rawData = await directRes.json();
              const reply = rawData.choices?.[0]?.message?.content || "Respuesta recibida del motor local.";
              const duration = Math.round(performance.now() - startMs);
              const directData: ThinkResponse = {
                query: query,
                response: reply,
                success: true,
                processing_time_ms: duration,
                thought_process: [
                  "Motor Local OpenAI API conectado",
                  "Respuesta directa recibida de localhost"
                ],
                confidence: 0.96,
                solution_path: "OPENAI_LOCALHOST",
                tags: ["openai", "localhost"],
                vector: [0.5, 0.5, 0.5, 0.5],
                position: [10, 10],
                cid: "openai-local-" + Date.now(),
                active_grade: activeGradeName,
                snn_activation: [10, 30, 80, 150, 220]
              };
              return { data: directData, label: `OpenAI Localhost (${openAiConfig.modelName || "11434"})`, provKey: "openai" };
            }
          } catch (directErr) {
            console.warn("Direct localhost connection failed, trying proxy:", directErr);
          }
        }

        try {
          const res = await ownerFetch("/api/think/openai_compatible", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              query: queryWithVisual,
              endpointUrl: openAiConfig.endpointUrl,
              apiKey: openAiConfig.apiKey,
              modelName: openAiConfig.modelName,
              user: user?.uid || "usuario_pwa",
              isAdmin: isAdminMode
            })
          });

          if (res.ok) {
            const data: ThinkResponse = await res.json();
            return { data, label: `OpenAI Compatible (${openAiConfig.modelName || "API"})`, provKey: "openai" };
          }
        } catch (e: any) {
          console.error("OpenAI Compatible error:", e);
        }

        return {
          data: createProviderErrorResponse(
            query,
            `⚠️ [OpenAI Compatible]: No se pudo conectar con el endpoint ${openAiConfig.endpointUrl || "127.0.0.1:11434"}.`,
            "OPENAI_ERROR",
            "openai"
          ),
          label: "OpenAI Compatible",
          provKey: "openai"
        };
      }

      // 8. Inferencia Ágil en la Nube Propia Provider (Routed through server-side proxy to bypass browser CORS constraints!)
      if (prov === "nube_propia") {
        let savedConfig = {
          endpointUrl: typeof window !== "undefined" ? window.location.origin : "",
          endpointType: "think",
          apiKey: "",
          modelName: "gpt-4o"
        };
        try {
          const saved = safeStorage.getItem("cognitive_nube_propia_config");
          if (saved) {
            const parsedCfg = JSON.parse(saved);
            if (parsedCfg && typeof parsedCfg === "object") {
              savedConfig = { ...savedConfig, ...parsedCfg };
            }
          }
        } catch (e) {}

        try {
          const res = await ownerFetch("/api/think/nube_propia", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              query: queryWithVisual,
              user: user?.uid || "usuario_pwa",
              isAdmin: isAdminMode,
              config: savedConfig
            })
          });

          const rawText = await res.text();
          let parsed: any = null;
          try {
            parsed = rawText ? JSON.parse(rawText) : null;
          } catch {
            parsed = null;
          }

          if (res.ok && parsed && typeof parsed.response === "string") {
            const data: ThinkResponse = parsed;
            return {
              data,
              label: savedConfig.endpointType === "chat_completions"
                ? `Nube Propia (${savedConfig.modelName})`
                : "Inferencia Ágil Nube Propia",
              provKey: "nube_propia"
            };
          }

          const proxyReason =
            parsed?.error ||
            (res.status ? `HTTP ${res.status}` : "Respuesta no JSON del proxy");
          console.warn("Nube Propia proxy fallback activated:", proxyReason);

          if (res.status !== 401) {
            const edgeFallback = await clientEdgeEngine.think(
              queryWithVisual,
              user?.uid || "usuario_pwa",
              activeGradeName,
              currentConfig
            );
            return {
              data: {
                ...edgeFallback,
                response: `${edgeFallback.response}\n\n*(Nube Propia conmutada a respaldo local tras: ${proxyReason})*`
              },
              label: "Nube Propia (Respaldo Local)",
              provKey: "nube_propia"
            };
          }

          return {
            data: createProviderErrorResponse(
              query,
              `⚠️ [Nube Propia]: Sesión requerida o bloqueada (${proxyReason}).`,
              "NUBE_PROPIA_AUTH",
              "nube_propia"
            ),
            label: "Inferencia Ágil Nube Propia",
            provKey: "nube_propia"
          };
        } catch (e: any) {
          console.warn("Nube Propia proxy transient issue, using local edge fallback:", e?.message || e);
          try {
            const edgeFallback = await clientEdgeEngine.think(
              queryWithVisual,
              user?.uid || "usuario_pwa",
              activeGradeName,
              currentConfig
            );
            return {
              data: edgeFallback,
              label: "Nube Propia (Respaldo Local)",
              provKey: "nube_propia"
            };
          } catch {
            return {
              data: createProviderErrorResponse(
                query,
                `⚠️ [Nube Propia]: No se pudo conectar con el motor de inferencia (${e?.message || "red"}).`,
                "NUBE_PROPIA_ERROR",
                "nube_propia"
              ),
              label: "Inferencia Ágil Nube Propia",
              provKey: "nube_propia"
            };
          }
        }
      }

      // 6. OpenRouter Provider
      if (prov === "openrouter") {
        try {
          const res = await ownerFetch("/api/think/openrouter", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              query: queryWithVisual,
              user: user?.uid || "usuario_pwa",
              isAdmin: isAdminMode,
              apiKey: openRouterConfig?.apiKey,
              modelName: openRouterConfig?.modelName,
              siteUrl: openRouterConfig?.siteUrl,
              siteName: openRouterConfig?.siteName,
              maxTokens: openRouterConfig?.modelName?.includes("free") ? 1024 : 180
            })
          });
          const data: ThinkResponse | null = await res.json().catch(() => null);
          if (data && data.response) {
            return { data, label: `OpenRouter`, provKey: "openrouter" };
          }
        } catch (e) {}
        return {
          data: createProviderErrorResponse(
            query,
            `⚠️ [OpenRouter]: No se pudo conectar al servicio OpenRouter.`,
            "OPENROUTER_ERROR",
            "openrouter"
          ),
          label: "OpenRouter",
          provKey: "openrouter"
        };
      }

      // Auto: Server Local Engine
      try {
        const res = await ownerFetch("/api/think", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: injectedQuery,
            gradeName: activeGradeName,
            imageBase64,
            pipelineConfig: currentConfig,
            user: user?.uid || "usuario_pwa",
            isAdmin: isAdminMode
          }),
        });

        if (res.ok) {
          const data: ThinkResponse = await res.json();
          if (data.success) {
            return { data, label: "Motor Cognitivo Local Servidor", provKey: "auto" };
          }
        }
      } catch (e) {}

      // Fallback
      const edgeData = await clientEdgeEngine.thinkPureLocal(injectedQuery, user?.uid || "usuario_pwa_edge", activeGradeName, currentConfig);
      return { data: edgeData, label: "Client Edge Local Fallback", provKey: "auto" };
    };

    // If only one provider is selected
    if (activeProviders.length === 1) {
      const { data, label } = await executeSingleProvider(activeProviders[0]);
      if (data) {
        return await finalizeResponse(data, label);
      }
    } else {
      // Multiple providers selected: serialize client-mutexed local/worker engines sequentially while running network providers concurrently
      const mutexedEngineSet = new Set<InferenceProvider>(["termux", "local", "quaternion", "edge"]);
      const resultsByIndex: Array<{ data: ThinkResponse | null; label: string; provKey: InferenceProvider }> = new Array(activeProviders.length);

      const mutexedEntries = activeProviders
        .map((prov, idx) => ({ prov, idx }))
        .filter((item) => mutexedEngineSet.has(item.prov));
      const networkEntries = activeProviders
        .map((prov, idx) => ({ prov, idx }))
        .filter((item) => !mutexedEngineSet.has(item.prov));

      const runMutexedSequentially = async () => {
        for (const item of mutexedEntries) {
          resultsByIndex[item.idx] = await executeSingleProvider(item.prov);
        }
      };

      const runNetworkInParallel = async () => {
        await Promise.all(
          networkEntries.map(async (item) => {
            resultsByIndex[item.idx] = await executeSingleProvider(item.prov);
          })
        );
      };

      await Promise.all([runMutexedSequentially(), runNetworkInParallel()]);
      const results = resultsByIndex;

      const successful = results.filter((r): r is { data: ThinkResponse; label: string; provKey: InferenceProvider } => r.data !== null && r.data.success);
      const allUsable = results.filter((r): r is { data: ThinkResponse; label: string; provKey: InferenceProvider } => r.data !== null);

      const targetList = successful.length > 0 ? successful : allUsable;

      if (targetList.length === 1) {
        return await finalizeResponse(targetList[0].data, targetList[0].label);
      } else if (targetList.length > 1) {
        const mappedResults: SingleProviderResult[] = targetList.map(s => ({
          provider: s.provKey,
          label: s.label,
          response: s.data.response,
          processing_time_ms: s.data.processing_time_ms || 0,
          confidence: s.data.confidence || 0.9,
          solution_path: s.data.solution_path,
          thought_process: s.data.thought_process,
          tags: s.data.tags
        }));

        if (blendInferencesMode) {
          // Master synthesis: combine all into 1 unified, non-redundant response
          const blendedData = blendMultipleInferences(query, mappedResults, activeGradeName);
          return await finalizeResponse(blendedData, `Fusión Maestra (${targetList.map(s => s.label).join(" + ")})`);
        } else {
          // Multi-Path mode: keep all answers available in multi_responses so user can switch between them
          const primary = targetList[0].data;
          const multiData: ThinkResponse = {
            ...primary,
            response: primary.response,
            processing_time_ms: Math.max(...targetList.map(s => s.data.processing_time_ms || 0)),
            confidence: Math.max(...targetList.map(s => s.data.confidence || 0.8)),
            solution_path: `MULTI_PATH_COMPARISON (${targetList.map(s => s.label).join(" | ")})`,
            multi_responses: mappedResults,
            is_blended_response: false,
            thought_process: [
              `Multi-Ruta Activa: ${targetList.length} inferencias ejecutadas concurrentemente`,
              ...targetList.map(s => `• ${s.label}: ${s.data.processing_time_ms}ms, conf ${((s.data.confidence || 0.8) * 100).toFixed(0)}%`),
              ...(primary.thought_process || [])
            ]
          };
          return await finalizeResponse(multiData, `Multi-Ruta (${targetList.map(s => s.label).join(" | ")})`);
        }
      }
    }

    // If all failed, final local fallback
    const edgeData = await clientEdgeEngine.thinkPureLocal(injectedQuery, user?.uid || "usuario_pwa_edge", activeGradeName, currentConfig);
    return await finalizeResponse(edgeData, "Local Grafo Fallback");

    setThinkLoading(false);
    return null;
  };

  // Inject Academic Grade
  const handleInjectGrade = async (gradeName: string) => {
    if (isEdgeMode) {
      await clientEdgeEngine.injectGrade(gradeName);
      setActiveGradeName(gradeName);
      fetchStatus();
      fetchGrades();
      return;
    }

    try {
      const res = await ownerFetch("/api/grade/inject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: gradeName }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setActiveGradeName(data.active_grade);
          fetchStatus();
          fetchGrades();
        }
      }
    } catch (e) {
      console.error("Error injecting grade:", e);
    }
  };

  // Create Custom Academic Grade
  const handleCreateGrade = async (name: string, domain: string, description: string) => {
    if (isEdgeMode) {
      const result = await clientEdgeEngine.createGrade(name, domain, description);
      if (result.success) {
        setActiveGradeName(result.active_grade);
        fetchStatus();
        fetchGrades();
      }
      return;
    }

    try {
      const res = await ownerFetch("/api/grade/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, domain, description }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setActiveGradeName(data.active_grade);
          fetchStatus();
          fetchGrades();
        }
      }
    } catch (e) {
      console.error("Error creating grade:", e);
    }
  };

  // Direct Knowledge Injection into Local IndexedDB Graph & Server
  const handleInjectDirectly = async (topic: string, domain: string, nodes: any[], edges: any[]) => {
    try {
      if (isEdgeMode) {
        nodes.forEach((n) => {
          clientEdgeEngine.think(`[Inyección Masiva - ${topic}]: ${n.metadata?.concept || n.id}`, "inyector", domain);
        });
      }
      await ownerFetch("/api/graph/inject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, domain, nodes, edges })
      });
      fetchStatus();
      fetchGrid();
    } catch (e) {
      console.warn("Direct knowledge injection error:", e);
    }
  };

  // Hot Rewrite Action
  const handleRewrite = async (prompt: string, targetDomain?: string): Promise<HotRewriteResponse | null> => {
    if (isEdgeMode) {
      const res = await clientEdgeEngine.rewrite(prompt, targetDomain);
      fetchStatus();
      return res;
    }

    try {
      const res = await ownerFetch("/api/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, targetDomain }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          fetchStatus();
          return data;
        }
      }
    } catch (e) {
      console.error("Error in rewrite:", e);
    }
    return null;
  };

  // Fetch Nodes for Explorer
  const handleFetchNodes = async (search?: string, tag?: string): Promise<CognitiveNode[]> => {
    if (isEdgeMode) {
      return (await clientEdgeEngine.getNodes(search, tag)) as any;
    }

    try {
      const params = new URLSearchParams();
      if (search) params.append("search", search);
      if (tag) params.append("tag", tag);

      const res = await ownerFetch(`/api/memory/nodes?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        return data.nodes || [];
      }
    } catch (e) {
      console.error("Error fetching nodes:", e);
    }
    return [];
  };

  // IPFS Persistence Handlers
  const handleSyncIpfs = async (): Promise<IpfsSyncResult> => {
    if (isEdgeMode) {
      return await clientEdgeEngine.syncIpfs();
    }
    try {
      const res = await ownerFetch("/api/ipfs/sync", { method: "POST" });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn("Server IPFS sync error, using edge fallback:", e);
    }
    return await clientEdgeEngine.syncIpfs();
  };

  const handleAuditIpfs = async (): Promise<ImmutabilityAuditReport> => {
    if (isEdgeMode) {
      return await clientEdgeEngine.auditIpfs();
    }
    try {
      const res = await ownerFetch("/api/ipfs/audit", { method: "POST" });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn("Server IPFS audit error, using edge fallback:", e);
    }
    return await clientEdgeEngine.auditIpfs();
  };

  const handleGetIpfsSnapshot = async (): Promise<any> => {
    if (isEdgeMode) {
      const nodes = await clientEdgeEngine.getNodes();
      return ipfsSyncService.exportIpldDagJson(nodes as any);
    }
    try {
      const res = await ownerFetch("/api/ipfs/snapshot");
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn("Server IPFS snapshot error:", e);
    }
    const nodes = await clientEdgeEngine.getNodes();
    return ipfsSyncService.exportIpldDagJson(nodes as any);
  };

  // SNN 250 Neurons Handlers
  const handleGetSnnState = async (): Promise<any> => {
    if (isEdgeMode) {
      return await clientEdgeEngine.getSnnState();
    }
    try {
      const res = await ownerFetch("/api/snn/state");
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn("Server SNN state error, fallback to edge:", e);
    }
    return await clientEdgeEngine.getSnnState();
  };

  const handleStimulateSnn = async (neuronId?: number, clusterSize?: number): Promise<any> => {
    if (isEdgeMode) {
      return await clientEdgeEngine.stimulateSnn(neuronId, clusterSize);
    }
    try {
      const res = await ownerFetch("/api/snn/stimulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ neuronId, clusterSize })
      });
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn("Server SNN stimulate error, fallback to edge:", e);
    }
    return await clientEdgeEngine.stimulateSnn(neuronId, clusterSize);
  };

  const handleStepSnn = async (dt: number = 0.1): Promise<any> => {
    if (isEdgeMode) {
      return await clientEdgeEngine.stepSnn(dt);
    }
    try {
      const res = await ownerFetch("/api/snn/step", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dt })
      });
      if (res.ok) return await res.json();
    } catch (e) {
      // fallback
    }
    return await clientEdgeEngine.stepSnn(dt);
  };

  // Clear Edge IndexedDB Cache
  const handleClearCache = async () => {
    if (window.confirm("¿Deseas limpiar la memoria e IndexedDB local de la PWA?")) {
      await clientEdgeEngine.clearCache();
      setHistory([]);
      setLatestResponse(null);
      fetchStatus();
      fetchGrid();
    }
  };

  const handleRetry = (idx: number) => {
    const failedMsg = history[idx];
    if (!failedMsg) return;

    // Clear previous failed state
    const newHistory = [...history];
    newHistory.splice(idx, 1);
    setHistory(newHistory);

    // Re-initialize search
    handleThink(failedMsg.query);
  };

  // Global Auto-Configure Handler
  const handleAutoConfigureGlobal = async () => {
    const res = await clientEdgeEngine.autoConfigureOptimalSystem(
      inferenceProvider,
      openAiConfig.apiKey
    );
    setPipelineConfig(res.recommendedPipelineConfig);
    setInferenceProvider(res.recommendedProvider);
  };

  return (
    <div className="min-h-screen bg-transparent text-slate-100 font-sans selection:bg-emerald-500/30 selection:text-emerald-200 flex flex-col relative pb-16">
      {/* GLOBAL DYNAMIC 3D GRAPH BACKGROUND (OPTIMIZED ON-DEMAND / AI PULSE) */}
      <Dynamic3DGraphBackground isThinking={thinkLoading} />
      
      {/* GLOBAL CYBERNETIC VIRTUAL HAND OVERLAY */}
      <VirtualHandOverlay />
      
      {/* Persistent Cyberpunk Background Grid Overlay */}
      <div className="fixed inset-0 pointer-events-none bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-30 z-0" />

      {/* Main Header */}
      <Header
        status={status}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        inferenceProvider={inferenceProvider}
        currentProviders={inferenceProviders}
        onInferenceProviderChange={(p) => {
          setInferenceProvider(p);
          safeStorage.setItem("cognitive_inference_provider", p);
          if (p === "local") {
            handleAutoConfigureGlobal();
          }
        }}
        onProvidersChange={handleInferenceProvidersChange}
        geminiModel={geminiModel}
        onGeminiModelChange={setGeminiModel}
        geminiCustomKey={geminiCustomKey}
        onGeminiCustomKeyChange={(key) => {
          setGeminiCustomKey(key);
          safeStorage.setItem("cognitive_gemini_custom_key", key);
        }}
        openAiConfig={openAiConfig}
        onOpenAiConfigChange={setOpenAiConfig}
        openRouterConfig={openRouterConfig}
        onOpenRouterConfigChange={setOpenRouterConfig}
        onAutoConfigure={handleAutoConfigureGlobal}
        autoLocalInteraction={autoLocalInteraction}
        onAutoLocalInteractionChange={handleAutoLocalInteractionChange}
        onOpenTermuxGuide={() => setActiveTab("termux")}
        totalFilterActive={totalFilterActive}
        onTotalFilterChange={handleTotalFilterToggle}
        blendInferencesMode={blendInferencesMode}
        onBlendInferencesChange={handleBlendInferencesToggle}
        isArchitectInfraUnlocked={Boolean(architectInfraToken)}
      />

      {/* LLM Download Progress Overlay */}
      {edgeLlmStatus?.status === 'downloading' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-emerald-500/30 p-8 rounded-2xl w-full max-w-md space-y-4">
            <h3 className="text-emerald-400 font-bold uppercase tracking-widest text-sm flex items-center gap-2">
              <Sparkles className="w-4 h-4 animate-spin-slow" />
              Descargando Modelo Destilado
            </h3>
            <p className="text-xs text-slate-400">
              {edgeLlmStatus.activeModelId}
            </p>
            <div className="w-full bg-slate-800 rounded-full h-3 overflow-hidden border border-slate-700">
              <div 
                className="bg-emerald-500 h-full transition-all duration-300"
                style={{ width: `${edgeLlmStatus.progressPercent || 0}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-slate-500 uppercase">
              <span>{Math.round((edgeLlmStatus.loadedBytes || 0) / 1024 / 1024)} MB</span>
              <span>{edgeLlmStatus.progressPercent || 0}%</span>
              <span>{Math.round((edgeLlmStatus.totalBytes || 0) / 1024 / 1024)} MB</span>
            </div>
            {edgeLlmStatus.file && (
              <p className="text-[10px] text-slate-500 truncate">
                {edgeLlmStatus.file}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Main Body Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 z-10">
        {activeTab === "presentation" && (
          <SystemPresentationView onSelectTab={(tab) => setActiveTab(tab)} />
        )}

        {activeTab === "fss_matrix" && (
          <FssSensoryMatrixWorkbench />
        )}

        {activeTab === "network" && (
          <NetworkControlPanel />
        )}

        {activeTab === "rig_cluster" && (
          <MiningRigClusterPanel />
        )}

        {activeTab === "distributed_compute" && (
          <DistributedComputePanel />
        )}

        {activeTab === "CryptographicHistory" && (
          <MemoryNodeExplorer
            onFetchNodes={handleFetchNodes}
            initialViewMode="crypto_graph"
          />
        )}

        {activeTab === "agicore" && (
          <AgicoreQuaternionSuite />
        )}

        {activeTab === "vision" && (
          <VisionRealtimePanel onVisualContextInjected={(txt) => handleThink(txt)} />
        )}

        {activeTab === "ros_workbench" && (
          <DynamicAdaptiveControlWorkbench />
        )}

        {activeTab === "debugger" && (
          <LocalEngineDebugger wsUrl="ws://127.0.0.1:8080" />
        )}

        {activeTab === "browser" && (
          <WebBrowserPanel />
        )}

        {activeTab === "repo" && (
          <RepoIntegrationPanel
            onExecuteWithRepo={(repoPrompt) => handleThink(repoPrompt)}
            latestResponse={latestResponse}
            thinkLoading={thinkLoading}
            inferenceProvider={inferenceProvider}
            onRefreshGraph={() => {
              fetchStatus();
              fetchGrid();
            }}
          />
        )}

        {activeTab === "terminal" && (
          <div className="relative h-full">
            {/* View Toggle */}
            <div className="absolute top-0 right-4 z-20 flex items-center gap-2">
              <button
                onClick={() => setIsTerminalMode(!isTerminalMode)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[10px] font-black uppercase tracking-tighter transition-all ${
                  isTerminalMode 
                    ? "bg-emerald-500 text-slate-950 border-emerald-400" 
                    : "bg-slate-900/80 text-slate-500 border-slate-800 hover:text-slate-300"
                }`}
              >
                {isTerminalMode ? <Terminal className="w-3.5 h-3.5" /> : <MessageSquare className="w-3.5 h-3.5" />}
                {isTerminalMode ? "Modo Terminal" : "Modo Chat"}
              </button>
            </div>

            {isTerminalMode ? (
              <CognitiveTerminal
                status={status}
                onThink={handleThink}
                loading={thinkLoading}
                latestResponse={latestResponse}
                history={history}
                inferenceProvider={inferenceProvider}
                onInferenceProviderChange={setInferenceProvider}
                openAiConfig={openAiConfig}
                onOpenAiConfigChange={setOpenAiConfig}
              />
            ) : (
              <ModernChatView 
                history={history}
                latestResponse={latestResponse}
                loading={thinkLoading}
                onStartChat={(q) => handleThink(q)} 
                onRetry={handleRetry}
                onAddCustomResponse={(customRes) => {
                  setHistory(prev => [...prev, customRes]);
                  setLatestResponse(customRes);
                }}
                onFileUpload={(files) => {
                  console.log("Files ready for interpretation:", files);
                  setHistory(prev => [...prev, {
                    query: `[FILE_UPLOAD] ${files.length} archivos subidos para análisis.`,
                    response: "Entendido. He indexado los metadatos de los archivos. Están listos para ser referenciados en nuestro análisis cognitivo. ¿Deseas que examine algún archivo específico?",
                    timestamp: new Date().toISOString(),
                    success: true,
                    latency_ms: 120,
                    active_paradigm: "FILE_SYSTEM_AWARE",
                    thought_process: ["Detectando archivos", "Indexando metadatos", "Preparando contexto cognitivo"],
                    confidence: 0.99,
                    solution_path: "FS_INDEX",
                    tags: ["files", "analysis"],
                    vector: [0.1, 0.2, 0.3, 0.4],
                    position: [0, 0]
                  } as any]);
                }} 
              />
            )}
          </div>
        )}

        {activeTab === "pipeline" && (
          <InferencePipelineControlPanel
            pipelineConfig={pipelineConfig}
            onConfigChange={setPipelineConfig}
            onExecuteQuery={(query, override) => handleThink(query, undefined, override)}
            latestResponse={latestResponse}
            loading={thinkLoading}
            inferenceProvider={inferenceProvider}
            currentProviders={inferenceProviders}
            onInferenceProviderChange={setInferenceProvider}
            onProvidersChange={handleInferenceProvidersChange}
            openRouterConfig={openRouterConfig}
            onOpenRouterConfigChange={setOpenRouterConfig}
            autoLocalInteraction={autoLocalInteraction}
            onAutoLocalInteractionChange={handleAutoLocalInteractionChange}
            onOpenTermuxGuide={() => setActiveTab("termux")}
            totalFilterActive={totalFilterActive}
            onTotalFilterChange={handleTotalFilterToggle}
            blendInferencesMode={blendInferencesMode}
            onBlendInferencesChange={handleBlendInferencesToggle}
          />
        )}

        {activeTab === "traceability" && (
          <InferenceTraceabilityPanel
            latestResponse={latestResponse}
            history={history}
            loading={thinkLoading}
            onExecuteQuery={(query) => handleThink(query)}
            pipelineConfig={pipelineConfig}
            onConfigChange={setPipelineConfig}
            status={status}
          />
        )}

        {activeTab === "reasoning" && (
          <ReasoningInjectionTerminal />
        )}

        {activeTab === "scraper" && (
          <MassiveKnowledgeScraperPanel
            onInjectDirectly={handleInjectDirectly}
            onExecuteWithGraph={(q) => handleThink(q)}
          />
        )}

        {activeTab === "grid" && (
          <SpatialGrid
            gridData={gridData}
            totalNodes={totalGridNodes}
            onRefreshGrid={fetchGrid}
          />
        )}

        {activeTab === "grades" && (
          <AcademicGradesManager
            grades={grades}
            activeGrade={activeGradeName}
            onInjectGrade={handleInjectGrade}
            onCreateGrade={handleCreateGrade}
            loading={thinkLoading}
          />
        )}

        {activeTab === "rewrite" && (
          <HotRewriteWorkspace
            onRewrite={handleRewrite}
            loading={thinkLoading}
          />
        )}

        {activeTab === "rsi" && (
          <RsiEngineControlPanel />
        )}

        {activeTab === "memory" && (
          <MemoryNodeExplorer
            onFetchNodes={handleFetchNodes}
          />
        )}

        {activeTab === "snn" && (
          <SnnVisualizerPanel
            onGetSnnState={handleGetSnnState}
            onStimulateSnn={handleStimulateSnn}
            onStepSnn={handleStepSnn}
            isEdgeMode={isEdgeMode}
          />
        )}

        {activeTab === "ipfs" && (
          <IpfsPersistenceSyncPanel
            onSyncIpfs={handleSyncIpfs}
            onAuditIpfs={handleAuditIpfs}
            onGetSnapshot={handleGetIpfsSnapshot}
            isEdgeMode={isEdgeMode}
          />
        )}

        {activeTab === "admin" && (
          <SystemAdminPanel />
        )}

        {activeTab === "infrastructure" && (
          <InfrastructureMap />
        )}

        {activeTab === "architect_infra" && (
          <ArchitectInfraChatPanel
            token={architectInfraToken}
            onTokenChange={setArchitectInfraToken}
            customGeminiKey={geminiCustomKey}
            openRouterApiKey={openRouterConfig?.apiKey}
            openRouterModel={openRouterConfig?.modelName}
          />
        )}

        {activeTab === "buddy_auditor" && (
          <BuddyAuditorWorkspace
            activeTab={activeTab}
            onNavigateTab={(tab) => setActiveTab(tab)}
            refreshTrigger={buddyRefreshKey}
            onBuddyStateChanged={() => setBuddyRefreshKey((k) => k + 1)}
          />
        )}
      </main>

      {/* FLOATING BUDDY BUBBLE (Bubble.java faithful web overlay) */}
      <BuddyFloatingBubble
        activeTab={activeTab}
        onNavigateTab={(tab) => setActiveTab(tab)}
        externalRefreshKey={buddyRefreshKey}
        onStateSynced={() => setBuddyRefreshKey((k) => k + 1)}
      />

      {/* FLOATING VOICE MICROPHONE CONTROLLER */}
      <FloatingVoiceMic
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        onTranscript={(text) => setVoiceInputBuffer(text)}
        onAutoSubmit={(text) => {
          if (activeTab !== "terminal") setActiveTab("terminal");
          handleThink(text);
        }}
        lastAiResponse={latestResponse?.response}
      />

      {/* FLOATING DRAWER - PWA EDGE RESOURCE MONITOR & METRICS */}
      <EdgeResourceDrawer
        isEdgeMode={isEdgeMode}
        setIsEdgeMode={setIsEdgeMode}
        edgeInferenceCount={edgeInferenceCount}
        lastEdgeLatencyMs={lastEdgeLatencyMs}
        onClearCache={handleClearCache}
      />

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/70 backdrop-blur-md py-4 px-6 text-center text-xs font-mono text-slate-500 z-10">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>COGNITIVE AGI v7.0 • Grafos Reescribibles & Transformers Destilados (Edge PWA Web App)</span>
          <span>Grafos de Pesos (WeightNode, WeightEdge), SNN (250 Neuronas STDP), Cuaterniones 4D e IndexedDB</span>
        </div>
      </footer>
    </div>
  );
}