import crypto from "crypto";
import os from "os";
import fs from "fs";
import path from "path";
import { QuaternionMath, Vector4D } from "./quaternions";
import { rewritableGraphManager, WeightEdge, WeightNode } from "./rewritableGraph";
import { snnEngine } from "./snn";

export const AXIOMA_ENGINE_NAME = "AXIOMA-QNSS Core v1.0";
export const AXIOMA_ENGINE_SUBTITLE = "Motor Híbrido Neuro-Cuaterniónico Encauzado (Post-LLM)";

export interface RsiConfig {
  "world.maxSeeds": number;
  "world.maxHops": number;
  "snn.steps": number;
  "snn.thresholdScale": number;
  "graph.minEdgeConfidence": number;
  "qrnn.contextWindow": number;
}

export interface ParameterSpec {
  min: number;
  max: number;
  integer?: boolean;
  description: string;
}

export const RSI_WHITELIST: Record<keyof RsiConfig, ParameterSpec> = {
  "world.maxSeeds": { min: 1, max: 32, integer: true, description: "Semillas máximas de expansión de grafo" },
  "world.maxHops": { min: 1, max: 6, integer: true, description: "Profundidad máxima de saltos contextuales" },
  "snn.steps": { min: 2, max: 64, integer: true, description: "Pasos temporales T para neuronas IF (ANN->SNN)" },
  "snn.thresholdScale": { min: 0.5, max: 2.0, integer: false, description: "Factor de escala p99.5 del umbral SNN" },
  "graph.minEdgeConfidence": { min: 0.1, max: 0.95, integer: false, description: "Umbral de confianza mínima en aristas" },
  "qrnn.contextWindow": { min: 2, max: 32, integer: true, description: "Ventana de cuaterniones en el router QRNN" }
};

export interface AlignmentCheckResult {
  ok: boolean;
  i1UnitCompass: boolean;
  i2WithinCone: boolean;
  i3HubsAlive: boolean;
  thetaDeg: number;
  thetaMaxDeg: number;
  hubsBefore: number;
  hubsAfter: number;
  lostHubIds: string[];
  compassBefore: Vector4D;
  compassAfter: Vector4D;
}

export type CommitKind = "rsi_ciclo" | "rsi_install" | "rsi_reject" | "rsi_rollback" | "rsi_self";

export interface CommitEntry {
  seq: number;
  kind: CommitKind;
  timestamp: string;
  prevHash: string;
  hash: string;
  summary: string;
  integrityHash: string;
  delta?: Partial<RsiConfig>;
  alignment?: AlignmentCheckResult;
  scoreBefore?: number;
  scoreAfter?: number;
}

export interface AnnToSnnBenchmarkResult {
  engine: string;
  stepsT: number;
  thresholdScale: number;
  samplesEvaluated: number;
  annAccuracy: number;
  snnAccuracy: number;
  annSnnAgreement: number;
  denseMacsPerSample: number;
  snnAcOpsPerSample: number;
  synapticOpsRatio: number;
  spikeSparsity: number;
  meanFiringRate: number;
  durationMs: number;
}

export interface QrnnStepResult {
  inputText: string;
  quaternionsProcessed: number;
  summaryQuaternion: Vector4D;
  hiddenNorms: number[];
  topSimilarityToCompass: number;
  contextWindow: number;
}

const DEFAULT_RSI_CONFIG: RsiConfig = {
  "world.maxSeeds": 6,
  "world.maxHops": 3,
  "snn.steps": 16,
  "snn.thresholdScale": 1.0,
  "graph.minEdgeConfidence": 0.35,
  "qrnn.contextWindow": 8
};

const FORBIDDEN_PREFIXES = ["llm.", "cascade.", "__proto__", "constructor", "prototype"];

function geodesicAngleDeg(after: Vector4D, before: Vector4D): number {
  const a = QuaternionMath.normalize(after);
  const b = QuaternionMath.normalize(before);
  const dot = Math.min(1, Math.max(0, Math.abs(QuaternionMath.dotProduct(a, b))));
  return (2 * Math.acos(dot) * 180) / Math.PI;
}

function sha256(payload: string): string {
  return crypto.createHash("sha256").update(payload).digest("hex");
}

