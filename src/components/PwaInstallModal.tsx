import React, { useState, useEffect } from "react";
import { Download, X, Laptop, Smartphone, CheckCircle2, ShieldCheck, Share, PlusSquare } from "lucide-react";

interface PwaInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PwaInstallModal: React.FC<PwaInstallModalProps> = ({ isOpen, onClose }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsInstalled(true);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    } else {
      alert("Para instalar en tu navegador, haz clic en 'Instalar aplicación' en el menú de la barra de direcciones de Chrome / Edge, o 'Agregar a inicio' en iOS Safari.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md font-sans">
      <div className="bg-slate-900 border border-emerald-500/40 rounded-3xl p-6 max-w-lg w-full space-y-5 shadow-2xl animate-in fade-in zoom-in-95 text-slate-100">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <Download className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold font-mono text-slate-100">
                INSTALAR PWA EN TU DISPOSITIVO
              </h3>
              <p className="text-xs text-slate-400 font-mono">
                Cognitive AGI v7.0 Edge Application
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Benefits & Status */}
        <div className="space-y-3 font-mono text-xs">
          <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
            <div className="text-emerald-400 font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              VENTAJAS DE LA PWA INSTALADA:
            </div>
            <ul className="space-y-1.5 text-slate-300">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Ejecución nativa independiente sin barra de navegador.</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Inferencia local en Borde (Edge Browser) sin conexión.</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Persistencia local en IndexedDB y Service Worker.</span>
              </li>
            </ul>
          </div>

          {/* Quick Native Install Button if available */}
          {deferredPrompt ? (
            <button
              onClick={handleInstallClick}
              className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/50 transition-all transform hover:scale-[1.02]"
            >
              <Download className="w-5 h-5" />
              INSTALAR DIRECTAMENTE AHORA
            </button>
          ) : isInstalled ? (
            <div className="p-3 bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 rounded-xl text-center font-bold">
              ✓ ¡La PWA ya está instalada en este dispositivo!
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <div className="text-slate-300 font-bold">INSTRUCCIONES MANUALES DE INSTALACIÓN:</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-400">
                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1">
                  <div className="text-cyan-400 font-bold flex items-center gap-1">
                    <Laptop className="w-3.5 h-3.5" /> Desktop (Chrome/Edge):
                  </div>
                  <p>Haz clic en el ícono de instalación <Download className="w-3 h-3 inline text-emerald-400" /> ubicado a la derecha de la barra de URL.</p>
                </div>

                <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1">
                  <div className="text-purple-400 font-bold flex items-center gap-1">
                    <Smartphone className="w-3.5 h-3.5" /> iOS (Safari):
                  </div>
                  <p>Presiona el botón <Share className="w-3 h-3 inline text-purple-400" /> y selecciona <PlusSquare className="w-3 h-3 inline text-purple-400" /> "Agregar a inicio".</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="pt-2 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono font-bold transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
