// components/VirtualHandOverlay.tsx
// Capa Global de Control y Animación de Mano Virtual Cybernética

import React, { useEffect, useState } from "react";
import { virtualHandAgent, HandPosition } from "../engine/virtualHandAgent";
import { MousePointer2, Sparkles, Navigation, Zap } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

export const VirtualHandOverlay: React.FC = () => {
  const [pos, setPos] = useState<HandPosition>(virtualHandAgent.getPosition());
  const [isIntervening, setIsIntervening] = useState(virtualHandAgent.getIsIntervening());
  const [ripples, setRipples] = useState<Array<{ id: string; x: number; y: number }>>([]);

  useEffect(() => {
    const unsubscribe = virtualHandAgent.subscribe((updatedPos, _logs, activeIntervene) => {
      setPos({ ...updatedPos });
      setIsIntervening(activeIntervene);

      if (updatedPos.isClicking) {
        const newRipple = {
          id: `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
          x: updatedPos.x,
          y: updatedPos.y
        };
        setRipples(prev => [...prev.slice(-4), newRipple]);
      }
    });

    return () => unsubscribe();
  }, []);

  if (!pos.visible && !isIntervening) {
    return null;
  }

  return (
    <div className="fixed inset-0 pointer-events-none z-[99999] overflow-hidden">
      
      {/* Top Banner when Intervention is Active */}
      <AnimatePresence>
        {isIntervening && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute top-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-2xl bg-slate-950/90 border border-emerald-500/50 shadow-[0_0_30px_rgba(16,185,129,0.3)] backdrop-blur-md flex items-center gap-3 font-mono text-xs text-emerald-300"
          >
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
            <Sparkles className="w-4 h-4 text-emerald-400 animate-spin" />
            <div className="flex flex-col">
              <span className="font-bold tracking-wider text-slate-100 uppercase text-[11px]">
                MANO VIRTUAL AGI EN ACCIÓN
              </span>
              <span className="text-[10px] text-emerald-400/90 font-mono">
                Interviniendo en interfaz: {pos.targetLabel}
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[9px] font-bold">
              [X: {Math.round(pos.x)}, Y: {Math.round(pos.y)}]
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Click Pulse Ripples */}
      {ripples.map((rip) => (
        <motion.div
          key={rip.id}
          initial={{ opacity: 1, scale: 0.2 }}
          animate={{ opacity: 0, scale: 2.5 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          style={{ left: rip.x - 24, top: rip.y - 24 }}
          className="absolute w-12 h-12 rounded-full border-2 border-emerald-400 bg-emerald-400/20 shadow-[0_0_20px_rgba(16,185,129,0.8)] pointer-events-none"
        />
      ))}

      {/* Cybernetic Pointer Cursor */}
      {pos.visible && (
        <motion.div
          animate={{ x: pos.x, y: pos.y }}
          transition={{ type: "spring", stiffness: 400, damping: 28 }}
          className="absolute -left-3 -top-3 flex flex-col items-start pointer-events-none group"
        >
          {/* Glowing Target Reticle & Cursor Hand Icon */}
          <div className="relative flex items-center justify-center">
            {/* Outer Target Pulsing Ring */}
            <div className="w-9 h-9 rounded-full border border-emerald-400/80 bg-emerald-500/10 shadow-[0_0_15px_rgba(16,185,129,0.5)] flex items-center justify-center animate-pulse">
              <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full" />
            </div>

            {/* Mouse Pointer Arrow Icon */}
            <MousePointer2 className="w-6 h-6 text-emerald-300 drop-shadow-[0_0_8px_rgba(16,185,129,0.9)] absolute -top-1 -left-1 rotate-12" />

            {/* Click Pulse Flash */}
            {pos.isClicking && (
              <span className="absolute inset-0 rounded-full bg-cyan-400 animate-ping opacity-75" />
            )}
          </div>

          {/* Coordinate & Label HUD Tooltip */}
          <div className="mt-1 ml-4 px-2 py-1 rounded-lg bg-slate-950/90 border border-emerald-500/40 text-[9px] font-mono text-emerald-300 font-bold whitespace-nowrap shadow-lg flex items-center gap-1.5 backdrop-blur-sm">
            <Zap className="w-2.5 h-2.5 text-amber-400" />
            <span>{pos.targetLabel}</span>
            <span className="text-slate-500 font-normal">
              [{Math.round(pos.x)}, {Math.round(pos.y)}]
            </span>
          </div>
        </motion.div>
      )}

    </div>
  );
};