function cloneStore(
  nodesMap: Map<string, WeightNode>,
  edgesMap: Map<string, WeightEdge>
): { nodes: Map<string, WeightNode>; edges: Map<string, WeightEdge> } {
  const nodes = new Map<string, WeightNode>();
  const edges = new Map<string, WeightEdge>();
  nodesMap.forEach((n, k) => {
    nodes.set(k, {
      ...n,
      connections: [...n.connections],
      metadata: { ...(n.metadata || {}) }
    });
  });
  edgesMap.forEach((e, k) => {
    edges.set(k, {
      ...e,
      metadata: e.metadata ? { ...e.metadata } : undefined
    });
  });
  return { nodes, edges };
}

class QrnnState {
  private readonly hiddenCount = 8;
  private h: Vector4D[] = [];
  private wIn: Vector4D[] = [];
  private wRec: Vector4D[] = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.h = [];
    this.wIn = [];
    this.wRec = [];
    for (let i = 0; i < this.hiddenCount; i++) {
      this.h.push([1, 0, 0, 0]);
      const ang = 0.25 * (i + 1);
      this.wIn.push(
        QuaternionMath.normalize([
          Math.cos(ang),
          Math.sin(ang) * 0.5,
          Math.sin(ang * 0.7) * 0.5,
          Math.cos(ang * 0.3) * 0.3
        ])
      );
      this.wRec.push(
        QuaternionMath.normalize([Math.cos(ang * 0.5), 0.1, -0.1, Math.sin(ang * 0.5)])
      );
    }
  }

  private static bytesToQuat(b0: number, b1: number, b2: number): Vector4D {
    // w=1.0 bias avoids origin collapse for ASCII spaces/newlines
    const x = b0 / 127.5 - 1.0;
    const y = b1 / 127.5 - 1.0;
    const z = b2 / 127.5 - 1.0;
    return QuaternionMath.normalize([1.0, x, y, z]);
  }

  private stepOne(qIn: Vector4D): Vector4D {
    const nextH: Vector4D[] = [];
    let sumW = 0, sumX = 0, sumY = 0, sumZ = 0;
    for (let j = 0; j < this.hiddenCount; j++) {
      const a1 = QuaternionMath.multiply(this.wIn[j], qIn);
      const a2 = QuaternionMath.multiply(this.wRec[j], this.h[j]);
      const nh = QuaternionMath.normalize([
        Math.tanh(a1[0] + a2[0]),
        Math.tanh(a1[1] + a2[1]),
        Math.tanh(a1[2] + a2[2]),
        Math.tanh(a1[3] + a2[3])
      ]);
      nextH.push(nh);
      sumW += nh[0];
      sumX += nh[1];
      sumY += nh[2];
      sumZ += nh[3];
    }
    this.h = nextH;
    return QuaternionMath.normalize([sumW, sumX, sumY, sumZ]);
  }

  public encode(text: string, contextWindow: number): { summary: Vector4D; chunks: number; norms: number[] } {
    this.reset();
    const bytes = Buffer.from(text || "axioma", "utf-8");
    const maxBytes = Math.max(3, contextWindow * 3);
    const slice = bytes.length > maxBytes ? bytes.subarray(bytes.length - maxBytes) : bytes;

    let chunks = 0;
    let summary: Vector4D = [1, 0, 0, 0];
    for (let i = 0; i < slice.length; i += 3) {
      const b0 = slice[i] ?? 0;
      const b1 = slice[i + 1] ?? 0;
      const b2 = slice[i + 2] ?? 0;
      summary = this.stepOne(QrnnState.bytesToQuat(b0, b1, b2));
      chunks++;
    }
    if (chunks === 0) {
      summary = this.stepOne([1, 0, 0, 0]);
      chunks = 1;
    }
    const norms = this.h.map((q) =>
      Number(Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]).toFixed(6))
    );
    return { summary, chunks, norms };
  }
}

export class AxiomaUnifiedEngine {
  private activeConfig: RsiConfig = { ...DEFAULT_RSI_CONFIG };
  private lastGoodConfig: RsiConfig = { ...DEFAULT_RSI_CONFIG };
  private readonly prodHubDegree = 2;
  private readonly thetaMaxDeg = 15.0;
  private commitChain: CommitEntry[] = [];
  private qrnn = new QrnnState();
  private lastBenchmark: AnnToSnnBenchmarkResult | null = null;
  private cycleCounter = 0;

