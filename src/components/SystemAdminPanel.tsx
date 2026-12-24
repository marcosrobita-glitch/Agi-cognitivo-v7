import React, { useState, useEffect, useRef } from "react";
import { Terminal, Shield, ShieldAlert, ShieldOff, Play, Trash2, Save, FileCode, RefreshCw, Network, ScanFace, Camera } from "lucide-react";
import { useFirebase } from "../contexts/FirebaseContext";
import { ProjectTreeViewer } from "./ProjectTreeViewer";
import { ownerFetch } from "../utils/ownerSessionBridge";
import { FaceRecognitionModal, type FaceVerificationResult } from "./FaceRecognitionModal";

export const SystemAdminPanel: React.FC = () => {
  const { isAdminMode, rootBiometricToken, activateRootWithToken, deactivateRoot } = useFirebase();
  const [faceModal, setFaceModal] = useState<{ open: boolean; mode: "verify" | "enroll" }>({
    open: false,
    mode: "verify",
  });
  const [command, setCommand] = useState("");
  const [output, setOutput] = useState<{ type: 'stdout' | 'stderr' | 'system', content: string }[]>([]);
  const [isExecuting, setIsExecuting] = useState(false);
  const [filePath, setFilePath] = useState("src/engine/cognitiveAGI.ts");
  const [fileContent, setFileContent] = useState("");

  const terminalEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [output]);

  const addOutput = (content: string, type: 'stdout' | 'stderr' | 'system' = 'stdout') => {
    setOutput(prev => [...prev, { type, content }]);
  };

  const executeCommand = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!command.trim() || isExecuting) return;

    setIsExecuting(true);
    addOutput(`$ ${command}`, 'system');

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (rootBiometricToken) {
        headers["X-Root-Biometric-Token"] = rootBiometricToken;
      }
      const response = await ownerFetch("/api/system/terminal", {
        method: "POST",
        headers,
        body: JSON.stringify({ command, isAdmin: isAdminMode })
      });

      const data = await response.json();
      
      if (data.stdout) addOutput(data.stdout, 'stdout');
      if (data.stderr) addOutput(data.stderr, 'stderr');
      if (data.error) addOutput(`Error: ${data.error}`, 'stderr');
      
      setCommand("");
    } catch (err: any) {
      addOutput(`Fallo de red: ${err.message}`, 'stderr');
    } finally {
      setIsExecuting(false);
    }
  };

  const handleRewrite = async () => {
    if (!isAdminMode) return;
    if (!window.confirm(`¿Estás seguro de reescribir ${filePath}? Esto modificará el código base del sistema.`)) return;

    setIsExecuting(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (rootBiometricToken) {
        headers["X-Root-Biometric-Token"] = rootBiometricToken;
      }
      const response = await ownerFetch("/api/system/rewrite", {
        method: "POST",
        headers,
        body: JSON.stringify({ filePath, content: fileContent })
      });
      const data = await response.json();
      if (data.success) {
        addOutput(`SISTEMA: Archivo ${filePath} reescrito con éxito. Reiniciando subsistemas...`, 'system');
      } else {
        addOutput(`SISTEMA ERROR: ${data.error}`, 'stderr');
      }
    } catch (err: any) {
      addOutput(`SISTEMA ERROR: ${err.message}`, 'stderr');
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl font-mono text-slate-100 mt-8 mb-12">
      {/* Header with Mode Toggle */}
      <div className="flex flex-col gap-4 border-b border-slate-800 pb-5 mb-6">
        <div className="flex items-start gap-3.5">
          <div className={`p-3 rounded-xl border shadow-lg transition-all ${isAdminMode ? "bg-rose-500/20 border-rose-500/40 text-rose-400" : "bg-slate-800/50 border-slate-700 text-slate-400"}`}>
            <ShieldAlert className={`w-7 h-7 ${isAdminMode ? "animate-pulse" : ""}`} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-black tracking-wider text-slate-100 uppercase">
                CONSOLA DE ADMINISTRACIÓN DEL SISTEMA (HOST/ROOT)
              </h2>
              <span className={`px-2.5 py-0.5 rounded text-[11px] font-bold border ${isAdminMode ? "bg-rose-500/20 text-rose-300 border-rose-500/40" : "bg-slate-800 text-slate-500 border-slate-700"}`}>
                {isAdminMode ? "ROOT ACCESS ACTIVE" : "LIMITED ACCESS"}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Acceso directo al terminal del Host Linux y capacidad de reescritura de código fuente (Self-Modification Engine).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (isAdminMode) {
                void deactivateRoot();
              } else {
                setFaceModal({ open: true, mode: "verify" });
              }
            }}
            className={`px-5 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-2 shadow-lg cursor-pointer ${
              isAdminMode
                ? "bg-rose-600 text-white hover:bg-rose-500"
                : "bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 border border-rose-500/40"
            }`}
          >
            {isAdminMode ? (
              <ShieldOff className="w-4 h-4" />
            ) : (
              <ScanFace className="w-4 h-4" />
            )}
            <span>
              {isAdminMode ? "DESACTIVAR MODO ROOT" : "ACTIVAR ROOT CON ROSTRO"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFaceModal({ open: true, mode: "enroll" })}
            className="px-4 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 flex items-center gap-2 transition-all cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Registrar Rostro Root</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Infrastructure Explorer (3 cols) */}
        <div className="lg:col-span-3">
          <ProjectTreeViewer 
            isAdmin={isAdminMode} 
            onSelectFile={(path) => setFilePath(path)} 
          />
        </div>

        {/* Center: Terminal Console (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-400 flex items-center gap-2">
              <Terminal className="w-4 h-4" />
              TERMINAL DEL SISTEMA LINUX
            </span>
            <button 
              onClick={() => setOutput([])}
              className="text-[10px] text-slate-500 hover:text-slate-300 flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" /> Limpiar
            </button>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 h-80 overflow-y-auto font-mono text-[11px] space-y-1 shadow-inner scrollbar-thin scrollbar-thumb-slate-800">
            {output.length === 0 && (
              <div className="text-slate-600 italic">Esperando comandos del usuario...</div>
            )}
            {output.map((line, idx) => (
              <div key={idx} className={`whitespace-pre-wrap ${
                line.type === 'system' ? 'text-amber-400 font-bold mt-2' : 
                line.type === 'stderr' ? 'text-rose-400 bg-rose-950/20 px-1 rounded' : 
                'text-emerald-300'
              }`}>
                {line.content}
              </div>
            ))}
            <div ref={terminalEndRef} />
          </div>

          <form onSubmit={executeCommand} className="flex gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3 top-2.5 text-emerald-500 font-bold">$</span>
              <input
                type="text"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder={isAdminMode ? "Escribe comando linux (ej. ls -la, npm install, etc.)" : "Activa el Modo Root para ejecutar comandos"}
                disabled={!isAdminMode || isExecuting}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-4 py-2.5 text-xs text-emerald-400 focus:outline-none focus:border-emerald-500 transition-all disabled:opacity-50"
              />
            </div>
            <button
              type="submit"
              disabled={!isAdminMode || isExecuting || !command.trim()}
              className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-4 py-2.5 rounded-xl transition-all shadow-lg flex items-center gap-2"
            >
              {isExecuting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            </button>
          </form>
        </div>

        {/* Right: Self-Modification Suite (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <FileCode className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold text-amber-400 uppercase">
              ENTORNO DE REESCRITURA (HOT RELOAD)
            </span>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-4 shadow-inner">
            <div>
              <label className="text-[10px] text-slate-500 font-bold block mb-1">RUTA DEL ARCHIVO:</label>
              <input
                type="text"
                value={filePath}
                onChange={(e) => setFilePath(e.target.value)}
                placeholder="src/engine/cognitiveAGI.ts"
                disabled={!isAdminMode}
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-amber-300 focus:outline-none focus:border-amber-500 disabled:opacity-50"
              />
            </div>

            <div>
              <label className="text-[10px] text-slate-500 font-bold block mb-1">NUEVO CÓDIGO FUENTE (SÍNTESIS):</label>
              <textarea
                value={fileContent}
                onChange={(e) => setFileContent(e.target.value)}
                placeholder="Pega aquí el código que la IA ha generado para mejorar el sistema..."
                disabled={!isAdminMode}
                className="w-full h-40 bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500 font-mono resize-none disabled:opacity-50"
              />
            </div>

            <button
              onClick={handleRewrite}
              disabled={!isAdminMode || isExecuting || !fileContent.trim()}
              className="w-full bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-slate-950 font-black py-2.5 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>APLICAR REESCRITURA EN CALIENTE</span>
            </button>
          </div>

          <div className="bg-slate-800/30 rounded-xl p-4 border border-slate-800/50">
            <h4 className="text-[11px] font-bold text-slate-300 mb-2 flex items-center gap-2">
              <Network className="w-3.5 h-3.5" />
              ESTADO DE CONECTIVIDAD
            </h4>
            <div className="space-y-2 text-[10px]">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Node Environment:</span>
                <span className="text-emerald-400 font-bold">Production (Simulated Sandbox)</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">File System Access:</span>
                <span className="text-emerald-400 font-bold">RWX (Root-Like)</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Package Manager:</span>
                <span className="text-amber-400 font-bold">NPM / PIP Detected</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <FaceRecognitionModal
        isOpen={faceModal.open}
        onClose={() => setFaceModal((prev) => ({ ...prev, open: false }))}
        scope="root"
        initialMode={faceModal.mode}
        onVerified={(result: FaceVerificationResult) => {
          if (result.scope === "root" && result.rootToken) {
            activateRootWithToken(result.rootToken, result.expiresAt);
            addOutput(
              `SISTEMA: Modo Root desbloqueado por reconocimiento facial (${result.confidencePercent}% similitud).`,
              "system"
            );
          }
        }}
      />
    </div>
  );
};
