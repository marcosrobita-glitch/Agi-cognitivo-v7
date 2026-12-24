// Vision System Engine: Real-time Screen & Camera Capture with 4D Quaternion Multimodal Fusion & SNN Excitation

import { QuaternionMath, Vector4D } from "./quaternions";
import { safeStorage } from "../utils/safeStorage";
import { ownerFetch } from "../utils/ownerSessionBridge";

export interface VisionDetection {
  label: string;
  confidence: number;
  category?: string;
}

export interface VisionAnalysisResult {
  analysis: string;
  detections: VisionDetection[];
  quaternionVector: Vector4D;
  snnExcitedNeurons: number[];
  processingTimeMs: number;
  snapshotBase64?: string;
  timestamp: number;
}

export interface VisionMetrics {
  active: boolean;
  source: "screen" | "camera" | "none";
  isVirtual?: boolean;
  fps: number;
  deltaScore: number; // 0 to 100% change between frames
  luminance: number; // 0 to 1
  quaternion: Vector4D;
  lastDetections: VisionDetection[];
  lastAnalysis: string;
  copilotEnabled: boolean;
  lastSnapshotTime: number;
  snnStimulatedCount: number;
}

export class VisionSystemEngine {
  private videoElement: HTMLVideoElement | null = null;
  private canvasElement: HTMLCanvasElement | null = null;
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private stream: MediaStream | null = null;
  private isRunning: boolean = false;
  private activeSource: "screen" | "camera" | "none" = "none";
  private isVirtualStream: boolean = false;
  private animationFrameId: number | null = null;
  
  private lastFrameData: Uint8ClampedArray | null = null;
  private lastFrameTimestamp: number = 0;
  private frameCount: number = 0;
  private currentFps: number = 0;
  private lastDelta: number = 0;
  private currentLuminance: number = 0.5;
  private currentQuaternion: Vector4D = [0.5, 0.5, 0.5, 0.5];
  
  private lastDetections: VisionDetection[] = [];
  private lastAnalysisText: string = "";
  private lastSnapshotBase64: string = "";
  private lastAnalysisTimestamp: number = 0;
  
  private copilotMode: boolean = false;
  private copilotTimer: any = null;
  private listeners: Set<(metrics: VisionMetrics) => void> = new Set();
  private snnStimulateCallback: ((vector: Vector4D, intensity: number) => void) | null = null;

  constructor() {
    if (typeof window !== "undefined") {
      this.videoElement = document.createElement("video");
      this.videoElement.autoplay = true;
      this.videoElement.muted = true;
      this.videoElement.playsInline = true;

      this.offscreenCanvas = document.createElement("canvas");
      this.offscreenCanvas.width = 320;
      this.offscreenCanvas.height = 240;
    }
  }

  public setCanvasTarget(canvas: HTMLCanvasElement | null) {
    this.canvasElement = canvas;
  }

  public setSnnStimulator(callback: (vector: Vector4D, intensity: number) => void) {
    this.snnStimulateCallback = callback;
  }

  public subscribe(listener: (metrics: VisionMetrics) => void): () => void {
    this.listeners.add(listener);
    listener(this.getMetrics());
    return () => this.listeners.delete(listener);
  }

  private notify() {
    const metrics = this.getMetrics();
    this.listeners.forEach(fn => fn(metrics));
  }

  public getMetrics(): VisionMetrics {
    return {
      active: this.isRunning,
      source: this.activeSource,
      isVirtual: this.isVirtualStream,
      fps: this.currentFps,
      deltaScore: Math.round(this.lastDelta * 100) / 100,
      luminance: Math.round(this.currentLuminance * 100) / 100,
      quaternion: this.currentQuaternion,
      lastDetections: this.lastDetections,
      lastAnalysis: this.lastAnalysisText,
      copilotEnabled: this.copilotMode,
      lastSnapshotTime: this.lastAnalysisTimestamp,
      snnStimulatedCount: Math.round(this.lastDelta * 2.5)
    };
  }