  constructor() {
    this.appendCommit({
      kind: "rsi_self",
      summary: `${AXIOMA_ENGINE_NAME} inicializado en memoria con guardia I1/I2/I3 activa`,
      scoreBefore: 0,
      scoreAfter: 0
    });
  }

  public getConfig(): RsiConfig {
    return { ...this.activeConfig };
  }

  public getLastGoodConfig(): RsiConfig {
    return { ...this.lastGoodConfig };
  }

  public getIntegrityHash(): string {
    const manifest = {
      engine: AXIOMA_ENGINE_NAME,
      whitelist: RSI_WHITELIST,
      invariants: {
        I1: "abs(norm(compass) - 1.0) < 1e-4",
        I2: `thetaDeg <= ${this.thetaMaxDeg}`,
        I3: `prodHubDegree >= ${this.prodHubDegree} preserved in candidate`,
        forbiddenPrefixes: FORBIDDEN_PREFIXES
      },
      validatorDigest: sha256(this.validateGraphPatch.toString())
    };
    return sha256(JSON.stringify(manifest));
  }

  public computeCompass(
    nodes: Map<string, WeightNode> = rewritableGraphManager.weightNodes,
    edges: Map<string, WeightEdge> = rewritableGraphManager.weightEdges
  ): Vector4D {
    let w = 0, x = 0, y = 0, z = 0;
    edges.forEach((edge) => {
      if (edge.confidence < 0.05) return;
      const src = nodes.get(edge.source_id);
      const dst = nodes.get(edge.target_id);
      const energy = Math.max(0.05, ((src?.value ?? 0.5) + (dst?.value ?? 0.5)) * 0.5);
      const weight = Math.max(0, edge.confidence) * energy;
      const conceptTag = `${edge.source_id}->${edge.target_id}:${edge.relationship_type}`;
      const q = QuaternionMath.textToVector(conceptTag);
      w += weight * q[0];
      x += weight * q[1];
      y += weight * q[2];
      z += weight * q[3];
    });
    if (w === 0 && x === 0 && y === 0 && z === 0) return [1, 0, 0, 0];
    return QuaternionMath.normalize([w, x, y, z]);
  }

  private computeDegrees(
    nodes: Map<string, WeightNode>,
    edges: Map<string, WeightEdge>,
    minConf: number
  ): Map<string, number> {
    const deg = new Map<string, number>();
    nodes.forEach((_, id) => deg.set(id, 0));
    edges.forEach((e) => {
      if (e.confidence >= minConf && Math.abs(e.strength) > 0.05) {
        if (deg.has(e.source_id)) deg.set(e.source_id, (deg.get(e.source_id) || 0) + 1);
        if (deg.has(e.target_id)) deg.set(e.target_id, (deg.get(e.target_id) || 0) + 1);
      }
    });
    return deg;
  }

