/**
 * MOTOR DE CUATERNIONES V2 (QRNN con Producto de Hamilton + BPTT Analítico + Adam)
 *
 * Implementación pura en TypeScript (sin dependencias del DOM) diseñada para ejecutarse
 * tanto dentro de Web Workers dedicados en el navegador como en fallbacks asíncronos.
 *
 * Incluye correcciones matemáticas críticas sobre el prototipo lineal:
 * 1. Codec UTF-8 <-> Cuaternión invertible de 3 bytes por cuaternión (w > 0 positivo).
 * 2. Ventanas deslizantes contiguas temporales (sin romper la causalidad secuencial en BPTT).
 * 3. Warm-up autoregresivo exacto (estados h0..h_{n-2} antes de predecir desde q_{n-1}).
 * 4. Gradiente estabilizado (gradient clipping por componente) y jacobiano de normalización L2.
 */

export type Quaternion4 = [number, number, number, number];

export interface QrnnHyperParams {
  hiddenQ: number;
  ctx: number;
  lr: number;
  epochs: number;
  batchSize: number;
  gradClip: number;
}

export const DEFAULT_QRNN_PARAMS: QrnnHyperParams = {
  hiddenQ: 16,
  ctx: 6,
  lr: 0.004,
  epochs: 3,
  batchSize: 32,
  gradClip: 1.0,
};

export interface QLinearSerialized {
  inQ: number;
  outQ: number;
  W: Quaternion4[][];
  b: Quaternion4[];
  mW: number[][][];
  vW: number[][][];
  mb: number[][];
  vb: number[][];
  t: number;
}

export interface QrnnSerializedState {
  version: string;
  params: QrnnHyperParams;
  W_in: QLinearSerialized;
  W_rec: QLinearSerialized;
  W_out: QLinearSerialized;
  epochsTrained: number;
  totalSteps: number;
  lastLoss: number | null;
  lossHistory: number[];
  trainedAt: number;
}

export interface QrnnTrainProgress {
  epoch: number;
  totalEpochs: number;
  step: number;
  totalStepsInEpoch: number;
  loss: number;
  avgEpochLoss: number;
  elapsedMs: number;
}

export interface QrnnTrainResult {
  epochsTrained: number;
  totalSteps: number;
  initialLoss: number;
  finalLoss: number;
  lossHistory: number[];
  windowsCount: number;
  elapsedMs: number;
  aborted: boolean;
}

export interface QrnnGenerateResult {
  text: string;
  rawDecodedText: string;
  generatedQuaternions: Quaternion4[];
  latentState: Quaternion4;
  seedQuaternionsCount: number;
  latencyMs: number;
}

// ============================================================================
// MATEMÁTICA DE CUATERNIONES Y ÁLGEBRA DE HAMILTON
// ============================================================================

export function qMult(a: Quaternion4, b: Quaternion4): Quaternion4 {
  const [aw, ax, ay, az] = a;
  const [bw, bx, by, bz] = b;
  return [
    aw * bw - ax * bx - ay * by - az * bz,
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
  ];
}

export function qAdd(a: Quaternion4, b: Quaternion4): Quaternion4 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]];
}

export function qSub(a: Quaternion4, b: Quaternion4): Quaternion4 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2], a[3] - b[3]];
}

export function qConj(a: Quaternion4): Quaternion4 {
  return [a[0], -a[1], -a[2], -a[3]];
}

export function qNorm(q: Quaternion4): number {
  return Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) + 1e-8;
}

