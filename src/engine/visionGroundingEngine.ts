// engine/visionGroundingEngine.ts
// Motor de Grounding Espacial y Anclaje Visio-Motor AGI

import { visionSystem, VisionAnalysisResult } from "./visionSystem";
import { Vector4D } from "./quaternions";
import { ownerFetch } from "../utils/ownerSessionBridge";

export interface BoundingBox {
  xmin: number; // Normalizado 0 a 1000
  ymin: number;
  xmax: number;
  ymax: number;
}

export interface SpatialAnchor {
  label: string;
  confidence: number;
  box: BoundingBox;
  targetPoint: { x: number; y: number }; // Coordenadas de pantalla en píxeles
  normalizedPoint: { x: number; y: number }; // [0..1, 0..1]
  timestamp: number;
}

export class VisionGroundingEngine {
  private lastAnchors: SpatialAnchor[] = [];

  constructor() {}

  /**
   * Resuelve la posición espacial absoluta y las coordenadas objetivo de un elemento visual según una descripción.
   */
  public async locateUIElement(prompt: string): Promise<SpatialAnchor> {
    const startTime = Date.now();
    const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1920;
    const viewportHeight = typeof window !== "undefined" ? window.innerHeight : 1080;

    // 1. Intentar capturar snapshot actual
    let snapshotBase64 = "";
    try {
      snapshotBase64 = visionSystem.captureSnapshot();
    } catch (e) {
      console.warn("[VisionGroundingEngine] Captura snapshot usando pantalla sintética:", e);
    }

    // 2. Realizar grounding espacial mediante VLM o Heurística
    let box: BoundingBox = { xmin: 450, ymin: 250, xmax: 550, ymax: 350 };
    let confidence = 0.88;

    try {
      if (snapshotBase64) {
        const cleanBase64 = snapshotBase64.replace(/^data:image\/(png|jpeg|webp);base64,/, "");
        const customKey = typeof localStorage !== "undefined" ? localStorage.getItem("cognitive_gemini_custom_key") || "" : "";

        const res = await ownerFetch("/api/vision/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: cleanBase64,
            prompt: `Identifica las coordenadas del elemento visual: "${prompt}". Devuelve un objeto Bounding Box normalizado (xmin, ymin, xmax, ymax de 0 a 1000).`,
            customApiKey: customKey
          })
        });

        if (res.ok) {
          const data = await res.json();
          if (data.box) {
            box = data.box;
          }
          if (data.confidence) {
            confidence = data.confidence;
          }
        }
      }
    } catch (err) {
      console.warn("[VisionGroundingEngine] Servidor de análisis visual inaccesible, aplicando heurística local:", err);
    }

    // Fallback: calcular centro relativo por coincidencia semántica en DOM
    if (typeof document !== "undefined") {
      const clickables = Array.from(document.querySelectorAll<HTMLElement>("button, a, input, select, [role='button'], [data-hand-target]"));
      const pLower = prompt.toLowerCase();
      const matched = clickables.find(el => {
        const txt = (el.innerText || el.getAttribute("data-hand-target") || el.getAttribute("aria-label") || "").toLowerCase();
        return txt.includes(pLower);
      });

      if (matched) {
        const rect = matched.getBoundingClientRect();
        box = {
          xmin: Math.round((rect.left / viewportWidth) * 1000),
          ymin: Math.round((rect.top / viewportHeight) * 1000),
          xmax: Math.round((rect.right / viewportWidth) * 1000),
          ymax: Math.round((rect.bottom / viewportHeight) * 1000)
        };
        confidence = 0.96;
      }
    }

    // Denormalizar coordenadas (0-1000 -> Píxeles reales)
    const centerXNorm = ((box.xmin + box.xmax) / 2) / 1000;
    const centerYNorm = ((box.ymin + box.ymax) / 2) / 1000;

    const absoluteX = Math.round(centerXNorm * viewportWidth);
    const absoluteY = Math.round(centerYNorm * viewportHeight);

    const anchor: SpatialAnchor = {
      label: prompt,
      confidence,
      box,
      targetPoint: { x: absoluteX, y: absoluteY },
      normalizedPoint: { x: centerXNorm, y: centerYNorm },
      timestamp: startTime
    };

    this.lastAnchors = [anchor, ...this.lastAnchors.slice(0, 19)];
    return anchor;
  }

  public getLastAnchors(): SpatialAnchor[] {
    return [...this.lastAnchors];
  }
}

export const visionGroundingEngine = new VisionGroundingEngine();