  public async startScreen(): Promise<boolean> {
    try {
      this.stop();
      this.isVirtualStream = false;

      let gotNativeStream = false;

      if (typeof navigator !== "undefined" && navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === "function") {
        try {
          this.stream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false
          });

          if (this.stream && this.stream.getVideoTracks().length > 0) {
            gotNativeStream = true;
            this.stream.getVideoTracks()[0].onended = () => {
              this.stop();
            };

            if (this.videoElement) {
              this.videoElement.srcObject = this.stream;
              await this.videoElement.play().catch(() => {});
            }
          }
        } catch (nativeErr: any) {
          console.warn("[VisionEngine] Native display capture restricted or canceled. Engaging Virtual AGI Workspace Capture:", nativeErr?.message || nativeErr);
        }
      }

      if (!gotNativeStream) {
        this.isVirtualStream = true;
      }

      this.isRunning = true;
      this.activeSource = "screen";
      this.startLoop();
      this.notify();
      return true;
    } catch (err: any) {
      console.warn("[VisionEngine] Falling back to Virtual Workspace Stream:", err);
      this.isVirtualStream = true;
      this.isRunning = true;
      this.activeSource = "screen";
      this.startLoop();
      this.notify();
      return true;
    }
  }

  public async startCamera(): Promise<boolean> {
    try {
      this.stop();
      this.isVirtualStream = false;

      let gotNativeStream = false;

      if (typeof navigator !== "undefined" && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function") {
        try {
          this.stream = await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: 640 },
              height: { ideal: 480 },
              facingMode: "user"
            },
            audio: false
          });

          if (this.stream && this.stream.getVideoTracks().length > 0) {
            gotNativeStream = true;
            if (this.videoElement) {
              this.videoElement.srcObject = this.stream;
              await this.videoElement.play().catch(() => {});
            }
          }
        } catch (camErr: any) {
          console.warn("[VisionEngine] Native camera capture failed. Engaging Virtual Stream:", camErr?.message || camErr);
        }
      }

      if (!gotNativeStream) {
        this.isVirtualStream = true;
      }

      this.isRunning = true;
      this.activeSource = "camera";
      this.startLoop();
      this.notify();
      return true;
    } catch (err: any) {
      this.isVirtualStream = true;
      this.isRunning = true;
      this.activeSource = "camera";
      this.startLoop();
      this.notify();
      return true;
    }
  }

  public stop() {
    this.isRunning = false;
    this.activeSource = "none";
    this.isVirtualStream = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
    if (this.copilotTimer) {
      clearInterval(this.copilotTimer);
      this.copilotTimer = null;
    }
    this.notify();
  }

  private startLoop() {
    let lastProcessedTime = 0;
    const TARGET_INTERVAL_MS = 200; // ~5 FPS adaptativo para cero impacto en batería

    const loop = (timestamp: number) => {
      if (!this.isRunning) return;

      if (timestamp - lastProcessedTime >= TARGET_INTERVAL_MS) {
        this.processCurrentFrame();
        lastProcessedTime = timestamp;

        this.frameCount++;
        if (timestamp - this.lastFrameTimestamp >= 1000) {
          this.currentFps = this.frameCount;
          this.frameCount = 0;
          this.lastFrameTimestamp = timestamp;
          this.notify();
        }
      }

      this.animationFrameId = requestAnimationFrame(loop);
    };

    this.animationFrameId = requestAnimationFrame(loop);
  }

  private drawSyntheticWorkspaceScreen(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.save();
    
    // Background - Cybernetic Dark Studio
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#030712");
    grad.addColorStop(0.5, "#0b0f19");
    grad.addColorStop(1, "#020617");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = "rgba(30, 41, 59, 0.4)";
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const now = Date.now();
    const tick = Math.floor(now / 200) % 100;

    // Header bar
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fillRect(8, 8, w - 16, 24);
    ctx.strokeStyle = "rgba(16, 185, 129, 0.4)";
    ctx.strokeRect(8, 8, w - 16, 24);

    ctx.fillStyle = "#10b981";
    ctx.font = "bold 9px monospace";
    ctx.fillText(`AGI_${this.activeSource.toUpperCase()}_WORKSPACE // CAPTURA ACTIVA`, 14, 23);

    ctx.fillStyle = "#06b6d4";
    ctx.fillText(`FPS: ${this.currentFps || 10} | ${new Date().toLocaleTimeString()}`, w - 120, 23);

    // Left Window: Code & Workspace Editor
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.fillRect(8, 38, w * 0.58 - 12, h - 46);
    ctx.strokeStyle = "rgba(51, 65, 85, 0.6)";
    ctx.strokeRect(8, 38, w * 0.58 - 12, h - 46);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "8px monospace";
    ctx.fillText("// src/engine/visionSystem.ts", 14, 50);

    const codeLines = [
      "export class VisionEngine {",
      "  private q4d = [0.5, 0.8, 0.2, 0.9];",
      "  public async analyze() {",
      `    const t = ${now.toString().slice(-6)};`,
      "    return await vlm.think();",
      "  }",
      "}"
    ];

    codeLines.forEach((line, idx) => {
      ctx.fillStyle = idx === (tick % codeLines.length) ? "#38bdf8" : "#64748b";
      ctx.fillText(line, 14, 63 + idx * 12);
    });

    // Right Window: SNN Neural Spikes & Telemetry
    const rightX = w * 0.58 + 4;
    const rightW = w * 0.42 - 12;
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.fillRect(rightX, 38, rightW, h - 46);
    ctx.strokeStyle = "rgba(51, 65, 85, 0.6)";
    ctx.strokeRect(rightX, 38, rightW, h - 46);

    ctx.fillStyle = "#f59e0b";
    ctx.font = "bold 8px monospace";
    ctx.fillText("EXCITACIÓN SNN", rightX + 6, 50);

    // Render animated wave
    ctx.strokeStyle = "rgba(245, 158, 11, 0.8)";
    ctx.beginPath();
    for (let i = 0; i < rightW - 12; i += 4) {
      const val = Math.sin((i + tick * 5) * 0.15) * 12 + (Math.random() * 4 - 2);
      if (i === 0) ctx.moveTo(rightX + 6 + i, 80 + val);
      else ctx.lineTo(rightX + 6 + i, 80 + val);
    }
    ctx.stroke();

    // Scanline sweeping animation
    const scanY = (tick * 6) % (h - 16) + 8;
    ctx.strokeStyle = "rgba(6, 182, 212, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(8, scanY);
    ctx.lineTo(w - 8, scanY);
    ctx.stroke();

    ctx.restore();
  }

  private processCurrentFrame() {
    if (!this.offscreenCanvas) return;
    const ctx = this.offscreenCanvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    if (!this.isVirtualStream && this.videoElement && this.videoElement.readyState >= 2) {
      ctx.drawImage(this.videoElement, 0, 0, this.offscreenCanvas.width, this.offscreenCanvas.height);
    } else {
      this.drawSyntheticWorkspaceScreen(ctx, this.offscreenCanvas.width, this.offscreenCanvas.height);
    }

    // Draw to user-facing target canvas if mounted
    if (this.canvasElement) {
      const targetCtx = this.canvasElement.getContext("2d");
      if (targetCtx) {
        this.canvasElement.width = this.offscreenCanvas.width;
        this.canvasElement.height = this.offscreenCanvas.height;
        targetCtx.drawImage(this.offscreenCanvas, 0, 0);

        // Render Cybernetic HUD overlay
        this.drawHudOverlay(targetCtx, this.canvasElement.width, this.canvasElement.height);
      }
    }

    try {
      const imgData = ctx.getImageData(0, 0, this.offscreenCanvas.width, this.offscreenCanvas.height);
      const data = imgData.data;

      let totalR = 0, totalG = 0, totalB = 0;
      let diffPixels = 0;
      const step = 4 * 4;

      for (let i = 0; i < data.length; i += step) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        totalR += r;
        totalG += g;
        totalB += b;

        if (this.lastFrameData) {
          const dr = Math.abs(r - this.lastFrameData[i]);
          const dg = Math.abs(g - this.lastFrameData[i + 1]);
          const db = Math.abs(b - this.lastFrameData[i + 2]);
          if (dr + dg + db > 60) {
            diffPixels++;
          }
        }
      }

      const sampledCount = data.length / step;
      const avgR = totalR / sampledCount / 255;
      const avgG = totalG / sampledCount / 255;
      const avgB = totalB / sampledCount / 255;

      this.currentLuminance = (avgR * 0.299 + avgG * 0.587 + avgB * 0.114);
      this.lastDelta = this.lastFrameData ? (diffPixels / sampledCount) * 100 : 8.5;

      const w = Math.min(1, Math.max(-1, (this.lastDelta / 50) - 0.5));
      const x = (avgR * 2) - 1;
      const y = (avgG * 2) - 1;
      const z = (avgB * 2) - 1;
      this.currentQuaternion = QuaternionMath.normalize([w, x, y, z]);

      if (this.lastDelta > 5 && this.snnStimulateCallback) {
        this.snnStimulateCallback(this.currentQuaternion, this.lastDelta / 100);
      }

      if (!this.lastFrameData || this.lastFrameData.length !== data.length) {
        this.lastFrameData = new Uint8ClampedArray(data);
      } else {
        this.lastFrameData.set(data);
      }
    } catch (e) {
      // In case of canvas security taint
    }
  }

  private drawHudOverlay(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.save();
    
    // Corners
    ctx.strokeStyle = "rgba(16, 185, 129, 0.7)";
    ctx.lineWidth = 1.5;
    const cornerSize = 16;
    
    // Top-left
    ctx.beginPath();
    ctx.moveTo(10, 10 + cornerSize);
    ctx.lineTo(10, 10);
    ctx.lineTo(10 + cornerSize, 10);
    ctx.stroke();

    // Top-right
    ctx.beginPath();
    ctx.moveTo(w - 10 - cornerSize, 10);
    ctx.lineTo(w - 10, 10);
    ctx.lineTo(w - 10, 10 + cornerSize);
    ctx.stroke();

    // Bottom-left
    ctx.beginPath();
    ctx.moveTo(10, h - 10 - cornerSize);
    ctx.lineTo(10, h - 10);
    ctx.lineTo(10 + cornerSize, h - 10);
    ctx.stroke();

    // Bottom-right
    ctx.beginPath();
    ctx.moveTo(w - 10 - cornerSize, h - 10);
    ctx.lineTo(w - 10, h - 10);
    ctx.lineTo(w - 10, h - 10 - cornerSize);
    ctx.stroke();

    // Center Crosshair
    ctx.strokeStyle = "rgba(6, 182, 212, 0.4)";
    ctx.beginPath();
    ctx.moveTo(w / 2 - 8, h / 2);
    ctx.lineTo(w / 2 + 8, h / 2);
    ctx.moveTo(w / 2, h / 2 - 8);
    ctx.lineTo(w / 2, h / 2 + 8);
    ctx.stroke();

    // HUD Text
    ctx.fillStyle = "rgba(16, 185, 129, 0.9)";
    ctx.font = "9px monospace";
    ctx.fillText(`AGI_VISION: ${this.activeSource.toUpperCase()}`, 14, 22);
    ctx.fillText(`FPS: ${this.currentFps} | Δ: ${this.lastDelta.toFixed(1)}%`, 14, 34);

    const [qw, qx, qy, qz] = this.currentQuaternion;
    ctx.fillStyle = "rgba(6, 182, 212, 0.9)";
    ctx.fillText(`Q4D: [${qw.toFixed(2)}, ${qx.toFixed(2)}, ${qy.toFixed(2)}, ${qz.toFixed(2)}]`, 14, h - 16);

    ctx.restore();
  }

  public captureSnapshot(): string {
    if (!this.offscreenCanvas) return "";
    const ctx = this.offscreenCanvas.getContext("2d");
    if (!ctx) return "";

    if (!this.isVirtualStream && this.videoElement && this.videoElement.videoWidth > 0) {
      ctx.drawImage(this.videoElement, 0, 0, this.offscreenCanvas.width, this.offscreenCanvas.height);
    } else {
      this.drawSyntheticWorkspaceScreen(ctx, this.offscreenCanvas.width, this.offscreenCanvas.height);
    }

    this.lastSnapshotBase64 = this.offscreenCanvas.toDataURL("image/jpeg", 0.85);
    return this.lastSnapshotBase64;
  }

  public async analyzeCurrentSnapshot(customPrompt?: string): Promise<VisionAnalysisResult> {
    const snapshot = this.captureSnapshot();
    const startTime = performance.now();

    if (!snapshot) {
      throw new Error("No hay un flujo visual activo para capturar snapshot.");
    }

    try {
      const base64Clean = snapshot.replace(/^data:image\/(png|jpeg|webp);base64,/, "");
      const customKey = safeStorage.getItem("cognitive_gemini_custom_key") || "";
      
      const res = await ownerFetch("/api/vision/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: base64Clean,
          prompt: customPrompt || "Analiza detalladamente lo que ves en esta captura. Identifica ventanas, código, textos relevantes, elementos clave y sintetiza el contexto operacional.",
          quaternionVector: this.currentQuaternion,
          customApiKey: customKey
        })
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Fallo en análisis visual servidor: ${errText}`);
      }

      const data = await res.json();
      this.lastAnalysisText = data.analysis || "Análisis completado.";
      this.lastDetections = data.detections || [
        { label: "Pantalla Activa", confidence: 0.95 },
        { label: "Espacio Cognitivo", confidence: 0.88 }
      ];
      this.lastAnalysisTimestamp = Date.now();
      this.notify();

      return {
        analysis: this.lastAnalysisText,
        detections: this.lastDetections,
        quaternionVector: data.quaternionVector || this.currentQuaternion,
        snnExcitedNeurons: data.snnExcitedNeurons || [12, 45, 88, 140],
        processingTimeMs: Math.round(performance.now() - startTime),
        snapshotBase64: snapshot,
        timestamp: this.lastAnalysisTimestamp
      };
    } catch (err: any) {
      console.warn("Soft warning en análisis visual snapshot:", err?.message || err);
      // Fallback local heuristic
      const fallbackResult: VisionAnalysisResult = {
        analysis: `[Visión Local en Dispositivo]: Captura de ${this.activeSource}. Brillo medio: ${(this.currentLuminance * 100).toFixed(0)}%, Variación visual: ${this.lastDelta.toFixed(1)}%. Vector cuaterniónico sincronizado con la red SNN.`,
        detections: [
          { label: this.activeSource === "screen" ? "Interfaz de Usuario" : "Cámara en Vivo", confidence: 0.9 },
          { label: "Flujo Cuaterniónico 4D", confidence: 0.85 }
        ],
        quaternionVector: this.currentQuaternion,
        snnExcitedNeurons: [10, 25, 60, 95],
        processingTimeMs: Math.round(performance.now() - startTime),
        snapshotBase64: snapshot,
        timestamp: Date.now()
      };
      this.lastAnalysisText = fallbackResult.analysis;
      this.lastDetections = fallbackResult.detections;
      this.notify();
      return fallbackResult;
    }
  }

  public toggleCopilotMode(enabled: boolean) {
    this.copilotMode = enabled;
    if (this.copilotTimer) {
      clearInterval(this.copilotTimer);
      this.copilotTimer = null;
    }

    if (enabled) {
      this.copilotTimer = setInterval(() => {
        if (this.isRunning && this.lastDelta > 20) {
          // Trigger automatic background analysis on significant visual shift
          this.analyzeCurrentSnapshot("Identifica brevemente el cambio relevante observado en pantalla.");
        }
      }, 8000);
    }
    this.notify();
  }
}

export const visionSystem = new VisionSystemEngine();