export function qNormalize(q: Quaternion4): Quaternion4 {
  const n = qNorm(q);
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

export function qTanh(q: Quaternion4): Quaternion4 {
  return [Math.tanh(q[0]), Math.tanh(q[1]), Math.tanh(q[2]), Math.tanh(q[3])];
}

export function qTanhDeriv(qOut: Quaternion4): Quaternion4 {
  return [
    1.0 - qOut[0] * qOut[0],
    1.0 - qOut[1] * qOut[1],
    1.0 - qOut[2] * qOut[2],
    1.0 - qOut[3] * qOut[3],
  ];
}

export function qHadamard(a: Quaternion4, b: Quaternion4): Quaternion4 {
  return [a[0] * b[0], a[1] * b[1], a[2] * b[2], a[3] * b[3]];
}

export function clampVal(v: number, limit: number): number {
  if (!Number.isFinite(v)) return 0;
  if (v > limit) return limit;
  if (v < -limit) return -limit;
  return v;
}

export function qClamp(q: Quaternion4, limit: number): Quaternion4 {
  return [
    clampVal(q[0], limit),
    clampVal(q[1], limit),
    clampVal(q[2], limit),
    clampVal(q[3], limit),
  ];
}

type Mat4 = [Quaternion4, Quaternion4, Quaternion4, Quaternion4];

/** Matriz 4x4 de multiplicación por la izquierda: L(a) * b = a * b */
export function matLeft(a: Quaternion4): Mat4 {
  const [w, x, y, z] = a;
  return [
    [w, -x, -y, -z],
    [x, w, -z, y],
    [y, z, w, -x],
    [z, -y, x, w],
  ];
}

/** Matriz 4x4 de multiplicación por la derecha: R(b) * a = a * b */
export function matRight(b: Quaternion4): Mat4 {
  const [w, x, y, z] = b;
  return [
    [w, -x, -y, -z],
    [x, w, z, -y],
    [y, -z, w, x],
    [z, y, -x, w],
  ];
}

/** M^T * v */
export function matTransposeVecMul(M: Mat4, v: Quaternion4): Quaternion4 {
  return [
    M[0][0] * v[0] + M[1][0] * v[1] + M[2][0] * v[2] + M[3][0] * v[3],
    M[0][1] * v[0] + M[1][1] * v[1] + M[2][1] * v[2] + M[3][1] * v[3],
    M[0][2] * v[0] + M[1][2] * v[1] + M[2][2] * v[2] + M[3][2] * v[3],
    M[0][3] * v[0] + M[1][3] * v[1] + M[2][3] * v[2] + M[3][3] * v[3],
  ];
}

function boxMullerGauss(mean = 0, std = 1): number {
  let u1 = 0;
  let u2 = 0;
  while (u1 === 0) u1 = Math.random();
  while (u2 === 0) u2 = Math.random();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + std * z0;
}

// ============================================================================
// CODEC INVERTIBLE TEXTO UTF-8 <-> CUATERNIONES UNITARIOS (3 BYTES / Q)
// ============================================================================

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder("utf-8", { fatal: false });

/**
 * Codifica texto UTF-8 empaquetando 3 bytes por cuaternión con ancla w = 1.0 antes de normalizar.
 * Garantiza invertibilidad exacta: al decodificar se desescala por (1 / q[0]).
 */
export function textToQuaternions(texto: string): Quaternion4[] {
  const bytes = utf8Encoder.encode(texto || " ");
  const qs: Quaternion4[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1] ?? 0;
    const b2 = bytes[i + 2] ?? 0;
    const q: Quaternion4 = [
      1.0,
      b0 / 127.5 - 1.0,
      b1 / 127.5 - 1.0,
      b2 / 127.5 - 1.0,
    ];
    qs.push(qNormalize(q));
  }
  if (qs.length === 0) {
    qs.push(qNormalize([1.0, 32 / 127.5 - 1.0, -1.0, -1.0]));
  }
  return qs;
}

/**
 * Decodifica una secuencia de cuaterniones unitarios hacia texto UTF-8.
 * Recupera la escala original dividiendo las componentes imaginarias por q[0].
 */
export function quaternionsToText(qs: Quaternion4[]): string {
  if (!qs || qs.length === 0) return "";
  const rawBytes: number[] = [];
  for (let i = 0; i < qs.length; i++) {
    const q = qs[i];
    // Forzamos signo positivo del ancla w para recuperar la orientación canónica del bloque
    const wSign = q[0] >= 0 ? 1 : -1;
    const w = Math.max(Math.abs(q[0]), 0.2);
    const invW = wSign / w;
    for (let c = 1; c < 4; c++) {
      const scaled = q[c] * invW;
      const clampedScaled = Math.max(-1.0, Math.min(1.0, scaled));
      const byteVal = Math.round((clampedScaled + 1.0) * 127.5);
      const clampedByte = Math.max(0, Math.min(255, byteVal));
      if (clampedByte !== 0) {
        rawBytes.push(clampedByte);
      }
    }
  }
  if (rawBytes.length === 0) return "";
  return utf8Decoder.decode(new Uint8Array(rawBytes));
}

// ============================================================================
// CAPA LINEAL CUATERNIÓNICA (QLinear + Backward + Adam)
// ============================================================================

export class QLinear {
  public readonly inQ: number;
  public readonly outQ: number;
  public W: Quaternion4[][];
  public b: Quaternion4[];
  public mW: number[][][];
  public vW: number[][][];
  public mb: number[][];
  public vb: number[][];
  public t: number;

