/**
 * 🔒 INFERENCE PIPELINE MUTUAL EXCLUSION MIDDLEWARE & DECORATOR
 * 
 * Gestiona la exclusión mutua estricta de las tuberías de inferencia en Cognitive AGI.
 * 
 * Principios Fundamentales:
 * 1. Exclusión Mutua (Mutex): Un único motor ejecuta inferencia en un instante dado.
 * 2. Suspensión Total de Procesos Inactivos: Cuando un motor no está seleccionado o
 *    otro motor está infiriendo, los procesos en segundo plano de los motores inactivos
 *    (pings, heartbeats, polling, workers de GPU, bucles de plasticidad) quedan congelados
 *    para no introducir jitter, contención de hilos o degradación en la latencia del motor activo.
 * 3. Reactivación Atómica: Al conmutar de motor, el anterior se suspende limpiamente
 *    y el nuevo se reanuda de manera determinista.
 */

export type PipelineEngineId = 'termux' | 'local' | 'edge' | 'gemini' | 'openai' | string;

export type PipelineProcessState = 'active' | 'suspended' | 'running' | 'idle';

export interface PipelineLifecycleHandler {
  id: PipelineEngineId;
  name: string;
  onSuspend: () => Promise<void> | void;
  onResume: () => Promise<void> | void;
  onAbort?: () => Promise<void> | void;
}

export interface SinglePipelineState {
  id: PipelineEngineId;
  name: string;
  state: PipelineProcessState;
  lastActiveTimestamp: number;
  totalExecutions: number;
  lastLatencyMs: number;
  suspendedReason?: string;
}

export interface PipelineTelemetryState {
  currentSelectedEngine: PipelineEngineId;
  activeExecutingEngine: PipelineEngineId | null;
  pipelineStates: Record<PipelineEngineId, SinglePipelineState>;
  isLocked: boolean;
  queueLength: number;
  totalSwitches: number;
  selectedEngine: PipelineEngineId;
  suspendedEngines: PipelineEngineId[];
  executionCount: number;
  lastExecutionMs: number;
}

export class InferencePipelineMutex {
  private currentSelectedEngine: PipelineEngineId = 'local';
  private activeExecutingEngine: PipelineEngineId | null = null;
  private isLocked = false;
  private lockDepth = 0;
  private activeLockToken = 0;
  private nextLockToken = 1;
  private activeLockStartedAt = 0;
  private queue: Array<{
    engineId: PipelineEngineId;
    resolve: () => void;
    reject: (err: any) => void;
    timeoutId: any;
  }> = [];

  private lifecycles: Map<PipelineEngineId, PipelineLifecycleHandler> = new Map();
  private states: Map<PipelineEngineId, SinglePipelineState> = new Map();
  private listeners = new Set<(state: PipelineTelemetryState) => void>();
  private totalSwitches = 0;
  private lastGlobalLatencyMs = 0;

  constructor(defaultEngine: PipelineEngineId = 'local') {
    this.currentSelectedEngine = defaultEngine;
  }

  public hasPendingOrActiveWork(): boolean {
    return this.isLocked || this.queue.length > 0;
  }

  /**
   * Registra un motor de inferencia y sus callbacks de ciclo de vida (suspensión / reanudación)
   */
  public registerPipeline(handler: PipelineLifecycleHandler): void {
    this.lifecycles.set(handler.id, handler);
    if (!this.states.has(handler.id)) {
      this.states.set(handler.id, {
        id: handler.id,
        name: handler.name,
        state: handler.id === this.currentSelectedEngine ? 'active' : 'suspended',
        lastActiveTimestamp: Date.now(),
        totalExecutions: 0,
        lastLatencyMs: 0,
        suspendedReason: handler.id === this.currentSelectedEngine ? undefined : 'No seleccionado'
      });
    }

    // Si no es el motor seleccionado, asegurarse de suspenderlo de inmediato
    if (handler.id !== this.currentSelectedEngine) {
      try {
        Promise.resolve(handler.onSuspend()).catch(() => {});
      } catch (e) {}
    }
  }

