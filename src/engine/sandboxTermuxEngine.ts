import { ChildProcess, execFile, spawn } from "child_process";
import crypto from "crypto";
import fs from "fs";
import http from "http";
import net from "net";
import path from "path";
import { promisify } from "util";
import WebSocket from "ws";
import { axiomaNativeRunner } from "./axiomaNativeRunner";

const execFileAsync = promisify(execFile);

export const TERMUX_ENGINE_DIR = path.resolve(process.cwd(), "termux_engine");
export const SANDBOX_CPP_SOURCE = path.join(TERMUX_ENGINE_DIR, "cognitive_engine.cpp");
export const SANDBOX_CPP_BINARY = path.join(TERMUX_ENGINE_DIR, "cognitive_engine");
export const SANDBOX_CPP_PORT = 18080;
export const SANDBOX_OLLAMA_PORT = 11434;

export interface SandboxLogLine {
  ts: string;
  stream: "stdout" | "stderr" | "system";
  text: string;
}

export interface SandboxEngineVitals {
  heart_rate: number;
  stress: number;
  energy: number;
  state: string;
  spikes: number;
  ollama_status?: string;
}

export interface SandboxWsInferenceResult {
  response: string;
  quaternion: [number, number, number, number];
  spikes: number;
  state: string;
  heart_rate: number;
  processing_time_ms: number;
  pipeline_audit: Record<string, unknown>;
  ollama_model: string;
  source: "sandbox_cpp_ws";
}

function isTcpPortOpen(port: number, host = "127.0.0.1", timeoutMs = 400): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = new net.Socket();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.on("connect", () => finish(true));
    sock.on("timeout", () => finish(false));
    sock.on("error", () => finish(false));
    sock.connect(port, host);
  });
}

class SandboxTermuxEngineManager {
  private proc: ChildProcess | null = null;
  private ollamaServer: http.Server | null = null;
  private ollamaOwnedBySandbox = false;
  private wsClient: WebSocket | null = null;
  private wsConnected = false;
  private vitals: SandboxEngineVitals = {
    heart_rate: 72,
    stress: 12,
    energy: 95,
    state: "reposo",
    spikes: 0,
    ollama_status: "loopback_11434",
  };
  private logs: SandboxLogLine[] = [];
  private startingPromise: Promise<void> | null = null;
  private pendingWs = new Map<
    string,
    {
      resolve: (data: any) => void;
      reject: (err: Error) => void;
      timer: NodeJS.Timeout;
    }
  >();

  private pushLog(stream: SandboxLogLine["stream"], raw: string): void {
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    for (const line of lines) {
      this.logs.push({
        ts: new Date().toISOString(),
        stream,
        text: line.slice(0, 320),
      });
      if (this.logs.length > 140) {
        this.logs.shift();
      }
    }
  }

  public getLogs(limit = 40): SandboxLogLine[] {
    return this.logs.slice(-Math.max(1, Math.min(140, limit)));
  }

  public isBinaryCompiled(): boolean {
    return fs.existsSync(SANDBOX_CPP_BINARY);
  }

  public async ensureBinaryCompiled(): Promise<{ compiled: boolean; rebuilt: boolean }> {
    if (!fs.existsSync(SANDBOX_CPP_SOURCE)) {
      throw new Error("No se encontró termux_engine/cognitive_engine.cpp en la sandbox.");
    }
    let needsCompile = !fs.existsSync(SANDBOX_CPP_BINARY);
    if (!needsCompile) {
      const srcMtime = fs.statSync(SANDBOX_CPP_SOURCE).mtimeMs;
      const binMtime = fs.statSync(SANDBOX_CPP_BINARY).mtimeMs;
      if (srcMtime > binMtime) needsCompile = true;
    }
    if (!needsCompile) {
      try {
        fs.chmodSync(SANDBOX_CPP_BINARY, 0o755);
      } catch {
        // ignore chmod error if read-only
      }
      return { compiled: true, rebuilt: false };
    }

    this.pushLog("system", "Compilando copia exacta de termux_engine/cognitive_engine.cpp para Linux Zambox...");
    try {
      await execFileAsync("g++", [
        "-std=c++17",
        "-O3",
        "-pthread",
        SANDBOX_CPP_SOURCE,
        "-latomic",
        "-o",
        SANDBOX_CPP_BINARY,
      ]);
    } catch {
      await execFileAsync("g++", [
        "-std=c++17",
        "-O2",
        "-pthread",
        SANDBOX_CPP_SOURCE,
        "-o",
        SANDBOX_CPP_BINARY,
      ]);
    }
    fs.chmodSync(SANDBOX_CPP_BINARY, 0o755);
    this.pushLog("system", "Binario C++ cognitive_engine compilado correctamente.");
    return { compiled: true, rebuilt: true };
  }