  constructor(inQ: number, outQ: number, serialized?: QLinearSerialized) {
    this.inQ = inQ;
    this.outQ = outQ;

    if (serialized) {
      this.W = serialized.W.map((row) => row.map((q) => [...q] as Quaternion4));
      this.b = serialized.b.map((q) => [...q] as Quaternion4);
      this.mW = serialized.mW.map((row) => row.map((q) => [...q]));
      this.vW = serialized.vW.map((row) => row.map((q) => [...q]));
      this.mb = serialized.mb.map((q) => [...q]);
      this.vb = serialized.vb.map((q) => [...q]);
      this.t = serialized.t;
      return;
    }

    const scale = Math.sqrt(1.0 / (inQ * 2));
    this.W = Array.from({ length: outQ }, () =>
      Array.from({ length: inQ }, () => [
        boxMullerGauss(0, scale),
        boxMullerGauss(0, scale),
        boxMullerGauss(0, scale),
        boxMullerGauss(0, scale),
      ])
    );
    this.b = Array.from({ length: outQ }, () => [0, 0, 0, 0]);

    this.mW = Array.from({ length: outQ }, () =>
      Array.from({ length: inQ }, () => [0, 0, 0, 0])
    );
    this.vW = Array.from({ length: outQ }, () =>
      Array.from({ length: inQ }, () => [0, 0, 0, 0])
    );
    this.mb = Array.from({ length: outQ }, () => [0, 0, 0, 0]);
    this.vb = Array.from({ length: outQ }, () => [0, 0, 0, 0]);
    this.t = 0;
  }

  public getParamCount(): number {
    return (this.outQ * this.inQ + this.outQ) * 4;
  }

  public forward(x: Quaternion4[]): Quaternion4[] {
    const out: Quaternion4[] = new Array(this.outQ);
    for (let j = 0; j < this.outQ; j++) {
      let w = this.b[j][0];
      let xC = this.b[j][1];
      let yC = this.b[j][2];
      let zC = this.b[j][3];
      const wRow = this.W[j];
      for (let i = 0; i < this.inQ; i++) {
        const [aw, ax, ay, az] = wRow[i];
        const [bw, bx, by, bz] = x[i];
        w += aw * bw - ax * bx - ay * by - az * bz;
        xC += aw * bx + ax * bw + ay * bz - az * by;
        yC += aw * by - ax * bz + ay * bw + az * bx;
        zC += aw * bz + ax * by - ay * bx + az * bw;
      }
      out[j] = [w, xC, yC, zC];
    }
    return out;
  }

  public backwardWithInput(
    x: Quaternion4[],
    gradOut: Quaternion4[]
  ): {
    gradX: Quaternion4[];
    gradW: Quaternion4[][];
    gradB: Quaternion4[];
  } {
    const gradW: Quaternion4[][] = Array.from({ length: this.outQ }, () =>
      Array.from({ length: this.inQ }, () => [0, 0, 0, 0] as Quaternion4)
    );
    const gradB: Quaternion4[] = gradOut.map((g) => [...g] as Quaternion4);
    const gradX: Quaternion4[] = Array.from(
      { length: this.inQ },
      () => [0, 0, 0, 0] as Quaternion4
    );

    for (let j = 0; j < this.outQ; j++) {
      const g = gradOut[j];
      const wRow = this.W[j];
      for (let i = 0; i < this.inQ; i++) {
        gradW[j][i] = matTransposeVecMul(matRight(x[i]), g);
        const gx = matTransposeVecMul(matLeft(wRow[i]), g);
        gradX[i][0] += gx[0];
        gradX[i][1] += gx[1];
        gradX[i][2] += gx[2];
        gradX[i][3] += gx[3];
      }
    }

    return { gradX, gradW, gradB };
  }

  public zeroGrads(): { gradW: Quaternion4[][]; gradB: Quaternion4[] } {
    return {
      gradW: Array.from({ length: this.outQ }, () =>
        Array.from({ length: this.inQ }, () => [0, 0, 0, 0] as Quaternion4)
      ),
      gradB: Array.from({ length: this.outQ }, () => [0, 0, 0, 0] as Quaternion4),
    };
  }

