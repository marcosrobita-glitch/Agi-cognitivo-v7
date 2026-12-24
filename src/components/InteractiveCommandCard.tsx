import React, { useState } from "react";
import { Terminal, Play, Check, Copy, AlertCircle, RefreshCw, Smartphone, Cloud, Edit2, ChevronDown, ChevronUp } from "lucide-react";
import { executeTerminalCommand, CommandExecutionResult, CommandTarget } from "../services/commandExecutionService";

interface InteractiveCommandCardProps {
  initialCommand: string;
  defaultTarget?: 'termux' | 'host';
  isRootMode?: boolean;
  onExecuted?: (result: CommandExecutionResult) => void;
  compact?: boolean;
}

export const InteractiveCommandCard: React.FC<InteractiveCommandCardProps> = ({
  initialCommand,
  defaultTarget = 'termux',
  isRootMode = true,
  onExecuted,
  compact = false
}) => {
  const [command, setCommand] = useState(initialCommand);
  const [isEditing, setIsEditing] = useState(false);
  const [target, setTarget] = useState<CommandTarget>(defaultTarget);
  const [isExecuting, setIsExecuting] = useState(false);
  const [result, setResult] = useState<CommandExecutionResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [showOutput, setShowOutput] = useState(true);

  const handleCopy = () => {
    navigator.clipboard.writeText(command);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExecute = async () => {
    if (isExecuting || !command.trim()) return;
    setIsExecuting(true);
    setResult(null);

    try {
      const res = await executeTerminalCommand(command, target, isRootMode);
      setResult(res);
      setShowOutput(true);
      if (onExecuted) onExecuted(res);
    } catch (err: any) {
      setResult({
        success: false,
        command,
        stdout: "",
        stderr: err.message || "Error inesperado al ejecutar comando",
        target: target === 'auto' ? 'termux' : target,
        exitCode: -1,
        executionTimeMs: 0,
        error: err.message
      });
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <div className="my-3 rounded-2xl border border-slate-700/80 bg-slate-950/90 overflow-hidden shadow-xl text-left">
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between px-3.5 py-2.5 bg-slate-900/90 border-b border-slate-800/80 gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1 rounded-lg bg-emerald-500/10 text-emerald-400">
            <Terminal className="w-3.5 h-3.5" />
          </div>
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
            Comando de Terminal
          </span>
          {isRootMode && (
            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[9px] font-extrabold uppercase tracking-tight">
              Root Host
            </span>
          )}
        </div>

        {/* Target Selector & Actions */}
        <div className="flex items-center gap-1.5 text-[10px]">
          <div className="inline-flex rounded-lg bg-slate-950 p-0.5 border border-slate-800">
            <button
              type="button"
              onClick={() => setTarget('termux')}
              className={`px-2 py-1 rounded-md font-bold flex items-center gap-1 transition-all ${
                target === 'termux'
                  ? "bg-emerald-500 text-slate-950 shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="Ejecutar localmente en Termux mediante WebSocket C++ (ws://127.0.0.1:8080/ws)"
            >
              <Smartphone className="w-3 h-3" />
              Termux
            </button>
            <button
              type="button"
              onClick={() => setTarget('host')}
              className={`px-2 py-1 rounded-md font-bold flex items-center gap-1 transition-all ${
                target === 'host'
                  ? "bg-cyan-500 text-slate-950 shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
              title="Ejecutar en el servidor host Linux (/api/system/terminal)"
            >
              <Cloud className="w-3 h-3" />
              Host Nube
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsEditing(!isEditing)}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-all"
            title={isEditing ? "Finalizar edición" : "Editar comando antes de ejecutar"}
          >
            <Edit2 className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-all"
            title="Copiar comando al portapapeles"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Command Code Area / Editor */}
      <div className="p-3 bg-slate-950 font-mono text-xs">
        {isEditing ? (
          <textarea
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            rows={Math.min(6, command.split('\n').length + 1)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-emerald-300 focus:outline-none focus:border-emerald-500 text-xs font-mono resize-y"
            placeholder="Introduce el comando bash a ejecutar..."
          />
        ) : (
          <div className="relative group flex items-start gap-2 overflow-x-auto custom-scrollbar py-1">
            <span className="text-emerald-500 select-none font-bold">$</span>
            <pre className="text-emerald-300 whitespace-pre-wrap break-all leading-relaxed">
              {command}
            </pre>
          </div>
        )}
      </div>

      {/* Execution Confirmation Button Bar */}
      <div className="flex flex-wrap items-center justify-between px-3.5 py-2.5 bg-slate-900/70 border-t border-slate-800/80 gap-3">
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <span className="text-slate-500 font-medium">Destino:</span>
          <span className="font-semibold text-slate-200">
            {target === 'termux' ? "Dispositivo Local Termux (C++ Engine)" : "Contenedor Linux Host"}
          </span>
        </div>

        <button
          type="button"
          onClick={handleExecute}
          disabled={isExecuting || !command.trim()}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md ${
            isExecuting
              ? "bg-amber-500 text-slate-950 opacity-80 cursor-wait"
              : "bg-emerald-500 hover:bg-emerald-400 text-slate-950 hover:shadow-emerald-500/20 active:scale-95"
          }`}
          title="Presiona para validar y ejecutar el comando en la terminal"
        >
          {isExecuting ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Ejecutando...</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Validar y Ejecutar Comando</span>
            </>
          )}
        </button>
      </div>

      {/* Live Output Section */}
      {result && (
        <div className="border-t border-slate-800 bg-slate-950">
          <button
            type="button"
            onClick={() => setShowOutput(!showOutput)}
            className="w-full flex items-center justify-between px-3.5 py-2 bg-slate-900/90 text-[11px] font-bold text-slate-300 hover:bg-slate-900 border-b border-slate-800"
          >
            <div className="flex items-center gap-2">
              {result.success ? (
                <div className="flex items-center gap-1.5 text-emerald-400">
                  <Check className="w-3.5 h-3.5" />
                  <span>Comando Finalizado con Éxito (Exit: {result.exitCode})</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-rose-400">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Fallo en Ejecución (Exit: {result.exitCode})</span>
                </div>
              )}
              <span className="text-slate-500 text-[10px]">
                • {result.executionTimeMs}ms • [{result.target.toUpperCase()}]
              </span>
            </div>
            <div className="flex items-center gap-1 text-slate-400">
              <span className="text-[10px]">{showOutput ? "Ocultar salida" : "Ver salida"}</span>
              {showOutput ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </div>
          </button>

          {showOutput && (
            <div className="p-3 max-h-64 overflow-y-auto font-mono text-xs custom-scrollbar">
              {result.stdout && (
                <pre className="text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {result.stdout}
                </pre>
              )}
              {result.stderr && (
                <pre className="text-rose-400 whitespace-pre-wrap leading-relaxed mt-1">
                  {result.stderr}
                </pre>
              )}
              {!result.stdout && !result.stderr && (
                <span className="text-slate-500 italic">
                  [El comando finalizó sin emitir salida por stdout/stderr]
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
