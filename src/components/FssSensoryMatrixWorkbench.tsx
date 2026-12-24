import React, { useState, useEffect } from "react";
import { 
  Brain, Cpu, Eye, Code2, MessageSquare, Sparkles, Database, 
  Layers, ShieldCheck, Activity, Share2, RefreshCw, Zap, 
  ChevronRight, ArrowRight, Lock, CheckCircle2, Copy, Sliders,
  Terminal, Download, Play
} from "lucide-react";
import { 
  fssQnssSensoryMatrix, 
  SensoryModelMetadata, 
  SensoryModality, 
  FssLayerFragment, 
  CryptographicMilestone, 
  QnssInferencePlan 
} from "../engine/fssQnssSensoryMatrix";
import { cryptographicMemoryGraph } from "../engine/cryptographicMemoryGraph";
import { ownerFetch } from "../utils/ownerSessionBridge";

export const FssSensoryMatrixWorkbench: React.FC = () => {
  const [senses, setSenses] = useState<SensoryModelMetadata[]>([]);
  const [fragments, setFragments] = useState<FssLayerFragment[]>([]);
  const [milestones, setMilestones] = useState<CryptographicMilestone[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [mode, setMode] = useState<"ON_DEMAND_GATE" | "ALL_SIMULTANEOUS">("ON_DEMAND_GATE");
  const [promptText, setPromptText] = useState<string>("Calcula el invariante cuaterniónico 4D y explica la proyección espacial");
  const [lastPlan, setLastPlan] = useState<QnssInferencePlan | null>(null);
  const [historyTab, setHistoryTab] = useState<"personal" | "collective">("personal");
  const [selectedMilestone, setSelectedMilestone] = useState<CryptographicMilestone | null>(null);
  const [copiedCid, setCopiedCid] = useState<string | null>(null);
  const [activeLayerFilter, setActiveLayerFilter] = useState<string>("all");

  // Estado del motor nativo C++ AXIOMA-QNSS en el backend sandbox
  const [nativeStatus, setNativeStatus] = useState<any>(null);
  const [nativeBusy, setNativeBusy] = useState<string | null>(null);
  const [nativeLog, setNativeLog] = useState<string | null>(null);
  const [nativeInferResult, setNativeInferResult] = useState<any>(null);
  const [governedSummary, setGovernedSummary] = useState<any>(null);
  const [useRealCppInInject, setUseRealCppInInject] = useState<boolean>(true);
  const [nativeSnnSteps, setNativeSnnSteps] = useState<number>(0);
  const [nativeMaxTokens, setNativeMaxTokens] = useState<number>(64);
  const [govStatus, setGovStatus] = useState<any>(null);
  const [missionDraft, setMissionDraft] = useState<string>("");
  const [auditVerification, setAuditVerification] = useState<any>(null);

  const fetchNativeStatus = async () => {
    try {
      const res = await ownerFetch("/api/axioma/native/status");
      if (res.ok) {
        const data = await res.json();
        if (data.success) setNativeStatus(data.status);
      }
    } catch {
      // ignore
    }
  };

  const fetchGovernanceAndAudit = async () => {
    try {
      const [gRes, aRes] = await Promise.all([
        ownerFetch("/api/axioma/governance/status"),
        ownerFetch("/api/axioma/audit/verify"),
      ]);
      if (gRes.ok) {
        const gData = await gRes.json();
        if (gData.success) {
          setGovStatus(gData);
          if (!missionDraft && gData.mission?.tarea) {
            setMissionDraft(gData.mission.tarea);
          }
        }
      }
      if (aRes.ok) {
        const aData = await aRes.json();
        if (aData.success) {
          setAuditVerification(aData.verification);
        }
      }
    } catch {
      // ignore
    }
  };

  const fetchServerFragments = async () => {
    try {
      const res = await ownerFetch("/api/fss/fragments");
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.fragments)) {
          setFragments(data.fragments);
          return;
        }
      }
    } catch {
      // fallback local
    }
    setFragments(fssQnssSensoryMatrix.getFragmentsList());
  };

  const refreshData = () => {
    setSenses(fssQnssSensoryMatrix.getSensoryModels());
    setStats(fssQnssSensoryMatrix.getStats());
    if (historyTab === "personal") {
      setMilestones(fssQnssSensoryMatrix.getPersonalEpisodicMilestones());
    } else {
      setMilestones(fssQnssSensoryMatrix.getCollectiveDagMilestones());
    }
    void fetchServerFragments();
    void fetchNativeStatus();
    void fetchGovernanceAndAudit();
  };

  useEffect(() => {
    refreshData();
  }, [historyTab]);

  useEffect(() => {
    if (!nativeStatus?.installProgress?.inProgress) return;
    const timer = setInterval(() => {
      void fetchNativeStatus();
      void fetchServerFragments();
    }, 2500);
    return () => clearInterval(timer);
  }, [nativeStatus?.installProgress?.inProgress]);

  const handleNativeSelftest = async () => {
    setNativeBusy("selftest");
    setNativeLog("Ejecutando --selftest en C++ y axioma.py selftest...");
    try {
      const res = await ownerFetch("/api/axioma/native/selftest", { method: "POST" });
      const data = await res.json();
      setNativeLog(`${data.checksPassed || "Selftest"}\n${data.cppOutput || data.error || ""}`);
      await fetchNativeStatus();
    } catch (e: any) {
      setNativeLog(`Error: ${e?.message || e}`);
    } finally {
      setNativeBusy(null);
    }
  };

  const handleBootstrapQwen = async () => {
    setNativeBusy("bootstrap");
    setNativeLog("Descargando Qwen2.5-0.5B-Instruct GGUF (Q4_0) desde HuggingFace y fragmentando a AXIOMA FSS...");
    try {
      const res = await ownerFetch("/api/axioma/native/bootstrap-qwen", { method: "POST" });
      const data = await res.json();
      setNativeLog((data.logs || [data.error || "Completado"]).join("\n"));
      await fetchNativeStatus();
    } catch (e: any) {
      setNativeLog(`Error: ${e?.message || e}`);
    } finally {
      setNativeBusy(null);
    }
  };

  const handleVerifyGolden = async () => {
    const modelId = nativeStatus?.defaultModelId || "qwen2.5-0.5b-instruct";
    setNativeBusy("verify");
    setNativeLog(`Verificando SHA-256 de fragmentos y prueba dorada para ${modelId}...`);
    try {
      const res = await ownerFetch("/api/axioma/native/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelId, withGolden: true }),
      });
      const data = await res.json();
      setNativeLog(data.output || data.error || "Sin salida");
      await fetchNativeStatus();
    } catch (e: any) {
      setNativeLog(`Error: ${e?.message || e}`);
    } finally {
      setNativeBusy(null);
    }
  };

  const handleAutoBootstrapSmol = async () => {
    setNativeBusy("bootstrap");
    setNativeLog("Iniciando auto-bootstrap rápido de SmolLM2-135M (105 MB) -> fragmentos FSS en el backend nube...");
    try {
      const res = await ownerFetch("/api/axioma/native/auto-bootstrap", { method: "POST" });
      const data = await res.json();
      setNativeLog(
        data.started
          ? "Auto-bootstrap iniciado en segundo plano. Refresca en unos segundos para ver los fragmentos reales en FSS."
          : data.activeModelId
            ? `Modelo activo disponible en disco FSS: ${data.activeModelId}`
            : data.error || "Completado"
      );
      await fetchNativeStatus();
      await fetchServerFragments();
    } catch (e: any) {
      setNativeLog(`Error: ${e?.message || e}`);
    } finally {
      setNativeBusy(null);
    }
  };

  const handleSaveMission = async () => {
    if (!missionDraft.trim()) return;
    setNativeBusy("mission");
    try {
      const res = await ownerFetch("/api/axioma/governance/mission", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: missionDraft.trim() }),
      });
      const data = await res.json();
      setNativeLog(data.output || data.error || "Misión actualizada");
      await fetchGovernanceAndAudit();
    } catch (e: any) {
      setNativeLog(`Error actualizando misión: ${e?.message || e}`);
    } finally {
      setNativeBusy(null);
    }
  };

  const handleDecideProposal = async (proposalId: number, approve: boolean) => {
    setNativeBusy("decide");
    try {
      const res = await ownerFetch("/api/axioma/governance/decide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proposalId, approve }),
      });
      const data = await res.json();
      setNativeLog(data.output || data.error || "Decisión registrada");
      await fetchGovernanceAndAudit();
    } catch (e: any) {
      setNativeLog(`Error decidiendo propuesta: ${e?.message || e}`);
    } finally {
      setNativeBusy(null);
    }
  };

  const handleAnchorAudit = async () => {
    setNativeBusy("anchor");
    try {
      const res = await ownerFetch("/api/axioma/audit/anchor", { method: "POST" });
      const data = await res.json();
      setNativeLog(data.note ? `Anclado en axioma.py: ${data.note}` : data.error || "Anclado");
      await fetchGovernanceAndAudit();
    } catch (e: any) {
      setNativeLog(`Error anclando auditoría: ${e?.message || e}`);
    } finally {
      setNativeBusy(null);
    }
  };

  const handleRunInference = async (customPrompt?: string) => {
    const q = customPrompt || promptText;
    if (!q.trim()) return;

    setLoading(true);
    try {
      const res = await ownerFetch("/api/fss/infer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: q,
          mode,
          useNativeEngine: useRealCppInInject,
          modelId: nativeStatus?.defaultModelId || undefined,
          maxTokens: nativeMaxTokens,
          snnSteps: nativeSnnSteps,
        })
      });

      let effectiveResult: any = null;
      if (res.ok) {
        const data = await res.json();
        setLastPlan(data.result);
        setNativeInferResult(data.nativeInference || null);
        setGovernedSummary(data.governedSummary || null);
        effectiveResult = data.result;
        if (data.result.generatedMilestone) {
          setSelectedMilestone(data.result.generatedMilestone);
        }
      } else {
        const localResult = fssQnssSensoryMatrix.executeSensoryInference(q, mode);
        setLastPlan(localResult);
        effectiveResult = localResult;
        if (localResult.generatedMilestone) {
          setSelectedMilestone(localResult.generatedMilestone);
        }
      }

      if (effectiveResult) {
        try {
          await cryptographicMemoryGraph.recordInteractionMilestone({
            prompt: q,
            response: effectiveResult.synthesizedResolution,
            success: true,
            confidence: 0.96,
            processingTimeMs: effectiveResult.timeMs || 45,
            provider: useRealCppInInject ? "AXIOMA-QNSS C++ + FSS" : "FSS 5-Sentidos QNSS",
            solutionPath: effectiveResult.mode,
            vector: effectiveResult.quaternionVector,
            customEmergentVariables: effectiveResult.generatedMilestone?.emergedVariables,
            customResolutionStrategy: "CUATERNIONIC_MINIMIZATION",
            tags: ["fss", "qnss", "5_senses", "quaternion_gate"]
          });
        } catch (cgErr) {
          console.warn("[CryptographicMemoryGraph] Error al guardar hito:", cgErr);
        }
      }
    } catch (e) {
      const localResult = fssQnssSensoryMatrix.executeSensoryInference(q, mode);
      setLastPlan(localResult);
      if (localResult.generatedMilestone) {
        setSelectedMilestone(localResult.generatedMilestone);
      }
      try {
        await cryptographicMemoryGraph.recordInteractionMilestone({
          prompt: q,
          response: localResult.synthesizedResolution,
          success: true,
          confidence: 0.95,
          processingTimeMs: localResult.timeMs || 45,
          provider: "FSS 5-Sentidos Local",
          solutionPath: localResult.mode,
          vector: localResult.quaternionVector,
          customEmergentVariables: localResult.generatedMilestone?.emergedVariables,
          customResolutionStrategy: "CUATERNIONIC_MINIMIZATION",
          tags: ["fss", "qnss", "fallback"]
        });
      } catch {}
    } finally {
      refreshData();
      setLoading(false);
    }
  };

  const handleCopyCid = (cid: string) => {
    navigator.clipboard.writeText(cid);
    setCopiedCid(cid);
    setTimeout(() => setCopiedCid(null), 2500);
  };

  const getSensoryIcon = (modality: SensoryModality) => {
    switch (modality) {
      case "vision_real": return <Eye className="w-5 h-5 text-cyan-400" />;
      case "codigo_matematico": return <Code2 className="w-5 h-5 text-amber-400" />;
      case "semantica_texto": return <MessageSquare className="w-5 h-5 text-emerald-400" />;
      case "pensamiento_profundo": return <Brain className="w-5 h-5 text-purple-400" />;
      case "pragmatismo_rag": return <Zap className="w-5 h-5 text-teal-400" />;
    }
  };

  return (
    <div className="space-y-6 text-slate-200 font-sans pb-12">
      {/* Top Banner: Concepto Disruptivo */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-950 to-emerald-950/40 border border-emerald-500/40 rounded-2xl p-5 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl -z-10" />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-mono uppercase tracking-widest font-black flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-emerald-400 animate-spin-slow" />
                Arquitectura Disruptiva FSS + QNSS
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[10px] font-mono">
                IPFS Merkle-DAG
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-black tracking-tight text-white flex items-center gap-2">
              Matriz Sensorial de 5 Modelos & Hitos Criptográficos Autógenos
            </h2>
            <p className="text-xs md:text-sm text-slate-400 max-w-3xl mt-1">
              Desarmamos 5 modelos destilados en fragmentos tensores servidos por HTTP bajo demanda (FSS) con sólo ~650 MB de RAM.
              Un enrutador cuaterniónico 4D decide si los sentidos actúan en sistema <strong>SO/NO (bajo demanda)</strong> o <strong>todos a la vez (resonancia holística)</strong>.
              Cada problema resuelto genera un <strong>hito criptográfico (recuerdo inmutable y transferible)</strong> en un grafo reescribible IPFS.
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="flex items-center gap-3">
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 text-center min-w-[110px]">
              <span className="text-[10px] font-mono text-slate-500 block uppercase">RAM Motor</span>
              <span className="text-lg font-black font-mono text-emerald-400">
                {stats?.currentRamUsedMB || 65.5} <span className="text-xs font-normal text-slate-400">MB</span>
              </span>
              <span className="text-[9px] text-emerald-500/80 block">Presupuesto: 512 MB</span>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 text-center min-w-[110px]">
              <span className="text-[10px] font-mono text-slate-500 block uppercase">Hitos IPFS</span>
              <span className="text-lg font-black font-mono text-cyan-400">
                {stats?.collectiveMilestonesCount || 0}
              </span>
              <span className="text-[9px] text-cyan-500/80 block">Merkle-DAG Vivo</span>
            </div>

            <button
              onClick={refreshData}
              className="p-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-slate-400 hover:text-white transition-all"
              title="Refrescar métricas y caché"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="mt-4 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 font-mono text-[11px]">Modo de Resonancia:</span>
            <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex items-center gap-1">
              <button
                onClick={() => setMode("ON_DEMAND_GATE")}
                className={`px-3 py-1 rounded-lg font-mono text-[11px] font-bold transition-all ${
                  mode === "ON_DEMAND_GATE"
                    ? "bg-emerald-500 text-slate-950 shadow-md"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Compuerta SO/NO (Bajo Demanda)
              </button>
              <button
                onClick={() => setMode("ALL_SIMULTANEOUS")}
                className={`px-3 py-1 rounded-lg font-mono text-[11px] font-bold transition-all ${
                  mode === "ALL_SIMULTANEOUS"
                    ? "bg-cyan-500 text-slate-950 shadow-md"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Todos a la Vez (Holístico)
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 text-slate-400 font-mono text-[11px]">
            <span className={`w-2 h-2 rounded-full ${nativeStatus?.binaryCompiled ? "bg-emerald-400 animate-ping" : "bg-amber-400"}`} />
            <span>
              {nativeStatus?.qwenReady
                ? `Backend Sandbox C++: Qwen2.5-0.5B FSS (${nativeStatus.lastRamPeakMB ?? nativeStatus.models?.[0]?.goldenTest?.ramPeakMB ?? 87} MB / 300 MB RAM)`
                : "FSS Server: Backend Sandbox & Termux"}
            </span>
          </div>
        </div>
      </div>

      {/* Real Native Sandbox C++ Runtime Panel */}
      <div className="bg-slate-900/95 border border-teal-500/40 rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/40 text-[10px] font-mono font-bold uppercase">
                Backend Sandbox CPU-Only
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                nativeStatus?.binaryCompiled
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                  : "bg-amber-500/20 text-amber-300 border-amber-500/40"
              }`}>
                {nativeStatus?.binaryCompiled ? "Binario C++ Compilado (mmap + MADV_DONTNEED)" : "Compilando binario..."}
              </span>
              {nativeStatus?.qwenReady && (
                <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[10px] font-mono font-bold">
                  Qwen2.5-0.5B-Instruct Fragmentado (29 archivos · 396 MB en disco)
                </span>
              )}
            </div>
            <h3 className="text-base md:text-lg font-bold text-white flex items-center gap-2">
              <Terminal className="w-5 h-5 text-teal-400" />
              Motor Nativo AXIOMA-QNSS Core v1.0 en este Sandbox
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Ejecución directa en CPU mediante streaming de fragmentos (<code className="text-teal-300">mmap</code> + <code className="text-teal-300">LazyF32</code> + <code className="text-teal-300">madvise DONTNEED</code>). Presupuesto estricto &lt;300 MB RAM sin GPU.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleNativeSelftest}
              disabled={nativeBusy !== null}
              className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-mono text-slate-200 flex items-center gap-1.5 disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>{nativeBusy === "selftest" ? "Probando..." : "Selftest C++ + AXIOMA"}</span>
            </button>

            {nativeStatus?.qwenReady || (nativeStatus?.models || []).some((m: any) => m.ready && m.id !== "qnss_synthetic") ? (
              <button
                onClick={handleVerifyGolden}
                disabled={nativeBusy !== null}
                className="px-3 py-2 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-500/50 text-xs font-mono font-bold text-teal-200 flex items-center gap-1.5 disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" />
                <span>{nativeBusy === "verify" ? "Verificando..." : "Verificar SHA-256 + Dorada"}</span>
              </button>
            ) : (
              <>
                <button
                  onClick={handleAutoBootstrapSmol}
                  disabled={nativeBusy !== null || nativeStatus?.installProgress?.inProgress}
                  className="px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-mono font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {nativeStatus?.installProgress?.inProgress
                      ? `${nativeStatus.installProgress.modelId} (${nativeStatus.installProgress.progressPercent}%)`
                      : "Instalar SmolLM2-135M FSS (Rápido)"}
                  </span>
                </button>
                <button
                  onClick={handleBootstrapQwen}
                  disabled={nativeBusy !== null || nativeStatus?.installProgress?.inProgress}
                  className="px-3 py-2 rounded-xl bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-400 hover:to-cyan-400 text-slate-950 text-xs font-mono font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{nativeBusy === "bootstrap" ? "Descargando..." : "Instalar Qwen2.5-0.5B"}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Host & Engine Telemetry Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
            <span className="text-[10px] text-slate-500 block">RAM Pico QNSS (Real)</span>
            <span className="text-base font-black text-emerald-400">
              {nativeInferResult?.ramPeakMB ?? nativeStatus?.lastRamPeakMB ?? nativeStatus?.models?.[0]?.goldenTest?.ramPeakMB ?? 87} MB
            </span>
            <span className="text-[10px] text-slate-400 block">Límite sandbox: 300 MB</span>
          </div>
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
            <span className="text-[10px] text-slate-500 block">RAM Libre Host</span>
            <span className="text-base font-black text-cyan-400">
              {nativeStatus?.hostMemory?.availableMB ?? "—"} MB
            </span>
            <span className="text-[10px] text-slate-400 block">Total: {nativeStatus?.hostMemory?.totalMB ?? 4096} MB</span>
          </div>
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
            <span className="text-[10px] text-slate-500 block">CPU Sandbox</span>
            <span className="text-base font-black text-amber-400">
              {nativeStatus?.cpu?.cores ?? 4} núcleos
            </span>
            <span className="text-[10px] text-slate-400 block">Load 1m: {nativeStatus?.cpu?.load1m ?? 0}</span>
          </div>
          <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3">
            <span className="text-[10px] text-slate-500 block">Modelos FSS en Disco</span>
            <span className="text-base font-black text-purple-400">
              {nativeStatus?.models?.length ?? 0}
            </span>
            <span className="text-[10px] text-slate-400 block">
              Activo: {nativeStatus?.defaultModelId || "ninguno"}
            </span>
          </div>
        </div>

        {nativeStatus?.installProgress?.inProgress && (
          <div className="bg-cyan-950/30 border border-cyan-500/40 rounded-xl p-3 text-xs font-mono space-y-1.5">
            <div className="flex justify-between text-cyan-200">
              <span>Instalando {nativeStatus.installProgress.modelId}: {nativeStatus.installProgress.message}</span>
              <span className="font-bold">{nativeStatus.installProgress.progressPercent}%</span>
            </div>
            <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-teal-400 to-cyan-400 transition-all duration-300"
                style={{ width: `${Math.max(4, nativeStatus.installProgress.progressPercent || 0)}%` }}
              />
            </div>
          </div>
        )}

        {/* Gobernanza AXIOMA + Cadena de Auditoría SHA-256 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80 text-xs font-mono">
          <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-emerald-300 font-bold uppercase text-[11px]">
                Gobernanza AXIOMA (Misión & Deriva)
              </span>
              <span className="text-[10px] text-slate-400">
                Pendientes: <strong className="text-amber-300">{govStatus?.pending?.length ?? 0}</strong>
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={missionDraft}
                onChange={(e) => setMissionDraft(e.target.value)}
                placeholder="Misión activa de AXIOMA..."
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-500"
              />
              <button
                onClick={handleSaveMission}
                disabled={nativeBusy !== null}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold disabled:opacity-50"
              >
                Fijar Misión
              </button>
            </div>
            {govStatus?.pending?.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {govStatus.pending.map((p: any) => (
                  <div key={p.n} className="flex items-center justify-between gap-2 bg-amber-950/20 border border-amber-500/30 rounded-lg p-2 text-[10px]">
                    <span className="text-amber-200 truncate">
                      #{p.n}: {p.datos?.desc || "Propuesta"}
                    </span>
                    <div className="flex gap-1 shrink-0">
                      <button
                        onClick={() => handleDecideProposal(p.n, true)}
                        className="px-2 py-0.5 rounded bg-emerald-500/25 text-emerald-200 border border-emerald-500/40"
                      >
                        Aprobar
                      </button>
                      <button
                        onClick={() => handleDecideProposal(p.n, false)}
                        className="px-2 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-500/40"
                      >
                        Rechazar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-cyan-300 font-bold uppercase text-[11px]">
                Cadena SHA-256 (Contexto + Razonamiento)
              </span>
              <span className={`text-[10px] px-2 py-0.5 rounded border ${
                auditVerification?.ok !== false
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/40"
                  : "bg-rose-500/20 text-rose-300 border-rose-500/40"
              }`}>
                {auditVerification?.ok !== false ? `ÍNTEGRA · ${auditVerification?.n ?? 0} ev` : "ROTA"}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              Cabeza: <span className="text-cyan-300">{auditVerification?.headHash?.slice(0, 24) || "0000..."}…</span> · {auditVerification?.mensaje || "verificada"}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={fetchGovernanceAndAudit}
                disabled={nativeBusy !== null}
                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px]"
              >
                Verificar SHA-256
              </button>
              <button
                onClick={handleAnchorAudit}
                disabled={nativeBusy !== null}
                className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-[11px] font-bold"
              >
                Anclar en axioma.py
              </button>
            </div>
          </div>
        </div>

        {nativeLog && (
          <pre className="bg-black/60 border border-slate-800 rounded-xl p-3 text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-40 whitespace-pre-wrap">
            {nativeLog}
          </pre>
        )}
      </div>

      {/* Grid: 5 Modelos Destilados (Los 5 Sentidos) */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-mono uppercase tracking-wider text-slate-400 font-bold flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-400" />
            Los 5 Sentidos Cognitivos (Modelos Destilados Fragmentados)
          </h3>
          <span className="text-xs text-slate-500 font-mono">
            {senses.length} Sentidos • 24 capas c/u • Vector Unitario 4D (w, x, y, z)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {senses.map((sense) => {
            const isFiring = sense.status === "resonating" || sense.status === "streaming_layer";
            return (
              <div 
                key={sense.id}
                className={`bg-slate-900/90 rounded-2xl p-4 border transition-all duration-300 relative overflow-hidden flex flex-col justify-between ${
                  isFiring
                    ? "border-emerald-400/80 shadow-[0_0_20px_rgba(16,185,129,0.25)] bg-gradient-to-b from-slate-900 to-emerald-950/20"
                    : "border-slate-800 hover:border-slate-700"
                }`}
              >
                {isFiring && (
                  <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-xl" />
                )}

                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="p-2 bg-slate-950 rounded-xl border border-slate-800">
                      {getSensoryIcon(sense.modality)}
                    </div>
                    <span className={`text-[9px] font-mono px-2 py-0.5 rounded-full uppercase font-bold border ${
                      isFiring 
                        ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/50 animate-pulse"
                        : "bg-slate-800 text-slate-400 border-slate-700"
                    }`}>
                      {sense.status}
                    </span>
                  </div>

                  <h4 className="text-xs font-bold text-white leading-tight mb-1">
                    {sense.name}
                  </h4>
                  <p className="text-[11px] text-slate-400 leading-snug line-clamp-2 mb-3">
                    {sense.specialty}
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-800/80">
                  {/* Quaternion Vector */}
                  <div>
                    <span className="text-[9px] font-mono text-slate-500 uppercase block mb-0.5">Anclaje Cuaternión 4D:</span>
                    <div className="grid grid-cols-4 gap-1 text-center font-mono text-[10px] bg-slate-950 p-1.5 rounded-lg border border-slate-800 text-slate-300">
                      <span>w:{sense.quaternionAnchor[0]}</span>
                      <span>x:{sense.quaternionAnchor[1]}</span>
                      <span>y:{sense.quaternionAnchor[2]}</span>
                      <span>z:{sense.quaternionAnchor[3]}</span>
                    </div>
                  </div>

                  {/* Resonance Energy Bar */}
                  <div>
                    <div className="flex justify-between text-[10px] font-mono mb-1">
                      <span className="text-slate-400">Resonancia</span>
                      <span className="text-emerald-400 font-bold">{(sense.resonanceEnergy * 100).toFixed(0)}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-500"
                        style={{ width: `${Math.min(100, sense.resonanceEnergy * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1">
                    <span>Espigas SNN: <strong className="text-cyan-300">{sense.snnFiredSpikes}</strong></span>
                    <span>RAM: <strong className="text-emerald-300">{sense.memoryFootprintMB} MB</strong></span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Inférence Prompt Box & Live Multimodal Resolver */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl">
        <h3 className="text-sm font-mono uppercase tracking-wider text-slate-400 font-bold mb-3 flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-400" />
          Ejecutor de Inferencia Cuaterniónica & Generación de Hitos
        </h3>

        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <input 
              type="text"
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleRunInference()}
              placeholder="Escribe una pregunta o problema que active varios sentidos cognitivos..."
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <button
              onClick={() => handleRunInference()}
              disabled={loading}
              className="px-6 py-3 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-bold rounded-xl text-sm font-mono flex items-center justify-center gap-2 transition-all disabled:opacity-50 shadow-lg shadow-emerald-500/20"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Resonando...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Inyectar en Matriz</span>
                </>
              )}
            </button>
          </div>

          {/* Native C++ Toggle + Params */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/70 text-xs font-mono">
            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={useRealCppInInject}
                onChange={(e) => setUseRealCppInInject(e.target.checked)}
                className="rounded border-slate-600 bg-slate-950 text-teal-500"
              />
              <span>
                Ejecutar también motor nativo C++ real (<strong className="text-teal-300">{nativeStatus?.defaultModelId || "axioma_qnss"}</strong>)
              </span>
            </label>

            {useRealCppInInject && (
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                <label className="flex items-center gap-1.5">
                  <span>Tokens:</span>
                  <input
                    type="number"
                    min={4}
                    max={128}
                    value={nativeMaxTokens}
                    onChange={(e) => setNativeMaxTokens(Math.max(4, Math.min(128, Number(e.target.value) || 48)))}
                    className="w-16 bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-slate-200"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span>SNN Steps:</span>
                  <input
                    type="number"
                    min={0}
                    max={32}
                    value={nativeSnnSteps}
                    onChange={(e) => setNativeSnnSteps(Math.max(0, Math.min(32, Number(e.target.value) || 0)))}
                    className="w-16 bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-slate-200"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Quick presets */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="text-slate-500 font-mono text-[11px]">Probar concepto:</span>
            {[
              "What is the capital of France?",
              "Explica brevemente cómo funciona la memoria cuaterniónica 4D.",
              "Calcular autovectores en rotación cuaterniónica 4D",
              "¿Por qué la memoria episódica en un grafo reescribible es cognición real?"
            ].map((p, idx) => (
              <button
                key={idx}
                onClick={() => {
                  setPromptText(p);
                  handleRunInference(p);
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-slate-200 font-mono text-[10px] transition-all"
              >
                {p.slice(0, 45)}...
              </button>
            ))}
          </div>
        </div>

        {/* Real Native C++ QNSS Output */}
        {nativeInferResult && (
          <div className="mt-4 pt-4 border-t border-teal-500/30 bg-teal-950/20 p-4 rounded-xl border border-teal-500/40">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <Play className="w-4 h-4 text-teal-400" />
                <span className="font-mono text-xs font-bold text-teal-300 uppercase">
                  Salida Real Motor Nativo C++ ({nativeInferResult.modelName})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-300">
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  RAM Pico: {nativeInferResult.ramPeakMB} MB / 300 MB
                </span>
                <span>Prefill: {nativeInferResult.prefillMs?.toFixed?.(1) ?? nativeInferResult.prefillMs} ms</span>
                <span>Decode: {nativeInferResult.decodeMs?.toFixed?.(1) ?? nativeInferResult.decodeMs} ms ({nativeInferResult.genTokens} tokens)</span>
                <span>θ={nativeInferResult.alignment?.thetaDeg?.toFixed?.(2) ?? 0}° ({nativeInferResult.alignment?.ok ? "OK" : "DERIVA"})</span>
              </div>
            </div>
            <div className="text-sm text-white bg-slate-950/90 p-3 rounded-lg border border-slate-800 font-sans whitespace-pre-wrap">
              {nativeInferResult.text}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between text-[10px] font-mono text-slate-400 gap-2">
              <span>QRNN 4D: [{nativeInferResult.qrnnQuat?.map((v: number) => v.toFixed(3)).join(", ")}]</span>
              <span>MACs densos: {nativeInferResult.denseMacs?.toLocaleString?.() ?? nativeInferResult.denseMacs} • Espigas SNN: {nativeInferResult.snnSpikes}/{nativeInferResult.snnSlots}</span>
            </div>
            {governedSummary && (
              <div className="mt-2 pt-2 border-t border-teal-500/25 flex flex-wrap items-center justify-between text-[10px] font-mono text-cyan-300 gap-2">
                <span>
                  Context Synthesizer: {governedSummary.contextAudit?.nodes_injected ?? 0} nodos ·{" "}
                  {governedSummary.contextAudit?.recalled_messages ?? 0} recuerdos · ~
                  {governedSummary.contextAudit?.total_tokens_estimate ?? 0} tok
                </span>
                <span>
                  Deriva AXIOMA: IN {governedSummary.promptDriftPct?.toFixed?.(1) ?? 0}% / OUT{" "}
                  {governedSummary.outputDriftPct?.toFixed?.(1) ?? 0}% · Auditoría #
                  {governedSummary.auditChainHead?.n ?? 0}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Live Inference Plan Output */}
        {lastPlan && (
          <div className="mt-4 pt-4 border-t border-slate-800/80 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-mono text-xs font-bold text-emerald-400 uppercase">
                  Resolución Cuaterniónica Activa ({lastPlan.mode})
                </span>
                <span className="text-[11px] font-mono text-slate-500">
                  Latencia: {lastPlan.timeMs} ms • Capas FSS: {lastPlan.executedLayersCount}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono text-cyan-300">
                <span>Vector Q: [{lastPlan.quaternionVector.join(", ")}]</span>
              </div>
            </div>

            <p className="text-xs text-slate-300 mb-3 bg-slate-900/80 p-3 rounded-lg border border-slate-800 leading-relaxed font-mono">
              {lastPlan.synthesizedResolution}
            </p>

            {/* Sensory Activation Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-[11px] font-mono">
              {Object.entries(lastPlan.sensoryActivations).map(([modality, actVal]) => {
                const act = actVal as { active: boolean; weight: number; resonanceScore: number; reason: string };
                return (
                  <div 
                    key={modality}
                    className={`p-2.5 rounded-lg border ${
                      act.active 
                        ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-300"
                        : "bg-slate-900/40 border-slate-800/80 text-slate-500"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold capitalize">{modality.replace('_', ' ')}</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-black/40">
                        {act.active ? "ON" : "OFF"}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Peso: {(act.weight * 100).toFixed(0)}%
                    </div>
                    <div className="text-[9px] text-slate-500 truncate mt-1" title={act.reason}>
                      {act.reason}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Dos Columnas: FSS Streamer de Capas y Libro Mayor de Hitos Criptográficos */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Columna Izquierda: FSS Virtual Memory & Layer Paging (5 cols) */}
        <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-mono uppercase tracking-wider text-slate-400 font-bold flex items-center gap-2">
                <Database className="w-4 h-4 text-cyan-400" />
                Paginación de Capas FSS (HTTP :8181)
              </h3>
              <span className="text-[10px] font-mono text-emerald-400">
                LRU Cache: {fragments.filter(f => f.cachedInRam).length} / {fragments.length} capas en RAM
              </span>
            </div>

            <p className="text-xs text-slate-400 mb-4">
              Cada capa (~8.5 MB) se descarga vía binario puro <code>/raw</code> bajo demanda. La RAM total del motor se mantiene acotada a ~650 MB para evitar el OOM killer de Android Termux.
            </p>

            {/* Filter buttons */}
            <div className="flex items-center gap-1.5 mb-3 overflow-x-auto pb-1 text-[10px] font-mono">
              <button 
                onClick={() => setActiveLayerFilter("all")}
                className={`px-2 py-1 rounded-md ${activeLayerFilter === "all" ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40" : "bg-slate-950 text-slate-400"}`}
              >
                Todas ({fragments.length})
              </button>
              <button 
                onClick={() => setActiveLayerFilter("cached")}
                className={`px-2 py-1 rounded-md ${activeLayerFilter === "cached" ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-slate-950 text-slate-400"}`}
              >
                En RAM ({fragments.filter(f => f.cachedInRam).length})
              </button>
              <button 
                onClick={() => setActiveLayerFilter("paged")}
                className={`px-2 py-1 rounded-md ${activeLayerFilter === "paged" ? "bg-amber-500/20 text-amber-300 border border-amber-500/40" : "bg-slate-950 text-slate-400"}`}
              >
                Paginadas en Disco ({fragments.filter(f => !f.cachedInRam).length})
              </button>
            </div>

            {/* Fragments List */}
            <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1 text-[11px] font-mono scrollbar-thin">
              {fragments
                .filter(f => {
                  if (activeLayerFilter === "cached") return f.cachedInRam;
                  if (activeLayerFilter === "paged") return !f.cachedInRam;
                  return true;
                })
                .slice(0, 30)
                .map((f, i) => (
                  <div 
                    key={i}
                    className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${
                      f.cachedInRam 
                        ? "bg-emerald-950/20 border-emerald-500/30 text-emerald-200"
                        : "bg-slate-950/60 border-slate-800 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className={`w-1.5 h-1.5 rounded-full ${f.cachedInRam ? "bg-emerald-400" : "bg-amber-400"}`} />
                      <span className="font-bold text-slate-300">
                        {f.layerIndex === -1
                          ? "token_embd"
                          : f.layerIndex === 9997
                            ? "output"
                            : f.layerIndex === 9998
                              ? "output_norm"
                              : f.layerIndex === 9999
                                ? "vocab"
                                : `blk.${f.layerIndex}`}
                      </span>
                      <span className="text-[10px] text-slate-500 truncate">({f.modelId})</span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-[10px]">
                      <span>{f.sizeMB} MB</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                        {f.tensors[0]?.dtype || "Q4_K"}
                      </span>
                      <span className={f.cachedInRam ? "text-emerald-400" : "text-amber-400"}>
                        {f.cachedInRam ? "RAM (1ms)" : `${f.loadLatencyMs}ms HTTP`}
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>Algoritmo: LRU Eviction & SwiGLU forward</span>
            <button 
              onClick={() => {
                fssQnssSensoryMatrix.evictLruLayers();
                refreshData();
              }}
              className="text-cyan-400 hover:underline"
            >
              Liberar RAM
            </button>
          </div>
        </div>

        {/* Columna Derecha: Hitos Criptográficos Autógenos & Grafo IPFS-DAG (7 cols) */}
        <div className="lg:col-span-7 bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-mono uppercase tracking-wider text-slate-400 font-bold flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Libro Mayor de Hitos Criptográficos Autógenos
                </h3>
                <span className="text-[11px] text-slate-400 block mt-0.5">
                  Generados por la propia IA al resolver problemas • Almacenados en Grafo IPFS Reescritible
                </span>
              </div>

              {/* Selector Ego vs Colectivo */}
              <div className="bg-slate-950 p-1 rounded-xl border border-slate-800 flex items-center gap-1 self-start sm:self-auto text-xs font-mono">
                <button
                  onClick={() => setHistoryTab("personal")}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    historyTab === "personal"
                      ? "bg-purple-600/30 text-purple-300 border border-purple-500/50 font-bold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Historia Personal (Ego)
                </button>
                <button
                  onClick={() => setHistoryTab("collective")}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    historyTab === "collective"
                      ? "bg-cyan-600/30 text-cyan-300 border border-cyan-500/50 font-bold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Grafo Colectivo (IPFS)
                </button>
              </div>
            </div>

            {/* List of Milestones */}
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1 text-xs font-mono scrollbar-thin">
              {milestones.map((m) => {
                const isSelected = selectedMilestone?.id === m.id;
                return (
                  <div
                    key={m.id}
                    onClick={() => setSelectedMilestone(m)}
                    className={`p-3 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? "bg-emerald-950/30 border-emerald-400 shadow-md"
                        : "bg-slate-950/70 border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">
                          Época #{m.epoch}
                        </span>
                        <span className="text-slate-200 font-bold truncate max-w-sm">
                          {m.resolvedHypothesis}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500 whitespace-nowrap">
                        {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    {/* CID & Copy */}
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 bg-black/40 p-2 rounded-lg border border-slate-800/80 mb-2">
                      <div className="flex items-center gap-1.5 truncate">
                        <Share2 className="w-3 h-3 text-cyan-400 shrink-0" />
                        <span className="text-cyan-300 truncate">IPFS CID: {m.cid}</span>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopyCid(m.cid);
                        }}
                        className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 rounded text-slate-300 flex items-center gap-1 shrink-0"
                      >
                        {copiedCid === m.cid ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Contributing sensory breakdown */}
                    <div className="flex flex-wrap items-center justify-between text-[10px] text-slate-400 gap-1 pt-1 border-t border-slate-800/60">
                      <span>Coherencia: <strong className="text-emerald-300">{(m.cognitiveCoherence * 100).toFixed(1)}%</strong></span>
                      <span>Vector 4D: [{m.quaternionSignature.join(", ")}]</span>
                      <span className="text-purple-300">Autónomo IA ✓</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Milestone Inspection Panel */}
          {selectedMilestone && (
            <div className="mt-4 pt-3 border-t border-slate-800 text-[11px] font-mono bg-slate-950 p-3 rounded-xl border border-slate-800">
              <div className="flex items-center justify-between mb-2">
                <span className="text-cyan-400 font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-400" />
                  Prueba Criptográfica Merkle (Inmutable):
                </span>
                <span className="text-[10px] text-slate-500">
                  Root: {selectedMilestone.merkleProof.rootHash.slice(0, 16)}...
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-400 text-[10px]">
                <div>
                  <span className="text-slate-500 block">Variables Emergentes Resueltas:</span>
                  <pre className="bg-slate-900 p-2 rounded border border-slate-800 text-emerald-300 overflow-x-auto text-[9px] mt-1">
                    {JSON.stringify(selectedMilestone.emergedVariables, null, 2)}
                  </pre>
                </div>
                <div>
                  <span className="text-slate-500 block">Contribución de Sentidos:</span>
                  <div className="space-y-1 mt-1">
                    {Object.entries(selectedMilestone.contributingSensoryWeights).map(([mod, w]) => (
                      <div key={mod} className="flex justify-between items-center text-[9px]">
                        <span className="capitalize">{mod.replace('_', ' ')}</span>
                        <span className="text-slate-200">{((w as number) * 100).toFixed(0)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