  public stepAdam(
    gradW: Quaternion4[][],
    gradB: Quaternion4[],
    lr: number,
    gradClip = 1.0
  ): void {
    this.t += 1;
    const b1 = 0.9;
    const b2 = 0.999;
    const eps = 1e-8;
    const inv1mB1 = 1.0 / (1.0 - Math.pow(b1, this.t));
    const inv1mB2 = 1.0 / (1.0 - Math.pow(b2, this.t));

    for (let j = 0; j < this.outQ; j++) {
      for (let c = 0; c < 4; c++) {
        const gb = clampVal(gradB[j][c], gradClip);
        this.mb[j][c] = b1 * this.mb[j][c] + (1.0 - b1) * gb;
        this.vb[j][c] = b2 * this.vb[j][c] + (1.0 - b2) * (gb * gb);
        const mh = this.mb[j][c] * inv1mB1;
        const vh = this.vb[j][c] * inv1mB2;
        this.b[j][c] -= (lr * mh) / (Math.sqrt(vh) + eps);
      }

      for (let i = 0; i < this.inQ; i++) {
        for (let c = 0; c < 4; c++) {
          const gw = clampVal(gradW[j][i][c], gradClip);
          this.mW[j][i][c] = b1 * this.mW[j][i][c] + (1.0 - b1) * gw;
          this.vW[j][i][c] = b2 * this.vW[j][i][c] + (1.0 - b2) * (gw * gw);
          const mh = this.mW[j][i][c] * inv1mB1;
          const vh = this.vW[j][i][c] * inv1mB2;
          this.W[j][i][c] -= (lr * mh) / (Math.sqrt(vh) + eps);
        }
      }
    }
  }

  public serialize(): QLinearSerialized {
    return {
      inQ: this.inQ,
      outQ: this.outQ,
      W: this.W.map((row) => row.map((q) => [...q] as Quaternion4)),
      b: this.b.map((q) => [...q] as Quaternion4),
      mW: this.mW.map((row) => row.map((q) => [...q])),
      vW: this.vW.map((row) => row.map((q) => [...q])),
      mb: this.mb.map((q) => [...q]),
      vb: this.vb.map((q) => [...q]),
      t: this.t,
    };
  }
}

// ============================================================================
// MODELO QRNN V2 (Red Neuronal Recurrente Cuaterniónica)
// ============================================================================

export class QuaternionRnnModel {
  public params: QrnnHyperParams;
  public W_in: QLinear;
  public W_rec: QLinear;
  public W_out: QLinear;
  public epochsTrained = 0;
  public totalSteps = 0;
  public lastLoss: number | null = null;
  public lossHistory: number[] = [];

  constructor(params: Partial<QrnnHyperParams> = {}, serialized?: QrnnSerializedState) {
    if (serialized) {
      this.params = { ...DEFAULT_QRNN_PARAMS, ...serialized.params };
      this.W_in = new QLinear(1, this.params.hiddenQ, serialized.W_in);
      this.W_rec = new QLinear(this.params.hiddenQ, this.params.hiddenQ, serialized.W_rec);
      this.W_out = new QLinear(this.params.hiddenQ, 1, serialized.W_out);
      this.epochsTrained = serialized.epochsTrained;
      this.totalSteps = serialized.totalSteps;
      this.lastLoss = serialized.lastLoss;
      this.lossHistory = [...serialized.lossHistory];
      return;
    }

    this.params = { ...DEFAULT_QRNN_PARAMS, ...params };
    this.W_in = new QLinear(1, this.params.hiddenQ);
    this.W_rec = new QLinear(this.params.hiddenQ, this.params.hiddenQ);
    this.W_out = new QLinear(this.params.hiddenQ, 1);
  }

  public getTotalParams(): number {
    return (
      this.W_in.getParamCount() +
      this.W_rec.getParamCount() +
      this.W_out.getParamCount()
    );
  }

  public zeroHidden(): Quaternion4[] {
    return Array.from(
      { length: this.params.hiddenQ },
      () => [0, 0, 0, 0] as Quaternion4
    );
  }

  public stepForward(
    x: Quaternion4,
    hPrev: Quaternion4[]
  ): { h: Quaternion4[]; yRaw: Quaternion4; yNorm: Quaternion4 } {
    const aIn = this.W_in.forward([x]);
    const aRec = this.W_rec.forward(hPrev);
    const h: Quaternion4[] = new Array(this.params.hiddenQ);
    for (let j = 0; j < this.params.hiddenQ; j++) {
      h[j] = qTanh(qAdd(aIn[j], aRec[j]));
    }
    const yRaw = this.W_out.forward(h)[0];
    const yNorm = qNormalize(yRaw);
    return { h, yRaw, yNorm };
  }

