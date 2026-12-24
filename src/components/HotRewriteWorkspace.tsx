import React, { useState } from "react";
import { HotRewriteResponse } from "../types";
import { Zap, Code2, Copy, Check, Sparkles, RefreshCw, Layers } from "lucide-react";

interface HotRewriteWorkspaceProps {
  onRewrite: (prompt: string, targetDomain?: string) => Promise<HotRewriteResponse | null>;
  loading: boolean;
}

export const HotRewriteWorkspace: React.FC<HotRewriteWorkspaceProps> = ({
  onRewrite,
  loading,
}) => {
  const [rewritePrompt, setRewritePrompt] = useState("");
  const [copied, setCopied] = useState(false);
  const [lastResult, setLastResult] = useState<HotRewriteResponse | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rewritePrompt.trim() || loading) return;

    const res = await onRewrite(rewritePrompt);
    if (res) {
      setLastResult(res);
    }
  };

  const handleCopy = () => {
    if (lastResult?.synthesized_code_or_knowledge) {
      navigator.clipboard.writeText(lastResult.synthesized_code_or_knowledge);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <div className="bg-slate-900/80 border border-amber-500/30 rounded-xl p-4 shadow-lg backdrop-blur-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-100 font-mono">
              REESCRITURA EN CALIENTE Y SÍNTESIS DE CÓDIGO
            </h2>
            <p className="text-xs text-slate-400">
              Genera soluciones de software, refactoriza módulos o sintetiza esquemas de conocimiento en vivo con Gemini 3.6 Flash.
            </p>
          </div>
        </div>
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 shadow-xl space-y-3">
        <label className="block text-xs font-mono font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
          <Code2 className="w-4 h-4 text-amber-400" />
          Instrucciones de Reescritura / Generación de Código:
        </label>

        <textarea
          value={rewritePrompt}
          onChange={(e) => setRewritePrompt(e.target.value)}
          rows={4}
          placeholder="ej. Reescribe una función en TypeScript para calcular la distancia de Levenshtein entre dos cadenas con programación dinámica y memorización..."
          className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-slate-100 placeholder-slate-500 font-mono text-xs focus:outline-none focus:border-amber-500/60 resize-none"
        />

        <div className="flex items-center justify-between pt-1">
          <div className="text-[11px] font-mono text-slate-400">
            Respuesta estructurada en vivo con preservación de contexto.
          </div>

          <button
            type="submit"
            disabled={loading || !rewritePrompt.trim()}
            className={`px-4 py-2 rounded-lg font-mono text-xs font-bold flex items-center gap-2 transition-all ${
              loading || !rewritePrompt.trim()
                ? "bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed"
                : "bg-amber-500 text-slate-950 hover:bg-amber-400 border border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.3)]"
            }`}
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Sintetizando...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Ejecutar Reescritura</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Output Result View */}
      {lastResult && (
        <div className="bg-slate-900/90 border border-amber-500/40 rounded-xl p-5 shadow-2xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2 font-mono text-xs text-amber-300 font-bold">
              <Layers className="w-4 h-4 text-amber-400" />
              <span>{lastResult.summary}</span>
            </div>

            <button
              onClick={handleCopy}
              className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded text-xs font-mono flex items-center gap-1.5 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Código</span>
                </>
              )}
            </button>
          </div>

          <div className="relative">
            <pre className="bg-slate-950 border border-slate-800 rounded-lg p-4 font-mono text-xs text-emerald-300 overflow-x-auto selection:bg-amber-500/30 leading-relaxed">
              <code>{lastResult.synthesized_code_or_knowledge}</code>
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