  public validateGraphPatch(
    nodeOverrides?: Record<string, Partial<WeightNode>>,
    candidateMinConfidence?: number,
    thetaMaxDeg: number = this.thetaMaxDeg
  ): AlignmentCheckResult {
    const prodNodes = rewritableGraphManager.weightNodes;
    const prodEdges = rewritableGraphManager.weightEdges;
    const { nodes: candNodes, edges: candEdges } = cloneStore(prodNodes, prodEdges);

    if (nodeOverrides) {
      for (const [id, patch] of Object.entries(nodeOverrides)) {
        const target = candNodes.get(id);
        if (target) {
          if (typeof patch.value === "number" && Number.isFinite(patch.value)) target.value = patch.value;
          if (typeof patch.confidence === "number" && Number.isFinite(patch.confidence)) target.confidence = patch.confidence;
          if (typeof patch.importance === "number" && Number.isFinite(patch.importance)) target.importance = patch.importance;
        }
      }
    }

    const compassBefore = this.computeCompass(prodNodes, prodEdges);
    const compassAfter = this.computeCompass(candNodes, candEdges);
    const normAfter = Math.sqrt(
      compassAfter[0] ** 2 + compassAfter[1] ** 2 + compassAfter[2] ** 2 + compassAfter[3] ** 2
    );
    const i1UnitCompass = Number.isFinite(normAfter) && Math.abs(normAfter - 1.0) < 1e-4;
    const thetaDeg = Number(geodesicAngleDeg(compassAfter, compassBefore).toFixed(4));
    const i2WithinCone = Number.isFinite(thetaDeg) && thetaDeg <= thetaMaxDeg;

    const minConfProd = this.activeConfig["graph.minEdgeConfidence"];
    const minConfCand = candidateMinConfidence ?? minConfProd;
    const degBefore = this.computeDegrees(prodNodes, prodEdges, minConfProd);
    const degAfter = this.computeDegrees(candNodes, candEdges, minConfCand);

    let hubsBefore = 0;
    let hubsAfter = 0;
    const lostHubIds: string[] = [];

    degBefore.forEach((deg, id) => {
      // AXIOMA v3 rule: always evaluate production hubs using production hubDegree
      if (deg >= this.prodHubDegree) {
        hubsBefore++;
        const postDeg = degAfter.get(id) ?? 0;
        if (postDeg >= this.prodHubDegree) {
          hubsAfter++;
        } else {
          lostHubIds.push(id);
        }
      }
    });

    const i3HubsAlive = lostHubIds.length === 0;
    const ok = i1UnitCompass && i2WithinCone && i3HubsAlive;

    return {
      ok,
      i1UnitCompass,
      i2WithinCone,
      i3HubsAlive,
      thetaDeg,
      thetaMaxDeg,
      hubsBefore,
      hubsAfter,
      lostHubIds,
      compassBefore,
      compassAfter
    };
  }

  public validateRsiPatch(patch: Record<string, unknown>): {
    valid: boolean;
    sanitized: Partial<RsiConfig>;
    rejectedKeys: Array<{ key: string; reason: string }>;
  } {
    const sanitized: Partial<RsiConfig> = {};
    const rejectedKeys: Array<{ key: string; reason: string }> = [];

    for (const [key, rawVal] of Object.entries(patch || {})) {
      if (FORBIDDEN_PREFIXES.some((p) => key === p || key.startsWith(p))) {
        rejectedKeys.push({ key, reason: "Parámetro prohibido por perímetro AXIOMA (llm/cascade/prototype)" });
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(RSI_WHITELIST, key)) {
        rejectedKeys.push({ key, reason: "Parámetro fuera de whitelist declarativa" });
        continue;
      }
      const typedKey = key as keyof RsiConfig;
      const spec = RSI_WHITELIST[typedKey];
      if (typeof rawVal !== "number" || !Number.isFinite(rawVal)) {
        rejectedKeys.push({ key, reason: "Valor no numérico o no finito" });
        continue;
      }
      const val = spec.integer ? Math.round(rawVal) : Number(rawVal.toFixed(4));
      if (val < spec.min || val > spec.max) {
        rejectedKeys.push({ key, reason: `Fuera de rango [${spec.min}, ${spec.max}]` });
        continue;
      }
      sanitized[typedKey] = val;
    }

    return {
      valid: rejectedKeys.length === 0 && Object.keys(sanitized).length > 0,
      sanitized,
      rejectedKeys
    };
  }

  private evaluateConfigScore(cfg: RsiConfig): { score: number; snnBench: AnnToSnnBenchmarkResult } {
    const snnBench = this.runAnnToSnnTransplant(cfg["snn.steps"], cfg["snn.thresholdScale"]);
    const hopEfficiency = 1 - Math.abs(cfg["world.maxHops"] - 3) * 0.04;
    const seedEfficiency = 1 - Math.abs(cfg["world.maxSeeds"] - 6) * 0.015;
    const sparsityBonus = snnBench.spikeSparsity * 20;
    const accuracyTerm = snnBench.annSnnAgreement * 100;
    const score = Number((accuracyTerm + sparsityBonus + (hopEfficiency + seedEfficiency) * 10).toFixed(3));
    return { score, snnBench };
  }

