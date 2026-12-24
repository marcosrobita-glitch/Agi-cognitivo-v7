/**
 * Web Worker Dedicado (`src/engine/quaternion.worker.ts`)
 *
 * Ejecuta el ciclo de entrenamiento (BPTT analítico + Adam) y la inferencia autoregresiva
 * del Motor de Cuaterniones V2 (QRNN con producto de Hamilton) fuera del hilo principal.
 * Configura comunicación vía postMessage para recibir secuencias de cuaterniones o textos
 * y devolver resultados de entrenamiento e inferencia sin bloquear la UI.
 */
import {
  Quaternion4,
  QuaternionRnnModel,
  QrnnHyperParams,
  QrnnSerializedState,
  QrnnTrainProgress,
} from "./quaternionQrnnV2";

export type WorkerInboundMessage =
  | {
      type: "init";
      requestId: string;
      params?: Partial<QrnnHyperParams>;
      serializedState?: QrnnSerializedState;
    }
  | {
      type: "train";
      requestId: string;
      docs: string[];
      params?: Partial<QrnnHyperParams>;
    }
  | {
      type: "train_sequences";
      requestId: string;
      sequences: Quaternion4[][];
      params?: Partial<QrnnHyperParams>;
    }
  | {
      type: "generate";
      requestId: string;
      seedText: string;
      maxQuaternions?: number;
      temperature?: number;
    }
  | {
      type: "infer_sequence";
      requestId: string;
      seedSequence: Quaternion4[];
      maxQuaternions?: number;
      temperature?: number;
    }
  | {
      type: "export_state";
      requestId: string;
    }
  | {
      type: "import_state";
      requestId: string;
      serializedState: QrnnSerializedState;
    }
  | {
      type: "reset";
      requestId: string;
      params?: Partial<QrnnHyperParams>;
    }
  | {
      type: "abort";
      requestId?: string;
    };

export type WorkerOutboundMessage =
  | {
      type: "init_ok";
      requestId: string;
      paramsCount: number;
      epochsTrained: number;
      totalSteps: number;
      lastLoss: number | null;
      lossHistory: number[];
    }
  | {
      type: "train_progress";
      requestId: string;
      progress: QrnnTrainProgress;
    }
  | {
      type: "train_ok";
      requestId: string;
      result: {
        epochsTrained: number;
        totalSteps: number;
        initialLoss: number;
        finalLoss: number;
        lossHistory: number[];
        windowsCount: number;
        elapsedMs: number;
        aborted: boolean;
        paramsCount: number;
        serializedState: QrnnSerializedState;
      };
    }
  | {
      type: "generate_ok";
      requestId: string;
      result: {
        text: string;
        rawDecodedText: string;
        generatedQuaternions: Quaternion4[];
        latentState: Quaternion4;
        seedQuaternionsCount: number;
        latencyMs: number;
        epochsTrained: number;
        lastLoss: number | null;
        paramsCount: number;
      };
    }
  | {
      type: "state_ok";
      requestId: string;
      serializedState: QrnnSerializedState;
      paramsCount: number;
    }
  | {
      type: "abort_ok";
      requestId?: string;
    }
  | {
      type: "error";
      requestId?: string;
      error: string;
    };

interface WorkerScopeMinimal {
  onmessage: ((ev: MessageEvent<WorkerInboundMessage>) => void) | null;
  postMessage: (message: WorkerOutboundMessage) => void;
}

const workerScope = globalThis as unknown as WorkerScopeMinimal;

let model = new QuaternionRnnModel();
let abortRequested = false;

