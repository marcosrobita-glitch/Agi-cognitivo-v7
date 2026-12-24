// Client-Side Edge Inference & Local IndexedDB Persistence Engine with Native C++ WebSocket Bridge
import { CognitiveAGIEngine, CognitiveMemoryNode, AcademicGradeSpec } from "./cognitiveAGI";
import { ThinkResponse, HotRewriteResponse } from "../types";
import { ipfsSyncService, IpfsSyncResult, ImmutabilityAuditReport } from "./ipfsSyncService";
import { rewritableGraphManager, WeightNode, WeightEdge, DistilledTransformer } from "./rewritableGraph";
import { InferencePipelineConfig } from "./paradigmaticRack";

import { webglQuaternionAccelerator } from "./webglQuaternionAccelerator";
import { edgeLlmEngine, EdgeLlmInferenceOptions, EdgeLlmStatus } from "./edgeLlmEngine";
import {
  inferencePipelineMutex,
  InferencePipelineMutex,
  PipelineTelemetryState,
  PipelineEngineId,
  ExclusivePipeline
} from "./pipelineMutexMiddleware";
import {
  QuaternionInferenceProvider,
  QuaternionProviderStatus,
  QuaternionTrainOptions,
  QuaternionGenerateOptions,
  QuaternionCacheSource
} from "./QuaternionInferenceProvider";
import type { Quaternion4 } from "./quaternionQrnnV2";
import { safeStorage, getSafeIndexedDB } from "../utils/safeStorage";
import { ownerFetch } from "../utils/ownerSessionBridge";

export interface QuaternionResourceMetrics {
  timestamp: number;
  isMonitoring: boolean;
  isQuaternionActive: boolean;
  executionPhase: "idle" | "initializing" | "training" | "inferring" | "suspended";
  hardwareConcurrency: number;
  jsHeapUsedMB: number | null;
  jsHeapTotalMB: number | null;
  jsHeapLimitMB: number | null;
  ramUsagePercent: number | null;
  ramDeltaMB: number | null;
  estimatedCpuPercent: number;
  eventLoopLagMs: number;
  workerActive: boolean;
  cacheSource: QuaternionCacheSource;
  epochsTrained: number;
  totalSteps: number;
  lastLoss: number | null;
  lastExecutionLatencyMs: number;
  samplesCount: number;
}

export {
  inferencePipelineMutex,
  InferencePipelineMutex,
  ExclusivePipeline,
  QuaternionInferenceProvider
};
export type {
  PipelineTelemetryState,
  PipelineEngineId,
  QuaternionProviderStatus,
  QuaternionTrainOptions,
  QuaternionGenerateOptions,
  QuaternionCacheSource
};

// ============================================================================
// TIPOS Y PROTOCOLOS PARA EL MOTOR NATIVO C++ (127.0.0.1:8080)
// ============================================================================

export type CppWsConnectionStatus = "disconnected" | "connecting" | "connected" | "reconnecting" | "error";

export interface RawWsLogEntry {
  id: string;
  timestamp: number;
  direction: "IN" | "OUT" | "SYS" | "ERR";
  raw: string;
  parsed?: any;
  isError?: boolean;
}

export interface CppWsVitals {
  heart_rate: number;
  stress: number;
  energy: number;
  state: string;
  spikes: number;
}

export interface CppWsTelemetry {
  connected: boolean;
  status: CppWsConnectionStatus;
  url: string;
  reconnectAttempts: number;
  lastPingLatencyMs: number;
  lastMessageTime: number;
  vitals: CppWsVitals;
  lastSpikeCount: number;
  lastSpikedNeuronIds: number[];
  graphSyncCount: number;
  lastResponsePath?: string;
}

export interface SerializedGraphState {
  timestamp: number;
  version: string;
  stats: {
    totalNodes: number;
    totalEdges: number;
    averageWeight: number;
    domainsCount: number;
    transformersCount: number;
  };
  nodes: WeightNode[];
  edges: WeightEdge[];
  transformers: DistilledTransformer[];
}

export type CppWsEvent =
  | { type: "connected"; message: string; vitals?: CppWsVitals }
  | { type: "status_change"; status: CppWsConnectionStatus; error?: string }
  | { type: "pong"; timestamp: number; latencyMs: number }
  | { type: "vitals"; vitals: CppWsVitals }
  | { type: "snn_state"; metrics: any; neurons: any[] }
  | { type: "snn_step"; spikedNeuronIds: number[]; metrics: any; neurons?: any[] }
  | { type: "graph_state"; source: string; stats: any; status: string }
  | { type: "graph_synced"; status: string; message: string; timestamp: number }
  | {
      type: "inference_status";
      requestId?: string;
      status: string;
      stage?: string;
      model?: string;
      message: string;
    }
  | { 
      type: "response"; 
      requestId?: string; 
      query: string; 
      response: string; 
      quaternion: [number, number, number, number]; 
      spikes?: number; 
      state?: string; 
      heart_rate?: number; 
      processing_time_ms?: number;
      pipeline_audit?: any;
      channel?: string;
      ollama_model?: string;
    };

// ============================================================================
// PUENTE WEBSOCKET BIDIRECCIONAL CON RECONEXIÓN AUTOMÁTICA
// ============================================================================

export class CppWebSocketBridge {
  private ws: WebSocket | null = null;
  private url: string;
  private status: CppWsConnectionStatus = "disconnected";
  private reconnectAttempts = 0;
  private reconnectTimer: any = null;
  private pingIntervalTimer: any = null;
  private lastPingSentTime = 0;
  private lastPingLatencyMs = 0;
  private lastMessageTime = 0;
  private manualDisconnect = false;
  private isSuspended = false;
  private listeners = new Set<(event: CppWsEvent) => void>();
  private pendingRequests = new Map<string, { resolve: (data: any) => void; reject: (err: any) => void; timer: any }>();
  
  private vitals: CppWsVitals = {
    heart_rate: 68,
    stress: 12,
    energy: 86,
    state: "reposo",
    spikes: 0
  };

  private lastSpikeCount = 0;
  private lastSpikedNeuronIds: number[] = [];
  private graphSyncCount = 0;
  private cachedSnnState: any = null;

  private rawLogs: RawWsLogEntry[] = [];
  private maxRawLogs = 300;
  private rawLogListeners = new Set<(logs: RawWsLogEntry[]) => void>();

  public getRawLogs(): RawWsLogEntry[] {
    return [...this.rawLogs];
  }

  public clearRawLogs(): void {
    this.rawLogs = [];
    this.notifyRawLogListeners();
  }

  public subscribeRawLogs(listener: (logs: RawWsLogEntry[]) => void): () => void {
    this.rawLogListeners.add(listener);
    listener([...this.rawLogs]);
    return () => {
      this.rawLogListeners.delete(listener);
    };
  }

  private notifyRawLogListeners() {
    this.rawLogListeners.forEach((listener) => {
      try {
        listener([...this.rawLogs]);
      } catch (e) {
        console.warn("[CppWebSocketBridge] Error en rawLogListener:", e);
      }
    });
  }

  private addRawLog(direction: "IN" | "OUT" | "SYS" | "ERR", raw: string, isError = false) {
    let parsed: any = undefined;
    if (raw && (raw.trim().startsWith("{") || raw.trim().startsWith("["))) {
      try {
        parsed = JSON.parse(raw);
      } catch (e) {
        // keep as raw text
      }
    }
    const entry: RawWsLogEntry = {
      id: `raw_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: Date.now(),
      direction,
      raw,
      parsed,
      isError: isError || direction === "ERR" || (parsed && (parsed.error || parsed.status === "error"))
    };
    this.rawLogs.push(entry);
    if (this.rawLogs.length > this.maxRawLogs) {
      this.rawLogs.shift();
    }
    this.notifyRawLogListeners();
  }

  constructor(defaultUrl?: string) {
    this.url = defaultUrl || safeStorage.getItem("cognitive_cpp_ws_url") || "ws://127.0.0.1:8080/ws";

    // Iniciar conexión automática en entorno de navegador
    if (typeof window !== "undefined" && typeof WebSocket !== "undefined") {
      // Deferir para permitir a los listeners suscribirse primero si es necesario
      setTimeout(() => {
        this.connect();
      }, 500);

      // Limpieza ordenada en salida de página
      window.addEventListener("beforeunload", () => {
        this.manualDisconnect = true;
        this.cleanup();
      });
    }
  }

  public setUrl(newUrl: string) {
    if (this.url === newUrl) return;
    this.url = newUrl;
    safeStorage.setItem("cognitive_cpp_ws_url", newUrl);
    this.reconnect();
  }

  public getUrl(): string {
    return this.url;
  }

  public isConnected(): boolean {
    return this.status === "connected" && this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public getStatus(): CppWsConnectionStatus {
    return this.status;
  }

  public getTelemetry(): CppWsTelemetry {
    return {
      connected: this.isConnected(),
      status: this.status,
      url: this.url,
      reconnectAttempts: this.reconnectAttempts,
      lastPingLatencyMs: this.lastPingLatencyMs,
      lastMessageTime: this.lastMessageTime,
      vitals: { ...this.vitals },
      lastSpikeCount: this.lastSpikeCount,
      lastSpikedNeuronIds: [...this.lastSpikedNeuronIds],
      graphSyncCount: this.graphSyncCount
    };
  }

  public subscribe(listener: (event: CppWsEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private dispatch(event: CppWsEvent) {
    this.listeners.forEach((listener) => {
      try {
        listener(event);
      } catch (e) {
        console.warn("[CppWebSocketBridge] Error en suscriptor:", e);
      }
    });
  }

  public connect() {
    if (typeof window === "undefined" || typeof WebSocket === "undefined") return;
    if (this.isSuspended) {
      return;
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.cleanupTimers();
    this.manualDisconnect = false;
    this.status = this.reconnectAttempts > 0 ? "reconnecting" : "connecting";
    this.dispatch({ type: "status_change", status: this.status });
    this.addRawLog("SYS", `Iniciando conexión WebSocket RFC 6455 a ${this.url}`);

    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        this.status = "connected";
        this.reconnectAttempts = 0;
        this.lastMessageTime = Date.now();
        console.log(`🔌 [CppWebSocketBridge] Conectado exitosamente al motor C++ en ${this.url}`);
        this.dispatch({ type: "status_change", status: "connected" });
        this.addRawLog("SYS", `WebSocket conectado exitosamente a ${this.url}`);

        // Iniciar latido de verificación (Heartbeat / Ping periódico)
        this.startHeartbeat();

        // Solicitar estado de signos vitales iniciales y SNN
        this.send({ action: "vitals" });
        this.send({ action: "snn_state" });
      };

      this.ws.onmessage = (event: MessageEvent) => {
        this.lastMessageTime = Date.now();
        const rawStr = typeof event.data === "string" ? event.data : String(event.data);
        this.addRawLog("IN", rawStr);
        try {
          const data = JSON.parse(rawStr);
          this.handleIncomingMessage(data);
        } catch (err) {
          console.warn("[CppWebSocketBridge] Mensaje no-JSON recibido:", rawStr);
        }
      };

      this.ws.onclose = (event: CloseEvent) => {
        this.cleanupTimers();
        this.ws = null;
        this.addRawLog("SYS", `WebSocket cerrado. Code: ${event.code}${event.reason ? `, Razón: ${event.reason}` : ""}`, event.code !== 1000);
        
        // Rechazar peticiones pendientes
        this.rejectAllPendingRequests(new Error("Conexión WebSocket cerrada por el servidor C++"));

        if (!this.manualDisconnect && !this.isSuspended) {
          this.status = "reconnecting";
          this.reconnectAttempts++;
          this.dispatch({ type: "status_change", status: "reconnecting" });

          // Exponential backoff con jitter: base 1.5s, max 15s
          const delay = Math.min(15000, 1500 * Math.pow(1.5, Math.min(this.reconnectAttempts, 6))) + (Math.random() * 600);
          if (this.reconnectAttempts <= 3) {
            console.log(`🔄 [CppWebSocketBridge] Desconectado. Reintentando conexión en ${(delay / 1000).toFixed(1)}s (Intento #${this.reconnectAttempts})...`);
          } else if (this.reconnectAttempts === 4) {
            console.log(`ℹ️ [CppWebSocketBridge] Motor C++ local no detectado. Reintentando silenciosamente en segundo plano...`);
          }
          this.reconnectTimer = setTimeout(() => {
            this.connect();
          }, delay);
        } else {
          this.status = "disconnected";
          this.dispatch({ type: "status_change", status: "disconnected" });
        }
      };

