import React, { useState } from "react";
import { useFirebase } from "../contexts/FirebaseContext";
import {
  LogOut,
  Shield,
  ShieldOff,
  AlertCircle,
  X,
  User as UserIcon,
  ScanFace,
  Award,
} from "lucide-react";
import { ArchitectAccreditationModal } from "./ArchitectAccreditationModal";
import { FaceRecognitionModal, type FaceVerificationResult } from "./FaceRecognitionModal";

export const AuthPanel: React.FC = () => {
  const {
    user,
    isOwner,
    signOut,
    loading,
    isAdminMode,
    activateRootWithToken,
    deactivateRoot,
    authError,
    clearAuthError,
  } = useFirebase();
  const [showModal, setShowModal] = useState(false);
  const [showRootFaceModal, setShowRootFaceModal] = useState(false);

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-800/50 rounded-lg border border-slate-700 animate-pulse">
        <div className="w-4 h-4 bg-slate-700 rounded-full" />
        <div className="w-16 h-2 bg-slate-700 rounded" />
      </div>
    );
  }

  const handleRootButtonClick = () => {
    if (isAdminMode) {
      void deactivateRoot();
    } else {
      setShowRootFaceModal(true);
    }
  };

  const handleRootVerified = (result: FaceVerificationResult) => {
    if (result.scope === "root" && result.rootToken) {
      activateRootWithToken(result.rootToken, result.expiresAt);
    }
  };

  return (
    <>
      {user ? (
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Root Mode Biometric Toggle */}
          <button
            type="button"
            onClick={handleRootButtonClick}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all cursor-pointer ${
              isAdminMode
                ? "bg-rose-500/20 border-rose-500 text-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.2)]"
                : "bg-slate-800 border-slate-700 text-slate-300 hover:border-rose-500/40 hover:text-rose-200"
            }`}
            title={
              isAdminMode
                ? "Desactivar Modo Root"
                : "Desbloquear Modo Root con reconocimiento facial"
            }
          >
            {isAdminMode ? (
              <Shield className="w-3.5 h-3.5 animate-pulse" />
            ) : (
              <ScanFace className="w-3.5 h-3.5 text-rose-400" />
            )}
            <span className="text-[10px] font-black uppercase tracking-tight">Root</span>
          </button>

          {/* Individual User Session Badge */}
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 pl-2.5 pr-3.5 py-1.5 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 rounded-xl transition-all cursor-pointer text-left"
            title="Ver tu sesión individual, interacciones recientes y acceso facial"
          >
            <div className="relative">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || ""}
                  className="w-6 h-6 rounded-lg object-cover ring-2 ring-cyan-500/30"
                />
              ) : (
                <div className="w-6 h-6 bg-cyan-500/20 border border-cyan-500/40 rounded-lg flex items-center justify-center text-cyan-300">
                  {isOwner ? <Award className="w-3.5 h-3.5" /> : <UserIcon className="w-3.5 h-3.5" />}
                </div>
              )}
              <div
                className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 border border-slate-950 rounded-full ${
                  isAdminMode ? "bg-rose-500 animate-ping" : "bg-emerald-500"
                }`}
              />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-black text-slate-100 leading-tight truncate max-w-[110px]">
                {user.displayName || user.email || "Usuario"}
              </span>
              <span className="text-[8px] text-cyan-300 font-bold uppercase leading-tight flex items-center gap-1">
                <span className="w-1 h-1 rounded-full bg-emerald-400" />
                {isAdminMode ? "Root Activo" : isOwner ? "Propietario" : "Sesión Individual"}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => void signOut()}
            className="p-2 bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700 hover:border-rose-500/30 rounded-xl transition-all group cursor-pointer"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <LogOut className="w-4 h-4 group-hover:scale-110 transition-transform" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          {authError && (
            <div className="flex items-center gap-1.5 px-3 py-1 bg-rose-500/20 border border-rose-500/30 rounded-xl text-rose-300 text-[10px] font-medium">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
              <span className="truncate max-w-[160px]">{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="p-0.5 hover:bg-rose-500/30 rounded text-rose-400 hover:text-rose-200 transition-colors ml-1 cursor-pointer"
                title="Cerrar aviso"
                aria-label="Cerrar aviso"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowRootFaceModal(true)}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-2 bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 border border-slate-700 hover:border-rose-500/40 font-bold text-[11px] rounded-xl transition-all cursor-pointer"
            title="Acceso Root con reconocimiento facial"
          >
            {isAdminMode ? (
              <ShieldOff className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <ScanFace className="w-3.5 h-3.5 text-rose-400" />
            )}
            <span>Root</span>
          </button>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 px-3.5 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs rounded-xl transition-all shadow-lg active:scale-95 cursor-pointer"
          >
            <UserIcon className="w-4 h-4" />
            <span>Iniciar Sesión Google</span>
          </button>
        </div>
      )}

      <ArchitectAccreditationModal isOpen={showModal} onClose={() => setShowModal(false)} />

      <FaceRecognitionModal
        isOpen={showRootFaceModal}
        onClose={() => setShowRootFaceModal(false)}
        scope="root"
        initialMode="verify"
        onVerified={handleRootVerified}
      />
    </>
  );
};