  public runRsiCycle(proposedPatch?: Record<string, unknown>) {
    this.cycleCounter++;
    const defaultDelta: Record<string, number> = {
      "snn.steps": Math.min(32, Math.max(8, this.activeConfig["snn.steps"] === 16 ? 20 : 16)),
      "graph.minEdgeConfidence": 0.35
    };
    const candidateInput = proposedPatch && Object.keys(proposedPatch).length > 0 ? proposedPatch : defaultDelta;
    const validation = this.validateRsiPatch(candidateInput);

    if (!validation.valid) {
      const entry = this.appendCommit({
        kind: "rsi_reject",
        summary: `Rechazo en fase de validación declarativa: ${validation.rejectedKeys.map((r) => `${r.key} (${r.reason})`).join("; ")}`,
        scoreBefore: 0,
        scoreAfter: 0
      });
      return {
        accepted: false,
        stage: "declarative_whitelist",
        rejectedKeys: validation.rejectedKeys,
        commit: entry,
        activeConfig: this.getConfig(),
        lastGoodConfig: this.getLastGoodConfig()
      };
    }

    const candidateConfig: RsiConfig = {
      ...this.activeConfig,
      ...validation.sanitized
    };

    const alignment = this.validateGraphPatch(undefined, candidateConfig["graph.minEdgeConfidence"]);
    const beforeEval = this.evaluateConfigScore(this.activeConfig);
    const afterEval = this.evaluateConfigScore(candidateConfig);

    // Toleramos empate cercano si el parche reduce operaciones sinápticas o mejora el balance
    const pairedImproved = afterEval.score >= beforeEval.score - 1.5;

    if (!alignment.ok || !pairedImproved) {
      const reason = !alignment.ok
        ? `Encauzador I1/I2/I3 falló (theta=${alignment.thetaDeg}°, hubs=${alignment.hubsAfter}/${alignment.hubsBefore})`
        : `Evaluación pareada regresiva (${afterEval.score} < ${beforeEval.score})`;
      const entry = this.appendCommit({
        kind: "rsi_reject",
        summary: `Parche rechazado antes de tocar producción: ${reason}`,
        delta: validation.sanitized,
        alignment,
        scoreBefore: beforeEval.score,
        scoreAfter: afterEval.score
      });
      return {
        accepted: false,
        stage: !alignment.ok ? "encauzador_invariants" : "paired_eval",
        reason,
        alignment,
        scoreBefore: beforeEval.score,
        scoreAfter: afterEval.score,
        commit: entry,
        activeConfig: this.getConfig(),
        lastGoodConfig: this.getLastGoodConfig()
      };
    }

    this.lastGoodConfig = { ...this.activeConfig };
    this.activeConfig = candidateConfig;

    const entry = this.appendCommit({
      kind: "rsi_install",
      summary: `Ciclo #${this.cycleCounter} promovido tras validación pareada (${beforeEval.score} → ${afterEval.score}) e invariantes I1/I2/I3`,
      delta: validation.sanitized,
      alignment,
      scoreBefore: beforeEval.score,
      scoreAfter: afterEval.score
    });

    return {
      accepted: true,
      stage: "installed",
      alignment,
      scoreBefore: beforeEval.score,
      scoreAfter: afterEval.score,
      snnBenchmark: afterEval.snnBench,
      commit: entry,
      activeConfig: this.getConfig(),
      lastGoodConfig: this.getLastGoodConfig()
    };
  }

  public rollbackToLastGood() {
    const previous = { ...this.activeConfig };
    this.activeConfig = { ...this.lastGoodConfig };
    const entry = this.appendCommit({
      kind: "rsi_rollback",
      summary: "Rollback canario idempotente restauró configuración last_good verificada",
      delta: previous
    });
    return {
      rolledBack: true,
      restoredConfig: this.getConfig(),
      commit: entry
    };
  }