  /**
   * Forward sobre una secuencia de cuaterniones almacenando la traza temporal para BPTT exacto.
   */
  public forwardSequence(seq: Quaternion4[]): {
    prediction: Quaternion4;
    rawOutput: Quaternion4;
    inputs: Quaternion4[];
    hPrevs: Quaternion4[][];
    hPosts: Quaternion4[][];
  } {
    let h = this.zeroHidden();
    const hPrevs: Quaternion4[][] = [];
    const hPosts: Quaternion4[][] = [];
    let lastRaw: Quaternion4 = [1, 0, 0, 0];

    for (let t = 0; t < seq.length; t++) {
      hPrevs.push(h);
      const aIn = this.W_in.forward([seq[t]]);
      const aRec = this.W_rec.forward(h);
      const hNext: Quaternion4[] = new Array(this.params.hiddenQ);
      for (let j = 0; j < this.params.hiddenQ; j++) {
        hNext[j] = qTanh(qAdd(aIn[j], aRec[j]));
      }
      h = hNext;
      hPosts.push(hNext);
    }

    lastRaw = this.W_out.forward(h)[0];
    return {
      prediction: qNormalize(lastRaw),
      rawOutput: lastRaw,
      inputs: seq,
      hPrevs,
      hPosts,
    };
  }

  /**
   * Calcula el gradiente BPTT de una ventana temporal [seq -> target] y retorna la pérdida MSE.
   */
  public computeSequenceGradients(
    seq: Quaternion4[],
    target: Quaternion4
  ): {
    loss: number;
    accIn: { gradW: Quaternion4[][]; gradB: Quaternion4[] };
    accRec: { gradW: Quaternion4[][]; gradB: Quaternion4[] };
    accOut: { gradW: Quaternion4[][]; gradB: Quaternion4[] };
  } {
    const trace = this.forwardSequence(seq);
    const pred = trace.prediction;
    const diff = qSub(pred, target);
    const loss =
      0.5 *
      (diff[0] * diff[0] +
        diff[1] * diff[1] +
        diff[2] * diff[2] +
        diff[3] * diff[3]);

    // Jacobiano exacto de la normalización L2: d(yNorm)/d(yRaw) = (I - yNorm*yNorm^T) / norm(yRaw)
    const rawNorm = qNorm(trace.rawOutput);
    const dot =
      pred[0] * diff[0] +
      pred[1] * diff[1] +
      pred[2] * diff[2] +
      pred[3] * diff[3];
    const gradRaw: Quaternion4 = [
      (diff[0] - pred[0] * dot) / rawNorm,
      (diff[1] - pred[1] * dot) / rawNorm,
      (diff[2] - pred[2] * dot) / rawNorm,
      (diff[3] - pred[3] * dot) / rawNorm,
    ];

    const lastH = trace.hPosts[trace.hPosts.length - 1];
    const outBack = this.W_out.backwardWithInput(lastH, [gradRaw]);

    const accIn = this.W_in.zeroGrads();
    const accRec = this.W_rec.zeroGrads();
    const accOut = { gradW: outBack.gradW, gradB: outBack.gradB };

    let gradH = outBack.gradX;
    for (let t = seq.length - 1; t >= 0; t--) {
      const hPost = trace.hPosts[t];
      const hPrev = trace.hPrevs[t];

      const gradPreAct: Quaternion4[] = new Array(this.params.hiddenQ);
      for (let j = 0; j < this.params.hiddenQ; j++) {
        gradPreAct[j] = qClamp(
          qHadamard(gradH[j], qTanhDeriv(hPost[j])),
          this.params.gradClip
        );
      }

      const inBack = this.W_in.backwardWithInput([seq[t]], gradPreAct);
      const recBack = this.W_rec.backwardWithInput(hPrev, gradPreAct);

      // Acumular gradientes temporales en W_in y W_rec
      for (let j = 0; j < this.params.hiddenQ; j++) {
        for (let c = 0; c < 4; c++) {
          accIn.gradB[j][c] += inBack.gradB[j][c];
          accRec.gradB[j][c] += recBack.gradB[j][c];
          accIn.gradW[j][0][c] += inBack.gradW[j][0][c];
        }
        for (let i = 0; i < this.params.hiddenQ; i++) {
          for (let c = 0; c < 4; c++) {
            accRec.gradW[j][i][c] += recBack.gradW[j][i][c];
          }
        }
      }

      gradH = recBack.gradX;
    }

    return { loss, accIn, accRec, accOut };
  }

