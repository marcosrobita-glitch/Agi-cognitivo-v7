import { ProbabilisticQuaternionEngine } from "./agicoreEngine";
import { primaryQuaternionDictionary } from "./quaternionDictionary";
import { grammarRulesEngine } from "./grammarRulesEngine";

export type MicroLLMModelId = 
  | "Xenova/Qwen1.5-0.5B-Chat"   // ~350 MB - Ultra fluido en WebGPU/WASM
  | "Xenova/LaMini-Flan-T5-77M"  // ~150 MB - Súper liviano y preciso
  | "Xenova/distilgpt2"         // ~80 MB  - Instantáneo
  | "Xenova/TinyLlama-1.1B-Chat-v1.0"; // ~550 MB - Máximo tamaño permitido en sandbox

export interface ModelDownloadStatus {
  status: "idle" | "downloading" | "loaded" | "error";
  modelId: MicroLLMModelId;
  progressPercent: number;
  loadedBytes: number;
  totalBytes: number;
  file?: string;
  errorMessage?: string;
}

export interface EdgeInferenceResult {
  response: string;
  source: "QUATERNION_LLM_HYBRID" | "QUATERNION_STANDALONE";
  modelUsed: string;
  latencyMs: number;
  quaternionContextTokens: string[];
  tokensPerSecond?: number;
}

export class ClientEdgeLLMEngine {
  private worker: Worker | null = null;
  private isLoaded: boolean = false;
  private currentModelId: MicroLLMModelId = "Xenova/LaMini-Flan-T5-77M";
  private downloadStatus: ModelDownloadStatus = {
    status: "idle",
    modelId: "Xenova/LaMini-Flan-T5-77M",
    progressPercent: 0,
    loadedBytes: 0,
    totalBytes: 0
  };
  
  private loadResolvers: Array<{ resolve: (v: boolean) => void, reject: (err: any) => void }> = [];
  private generateResolvers: Array<{ resolve: (v: any) => void, reject: (err: any) => void }> = [];
  
  private quaternionEngine: ProbabilisticQuaternionEngine;
  private listeners: Array<(status: ModelDownloadStatus) => void> = [];

  constructor() {
    this.quaternionEngine = new ProbabilisticQuaternionEngine();
    this.initWorker();
  }
  
  private initWorker() {
    if (typeof window !== 'undefined' && !this.worker) {
      this.worker = new Worker(new URL('./llmWorker.ts', import.meta.url), { type: 'module' });
      
      this.worker.addEventListener('message', (e) => {
        const data = e.data;
        if (data.type === 'progress') {
          const progressData = data.data;
          if (progressData.status === "progress") {
            const loaded = progressData.loaded || 0;
            const total = progressData.total || 100;
            const percent = Math.min(100, Math.round((loaded / total) * 100));
            this.notifyStatus({
              status: "downloading",
              progressPercent: percent,
              loadedBytes: loaded,
              totalBytes: total,
              file: progressData.file
            });
          }
        } else if (data.type === 'status') {
          if (data.status === 'loaded') {
            this.isLoaded = true;
            this.notifyStatus({ status: "loaded", progressPercent: 100 });
            this.loadResolvers.forEach(r => r.resolve(true));
            this.loadResolvers = [];
          }
        } else if (data.type === 'result') {
          this.generateResolvers.forEach(r => r.resolve(data.output));
          this.generateResolvers = [];
        } else if (data.type === 'error') {
          console.warn("[ClientEdgeLLMEngine] Worker Error:", data.error);
          this.notifyStatus({ status: "error", errorMessage: data.error });
          this.loadResolvers.forEach(r => r.reject(new Error(data.error)));
          this.generateResolvers.forEach(r => r.reject(new Error(data.error)));
          this.loadResolvers = [];
          this.generateResolvers = [];
        }
      });
    }
  }

