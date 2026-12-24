import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  History,
  LogIn,
  LogOut,
  RefreshCw,
  ScanFace,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  User as UserIcon,
  X,
} from "lucide-react";
import { useFirebase } from "../contexts/FirebaseContext";
import {
  FaceRecognitionModal,
  type BiometricStatusEntry,
  type FaceVerificationResult,
} from "./FaceRecognitionModal";
import type { BiometricScope } from "../engine/faceBiometrics";

interface ArchitectAccreditationModalProps {
  isOpen: boolean;
  onClose: () => void;
  architectToken?: string | null;
  onArchitectToken?: (token: string | null) => void;
}

export const ArchitectAccreditationModal: React.FC<ArchitectAccreditationModalProps> = ({
  isOpen,
  onClose,
  architectToken,
  onArchitectToken,
}) => {
  const {
    user,
    isOwner,
    profile,
    signIn,
    signOut,
    authError,
    clearAuthError,
    isAdminMode,
    activateRootWithToken,
    deactivateRoot,
    recentInteractions,
    interactionsLoading,
    loadRecentInteractions,
    deleteInteraction,
  } = useFirebase();

  const [isAccrediting, setIsAccrediting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState("");
  const [bioStatus, setBioStatus] = useState<{
    architect: BiometricStatusEntry | null;
    root: BiometricStatusEntry | null;
  }>({ architect: null, root: null });

  const [faceModal, setFaceModal] = useState<{
    open: boolean;
    scope: BiometricScope;
    mode: "verify" | "enroll";
  }>({ open: false, scope: "root", mode: "verify" });

  const fetchBioStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/biometrics/face/status");
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success) {
        setBioStatus({
          architect: data.architect || null,
          root: data.root || null,
        });
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setSuccessMessage(null);
      return;
    }
    void fetchBioStatus();
    if (user) {
      void loadRecentInteractions();
    }
  }, [isOpen, user, fetchBioStatus, loadRecentInteractions]);

  if (!isOpen) return null;

  const handleGoogleLogin = async () => {
    setIsAccrediting(true);
    setSuccessMessage(null);
    clearAuthError();
    try {
      const ok = await signIn();
      if (ok) {
        setSuccessMessage("Sesión individual iniciada con Google correctamente.");
      }
    } finally {
      setIsAccrediting(false);
    }
  };

  const handleFaceVerified = (result: FaceVerificationResult) => {
    if (result.scope === "root" && result.rootToken) {
      activateRootWithToken(result.rootToken, result.expiresAt);
      setSuccessMessage(`Modo Root desbloqueado por reconocimiento facial (${result.confidencePercent}%).`);
    } else if (result.scope === "architect" && result.token) {
      onArchitectToken?.(result.token);
      setSuccessMessage(`Credencial de Arquitecto verificada (${result.confidencePercent}%).`);
    }
    void fetchBioStatus();
  };

  const filteredInteractions = recentInteractions.filter((item) => {
    if (!historyFilter.trim()) return true;
    const q = historyFilter.trim().toLowerCase();
    return (
      item.query.toLowerCase().includes(q) ||
      item.responseSnippet.toLowerCase().includes(q) ||
      item.tab.toLowerCase().includes(q)
    );
  });

  const modalBody = (
    <>
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-modal-title"
      >
        <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl text-slate-100">
          {/* Header */}
          <div className="sticky top-0 z-10 bg-slate-950/90 backdrop-blur-md px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-300">
                <UserIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3
                  id="session-modal-title"
                  className="text-sm font-black tracking-wide text-slate-100 uppercase truncate"
                >
                  {user ? "Tu Sesión Individual" : "Iniciar Sesión con Google"}
                </h3>
                <p className="text-[11px] text-slate-400 truncate">
                  {user
                    ? "Tus consultas y preferencias quedan guardadas en tu propia cuenta"
                    : "Usa tu propia cuenta de Google para mantener tu historial privado y reciente"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar panel de sesión"
              className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 space-y-5">
            {authError && (
              <div className="p-3 bg-rose-950/50 border border-rose-500/40 rounded-xl flex items-start gap-2.5 text-rose-200 text-xs">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="flex-1">{authError}</span>
              </div>
            )}

            {successMessage && (
              <div className="p-3 bg-emerald-950/50 border border-emerald-500/40 rounded-xl flex items-center gap-2.5 text-emerald-200 text-xs">
                <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="flex-1">{successMessage}</span>
              </div>
            )}

            {/* Section 1: Individual Google Account */}
            {!user ? (
              <div className="p-5 bg-slate-950 border border-slate-800 rounded-2xl space-y-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-slate-100">
                      Sesiones individuales separadas por cuenta
                    </h4>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Cada persona puede entrar con sus propias credenciales de Google. Tu perfil, configuraciones e interacciones recientes quedan aislados y sincronizados en tu propio espacio privado.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleGoogleLogin()}
                  disabled={isAccrediting}
                  className="w-full py-3 px-4 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{isAccrediting ? "Abriendo inicio de sesión..." : "Iniciar Sesión con Google"}</span>
                </button>
              </div>
            ) : (
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || "Usuario"}
                      className="w-11 h-11 rounded-xl object-cover ring-2 ring-cyan-500/40"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300">
                      <UserIcon className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-100 truncate">
                        {profile?.displayName || user.displayName || "Usuario"}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          isOwner
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                            : "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                        }`}
                      >
                        {isOwner ? "Propietario" : "Sesión Individual"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate">{user.email}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {profile?.interactionCount ?? recentInteractions.length} interacciones registradas en esta cuenta
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/40 text-xs font-bold text-slate-200 hover:text-rose-200 flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cerrar Sesión</span>
                </button>
              </div>
            )}

            {/* Section 2: Biometric Front Camera Access (Root & Architect) */}
            <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ScanFace className="w-4 h-4 text-amber-400" />
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-200">
                    Reconocimiento Facial (Cámara Delantera)
                  </h4>
                </div>
                <span className="text-[10px] text-slate-400">Root y Arquitecto</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Root Card */}
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Shield className={`w-4 h-4 ${isAdminMode ? "text-rose-400" : "text-slate-400"}`} />
                      <span className="text-xs font-bold text-slate-100">Modo Root</span>
                    </div>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        isAdminMode
                          ? "bg-rose-500/20 text-rose-300"
                          : bioStatus.root?.enrolled
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {isAdminMode ? "Activo" : bioStatus.root?.enrolled ? "Registrado" : "Sin registro"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {isAdminMode ? (
                      <button
                        type="button"
                        onClick={() => void deactivateRoot()}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Desactivar Root
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setFaceModal({ open: true, scope: "root", mode: "verify" })}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-[11px] font-bold cursor-pointer"
                      >
                        Verificar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFaceModal({ open: true, scope: "root", mode: "enroll" })}
                      className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer"
                    >
                      Registrar
                    </button>
                  </div>
                </div>

                {/* Architect Card */}
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2
                        className={`w-4 h-4 ${architectToken ? "text-amber-400" : "text-slate-400"}`}
                      />
                      <span className="text-xs font-bold text-slate-100">Arquitecto</span>
                    </div>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        architectToken
                          ? "bg-amber-500/20 text-amber-300"
                          : bioStatus.architect?.enrolled
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {architectToken
                        ? "Desbloqueado"
                        : bioStatus.architect?.enrolled
                        ? "Registrado"
                        : "Sin registro"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFaceModal({ open: true, scope: "architect", mode: "verify" })}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[11px] font-bold cursor-pointer"
                    >
                      Verificar
                    </button>
                    <button
                      type="button"
                      onClick={() => setFaceModal({ open: true, scope: "architect", mode: "enroll" })}
                      className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer"
                    >
                      Registrar
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3: Recent Interactions (Individual Session History) */}
            {user && (
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-cyan-400" />
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-200">
                      Tus Interacciones Recientes
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadRecentInteractions()}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] text-slate-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${interactionsLoading ? "animate-spin" : ""}`} />
                    <span>Actualizar</span>
                  </button>
                </div>

                {recentInteractions.length > 0 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={historyFilter}
                      onChange={(e) => setHistoryFilter(e.target.value)}
                      placeholder="Buscar en tus interacciones..."
                      className="w-full rounded-xl bg-slate-900 border border-slate-800 focus:border-cyan-500/60 focus:outline-none pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500"
                    />
                  </div>
                )}

                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                  {interactionsLoading && recentInteractions.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      Cargando tus interacciones recientes...
                    </div>
                  ) : filteredInteractions.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      {recentInteractions.length === 0
                        ? "Aún no tienes interacciones guardadas en esta cuenta. Haz una consulta para verla aquí."
                        : "Ninguna interacción coincide con la búsqueda."}
                    </div>
                  ) : (
                    filteredInteractions.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono uppercase">
                                {item.tab}
                              </span>
                              {item.provider && (
                                <span className="text-slate-500 truncate max-w-[140px]">
                                  {item.provider}
                                </span>
                              )}
                              <span className="flex items-center gap-1 ml-auto text-slate-500">
                                <Clock className="w-3 h-3" />
                                {new Date(item.timestampMs).toLocaleString("es-ES", {
                                  day: "2-digit",
                                  month: "2-digit",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-slate-100 line-clamp-2">
                              {item.query}
                            </p>
                            {item.responseSnippet && (
                              <p className="text-[11px] text-slate-400 line-clamp-2">
                                {item.responseSnippet}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void deleteInteraction(item.id)}
                            aria-label="Eliminar interacción"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <FaceRecognitionModal
        isOpen={faceModal.open}
        onClose={() => setFaceModal((prev) => ({ ...prev, open: false }))}
        scope={faceModal.scope}
        initialMode={faceModal.mode}
        architectToken={architectToken}
        onVerified={handleFaceVerified}
        onStatusUpdated={() => void fetchBioStatus()}
      />
    </>
  );

  return createPortal(modalBody, document.body);
};