  /**
   * Construye ventanas causales ordenadas a partir de secuencias explícitas de cuaterniones.
   */
  public static buildWindowsFromQuaternionSequences(
    sequences: Quaternion4[][],
    ctx: number,
    maxWindows = 600
  ): Array<{ seq: Quaternion4[]; target: Quaternion4 }> {
    const windows: Array<{ seq: Quaternion4[]; target: Quaternion4 }> = [];
    for (const rawSeq of sequences) {
      if (!rawSeq || rawSeq.length === 0) continue;
      const qs = rawSeq.map((q) => qNormalize(q));
      if (qs.length <= ctx) {
        const padded = [...qs];
        while (padded.length <= ctx) {
          padded.unshift(qNormalize([1.0, 32 / 127.5 - 1.0, -1.0, -1.0]));
        }
        windows.push({
          seq: padded.slice(0, ctx),
          target: padded[ctx],
        });
      } else {
        for (let i = 0; i < qs.length - ctx; i++) {
          windows.push({
            seq: qs.slice(i, i + ctx),
            target: qs[i + ctx],
          });
          if (windows.length >= maxWindows) break;
        }
      }
      if (windows.length >= maxWindows) break;
    }
    return windows;
  }

  /**
   * Construye ventanas causales ordenadas preservando el orden temporal de cada documento.
   */
  public static buildSequentialWindows(
    docs: string[],
    ctx: number,
    maxWindows = 600
  ): Array<{ seq: Quaternion4[]; target: Quaternion4 }> {
    const sequences = docs
      .map((d) => d.trim())
      .filter((d) => d.length > 0)
      .map((d) => textToQuaternions(d));
    return QuaternionRnnModel.buildWindowsFromQuaternionSequences(sequences, ctx, maxWindows);
  }

  /**
   * Entrena directamente sobre secuencias de cuaterniones unitarios (sin depender de texto previo).
   */
  public async trainSequences(
    sequences: Quaternion4[][],
    overrides: Partial<QrnnHyperParams> = {},
    callbacks?: {
      onProgress?: (progress: QrnnTrainProgress) => void;
      shouldAbort?: () => boolean;
      yieldEveryBatches?: number;
    }
  ): Promise<QrnnTrainResult> {
    const windows = QuaternionRnnModel.buildWindowsFromQuaternionSequences(
      sequences,
      this.params.ctx
    );
    return await this.trainWindows(windows, overrides, callbacks);
  }

  /**
   * Entrena el modelo QRNN V2 sobre un corpus de textos con rendimiento cooperativo (chunked async).
   */
  public async trainCorpus(
    docs: string[],
    overrides: Partial<QrnnHyperParams> = {},
    callbacks?: {
      onProgress?: (progress: QrnnTrainProgress) => void;
      shouldAbort?: () => boolean;
      yieldEveryBatches?: number;
    }
  ): Promise<QrnnTrainResult> {
    const windows = QuaternionRnnModel.buildSequentialWindows(docs, this.params.ctx);
    return await this.trainWindows(windows, overrides, callbacks);
  }

