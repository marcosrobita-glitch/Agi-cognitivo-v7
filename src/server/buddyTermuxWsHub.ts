import crypto from "crypto";
import type http from "http";
import type { Duplex } from "stream";
import WebSocket, { WebSocketServer } from "ws";
import { sandboxTermuxEngine, SANDBOX_CPP_PORT } from "../engine/sandboxTermuxEngine";
import {
  issueTermuxBridgeToken,
  verifyTermuxBridgeToken,
} from "./webLockdownMiddleware";

export interface TermuxBridgePeer {
  id: string;
  role: "browser_relay" | "direct_termux_worker";
  termuxConnected: boolean;
  wsUrl: string;
  deviceLabel: string;
  ollamaModels: string[];
  capabilities: string[];
  repoRuntime?: Record<string, unknown> | null;
  vitals?: Record<string, unknown>;
  connectedAt: number;
  lastHeartbeatAt: number;
  ws: WebSocket;
}

export interface AutoInferenceResult {
  response: string;
  source: "user_termux_ws" | "sandbox_cpp_ws";
  ollama_model: string;
  processing_time_ms: number;
  spikes: number;
  state: string;
  heart_rate: number;
  quaternion: [number, number, number, number];
  pipeline_audit: Record<string, unknown>;
  peerLabel?: string;
}

class BuddyTermuxWsHub {
  private wssRelay: WebSocketServer | null = null;
  private wssSandbox: WebSocketServer | null = null;
  private peers = new Map<string, TermuxBridgePeer>();
  private observers = new Set<WebSocket>();
  private pendingInfer = new Map<
    string,
    {
      resolve: (res: AutoInferenceResult) => void;
      reject: (err: Error) => void;
      timer: NodeJS.Timeout;
      peerId: string;
    }
  >();
  private pendingRepoTasks = new Map<
    string,
    {
      resolve: (res: any) => void;
      reject: (err: Error) => void;
      timer: NodeJS.Timeout;
      peerId: string;
    }
  >();
  private recentActivity: Array<{ ts: string; source: string; detail: string }> = [];
  private attached = false;

  private recordActivity(source: string, detail: string) {
    this.recentActivity.push({
      ts: new Date().toISOString(),
      source,
      detail: detail.slice(0, 220),
    });
    if (this.recentActivity.length > 60) {
      this.recentActivity.shift();
    }
  }

  public getRecentActivity(limit = 25) {
    return this.recentActivity.slice(-Math.max(1, Math.min(60, limit)));
  }

  public attachToHttpServer(server: http.Server): void {
    if (this.attached) return;
    this.attached = true;

    this.wssRelay = new WebSocketServer({ noServer: true });
    this.wssSandbox = new WebSocketServer({ noServer: true });

    this.wssRelay.on("connection", (ws, req, authMeta: any) => {
      const peerId = `peer_${crypto.randomBytes(4).toString("hex")}`;
      const isDirectWorker = authMeta?.kind === "termux_worker";
      const deviceLabel = isDirectWorker
        ? `Termux Directo (${authMeta.deviceId || "android"})`
        : "Navegador Puente Termux";

      this.observers.add(ws);
      let registeredPeer = false;

      const sendToWs = (obj: unknown) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(obj));
        }
      };

      sendToWs({ type: "hub_welcome", peerId, status: this.getPublicStatus() });

