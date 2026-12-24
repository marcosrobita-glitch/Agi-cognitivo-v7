const fs = require('fs');
let content = fs.readFileSync('src/components/InferenceProviderSelector.tsx', 'utf8');

const target1 = `              <span>Google Gemini</span>
            </button>
          </div>
        )}`;

const repl1 = `              <span>Google Gemini</span>
            </button>
            <button
              onClick={() => setShowGeminiSettings(!showGeminiSettings)}
              className="p-1.5 text-slate-400 hover:text-cyan-300 transition-colors ml-0.5 rounded-lg hover:bg-slate-800"
              title="Configurar API Key propia de Gemini (BYOK)"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        )}`;

content = content.replace(target1, repl1);

const target2 = `      {/* OpenAI Settings Dropdown / Modal */}`;

const repl2 = `      {/* Gemini Settings Dropdown / Modal */}
      {showGeminiSettings && (
        <div className="absolute left-0 sm:left-auto right-0 top-11 z-50 w-80 p-4 bg-slate-950/95 border border-cyan-500/40 rounded-2xl shadow-2xl backdrop-blur-xl space-y-3 animate-in fade-in slide-in-from-top-2 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <span className="font-bold text-cyan-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              API Key de Gemini
            </span>
            <span className="text-[10px] text-slate-400">Bring Your Own Key</span>
          </div>
          <div className="space-y-2">
            <p className="text-[10px] text-slate-300 leading-tight">
              Para no depender de la cuota del sistema, puedes usar tu propia llave de Gemini (gratuita).
              <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" className="text-cyan-400 hover:underline ml-1 block mt-1 font-bold">
                Obtener API Key Gratis &rarr;
              </a>
            </p>
            <div>
              <label className="block text-[10px] text-slate-400 mb-1 font-sans mt-2">API KEY:</label>
              <input
                type="password"
                value={tempGeminiKey}
                onChange={(e) => setTempGeminiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:border-cyan-500 outline-none"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              onClick={() => setShowGeminiSettings(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-slate-400 hover:text-slate-200"
            >
              Cancelar
            </button>
            <button
              onClick={handleSaveGeminiConfig}
              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold flex items-center gap-1 shadow-md shadow-cyan-950/50"
            >
              <Check className="w-3.5 h-3.5" />
              Guardar
            </button>
          </div>
        </div>
      )}

      {/* OpenAI Settings Dropdown / Modal */}`;

content = content.replace(target2, repl2);

fs.writeFileSync('src/components/InferenceProviderSelector.tsx', content);