  private async trainWindows(
    windows: Array<{ seq: Quaternion4[]; target: Quaternion4 }>,
    overrides: Partial<QrnnHyperParams> = {},
    callbacks?: {
      onProgress?: (progress: QrnnTrainProgress) => void;
      shouldAbort?: () => boolean;
      yieldEveryBatches?: number;
    }
  ): Promise<QrnnTrainResult> {
    const lr = overrides.lr ?? this.params.lr;
    const epochs = overrides.epochs ?? this.params.epochs;
    const batchSize = Math.max(1, overrides.batchSize ?? this.params.batchSize);
    const gradClip = overrides.gradClip ?? this.params.gradClip;
    const yieldEvery = callbacks?.yieldEveryBatches ?? 4;

    const startMs = Date.now();

    if (windows.length === 0) {
      return {
        epochsTrained: this.epochsTrained,
        totalSteps: this.totalSteps,
        initialLoss: this.lastLoss ?? 0,
        finalLoss: this.lastLoss ?? 0,
        lossHistory: [...this.lossHistory],
        windowsCount: 0,
        elapsedMs: 0,
        aborted: false,
      };
    }

    let initialLoss = -1;
    let lastEpochAvgLoss = this.lastLoss ?? 0;
    let aborted = false;

    for (let ep = 1; ep <= epochs; ep++) {
      if (callbacks?.shouldAbort?.()) {
        aborted = true;
        break;
      }

      // Barajar el orden de *ventanas* (nunca el orden de los cuaterniones dentro de cada ventana)
      const indices = Array.from({ length: windows.length }, (_, k) => k);
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = indices[i];
        indices[i] = indices[j];
        indices[j] = tmp;
      }

      let epochLossSum = 0;
      let epochCount = 0;
      const totalBatches = Math.ceil(indices.length / batchSize);

      for (let b = 0; b < totalBatches; b++) {
        if (callbacks?.shouldAbort?.()) {
          aborted = true;
          break;
        }

        const startIdx = b * batchSize;
        const endIdx = Math.min(startIdx + batchSize, indices.length);
        const batchLen = endIdx - startIdx;

        const batchAccIn = this.W_in.zeroGrads();
        const batchAccRec = this.W_rec.zeroGrads();
        const batchAccOut = this.W_out.zeroGrads();
        let batchLossSum = 0;

        for (let m = startIdx; m < endIdx; m++) {
          const w = windows[indices[m]];
          const res = this.computeSequenceGradients(w.seq, w.target);
          batchLossSum += res.loss;

          for (let j = 0; j < this.params.hiddenQ; j++) {
            for (let c = 0; c < 4; c++) {
              batchAccIn.gradB[j][c] += res.accIn.gradB[j][c];
              batchAccRec.gradB[j][c] += res.accRec.gradB[j][c];
              batchAccIn.gradW[j][0][c] += res.accIn.gradW[j][0][c];
            }
            for (let i = 0; i < this.params.hiddenQ; i++) {
              for (let c = 0; c < 4; c++) {
                batchAccRec.gradW[j][i][c] += res.accRec.gradW[j][i][c];
              }
            }
          }

          for (let c = 0; c < 4; c++) {
            batchAccOut.gradB[0][c] += res.accOut.gradB[0][c];
          }
          for (let i = 0; i < this.params.hiddenQ; i++) {
            for (let c = 0; c < 4; c++) {
              batchAccOut.gradW[0][i][c] += res.accOut.gradW[0][i][c];
            }
          }
        }

        const invB = 1.0 / batchLen;
        for (let j = 0; j < this.params.hiddenQ; j++) {
          for (let c = 0; c < 4; c++) {
            batchAccIn.gradB[j][c] *= invB;
            batchAccRec.gradB[j][c] *= invB;
            batchAccIn.gradW[j][0][c] *= invB;
          }
          for (let i = 0; i < this.params.hiddenQ; i++) {
            for (let c = 0; c < 4; c++) {
              batchAccRec.gradW[j][i][c] *= invB;
            }
          }
        }
        for (let c = 0; c < 4; c++) {
          batchAccOut.gradB[0][c] *= invB;
        }
        for (let i = 0; i < this.params.hiddenQ; i++) {
          for (let c = 0; c < 4; c++) {
            batchAccOut.gradW[0][i][c] *= invB;
          }
        }

        this.W_in.stepAdam(batchAccIn.gradW, batchAccIn.gradB, lr, gradClip);
        this.W_rec.stepAdam(batchAccRec.gradW, batchAccRec.gradB, lr, gradClip);
        this.W_out.stepAdam(batchAccOut.gradW, batchAccOut.gradB, lr, gradClip);

        const batchAvgLoss = batchLossSum * invB;
        if (initialLoss < 0) initialLoss = batchAvgLoss;
        epochLossSum += batchLossSum;
        epochCount += batchLen;
        this.totalSteps += 1;
        this.lastLoss = batchAvgLoss;

        if ((b + 1) % yieldEvery === 0) {
          callbacks?.onProgress?.({
            epoch: ep,
            totalEpochs: epochs,
            step: b + 1,
            totalStepsInEpoch: totalBatches,
            loss: batchAvgLoss,
            avgEpochLoss: epochLossSum / Math.max(1, epochCount),
            elapsedMs: Date.now() - startMs,
          });
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
      }

      if (aborted) break;

      lastEpochAvgLoss = epochLossSum / Math.max(1, epochCount);
      this.epochsTrained += 1;
      this.lastLoss = lastEpochAvgLoss;
      this.lossHistory.push(Number(lastEpochAvgLoss.toFixed(6)));
      if (this.lossHistory.length > 60) {
        this.lossHistory.shift();
      }

      callbacks?.onProgress?.({
        epoch: ep,
        totalEpochs: epochs,
        step: totalBatches,
        totalStepsInEpoch: totalBatches,
        loss: lastEpochAvgLoss,
        avgEpochLoss: lastEpochAvgLoss,
        elapsedMs: Date.now() - startMs,
      });
    }

    return {
      epochsTrained: this.epochsTrained,
      totalSteps: this.totalSteps,
      initialLoss: initialLoss < 0 ? lastEpochAvgLoss : initialLoss,
      finalLoss: lastEpochAvgLoss,
      lossHistory: [...this.lossHistory],
      windowsCount: windows.length,
      elapsedMs: Date.now() - startMs,
      aborted,
    };
  }

