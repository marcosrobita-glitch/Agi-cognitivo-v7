import React from "react";
import { SystemPresentationView } from "./SystemPresentationView";
import { motion, AnimatePresence } from "motion/react";

interface SystemPresentationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTab: (tabKey: string) => void;
}

export const SystemPresentationModal: React.FC<SystemPresentationModalProps> = ({
  isOpen,
  onClose,
  onSelectTab
}) => {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 overflow-y-auto bg-slate-950/80 backdrop-blur-xl">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 20 }}
          transition={{ duration: 0.25 }}
          className="relative w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-3xl bg-slate-950 border border-emerald-500/40 shadow-[0_0_50px_rgba(16,185,129,0.25)] scrollbar-thin scrollbar-thumb-slate-800"
        >
          <SystemPresentationView
            isModal={true}
            onClose={onClose}
            onSelectTab={(tab) => {
              onClose();
              onSelectTab(tab);
            }}
          />
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