      ws.on("message", (buf) => {
        let msg: any = null;
        try {
          msg = JSON.parse(buf.toString("utf8"));
        } catch {
          return;
        }

        const now = Date.now();
        if (msg.type === "termux_bridge_status" || msg.type === "worker_hello") {
          const connected = Boolean(msg.connected);
          registeredPeer = true;
          this.peers.set(peerId, {
            id: peerId,
            role: isDirectWorker ? "direct_termux_worker" : "browser_relay",
            termuxConnected: connected,
            wsUrl: String(msg.wsUrl || "ws://127.0.0.1:8080/ws"),
            deviceLabel: String(msg.deviceLabel || deviceLabel),
            ollamaModels: Array.isArray(msg.ollamaModels) ? msg.ollamaModels.map(String) : [],
            capabilities: Array.isArray(msg.capabilities) ? msg.capabilities.map(String) : [],
            repoRuntime: msg.repoRuntime && typeof msg.repoRuntime === "object" ? msg.repoRuntime : null,
            vitals: msg.vitals && typeof msg.vitals === "object" ? msg.vitals : undefined,
            connectedAt: this.peers.get(peerId)?.connectedAt || now,
            lastHeartbeatAt: now,
            ws,
          });
          this.recordActivity(
            isDirectWorker ? "termux_direct" : "browser_relay",
            `${deviceLabel}: ${connected ? "Termux WS ONLINE" : "Termux WS en espera"}`
          );
          this.broadcastState();
          return;
        }

        if (msg.type === "ping") {
          const existing = this.peers.get(peerId);
          if (existing) existing.lastHeartbeatAt = now;
          sendToWs({ type: "pong", ts: now });
          return;
        }

        if (msg.type === "infer_result" && msg.requestId) {
          const pending = this.pendingInfer.get(String(msg.requestId));
          if (!pending) return;
          clearTimeout(pending.timer);
          this.pendingInfer.delete(String(msg.requestId));
          if (!msg.ok) {
            pending.reject(new Error(String(msg.error || "Error en inferencia WebSocket Termux")));
            return;
          }
          const p = msg.payload || {};
          pending.resolve({
            response: String(p.response || ""),
            source: "user_termux_ws",
            ollama_model: String(p.ollama_model || p.model || "qwen2.5:1.5b"),
            processing_time_ms: Number(p.processing_time_ms || 0),
            spikes: Number(p.spikes || 0),
            state: String(p.state || "activo"),
            heart_rate: Number(p.heart_rate || 72),
            quaternion: Array.isArray(p.quaternion) ? p.quaternion : [1, 0, 0, 0],
            pipeline_audit: p.pipeline_audit || {},
            peerLabel: this.peers.get(peerId)?.deviceLabel || deviceLabel,
          });
          return;
        }

        if (msg.type === "repo_task_result" && msg.requestId) {
          const pending = this.pendingRepoTasks.get(String(msg.requestId));
          if (!pending) return;
          clearTimeout(pending.timer);
          this.pendingRepoTasks.delete(String(msg.requestId));
          if (!msg.ok) {
            pending.reject(new Error(String(msg.error || "Error ejecutando tarea de repositorio en Termux.")));
            return;
          }
          const existingPeer = this.peers.get(peerId);
          if (existingPeer && msg.payload && typeof msg.payload === "object") {
            existingPeer.repoRuntime = msg.payload;
            this.broadcastState();
          }
          pending.resolve(msg.payload || {});
          return;
        }
      });