  private async ensureLocalOllamaMediator(): Promise<void> {
    if (this.ollamaServer) return;
    const alreadyBound = await isTcpPortOpen(SANDBOX_OLLAMA_PORT, "127.0.0.1");
    if (alreadyBound) {
      this.ollamaOwnedBySandbox = false;
      this.pushLog("system", "Puerto 127.0.0.1:11434 ya activo externamente; el motor C++ lo usará directamente.");
      return;
    }

    const server = http.createServer(async (req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      res.setHeader("Content-Type", "application/json");

      if (req.method === "GET" && urlPath === "/api/tags") {
        const models = axiomaNativeRunner
          .listModels()
          .filter((m) => m.ready)
          .map((m) => ({
            name: m.id,
            model: m.id,
            size: m.totalBytes,
            details: { family: m.isQwen ? "qwen2" : "llama", format: "axioma-fss" },
          }));
        if (models.length === 0) {
          models.push({
            name: "cognitive-zambox:fss",
            model: "cognitive-zambox:fss",
            size: 0,
            details: { family: "axioma-snn", format: "synthetic" },
          });
        }
        res.end(JSON.stringify({ models }));
        return;
      }

      if (req.method === "POST" && (urlPath === "/api/generate" || urlPath === "/api/chat")) {
        let bodyRaw = "";
        req.on("data", (chunk) => {
          if (bodyRaw.length < 256_000) bodyRaw += chunk.toString("utf8");
        });
        req.on("end", async () => {
          try {
            const body = JSON.parse(bodyRaw || "{}");
            const requestedModel = String(body.model || "");
            let promptText = String(body.prompt || "");
            if (!promptText && Array.isArray(body.messages)) {
              promptText = body.messages
                .map((m: any) => `${m.role || "user"}: ${m.content || ""}`)
                .join("\n");
            }
            const catalog = axiomaNativeRunner.getCatalog();
            const readyModels = axiomaNativeRunner.listModels().filter((m) => m.ready);
            const matched =
              readyModels.find((m) => m.id === requestedModel) ||
              readyModels.find((m) => m.id === catalog.activeModelId) ||
              readyModels[0];

            let outputText = "";
            let modelUsed = matched?.id || "axioma-qnss-loopback";

            if (matched) {
              const inf = await axiomaNativeRunner.infer({
                modelId: matched.id,
                prompt: promptText.slice(0, 1200),
                systemPrompt:
                  "Eres el modelo local de respaldo en Linux Zambox sirviendo al motor WebSocket C++. Responde claro, conciso y técnico en español.",
                maxTokens: 76,
                temp: 0.35,
              });
              outputText = inf.text?.trim() || "";
            }
            if (!outputText) {
              outputText = `[Zambox Loopback AXIOMA] Consulta procesada localmente (${promptText.slice(0, 120)}).`;
            }

            res.end(
              JSON.stringify({
                model: modelUsed,
                created_at: new Date().toISOString(),
                response: outputText,
                done: true,
              })
            );
          } catch (err: any) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err?.message || "Error en mediador 11434" }));
          }
        });
        return;
      }

      res.statusCode = 404;
      res.end(JSON.stringify({ error: "Not found" }));
    });

    await new Promise<void>((resolve) => {
      server.once("error", (err: any) => {
        this.pushLog("stderr", `Mediador 11434 no pudo enlazarse (${err?.message || "error"}); motor C++ usará SNN puro.`);
        resolve();
      });
      server.listen(SANDBOX_OLLAMA_PORT, "127.0.0.1", () => {
        this.ollamaServer = server;
        this.ollamaOwnedBySandbox = true;
        this.pushLog("system", "Mediador Ollama-compatible enlazado en 127.0.0.1:11434 (AXIOMA FSS).");
        resolve();
      });
    });
  }

  private async connectWsInternal(): Promise<void> {
    if (this.wsClient && this.wsClient.readyState === WebSocket.OPEN) {
      this.wsConnected = true;
      return;
    }

    await new Promise<void>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${SANDBOX_CPP_PORT}/ws`);
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      const timeout = setTimeout(done, 2000);

      ws.on("open", () => {
        clearTimeout(timeout);
        this.wsClient = ws;
        this.wsConnected = true;
        this.pushLog("system", `WebSocket conectado a copia C++ Zambox ws://127.0.0.1:${SANDBOX_CPP_PORT}/ws`);
        try {
          ws.send(JSON.stringify({ action: "vitals" }));
        } catch {}
        done();
      });

      ws.on("message", (buf) => {
        try {
          const msg = JSON.parse(buf.toString("utf8"));
          if (msg.type === "vitals" || msg.heart_rate !== undefined) {
            this.vitals = {
              heart_rate: Number(msg.heart_rate ?? this.vitals.heart_rate),
              stress: Number(msg.stress ?? this.vitals.stress),
              energy: Number(msg.energy ?? this.vitals.energy),
              state: String(msg.state || this.vitals.state),
              spikes: Number(msg.spikes ?? this.vitals.spikes),
              ollama_status: String(msg.ollama_status || this.vitals.ollama_status || "loopback_11434"),
            };
          }
          if (msg.requestId && this.pendingWs.has(msg.requestId)) {
            if (msg.type === "inference_status") {
              this.pushLog("system", `[WS] ${msg.message || msg.stage || "procesando"}`);
              return;
            }
            const pending = this.pendingWs.get(msg.requestId)!;
            clearTimeout(pending.timer);
            this.pendingWs.delete(msg.requestId);
            pending.resolve(msg);
          }
        } catch {
          // ignore non-json
        }
      });

      ws.on("close", () => {
        this.wsConnected = false;
        this.wsClient = null;
        for (const [id, item] of this.pendingWs.entries()) {
          clearTimeout(item.timer);
          item.reject(new Error("WebSocket C++ Zambox cerrado."));
          this.pendingWs.delete(id);
        }
      });

      ws.on("error", () => {
        clearTimeout(timeout);
        this.wsConnected = false;
        done();
      });
    });
  }

  public async ensureRunning(): Promise<void> {
    if (this.proc && this.wsConnected && (await isTcpPortOpen(SANDBOX_CPP_PORT))) {
      return;
    }
    if (this.startingPromise) {
      return this.startingPromise;
    }

    this.startingPromise = (async () => {
      try {
        await this.ensureBinaryCompiled();
        await this.ensureLocalOllamaMediator();

        const portBusy = await isTcpPortOpen(SANDBOX_CPP_PORT);
        if (!portBusy && !this.proc) {
          const child = spawn(SANDBOX_CPP_BINARY, [String(SANDBOX_CPP_PORT), "--loopback"], {
            cwd: TERMUX_ENGINE_DIR,
            stdio: ["ignore", "pipe", "pipe"],
          });
          this.proc = child;
          child.stdout?.on("data", (d) => this.pushLog("stdout", d.toString("utf8")));
          child.stderr?.on("data", (d) => this.pushLog("stderr", d.toString("utf8")));
          child.on("exit", (code, sig) => {
            this.pushLog("system", `cognitive_engine Zambox finalizó (code=${code}, sig=${sig}).`);
            this.proc = null;
            this.wsConnected = false;
          });

          for (let i = 0; i < 20; i++) {
            if (await isTcpPortOpen(SANDBOX_CPP_PORT)) break;
            await new Promise((r) => setTimeout(r, 120));
          }
        }

        await this.connectWsInternal();
      } finally {
        this.startingPromise = null;
      }
    })();

    return this.startingPromise;
  }

  public async restart(): Promise<void> {
    await this.stop();
    await this.ensureRunning();
  }

  public async stop(): Promise<void> {
    if (this.wsClient) {
      try {
        this.wsClient.close();
      } catch {}
      this.wsClient = null;
      this.wsConnected = false;
    }
    if (this.proc) {
      try {
        this.proc.kill("SIGTERM");
      } catch {}
      this.proc = null;
    }
    if (this.ollamaServer && this.ollamaOwnedBySandbox) {
      try {
        this.ollamaServer.close();
      } catch {}
      this.ollamaServer = null;
      this.ollamaOwnedBySandbox = false;
    }
  }

  public async inferViaWebSocket(opts: {
    query: string;
    model?: string;
    timeoutMs?: number;
  }): Promise<SandboxWsInferenceResult> {
    await this.ensureRunning();
    if (!this.wsClient || this.wsClient.readyState !== WebSocket.OPEN) {
      await this.connectWsInternal();
    }
    if (!this.wsClient || this.wsClient.readyState !== WebSocket.OPEN) {
      throw new Error(`No se pudo conectar al WebSocket C++ Zambox en 127.0.0.1:${SANDBOX_CPP_PORT}/ws`);
    }

    const requestId = `zbx_${crypto.randomBytes(5).toString("hex")}`;
    const timeoutMs = Math.max(5000, Math.min(90_000, opts.timeoutMs || 35_000));
    const readyActive = axiomaNativeRunner.getCatalog().activeModelId || "smollm2-135m-instruct";
    const model = (opts.model || readyActive).trim();

    const payload = await new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingWs.delete(requestId);
        reject(new Error("Timeout esperando respuesta del WebSocket C++ Zambox."));
      }, timeoutMs);

      this.pendingWs.set(requestId, { resolve, reject, timer });
      this.wsClient!.send(
        JSON.stringify({
          action: "think",
          requestId,
          query: opts.query,
          model,
        })
      );
    });

    if (payload.vitals || payload.heart_rate !== undefined) {
      this.vitals = {
        heart_rate: Number(payload.heart_rate ?? this.vitals.heart_rate),
        stress: Number(this.vitals.stress),
        energy: Number(this.vitals.energy),
        state: String(payload.state || this.vitals.state),
        spikes: Number(payload.spikes ?? this.vitals.spikes),
        ollama_status: "loopback_11434",
      };
    }

    return {
      response: String(payload.response || ""),
      quaternion: Array.isArray(payload.quaternion) ? payload.quaternion : [1, 0, 0, 0],
      spikes: Number(payload.spikes ?? 0),
      state: String(payload.state || "activo"),
      heart_rate: Number(payload.heart_rate ?? 72),
      processing_time_ms: Number(payload.processing_time_ms ?? 0),
      pipeline_audit: payload.pipeline_audit || {},
      ollama_model: String(payload.ollama_model || model),
      source: "sandbox_cpp_ws",
    };
  }

  public getStatus() {
    return {
      binaryCompiled: this.isBinaryCompiled(),
      running: Boolean(this.proc),
      pid: this.proc?.pid || null,
      port: SANDBOX_CPP_PORT,
      wsEndpoint: `ws://127.0.0.1:${SANDBOX_CPP_PORT}/ws`,
      wsConnected: this.wsConnected,
      ollamaMediatorPort: SANDBOX_OLLAMA_PORT,
      ollamaMediatorActive: Boolean(this.ollamaServer),
      vitals: this.vitals,
      recentLogs: this.getLogs(25),
    };
  }
}

export const sandboxTermuxEngine = new SandboxTermuxEngineManager();