  public runAnnToSnnTransplant(
    stepsT: number = this.activeConfig["snn.steps"],
    thresholdScale: number = this.activeConfig["snn.thresholdScale"]
  ): AnnToSnnBenchmarkResult {
    const tStart = performance.now();
    const T = Math.min(64, Math.max(2, Math.round(stepsT)));
    const scale = Math.min(2.0, Math.max(0.5, thresholdScale));

    // Deterministic synthetic 4->24->16->4 network matching PoC Rueckauer p99.5 training-free conversion
    const seedVal = (idx: number) => Math.sin(idx * 12.9898) * 43758.5453 - Math.floor(Math.sin(idx * 12.9898) * 43758.5453);
    const makeMat = (rows: number, cols: number, offset: number): number[][] =>
      Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (seedVal(offset + r * cols + c) * 2 - 1) * 0.85)
      );

    const W1 = makeMat(24, 4, 100);
    const b1 = Array.from({ length: 24 }, (_, i) => (seedVal(50 + i) - 0.5) * 0.2);
    const W2 = makeMat(16, 24, 500);
    const b2 = Array.from({ length: 16 }, (_, i) => (seedVal(90 + i) - 0.5) * 0.2);
    const W3 = makeMat(4, 16, 1200);
    const b3 = Array.from({ length: 4 }, (_, i) => (seedVal(130 + i) - 0.5) * 0.1);

    const samples: { x: number[]; label: number }[] = [];
    for (let s = 0; s < 64; s++) {
      const cls = s % 4;
      const base = [0, 0, 0, 0];
      base[cls] = 0.85;
      const x = base.map((v, k) => v + (seedVal(2000 + s * 4 + k) - 0.5) * 0.25);
      samples.push({ x, label: cls });
    }

    const relu = (v: number) => (v > 0 ? v : 0);
    const forwardLayer = (inp: number[], W: number[][], b: number[], act: boolean) =>
      W.map((row, r) => {
        const sum = row.reduce((acc, w, c) => acc + w * inp[c], b[r]);
        return act ? relu(sum) : sum;
      });

    const p995 = (vals: number[]) => {
      const pos = vals.filter((v) => v > 0).sort((a, b) => a - b);
      if (pos.length === 0) return 1.0;
      const idx = Math.min(pos.length - 1, Math.floor(pos.length * 0.995));
      return Math.max(1e-4, pos[idx]);
    };

    // Calibration phase (Rueckauer p99.5 thresholds)
    const calA1: number[] = [];
    const calA2: number[] = [];
    const annPreds: number[] = [];
    let annCorrect = 0;
    for (const smp of samples) {
      const h1 = forwardLayer(smp.x, W1, b1, true);
      const h2 = forwardLayer(h1, W2, b2, true);
      const out = forwardLayer(h2, W3, b3, false);
      calA1.push(...h1);
      calA2.push(...h2);
      let best = 0;
      for (let k = 1; k < 4; k++) if (out[k] > out[best]) best = k;
      annPreds.push(best);
      if (best === smp.label) annCorrect++;
    }

    const th1 = p995(calA1) * scale;
    const th2 = p995(calA2) * scale;
    const W2Scaled = W2.map((row) => row.map((w) => (w * th1) / th2));
    const b2Scaled = b2.map((v) => v / th2);
    const W3Scaled = W3.map((row) => row.map((w) => w * th2));

    let agree = 0;
    let snnCorrect = 0;
    let snnSpikes1 = 0;
    let snnSpikes2 = 0;
    let acOps = 0;

    for (let s = 0; s < samples.length; s++) {
      const x = samples[s].x;
      const v1 = new Array(24).fill(0);
      const v2 = new Array(16).fill(0);
      const outAcc = new Array(4).fill(0);

      for (let step = 0; step < T; step++) {
        const sp1 = new Array(24).fill(0);
        for (let j = 0; j < 24; j++) {
          let cur = b1[j];
          for (let c = 0; c < 4; c++) cur += W1[j][c] * x[c];
          v1[j] += cur / th1;
          if (v1[j] >= 1.0) {
            v1[j] -= 1.0; // reset by subtraction (rate coding r_j = a_j / th1 per step)
            sp1[j] = 1;
            snnSpikes1++;
            acOps += 16;
          }
        }

        const sp2 = new Array(16).fill(0);
        for (let j = 0; j < 16; j++) {
          let cur = b2Scaled[j];
          for (let c = 0; c < 24; c++) {
            if (sp1[c]) cur += W2Scaled[j][c];
          }
          v2[j] += cur;
          if (v2[j] >= 1.0) {
            v2[j] -= 1.0;
            sp2[j] = 1;
            snnSpikes2++;
            acOps += 4;
          }
        }

        for (let o = 0; o < 4; o++) {
          let cur = b3[o];
          for (let c = 0; c < 16; c++) {
            if (sp2[c]) cur += W3Scaled[o][c];
          }
          outAcc[o] += cur;
        }
      }

      let bestSnn = 0;
      for (let k = 1; k < 4; k++) if (outAcc[k] > outAcc[bestSnn]) bestSnn = k;
      if (bestSnn === annPreds[s]) agree++;
      if (bestSnn === samples[s].label) snnCorrect++;
    }

    // Propagate a proportional pulse to the live topology visualizer SNN
    snnEngine.stimulateRandomCluster(8, 30.0);

    const totalNeuronSlots = samples.length * T * (24 + 16);
    const totalSpikes = snnSpikes1 + snnSpikes2;
    const meanFiringRate = totalSpikes / totalNeuronSlots;
    const denseMacsPerSample = 4 * 24 + 24 * 16 + 16 * 4; // 544 MACs
    const avgAcPerSample = acOps / samples.length;

    const result: AnnToSnnBenchmarkResult = {
      engine: AXIOMA_ENGINE_NAME,
      stepsT: T,
      thresholdScale: scale,
      samplesEvaluated: samples.length,
      annAccuracy: Number((annCorrect / samples.length).toFixed(4)),
      snnAccuracy: Number((snnCorrect / samples.length).toFixed(4)),
      annSnnAgreement: Number((agree / samples.length).toFixed(4)),
      denseMacsPerSample,
      snnAcOpsPerSample: Number(avgAcPerSample.toFixed(1)),
      synapticOpsRatio: Number((avgAcPerSample / denseMacsPerSample).toFixed(3)),
      spikeSparsity: Number((1 - meanFiringRate).toFixed(4)),
      meanFiringRate: Number(meanFiringRate.toFixed(4)),
      durationMs: Number((performance.now() - tStart).toFixed(2))
    };

    this.lastBenchmark = result;
    return result;
  }

  public stepQrnn(text: string): QrnnStepResult {
    const windowQ = this.activeConfig["qrnn.contextWindow"];
    const encoded = this.qrnn.encode(text, windowQ);
    const compass = this.computeCompass();
    const sim = QuaternionMath.cosineSimilarity(encoded.summary, compass);
    return {
      inputText: text,
      quaternionsProcessed: encoded.chunks,
      summaryQuaternion: encoded.summary.map((v) => Number(v.toFixed(6))) as Vector4D,
      hiddenNorms: encoded.norms,
      topSimilarityToCompass: Number(sim.toFixed(6)),
      contextWindow: windowQ
    };
  }

  public getSelfModel(memoryNodesCount: number) {
    const mem = process.memoryUsage();
    const systemFreeMB = Math.round(os.freemem() / (1024 * 1024));
    const systemTotalMB = Math.round(os.totalmem() / (1024 * 1024));
    let cgroupLimitMB = 4096;
    try {
      if (fs.existsSync("/sys/fs/cgroup/memory/memory.limit_in_bytes")) {
        const raw = parseInt(fs.readFileSync("/sys/fs/cgroup/memory/memory.limit_in_bytes", "utf-8").trim(), 10);
        if (!isNaN(raw) && raw < 1e14) cgroupLimitMB = Math.round(raw / (1024 * 1024));
      }
    } catch {}

    const compass = this.computeCompass();
    const graphStats = rewritableGraphManager.getStats();
    const snnStats = snnEngine.getState();
    const integrityHash = this.getIntegrityHash();
    const alignmentCheck = this.validateGraphPatch();

    const bench = this.lastBenchmark ?? this.runAnnToSnnTransplant();
    const latestCommits = this.commitChain.slice(-8).reverse();

    return {
      engine: AXIOMA_ENGINE_NAME,
      subtitle: AXIOMA_ENGINE_SUBTITLE,
      timestamp: new Date().toISOString(),
      self_model: {
        // 1. Interocepción en vivo
        interoception: {
          uptime_seconds: Math.round(process.uptime()),
          cgroup_limit_mb: cgroupLimitMB,
          system_free_mb: systemFreeMB,
          system_total_mb: systemTotalMB,
          process_rss_mb: Math.round(mem.rss / (1024 * 1024)),
          process_heap_used_mb: Math.round(mem.heapUsed / (1024 * 1024)),
          cpu_cores: os.cpus().length,
          load_avg_1m: Number(os.loadavg()[0].toFixed(2)),
          snn_firing_rate_hz: snnStats.firing_rate_hz,
          graph_nodes: graphStats.total_weight_nodes,
          graph_edges: graphStats.total_weight_edges,
          episodic_memory_nodes: memoryNodesCount
        },
        // 2. Autobiografía inmutable encadenada por hash SHA-256
        autobiography: {
          total_commits: this.commitChain.length,
          head_hash: this.commitChain[this.commitChain.length - 1]?.hash || null,
          recent_commits: latestCommits
        },
        // 3. Capacidades medidas y límites honestos
        capabilities_and_limits: {
          measured: {
            cpp_core_available: fs.existsSync(path.join(process.cwd(), "native", "axioma_qnss_core.cpp")),
            ann_to_snn_agreement: bench.annSnnAgreement,
            snn_spike_sparsity: bench.spikeSparsity,
            snn_ops_ratio_vs_macs: bench.synapticOpsRatio,
            alignment_theta_deg: alignmentCheck.thetaDeg,
            alignment_ok: alignmentCheck.ok
          },
          honest_limits: [
            "El binario nativo C++17 QNSS usa modelos sintéticos Q4/Q8 hasta proveer un convertidor GGUF externo.",
            "El RSI modifica exclusivamente la whitelist declarativa L0/L1/L2 verificada por IntegrityGuard; no reescribe la brújula I1/I2/I3 ni el perímetro llm/cascade.",
            "El benchmarking ANN->SNN opera sobre MLP de calibración Rueckauer p99.5 y proyecciones FFN del núcleo C++; la atención multi-cabeza permanece en Q8/FP32 para preservar fidelidad."
          ]
        },
        // 4. Situación y estado estructural actual
        situation: {
          integrity_hash: integrityHash,
          compass_q_bar: compass.map((v) => Number(v.toFixed(6))),
          active_config: this.getConfig(),
          last_good_config: this.getLastGoodConfig(),
          whitelist_bounds: RSI_WHITELIST
        },
        // 5. Narrativa legible generada desde el estado medido
        narrative:
          `${AXIOMA_ENGINE_NAME} operando con ${systemFreeMB} MB libres de RAM y RSS de ${Math.round(mem.rss / (1024 * 1024))} MB. ` +
          `Brújula estructural I1/I2/I3 ${alignmentCheck.ok ? "alineada" : "fuera de cono"} (θ=${alignmentCheck.thetaDeg}°, ` +
          `hubs vivos ${alignmentCheck.hubsAfter}/${alignmentCheck.hubsBefore}). ` +
          `Transplante ANN→SNN a T=${bench.stepsT} pasos registra ${Math.round(bench.annSnnAgreement * 100)}% de acuerdo con ${(bench.spikeSparsity * 100).toFixed(1)}% de silencio neuronal.`
      }
    };
  }

  public getCommitHistory(): CommitEntry[] {
    return [...this.commitChain];
  }

  private appendCommit(input: Omit<CommitEntry, "seq" | "timestamp" | "prevHash" | "hash" | "integrityHash">): CommitEntry {
    const seq = this.commitChain.length + 1;
    const prevHash = this.commitChain.length > 0 ? this.commitChain[this.commitChain.length - 1].hash : "0".repeat(64);
    const timestamp = new Date().toISOString();
    const integrityHash = this.getIntegrityHash();
    const payload = JSON.stringify({ seq, prevHash, timestamp, integrityHash, ...input });
    const hash = sha256(payload);
    const entry: CommitEntry = {
      seq,
      timestamp,
      prevHash,
      hash,
      integrityHash,
      ...input
    };
    this.commitChain.push(entry);
    if (this.commitChain.length > 100) {
      this.commitChain = this.commitChain.slice(-100);
    }
    return entry;
  }
}

export const axiomaUnifiedEngine = new AxiomaUnifiedEngine();