      ws.on("close", () => {
        this.observers.delete(ws);
        if (registeredPeer || this.peers.has(peerId)) {
          this.peers.delete(peerId);
          this.recordActivity("hub", `Desconectado: ${deviceLabel}`);
          this.broadcastState();
        }
        for (const [reqId, p] of this.pendingInfer.entries()) {
          if (p.peerId === peerId) {
            clearTimeout(p.timer);
            this.pendingInfer.delete(reqId);
            p.reject(new Error("El enlace WebSocket de Termux se cerró durante la inferencia."));
          }
        }
        for (const [reqId, p] of this.pendingRepoTasks.entries()) {
          if (p.peerId === peerId) {
            clearTimeout(p.timer);
            this.pendingRepoTasks.delete(reqId);
            p.reject(new Error("El enlace WebSocket de Termux se cerró durante la tarea de repositorio."));
          }
        }
      });
    });

    // Direct WebSocket proxy to the Cloud Linux Sandbox Copy (ws://127.0.0.1:18080/ws)
    this.wssSandbox.on("connection", async (browserWs) => {
      try {
        await sandboxTermuxEngine.ensureRunning();
      } catch (err: any) {
        browserWs.send(JSON.stringify({ type: "error", message: err?.message || "Sandbox C++ no disponible" }));
        browserWs.close(1011, "Sandbox C++ unavailable");
        return;
      }

      const cppWs = new WebSocket(`ws://127.0.0.1:${SANDBOX_CPP_PORT}/ws`);
      cppWs.on("open", () => {
        browserWs.send(
          JSON.stringify({
            type: "sandbox_connected",
            wsEndpoint: `ws://127.0.0.1:${SANDBOX_CPP_PORT}/ws`,
          })
        );
      });
      cppWs.on("message", (data) => {
        if (browserWs.readyState === WebSocket.OPEN) {
          browserWs.send(data.toString("utf8"));
        }
      });
      cppWs.on("close", () => {
        if (browserWs.readyState === WebSocket.OPEN) browserWs.close();
      });
      cppWs.on("error", () => {
        if (browserWs.readyState === WebSocket.OPEN) browserWs.close(1011, "Sandbox socket error");
      });
      browserWs.on("message", (data) => {
        if (cppWs.readyState === WebSocket.OPEN) {
          cppWs.send(data.toString("utf8"));
        }
      });
      browserWs.on("close", () => {
        if (cppWs.readyState === WebSocket.OPEN || cppWs.readyState === WebSocket.CONNECTING) {
          cppWs.close();
        }
      });
    });

    server.on("upgrade", (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
      const urlObj = new URL(req.url || "/", "http://127.0.0.1");
      const pathname = urlObj.pathname;
      if (pathname !== "/ws/buddy-termux" && pathname !== "/ws/sandbox-engine") {
        return; // Allow Vite / HMR upgrades to handle their own paths if any
      }

      const bridgeParam = urlObj.searchParams.get("bridgeToken") || "";
      const xTermux = typeof req.headers["x-termux-token"] === "string" ? req.headers["x-termux-token"].trim() : "";
      const bridgeToken = bridgeParam || xTermux;

      const bridgeCheck = bridgeToken ? verifyTermuxBridgeToken(bridgeToken) : { valid: false };

      if (pathname === "/ws/sandbox-engine") {
        this.wssSandbox!.handleUpgrade(req, socket, head, (ws) => {
          this.wssSandbox!.emit("connection", ws, req);
        });
        return;
      }

      if (bridgeToken && !bridgeCheck.valid) {
        socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }

      const authMeta = bridgeCheck.valid
        ? { kind: "termux_worker", deviceId: bridgeCheck.deviceId }
        : { kind: "owner_browser" };

      this.wssRelay!.handleUpgrade(req, socket, head, (ws) => {
        this.wssRelay!.emit("connection", ws, req, authMeta);
      });
    });
  }

  private broadcastState(): void {
    const payload = JSON.stringify({
      type: "termux_hub_state",
      status: this.getPublicStatus(),
    });
    for (const ws of this.observers) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }

  public pushFrontendCommand(command: unknown): void {
    const payload = JSON.stringify({ type: "frontend_command", command });
    for (const ws of this.observers) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    }
  }

  public getActiveTermuxPeer(): TermuxBridgePeer | null {
    const all = Array.from(this.peers.values()).filter(
      (p) => p.termuxConnected && p.ws.readyState === WebSocket.OPEN
    );
    if (all.length === 0) return null;
    // Prefer direct headless Termux daemon over browser tab relay if both connected
    const direct = all.find((p) => p.role === "direct_termux_worker");
    return direct || all[0];
  }

  public getDirectRepoRunnerPeer(preferredPeerId?: string): TermuxBridgePeer | null {
    const candidates = Array.from(this.peers.values()).filter(
      (p) =>
        p.role === "direct_termux_worker" &&
        p.ws.readyState === WebSocket.OPEN &&
        (p.capabilities.includes("termux_repo_runner") || Boolean(p.repoRuntime))
    );
    if (candidates.length === 0) return null;
    if (preferredPeerId) {
      const match = candidates.find((p) => p.id === preferredPeerId);
      if (match) return match;
    }
    return candidates[0];
  }

  public async dispatchRepoTask(opts: {
    peerId?: string;
    action: "clone_and_start" | "stop" | "logs" | "probe_http";
    repoUrl: string;
    port?: number;
    probePath?: string;
    timeoutMs?: number;
  }): Promise<{ peerLabel: string; peerId: string; result: any }> {
    const peer = this.getDirectRepoRunnerPeer(opts.peerId);
    if (!peer) {
      throw new Error(
        "No hay ningún nodo Termux Híbrido conectado por WebSocket. Genera y ejecuta el script en Termux primero."
      );
    }
    const requestId = `rtask_${crypto.randomBytes(5).toString("hex")}`;
    const timeoutMs = Math.max(5000, Math.min(180_000, opts.timeoutMs || 120_000));
    this.recordActivity("termux_repo", `[${peer.deviceLabel}] Tarea '${opts.action}' -> ${opts.repoUrl}`);

    const result = await new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRepoTasks.delete(requestId);
        reject(new Error("Timeout esperando respuesta del runner híbrido en Termux."));
      }, timeoutMs);

      this.pendingRepoTasks.set(requestId, { resolve, reject, timer, peerId: peer.id });
      peer.ws.send(
        JSON.stringify({
          type: "repo_task_request",
          requestId,
          action: opts.action,
          repoUrl: opts.repoUrl,
          port: opts.port || 8787,
          probePath: opts.probePath || "/",
        })
      );
    });

    return {
      peerLabel: peer.deviceLabel,
      peerId: peer.id,
      result,
    };
  }

  public getPublicStatus() {
    const peersList = Array.from(this.peers.values()).map((p) => ({
      id: p.id,
      role: p.role,
      termuxConnected: p.termuxConnected,
      wsUrl: p.wsUrl,
      deviceLabel: p.deviceLabel,
      ollamaModels: p.ollamaModels,
      capabilities: p.capabilities,
      repoRuntime: p.repoRuntime || null,
      vitals: p.vitals || null,
      connectedAt: p.connectedAt,
      lastHeartbeatAt: p.lastHeartbeatAt,
    }));
    const activePeer = this.getActiveTermuxPeer();
    const repoPeer = this.getDirectRepoRunnerPeer();
    const sandbox = sandboxTermuxEngine.getStatus();

    return {
      userTermuxOnline: Boolean(activePeer),
      userRepoRunnerOnline: Boolean(repoPeer),
      activeTermuxSource: activePeer ? activePeer.role : null,
      activePeerLabel: activePeer?.deviceLabel || null,
      activeRepoPeerLabel: repoPeer?.deviceLabel || null,
      activeOllamaModels: activePeer?.ollamaModels || [],
      peers: peersList,
      observersCount: this.observers.size,
      sandboxCopy: sandbox,
      recentActivity: this.getRecentActivity(15),
    };
  }

  public async inferViaUserTermuxPeer(
    peer: TermuxBridgePeer,
    opts: { query: string; model?: string; timeoutMs?: number }
  ): Promise<AutoInferenceResult> {
    const requestId = `tmx_${crypto.randomBytes(5).toString("hex")}`;
    const timeoutMs = Math.max(5000, Math.min(120_000, opts.timeoutMs || 45_000));
    const model = opts.model || peer.ollamaModels[0] || "qwen2.5:1.5b";

    this.recordActivity("user_termux_ws", `Enviando inferencia a Termux (${model}): ${opts.query.slice(0, 60)}`);

    return await new Promise<AutoInferenceResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingInfer.delete(requestId);
        reject(new Error("Timeout esperando respuesta del WebSocket Termux del usuario."));
      }, timeoutMs);

      this.pendingInfer.set(requestId, { resolve, reject, timer, peerId: peer.id });
      peer.ws.send(
        JSON.stringify({
          type: "infer_request",
          requestId,
          query: opts.query,
          model,
        })
      );
    });
  }

  public async inferAuto(opts: {
    query: string;
    model?: string;
    preferSource?: "user_termux_first" | "sandbox_only";
    timeoutMs?: number;
  }): Promise<AutoInferenceResult> {
    const peer = opts.preferSource === "sandbox_only" ? null : this.getActiveTermuxPeer();
    if (peer) {
      try {
        const res = await this.inferViaUserTermuxPeer(peer, opts);
        this.recordActivity(
          "user_termux_ws",
          `Respondido por Termux móvil (${res.ollama_model}) en ${res.processing_time_ms}ms`
        );
        return res;
      } catch (err: any) {
        this.recordActivity(
          "cascade_fallback",
          `Termux WS falló (${err?.message || "timeout"}); conmutando a copia C++ Zambox.`
        );
      }
    }

    const sb = await sandboxTermuxEngine.inferViaWebSocket({
      query: opts.query,
      model: opts.model,
      timeoutMs: opts.timeoutMs,
    });
    this.recordActivity(
      "sandbox_cpp_ws",
      `Respondido por copia C++ Zambox :18080 (${sb.ollama_model}) en ${sb.processing_time_ms}ms`
    );
    return {
      response: sb.response,
      source: "sandbox_cpp_ws",
      ollama_model: sb.ollama_model,
      processing_time_ms: sb.processing_time_ms,
      spikes: sb.spikes,
      state: sb.state,
      heart_rate: sb.heart_rate,
      quaternion: sb.quaternion,
      pipeline_audit: sb.pipeline_audit,
      peerLabel: "Zambox Linux C++ (:18080/ws)",
    };
  }

  public createSignedTermuxBridgeScript(serverOrigin: string, deviceId = "termux-android-1"): {
    deviceId: string;
    wsBridgeUrl: string;
    script: string;
  } {
    const cleanId = deviceId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "termux-android-1";
    const token = issueTermuxBridgeToken(cleanId);
    const wsOrigin = serverOrigin.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:").replace(/\/+$/, "");
    const wsBridgeUrl = `${wsOrigin}/ws/buddy-termux?bridgeToken=${encodeURIComponent(token)}`;

    const script = `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# BUDDY <-> TERMUX C++ WEBSOCKET AUTOMATIC BRIDGE
# Conecta ws://127.0.0.1:8080/ws (Termux) con Buddy en la Nube sin exponer puertos
# ==============================================================================
set -e
if ! command -v python3 >/dev/null 2>&1; then
  pkg install -y python
fi

cat <<'PY_BRIDGE' > "$HOME/.buddy_termux_bridge.py"
import asyncio, base64, hashlib, json, os, ssl, struct, sys
from urllib.parse import urlparse

LOCAL_WS = os.environ.get("LOCAL_CPP_WS", "ws://127.0.0.1:8080/ws")
CLOUD_WS = os.environ.get("CLOUD_BUDDY_WS", "")

def ws_accept(key: str) -> str:
    magic = key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
    return base64.b64encode(hashlib.sha1(magic.encode()).digest()).decode()

async def ws_connect(url: str):
    u = urlparse(url)
    host = u.hostname
    use_tls = u.scheme == "wss"
    port = u.port or (443 if use_tls else 80)
    path = (u.path or "/") + (("?" + u.query) if u.query else "")
    ctx = ssl.create_default_context() if use_tls else None
    reader, writer = await asyncio.open_connection(host, port, ssl=ctx)
    key = base64.b64encode(os.urandom(16)).decode()
    req = (
        f"GET {path} HTTP/1.1\\r\\n"
        f"Host: {host}:{port}\\r\\n"
        f"Upgrade: websocket\\r\\n"
        f"Connection: Upgrade\\r\\n"
        f"Sec-WebSocket-Key: {key}\\r\\n"
        f"Sec-WebSocket-Version: 13\\r\\n\\r\\n"
    )
    writer.write(req.encode())
    await writer.drain()
    buf = b""
    while b"\\r\\n\\r\\n" not in buf:
        chunk = await reader.read(4096)
        if not chunk:
            raise ConnectionError("Handshake cerrado")
        buf += chunk
    if b"101" not in buf.split(b"\\r\\n", 1)[0]:
        raise ConnectionError("Upgrade rechazado: " + buf.decode(errors="ignore"))
    return reader, writer

async def ws_send(writer, text: str):
    payload = text.encode("utf-8")
    mask = os.urandom(4)
    header = bytearray([0x81])
    n = len(payload)
    if n < 126:
        header.append(0x80 | n)
    elif n < 65536:
        header.append(0x80 | 126)
        header.extend(struct.pack("!H", n))
    else:
        header.append(0x80 | 127)
        header.extend(struct.pack("!Q", n))
    header.extend(mask)
    masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
    writer.write(bytes(header) + masked)
    await writer.drain()

async def ws_recv(reader):
    while True:
        hdr = await reader.readexactly(2)
        opcode = hdr[0] & 0x0F
        masked = (hdr[1] & 0x80) != 0
        length = hdr[1] & 0x7F
        if length == 126:
            length = struct.unpack("!H", await reader.readexactly(2))[0]
        elif length == 127:
            length = struct.unpack("!Q", await reader.readexactly(8))[0]
        mask_key = await reader.readexactly(4) if masked else b""
        data = await reader.readexactly(length)
        if masked:
            data = bytes(b ^ mask_key[i % 4] for i, b in enumerate(data))
        if opcode == 0x8:
            raise EOFError("WS close")
        if opcode == 0x9:
            continue
        if opcode == 0x1:
            return data.decode("utf-8", errors="replace")

async def call_local_termux_ws(query: str, model: str):
    r, w = await ws_connect(LOCAL_WS)
    try:
        req_id = base64.b16encode(os.urandom(4)).decode().lower()
        await ws_send(w, json.dumps({"action": "think", "requestId": req_id, "query": query, "model": model}))
        while True:
            raw = await asyncio.wait_for(ws_recv(r), timeout=180)
            msg = json.loads(raw)
            if msg.get("requestId") == req_id and msg.get("type") == "response":
                return msg
    finally:
        w.close()

async def run_bridge():
    while True:
        try:
            r, w = await ws_connect(CLOUD_WS)
            models = []
            try:
                lr, lw = await ws_connect(LOCAL_WS)
                await ws_send(lw, json.dumps({"action": "ollama_tags", "requestId": "probe"}))
                raw = await asyncio.wait_for(ws_recv(lr), timeout=4)
                try:
                    tags_obj = json.loads(raw)
                    models = [m.get("name") for m in tags_obj.get("data", {}).get("models", []) if isinstance(m, dict) and m.get("name")]
                except Exception:
                    pass
                lw.close()
            except Exception:
                pass
            await ws_send(w, json.dumps({
                "type": "worker_hello",
                "connected": True,
                "wsUrl": LOCAL_WS,
                "deviceLabel": "${cleanId}",
                "ollamaModels": models,
            }))
            print("[BUDDY-BRIDGE] Conectado a la nube y enlazado a " + LOCAL_WS)
            while True:
                raw = await ws_recv(r)
                msg = json.loads(raw)
                if msg.get("type") == "infer_request":
                    req_id = msg.get("requestId")
                    try:
                        res = await call_local_termux_ws(msg.get("query", ""), msg.get("model", "qwen2.5:1.5b"))
                        await ws_send(w, json.dumps({"type": "infer_result", "requestId": req_id, "ok": True, "payload": res}))
                    except Exception as ex:
                        await ws_send(w, json.dumps({"type": "infer_result", "requestId": req_id, "ok": False, "error": str(ex)}))
        except Exception as e:
            print("[BUDDY-BRIDGE] Reintentando en 4s:", e)
            await asyncio.sleep(4)

asyncio.run(run_bridge())
PY_BRIDGE

export CLOUD_BUDDY_WS="${wsBridgeUrl}"
export LOCAL_CPP_WS="ws://127.0.0.1:8080/ws"
python3 "$HOME/.buddy_termux_bridge.py"
`;

    return { deviceId: cleanId, wsBridgeUrl, script };
  }
}

export const buddyTermuxWsHub = new BuddyTermuxWsHub();