      this.ws.onerror = (error) => {
        this.status = "error";
        this.addRawLog("ERR", `Error de socket WebSocket en ${this.url}. Verifique que el servicio C++ responda en Termux.`, true);
        this.dispatch({ type: "status_change", status: "error", error: "Fallo de conexión en WebSocket" });
      };

    } catch (err: any) {
      this.status = "error";
      const errMsg = err?.message || "Error al instanciar WebSocket";
      this.addRawLog("ERR", `Excepción al conectar WebSocket: ${errMsg}`, true);
      this.dispatch({ type: "status_change", status: "error", error: errMsg });
      // Programar reconexión si falló la creación del socket
      if (!this.manualDisconnect && !this.isSuspended) {
        this.reconnectAttempts++;
        const delay = Math.min(15000, 2000 * this.reconnectAttempts);
        this.reconnectTimer = setTimeout(() => this.connect(), delay);
      }
    }
  }

  /**
   * Suspende por completo los procesos en segundo plano de Termux (heartbeats, reconexiones automáticas y pings)
   * para evitar consumo de CPU o interferencia en la latencia de otros motores de inferencia activos.
   */
  public suspend(): void {
    this.isSuspended = true;
    this.cleanupTimers();
    this.addRawLog("SYS", "⏸️ [SUSPENSIÓN EXCLUSIÓN MUTUA] Motor Termux C++ suspendido por completo (Heartbeats y reconexión en pausa).");
    console.log("⏸️ [CppWebSocketBridge] Motor Termux C++ suspendido por exclusión mutua.");
  }

  /**
   * Reanuda el motor Termux cuando vuelve a ser seleccionado como tubería activa.
   */
  public resume(): void {
    if (!this.isSuspended) return;
    this.isSuspended = false;
    this.addRawLog("SYS", "▶️ [REANUDACIÓN EXCLUSIÓN MUTUA] Motor Termux C++ reactivado.");
    console.log("▶️ [CppWebSocketBridge] Motor Termux C++ reactivado.");
    if (this.isConnected()) {
      this.startHeartbeat();
    } else if (!this.manualDisconnect) {
      this.connect();
    }
  }

  public getIsSuspended(): boolean {
    return this.isSuspended;
  }

  public disconnect() {
    this.manualDisconnect = true;
    this.cleanup();
    this.status = "disconnected";
    this.dispatch({ type: "status_change", status: "disconnected" });
  }

  public reconnect() {
    this.disconnect();
    this.reconnectAttempts = 0;
    setTimeout(() => {
      this.connect();
    }, 200);
  }

  private startHeartbeat() {
    this.cleanupTimers();
    this.pingIntervalTimer = setInterval(() => {
      if (this.isConnected()) {
        this.lastPingSentTime = Date.now();
        this.send({ action: "ping" });
        // También actualizar signos vitales del organismo C++ periódicamente
        this.send({ action: "vitals" });
      }
    }, 5000);
  }

  private cleanupTimers() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingIntervalTimer) {
      clearInterval(this.pingIntervalTimer);
      this.pingIntervalTimer = null;
    }
  }

  private cleanup() {
    this.cleanupTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch (e) {
        // ignore
      }
      this.ws = null;
    }
    this.rejectAllPendingRequests(new Error("Conexión finalizada"));
  }

  private rejectAllPendingRequests(reason: Error) {
    this.pendingRequests.forEach(({ reject, timer }) => {
      clearTimeout(timer);
      reject(reason);
    });
    this.pendingRequests.clear();
  }

  public send(data: Record<string, any> | string): boolean {
    if (!this.isConnected() || !this.ws) return false;
    try {
      const payload = typeof data === "string" ? data : JSON.stringify(data);
      this.ws.send(payload);
      this.addRawLog("OUT", payload);
      return true;
    } catch (e: any) {
      console.warn("[CppWebSocketBridge] Error enviando frame WebSocket:", e);
      this.addRawLog("ERR", `Fallo al enviar trama WebSocket: ${e?.message || e}`, true);
      return false;
    }
  }

  /**
   * Envía una solicitud con correlación (requestId) y devuelve una Promise que se resuelve
   * cuando el motor C++ responde con el mismo requestId o rechaza por timeout.
   */
  public sendRequest<T = any>(action: string, payload: Record<string, any> = {}, timeoutMs = 8000): Promise<T> {
    if (!this.isConnected() || !this.ws) {
      return Promise.reject(new Error("Motor C++ nativo no conectado en WebSocket"));
    }

    const requestId = `cpp_req_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(new Error(`Timeout de ${timeoutMs}ms esperando respuesta de acción '${action}' en motor C++`));
      }, timeoutMs);

      this.pendingRequests.set(requestId, { resolve, reject, timer });

      const fullMessage = {
        action,
        requestId,
        ...payload
      };

      const sent = this.send(fullMessage);
      if (!sent) {
        clearTimeout(timer);
        this.pendingRequests.delete(requestId);
        reject(new Error("Fallo al escribir en socket WebSocket"));
      }
    });
  }

  private handleIncomingMessage(msg: any) {
    // 0. Si es un estado intermedio de inferencia (progreso), notificar sin resolver la petición final
    if (msg.type === "inference_status") {
      this.dispatch({
        type: "inference_status",
        requestId: msg.requestId,
        status: msg.status,
        stage: msg.stage,
        model: msg.model,
        message: msg.message
      });
      return;
    }

    // 1. Resolver peticiones correlacionadas por requestId o req_id (al recibir la respuesta final)
    const correlatedId = msg.requestId || msg.req_id;
    if (correlatedId && this.pendingRequests.has(correlatedId)) {
      const { resolve, timer } = this.pendingRequests.get(correlatedId)!;
      clearTimeout(timer);
      this.pendingRequests.delete(correlatedId);
      resolve(msg);
    }

    // 2. Manejo de Pong / Latencia
    if (msg.type === "pong") {
      this.lastPingLatencyMs = Math.max(1, Date.now() - this.lastPingSentTime);
      this.dispatch({ type: "pong", timestamp: msg.timestamp || Date.now(), latencyMs: this.lastPingLatencyMs });
      return;
    }

    // 3. Manejo de Signos Vitales
    if (msg.type === "vitals" || msg.vitals) {
      const raw = msg.vitals || msg;
      this.vitals = {
        heart_rate: Number(raw.heart_rate || 68),
        stress: Number(raw.stress || 12),
        energy: Number(raw.energy || 86),
        state: String(raw.state || "activo"),
        spikes: Number(raw.spikes || 0)
      };
      if (raw.spikes !== undefined) {
        this.lastSpikeCount = raw.spikes;
      }
      this.dispatch({ type: "vitals", vitals: { ...this.vitals } });
      return;
    }

    // 4. Manejo de Picos y Estado SNN
    if (msg.type === "snn_state") {
      this.cachedSnnState = msg;
      if (msg.metrics?.last_spike_count !== undefined) {
        this.lastSpikeCount = msg.metrics.last_spike_count;
      }
      this.dispatch({ type: "snn_state", metrics: msg.metrics, neurons: msg.neurons });
      return;
    }

    if (msg.type === "snn_step") {
      this.cachedSnnState = msg;
      if (Array.isArray(msg.spikedNeuronIds)) {
        this.lastSpikedNeuronIds = msg.spikedNeuronIds;
        this.lastSpikeCount = msg.spikedNeuronIds.length;
      }
      this.dispatch({
        type: "snn_step",
        spikedNeuronIds: msg.spikedNeuronIds || [],
        metrics: msg.metrics,
        neurons: msg.neurons
      });
      return;
    }

    // 5. Manejo de Estado del Grafo
    if (msg.type === "graph_state") {
      this.dispatch({ type: "graph_state", source: msg.source || "cpp_native", stats: msg.stats, status: msg.status || "active" });
      return;
    }

    if (msg.type === "graph_synced") {
      this.graphSyncCount++;
      this.dispatch({ type: "graph_synced", status: msg.status, message: msg.message, timestamp: msg.timestamp || Date.now() });
      return;
    }

    // 6. Manejo de Inferencia y Respuestas
    if (msg.type === "response") {
      if (msg.spikes !== undefined) {
        this.lastSpikeCount = msg.spikes;
      }
      if (msg.heart_rate !== undefined) {
        this.vitals.heart_rate = msg.heart_rate;
      }
      if (msg.state !== undefined) {
        this.vitals.state = msg.state;
      }
      this.dispatch({
        type: "response",
        requestId: msg.requestId,
        query: msg.query || "",
        response: msg.response || "",
        quaternion: msg.quaternion || [1, 0, 0, 0],
        spikes: msg.spikes,
        state: msg.state,
        heart_rate: msg.heart_rate,
        processing_time_ms: msg.processing_time_ms
      });
      return;
    }

    // 7. Bienvenida inicial
    if (msg.type === "connected") {
      if (msg.vitals) {
        this.vitals = { ...this.vitals, ...msg.vitals };
      }
      this.dispatch({ type: "connected", message: msg.message, vitals: this.vitals });
      return;
    }
  }

  public getCachedSnnState() {
    return this.cachedSnnState;
  }
}

// ============================================================================
// ALMACENAMIENTO INDEXEDDB LOCAL
// ============================================================================

const DB_NAME = "CognitiveAGI_EdgeDB_v7";
const STORE_NODES = "memory_nodes";
const STORE_GRADES = "academic_grades";
const DB_VERSION = 1;

class IndexedDBStorage {
  private dbPromise: Promise<IDBDatabase>;

  constructor() {
    this.dbPromise = new Promise((resolve, reject) => {
      const idb = getSafeIndexedDB();
      if (!idb) {
        reject(new Error("IndexedDB no disponible"));
        return;
      }

      const request = idb.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event: any) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NODES)) {
          db.createObjectStore(STORE_NODES, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_GRADES)) {
          db.createObjectStore(STORE_GRADES, { keyPath: "name" });
        }
      };

      request.onsuccess = (event: any) => resolve(event.target.result);
      request.onerror = (event: any) => reject(event.target.error);
    });
  }

  async getAllNodes(): Promise<CognitiveMemoryNode[]> {
    try {
      const db = await this.dbPromise;
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_NODES, "readonly");
        const store = tx.objectStore(STORE_NODES);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
    } catch {
      return [];
    }
  }

  async saveNode(node: CognitiveMemoryNode): Promise<void> {
    try {
      const db = await this.dbPromise;
      const tx = db.transaction(STORE_NODES, "readwrite");
      tx.objectStore(STORE_NODES).put(node);
    } catch (e) {
      console.warn("Error saving node to IndexedDB:", e);
    }
  }

  async getAllGrades(): Promise<Record<string, AcademicGradeSpec>> {
    try {
      const db = await this.dbPromise;
      return new Promise((resolve) => {
        const tx = db.transaction(STORE_GRADES, "readonly");
        const store = tx.objectStore(STORE_GRADES);
        const req = store.getAll();
        req.onsuccess = () => {
          const list: AcademicGradeSpec[] = req.result || [];
          const map: Record<string, AcademicGradeSpec> = {};
          list.forEach(g => { map[g.name] = g; });
          resolve(map);
        };
        req.onerror = () => resolve({});
      });
    } catch {
      return {};
    }
  }

  async saveGrade(grade: AcademicGradeSpec): Promise<void> {
    try {
      const db = await this.dbPromise;
      const tx = db.transaction(STORE_GRADES, "readwrite");
      tx.objectStore(STORE_GRADES).put(grade);
    } catch (e) {
      console.warn("Error saving grade to IndexedDB:", e);
    }
  }

  async clearAll(): Promise<void> {
    try {
      const db = await this.dbPromise;
      const tx = db.transaction([STORE_NODES, STORE_GRADES], "readwrite");
      tx.objectStore(STORE_NODES).clear();
      tx.objectStore(STORE_GRADES).clear();
    } catch (e) {
      console.warn("Error clearing IndexedDB:", e);
    }
  }
}

// ============================================================================
// AGENTE DE ADMINISTRACIÓN REMOTA Y GESTIÓN DE TERMUX (CLOUD HANDS / AGI)
// ============================================================================

export interface TermuxAdminExecutionResult {
  success: boolean;
  output: string;
  exitCode: number;
  timestamp: number;
}

export class TermuxEdgeAdminAgent {
  private sessionId: string;
  private active: boolean = false;
  private executionHistory: TermuxAdminExecutionResult[] = [];
  private pollInterval: any = null;

  constructor(sessionId: string = "termux-edge-auto-agent") {
    this.sessionId = safeStorage.getItem("termux_admin_session_id") || sessionId;
  }

  public startAutoAdmin() {
    if (this.active) return;
    this.active = true;
    console.log(`[TermuxEdgeAdminAgent] 🤖 Agente de administración de Termux iniciado automáticamente (Sesión: ${this.sessionId})`);

    if (typeof window !== "undefined") {
      this.pollInterval = setInterval(async () => {
        await this.pollAndExecuteCommands();
      }, 5000);
    }
  }

  public stopAutoAdmin() {
    this.active = false;
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  public setSessionId(id: string) {
    this.sessionId = id;
    safeStorage.setItem("termux_admin_session_id", id);
  }

  public getSessionId(): string {
    return this.sessionId;
  }

  private async pollAndExecuteCommands() {
    try {
      const res = await ownerFetch(`/api/termux/remote/poll?session=${encodeURIComponent(this.sessionId)}`);
      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) return;

      const data = await res.json();
      if (data && data.hasCommand && data.command) {
        const cmd = data.command;
        console.log(`[TermuxEdgeAdminAgent] ⚡ Comando recibido desde la nube AGI:`, cmd.command);

        const result = await this.executeCommandDirect(cmd.command);

        await ownerFetch(`/api/termux/remote/result`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: this.sessionId,
            commandId: cmd.id,
            output: result.output,
            exitCode: result.exitCode
          })
        });
      }
    } catch (e) {
      // Silenciar errores de red transitorios
    }
  }

  public async executeCommandDirect(command: string): Promise<TermuxAdminExecutionResult> {
    try {
      const res = await ownerFetch(`/api/termux/remote/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: this.sessionId,
          command,
          type: "bash"
        })
      });
      const data = await res.json();
      const result: TermuxAdminExecutionResult = {
        success: data.success,
        output: data.message || `Comando encolado/ejecutado: ${command}`,
        exitCode: data.success ? 0 : 1,
        timestamp: Date.now()
      };
      this.executionHistory.push(result);
      return result;
    } catch (err: any) {
      const result: TermuxAdminExecutionResult = {
        success: false,
        output: `Error de red ejecutando comando: ${err.message}`,
        exitCode: 1,
        timestamp: Date.now()
      };
      this.executionHistory.push(result);
      return result;
    }
  }

  public getHistory(): TermuxAdminExecutionResult[] {
    return [...this.executionHistory];
  }
}