  /**
   * Generación autoregresiva cuaterniónica en bucle cerrado directamente desde una secuencia de cuaterniones:
   * 1) Calienta el estado oculto h sobre seedQs[0 .. n-2].
   * 2) Predice iterativamente desde seedQs[n-1] durante maxQuaternions pasos.
   * 3) Decodifica la trayectoria generada hacia UTF-8 imprimible.
   */
  public generateAutoregressiveFromQuaternions(
    seedSequence: Quaternion4[],
    maxQuaternions = 24,
    temperature = 0.03
  ): QrnnGenerateResult {
    const startMs = Date.now();
    const seedQs =
      seedSequence && seedSequence.length > 0
        ? seedSequence.map((q) => qNormalize(q))
        : textToQuaternions("sistema cognitivo");
    let h = this.zeroHidden();

    // Warm-up sobre todos los cuaterniones previos al último
    for (let i = 0; i < seedQs.length - 1; i++) {
      h = this.stepForward(seedQs[i], h).h;
    }

    let currentQ = seedQs[seedQs.length - 1];
    const generated: Quaternion4[] = [];

    for (let step = 0; step < maxQuaternions; step++) {
      const out = this.stepForward(currentQ, h);
      h = out.h;
      let nextQ = out.yNorm;

      if (temperature > 0) {
        nextQ = qNormalize([
          nextQ[0] + boxMullerGauss(0, temperature * 0.25),
          nextQ[1] + boxMullerGauss(0, temperature),
          nextQ[2] + boxMullerGauss(0, temperature),
          nextQ[3] + boxMullerGauss(0, temperature),
        ]);
      }

      generated.push(nextQ);
      currentQ = nextQ;
    }

    const rawDecodedText = quaternionsToText(generated);
    // Filtrado suave de caracteres de control no imprimibles conservando acentos/UTF-8 legibles
    const cleanText = rawDecodedText.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFD]/g, "").trim();

    // Proyección latente promedio de los primeros 4 estados ocultos como firma 4D
    let lw = 0;
    let lx = 0;
    let ly = 0;
    let lz = 0;
    for (let j = 0; j < h.length; j++) {
      lw += h[j][0];
      lx += h[j][1];
      ly += h[j][2];
      lz += h[j][3];
    }
    const latentState = qNormalize([
      lw / Math.max(1, h.length),
      lx / Math.max(1, h.length),
      ly / Math.max(1, h.length),
      lz / Math.max(1, h.length),
    ]);

    return {
      text: cleanText,
      rawDecodedText,
      generatedQuaternions: generated,
      latentState,
      seedQuaternionsCount: seedQs.length,
      latencyMs: Date.now() - startMs,
    };
  }

  /**
   * Generación autoregresiva cuaterniónica desde texto semilla.
   */
  public generateAutoregressive(
    seedText: string,
    maxQuaternions = 24,
    temperature = 0.03
  ): QrnnGenerateResult {
    const seedQs = textToQuaternions(seedText || "sistema cognitivo");
    return this.generateAutoregressiveFromQuaternions(
      seedQs,
      maxQuaternions,
      temperature
    );
  }

  public serialize(): QrnnSerializedState {
    return {
      version: "qrnn-v2-hamilton",
      params: { ...this.params },
      W_in: this.W_in.serialize(),
      W_rec: this.W_rec.serialize(),
      W_out: this.W_out.serialize(),
      epochsTrained: this.epochsTrained,
      totalSteps: this.totalSteps,
      lastLoss: this.lastLoss,
      lossHistory: [...this.lossHistory],
      trainedAt: Date.now(),
    };
  }

  public static deserialize(state: QrnnSerializedState): QuaternionRnnModel {
    return new QuaternionRnnModel(state.params, state);
  }
}
