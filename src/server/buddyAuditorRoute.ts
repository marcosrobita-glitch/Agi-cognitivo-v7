import type { Express, Request } from "express";
import { buddySystemAuditor, BuddyTelemetryHooks } from "../engine/buddySystemAuditor";
import { sandboxTermuxEngine } from "../engine/sandboxTermuxEngine";
import { buddyTermuxWsHub } from "./buddyTermuxWsHub";
import { revokeTermuxBridgeToken } from "./webLockdownMiddleware";

function resolvePublicOrigin(req: Request): string {
  const fwdProto =
    typeof req.headers["x-forwarded-proto"] === "string"
      ? req.headers["x-forwarded-proto"].split(",")[0].trim()
      : "";
  const proto = fwdProto || req.protocol || "https";
  const fwdHost =
    typeof req.headers["x-forwarded-host"] === "string"
      ? req.headers["x-forwarded-host"].split(",")[0].trim()
      : "";
  const host = fwdHost || req.get("host") || "127.0.0.1:3000";
  return `${proto}://${host}`;
}

function errorStatusForPolicy(err: any, fallbackStatus = 500): number {
  const msg = String(err?.message || "");
  if (msg.includes("Ecosistema cerrado AxiomAI") || msg.includes("Bloqueado por política AxiomAI")) {
    return 403;
  }
  return fallbackStatus;
}

