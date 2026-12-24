const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

code = code.replace(
  /if \(inferenceProvider === "google"\) \{/,
  `const isGeminiBypassed = localStorage.getItem("cognitive_gemini_bypass") === "true";

    // 1. Google Gemini Provider
    if (inferenceProvider === "google" && !isGeminiBypassed) {`
);

fs.writeFileSync('src/App.tsx', code);
