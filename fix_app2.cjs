const fs = require('fs');
const content = fs.readFileSync('src/App.tsx', 'utf8');

const target = `    // 3. Local Rewritable Graph & SNN 250 Neurons Provider
    if (inferenceProvider === "edge" || (inferenceProvider === "auto" && isEdgeMode) || (inferenceProvider === "local" && isEdgeMode)) {
      try {
        // Edge mode also gets the injected prompt for internal consistency
        const data = await clientEdgeEngine.thinkWithLocalLlm(injectedQuery, user?.uid || "usuario_pwa_edge", activeGradeName, currentConfig);`;

const replacement = `    // 3. Local Rewritable Graph & SNN 250 Neurons Provider
    if (inferenceProvider === "edge" || (inferenceProvider === "auto" && isEdgeMode) || (inferenceProvider === "local" && isEdgeMode)) {
      
      // Auto-fallback bypass: Si el usuario selecciona 'auto' y el motor de borde aún no está cargado en memoria, usamos Gemini inmediatamente.
      if (inferenceProvider === "auto" && clientEdgeEngine.getLocalLlmStatus().status !== "loaded" && !isGeminiBypassed) {
        console.log("[Auto Mode] Edge LLM no está listo. Redirigiendo la inferencia a Google Gemini...");
        try {
          const res = await fetch("/api/think/gemini", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query: injectedQuery, user: user?.uid || "usuario_pwa", model: geminiModel, isAdmin: isAdminMode })
          });
          if (res.ok) {
            const data = await res.json();
            const duration = Math.round(performance.now() - startMs);
            setLastEdgeLatencyMs(duration);
            setLatestResponse(data);
            setHistory((prev) => [...prev, data]);
            await saveToFirestore('assistant', data.response);
            fetchStatus();
            fetchGrid();
            setThinkLoading(false);
            return data;
          }
        } catch (geminiError) {
           console.error("Auto Fallback to Gemini failed:", geminiError);
        }
      }

      try {
        // Edge mode also gets the injected prompt for internal consistency
        const data = await clientEdgeEngine.thinkWithLocalLlm(injectedQuery, user?.uid || "usuario_pwa_edge", activeGradeName, currentConfig);`;

const newContent = content.replace(target, replacement);
fs.writeFileSync('src/App.tsx', newContent);
