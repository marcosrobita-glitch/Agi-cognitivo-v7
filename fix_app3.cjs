const fs = require('fs');
let content = fs.readFileSync('src/App.tsx', 'utf8');

const stateInjection = `  const [geminiModel, setGeminiModel] = useState<string>(() => {
    return localStorage.getItem("cognitive_gemini_model") || "gemini-2.5-flash";
  });
  
  const [geminiCustomKey, setGeminiCustomKey] = useState<string>(() => {
    return localStorage.getItem("cognitive_gemini_custom_key") || "";
  });`;

content = content.replace(
  `  const [geminiModel, setGeminiModel] = useState<string>(() => {
    return localStorage.getItem("cognitive_gemini_model") || "gemini-2.5-flash";
  });`,
  stateInjection
);

const fetchInjection = `            body: JSON.stringify({
              query: injectedQuery,
              user: user?.uid || "usuario_pwa",
              model: geminiModel,
              isAdmin: isAdminMode,
              customApiKey: geminiCustomKey
            })`;

content = content.replace(
  /body:\s*JSON\.stringify\(\{\s*query:\s*injectedQuery,\s*user:\s*user\?\.uid\s*\|\|\s*"usuario_pwa",\s*model:\s*geminiModel,\s*isAdmin:\s*isAdminMode\s*\}\)/g,
  fetchInjection
);

const headerInjection = `        geminiModel={geminiModel}
        onGeminiModelChange={setGeminiModel}
        geminiCustomKey={geminiCustomKey}
        onGeminiCustomKeyChange={(key) => {
          setGeminiCustomKey(key);
          localStorage.setItem("cognitive_gemini_custom_key", key);
        }}`;

content = content.replace(
  `        geminiModel={geminiModel}
        onGeminiModelChange={setGeminiModel}`,
  headerInjection
);

fs.writeFileSync('src/App.tsx', content);