workerScope.onmessage = async (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;
  if (!msg) return;

  try {
    if (msg.type === "abort") {
      abortRequested = true;
      workerScope.postMessage({ type: "abort_ok", requestId: msg.requestId });
      return;
    }

    if (msg.type === "init") {
      if (msg.serializedState) {
        model = QuaternionRnnModel.deserialize(msg.serializedState);
      } else if (msg.params) {
        model = new QuaternionRnnModel(msg.params);
      }
      workerScope.postMessage({
        type: "init_ok",
        requestId: msg.requestId,
        paramsCount: model.getTotalParams(),
        epochsTrained: model.epochsTrained,
        totalSteps: model.totalSteps,
        lastLoss: model.lastLoss,
        lossHistory: model.lossHistory,
      });
      return;
    }

    if (msg.type === "reset") {
      abortRequested = true;
      model = new QuaternionRnnModel(msg.params || model.params);
      abortRequested = false;
      workerScope.postMessage({
        type: "init_ok",
        requestId: msg.requestId,
        paramsCount: model.getTotalParams(),
        epochsTrained: model.epochsTrained,
        totalSteps: model.totalSteps,
        lastLoss: model.lastLoss,
        lossHistory: model.lossHistory,
      });
      return;
    }

    if (msg.type === "import_state") {
      model = QuaternionRnnModel.deserialize(msg.serializedState);
      workerScope.postMessage({
        type: "init_ok",
        requestId: msg.requestId,
        paramsCount: model.getTotalParams(),
        epochsTrained: model.epochsTrained,
        totalSteps: model.totalSteps,
        lastLoss: model.lastLoss,
        lossHistory: model.lossHistory,
      });
      return;
    }

    if (msg.type === "export_state") {
      workerScope.postMessage({
        type: "state_ok",
        requestId: msg.requestId,
        serializedState: model.serialize(),
        paramsCount: model.getTotalParams(),
      });
      return;
    }

    if (msg.type === "train") {
      abortRequested = false;
      const result = await model.trainCorpus(msg.docs, msg.params || {}, {
        shouldAbort: () => abortRequested,
        yieldEveryBatches: 2,
        onProgress: (progress) => {
          workerScope.postMessage({
            type: "train_progress",
            requestId: msg.requestId,
            progress,
          });
        },
      });

      workerScope.postMessage({
        type: "train_ok",
        requestId: msg.requestId,
        result: {
          ...result,
          paramsCount: model.getTotalParams(),
          serializedState: model.serialize(),
        },
      });
      return;
    }

    if (msg.type === "train_sequences") {
      abortRequested = false;
      const result = await model.trainSequences(msg.sequences, msg.params || {}, {
        shouldAbort: () => abortRequested,
        yieldEveryBatches: 2,
        onProgress: (progress) => {
          workerScope.postMessage({
            type: "train_progress",
            requestId: msg.requestId,
            progress,
          });
        },
      });

      workerScope.postMessage({
        type: "train_ok",
        requestId: msg.requestId,
        result: {
          ...result,
          paramsCount: model.getTotalParams(),
          serializedState: model.serialize(),
        },
      });
      return;
    }

    if (msg.type === "generate") {
      const gen = model.generateAutoregressive(
        msg.seedText,
        msg.maxQuaternions ?? 24,
        msg.temperature ?? 0.025
      );
      workerScope.postMessage({
        type: "generate_ok",
        requestId: msg.requestId,
        result: {
          ...gen,
          epochsTrained: model.epochsTrained,
          lastLoss: model.lastLoss,
          paramsCount: model.getTotalParams(),
        },
      });
      return;
    }

    if (msg.type === "infer_sequence") {
      const gen = model.generateAutoregressiveFromQuaternions(
        msg.seedSequence,
        msg.maxQuaternions ?? 24,
        msg.temperature ?? 0.025
      );
      workerScope.postMessage({
        type: "generate_ok",
        requestId: msg.requestId,
        result: {
          ...gen,
          epochsTrained: model.epochsTrained,
          lastLoss: model.lastLoss,
          paramsCount: model.getTotalParams(),
        },
      });
      return;
    }
  } catch (err: any) {
    workerScope.postMessage({
      type: "error",
      requestId: (msg as any)?.requestId,
      error: err?.message || String(err),
    });
  }
};
