const fs = require('fs');
let code = fs.readFileSync('src/components/InferenceProviderSelector.tsx', 'utf8');

code = code.replace(
  /const \[showSettings, setShowSettings\] = useState\(false\);/,
  `const [showSettings, setShowSettings] = useState(false);
  const [geminiBypass, setGeminiBypass] = useState(
    localStorage.getItem("cognitive_gemini_bypass") === "true"
  );

  const toggleBypass = () => {
    const newVal = !geminiBypass;
    setGeminiBypass(newVal);
    localStorage.setItem("cognitive_gemini_bypass", newVal.toString());
    if (newVal && currentProvider === "google") {
      onProviderChange("local");
    }
  };`
);

code = code.replace(
  /\{\/\* Google Gemini Provider \*\/\}/,
  `{/* Gemini Bypass Toggle */}
        <button
          onClick={toggleBypass}
          className={\`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all \${
            geminiBypass
              ? "bg-rose-500/20 text-rose-300 border border-rose-500/50 shadow-sm"
              : "bg-slate-800/50 text-slate-400 hover:text-slate-200 border border-transparent"
          }\`}
          title={geminiBypass ? "Reactivar Gemini" : "Activar Bypass (Ignorar API Gemini)"}
        >
          {geminiBypass ? <Server className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{geminiBypass ? "Gemini Bypassed" : "Bypass Gemini"}</span>
        </button>

        {/* Google Gemini Provider */}
        {!geminiBypass && (`
);

code = code.replace(
  /<\/button>\n\n        \{\/\* Third-Party OpenAI-Compatible Provider \*\/\}/,
  `</button>
        )}\n\n        {/* Third-Party OpenAI-Compatible Provider */}`
);

// We need to import ShieldAlert if it's not imported.
if (!code.includes("ShieldAlert")) {
  code = code.replace(/Server,/, "Server, ShieldAlert,");
}

fs.writeFileSync('src/components/InferenceProviderSelector.tsx', code);
