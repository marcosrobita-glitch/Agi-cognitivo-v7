const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

code = code.replace(
  /onInferenceProviderChange=\{setInferenceProvider\}/,
  `onInferenceProviderChange={(p) => {
          setInferenceProvider(p);
          localStorage.setItem("cognitive_inference_provider", p);
          if (p === "local") {
            handleAutoConfigureGlobal();
          }
        }}`
);

fs.writeFileSync('src/App.tsx', code);