  public subscribeStatus(listener: (status: ModelDownloadStatus) => void) {
    this.listeners.push(listener);
    listener(this.downloadStatus);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notifyStatus(statusUpdate: Partial<ModelDownloadStatus>) {
    this.downloadStatus = { ...this.downloadStatus, ...statusUpdate };
    this.listeners.forEach(l => l(this.downloadStatus));
  }

  public getStatus(): ModelDownloadStatus {
    return this.downloadStatus;
  }

  public async loadModel(modelId: MicroLLMModelId = "Xenova/LaMini-Flan-T5-77M"): Promise<boolean> {
    if (this.isLoaded && this.currentModelId === modelId) {
      return true;
    }
    
    this.currentModelId = modelId;
    this.isLoaded = false;
    
    this.notifyStatus({
      status: "downloading",
      modelId,
      progressPercent: 0,
      loadedBytes: 0,
      totalBytes: 0
    });

    if (!this.worker) this.initWorker();

    return new Promise((resolve, reject) => {
      this.loadResolvers.push({ resolve, reject });
      this.worker!.postMessage({ type: "load", modelId });
    });
  }

  public async generateHybridInference(
    query: string,
    naturalResponseMode: boolean = true
  ): Promise<EdgeInferenceResult> {
    const startTime = performance.now();

    // 1. Inferencia del Motor Cuaterniónico 4D
    const quatSeqResult = this.quaternionEngine.predictSequence(query, {}, 18);
    const quaternionTokens = quatSeqResult.sequence || ["sistemas", "distribuidos", "consenso", "tolerancia"];
    const quatResponseText = `[AGICORE 4D] ${quaternionTokens.join(" ")}`;
    
    // Si el modelo LLM no está cargado, intentar cargarlo en segundo plano e inferir con Motor Cuaterniónico + Reglas Gramaticales
    if (!this.isLoaded) {
      this.loadModel(this.currentModelId).catch(console.warn);
      const endTime = performance.now();
      const fallbackText = grammarRulesEngine.assembleInferenceResponse(
        quatResponseText,
        quaternionTokens,
        { naturalResponseMode, query }
      );
      return {
        response: fallbackText,
        source: "QUATERNION_STANDALONE",
        modelUsed: "Motor Cuaterniónico 4D (Base Diccionario Primario)",
        latencyMs: Number((endTime - startTime).toFixed(2)),
        quaternionContextTokens: quaternionTokens
      };
    }

    try {
      // 2. Acoplar Contexto Cuaterniónico con el Micro-LLM
      const dictEntries = quaternionTokens
        .map(t => primaryQuaternionDictionary.getEntry(t))
        .filter(Boolean);
        
      const contextSummary = dictEntries.map(e => `${e?.token}: ${e?.definition}`).join("; ");
      const prompt = `Contexto Cuaterniónico: ${contextSummary}\nPregunta: ${query}\nRespuesta clara:`;
      
      const output = await new Promise<any>((resolve, reject) => {
        this.generateResolvers.push({ resolve, reject });
        this.worker!.postMessage({
          type: "generate",
          prompt,
          options: { maxNewTokens: 80, temperature: 0.7 }
        });
      });

      const endTime = performance.now();
      const latencyMs = Number((endTime - startTime).toFixed(2));
      let rawGenerated = Array.isArray(output) ? output[0]?.generated_text || output[0]?.text || "" : output;
      
      if (rawGenerated.includes("Respuesta clara:")) {
        rawGenerated = rawGenerated.split("Respuesta clara:")[1];
      }

      const cleanResponse = naturalResponseMode
        ? grammarRulesEngine.cleanTechnicalMetadata(rawGenerated)
        : rawGenerated.trim();

      return {
        response: cleanResponse || quatResponseText,
        source: "QUATERNION_LLM_HYBRID",
        modelUsed: this.currentModelId,
        latencyMs,
        quaternionContextTokens: quaternionTokens
      };
    } catch (error) {
      console.warn("[ClientEdgeLLMEngine] Fallback a motor cuaterniónico por error en generación LLM:", error);
      const endTime = performance.now();
      const cleanFallback = grammarRulesEngine.assembleInferenceResponse(
        quatResponseText,
        quaternionTokens,
        { naturalResponseMode, query }
      );
      return {
        response: cleanFallback,
        source: "QUATERNION_STANDALONE",
        modelUsed: "Motor Cuaterniónico 4D + Reglas Gramaticales",
        latencyMs: Number((endTime - startTime).toFixed(2)),
        quaternionContextTokens: quaternionTokens
      };
    }
  }
}

export const clientEdgeLLMEngine = new ClientEdgeLLMEngine();