  /**
   * Conmuta el motor seleccionado activo. Suspende motores verdaderamente inactivos sin interrumpir
   * motores actualmente ejecutando o en cola.
   */
  public async setSelectedEngine(engineId: PipelineEngineId): Promise<void> {
    if (this.currentSelectedEngine === engineId) {
      return;
    }

    console.log(`🔀 [PipelineMutex] Conmutando motor activo a: '${engineId}'. Suspendiendo procesos de motores inactivos...`);
    this.totalSwitches++;
    this.currentSelectedEngine = engineId;

    // 1. Suspender motores inactivos (respetando motores que están ejecutándose o esperando en cola)
    for (const [id, handler] of this.lifecycles.entries()) {
      const stateObj = this.states.get(id);
      const isBusyInPipeline =
        this.activeExecutingEngine === id ||
        this.queue.some((q) => q.engineId === id);

      if (id !== engineId) {
        if (isBusyInPipeline) {
          continue;
        }
        try {
          await Promise.resolve(handler.onSuspend());
        } catch (err) {
          console.warn(`[PipelineMutex] Error suspendiendo motor '${id}':`, err);
        }
        if (stateObj) {
          stateObj.state = 'suspended';
          stateObj.suspendedReason = `Suspendido: motor activo es '${engineId}'`;
        }
      } else {
        // 2. Reanudar el motor seleccionado
        try {
          await Promise.resolve(handler.onResume());
        } catch (err) {
          console.warn(`[PipelineMutex] Error reanudando motor '${id}':`, err);
        }
        if (stateObj) {
          stateObj.state = 'active';
          stateObj.lastActiveTimestamp = Date.now();
          stateObj.suspendedReason = undefined;
        }
      }
    }

    this.notifyListeners();
  }

  private dispatchNextFromQueue(): boolean {
    if (this.queue.length > 0) {
      const next = this.queue.shift()!;
      next.resolve();
      return true;
    }
    this.isLocked = false;
    this.activeExecutingEngine = null;
    this.lockDepth = 0;
    this.activeLockStartedAt = 0;
    return false;
  }

  /**
   * Adquiere el candado exclusivo para un motor y retorna su token único de propiedad.
   * Soporta re-entrancia y anidamiento seguro para evitar deadlocks de sub-pipelines.
   */
  private async acquireLock(engineId: PipelineEngineId, timeoutMs = 30000): Promise<number> {
    const now = Date.now();
    const effectiveTimeout = Math.max(5000, Math.min(timeoutMs, 120000));

    // 1. Re-entrancia: Si el motor actual ya posee el candado o es una sub-tarea delegada (edge -> local)
    if (this.isLocked && (this.activeExecutingEngine === engineId || (this.activeExecutingEngine === 'edge' && engineId === 'local'))) {
      this.lockDepth++;
      return this.activeLockToken;
    }

    // 2. Auto-liberación de candados estancados si superaron ampliamente la ventana segura
    if (this.isLocked && this.activeExecutingEngine && this.activeLockStartedAt > 0) {
      const heldDuration = now - this.activeLockStartedAt;
      if (heldDuration > Math.max(effectiveTimeout, 45000)) {
        console.warn(`⚠️ [PipelineMutex] Motor '${this.activeExecutingEngine}' retuvo candado por ${heldDuration}ms. Desbloqueo preventivo.`);
        this.isLocked = false;
        this.activeExecutingEngine = null;
        this.lockDepth = 0;
        this.activeLockStartedAt = 0;
      }
    }

    if (!this.isLocked) {
      this.isLocked = true;
      this.lockDepth = 1;
      this.activeLockToken = this.nextLockToken++;
      this.activeLockStartedAt = Date.now();
      this.activeExecutingEngine = engineId;
      const stateObj = this.states.get(engineId);
      if (stateObj) {
        stateObj.state = 'running';
        stateObj.lastActiveTimestamp = Date.now();
      }
      this.notifyListeners();
      return this.activeLockToken;
    }

    // Limitar cola de espera con margen holgado para ejecución multi-proveedor
    if (this.queue.length >= 16) {
      const oldest = this.queue.shift();
      if (oldest) {
        clearTimeout(oldest.timeoutId);
        oldest.reject(new Error(`[PipelineMutex] Cola saturada. Descartando petición obsoleta para '${oldest.engineId}'.`));
      }
    }

    return new Promise<number>((resolve, reject) => {
      let settled = false;
      const entryResolve = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        this.isLocked = true;
        this.lockDepth = 1;
        this.activeLockToken = this.nextLockToken++;
        this.activeLockStartedAt = Date.now();
        this.activeExecutingEngine = engineId;
        const stateObj = this.states.get(engineId);
        if (stateObj) {
          stateObj.state = 'running';
          stateObj.lastActiveTimestamp = Date.now();
        }
        this.notifyListeners();
        resolve(this.activeLockToken);
      };

      const timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.queue = this.queue.filter(q => q.resolve !== entryResolve);

        // Solo forzar liberación si el titular actual realmente excedió el tiempo de espera
        const holderElapsed = this.activeLockStartedAt > 0 ? Date.now() - this.activeLockStartedAt : effectiveTimeout;
        if (this.isLocked && holderElapsed >= effectiveTimeout) {
          this.activeLockToken = this.nextLockToken++;
          this.dispatchNextFromQueue();
        }
        this.notifyListeners();
        reject(new Error(`[PipelineMutex] Timeout esperando candado exclusivo para motor '${engineId}' (${effectiveTimeout}ms)`));
      }, effectiveTimeout);