export function registerBuddyAuditorRoutes(app: Express, hooks: BuddyTelemetryHooks): void {
  buddySystemAuditor.setTelemetryHooks(hooks);

  app.get("/api/buddy/state", (_req, res) => {
    res.json({ success: true, ...buddySystemAuditor.getSanitizedState() });
  });

  app.get("/api/buddy/backend-screen", async (_req, res) => {
    try {
      const snapshot = await buddySystemAuditor.getBackendScreenSnapshot();
      res.json({ success: true, ...snapshot });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || "Error leyendo pantalla del backend." });
    }
  });

  app.get("/api/buddy/termux-bridge/status", (_req, res) => {
    res.json({ success: true, status: buddyTermuxWsHub.getPublicStatus() });
  });

  app.get("/api/buddy/termux-bridge/script", (req, res) => {
    try {
      const deviceId = typeof req.query.deviceId === "string" ? req.query.deviceId : "termux-android-1";
      const origin = process.env.APP_URL || resolvePublicOrigin(req);
      const generated = buddyTermuxWsHub.createSignedTermuxBridgeScript(origin, deviceId);
      res.json({ success: true, ...generated });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || "Error generando script Termux WS." });
    }
  });

  app.post("/api/buddy/termux-bridge/revoke", (req, res) => {
    const deviceId = req.body?.deviceId ? String(req.body.deviceId) : undefined;
    revokeTermuxBridgeToken(deviceId);
    res.json({ success: true, revokedDeviceId: deviceId || "all" });
  });

  app.post("/api/buddy/termux-bridge/infer", async (req, res) => {
    try {
      const { query, model, preferSource, timeoutMs } = req.body || {};
      if (!query || typeof query !== "string" || !query.trim()) {
        return res.status(400).json({ success: false, error: "El campo 'query' es requerido." });
      }
      const result = await buddyTermuxWsHub.inferAuto({
        query: query.trim(),
        model: model ? String(model) : undefined,
        preferSource: preferSource === "sandbox_only" ? "sandbox_only" : "user_termux_first",
        timeoutMs: typeof timeoutMs === "number" ? timeoutMs : undefined,
      });
      res.json({ success: true, result, status: buddyTermuxWsHub.getPublicStatus() });
    } catch (err: any) {
      res.status(502).json({ success: false, error: err?.message || "Error en inferencia WebSocket Termux/Zambox." });
    }
  });

  app.post("/api/buddy/sandbox-copy/start", async (_req, res) => {
    try {
      await sandboxTermuxEngine.ensureRunning();
      res.json({
        success: true,
        sandbox: sandboxTermuxEngine.getStatus(),
        logs: sandboxTermuxEngine.getLogs(40),
        ...buddySystemAuditor.getSanitizedState(),
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || "Error iniciando copia Zambox C++." });
    }
  });

  app.post("/api/buddy/sandbox-copy/restart", async (_req, res) => {
    try {
      await sandboxTermuxEngine.restart();
      res.json({
        success: true,
        sandbox: sandboxTermuxEngine.getStatus(),
        logs: sandboxTermuxEngine.getLogs(40),
        ...buddySystemAuditor.getSanitizedState(),
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || "Error reiniciando copia Zambox C++." });
    }
  });

  // Nuevo: Ejecución directa en el sandbox Linux confinado propio de Axioma (/tmp/axioma_assistant_sandbox)
  app.post("/api/buddy/sandbox/exec", async (req, res) => {
    try {
      const { action, filePath, content, code } = req.body || {};
      if (!action || typeof action !== "string") {
        return res.status(400).json({ success: false, error: "El campo 'action' es requerido." });
      }
      const result = await buddySystemAuditor.executeSandboxAction({
        action: action as any,
        filePath: filePath ? String(filePath) : undefined,
        content: typeof content === "string" ? content : undefined,
        code: typeof code === "string" ? code : undefined,
      });
      res.json({
        success: true,
        result,
        sandboxEnvironment: buddySystemAuditor.getSanitizedState().sandboxEnvironment,
      });
    } catch (err: any) {
      res.status(errorStatusForPolicy(err, 400)).json({
        success: false,
        error: err?.message || "Error ejecutando acción en sandbox Linux.",
      });
    }
  });

  // Nuevo: Orquestador Multi-Agente Paralelo cerrado AxiomAI
  app.post("/api/buddy/swarm/run", async (req, res) => {
    try {
      const { chatId, task, agentIds, preferChannel, screen } = req.body || {};
      if (!task || typeof task !== "string" || !task.trim()) {
        return res.status(400).json({ success: false, error: "El campo 'task' es requerido." });
      }
      const result = await buddySystemAuditor.orchestrateParallelSwarm({
        chatId: chatId ? String(chatId) : undefined,
        task: task.trim(),
        agentIds: Array.isArray(agentIds) ? agentIds.map(String) : undefined,
        preferChannel,
        screen,
        postToChat: true,
      });
      res.json({
        success: true,
        ...result,
        ...buddySystemAuditor.getSanitizedState(),
      });
    } catch (err: any) {
      res.status(errorStatusForPolicy(err, 500)).json({
        success: false,
        error: err?.message || "Error en orquestación paralela AxiomAI.",
      });
    }
  });

  app.post("/api/buddy/config", (req, res) => {
    try {
      const updated = buddySystemAuditor.updateConfig(req.body || {});
      res.json({ success: true, config: updated });
    } catch (err: any) {
      res.status(errorStatusForPolicy(err, 400)).json({
        success: false,
        error: err?.message || "Error actualizando configuración Axioma Asistente.",
      });
    }
  });

  app.post("/api/buddy/providers", (req, res) => {
    try {
      const body = req.body || {};
      if (!body.name || !body.baseUrl) {
        return res.status(400).json({ success: false, error: "Nombre y URL base son requeridos." });
      }
      const config = buddySystemAuditor.upsertProvider({
        id: body.id ? String(body.id) : undefined,
        name: String(body.name),
        apiType: body.apiType || "openai_chat",
        baseUrl: String(body.baseUrl),
        model: String(body.model || ""),
        apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
        customHeaders: body.customHeaders && typeof body.customHeaders === "object" ? body.customHeaders : undefined,
        enabled: body.enabled !== false,
      });
      res.json({ success: true, config });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || "Error guardando motor de inferencia." });
    }
  });

  app.delete("/api/buddy/providers/:id", (req, res) => {
    const config = buddySystemAuditor.deleteProvider(String(req.params.id || ""));
    res.json({ success: true, config });
  });

  app.post("/api/buddy/providers/:id/check", async (req, res) => {
    try {
      const result = await buddySystemAuditor.checkProviderConnection(String(req.params.id || ""));
      res.json({ success: true, check: result, ...buddySystemAuditor.getSanitizedState() });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || "Error verificando motor de inferencia." });
    }
  });

  app.post("/api/buddy/chat", async (req, res) => {
    try {
      const { chatId, message, screen, agentId, preferChannel } = req.body || {};
      if (!message || typeof message !== "string" || !message.trim()) {
        return res.status(400).json({ success: false, error: "El campo 'message' es requerido." });
      }
      const result = await buddySystemAuditor.runChatTurn({
        chatId: chatId ? String(chatId) : undefined,
        message: message.trim(),
        screen,
        agentId: agentId ? String(agentId) : undefined,
        preferChannel,
      });
      res.json({
        success: true,
        ...result,
        pendingCount: buddySystemAuditor.getSanitizedState().pendingCount,
      });
    } catch (err: any) {
      res.status(errorStatusForPolicy(err, 500)).json({
        success: false,
        error: err?.message || "Error en Axioma Asistente.",
      });
    }
  });

  app.post("/api/buddy/agent/run", async (req, res) => {
    try {
      const { chatId, agentId, message, screen, preferChannel } = req.body || {};
      if (!agentId || typeof agentId !== "string") {
        return res.status(400).json({ success: false, error: "El campo 'agentId' es requerido." });
      }
      const prompt =
        typeof message === "string" && message.trim()
          ? message.trim()
          : `Audita el estado completo del sistema Linux, copia Zambox C++ (:18080/ws) y pantalla activa usando herramientas MCP AxiomAI.`;
      const result = await buddySystemAuditor.runChatTurn({
        chatId: chatId ? String(chatId) : undefined,
        message: prompt,
        screen,
        agentId: agentId.trim(),
        preferChannel: preferChannel || "auto_termux_ws",
      });
      res.json({
        success: true,
        ...result,
        ...buddySystemAuditor.getSanitizedState(),
      });
    } catch (err: any) {
      res.status(errorStatusForPolicy(err, 500)).json({
        success: false,
        error: err?.message || "Error ejecutando nodo AxiomAI.",
      });
    }
  });

  app.post("/api/buddy/chats/new", (req, res) => {
    const chat = buddySystemAuditor.createChat(req.body?.title ? String(req.body.title) : undefined);
    res.json({ success: true, chat, ...buddySystemAuditor.getSanitizedState() });
  });

  app.delete("/api/buddy/chats/:id", (req, res) => {
    buddySystemAuditor.deleteChat(String(req.params.id || ""));
    res.json({ success: true, ...buddySystemAuditor.getSanitizedState() });
  });

  app.post("/api/buddy/approval/:id/decide", async (req, res) => {
    try {
      const approvalId = String(req.params.id || "");
      const approved = Boolean(req.body?.approved);
      const changeNote = typeof req.body?.changeNote === "string" ? req.body.changeNote : undefined;
      const result = await buddySystemAuditor.decideApproval(approvalId, approved, changeNote);
      res.json({
        success: true,
        ...result,
        ...buddySystemAuditor.getSanitizedState(),
      });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || "Error procesando aprobación." });
    }
  });

  app.post("/api/buddy/api-terminal/exec", async (req, res) => {
    try {
      const { method, url, providerId, headers, body } = req.body || {};
      if (!url || typeof url !== "string") {
        return res.status(400).json({ success: false, error: "URL requerida." });
      }
      const result = await buddySystemAuditor.executeApiTerminal({
        method: method ? String(method) : "GET",
        url: url.trim(),
        providerId: providerId ? String(providerId) : undefined,
        headers: headers && typeof headers === "object" ? headers : undefined,
        body: typeof body === "string" ? body : undefined,
      });
      res.json({ success: true, result });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || "Error ejecutando petición HTTP." });
    }
  });

  app.post("/api/buddy/rules", (req, res) => {
    try {
      const { id, name, trigger, instruction, autoApproveCountdownSec, enabled } = req.body || {};
      if (!name || !instruction) {
        return res.status(400).json({ success: false, error: "Nombre e instrucción de la regla requeridos." });
      }
      const rules = buddySystemAuditor.upsertRule({
        id: id ? String(id) : undefined,
        name: String(name),
        trigger,
        instruction: String(instruction),
        autoApproveCountdownSec: Number(autoApproveCountdownSec || 0),
        enabled: enabled !== false,
      });
      res.json({ success: true, rules });
    } catch (err: any) {
      res.status(errorStatusForPolicy(err, 400)).json({
        success: false,
        error: err?.message || "Error guardando regla.",
      });
    }
  });

  app.delete("/api/buddy/rules/:id", (req, res) => {
    const rules = buddySystemAuditor.deleteRule(String(req.params.id || ""));
    res.json({ success: true, rules });
  });

  app.post("/api/buddy/rules/:id/run", async (req, res) => {
    try {
      const result = await buddySystemAuditor.runRule(String(req.params.id || ""));
      res.json({ success: true, ...result, ...buddySystemAuditor.getSanitizedState() });
    } catch (err: any) {
      res.status(errorStatusForPolicy(err, 400)).json({
        success: false,
        error: err?.message || "Error ejecutando regla.",
      });
    }
  });

  app.post("/api/buddy/screen-context", (req, res) => {
    const saved = buddySystemAuditor.updateScreenSnapshot(req.body || {});
    res.json({ success: true, screen: saved });
  });

  app.get("/api/buddy/mcp", (_req, res) => {
    res.json({
      success: true,
      protocol: "2025-06-18",
      server: "axioma-asistente-generalista-mcp",
      tools: buddySystemAuditor.listMcpTools(),
    });
  });

  app.post("/api/buddy/mcp", async (req, res) => {
    try {
      const out = await buddySystemAuditor.handleMcpJsonRpc(req.body || {});
      res.status(out.status).json(out.payload);
    } catch (err: any) {
      res.status(500).json({
        jsonrpc: "2.0",
        id: req.body?.id ?? null,
        error: { code: -32603, message: err?.message || "Error interno MCP" },
      });
    }
  });
}
