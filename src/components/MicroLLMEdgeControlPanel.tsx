// Componente de Control para Micro-LLM en el Borde (Browser Edge ONNX / WASM)
// Acoplado al Motor Cuaterniónico 4D

import React, { useState, useEffect } from "react";
import { clientEdgeLLMEngine, MicroLLMModelId, ModelDownloadStatus, EdgeInferenceResult } from "../engine/clientEdgeLLM";
import { Cpu, Download, Sparkles, Zap, CheckCircle2, Play, HardDrive, ShieldCheck, Activity } from "lucide-react";

export const MicroLLMEdgeControlPanel: React.FC = () => {
  const [selectedModel, setSelectedModel] = useState<MicroLLMModelId>("Xenova/distilgpt2");
  const [status, setStatus] = useState<ModelDownloadStatus>(clientEdgeLLMEngine.getStatus());
  const [testQuery, setTestQuery] = useState("¿Por qué fallan los sistemas distribuidos?");
  const [inferenceResult, setInferenceResult] = useState<EdgeInferenceResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [naturalMode, setNaturalMode] = useState(true);

  useEffect(() => {
    const unsubscribe = clientEdgeLLMEngine.subscribeStatus((newStatus) => {
      setStatus(newStatus);
    });
    return unsubscribe;
  }, []);

  const handleDownloadModel = async () => {
    setLoading(true);
    await clientEdgeLLMEngine.loadModel(selectedModel);
    setLoading(false);
  };

  const handleRunHybridInference = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!testQuery.trim()) return;

    setLoading(true);
    const result = await clientEdgeLLMEngine.generateHybridInference(testQuery, naturalMode);
    setInferenceResult(result);
    setLoading(false);
  };

  return (
    <div className="bg-slate-900/90 border border-amber-500/40 rounded-xl p-5 shadow-2xl backdrop-blur-md space-y-5 font-mono">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/20 border border-amber-400 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.2)]">
            <Cpu className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
              MICRO-LLM EN EL BORDE + MOTOR CUATERNIÓNICO
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                ONNX WASM / WEBGPU 100% NAVEGADOR
              </span>
            </h2>
            <p className="text-xs text-slate-400 font-sans mt-0.5">
              Ejecuta un modelo de lenguaje ultraliviano descargado directamente a la memoria del navegador. Acoplado con tensores 4D cuaterniónicos sin llamadas a servidores externos.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className={`px-2.5 py-1 rounded-full border font-bold flex items-center gap-1.5 ${
            status.status === "loaded"
              ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
              : status.status === "downloading"
              ? "bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse"
              : "bg-slate-800 text-slate-400 border-slate-700"
          }`}>
            <Activity className="w-3.5 h-3.5" />
            <span>ESTADO: {status.status.toUpperCase()}</span>
          </span>
        </div>
      </div>

      {/* Model Selector & Download Control */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end bg-slate-950/80 border border-slate-800 rounded-lg p-4">
        <div className="md:col-span-7 space-y-1.5">
          <label className="text-xs text-amber-300 font-bold block flex items-center gap-1.5">
            <HardDrive className="w-3.5 h-3.5" />
            Seleccionar Modelo Micro-LLM para el Sandbox (Máx 550 MB):
          </label>
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value as MicroLLMModelId)}
            disabled={status.status === "downloading"}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500/60"
          >
            <option value="Xenova/LaMini-Flan-T5-77M">LaMini-Flan-T5-77M (~150 MB) - Recomendado Rápidisimo</option>
            <option value="Xenova/distilgpt2">DistilGPT2 (~80 MB) - Ultraliviano Instantáneo</option>
            <option value="Xenova/Qwen1.5-0.5B-Chat">Qwen1.5-0.5B-Chat (~350 MB) - Mayor Capacidad Cognitiva</option>
            <option value="Xenova/TinyLlama-1.1B-Chat-v1.0">TinyLlama-1.1B (~550 MB) - Límite Máximo Sandbox</option>
          </select>
        </div>

        <div className="md:col-span-5 flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadModel}
            disabled={loading || status.status === "downloading"}
            className={`w-full py-2 px-4 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              status.status === "loaded" && status.modelId === selectedModel
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                : "bg-amber-500 hover:bg-amber-400 text-slate-950 border border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.3)]"
            }`}
          >
            {status.status === "downloading" ? (
              <>
                <Zap className="w-3.5 h-3.5 animate-spin text-slate-950" />
                <span>Descargando ({status.progressPercent}%)...</span>
              </>
            ) : status.status === "loaded" && status.modelId === selectedModel ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Modelo Listo en Memoria</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Descargar al Navegador</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Progress Bar when Downloading */}
      {status.status === "downloading" && (
        <div className="space-y-1.5 bg-slate-950 border border-amber-500/30 rounded-lg p-3">
          <div className="flex justify-between text-xs text-amber-300">
            <span>Cargando {status.file || status.modelId} a IndexedDB WASM Cache...</span>
            <span className="font-bold">{status.progressPercent}%</span>
          </div>
          <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden border border-slate-700">
            <div
              className="bg-gradient-to-r from-amber-500 to-emerald-400 h-full transition-all duration-200"
              style={{ width: `${status.progressPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Test Query Bar */}
      <form onSubmit={handleRunHybridInference} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={testQuery}
          onChange={(e) => setTestQuery(e.target.value)}
          placeholder="Consulta de prueba para la inferencia acoplada en el borde..."
          className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-amber-500/50"
        />
        <button
          type="submit"
          disabled={loading || !testQuery.trim()}
          className="px-4 py-2 rounded-lg text-xs font-bold bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 flex items-center justify-center gap-2 shadow-lg transition-all"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Ejecutar Inferencia Híbrida</span>
        </button>
      </form>

      {/* Inference Result Display */}
      {inferenceResult && (
        <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <span className="text-xs text-amber-300 font-bold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Resultado Híbrido Real:
            </span>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span>Modelo: <strong className="text-emerald-300">{inferenceResult.modelUsed}</strong></span>
              <span>•</span>
              <span>Latencia: <strong className="text-cyan-300">{inferenceResult.latencyMs} ms</strong></span>
            </div>
          </div>

          <div className="text-xs text-slate-200 font-sans leading-relaxed whitespace-pre-wrap">
            {inferenceResult.response}
          </div>

          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
            <span className="text-slate-500">Tokens Cuaterniónicos 4D Guiados:</span>
            {inferenceResult.quaternionContextTokens.map((tok, idx) => (
              <span key={idx} className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-mono">
                {tok}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
