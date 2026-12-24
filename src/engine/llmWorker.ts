import { pipeline, env } from "@xenova/transformers";

// Configure cache and environment for browser WebAssembly
env.allowLocalModels = false;
env.useBrowserCache = true;
if (env.backends && env.backends.onnx && env.backends.onnx.wasm) {
  env.backends.onnx.wasm.proxy = false;
  env.backends.onnx.wasm.numThreads = 1;
}

let generator: any = null;
let currentModelId: string | null = null;

// Listen for messages from the main thread
self.addEventListener("message", async (e: MessageEvent) => {
  const { type, modelId, prompt, options } = e.data;

  if (type === "load") {
    try {
      if (generator && currentModelId === modelId) {
        self.postMessage({ type: "status", status: "loaded" });
        return;
      }
      
      currentModelId = modelId;
      const task = modelId.includes("T5") ? "text2text-generation" : "text-generation";
      
      generator = await pipeline(task as any, modelId, {
        quantized: true,
        // @ts-ignore - 'device' is supported but missing from types
        device: "wasm",
        progress_callback: (progressData: any) => {
          self.postMessage({
            type: "progress",
            data: progressData
          });
        }
      });
      
      self.postMessage({ type: "status", status: "loaded" });
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      console.warn("[llmWorker] Aviso al cargar modelo ONNX:", errMsg);

      // Si falla por límite de ArrayBuffer en WASM, intentar fallback automático a modelo ultraligero
      if (
        (errMsg.includes("Array buffer allocation failed") || 
         errMsg.includes("allocation failed") || 
         errMsg.includes("Out of memory")) &&
        modelId !== "Xenova/LaMini-Flan-T5-77M" &&
        modelId !== "Xenova/distilgpt2"
      ) {
        try {
          self.postMessage({
            type: "progress",
            data: {
              status: "progress",
              loaded: 0,
              total: 100,
              file: "Activando modelo ultraligero LaMini-Flan-T5 (45MB)..."
            }
          });

          currentModelId = "Xenova/LaMini-Flan-T5-77M";
          generator = await pipeline("text2text-generation", "Xenova/LaMini-Flan-T5-77M", {
            quantized: true,
            // @ts-ignore - 'device' is supported but missing from types
            device: "wasm"
          });

          self.postMessage({ 
            type: "status", 
            status: "loaded",
            fallbackNotice: "Se activó automáticamente LaMini-Flan-T5-77M por restricciones de memoria RAM del navegador."
          });
          return;
        } catch (fallbackErr: any) {
          generator = null;
          self.postMessage({ 
            type: "error", 
            error: "Límite de memoria del navegador (ArrayBuffer). Se activará el motor cuaterniónico local." 
          });
          return;
        }
      }

      generator = null;
      self.postMessage({ 
        type: "error", 
        error: errMsg.includes("Array buffer allocation failed") 
          ? "Límite de memoria del navegador (ArrayBuffer). Se activará el motor cuaterniónico local." 
          : errMsg 
      });
    }
  }

  if (type === "generate") {
    if (!generator) {
      self.postMessage({ type: "error", error: "Model not loaded in worker." });
      return;
    }
    
    try {
      const output = await generator(prompt, {
        max_new_tokens: options?.maxNewTokens || 120,
        temperature: options?.temperature || 0.7,
        do_sample: false
      });
      
      self.postMessage({ type: "result", output });
    } catch (err: any) {
      self.postMessage({ type: "error", error: err.message || String(err) });
    }
  }
});
