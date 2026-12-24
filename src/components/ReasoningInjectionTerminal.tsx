import React, { useState, useEffect } from "react";
import { useFirebase } from "../contexts/FirebaseContext";
import { 
  Zap, 
  Terminal, 
  Save, 
  History, 
  Info, 
  Cpu, 
  Database,
  RefreshCw,
  Layout,
  MessageSquare,
  ShieldCheck,
  Award
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { collection, query, orderBy, limit, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { ChatMessage } from "../types";
import { ArchitectAccreditationModal } from "./ArchitectAccreditationModal";

export const ReasoningInjectionTerminal: React.FC = () => {
  const { user, config, updateConfig } = useFirebase();
  const [prompt, setPrompt] = useState(config?.reasoningPrompt || "");
  const [isSaving, setIsSaving] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<'prompt' | 'history'>('prompt');
  const [showAccreditationModal, setShowAccreditationModal] = useState(false);

  useEffect(() => {
    if (config?.reasoningPrompt) {
      setPrompt(config.reasoningPrompt);
    }
  }, [config?.reasoningPrompt]);

  useEffect(() => {
    if (user && activeSubTab === 'history') {
      // For now, we assume a 'main' conversation for the "single session" feel
      const messagesRef = collection(db, 'users', user.uid, 'conversations', 'main', 'messages');
      const q = query(messagesRef, orderBy('timestamp', 'desc'), limit(50));
      
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const msgs = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as ChatMessage)).reverse();
        setMessages(msgs);
      }, (error) => {
        console.warn("[Firestore History Listener Warning]:", error.message);
      });

      return unsubscribe;
    }
  }, [user, activeSubTab]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateConfig({ reasoningPrompt: prompt });
    } finally {
      setIsSaving(false);
    }
  };

  if (!user) {
    return (
      <>
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center space-y-6 mt-8">
          <ShieldCheck className="w-16 h-16 text-amber-500/80 mx-auto animate-pulse" />
          <h2 className="text-xl font-bold text-slate-200 uppercase font-mono">
            SISTEMA DE ACREDITACIÓN DE ARQUITECTO REQUERIDO
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
            El motor de inyección de razonamiento (RAG System Prompt) requiere acreditación de credenciales para persistir las configuraciones personalizadas del Arquitecto.
          </p>
          <button
            onClick={() => setShowAccreditationModal(true)}
            className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl transition-all shadow-lg hover:shadow-amber-500/20 active:scale-95 cursor-pointer inline-flex items-center gap-2 uppercase font-mono"
          >
            <Award className="w-4 h-4" />
            <span>Acreditar Credenciales de Arquitecto</span>
          </button>
        </div>

        <ArchitectAccreditationModal
          isOpen={showAccreditationModal}
          onClose={() => setShowAccreditationModal(false)}
        />
      </>
    );
  }

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden mt-8">
      {/* Tab Switcher */}
      <div className="flex border-b border-slate-800">
        <button
          onClick={() => setActiveSubTab('prompt')}
          className={`flex-1 flex items-center justify-center gap-2 py-4 text-xs font-black tracking-widest uppercase transition-all ${
            activeSubTab === 'prompt' ? "bg-amber-500/10 text-amber-400 border-b-2 border-amber-500" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <Terminal className="w-4 h-4" />
          Terminal de Inyección (RAG)
        </button>
        <button
          onClick={() => setActiveSubTab('history')}
          className={`flex-1 flex items-center justify-center gap-2 py-4 text-xs font-black tracking-widest uppercase transition-all ${
            activeSubTab === 'history' ? "bg-sky-500/10 text-sky-400 border-b-2 border-sky-500" : "text-slate-500 hover:text-slate-300"
          }`}
        >
          <History className="w-4 h-4" />
          Memoria Histórica Unificada
        </button>
      </div>

      <div className="p-6">
        <AnimatePresence mode="wait">
          {activeSubTab === 'prompt' ? (
            <motion.div
              key="prompt"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-amber-400 flex items-center gap-2 uppercase tracking-tight">
                    <Zap className="w-4 h-4" />
                    Scripts de Razonamiento Omnipotente
                  </h3>
                  <p className="text-[10px] text-slate-500 mt-1 uppercase font-bold">
                    Inyección contextual de infraestructura y capacidades (Global LLM Prompt)
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 rounded-full">
                    <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                    <span className="text-[10px] font-black text-emerald-400 uppercase">Live Engine Active</span>
                  </div>
                  <button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition-all shadow-lg"
                  >
                    {isSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{isSaving ? "Guardando..." : "Persistir Script"}</span>
                  </button>
                </div>
              </div>

              <div className="relative group">
                <div className="absolute -inset-0.5 bg-gradient-to-r from-amber-500/20 to-orange-500/20 rounded-xl blur opacity-30 group-hover:opacity-50 transition duration-1000"></div>
                <div className="relative bg-slate-900 border border-slate-800 rounded-xl p-5">
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    className="w-full h-80 bg-transparent text-slate-200 font-mono text-xs leading-relaxed focus:outline-none resize-none scrollbar-thin scrollbar-thumb-slate-800"
                    placeholder="[INFRASTRUCTURE_CONTEXT]..."
                  />
                  
                  <div className="mt-4 pt-4 border-t border-slate-800 flex flex-wrap gap-4 text-[10px] font-bold text-slate-500 uppercase">
                    <div className="flex items-center gap-1.5">
                      <Cpu className="w-3 h-3" />
                      <span>Contexto Situacional: <span className="text-amber-400">Activo</span></span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Database className="w-3 h-3" />
                      <span>Inyección Multi-Interfaz: <span className="text-sky-400">Global</span></span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Layout className="w-3 h-3" />
                      <span>Ecosistema AGI: <span className="text-emerald-400">Conectado</span></span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4 flex gap-4">
                <Info className="w-5 h-5 text-sky-400 shrink-0" />
                <div className="text-[11px] text-slate-400 leading-relaxed">
                  <strong className="text-slate-200">Nota del Arquitecto:</strong> Este script se antepone a cada consulta (Voz, Texto, PWA) para asegurar que el modelo mantenga la conciencia de su entorno Linux, el motor AgicoreEngine y las herramientas de reescritura. Es la base de la coherencia del sistema.
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="history"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-sky-400 flex items-center gap-2 uppercase tracking-tight">
                  <MessageSquare className="w-4 h-4" />
                  Registro Histórico de Interacciones
                </h3>
                <span className="text-[10px] font-bold text-slate-500 uppercase">
                  {messages.length} Mensajes Registrados
                </span>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 h-[450px] overflow-y-auto space-y-4 scrollbar-thin scrollbar-thumb-slate-800">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-slate-600 italic">
                    <History className="w-12 h-12 mb-2 opacity-20" />
                    <p className="text-xs uppercase font-bold tracking-widest">No hay rastro histórico de interacciones</p>
                  </div>
                ) : (
                  messages.map((msg) => (
                    <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[80%] p-3 rounded-2xl text-[11px] font-mono leading-relaxed shadow-lg ${
                        msg.role === 'user' 
                          ? 'bg-sky-600/20 border border-sky-500/30 text-sky-100 rounded-tr-none' 
                          : 'bg-slate-800/80 border border-slate-700 text-slate-200 rounded-tl-none'
                      }`}>
                        <div className="flex items-center justify-between mb-1 opacity-50 text-[9px] uppercase font-bold">
                          <span>{msg.role === 'user' ? 'Arquitecto' : 'Sistema AGI'}</span>
                          <span>{new Date(msg.timestamp).toLocaleTimeString()}</span>
                        </div>
                        {msg.content}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