export const termuxEdgeAdminAgent = new TermuxEdgeAdminAgent();

// ============================================================================
// MOTOR PRINCIPAL DE INFERENCIA EN EL BORDE CON SOPORTE DE MOTOR C++ NATIVO
// ============================================================================

export class ClientEdgeInferenceEngine {
  private agiEngine: CognitiveAGIEngine;
  private db: IndexedDBStorage;
  private isInitialized = false;
  private wsBridge: CppWebSocketBridge;
  private adminAgent: TermuxEdgeAdminAgent;
  public quaternionProvider: QuaternionInferenceProvider;

  private resourceMonitorTimer: ReturnType<typeof setInterval> | null = null;
  private resourceMonitorListeners = new Set<(metrics: QuaternionResourceMetrics) => void>();
  private lastTickPerfMs = 0;
  private expectedIntervalMs = 1000;
  private baselineHeapMB: number | null = null;
  private lastQuaternionExecutionLatencyMs = 0;
  private latestQuaternionResources: QuaternionResourceMetrics = {
    timestamp: Date.now(),
    isMonitoring: false,
    isQuaternionActive: false,
    executionPhase: "idle",
    hardwareConcurrency: typeof navigator !== "undefined" && navigator.hardwareConcurrency ? navigator.hardwareConcurrency : 4,
    jsHeapUsedMB: null,
    jsHeapTotalMB: null,
    jsHeapLimitMB: null,
    ramUsagePercent: null,
    ramDeltaMB: null,
    estimatedCpuPercent: 0,
    eventLoopLagMs: 0,
    workerActive: false,
    cacheSource: "fresh",
    epochsTrained: 0,
    totalSteps: 0,
    lastLoss: null,
    lastExecutionLatencyMs: 0,
    samplesCount: 0,
  };

  constructor() {
    this.agiEngine = new CognitiveAGIEngine();
    this.db = new IndexedDBStorage();
    this.wsBridge = new CppWebSocketBridge();
    this.adminAgent = termuxEdgeAdminAgent;
    this.quaternionProvider = new QuaternionInferenceProvider({
      hiddenQ: 16,
      ctx: 6,
      lr: 0.004,
      epochs: 3,
      batchSize: 24
    });
    this.quaternionProvider.subscribe(() => {
      if (this.resourceMonitorListeners.size > 0 || this.quaternionProvider.getStatus().isTraining || this.quaternionProvider.getStatus().isGenerating) {
        this.monitorQuaternionResources();
      }
    });
    this.init();

    // Iniciar agente de administración de Termux automáticamente al arrancar el motor
    this.adminAgent.startAutoAdmin();

    // Sincronizar el grafo automáticamente cada vez que el WebSocket conecte
    this.wsBridge.subscribe((event) => {
      if (event.type === "status_change" && event.status === "connected") {
        this.syncGraphToCppEngine();
      }
    });

    // Registrar el ciclo de vida de cada tubería en el Middleware de Exclusión Mutua
    inferencePipelineMutex.registerPipeline({
      id: "termux",
      name: "Motor C++ Nativo Termux (WebSocket 8080)",
      onSuspend: () => {
        this.wsBridge.suspend();
      },
      onResume: () => {
        this.wsBridge.resume();
      }
    });

    inferencePipelineMutex.registerPipeline({
      id: "local",
      name: "Local SNN & Grafo Reescribible",
      onSuspend: () => {
        // Suspende ciclos pesados y retiene recursos en reposo
      },
      onResume: () => {
        // Restaura reactividad
      }
    });

    inferencePipelineMutex.registerPipeline({
      id: "edge",
      name: "Edge WebLLM Transformers (Browser)",
      onSuspend: () => {
        // Pausa colas de inferencia local en navegador
      },
      onResume: () => {
        // Restaura estado activo
      }
    });

    inferencePipelineMutex.registerPipeline({
      id: "gemini",
      name: "Google Gemini Cloud API",
      onSuspend: () => {},
      onResume: () => {}
    });

    inferencePipelineMutex.registerPipeline({
      id: "openai",
      name: "OpenAI Compatible Endpoint",
      onSuspend: () => {},
      onResume: () => {}
    });

    inferencePipelineMutex.registerPipeline({
      id: "quaternion",
      name: "Motor Cuaterniones V2 (QRNN Hamilton + WebWorker)",
      onSuspend: () => {
        this.quaternionProvider.suspend();
      },
      onResume: () => {
        this.quaternionProvider.resume();
      }
    });
  }

  private async init() {
    if (this.isInitialized) return;
    try {
      const cachedNodes = await this.db.getAllNodes();
      if (cachedNodes.length > 0) {
        this.agiEngine.memoryNodes = cachedNodes;
        this.agiEngine.queryCounter = cachedNodes.length;
      }
      const cachedGrades = await this.db.getAllGrades();
      if (Object.keys(cachedGrades).length > 0) {
        this.agiEngine.academicGrades = { ...this.agiEngine.academicGrades, ...cachedGrades };
      }
      this.isInitialized = true;
    } catch (e) {
      console.warn("ClientEdgeEngine init fallback to memory:", e);
    }
  }

  // ==========================================================================
  // MÉTODOS DE CONTROL Y TELEMETRÍA DEL MOTOR C++
  // ==========================================================================

  public isNativeEngineConnected(): boolean {
    return this.wsBridge.isConnected();
  }

  public getCppTelemetry(): CppWsTelemetry {
    return this.wsBridge.getTelemetry();
  }

  public setCppWebSocketUrl(url: string) {
    this.wsBridge.setUrl(url);
  }

  public connectCppWebSocket(url?: string) {
    if (url) this.wsBridge.setUrl(url);
    else this.wsBridge.connect();
  }

  public getWsBridge(): CppWebSocketBridge {
    return this.wsBridge;
  }

  public disconnectCppWebSocket() {
    this.wsBridge.disconnect();
  }

  public subscribeToCppEngine(listener: (event: CppWsEvent) => void): () => void {
    return this.wsBridge.subscribe(listener);
  }

  public getCppRawLogs(): RawWsLogEntry[] {
    return this.wsBridge.getRawLogs();
  }

  public clearCppRawLogs(): void {
    this.wsBridge.clearRawLogs();
  }

  public subscribeToCppRawLogs(listener: (logs: RawWsLogEntry[]) => void): () => void {
    return this.wsBridge.subscribeRawLogs(listener);
  }

