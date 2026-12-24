const fs = require('fs');
let content = fs.readFileSync('src/App.tsx', 'utf8');

const target = `    // 3. Local Rewritable Graph & SNN 250 Neurons Provider
    if (isEdgeMode) {
      try {
        // Edge mode also gets the injected prompt for internal consistency
        const data = await clientEdgeEngine.thinkWithLocalLlm(injectedQuery, user?.uid || "usuario_pwa_edge", activeGradeName, currentConfig);
        const duration = Math.round(performance.now() - startMs);
        setLastEdgeLatencyMs(duration);
        setEdgeInferenceCount((prev) => prev + 1);
        setLatestResponse(data);
        setHistory((prev) => [...prev, data]);
        // Save assistant response to Firestore
        await saveToFirestore('assistant', data.response);
        await fetchStatus();
        await fetchGrid();
        setThinkLoading(false);
        return data;
      } catch (err: any) {
        console.error("Client Edge Think Error:", err);
      }
    }`;

const replacement = `    // 3. Local Rewritable Graph & SNN 250 Neurons Provider
    if (inferenceProvider === "edge" || (inferenceProvider === "auto" && isEdgeMode) || (inferenceProvider === "local" && isEdgeMode)) {
      
      // Auto-fallback bypass: Si el usuario selecciona 'auto' y el motor de borde aún no está cargado en memoria, usamos Gemini inmediatamente.
      if (inferenceProvider === "auto" && clientEdgeEngine.getLocalLlmStatus().status !== "loaded" && !isGeminiBypassed) {
        console.log("[Auto Mode] Edge LLM no está listo. Redirigiendo la inferencia a Google Gemini...");
        try {
          const res = await fetch("/api/think/gemini", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ 
              query: injectedQuery, 
              user: user?.uid || "usuario_pwa", 
              model: geminiModel, 
              isAdmin: isAdminMode,
              customApiKey: geminiCustomKey
            })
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
        const data = await clientEdgeEngine.thinkWithLocalLlm(injectedQuery, user?.uid || "usuario_pwa_edge", activeGradeName, currentConfig);
        const duration = Math.round(performance.now() - startMs);
        setLastEdgeLatencyMs(duration);
        setEdgeInferenceCount((prev) => prev + 1);
        setLatestResponse(data);
        setHistory((prev) => [...prev, data]);
        // Save assistant response to Firestore
        await saveToFirestore('assistant', data.response);
        await fetchStatus();
        await fetchGrid();
        setThinkLoading(false);
        return data;
      } catch (err: any) {
        console.error("Client Edge Think Error:", err);
        // Fallback if edge fails internally
        if (inferenceProvider === "auto" && !isGeminiBypassed) {
          console.log("Edge failed in Auto mode, falling back to Google Gemini API...");
          try {
            const res = await fetch("/api/think/gemini", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ 
                query: injectedQuery, 
                user: user?.uid || "usuario_pwa", 
                model: geminiModel, 
                isAdmin: isAdminMode,
                customApiKey: geminiCustomKey
              })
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
      }
    }`;

content = content.replace(target, replacement);
fs.writeFileSync('src/App.tsx', content);
