/**
 * QuaternionInferenceProvider (`src/engine/QuaternionInferenceProvider.ts`)
 *
 * Gestiona el entrenamiento (BPTT + Adam en espacio cuaterniónico H) y la inferencia
 * autoregresiva del Motor de Cuaterniones V2 en el navegador usando `quaternion.worker.ts`
 * para evitar bloqueos del hilo principal (con respaldo asíncrono fragmentado si Worker
 * no está disponible en el entorno).
 */
import {
  DEFAULT_QRNN_PARAMS,
  qNormalize,
  Quaternion4,
  QuaternionRnnModel,
  QrnnGenerateResult,
  QrnnHyperParams,
  QrnnSerializedState,
  QrnnTrainProgress,
  QrnnTrainResult,
  textToQuaternions,
} from "./quaternionQrnnV2";
import type {
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from "./quaternion.worker";
import { safeStorage, getSafeIndexedDB } from "../utils/safeStorage";

const STORAGE_KEY_WEIGHTS = "cognitive_quaternion_v2_weights";
const IDB_QUATERNION_DB = "CognitiveAGI_QuaternionCache_v2";
const IDB_QUATERNION_STORE = "qrnn_weights";
const IDB_QUATERNION_KEY = "default_qrnn_v2";

export type QuaternionCacheSource = "indexeddb" | "localstorage" | "fresh";

export interface QuaternionProviderStatus {
  initialized: boolean;
  workerActive: boolean;
  fallbackMode: boolean;
  isSuspended: boolean;
  isTraining: boolean;
  isGenerating: boolean;
  epochsTrained: number;
  totalSteps: number;
  paramsCount: number;
  hiddenQ: number;
  ctx: number;
  lastLoss: number | null;
  lossHistory: number[];
  lastTrainProgress: QrnnTrainProgress | null;
  lastGeneratedAt: number | null;
  lastTrainedAt: number | null;
  cacheSource: QuaternionCacheSource;
}

export interface QuaternionTrainOptions extends Partial<QrnnHyperParams> {
  onProgress?: (progress: QrnnTrainProgress) => void;
  timeoutMs?: number;
}

export interface QuaternionGenerateOptions {
  maxQuaternions?: number;
  temperature?: number;
  timeoutMs?: number;
}

export interface QuaternionGenerateResponse extends QrnnGenerateResult {
  epochsTrained: number;
  lastLoss: number | null;
  paramsCount: number;
  executedInWorker: boolean;
}

export class QuaternionInferenceProvider {
  private worker: Worker | null = null;
  private fallbackModel: QuaternionRnnModel | null = null;
  private workerSupported = false;
  private initPromise: Promise<void> | null = null;
  private requestSeq = 0;

  private pending = new Map<
    string,
    {
      resolve: (val: any) => void;
      reject: (err: any) => void;
      onProgress?: (progress: QrnnTrainProgress) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();

  private status: QuaternionProviderStatus = {
    initialized: false,
    workerActive: false,
    fallbackMode: false,
    isSuspended: false,
    isTraining: false,
    isGenerating: false,
    epochsTrained: 0,
    totalSteps: 0,
    paramsCount: 0,
    hiddenQ: DEFAULT_QRNN_PARAMS.hiddenQ,
    ctx: DEFAULT_QRNN_PARAMS.ctx,
    lastLoss: null,
    lossHistory: [],
    lastTrainProgress: null,
    lastGeneratedAt: null,
    lastTrainedAt: null,
    cacheSource: "fresh",
  };

  private fallbackAbortFlag = false;
  private listeners = new Set<(status: QuaternionProviderStatus) => void>();
  private params: QrnnHyperParams;

  constructor(params: Partial<QrnnHyperParams> = {}) {
    this.params = { ...DEFAULT_QRNN_PARAMS, ...params };
  }

  public subscribe(listener: (status: QuaternionProviderStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const snap = this.getStatus();
    this.listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (e) {
        console.warn("[QuaternionInferenceProvider] Error en listener:", e);
      }
    });
  }

  public getStatus(): QuaternionProviderStatus {
    return {
      ...this.status,
      lossHistory: [...this.status.lossHistory],
      lastTrainProgress: this.status.lastTrainProgress
        ? { ...this.status.lastTrainProgress }
        : null,
    };
  }

  private nextRequestId(prefix: string): string {
    this.requestSeq += 1;
    return `qrnn_${prefix}_${Date.now()}_${this.requestSeq}`;
  }

  private openWeightsDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const idb = getSafeIndexedDB();
      if (!idb) {
        reject(new Error("IndexedDB no disponible"));
        return;
      }
      const req = idb.open(IDB_QUATERNION_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_QUATERNION_STORE)) {
          db.createObjectStore(IDB_QUATERNION_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Error abriendo IndexedDB de cuaterniones"));
    });
  }

  private async loadWeightsFromIndexedDB(): Promise<{
    state?: QrnnSerializedState;
    source: QuaternionCacheSource;
  }> {
    try {
      const db = await this.openWeightsDatabase();
      const cached = await new Promise<QrnnSerializedState | undefined>((resolve) => {
        const tx = db.transaction(IDB_QUATERNION_STORE, "readonly");
        const store = tx.objectStore(IDB_QUATERNION_STORE);
        const getReq = store.get(IDB_QUATERNION_KEY);
        getReq.onsuccess = () => resolve(getReq.result as QrnnSerializedState | undefined);
        getReq.onerror = () => resolve(undefined);
      });
      if (
        cached &&
        cached.version === "qrnn-v2-hamilton" &&
        cached.W_in &&
        cached.W_rec &&
        cached.W_out
      ) {
        return { state: cached, source: "indexeddb" };
      }
    } catch {
      // Fallback a localStorage si IndexedDB está restringido o no disponible
    }

    const lsState = this.loadPersistedState();
    if (lsState) {
      return { state: lsState, source: "localstorage" };
    }
    return { state: undefined, source: "fresh" };
  }

  private async saveWeightsToIndexedDB(state: QrnnSerializedState): Promise<void> {
    this.persistState(state);
    try {
      const db = await this.openWeightsDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_QUATERNION_STORE, "readwrite");
        tx.objectStore(IDB_QUATERNION_STORE).put(state, IDB_QUATERNION_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      this.status.cacheSource = "indexeddb";
    } catch {
      this.status.cacheSource = "localstorage";
    }
  }

  private async clearIndexedDBWeights(): Promise<void> {
    try {
      const db = await this.openWeightsDatabase();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_QUATERNION_STORE, "readwrite");
        tx.objectStore(IDB_QUATERNION_STORE).delete(IDB_QUATERNION_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Ignorar si IndexedDB no está disponible
    }
  }

  /**
   * Normaliza vectores cuaterniónicos asegurando magnitud unitaria exacta ||q|| = 1.
   */
  public static normalizeQuaternionVector(q: Quaternion4): Quaternion4 {
    return qNormalize(q);
  }

  private normalizeInferenceResult<T extends { generatedQuaternions: Quaternion4[]; latentState: Quaternion4 }>(
    res: T
  ): T {
    return {
      ...res,
      generatedQuaternions: res.generatedQuaternions.map((q) =>
        QuaternionInferenceProvider.normalizeQuaternionVector(q)
      ),
      latentState: QuaternionInferenceProvider.normalizeQuaternionVector(res.latentState),
    };
  }

  private loadPersistedState(): QrnnSerializedState | undefined {
    try {
      const raw = safeStorage.getItem(STORAGE_KEY_WEIGHTS);
      if (!raw) return undefined;
      const parsed = JSON.parse(raw) as QrnnSerializedState;
      if (
        parsed &&
        parsed.version === "qrnn-v2-hamilton" &&
        parsed.W_in &&
        parsed.W_rec &&
        parsed.W_out
      ) {
        return parsed;
      }
    } catch (e) {
      console.warn("[QuaternionInferenceProvider] No se pudieron restaurar pesos guardados:", e);
    }
    return undefined;
  }

  private persistState(state: QrnnSerializedState): void {
    try {
      const serialized = JSON.stringify(state);
      if (serialized.length < 2_000_000) {
        safeStorage.setItem(STORAGE_KEY_WEIGHTS, serialized);
      }
    } catch (e) {
      console.warn("[QuaternionInferenceProvider] Error persistiendo pesos QRNN:", e);
    }
  }

  /**
   * Inicializa el Web Worker (`quaternion.worker.ts`) y carga pesos desde caché de IndexedDB.
   */
  public async initialize(customParams?: Partial<QrnnHyperParams>): Promise<void> {
    if (customParams) {
      this.params = { ...this.params, ...customParams };
    }
    if (this.status.isSuspended) {
      this.resume();
    }
    if (this.status.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this.performInit();
    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  private async performInit(): Promise<void> {
    const { state: savedState, source } = await this.loadWeightsFromIndexedDB();
    this.status.cacheSource = source;
    const canUseWorker =
      typeof window !== "undefined" && typeof Worker !== "undefined";

    if (canUseWorker) {
      try {
        const worker = new Worker(
          new URL("./quaternion.worker.ts", import.meta.url),
          { type: "module" }
        );
        this.attachWorkerHandlers(worker);
        this.worker = worker;
        this.workerSupported = true;

        const initRes = await this.sendWorkerRequest<{
          paramsCount: number;
          epochsTrained: number;
          totalSteps: number;
          lastLoss: number | null;
          lossHistory: number[];
        }>(
          {
            type: "init",
            requestId: this.nextRequestId("init"),
            params: this.params,
            serializedState: savedState,
          },
          10000
        );

        this.status.initialized = true;
        this.status.workerActive = true;
        this.status.fallbackMode = false;
        this.status.paramsCount = initRes.paramsCount;
        this.status.epochsTrained = initRes.epochsTrained;
        this.status.totalSteps = initRes.totalSteps;
        this.status.lastLoss = initRes.lastLoss;
        this.status.lossHistory = initRes.lossHistory || [];
        this.status.hiddenQ = savedState?.params.hiddenQ ?? this.params.hiddenQ;
        this.status.ctx = savedState?.params.ctx ?? this.params.ctx;
        this.notify();
        return;
      } catch (err) {
        console.warn(
          "[QuaternionInferenceProvider] Fallo iniciando Web Worker, usando modo fallback asíncrono:",
          err
        );
        this.cleanupWorker();
      }
    }

    this.fallbackModel = savedState
      ? QuaternionRnnModel.deserialize(savedState)
      : new QuaternionRnnModel(this.params);
    this.workerSupported = false;
    this.status.initialized = true;
    this.status.workerActive = false;
    this.status.fallbackMode = true;
    this.status.paramsCount = this.fallbackModel.getTotalParams();
    this.status.epochsTrained = this.fallbackModel.epochsTrained;
    this.status.totalSteps = this.fallbackModel.totalSteps;
    this.status.lastLoss = this.fallbackModel.lastLoss;
    this.status.lossHistory = [...this.fallbackModel.lossHistory];
    this.status.hiddenQ = this.fallbackModel.params.hiddenQ;
    this.status.ctx = this.fallbackModel.params.ctx;
    this.notify();
  }

  private attachWorkerHandlers(worker: Worker): void {
    worker.onmessage = (ev: MessageEvent<WorkerOutboundMessage>) => {
      const msg = ev.data;
      if (!msg) return;

      if (msg.type === "train_progress") {
        this.status.lastTrainProgress = msg.progress;
        this.status.lastLoss = msg.progress.loss;
        const entry = this.pending.get(msg.requestId);
        if (entry?.onProgress) {
          entry.onProgress(msg.progress);
        }
        this.notify();
        return;
      }

      if (msg.type === "error") {
        if (msg.requestId && this.pending.has(msg.requestId)) {
          const entry = this.pending.get(msg.requestId)!;
          clearTimeout(entry.timer);
          this.pending.delete(msg.requestId);
          entry.reject(new Error(msg.error));
        } else {
          console.error("[QuaternionWorker] Error no asociado:", msg.error);
        }
        return;
      }

      if ("requestId" in msg && msg.requestId && this.pending.has(msg.requestId)) {
        const entry = this.pending.get(msg.requestId)!;
        clearTimeout(entry.timer);
        this.pending.delete(msg.requestId);
        entry.resolve(msg);
      }
    };

    worker.onerror = (err) => {
      console.error("[QuaternionWorker] Error crítico en Worker:", err);
      this.pending.forEach((entry) => {
        clearTimeout(entry.timer);
        entry.reject(new Error(err.message || "Error inesperado en Web Worker"));
      });
      this.pending.clear();
      this.status.isTraining = false;
      this.status.isGenerating = false;
      this.status.workerActive = false;
      this.notify();
    };
  }

  private cleanupWorker(): void {
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch (e) {}
      this.worker = null;
    }
    this.status.workerActive = false;
  }

  private async sendWorkerRequest<T>(
    message: WorkerInboundMessage,
    timeoutMs: number,
    onProgress?: (progress: QrnnTrainProgress) => void
  ): Promise<T> {
    if (!this.worker || !this.workerSupported) {
      throw new Error("Web Worker de Cuaterniones V2 no inicializado");
    }

    const reqId = (message as any).requestId as string;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(reqId);
        reject(
          new Error(
            `[QuaternionInferenceProvider] Timeout (${timeoutMs}ms) esperando operación '${message.type}' en Web Worker.`
          )
        );
      }, timeoutMs);

      this.pending.set(reqId, {
        resolve: (outbound: WorkerOutboundMessage) => {
          if (outbound.type === "train_ok" || outbound.type === "generate_ok") {
            resolve(outbound.result as unknown as T);
          } else {
            resolve(outbound as unknown as T);
          }
        },
        reject,
        onProgress,
        timer,
      });

      this.worker!.postMessage(message);
    });
  }

  /**
   * Entrena directamente sobre secuencias explícitas de cuaterniones vía WebWorker postMessage.
   */
  public async trainSequences(
    sequences: Quaternion4[][],
    options: QuaternionTrainOptions = {}
  ): Promise<QrnnTrainResult> {
    await this.initialize();

    const validSequences = sequences.filter((s) => Array.isArray(s) && s.length > 0);
    if (validSequences.length === 0) {
      throw new Error("No se proporcionaron secuencias de cuaterniones válidas para entrenar.");
    }

    this.status.isTraining = true;
    this.fallbackAbortFlag = false;
    this.notify();

    try {
      if (this.worker && this.workerSupported) {
        const res = await this.sendWorkerRequest<
          QrnnTrainResult & {
            paramsCount: number;
            serializedState: QrnnSerializedState;
          }
        >(
          {
            type: "train_sequences",
            requestId: this.nextRequestId("train_seq"),
            sequences: validSequences,
            params: {
              lr: options.lr,
              epochs: options.epochs,
              batchSize: options.batchSize,
              gradClip: options.gradClip,
            },
          },
          options.timeoutMs ?? 90000,
          options.onProgress
        );

        this.status.epochsTrained = res.epochsTrained;
        this.status.totalSteps = res.totalSteps;
        this.status.lastLoss = res.finalLoss;
        this.status.lossHistory = res.lossHistory;
        this.status.paramsCount = res.paramsCount;
        this.status.lastTrainedAt = Date.now();
        await this.saveWeightsToIndexedDB(res.serializedState);
        return {
          epochsTrained: res.epochsTrained,
          totalSteps: res.totalSteps,
          initialLoss: res.initialLoss,
          finalLoss: res.finalLoss,
          lossHistory: res.lossHistory,
          windowsCount: res.windowsCount,
          elapsedMs: res.elapsedMs,
          aborted: res.aborted,
        };
      }

      const model = this.fallbackModel!;
      const res = await model.trainSequences(validSequences, options, {
        shouldAbort: () => this.fallbackAbortFlag,
        onProgress: (p) => {
          this.status.lastTrainProgress = p;
          this.status.lastLoss = p.loss;
          options.onProgress?.(p);
          this.notify();
        },
      });

      this.status.epochsTrained = res.epochsTrained;
      this.status.totalSteps = res.totalSteps;
      this.status.lastLoss = res.finalLoss;
      this.status.lossHistory = res.lossHistory;
      this.status.lastTrainedAt = Date.now();
      await this.saveWeightsToIndexedDB(model.serialize());
      return res;
    } finally {
      this.status.isTraining = false;
      this.notify();
    }
  }

  /**
   * Entrena el Motor de Cuaterniones V2 sobre un corpus de textos (sin bloquear la UI).
   */
  public async trainCorpus(
    corpusTexts: string[],
    options: QuaternionTrainOptions = {}
  ): Promise<QrnnTrainResult> {
    await this.initialize();

    const cleanDocs = corpusTexts.map((d) => d.trim()).filter((d) => d.length > 0);
    if (cleanDocs.length === 0) {
      throw new Error("El corpus de entrenamiento cuaterniónico está vacío.");
    }

    this.status.isTraining = true;
    this.fallbackAbortFlag = false;
    this.notify();

    try {
      if (this.worker && this.workerSupported) {
        const res = await this.sendWorkerRequest<
          QrnnTrainResult & {
            paramsCount: number;
            serializedState: QrnnSerializedState;
          }
        >(
          {
            type: "train",
            requestId: this.nextRequestId("train"),
            docs: cleanDocs,
            params: {
              lr: options.lr,
              epochs: options.epochs,
              batchSize: options.batchSize,
              gradClip: options.gradClip,
            },
          },
          options.timeoutMs ?? 90000,
          options.onProgress
        );

        this.status.epochsTrained = res.epochsTrained;
        this.status.totalSteps = res.totalSteps;
        this.status.lastLoss = res.finalLoss;
        this.status.lossHistory = res.lossHistory;
        this.status.paramsCount = res.paramsCount;
        this.status.lastTrainedAt = Date.now();
        await this.saveWeightsToIndexedDB(res.serializedState);
        return {
          epochsTrained: res.epochsTrained,
          totalSteps: res.totalSteps,
          initialLoss: res.initialLoss,
          finalLoss: res.finalLoss,
          lossHistory: res.lossHistory,
          windowsCount: res.windowsCount,
          elapsedMs: res.elapsedMs,
          aborted: res.aborted,
        };
      }

      const model = this.fallbackModel!;
      const res = await model.trainCorpus(cleanDocs, options, {
        shouldAbort: () => this.fallbackAbortFlag,
        onProgress: (p) => {
          this.status.lastTrainProgress = p;
          this.status.lastLoss = p.loss;
          options.onProgress?.(p);
          this.notify();
        },
      });

      this.status.epochsTrained = res.epochsTrained;
      this.status.totalSteps = res.totalSteps;
      this.status.lastLoss = res.finalLoss;
      this.status.lossHistory = res.lossHistory;
      this.status.lastTrainedAt = Date.now();
      this.persistState(model.serialize());
      return res;
    } finally {
      this.status.isTraining = false;
      this.notify();
    }
  }

  /**
   * Garantiza al menos un ciclo inicial de entrenamiento si el modelo aún tiene pesos vírgenes.
   */
  public async ensureBootstrapped(
    seedCorpus: string[],
    epochs = 2
  ): Promise<QrnnTrainResult | null> {
    await this.initialize();
    if (this.status.epochsTrained > 0 && this.status.totalSteps > 0) {
      return null;
    }
    return await this.trainCorpus(seedCorpus, {
      epochs,
      lr: 0.005,
      batchSize: 24,
    });
  }

  /**
   * Ejecuta inferencia autoregresiva enviando directamente una secuencia de cuaterniones al WebWorker.
   */
  public async inferSequence(
    seedSequence: Quaternion4[],
    options: QuaternionGenerateOptions = {}
  ): Promise<QuaternionGenerateResponse> {
    await this.initialize();

    this.status.isGenerating = true;
    this.notify();

    try {
      const maxQuaternions = options.maxQuaternions ?? 28;
      const temperature = options.temperature ?? 0.02;

      if (this.worker && this.workerSupported) {
        const res = await this.sendWorkerRequest<{
          text: string;
          rawDecodedText: string;
          generatedQuaternions: Quaternion4[];
          latentState: Quaternion4;
          seedQuaternionsCount: number;
          latencyMs: number;
          epochsTrained: number;
          lastLoss: number | null;
          paramsCount: number;
        }>(
          {
            type: "infer_sequence",
            requestId: this.nextRequestId("infer_seq"),
            seedSequence,
            maxQuaternions,
            temperature,
          },
          options.timeoutMs ?? 15000
        );

        this.status.lastGeneratedAt = Date.now();
        return this.normalizeInferenceResult({
          ...res,
          executedInWorker: true,
        });
      }

      const model = this.fallbackModel!;
      const gen = model.generateAutoregressiveFromQuaternions(
        seedSequence,
        maxQuaternions,
        temperature
      );
      this.status.lastGeneratedAt = Date.now();
      return this.normalizeInferenceResult({
        ...gen,
        epochsTrained: model.epochsTrained,
        lastLoss: model.lastLoss,
        paramsCount: model.getTotalParams(),
        executedInWorker: false,
      });
    } finally {
      this.status.isGenerating = false;
      this.notify();
    }
  }

  /**
   * Ejecuta inferencia autoregresiva a partir de texto semilla (codificado a cuaterniones UTF-8).
   */
  public async generate(
    seedText: string,
    options: QuaternionGenerateOptions = {}
  ): Promise<QuaternionGenerateResponse> {
    const seedQs = textToQuaternions(seedText || "sistema cognitivo");
    return await this.inferSequence(seedQs, options);
  }

  public abortTraining(): void {
    this.fallbackAbortFlag = true;
    if (this.worker && this.workerSupported) {
      try {
        this.worker.postMessage({ type: "abort" } satisfies WorkerInboundMessage);
      } catch (e) {}
    }
  }

  public suspend(): void {
    this.status.isSuspended = true;
    if (this.status.isTraining) {
      this.abortTraining();
    }
    this.notify();
  }

  public resume(): void {
    this.status.isSuspended = false;
    this.notify();
  }

  public async exportWeights(): Promise<QrnnSerializedState> {
    await this.initialize();
    if (this.worker && this.workerSupported) {
      const res = await this.sendWorkerRequest<{
        serializedState: QrnnSerializedState;
      }>(
        {
          type: "export_state",
          requestId: this.nextRequestId("export"),
        },
        10000
      );
      return res.serializedState;
    }
    return this.fallbackModel!.serialize();
  }

  public async importWeights(state: QrnnSerializedState): Promise<void> {
    await this.initialize();
    await this.saveWeightsToIndexedDB(state);
    if (this.worker && this.workerSupported) {
      const res = await this.sendWorkerRequest<{
        paramsCount: number;
        epochsTrained: number;
        totalSteps: number;
        lastLoss: number | null;
        lossHistory: number[];
      }>(
        {
          type: "import_state",
          requestId: this.nextRequestId("import"),
          serializedState: state,
        },
        10000
      );
      this.status.paramsCount = res.paramsCount;
      this.status.epochsTrained = res.epochsTrained;
      this.status.totalSteps = res.totalSteps;
      this.status.lastLoss = res.lastLoss;
      this.status.lossHistory = res.lossHistory;
    } else if (this.fallbackModel) {
      this.fallbackModel = QuaternionRnnModel.deserialize(state);
      this.status.paramsCount = this.fallbackModel.getTotalParams();
      this.status.epochsTrained = this.fallbackModel.epochsTrained;
      this.status.totalSteps = this.fallbackModel.totalSteps;
      this.status.lastLoss = this.fallbackModel.lastLoss;
      this.status.lossHistory = [...this.fallbackModel.lossHistory];
    }
    this.notify();
  }

  public async resetModel(params?: Partial<QrnnHyperParams>): Promise<void> {
    if (params) {
      this.params = { ...this.params, ...params };
    }
    safeStorage.removeItem(STORAGE_KEY_WEIGHTS);
    await this.clearIndexedDBWeights();
    this.status.cacheSource = "fresh";

    if (!this.status.initialized) {
      await this.initialize(this.params);
      return;
    }

    if (this.worker && this.workerSupported) {
      const res = await this.sendWorkerRequest<{
        paramsCount: number;
        epochsTrained: number;
        totalSteps: number;
        lastLoss: number | null;
        lossHistory: number[];
      }>(
        {
          type: "reset",
          requestId: this.nextRequestId("reset"),
          params: this.params,
        },
        10000
      );
      this.status.paramsCount = res.paramsCount;
      this.status.epochsTrained = res.epochsTrained;
      this.status.totalSteps = res.totalSteps;
      this.status.lastLoss = res.lastLoss;
      this.status.lossHistory = res.lossHistory;
      this.status.lastTrainProgress = null;
    } else {
      this.fallbackModel = new QuaternionRnnModel(this.params);
      this.status.paramsCount = this.fallbackModel.getTotalParams();
      this.status.epochsTrained = 0;
      this.status.totalSteps = 0;
      this.status.lastLoss = null;
      this.status.lossHistory = [];
      this.status.lastTrainProgress = null;
    }
    this.notify();
  }

  public dispose(): void {
    this.abortTraining();
    this.pending.forEach((p) => {
      clearTimeout(p.timer);
      p.reject(new Error("QuaternionInferenceProvider destruido."));
    });
    this.pending.clear();
    this.cleanupWorker();
    this.status.initialized = false;
    this.notify();
  }
}