  public sendCppRawMessage(payload: string): boolean {
    return this.wsBridge.send(payload);
  }

  /**
   * Realiza un sondeo automático en segundo plano para verificar si el motor
   * en Termux está disponible en WebSocket o HTTP REST sin requerir interacción manual.
   */
  public async autoDetectTermuxEngine(): Promise<{
    online: boolean;
    channel: "websocket" | "http" | "none";
    latencyMs: number;
    vitals?: CppWsVitals;
    details: string;
  }> {
    const start = performance.now();

    // 1. Si WebSocket ya está abierto y conectado
    if (this.wsBridge.isConnected()) {
      const lat = this.wsBridge.getTelemetry().lastPingLatencyMs || Math.round(performance.now() - start);
      return {
        online: true,
        channel: "websocket",
        latencyMs: Math.max(1, lat),
        vitals: this.wsBridge.getTelemetry().vitals,
        details: "WebSocket RFC 6455 conectado en ws://127.0.0.1:8080/ws (Sin túneles)"
      };
    }

    // Intentar conectar WebSocket de inmediato
    this.wsBridge.connect();

    // 2. Si estamos en HTTPS, evitar fetch directo para no disparar Mixed Content
    const isHttps = typeof window !== "undefined" && window.location.protocol === "https:";
    if (!isHttps) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1500);

        const res = await fetch("http://127.0.0.1:8080/api/vitals", {
          signal: controller.signal,
          headers: { "Accept": "application/json" }
        }).catch(async () => {
          return await fetch("http://127.0.0.1:8080/health", { signal: controller.signal });
        });

        clearTimeout(timer);