      this.queue.push({
        engineId,
        resolve: entryResolve,
        reject,
        timeoutId
      });
      this.notifyListeners();
    });
  }

  /**
   * Libera el candado exclusivo validando el token del propietario actual.
   */
  private releaseLock(ownerToken: number): void {
    if (ownerToken !== this.activeLockToken) {
      return;
    }

    if (this.lockDepth > 1) {
      this.lockDepth--;
      return;
    }
    this.lockDepth = 0;

    if (this.activeExecutingEngine) {
      const stateObj = this.states.get(this.activeExecutingEngine);
      if (stateObj) {
        stateObj.state = this.activeExecutingEngine === this.currentSelectedEngine ? 'active' : 'suspended';
      }
    }

    this.dispatchNextFromQueue();
    this.notifyListeners();
  }

  /**
   * Middleware de Ejecución Exclusiva:
   * Garantiza la suspensión estricta de cualquier otro motor durante la inferencia
   * y administra el candado con control de excepciones y latencia.
   */
  public async executeExclusive<T>(
    engineId: PipelineEngineId,
    task: () => Promise<T>,
    options?: { autoSelect?: boolean; timeoutMs?: number; allowNested?: boolean }
  ): Promise<T> {
    const isReentrant = this.isLocked && (
      this.activeExecutingEngine === engineId ||
      options?.allowNested ||
      (this.activeExecutingEngine === 'edge' && engineId === 'local')
    );

    // Conmutar motor seleccionado solo si no hay otros motores activos/en cola
    const canAutoSelect =
      !isReentrant &&
      options?.autoSelect !== false &&
      !this.isLocked &&
      this.queue.length === 0 &&
      this.currentSelectedEngine !== engineId;

    if (canAutoSelect) {
      await this.setSelectedEngine(engineId);
    }

    const startMs = performance.now();
    const lockToken = await this.acquireLock(engineId, options?.timeoutMs ?? 30000);

    try {
      // Asegurar que la tubería esté activa al entrar en ejecución
      const handler = this.lifecycles.get(engineId);
      if (handler) {
        try {
          await Promise.resolve(handler.onResume());
        } catch (e) {}
      }
      const result = await task();
      const latency = Math.round(performance.now() - startMs);
      this.lastGlobalLatencyMs = latency;
      const stateObj = this.states.get(engineId);
      if (stateObj) {
        stateObj.totalExecutions++;
        stateObj.lastLatencyMs = latency;
        stateObj.lastActiveTimestamp = Date.now();
      }
      return result;
    } catch (err) {
      const latency = Math.round(performance.now() - startMs);
      this.lastGlobalLatencyMs = latency;
      const stateObj = this.states.get(engineId);
      if (stateObj) {
        stateObj.lastLatencyMs = latency;
      }
      throw err;
    } finally {
      this.releaseLock(lockToken);
    }
  }

  /**
   * Suspende manualmente un motor específico.
   */
  public async suspendPipeline(engineId: PipelineEngineId, reason = 'Suspensión manual'): Promise<void> {
    const handler = this.lifecycles.get(engineId);
    if (handler) {
      await Promise.resolve(handler.onSuspend());
    }
    const stateObj = this.states.get(engineId);
    if (stateObj) {
      stateObj.state = 'suspended';
      stateObj.suspendedReason = reason;
    }
    this.notifyListeners();
  }

  /**
   * Reanuda manualmente un motor específico.
   */
  public async resumePipeline(engineId: PipelineEngineId): Promise<void> {
    const handler = this.lifecycles.get(engineId);
    if (handler) {
      await Promise.resolve(handler.onResume());
    }
    const stateObj = this.states.get(engineId);
    if (stateObj) {
      stateObj.state = 'active';
      stateObj.suspendedReason = undefined;
      stateObj.lastActiveTimestamp = Date.now();
    }
    this.notifyListeners();
  }

  public getSelectedEngine(): PipelineEngineId {
    return this.currentSelectedEngine;
  }

  public getActiveExecutingEngine(): PipelineEngineId | null {
    return this.activeExecutingEngine;
  }

  public isEngineSuspended(engineId: PipelineEngineId): boolean {
    const state = this.states.get(engineId);
    return state ? state.state === 'suspended' : true;
  }

  public getTelemetryState(): PipelineTelemetryState {
    const pipelineStates: Record<string, SinglePipelineState> = {};
    const suspendedEngines: PipelineEngineId[] = [];
    let executionCount = 0;

    this.states.forEach((val, key) => {
      pipelineStates[key] = { ...val };
      if (val.state === 'suspended') {
        suspendedEngines.push(key);
      }
      executionCount += val.totalExecutions;
    });

    const selectedState = this.states.get(this.currentSelectedEngine);
    const lastExecutionMs = this.lastGlobalLatencyMs || (selectedState ? selectedState.lastLatencyMs : 0);

    return {
      currentSelectedEngine: this.currentSelectedEngine,
      activeExecutingEngine: this.activeExecutingEngine,
      pipelineStates,
      isLocked: this.isLocked,
      queueLength: this.queue.length,
      totalSwitches: this.totalSwitches,
      selectedEngine: this.currentSelectedEngine,
      suspendedEngines,
      executionCount,
      lastExecutionMs
    };
  }

  public subscribe(listener: (state: PipelineTelemetryState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getTelemetryState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    const state = this.getTelemetryState();
    this.listeners.forEach((listener) => {
      try {
        listener(state);
      } catch (e) {
        console.warn("[PipelineMutex] Error en listener:", e);
      }
    });
  }
}

/**
 * Instancia Global Singleton del Middleware de Exclusión Mutua
 */
export const inferencePipelineMutex = new InferencePipelineMutex('local');

/**
 * Decorador de Método TypeScript para Exclusión Mutua de Tuberías
 * Uso en métodos de clase:
 *   @ExclusivePipeline('termux')
 *   public async think(...) { ... }
 */
export function ExclusivePipeline(engineId: PipelineEngineId, options?: { timeoutMs?: number }) {
  return function (
    _target: any,
    _propertyKey: string,
    descriptor: PropertyDescriptor
  ) {
    const originalMethod = descriptor.value;
    descriptor.value = async function (...args: any[]) {
      return await inferencePipelineMutex.executeExclusive(
        engineId,
        () => originalMethod.apply(this, args),
        options
      );
    };
    return descriptor;
  };
}
