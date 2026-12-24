import React, { useState } from "react";
import { AcademicGrade } from "../types";
import { GraduationCap, Plus, Check, Shield, Cpu, BookOpen, Sparkles, RefreshCw } from "lucide-react";

interface AcademicGradesProps {
  grades: Record<string, AcademicGrade>;
  activeGrade: string;
  onInjectGrade: (name: string) => Promise<void>;
  onCreateGrade: (name: string, domain: string, description: string) => Promise<void>;
  loading: boolean;
}

export const AcademicGradesManager: React.FC<AcademicGradesProps> = ({
  grades,
  activeGrade,
  onInjectGrade,
  onCreateGrade,
  loading,
}) => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDomain, setNewDomain] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [creating, setCreating] = useState(false);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newDomain.trim() || creating) return;

    setCreating(true);
    await onCreateGrade(newName.trim(), newDomain.trim(), newDescription.trim());
    setCreating(false);
    setShowCreateModal(false);
    setNewName("");
    setNewDomain("");
    setNewDescription("");
  };

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <div className="bg-slate-900/80 border border-purple-500/30 rounded-xl p-4 shadow-lg backdrop-blur-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-purple-500/10 border border-purple-500/30 text-purple-400">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-100 font-mono">
              SISTEMA DE GRADOS ACADÉMICOS Y DOMINIOS
            </h2>
            <p className="text-xs text-slate-400">
              Modula las reglas de razonamiento, prompts del sistema y nivel de especialidad experta de Cognitive AGI.
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="px-3.5 py-2 bg-purple-500 text-slate-950 font-bold font-mono text-xs rounded-lg hover:bg-purple-400 transition-all flex items-center gap-1.5 shadow-[0_0_15px_rgba(168,85,247,0.3)] shrink-0"
        >
          <Plus className="w-4 h-4" />
          Crear Nuevo Grado
        </button>
      </div>

      {/* Grid of Available Academic Grades */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {(Object.values(grades) as AcademicGrade[]).map((grade) => {
          const isActive = activeGrade === grade.name;

          return (
            <div
              key={grade.name}
              className={`p-4 rounded-xl border transition-all flex flex-col justify-between space-y-4 ${
                isActive
                  ? "bg-slate-900 border-purple-500 shadow-[0_0_20px_rgba(168,85,247,0.25)] ring-1 ring-purple-500/50"
                  : "bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900/80"
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className={`w-4 h-4 ${isActive ? "text-purple-400" : "text-slate-400"}`} />
                    <h3 className="font-mono font-bold text-sm text-slate-100">{grade.name}</h3>
                  </div>

                  {isActive && (
                    <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-mono font-bold flex items-center gap-1">
                      <Check className="w-3 h-3" /> ACTIVO
                    </span>
                  )}
                </div>

                <div className="text-xs font-mono text-purple-300/80 bg-purple-950/40 border border-purple-900/50 px-2 py-0.5 rounded inline-block">
                  Dominio: {grade.domain} &bull; {grade.subdomain}
                </div>

                <p className="text-xs text-slate-300 leading-relaxed font-sans">{grade.description}</p>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs font-mono">
                <div className="flex items-center gap-1.5 text-slate-400">
                  <Shield className="w-3.5 h-3.5 text-slate-500" />
                  <span>Expertiz: <strong className="text-purple-300 font-bold">{(grade.expertise_level * 100).toFixed(0)}%</strong></span>
                </div>

                <button
                  disabled={isActive || loading}
                  onClick={() => onInjectGrade(grade.name)}
                  className={`px-3 py-1.5 rounded text-xs font-mono font-bold transition-all ${
                    isActive
                      ? "bg-purple-950 text-purple-400 border border-purple-800 cursor-default"
                      : "bg-slate-800 hover:bg-purple-950 hover:text-purple-300 hover:border-purple-500/50 text-slate-200 border border-slate-700"
                  }`}
                >
                  {isActive ? "Activo" : "Inyectar Grado"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal to Create Custom Academic Grade */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-purple-500/50 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold font-mono text-slate-100 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-purple-400" />
                Sintetizar Grado Académico
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-200 text-sm font-mono"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-400">
              Gemini sintetizará un conjunto de prompts del sistema y reglas de razonamiento experto para el nuevo dominio solicitado.
            </p>

            <form onSubmit={handleCreateSubmit} className="space-y-3 font-mono text-xs">
              <div>
                <label className="block text-slate-300 mb-1">Nombre del Grado (ej. Astrofísica_Avanzada):</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="ej. Biología_Sintética"
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-slate-100 focus:outline-none focus:border-purple-500/60"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Dominio Principal:</label>
                <input
                  type="text"
                  required
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  placeholder="ej. Biotecnología e Inmunología"
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-slate-100 focus:outline-none focus:border-purple-500/60"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Descripción / Enfoque:</label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Describe la orientación o requerimientos clave para este grado..."
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-slate-100 focus:outline-none focus:border-purple-500/60 resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3 py-2 rounded bg-slate-800 text-slate-300 hover:bg-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded bg-purple-500 text-slate-950 font-bold hover:bg-purple-400 flex items-center gap-1.5"
                >
                  {creating ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Sintetizando...</span>
                    </>
                  ) : (
                    <span>Generar con Gemini</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