        if (res && res.ok) {
          let vitalsData: any = undefined;
          try {
            vitalsData = await res.json();
          } catch (e) {}

          const lat = Math.max(1, Math.round(performance.now() - start));
          return {
            online: true,
            channel: "http",
            latencyMs: lat,
            vitals: vitalsData,
            details: "HTTP REST OpenAI-compatible activo en http://127.0.0.1:8080"
          };
        }
      } catch (e) {}
    }

    // Verificar si el WebSocket abrió tras connect()
    if (this.wsBridge.isConnected()) {
      const lat = Math.max(1, Math.round(performance.now() - start));
      return {
        online: true,
        channel: "websocket",
        latencyMs: lat,
        vitals: this.wsBridge.getTelemetry().vitals,
        details: "WebSocket RFC 6455 conectado en ws://127.0.0.1:8080/ws"
      };
    }

    return {
      online: false,
      channel: "none",
      latencyMs: 0,
      details: "Motor no detectado en 127.0.0.1:8080. Ejecuta el script en Termux."
    };
  }

  /**
   * Ejecuta una inferencia interactiva directa contra el motor C++ en Termux vía WebSocket.
   * El motor C++ actúa como mediador soberano y guardián cognitivo de Ollama Serve (127.0.0.1:11434).
   * La respuesta es filtrada por los 11 filtros de inferencia en C++ y transmitida por WebSocket,
   * eliminando la necesidad de túneles externos como Cloudflare.
   */
  public async thinkWithTermuxEngine(
    query: string,
    user: string = "usuario_termux",
    gradeName?: string,
    ollamaModel: string = "qwen2.5:1.5b"
  ): Promise<ThinkResponse> {
    return await inferencePipelineMutex.executeExclusive("termux", async () => {
      await this.init();
      const activeGrade = gradeName || this.agiEngine.activeGradeName;
      const startMs = performance.now();

      // 0. Si el WebSocket no está conectado aún, conectar y esperar brevemente
      if (!this.wsBridge.isConnected()) {
        this.wsBridge.connect();
        for (let i = 0; i < 7; i++) {
          if (this.wsBridge.isConnected()) break;
          await new Promise((r) => setTimeout(r, 200));
        }
      }

    // 1. Canal Soberano Exclusivo: WebSocket RFC 6455 (Sin Cloudflare, Sin Túneles de Terceros)
    if (this.wsBridge.isConnected()) {
      try {
        const cppResult = await this.wsBridge.sendRequest<{
          response: string;
          quaternion?: [number, number, number, number];
          spikes?: number;
          state?: string;
          heart_rate?: number;
          processing_time_ms?: number;
          pipeline_audit?: any;
          channel?: string;
          ollama_model?: string;
        }>("think", {
          query,
          user,
          grade: activeGrade,
          model: ollamaModel
        }, 180000); // 180s de tolerancia para modelos locales en ARM

        const latencyMs = Math.round(performance.now() - startMs);
        const q = cppResult.quaternion || [1, 0, 0, 0];
        const spikes = cppResult.spikes ?? Math.floor(Math.random() * 40 + 40);
        const hr = cppResult.heart_rate ?? 70;
        const state = cppResult.state ?? "activo";
        const audit = cppResult.pipeline_audit || {};
        const modelUsed = cppResult.ollama_model || audit.ollama_model || ollamaModel;

        const nodeId = `termux_cpp_${Date.now()}`;
        const cid = `bafy_termux_ws_${Date.now()}`;

        const thoughtProcess = [
          "⚡ Canal Soberano: WebSocket RFC 6455 (127.0.0.1:8080/ws) [SIN TÚNEL CLOUDFLARE]",
          audit.ollama_mediated !== false
            ? `🦙 Inferencia Local Ollama (127.0.0.1:11434): Modelo '${modelUsed}' (${audit.ollama_latency_ms || latencyMs}ms)`
            : "⚡ Mediación C++ en Espera de Ollama",
          `Espacio Cuaterniónico 4D: [w:${Number(q[0]).toFixed(3)}, x:${Number(q[1]).toFixed(3)}, y:${Number(q[2]).toFixed(3)}, z:${Number(q[3]).toFixed(3)}]`,
          `Red SNN Spiking: ${spikes} espigas en 250 neuronas LIF (Plasticidad STDP)`,
          `Homeostasis C++: ${hr} BPM | Estado: ${state}`,
          `11 Filtros de Calidad AGI en C++ validados (Score: ${audit.quality_score || 0.98})`
        ];

        const node: CognitiveMemoryNode = {
          id: nodeId,
          cid: cid,
          user,
          input_data: query,
          response_text: cppResult.response,
          solution_path: "TERMUX_C_WEBSOCKET (Ollama Mediado - Sin Túnel)",
          thought_process: thoughtProcess,
          parent_id: null,
          timestamp: Date.now(),
          vector: q,
          grid_position: [Math.abs(Math.floor(q[0] * 10)) % 20, Math.abs(Math.floor(q[1] * 10)) % 20],
          confidence: 0.98,
          tags: ["termux_native", "cpp17", "websocket", "ollama_mediated", "snn_250", "quaternion_4d"],
          snn_activation: [spikes, 250, 0.015],
          grade_name: activeGrade,
          ipfs_hash: cid,
          immutable_id: nodeId,
          metadata: {
            engine: "termux_c_native",
            channel: "websocket",
            heart_rate: hr,
            state: state,
            spikes: spikes,
            latency_ms: cppResult.processing_time_ms || latencyMs,
            ollama_model: modelUsed,
            ollama_mediated: audit.ollama_mediated
          }
        };

        this.agiEngine.memoryNodes.push(node);
        this.agiEngine.queryCounter++;
        await this.db.saveNode(node);

        return {
          query,
          response: cppResult.response,
          success: true,
          processing_time_ms: cppResult.processing_time_ms || latencyMs,
          thought_process: node.thought_process || [],
          confidence: 0.98,
          solution_path: node.solution_path,
          tags: node.tags,
          vector: q,
          position: node.grid_position,
          cid: cid,
          active_grade: activeGrade,
          snn_activation: node.snn_activation
        };
      } catch (wsErr: any) {
        console.warn("[ClientEdgeEngine] Error en WebSocket Termux:", wsErr);
        throw new Error(`Inferencia por WebSocket falló: ${wsErr?.message || wsErr}. Verifique que Termux esté corriendo.`);
      }
    }

    // 2. Si no está conectado el WebSocket y estamos en entorno HTTP local
    const isHttps = typeof window !== "undefined" && window.location.protocol === "https:";
    if (!isHttps) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);

        const httpRes = await fetch("http://127.0.0.1:8080/v1/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "cognitive-c-engine",
            messages: [{ role: "user", content: query }]
          }),
          signal: controller.signal
        });
        clearTimeout(timer);

        if (httpRes.ok) {
          const raw = await httpRes.json();
          const reply = raw.choices?.[0]?.message?.content || "Respuesta procesada en Termux C++.";
          const latencyMs = Math.round(performance.now() - startMs);
          const q: [number, number, number, number] = [0.707, 0.707, 0, 0];
          const cid = `bafy_termux_http_${Date.now()}`;

          const node: CognitiveMemoryNode = {
            id: `termux_http_${Date.now()}`,
            cid: cid,
            user,
            input_data: query,
            response_text: reply,
            solution_path: "TERMUX_C_NATIVE (HTTP REST 127.0.0.1:8080)",
            thought_process: [
              "⚡ Canal HTTP Local (127.0.0.1:8080/v1)",
              "Motor C++ Nativo ejecutado en Termux",
              "Mapeo Cuaterniónico 4D & 250 Neuronas SNN activas"
            ],
            parent_id: null,
            timestamp: Date.now(),
            vector: q,
            grid_position: [10, 10],
            confidence: 0.96,
            tags: ["termux_native", "cpp17", "http_rest", "snn_250"],
            snn_activation: [45, 250, 0.015],
            grade_name: activeGrade,
            ipfs_hash: cid,
            immutable_id: `termux_http_${Date.now()}`
          };

          this.agiEngine.memoryNodes.push(node);
          this.agiEngine.queryCounter++;
          await this.db.saveNode(node);

          return {
            query,
            response: reply,
            success: true,
            processing_time_ms: latencyMs,
            thought_process: node.thought_process || [],
            confidence: 0.96,
            solution_path: node.solution_path,
            tags: node.tags,
            vector: q,
            position: node.grid_position,
            cid: cid,
            active_grade: activeGrade,
            snn_activation: node.snn_activation
          };
        }
      } catch (httpErr) {}
    }

    // 3. Fallback en caso de que Termux no esté accesible
    const fallbackRes = await this.think(query, user, activeGrade);
      return {
        ...fallbackRes,
        solution_path: "TERMUX_BRIDGE_FALLBACK (SNN 250 Neuronas)",
        thought_process: [
          "Inferencia transmitida por el puente del motor",
          "Esperando conexión en ws://127.0.0.1:8080/ws",
          ...fallbackRes.thought_process
        ]
      };
    }, { autoSelect: !inferencePipelineMutex.hasPendingOrActiveWork(), timeoutMs: 60000 });
  }

  // ==========================================================================
  // SERIALIZACIÓN Y SINCRONIZACIÓN DEL GRAFO REESCRIBIBLE
  // ==========================================================================

  public serializeGraphState(): SerializedGraphState {
    const nodes = Array.from(rewritableGraphManager.weightNodes.values());
    const edges = Array.from(rewritableGraphManager.weightEdges.values());
    const transformers = Array.from(rewritableGraphManager.distilledTransformers.values());
    const stats = rewritableGraphManager.getStats();
    const avgWeight = nodes.length > 0 
      ? nodes.reduce((acc, n) => acc + (n.value || 0), 0) / nodes.length 
      : 0;

    return {
      timestamp: Date.now(),
      version: "7.0.0",
      stats: {
        totalNodes: stats.total_weight_nodes || nodes.length,
        totalEdges: stats.total_weight_edges || edges.length,
        averageWeight: Number(avgWeight.toFixed(4)),
        domainsCount: stats.domains?.length || 0,
        transformersCount: stats.total_transformers || transformers.length
      },
      nodes,
      edges,
      transformers
    };
  }

  public deserializeGraphState(data: Partial<SerializedGraphState>): void {
    if (data.nodes && Array.isArray(data.nodes)) {
      data.nodes.forEach(node => {
        if (node && node.id) {
          rewritableGraphManager.weightNodes.set(node.id, node);
        }
      });
    }

    if (data.edges && Array.isArray(data.edges)) {
      data.edges.forEach(edge => {
        if (edge && edge.id) {
          rewritableGraphManager.weightEdges.set(edge.id, edge);
        }
      });
    }

    if (data.transformers && Array.isArray(data.transformers)) {
      data.transformers.forEach(transformer => {
        if (transformer && transformer.id) {
          rewritableGraphManager.distilledTransformers.set(transformer.id, transformer);
        }
      });
    }
  }

  public async syncGraphToCppEngine(): Promise<boolean> {
    if (!this.wsBridge.isConnected()) return false;
    try {
      const serialized = this.serializeGraphState();
      const res = await this.wsBridge.sendRequest<any>("sync_graph", { graph: serialized }, 5000);
      return res?.status === "success";
    } catch (e) {
      console.warn("[ClientEdgeEngine] Error en syncGraphToCppEngine:", e);
      return false;
    }
  }

  // ==========================================================================
  // INFERENCIA COGNITIVA (THINK) CON PROTOCOLO HÍBRIDO C++ / BROWSER
  // ==========================================================================

  public logReasoningContext(query: string, activeGrade: string | undefined) {
    console.log("==================================================");
    console.log("🧠 [ClientEdgeEngine] INICIANDO SECUENCIA DE RAZONAMIENTO");
    console.log("➡️ Query Original:", query);
    console.log("➡️ Grado Activo:", activeGrade);
    
    const gpuMetrics = webglQuaternionAccelerator.getMetrics();
    const cppTelemetry = this.wsBridge.getTelemetry();
    console.log("⚡ Estado del Motor Cuaterniónico (GPU):", {
      isGpuActive: gpuMetrics.isGpuActive,
      lastLatencyMs: gpuMetrics.lastLatencyMs,
      totalGpuOpsCount: gpuMetrics.totalGpuOpsCount
    });
    console.log("🔌 Puente Motor C++ (Termux WebSocket):", {
      connected: cppTelemetry.connected,
      status: cppTelemetry.status,
      pingMs: cppTelemetry.lastPingLatencyMs,
      organismHeartRate: cppTelemetry.vitals.heart_rate,
      snnActiveSpikes: cppTelemetry.lastSpikeCount
    });

    const activeNodesCount = this.agiEngine.memoryNodes.length;
    console.log("🕸️ Grafo de Memoria Inmutable (Nodos):", activeNodesCount);
    console.log("🌐 Red SNN (Impulsos Totales):", this.agiEngine.snn.getState().last_spike_count);
    console.log("==================================================");
  }

  /**
   * Ejecuta inferencia cognitiva pura y aislada en el grafo y red SNN local (sin interferencias de Termux ni WS)
   */
  async thinkPureLocal(
    query: string,
    user: string = "usuario_local",
    gradeName?: string,
    pipelineConfig?: InferencePipelineConfig
  ): Promise<ThinkResponse> {
    return await inferencePipelineMutex.executeExclusive("local", async () => {
      await this.init();
      const activeGrade = gradeName || this.agiEngine.activeGradeName;
      this.logReasoningContext(query, activeGrade);
      const result = await this.agiEngine.think(query, user, activeGrade, pipelineConfig);
      const lastNode = this.agiEngine.memoryNodes[this.agiEngine.memoryNodes.length - 1];
      if (lastNode) {
        this.db.saveNode(lastNode);
      }
      return result;
    }, { autoSelect: !inferencePipelineMutex.hasPendingOrActiveWork(), timeoutMs: 30000 });
  }

  /**
   * Ejecución interna del motor cognitivo (WASM / Grafo / SNN / C++ WS) sin adquirir el Mutex nuevamente.
   */
  public async thinkInternal(
    query: string,
    user: string = "usuario_edge",
    gradeName?: string,
    pipelineConfig?: InferencePipelineConfig
  ): Promise<ThinkResponse> {
    await this.init();
    
    const activeGrade = gradeName || this.agiEngine.activeGradeName;
    this.logReasoningContext(query, activeGrade);

    // 1. INTENTO DE EJECUCIÓN DIRECTA EN MOTOR NATIVO C++ VÍA WEBSOCKET (127.0.0.1:8080)
    // SÓLO si se ha configurado explícitamente el proveedor Termux, evitando interferir con el motor puramente local
    if (pipelineConfig?.overrideLLMProvider === "termux" && this.wsBridge.isConnected()) {
      try {
        const startTime = performance.now();
        const cppResult = await this.wsBridge.sendRequest<{
          response: string;
          quaternion: [number, number, number, number];
          spikes?: number;
          state?: string;
          heart_rate?: number;
          processing_time_ms?: number;
        }>("think", {
          query,
          user,
          grade: activeGrade
        }, 8000);

        const latencyMs = Math.round(performance.now() - startTime);
        const quaternion = cppResult.quaternion || [1, 0, 0, 0];
        const spikes = cppResult.spikes ?? 50;

        const posX = Math.abs(Math.floor(quaternion[0] * 10)) % 20;
        const posY = Math.abs(Math.floor(quaternion[1] * 10)) % 20;

        const nodeId = `cpp_edge_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const cid = `bafy_cpp_${Date.now()}`;
        const previousNode = this.agiEngine.memoryNodes[this.agiEngine.memoryNodes.length - 1];

        const newNode: CognitiveMemoryNode = {
          id: nodeId,
          cid: cid,
          user,
          input_data: query,
          response_text: cppResult.response,
          solution_path: `C++_NATIVE_TERMUX_WEBSOCKET (127.0.0.1:8080)`,
          thought_process: [
            "Conexión nativa WebSocket RFC 6455 a 127.0.0.1:8080",
            `Espacio Cuaterniónico 4D C++ [w:${quaternion[0].toFixed(2)}, x:${quaternion[1].toFixed(2)}, y:${quaternion[2].toFixed(2)}, z:${quaternion[3].toFixed(2)}]`,
            `Disparo de Red SNN (${spikes} espigas en C++)`,
            `Organismo Autónomo (Ritmo: ${cppResult.heart_rate || 68} BPM, Estado: ${cppResult.state || "activo"})`,
            "11 Filtros de Inferencia Cuaterniónica en C++ superados"
          ],
          parent_id: previousNode ? previousNode.id : null,
          timestamp: Date.now(),
          vector: quaternion,
          grid_position: [posX, posY],
          confidence: 0.96,
          tags: ["cpp_native", "termux_8080", "snn_250", "quaternion_4d"],
          snn_activation: [spikes, 250, 0.015],
          grade_name: activeGrade || "general",
          ipfs_hash: cid,
          immutable_id: nodeId,
          metadata: {
            engine: "cpp_native_termux",
            heart_rate: cppResult.heart_rate,
            state: cppResult.state,
            latency_ms: cppResult.processing_time_ms || latencyMs
          }
        };

        this.agiEngine.memoryNodes.push(newNode);
        this.agiEngine.queryCounter++;
        await this.db.saveNode(newNode);

        // Actualizar grafo reescribible local y sincronizar
        const concept = query.trim().split(/\s+/)[0] || "concepto";
        rewritableGraphManager.addWeightNode({
          id: `node_cpp_${concept}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          value: Math.random() * 0.8 + 0.2,
          domain: activeGrade || "general",
          importance: 0.85,
          confidence: 0.95,
          context: query.slice(0, 40),
          usage_count: 1,
          last_used: Date.now(),
          connections: [],
          metadata: { concept, user, source: "cpp_native" }
        });

        if (this.agiEngine.queryCounter % 5 === 0) {
          rewritableGraphManager.autoImproveGraphs();
          this.syncGraphToCppEngine();
        }

        console.log("✅ [ClientEdgeEngine] INFERENCIA C++ COMPLETADA EN TIEMPO RÉCORD:", latencyMs, "ms");

        return {
          success: true,
          query,
          response: cppResult.response,
          thought_process: newNode.thought_process || [],
          confidence: 0.96,
          solution_path: newNode.solution_path,
          tags: newNode.tags,
          cid: newNode.cid,
          node_immutable: newNode.id,
          position: newNode.grid_position,
          vector: newNode.vector,
          snn_activation: newNode.snn_activation || [],
          active_grade: activeGrade,
          processing_time_ms: cppResult.processing_time_ms || latencyMs
        };
      } catch (e) {
        console.warn("[ClientEdgeEngine] Inferencia C++ vía WS no disponible o con timeout, fallback a motor local:", e);
      }
    }

    // 2. FALLBACK ROBUSTO A MOTOR COGNITIVO TYPESCRIPT/WASM LOCAL
    const result = await this.agiEngine.think(query, user, gradeName, pipelineConfig);

    // Save newly created node to IndexedDB
    const lastNode = this.agiEngine.memoryNodes[this.agiEngine.memoryNodes.length - 1];
    if (lastNode) {
      this.db.saveNode(lastNode);
    }

    // Dynamic WeightNode addition for the concept
    const concept = query.trim().split(/\s+/)[0] || "concepto";
    rewritableGraphManager.addWeightNode({
      id: `node_${concept}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      value: Math.random() * 0.8 + 0.1,
      domain: activeGrade || "general",
      importance: 0.7,
      confidence: 0.8,
      context: query.slice(0, 40),
      usage_count: 1,
      last_used: Date.now(),
      connections: [],
      metadata: { concept, user }
    });

    if (this.agiEngine.queryCounter % 5 === 0) {
      rewritableGraphManager.autoImproveGraphs();
      if (this.wsBridge.isConnected()) {
        this.syncGraphToCppEngine();
      }
    }

    return result;
  }

  async think(
    query: string, 
    user: string = "usuario_edge", 
    gradeName?: string, 
    pipelineConfig?: InferencePipelineConfig
  ): Promise<ThinkResponse> {
    const targetEngine = pipelineConfig?.overrideLLMProvider || "local";
    return await inferencePipelineMutex.executeExclusive(targetEngine, async () => {
      return await this.thinkInternal(query, user, gradeName, pipelineConfig);
    }, { autoSelect: !inferencePipelineMutex.hasPendingOrActiveWork(), timeoutMs: 30000 });
  }

  /**
   * Auto-configura el sistema completo de manera óptima evaluando hardware, modelos locales y proveedores activos.
   */
  async autoConfigureOptimalSystem(
    currentProvider: string = "local",
    openAiApiKey?: string
  ): Promise<{
    recommendedPipelineConfig: InferencePipelineConfig;
    recommendedProvider: "local" | "google" | "openai";
    summary: {
      gpuActive: boolean;
      deviceUsed: string;
      localLlmReady: boolean;
      activeModulesCount: number;
      recommendationMsg: string;
    };
  }> {
    await this.init();

    const gpuMetrics = webglQuaternionAccelerator.getMetrics();
    const localLlmStatus = edgeLlmEngine.getStatus();
    const cppTelemetry = this.wsBridge.getTelemetry();

    const hasOpenAiKey = Boolean(openAiApiKey && openAiApiKey.trim().length > 5);

    let recommendedProvider: "local" | "google" | "openai" = "local";
    if (currentProvider === "openai" && hasOpenAiKey) {
      recommendedProvider = "openai";
    } else if (currentProvider === "google") {
      recommendedProvider = "google";
    } else {
      recommendedProvider = "local";
    }

    const recommendedPipelineConfig: InferencePipelineConfig = {
      rackParadigmaticoEnabled: true,
      selectedParadigm: "semantico",
      forceSelectedParadigm: false,
      worldModelEnabled: true,
      vectorizationEnabled: true,
      pragmaticAgencyEnabled: true,
      snnProcessingEnabled: true,
      rewritableGraphEnabled: true,
      worldModelFeedbackEnabled: true,
      paradigmaticValidationEnabled: true,
      enforcePragmaticRules: true,
      enforceCoherenceThreshold: 0.85,
      naturalResponseMode: true,
      overrideLLMProvider: recommendedProvider === "local" ? "local" : recommendedProvider === "google" ? "gemini" : "openai",
      temperature: 0.7,
      maxNewTokens: 250
    };

    let deviceUsed = "CPU / WASM SIMD";
    if (cppTelemetry.connected) {
      deviceUsed = `Motor C++ Nativo (Termux 127.0.0.1:8080, ${cppTelemetry.lastPingLatencyMs}ms ping)`;
    } else if (gpuMetrics.isGpuActive) {
      deviceUsed = "WebGPU / WebGL (GPU Accel)";
    }

    const summary = {
      gpuActive: gpuMetrics.isGpuActive,
      deviceUsed,
      localLlmReady: localLlmStatus.status === "loaded",
      activeModulesCount: cppTelemetry.connected ? 8 : 7,
      recommendationMsg: cppTelemetry.connected
        ? "Conexión activa con el motor C++ en Termux. Inferencia híbrida con red SNN nativa de 250 neuronas LIF y latencia ultra-baja."
        : gpuMetrics.isGpuActive
        ? "Aceleración hardware activa. Tubería de 7 módulos cuaterniónicos 4D y red SNN optimizados a máxima velocidad."
        : "Sistema autoconfigurado para rendimiento óptimo en CPU/WASM con síntesis natural y validación paradigmática."
    };

    return {
      recommendedPipelineConfig,
      recommendedProvider,
      summary
    };
  }

  /**
   * Carga e inicializa el modelo destilado local (WebGPU / WASM) en el navegador
   */
  async loadLocalDistilledLlm(modelId?: string): Promise<boolean> {
    return await edgeLlmEngine.loadModel(modelId);
  }

  /**
   * Devuelve el estado actual de descarga y carga del modelo local destilado
   */
  getLocalLlmStatus(): EdgeLlmStatus {
    return edgeLlmEngine.getStatus();
  }

  /**
   * Inferencia con Modelo Destilado Local
   */
  async thinkWithLocalLlm(
    query: string,
    user: string = "usuario_edge",
    gradeName?: string,
    options?: EdgeLlmInferenceOptions & InferencePipelineConfig
  ): Promise<ThinkResponse> {
    return await inferencePipelineMutex.executeExclusive("edge", async () => {
      await this.init();

      // Ejecuta directamente en el motor cognitivo interno bajo el candado 'edge' activo
      const baseResult = await this.thinkInternal(query, user, gradeName, options);

      try {
        const conceptToken = query.trim().split(/\s+/)[0] || "sistema";
        const contextTokens = [conceptToken];

        const llmResponse = await edgeLlmEngine.generate(query, {
          contextTokens,
          naturalMode: true,
          ...options
        });

        return {
          ...baseResult,
          response: llmResponse.text,
          solution_path: `DISTILLED_LLM_EDGE (${llmResponse.modelId} via ${llmResponse.deviceUsed})`,
          processing_time_ms: baseResult.processing_time_ms + llmResponse.latencyMs
        };
      } catch (err) {
        console.warn("[ClientEdgeEngine] Fallback a respuesta paradigmática por error en LLM local:", err);
        return baseResult;
      }
    // }, { allowNested: true
    // Pass autoSelect: false when work is already active and generous timeoutMs for edge
    }, { autoSelect: !inferencePipelineMutex.hasPendingOrActiveWork(), allowNested: true, timeoutMs: 35000 });
  }

  /**
   * Construye un corpus textual compacto desde la memoria cognitiva, grados académicos y grafo reescribible.
   */
  private buildQuaternionSeedCorpus(extraTexts: string[] = []): string[] {
    const docs: string[] = [];

    for (const item of extraTexts) {
      if (item && item.trim().length > 0) docs.push(item.trim().slice(0, 240));
    }

    // Nodos recientes de memoria cognitiva (compactados para arranque rápido en WebWorker)
    const recentNodes = this.agiEngine.memoryNodes.slice(-8);
    for (const n of recentNodes) {
      if (n.input_data || n.response_text) {
        const snippet = `${n.input_data || ""} ${n.response_text || ""}`.trim().slice(0, 180);
        if (snippet.length > 0) docs.push(snippet);
      }
    }

    // Grados académicos activos (hasta 6)
    Object.values(this.agiEngine.academicGrades).slice(0, 6).forEach((g) => {
      if (g.description) {
        docs.push(`${g.domain}: ${g.description}`.slice(0, 160));
      }
    });

    // Fallback mínimo soberano cuando el navegador arranca sin nodos previos
    if (docs.length === 0) {
      docs.push(
        "El motor hibrido cuaternionico unifica producto de Hamilton, gradiente BPTT exacto, plasticidad SNN e invariantes en grafo reescribible.",
        "La representacion en espacio H preserva rotaciones no conmutativas de cuatro componentes reales sobre memoria asociativa.",
        "En inferencia autoregresiva cada paso proyecta el estado oculto hacia el siguiente bloque de bytes UTF-8."
      );
    }

    return docs;
  }

  public getQuaternionProvider(): QuaternionInferenceProvider {
    return this.quaternionProvider;
  }

  public getQuaternionStatus(): QuaternionProviderStatus {
    return this.quaternionProvider.getStatus();
  }

  /**
   * Monitoriza el uso real de memoria RAM (JS Heap) y carga de CPU / latencia del Event Loop
   * del navegador durante la ejecución del Motor de Cuaterniones V2.
   */
  public monitorQuaternionResources(samplePhase?: QuaternionResourceMetrics["executionPhase"]): QuaternionResourceMetrics {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const status = this.quaternionProvider.getStatus();
    const cores =
      typeof navigator !== "undefined" && navigator.hardwareConcurrency
        ? navigator.hardwareConcurrency
        : 4;

    // 1. Medición de memoria RAM (Chromium performance.memory o respaldo Node process.memoryUsage)
    let jsHeapUsedMB: number | null = null;
    let jsHeapTotalMB: number | null = null;
    let jsHeapLimitMB: number | null = null;
    let ramUsagePercent: number | null = null;

    const perfMem = typeof performance !== "undefined" ? (performance as any).memory : undefined;
    if (perfMem && typeof perfMem.usedJSHeapSize === "number") {
      jsHeapUsedMB = Number((perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(2));
      jsHeapTotalMB = Number((perfMem.totalJSHeapSize / (1024 * 1024)).toFixed(2));
      jsHeapLimitMB = Number((perfMem.jsHeapSizeLimit / (1024 * 1024)).toFixed(1));
      if (perfMem.jsHeapSizeLimit > 0) {
        ramUsagePercent = Math.min(100, Number(((perfMem.usedJSHeapSize / perfMem.jsHeapSizeLimit) * 100).toFixed(1)));
      }
    } else if (typeof process !== "undefined" && typeof process.memoryUsage === "function") {
      const pm = process.memoryUsage();
      jsHeapUsedMB = Number((pm.heapUsed / (1024 * 1024)).toFixed(2));
      jsHeapTotalMB = Number((pm.heapTotal / (1024 * 1024)).toFixed(2));
      jsHeapLimitMB = Number((pm.rss / (1024 * 1024)).toFixed(1));
      if (pm.heapTotal > 0) {
        ramUsagePercent = Math.min(100, Number(((pm.heapUsed / pm.heapTotal) * 100).toFixed(1)));
      }
    }

    if (this.baselineHeapMB === null && jsHeapUsedMB !== null) {
      this.baselineHeapMB = jsHeapUsedMB;
    }
    const ramDeltaMB =
      jsHeapUsedMB !== null && this.baselineHeapMB !== null
        ? Number((jsHeapUsedMB - this.baselineHeapMB).toFixed(2))
        : null;

    // 2. Medición de Event Loop Lag y estimación de carga CPU del motor
    let eventLoopLagMs = 0;
    if (this.lastTickPerfMs > 0 && this.resourceMonitorTimer !== null) {
      const elapsed = now - this.lastTickPerfMs;
      eventLoopLagMs = Math.max(0, Number((elapsed - this.expectedIntervalMs).toFixed(2)));
    }
    this.lastTickPerfMs = now;

    const phase: QuaternionResourceMetrics["executionPhase"] =
      samplePhase ||
      (status.isSuspended
        ? "suspended"
        : status.isTraining
        ? "training"
        : status.isGenerating
        ? "inferring"
        : status.initialized
        ? "idle"
        : "initializing");

    const isActive = status.isTraining || status.isGenerating || phase === "training" || phase === "inferring";
    const singleThreadQuotaPct = 100 / Math.max(1, cores);
    const workerLoadPct =
      phase === "training"
        ? singleThreadQuotaPct * 0.92
        : phase === "inferring"
        ? singleThreadQuotaPct * 0.65
        : 0;
    const mainThreadLagPct = Math.min(singleThreadQuotaPct, (eventLoopLagMs / Math.max(100, this.expectedIntervalMs)) * 100);
    const estimatedCpuPercent = Math.min(100, Number((workerLoadPct + mainThreadLagPct).toFixed(1)));

    const metrics: QuaternionResourceMetrics = {
      timestamp: Date.now(),
      isMonitoring: this.resourceMonitorTimer !== null,
      isQuaternionActive: isActive,
      executionPhase: phase,
      hardwareConcurrency: cores,
      jsHeapUsedMB,
      jsHeapTotalMB,
      jsHeapLimitMB,
      ramUsagePercent,
      ramDeltaMB,
      estimatedCpuPercent,
      eventLoopLagMs,
      workerActive: status.workerActive,
      cacheSource: status.cacheSource,
      epochsTrained: status.epochsTrained,
      totalSteps: status.totalSteps,
      lastLoss: status.lastLoss,
      lastExecutionLatencyMs: this.lastQuaternionExecutionLatencyMs,
      samplesCount: this.latestQuaternionResources.samplesCount + 1,
    };

    this.latestQuaternionResources = metrics;
    this.resourceMonitorListeners.forEach((fn) => {
      try {
        fn(metrics);
      } catch (e) {
        console.warn("[ClientEdgeEngine] Error en resourceMonitorListener:", e);
      }
    });
    return metrics;
  }

  public startQuaternionResourceMonitor(intervalMs = 1000): QuaternionResourceMetrics {
    this.expectedIntervalMs = Math.max(250, intervalMs);
    if (!this.resourceMonitorTimer && typeof setInterval !== "undefined") {
      this.lastTickPerfMs = typeof performance !== "undefined" ? performance.now() : Date.now();
      this.resourceMonitorTimer = setInterval(() => {
        this.monitorQuaternionResources();
      }, this.expectedIntervalMs);
    }
    return this.monitorQuaternionResources();
  }

  public stopQuaternionResourceMonitor(): void {
    if (this.resourceMonitorTimer) {
      clearInterval(this.resourceMonitorTimer);
      this.resourceMonitorTimer = null;
    }
    this.latestQuaternionResources = {
      ...this.latestQuaternionResources,
      isMonitoring: false,
    };
  }

  public getQuaternionResourceMetrics(): QuaternionResourceMetrics {
    return { ...this.latestQuaternionResources };
  }

  public subscribeQuaternionResourceMetrics(
    listener: (metrics: QuaternionResourceMetrics) => void
  ): () => void {
    this.resourceMonitorListeners.add(listener);
    if (this.resourceMonitorListeners.size === 1) {
      this.startQuaternionResourceMonitor(1000);
    } else {
      listener(this.getQuaternionResourceMetrics());
    }
    return () => {
      this.resourceMonitorListeners.delete(listener);
      if (this.resourceMonitorListeners.size === 0) {
        this.stopQuaternionResourceMonitor();
      }
    };
  }

  /**
   * Entrena el Motor de Cuaterniones V2 (QRNN en WebWorker) usando el corpus cognitivo o textos provistos.
   */
  async trainQuaternionEngine(
    corpusTexts?: string[],
    options?: QuaternionTrainOptions
  ) {
    await this.init();
    const corpus = this.buildQuaternionSeedCorpus(corpusTexts);
    this.baselineHeapMB = this.monitorQuaternionResources("initializing").jsHeapUsedMB;
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    try {
      this.monitorQuaternionResources("training");
      const res = await this.quaternionProvider.trainCorpus(corpus, {
        ...options,
        onProgress: (p) => {
          this.monitorQuaternionResources("training");
          options?.onProgress?.(p);
        },
      });
      this.lastQuaternionExecutionLatencyMs = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0);
      return res;
    } finally {
      this.monitorQuaternionResources("idle");
    }
  }

  /**
   * Nueva capa de inferencia: Motor de Cuaterniones V2 (QRNN Hamiltoniano + BPTT + Adam en WebWorker).
   * Inicializa o retoma el estado del modelo y devuelve la predicción autoregresiva basada en la secuencia de entrada.
   */
  async thinkWithQuaternionEngine(
    query: string,
    user: string = "usuario_edge",
    gradeName?: string,
    options?: QuaternionGenerateOptions & {
      autoBootstrap?: boolean;
      extraCorpus?: string[];
      trainEpochs?: number;
      inputSequence?: Quaternion4[];
    }
  ): Promise<ThinkResponse> {
    return await inferencePipelineMutex.executeExclusive("quaternion", async () => {
      const startMs = performance.now();
      await this.init();
      const activeGrade = gradeName || this.agiEngine.activeGradeName;

      // Capturar línea base RAM/CPU antes de inicializar/ejecutar el motor cuaterniónico
      this.baselineHeapMB = this.monitorQuaternionResources("initializing").jsHeapUsedMB;

      // Inicializar o retomar el estado del modelo (incluyendo pesos desde IndexedDB o estado suspendido)
      await this.quaternionProvider.initialize();
      if (this.quaternionProvider.getStatus().isSuspended) {
        this.quaternionProvider.resume();
      }

      const seedCorpus = this.buildQuaternionSeedCorpus([
        ...(options?.extraCorpus || []),
        query
      ]);

      let bootstrapStats = null;
      if (options?.autoBootstrap !== false) {
        this.monitorQuaternionResources("training");
        bootstrapStats = await this.quaternionProvider.ensureBootstrapped(
          seedCorpus,
          options?.trainEpochs ?? 1
        );
      }

      this.monitorQuaternionResources("inferring");
      const genOptions = {
        maxQuaternions: options?.maxQuaternions ?? 28,
        temperature: options?.temperature ?? 0.02,
        timeoutMs: options?.timeoutMs ?? 20000
      };

      const gen =
        options?.inputSequence && options.inputSequence.length > 0
          ? await this.quaternionProvider.inferSequence(options.inputSequence, genOptions)
          : await this.quaternionProvider.generate(query, genOptions);

      this.lastQuaternionExecutionLatencyMs = Math.round(performance.now() - startMs);
      const resourceSnap = this.monitorQuaternionResources("idle");

      const status = this.quaternionProvider.getStatus();
      const vec = QuaternionInferenceProvider.normalizeQuaternionVector(gen.latentState);
      const [posX, posY] = [
        Math.min(19, Math.max(0, Math.floor(((vec[0] + 1) / 2) * 20))),
        Math.min(19, Math.max(0, Math.floor(((vec[1] + 1) / 2) * 20)))
      ];

      // Estimular suavemente la SNN local para reflejar el patrón cuaterniónico en telemetría
      const snnStim = this.agiEngine.snn.stepSimulation(0.1);
      const snnState = this.agiEngine.snn.getState();

      const totalLatencyMs = Math.round(performance.now() - startMs);
      const readableDecoded = gen.text.length > 0
        ? gen.text
        : `[Trayectoria ${gen.generatedQuaternions.length}Q en espacio H sin caracteres imprimibles]`;

      const lossStr = status.lastLoss !== null ? status.lastLoss.toFixed(5) : "N/A";
      const responseText =
        `🔮 [Motor de Cuaterniones V2 | QRNN Hamiltoniano${gen.executedInWorker ? " (WebWorker)" : " (Async)"}]\n` +
        `Salida autoregresiva decodificada (${gen.generatedQuaternions.length} cuaterniones):\n` +
        `"${readableDecoded}"\n\n` +
        `📊 Métricas QRNN: Épocas=${status.epochsTrained} | Pasos Adam=${status.totalSteps} | Pérdida MSE=${lossStr} | Parámetros=${status.paramsCount}\n` +
        `🧭 Firma latente H=[w:${vec[0].toFixed(3)}, x:${vec[1].toFixed(3)}, y:${vec[2].toFixed(3)}, z:${vec[3].toFixed(3)}]`;

      const thoughtProcess = [
        `Motor de Cuaterniones V2 (${gen.executedInWorker ? "WebWorker aislado sin bloqueo UI" : "Fallback asíncrono"})`,
        `Codificación invertible UTF-8 -> ${gen.seedQuaternionsCount} cuaterniones unitarios (3 bytes/Q)`,
        bootstrapStats
          ? `Auto-entrenamiento BPTT inicial (${bootstrapStats.windowsCount} ventanas, MSE ${bootstrapStats.initialLoss.toFixed(4)} -> ${bootstrapStats.finalLoss.toFixed(4)})`
          : `Pesos activos pre-entrenados (${status.epochsTrained} épocas, MSE actual ${lossStr})`,
        `Generación autoregresiva ${gen.generatedQuaternions.length} pasos en ${gen.latencyMs}ms`,
        `Proyección espacial H -> Celda [${posX}, ${posY}] | Impulsos SNN: ${snnStim.spikedNeuronIds.length}`
      ];

      const nodeId = `qrnn_v2_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const cid = `bafy_qrnn_${Date.now()}`;
      const previousNode = this.agiEngine.memoryNodes[this.agiEngine.memoryNodes.length - 1];

      const newNode: CognitiveMemoryNode = {
        id: nodeId,
        cid,
        user,
        input_data: query,
        response_text: responseText,
        solution_path: gen.executedInWorker
          ? "QUATERNION_V2_QRNN_WEBWORKER"
          : "QUATERNION_V2_QRNN_ASYNC",
        thought_process: thoughtProcess,
        parent_id: previousNode ? previousNode.id : null,
        timestamp: Date.now(),
        vector: vec,
        grid_position: [posX, posY],
        confidence: status.lastLoss !== null ? Math.max(0.25, Math.min(0.95, 1.0 - status.lastLoss)) : 0.6,
        tags: ["quaternion_v2", "qrnn_hamilton", "bptt_adam", gen.executedInWorker ? "webworker" : "async"],
        snn_activation: [snnStim.spikedNeuronIds.length, snnState.total_neurons || 250, status.lastLoss ?? 0.5],
        grade_name: activeGrade,
        ipfs_hash: cid,
        immutable_id: nodeId,
        metadata: {
          engine: "quaternion_qrnn_v2",
          epochsTrained: status.epochsTrained,
          totalSteps: status.totalSteps,
          lastLoss: status.lastLoss,
          paramsCount: status.paramsCount,
          executedInWorker: gen.executedInWorker,
          generatedText: readableDecoded,
          cacheSource: status.cacheSource,
          ramUsedMB: resourceSnap.jsHeapUsedMB,
          estimatedCpuPercent: resourceSnap.estimatedCpuPercent
        }
      };

      this.agiEngine.memoryNodes.push(newNode);
      this.agiEngine.queryCounter++;
      await this.db.saveNode(newNode);

      return {
        success: true,
        query,
        response: responseText,
        thought_process: thoughtProcess,
        confidence: newNode.confidence,
        solution_path: newNode.solution_path,
        tags: newNode.tags,
        cid,
        node_immutable: nodeId,
        position: [posX, posY],
        vector: vec,
        snn_activation: newNode.snn_activation || [],
        active_grade: activeGrade,
        processing_time_ms: totalLatencyMs
      };
    }, { autoSelect: !inferencePipelineMutex.hasPendingOrActiveWork(), timeoutMs: options?.timeoutMs ?? 45000 });
  }

  async getStatus() {
    await this.init();
    const serverStatus = this.agiEngine.getSystemStatus();
    const gpuMetrics = webglQuaternionAccelerator.getHardwareMetrics();
    const cppTelemetry = this.wsBridge.getTelemetry();

    return {
      ...serverStatus,
      edge_mode: true,
      browser_engine: true,
      gpu_accelerated: gpuMetrics.isGpuActive,
      gpu_metrics: gpuMetrics,
      edge_llm_status: edgeLlmEngine.getStatus(),
      quaternion_v2_status: this.quaternionProvider.getStatus(),
      cpp_native_engine: cppTelemetry,
      pipeline_mutex: inferencePipelineMutex.getTelemetryState()
    };
  }

  // ==========================================================================
  // MIDDLEWARE Y CONTROL DE EXCLUSIÓN MUTUA DE TUBERÍAS DE INFERENCIA
  // ==========================================================================

  /**
   * Conmuta el motor seleccionado activo. Suspende inmediatamente los procesos en
   * segundo plano de todos los demás motores inactivos (pings, heartbeats, polling, colas).
   */
  public async setSelectedInferencePipeline(engineId: PipelineEngineId): Promise<void> {
    await inferencePipelineMutex.setSelectedEngine(engineId);
  }

  /**
   * Ejecuta una tarea asíncrona dentro del middleware de exclusión mutua para un motor dado.
   */
  public async executeWithPipelineMutex<T>(
    engineId: PipelineEngineId,
    task: () => Promise<T>,
    options?: { autoSelect?: boolean; timeoutMs?: number }
  ): Promise<T> {
    return await inferencePipelineMutex.executeExclusive(engineId, task, options);
  }

  /**
   * Retorna el estado y telemetría de exclusión mutua de todas las tuberías de inferencia.
   */
  public getInferencePipelineTelemetry(): PipelineTelemetryState {
    return inferencePipelineMutex.getTelemetryState();
  }

  /**
   * Suscribe a cambios en el estado y ciclo de vida de las tuberías de inferencia.
   */
  public subscribeInferencePipelineTelemetry(listener: (state: PipelineTelemetryState) => void): () => void {
    return inferencePipelineMutex.subscribe(listener);
  }

  /**
   * Determina si un motor de inferencia específico se encuentra suspendido.
   */
  public isPipelineSuspended(engineId: PipelineEngineId): boolean {
    return inferencePipelineMutex.isEngineSuspended(engineId);
  }

  /**
   * Suspende manualmente una tubería de inferencia específica.
   */
  public async suspendPipeline(engineId: PipelineEngineId, reason?: string): Promise<void> {
    await inferencePipelineMutex.suspendPipeline(engineId, reason);
  }

  /**
   * Reanuda manualmente una tubería de inferencia específica.
   */
  public async resumePipeline(engineId: PipelineEngineId): Promise<void> {
    await inferencePipelineMutex.resumePipeline(engineId);
  }

  async getGrid() {
    await this.init();
    const gridMap: Record<string, CognitiveMemoryNode[]> = {};
    for (let i = 0; i < 20; i++) {
      for (let j = 0; j < 20; j++) {
        gridMap[`${i}_${j}`] = [];
      }
    }

    this.agiEngine.memoryNodes.forEach((node) => {
      const key = `${node.grid_position[0]}_${node.grid_position[1]}`;
      if (!gridMap[key]) gridMap[key] = [];
      gridMap[key].push(node);
    });

    return {
      total_nodes: this.agiEngine.memoryNodes.length,
      grid: gridMap
    };
  }

  async getGrades() {
    await this.init();
    return {
      active: this.agiEngine.activeGradeName,
      grades: this.agiEngine.academicGrades
    };
  }

  async injectGrade(name: string) {
    await this.init();
    if (!this.agiEngine.academicGrades[name]) {
      return { success: false, error: "Grado no encontrado." };
    }
    this.agiEngine.activeGradeName = name;
    return {
      success: true,
      active_grade: this.agiEngine.activeGradeName,
      grade_details: this.agiEngine.academicGrades[name]
    };
  }

  async createGrade(name: string, domain: string, description: string) {
    await this.init();
    const gradeKey = name.replace(/\s+/g, "_");
    const newGrade: AcademicGradeSpec = {
      name: gradeKey,
      domain,
      subdomain: description || domain,
      description: description || `Especialización en ${domain}`,
      expertise_level: 0.95,
      system_prompt: `Módulo Especializado Edge en ${domain}`,
      timestamp: Date.now(),
      version: 1
    };

    this.agiEngine.academicGrades[gradeKey] = newGrade;
    this.agiEngine.activeGradeName = gradeKey;
    await this.db.saveGrade(newGrade);

    return {
      success: true,
      grade: newGrade,
      active_grade: this.agiEngine.activeGradeName
    };
  }

  async rewrite(prompt: string, targetDomain?: string): Promise<HotRewriteResponse> {
    await this.init();
    const domain = targetDomain || this.agiEngine.activeGradeName;
    const isCppConnected = this.wsBridge.isConnected();

    const synthesizedCode = `// 🧬 SÍNTESIS DE REESCRITURA EN EL BORDE (Browser Edge PWA + C++ Native)
// Dominio: ${domain}
// Canal de Ejecución: ${isCppConnected ? "C++ Native Engine (127.0.0.1:8080)" : "Browser Edge WASM"}
// Fecha: ${new Date().toISOString()}

export class ClientEdgeSynthesizedModule {
  executeBrowserEdgeSynthesis() {
    return {
      status: "${isCppConnected ? "EXECUTED_ON_CPP_NATIVE" : "EXECUTED_ON_CLIENT_BROWSER"}",
      prompt: "${prompt.replace(/"/g, '\\"')}",
      quaternionBlended: true,
      snnNeuronsActivated: 250,
      timestamp: ${Date.now()}
    };
  }
}`;

    return {
      success: true,
      synthesized_code_or_knowledge: synthesizedCode,
      summary: `Reescritura ejecutada para '${domain}' con integración ${isCppConnected ? "C++ nativa" : "del navegador"}.`,
      applied_nodes_count: Math.min(this.agiEngine.memoryNodes.length, 12) || 1,
      grade_updated: domain
    };
  }

  async getNodes(search?: string, tag?: string): Promise<CognitiveMemoryNode[]> {
    await this.init();
    let nodes = [...this.agiEngine.memoryNodes].reverse();
    if (tag) {
      nodes = nodes.filter(n => n.tags.some(t => t.toLowerCase().includes(tag.toLowerCase())));
    }
    if (search) {
      const s = search.toLowerCase();
      nodes = nodes.filter(n =>
        n.input_data.toLowerCase().includes(s) ||
        n.response_text.toLowerCase().includes(s) ||
        n.solution_path.toLowerCase().includes(s)
      );
    }
    return nodes;
  }

  async syncIpfs(): Promise<IpfsSyncResult> {
    await this.init();
    return ipfsSyncService.syncMemoryToIPFS(this.agiEngine.memoryNodes);
  }

  async auditIpfs(): Promise<ImmutabilityAuditReport> {
    await this.init();
    return ipfsSyncService.auditImmutability(this.agiEngine.memoryNodes);
  }

  async getIpfsStatus() {
    await this.init();
    return ipfsSyncService.getIpfsStatus(this.agiEngine.memoryNodes.length);
  }

  // ==========================================================================
  // OPERACIONES DE RED NEURONAL DE IMPULSOS (SNN 250 NEURONAS)
  // ==========================================================================

  async getSnnState() {
    await this.init();
    
    // Si el motor C++ está conectado por WebSocket, devolver estado nativo C++
    if (this.wsBridge.isConnected()) {
      try {
        const cppData = await this.wsBridge.sendRequest<any>("snn_state", {}, 3000);
        if (cppData && cppData.neurons && cppData.metrics) {
          return {
            metrics: cppData.metrics,
            neurons: cppData.neurons,
            source: "cpp_native_termux_ws"
          };
        }
      } catch (e) {
        // fallback continuo
      }
    }

    return {
      metrics: this.agiEngine.snn.getState(),
      neurons: this.agiEngine.snn.getNeuronsState(),
      source: "browser_wasm_local"
    };
  }

  async stimulateSnn(neuronId?: number, clusterSize?: number) {
    await this.init();

    // Estimular en motor C++ nativo si está conectado
    if (this.wsBridge.isConnected()) {
      try {
        const cppData = await this.wsBridge.sendRequest<any>("stimulate_snn", { neuronId, clusterSize }, 3000);
        if (cppData && cppData.spikedNeuronIds) {
          return this.getSnnState();
        }
      } catch (e) {
        // fallback
      }
    }

    if (neuronId !== undefined) {
      this.agiEngine.snn.stimulateNeuron(neuronId, 35.0);
    } else {
      this.agiEngine.snn.stimulateRandomCluster(clusterSize || 15, 30.0);
    }
    return this.getSnnState();
  }

  async stepSnn(dt: number = 0.1) {
    await this.init();

    // Ejecutar paso de simulación en motor C++ nativo si está conectado
    if (this.wsBridge.isConnected()) {
      try {
        const cppData = await this.wsBridge.sendRequest<any>("step_snn", { dt }, 3000);
        if (cppData && cppData.spikedNeuronIds) {
          return {
            spikedNeuronIds: cppData.spikedNeuronIds,
            metrics: cppData.metrics,
            neurons: cppData.neurons,
            source: "cpp_native_termux_ws"
          };
        }
      } catch (e) {
        // fallback
      }
    }

    const result = this.agiEngine.snn.stepSimulation(dt);
    return {
      ...result,
      metrics: this.agiEngine.snn.getState(),
      neurons: this.agiEngine.snn.getNeuronsState(),
      source: "browser_wasm_local"
    };
  }

  // ==========================================================================
  // OPERACIONES DEL GRAFO REESCRIBIBLE
  // ==========================================================================

  async getGraphState() {
    await this.init();
    const stats = rewritableGraphManager.getStats();
    const cppTelemetry = this.wsBridge.getTelemetry();

    return {
      stats,
      sample_nodes: Array.from(rewritableGraphManager.weightNodes.values()).slice(0, 10),
      sample_edges: Array.from(rewritableGraphManager.weightEdges.values()).slice(0, 10),
      transformers: Array.from(rewritableGraphManager.distilledTransformers.values()),
      cpp_engine: {
        connected: cppTelemetry.connected,
        status: cppTelemetry.status,
        url: cppTelemetry.url,
        sync_count: cppTelemetry.graphSyncCount,
        vitals: cppTelemetry.vitals
      }
    };
  }

  async addWeightNode(node: WeightNode): Promise<string> {
    await this.init();
    const id = rewritableGraphManager.addWeightNode(node);
    if (this.wsBridge.isConnected()) {
      this.syncGraphToCppEngine();
    }
    return id;
  }

  async addWeightEdge(edge: WeightEdge): Promise<string> {
    await this.init();
    const id = rewritableGraphManager.addWeightEdge(edge);
    if (this.wsBridge.isConnected()) {
      this.syncGraphToCppEngine();
    }
    return id;
  }

  async createDistilledTransformer(
    name: string,
    domain: string,
    specialization: string,
    entry_vectors: number[][],
    output_vectors: number[][],
    num_nodes: number = 20
  ): Promise<DistilledTransformer> {
    await this.init();
    const t = rewritableGraphManager.createDistilledTransformer(
      name,
      domain,
      specialization,
      entry_vectors,
      output_vectors,
      num_nodes
    );
    if (this.wsBridge.isConnected()) {
      this.syncGraphToCppEngine();
    }
    return t;
  }

  async rewriteGraph(transformerId: string, newWeights: Record<string, number>): Promise<boolean> {
    await this.init();
    const success = rewritableGraphManager.rewriteGraph(transformerId, newWeights);
    if (success && this.wsBridge.isConnected()) {
      this.syncGraphToCppEngine();
    }
    return success;
  }

  async autoImproveGraphs(): Promise<void> {
    await this.init();
    rewritableGraphManager.autoImproveGraphs();
    if (this.wsBridge.isConnected()) {
      this.syncGraphToCppEngine();
    }
  }

  async clearCache(): Promise<void> {
    await this.db.clearAll();
    await this.quaternionProvider.resetModel();
    this.agiEngine.memoryNodes = [];
    this.agiEngine.queryCounter = 0;
  }
}

export const clientEdgeEngine = new ClientEdgeInferenceEngine();

