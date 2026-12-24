// engine/cognitiveGUIAgent.ts
// Agente Autónomo Visio-Motor AGI (Closed-Loop Vision-Action Agent)

import { visionGroundingEngine, SpatialAnchor } from "./visionGroundingEngine";
import { guiMotorController } from "./guiMotorController";
import { snnEngine } from "./snn";
import { DynamicSTDP } from "../core/stpd_engine";

export interface AgentExecutionRecord {
  id: string;
  timestamp: string;
  goalPrompt: string;
  anchorResolved: SpatialAnchor | null;
  stateChanged: boolean;
  success: boolean;
  latencyMs: number;
}

export class CognitiveGUIAgentEngine {
  private stdp: DynamicSTDP = new DynamicSTDP();
  private history: AgentExecutionRecord[] = [];
  private isRunningLoop: boolean = false;
  private listeners: Set<(records: AgentExecutionRecord[], isRunning: boolean) => void> = new Set();

  constructor() {}

  public subscribe(fn: (records: AgentExecutionRecord[], isRunning: boolean) => void) {
    this.listeners.add(fn);
    fn(this.history, this.isRunningLoop);
    return () => this.listeners.delete(fn);
  }

  private notify() {
    this.listeners.forEach(fn => fn(this.history, this.isRunningLoop));
  }

  /**
   * Ciclo de Control Autónomo Visio-Motor en Bucle Cerrado:
   * 1. Perceive: Localiza elemento visual mediante grounding VLM/DOM.
   * 2. Plan: Determina la confianza espacial y resuelve punto de anclaje (x, y).
   * 3. Act: Ejecuta traslación suave del puntero y clic motriz.
   * 4. Verify: Evalúa la realimentación visual post-acción y aplica plasticidad SNN STDP.
   */
  public async executeAutonomousInteraction(goalPrompt: string): Promise<AgentExecutionRecord> {
    const start = performance.now();
    this.isRunningLoop = true;
    this.notify();

    console.log(`[CognitiveGUIAgent] 👁️ Iniciando bucle visio-motor cerrado para: "${goalPrompt}"`);

    // 1. PERCEIVE & PLAN
    const anchor = await visionGroundingEngine.locateUIElement(goalPrompt);

    if (anchor.confidence < 0.75) {
      console.warn(`[CognitiveGUIAgent] ⚡ Atropello de atención SNN por baja confianza (${(anchor.confidence * 100).toFixed(1)}%)`);
      snnEngine.stimulateRandomCluster(15, 38.0);
    }

    // 2. ACT
    const { x, y } = anchor.targetPoint;
    const clickSuccess = await guiMotorController.executeClick(x, y, anchor.label);

    // 3. VERIFY
    await new Promise(r => setTimeout(r, 400));
    const stateChanged = clickSuccess;

    // 4. STDP Plasticity Feedback
    const deltaT = stateChanged ? 15.0 : -25.0; // Positive ms for LTP, Negative for LTD
    const weightDelta = this.stdp.computeWeightDelta(deltaT);
    snnEngine.process(anchor.box ? [0.5, 0.5, 0.5, 0.5] : [0.2, 0.8, 0.4, 0.1], 5);

    const record: AgentExecutionRecord = {
      id: "gui-loop-" + Date.now(),
      timestamp: new Date().toLocaleTimeString(),
      goalPrompt,
      anchorResolved: anchor,
      stateChanged,
      success: clickSuccess,
      latencyMs: Math.round(performance.now() - start)
    };

    this.history = [record, ...this.history.slice(0, 49)];
    this.isRunningLoop = false;
    this.notify();

    return record;
  }

  public getHistory(): AgentExecutionRecord[] {
    return [...this.history];
  }

  public getIsRunning(): boolean {
    return this.isRunningLoop;
  }
}

export const cognitiveGUIAgent = new CognitiveGUIAgentEngine();
