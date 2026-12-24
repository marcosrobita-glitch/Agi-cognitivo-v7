import React, { useEffect, useState } from "react";
import {
  Activity,
  Bot,
  Box,
  Check,
  Copy,
  Cpu,
  Edit3,
  Eye,
  FileCode2,
  FolderOpen,
  KeyRound,
  Layers,
  Lock,
  Monitor,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Sliders,
  Terminal,
  Trash2,
  Wifi,
  Wrench,
  X,
} from "lucide-react";
import { ownerFetch } from "../utils/ownerSessionBridge";
import { AxiomaCoreEmblem, resolveBuddyPalette } from "./BuddyMascotFace";

interface BuddyAuditorWorkspaceProps {
  activeTab: string;
  onNavigateTab: (tab: string) => void;
  refreshTrigger?: number;
  onBuddyStateChanged?: () => void;
}

type BuddySubTab =
  | "chats"
  | "termux_sandbox"
  | "api_terminal"
  | "providers"
  | "mcp"
  | "safety"
  | "appearance";

export const BuddyAuditorWorkspace: React.FC<BuddyAuditorWorkspaceProps> = ({
  activeTab,
  onNavigateTab,
  refreshTrigger = 0,
  onBuddyStateChanged,
}) => {
  const [subTab, setSubTab] = useState<BuddySubTab>("chats");
  const [state, setState] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Chat & Native AxiomAI Node state
  const [selectedChatId, setSelectedChatId] = useState<string>("buddy-main");
  const [selectedAgentId, setSelectedAgentId] = useState<string>("axioma-orchestrator");
  const [preferChannel, setPreferChannel] = useState<
    "auto_termux_ws" | "sandbox_only" | "agent_provider" | "autonomous"
  >("auto_termux_ws");
  const [chatInput, setChatInput] = useState("");
  const [changeInputs, setChangeInputs] = useState<Record<string, string>>({});
  const [changeOpenId, setChangeOpenId] = useState<string | null>(null);

  // Parallel Swarm Orchestrator state
  const [swarmTask, setSwarmTask] = useState(
    "Auditar en paralelo arquitectura del servidor, integridad Linux/SHA-256, sandbox interno y controles GUI activos."
  );
  const [swarmAgentIds, setSwarmAgentIds] = useState<string[]>([
    "axioma-architect",
    "axioma-auditor",
    "axioma-sandbox",
    "axioma-operator",
  ]);

  // Backend Linux Sandbox Console state
  const [sandboxRuntime, setSandboxRuntime] = useState<"run_node" | "run_python">("run_python");
  const [sandboxFilePath, setSandboxFilePath] = useState("probe_diag.py");
  const [sandboxCode, setSandboxCode] = useState(
    'import os, platform, json\nprint(json.dumps({"kernel": platform.platform(), "cwd": os.getcwd(), "cpus": os.cpu_count()}))'
  );
  const [sandboxOutput, setSandboxOutput] = useState<any>(null);
  const [sandboxFiles, setSandboxFiles] = useState<Array<{ path: string; sizeBytes: number; updatedAt: string }>>([]);

  // Termux WS + Zambox Sandbox Mirror + Backend Screen state
  const [bridgeScript, setBridgeScript] = useState<{ deviceId: string; wsBridgeUrl: string; script: string } | null>(
    null
  );
  const [backendScreen, setBackendScreen] = useState<any>(null);
  const [wsTestQuery, setWsTestQuery] = useState(
    "Diagnostica brevemente el enlace WebSocket y la matriz de filtros."
  );
  const [wsTestResult, setWsTestResult] = useState<any>(null);

  // HTTP / Inference Terminal state
  const [apiMethod, setApiMethod] = useState<"GET" | "POST" | "PUT" | "DELETE">("GET");
  const [apiUrl, setApiUrl] = useState("http://127.0.0.1:11434/api/tags");
  const [apiProviderId, setApiProviderId] = useState<string>("");
  const [apiHeadersText, setApiHeadersText] = useState('{\n  "Content-Type": "application/json"\n}');
  const [apiBodyText, setApiBodyText] = useState(
    '{\n  "model": "qwen2.5:3b",\n  "messages": [{"role": "user", "content": "Responde OK"}]\n}'
  );
  const [apiResult, setApiResult] = useState<any>(null);

  // Inference Provider editor state
  const [provForm, setProvForm] = useState({
    id: "",
    name: "",
    apiType: "openai_chat" as "openai_chat" | "anthropic_messages" | "gemini_generate" | "ollama_chat" | "custom_http",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    apiKey: "",
  });

  // Rule editor state
  const [ruleForm, setRuleForm] = useState({
    name: "",
    trigger: "manual" as "manual" | "on_anomaly" | "on_interval" | "on_api_error",
    instruction: "",
  });

  // MCP tester state
  const [mcpToolName, setMcpToolName] = useState("audit_system_health");
  const [mcpArgsText, setMcpArgsText] = useState("{}");
  const [mcpResult, setMcpResult] = useState<string | null>(null);

  const loadState = async () => {
    try {
      const res = await ownerFetch("/api/buddy/state");
      const data = await res.json();
      if (data?.success) {
        setState(data);
        if (data.config?.agent?.activeDefaultAgentId?.startsWith("axioma-")) {
          setSelectedAgentId(data.config.agent.activeDefaultAgentId);
        }
        if (data.chats?.length && !data.chats.some((c: any) => c.id === selectedChatId)) {
          setSelectedChatId(data.chats[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const loadBackendScreen = async () => {
    try {
      const res = await ownerFetch("/api/buddy/backend-screen");
      const data = await res.json();
      if (data?.success) setBackendScreen(data);
    } catch {
      // ignore
    }
  };

  const refreshSandboxFiles = async () => {
    try {
      const res = await ownerFetch("/api/buddy/sandbox/exec", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "list_workspace" }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.result?.files)) {
        setSandboxFiles(data.result.files);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadState();
    void loadBackendScreen();
  }, [refreshTrigger]);

  useEffect(() => {
    if (subTab === "termux_sandbox") {
      void loadBackendScreen();
      void loadState();
      void refreshSandboxFiles();
    }
  }, [subTab]);

  const notify = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 5500);
  };

  const syncAfterChange = async () => {
    await loadState();
    await loadBackendScreen();
    onBuddyStateChanged?.();
  };

  const themeCfg = state?.config?.theme || { mode: "dark", surface: "axioma_obsidian", accent: "#06B6D4" };
  const palette = resolveBuddyPalette(themeCfg.mode, themeCfg.surface, themeCfg.accent);

  const handleToggleSwarmAgent = (id: string) => {
    setSwarmAgentIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleRunParallelSwarm = async () => {
    if (!swarmTask.trim() || busyAction) return;
    setBusyAction("swarm");
    try {
      const res = await ownerFetch("/api/buddy/swarm/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: selectedChatId,
          task: swarmTask.trim(),
          agentIds: swarmAgentIds,
          preferChannel,
          screen: {
            activeTab,
            urlPath: window.location.pathname,
            viewport: { width: window.innerWidth, height: window.innerHeight },
            visibleHeadings: ["Axioma Asistente Generalista Encarnado"],
            recentErrors: [],
          },
        }),
      });
      const data = await res.json();
      if (data?.success) {
        await syncAfterChange();
        notify(
          `Enjambre paralelo completado (${data.swarmReport?.outcomes?.length || 0} nodos en ${data.swarmReport?.totalDurationMs || 0}ms).`
        );
      } else {
        notify(data?.error || "Error ejecutando enjambre AxiomAI.");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleExecSandbox = async (
    action: "system_telemetry" | "list_workspace" | "read_file" | "write_file" | "delete_file" | "run_node" | "run_python",
    overrideFilePath?: string
  ) => {
    setBusyAction(`sbx_${action}`);
    try {
      const res = await ownerFetch("/api/buddy/sandbox/exec", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          filePath: overrideFilePath || sandboxFilePath.trim() || undefined,
          content: action === "write_file" ? sandboxCode : undefined,
          code: action === "run_node" || action === "run_python" ? sandboxCode : undefined,
        }),
      });
      const data = await res.json();
      if (data?.success) {
        setSandboxOutput(data.result);
        if (Array.isArray(data.result?.files)) {
          setSandboxFiles(data.result.files);
        }
        if (action === "read_file" && typeof data.result?.stdout === "string") {
          setSandboxCode(data.result.stdout);
          if (overrideFilePath) setSandboxFilePath(overrideFilePath);
        }
        notify(`Sandbox Linux (${action}) ejecutado en ${data.result?.durationMs ?? 0}ms.`);
      } else {
        notify(data?.error || "Error en sandbox Linux.");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleGenerateTermuxScript = async () => {
    setBusyAction("termux_script");
    try {
      const res = await ownerFetch("/api/buddy/termux-bridge/script?deviceId=termux-android-1");
      const data = await res.json();
      if (data?.success) {
        setBridgeScript(data);
        notify("Script puente Termux firmado listo para copiar en Android.");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSandboxAction = async (action: "start" | "restart") => {
    setBusyAction(`sandbox_${action}`);
    try {
      const res = await ownerFetch(`/api/buddy/sandbox-copy/${action}`, { method: "POST" });
      const data = await res.json();
      if (data?.success) {
        await syncAfterChange();
        notify(
          action === "restart"
            ? "Copia exacta Zambox C++ (:18080/ws) y Ollama (:11434) reiniciados."
            : "Copia exacta Zambox C++ (:18080/ws) en línea."
        );
      } else {
        notify(data?.error || "Error controlando copia Zambox C++.");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestWsInference = async (preferSource: "user_termux_first" | "sandbox_only") => {
    if (!wsTestQuery.trim()) return;
    setBusyAction("ws_infer");
    try {
      const res = await ownerFetch("/api/buddy/termux-bridge/infer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: wsTestQuery.trim(), preferSource }),
      });
      const data = await res.json();
      if (data?.success) {
        setWsTestResult(data.result);
        await syncAfterChange();
        notify(
          `Inferencia respondida por ${data.result?.source === "user_termux_ws" ? "Termux Móvil" : "Zambox C++ :18080"}`
        );
      } else {
        notify(data?.error || "Error en inferencia WebSocket.");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunNativeNode = async (agentId: string, customPrompt?: string) => {
    setSelectedAgentId(agentId);
    setSubTab("chats");
    setBusyAction(`agent_${agentId}`);
    try {
      const res = await ownerFetch("/api/buddy/agent/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: selectedChatId,
          agentId,
          preferChannel,
          message:
            customPrompt ||
            `Ejecuta auditoría completa como nodo nativo ${agentId}: revisa sandbox Linux, Zambox C++ (:18080/ws) y controles visibles.`,
        }),
      });
      const data = await res.json();
      if (data?.success) {
        await syncAfterChange();
        notify(`Nodo ${agentId} ejecutado (${data.assistantMessage?.inferenceChannel || "ok"}).`);
      } else {
        notify(data?.error || "Error ejecutando nodo AxiomAI.");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const txt = chatInput.trim();
    if (!txt || busyAction) return;
    setChatInput("");
    setBusyAction("chat");
    try {
      const res = await ownerFetch("/api/buddy/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: selectedChatId,
          message: txt,
          agentId: selectedAgentId,
          preferChannel,
          screen: {
            activeTab,
            urlPath: window.location.pathname,
            viewport: { width: window.innerWidth, height: window.innerHeight },
            visibleHeadings: ["Axioma Asistente Generalista Encarnado"],
            recentErrors: [],
          },
        }),
      });
      const data = await res.json();
      if (data?.success) {
        await syncAfterChange();
        if (Array.isArray(data.frontendCommands)) {
          for (const cmd of data.frontendCommands) {
            if (cmd.type === "navigate_tab" && cmd.target) onNavigateTab(cmd.target);
          }
        }
      } else {
        notify(data?.error || "Error ejecutando Axioma Asistente.");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateChat = async () => {
    setBusyAction("new_chat");
    try {
      const res = await ownerFetch("/api/buddy/chats/new", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (data?.success && data.chat?.id) {
        setSelectedChatId(data.chat.id);
        await syncAfterChange();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteChat = async (id: string) => {
    await ownerFetch(`/api/buddy/chats/${encodeURIComponent(id)}`, { method: "DELETE" });
    await syncAfterChange();
  };

  const handleDecideApproval = async (id: string, approved: boolean, changeNote?: string) => {
    setBusyAction(`apr-${id}`);
    try {
      const res = await ownerFetch(`/api/buddy/approval/${encodeURIComponent(id)}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved, changeNote }),
      });
      const data = await res.json();
      if (data?.success) {
        setChangeOpenId(null);
        await syncAfterChange();
        if (data.frontendCommand?.type === "navigate_tab") {
          onNavigateTab(data.frontendCommand.target);
        }
        notify(approved ? "Intervención aprobada y ejecutada." : "Decisión registrada.");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleExecApiTerminal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiUrl.trim() || busyAction) return;
    let parsedHeaders: Record<string, string> = {};
    try {
      parsedHeaders = apiHeadersText.trim() ? JSON.parse(apiHeadersText) : {};
    } catch {
      notify("Headers JSON inválidos.");
      return;
    }

    setBusyAction("api_exec");
    try {
      const res = await ownerFetch("/api/buddy/api-terminal/exec", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: apiMethod,
          url: apiUrl.trim(),
          providerId: apiProviderId || undefined,
          headers: parsedHeaders,
          body: apiMethod === "GET" ? undefined : apiBodyText,
        }),
      });
      const data = await res.json();
      setApiResult(data?.result || data);
      if (!data?.success) notify(data?.error || "Error en petición HTTP.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleAnalyzeApiWithAxioma = async () => {
    if (!apiResult) return;
    setSubTab("chats");
    setBusyAction("chat");
    try {
      const snippet = JSON.stringify(apiResult.parsedJson ?? apiResult.bodyText ?? apiResult).slice(0, 1400);
      await ownerFetch("/api/buddy/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: selectedChatId,
          agentId: "axioma-synthesizer",
          message: `Analiza esta respuesta del Terminal HTTP (HTTP ${apiResult.status}, ${apiResult.latencyMs}ms en ${apiResult.finalUrl || apiUrl}):\n${snippet}`,
        }),
      });
      await syncAfterChange();
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateConfig = async (patch: any) => {
    setBusyAction("cfg");
    try {
      const res = await ownerFetch("/api/buddy/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (data?.success) {
        await syncAfterChange();
        notify("Configuración de Axioma Asistente guardada.");
      } else {
        notify(data?.error || "Error actualizando configuración.");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!provForm.name.trim() || !provForm.baseUrl.trim()) return;
    setBusyAction("save_prov");
    try {
      const res = await ownerFetch("/api/buddy/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(provForm),
      });
      const data = await res.json();
      if (data?.success) {
        setProvForm({
          id: "",
          name: "",
          apiType: "openai_chat",
          baseUrl: "https://api.openai.com/v1",
          model: "gpt-4o-mini",
          apiKey: "",
        });
        await syncAfterChange();
        notify("Motor de inferencia guardado de forma segura en servidor.");
      } else {
        notify(data?.error || "Error guardando motor de inferencia.");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckProvider = async (id: string) => {
    setBusyAction(`check-${id}`);
    try {
      const res = await ownerFetch(`/api/buddy/providers/${encodeURIComponent(id)}/check`, {
        method: "POST",
      });
      const data = await res.json();
      await syncAfterChange();
      notify(data?.check?.message || "Verificación finalizada.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunMcpTool = async () => {
    let parsedArgs = {};
    try {
      parsedArgs = mcpArgsText.trim() ? JSON.parse(mcpArgsText) : {};
    } catch {
      notify("Argumentos JSON inválidos.");
      return;
    }
    setBusyAction("mcp_call");
    try {
      const res = await ownerFetch("/api/buddy/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: Date.now(),
          method: "tools/call",
          params: { name: mcpToolName, arguments: parsedArgs },
        }),
      });
      const data = await res.json();
      setMcpResult(JSON.stringify(data, null, 2));
      await syncAfterChange();
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleForm.name.trim() || !ruleForm.instruction.trim()) return;
    const res = await ownerFetch("/api/buddy/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ruleForm),
    });
    const data = await res.json();
    if (data?.success) {
      setRuleForm({ name: "", trigger: "manual", instruction: "" });
      await syncAfterChange();
      notify("Regla de auditoría guardada.");
    } else {
      notify(data?.error || "Error guardando regla.");
    }
  };

  if (loading && !state) {
    return (
      <div className="p-8 text-sm text-cyan-300/80 font-mono">
        Inicializando Axioma Asistente Generalista Encarnado...
      </div>
    );
  }

  const activeChat = state?.chats?.find((c: any) => c.id === selectedChatId) || state?.chats?.[0];
  const pendingApprovals = (state?.approvals || []).filter((a: any) => a.status === "pending");

  return (
    <div
      style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.line }}
      className="rounded-2xl border overflow-hidden shadow-[0_20px_50px_rgba(2,6,23,0.65)]"
    >
      {/* Top Workspace Header */}
      <div
        style={{ backgroundColor: palette.card, borderColor: palette.line }}
        className="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5">
          <div
            style={{ backgroundColor: palette.card2, borderColor: palette.outline }}
            className="w-12 h-12 rounded-full border flex items-center justify-center shrink-0"
          >
            <AxiomaCoreEmblem
              mood={busyAction ? "thinking" : pendingApprovals.length > 0 ? "paused" : "idle"}
              size={42}
              accent={palette.accent}
            />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-semibold tracking-tight">
                Axioma Asistente Generalista Encarnado
              </h2>
              <span
                style={{ backgroundColor: palette.accentSoft, color: palette.accent }}
                className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold flex items-center gap-1"
              >
                <Lock className="w-3 h-3" />
                Ecosistema Cerrado AxiomAI
              </span>
            </div>
            <div style={{ color: palette.muted }} className="text-xs flex flex-wrap items-center gap-2 tabular-nums mt-0.5">
              <span>Linux {state?.linuxEnvironment?.arch || "x64"}</span>
              <span aria-hidden="true">·</span>
              <span>
                Inferencia:{" "}
                {state?.config?.agent?.mode === "termux_ws_auto"
                  ? "Termux WS + Zambox Auto"
                  : state?.config?.agent?.mode === "third_party_api"
                    ? "Motor HTTP Elegido por Usuario"
                    : state?.config?.agent?.mode === "axioma_native_optional"
                      ? "Motor AXIOMA :8089"
                      : "Autónomo Sin LLM"}
              </span>
              <span aria-hidden="true">·</span>
              <span style={{ color: palette.ok }}>Agentes 3ros Bloqueados</span>
              <span aria-hidden="true">·</span>
              <span>
                {state?.termuxBridge?.userTermuxOnline
                  ? "Termux WS :8080 ONLINE"
                  : state?.termuxBridge?.sandboxCopy?.running
                    ? "Zambox C++ :18080 ONLINE"
                    : "Zambox Standby"}
              </span>
              {pendingApprovals.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: palette.accent }} className="font-semibold">
                    {pendingApprovals.length} pendientes
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Segmented Sub-Navigation */}
        <div
          style={{ backgroundColor: palette.card2, borderColor: palette.line }}
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl border"
        >
          {[
            { id: "chats", label: "Núcleo & Enjambre", icon: Bot },
            { id: "termux_sandbox", label: "Sandbox Linux & WS", icon: Box },
            { id: "api_terminal", label: "Terminal HTTP", icon: Terminal },
            { id: "providers", label: "Nodos & Inferencia", icon: KeyRound },
            { id: "mcp", label: "MCP & Herramientas", icon: Wrench },
            { id: "safety", label: "Seguridad & Reglas", icon: Shield },
            { id: "appearance", label: "Apariencia & Orbe", icon: Palette },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id as BuddySubTab)}
                style={{
                  backgroundColor: active ? palette.accent : "transparent",
                  color: active ? palette.onAccent : palette.text2,
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div
          style={{ backgroundColor: palette.accentSoft, color: palette.text, borderColor: palette.accent }}
          className="px-5 py-2 border-b text-xs font-medium flex items-center justify-between"
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SUBTAB 1: CHATS, PARALLEL SWARM ORCHESTRATION & APPROVALS */}
      {subTab === "chats" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
          {/* Left Rail: Parallel Swarm + Sessions + Pending Approvals */}
          <div
            style={{ borderColor: palette.line, backgroundColor: palette.card }}
            className="lg:col-span-4 border-b lg:border-b-0 lg:border-r p-4 flex flex-col gap-5"
          >
            {/* Parallel Multi-Agent Swarm Orchestrator */}
            <div
              style={{ backgroundColor: palette.bg, borderColor: palette.outline }}
              className="p-3.5 rounded-xl border space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <Layers style={{ color: palette.accent }} className="w-3.5 h-3.5" />
                  Orquestador Paralelo AxiomAI
                </span>
                <span style={{ color: palette.muted }} className="text-[11px] font-mono tabular-nums">
                  {swarmAgentIds.length} nodos
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(state?.defaultAgents || []).map((ag: any) => {
                  const checked = swarmAgentIds.includes(ag.id);
                  return (
                    <button
                      key={ag.id}
                      type="button"
                      onClick={() => handleToggleSwarmAgent(ag.id)}
                      style={{
                        backgroundColor: checked ? palette.accentSoft : palette.card,
                        borderColor: checked ? palette.accent : palette.line,
                        color: checked ? palette.text : palette.muted,
                      }}
                      className="px-2 py-1.5 rounded-lg border text-left text-[11px] font-mono truncate cursor-pointer flex items-center justify-between gap-1"
                      title={ag.name}
                    >
                      <span className="truncate">{ag.roleTag || ag.id}</span>
                      {checked && <Check style={{ color: palette.accent }} className="w-3 h-3 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <input
                type="text"
                value={swarmTask}
                onChange={(e) => setSwarmTask(e.target.value)}
                placeholder="Objetivo complejo para ejecución simultánea..."
                style={{ backgroundColor: palette.card, color: palette.text, borderColor: palette.line }}
                className="w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none"
              />

              <button
                type="button"
                disabled={busyAction === "swarm" || !swarmTask.trim()}
                onClick={() => void handleRunParallelSwarm()}
                style={{ backgroundColor: palette.accent, color: palette.onAccent }}
                className="w-full py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45"
              >
                <Layers className="w-3.5 h-3.5" />
                {busyAction === "swarm"
                  ? "Orquestando nodos en paralelo..."
                  : `Ejecutar ${swarmAgentIds.length} Agentes en Paralelo`}
              </button>
            </div>

            {/* Sessions */}
            <div style={{ borderColor: palette.line }} className="pt-4 border-t">
              <div className="flex items-center justify-between mb-2.5">
                <span style={{ color: palette.muted }} className="text-xs font-medium">
                  Sesiones del Asistente
                </span>
                <button
                  type="button"
                  onClick={handleCreateChat}
                  style={{ backgroundColor: palette.card2, color: palette.text }}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nueva
                </button>
              </div>
              <div className="space-y-1.5 max-h-[160px] overflow-y-auto">
                {(state?.chats || []).map((c: any) => {
                  const active = c.id === activeChat?.id;
                  return (
                    <div
                      key={c.id}
                      style={{
                        backgroundColor: active ? palette.card2 : "transparent",
                        borderColor: active ? palette.outline : palette.line,
                      }}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedChatId(c.id)}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <div className="text-xs font-medium truncate">{c.title}</div>
                        <div style={{ color: palette.muted }} className="text-[11px] tabular-nums">
                          {c.messages?.length || 0} mensajes
                        </div>
                      </button>
                      {(state?.chats?.length || 0) > 1 && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteChat(c.id)}
                          style={{ color: palette.muted }}
                          className="p-1 hover:opacity-80 cursor-pointer"
                          title="Eliminar sesión"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Human Approval Queue */}
            <div style={{ borderColor: palette.line }} className="pt-4 border-t">
              <div className="flex items-center justify-between mb-2">
                <span style={{ color: palette.muted }} className="text-xs font-medium">
                  Tarjetas de Aprobación ({pendingApprovals.length})
                </span>
              </div>
              {pendingApprovals.length === 0 ? (
                <div style={{ color: palette.muted }} className="text-xs">
                  Sin intervenciones pendientes. Axioma solicita autorización antes de mutar servidores o enviar APIs externas.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {pendingApprovals.map((apr: any) => (
                    <div
                      key={apr.id}
                      style={{ backgroundColor: palette.card2, borderColor: palette.accent }}
                      className="p-3 rounded-xl border space-y-2"
                    >
                      <div className="text-xs font-semibold">{apr.title}</div>
                      <div style={{ color: palette.text2 }} className="text-[11px] leading-snug">
                        {apr.summary}
                      </div>
                      {changeOpenId === apr.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={changeInputs[apr.id] || ""}
                            onChange={(e) =>
                              setChangeInputs((prev) => ({ ...prev, [apr.id]: e.target.value }))
                            }
                            placeholder="Indica qué ajustar..."
                            style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                            className="flex-1 px-2 py-1 text-xs rounded-md border outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              void handleDecideApproval(apr.id, false, changeInputs[apr.id] || "")
                            }
                            style={{ backgroundColor: palette.accent, color: palette.onAccent }}
                            className="px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
                          >
                            Aplicar
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDecideApproval(apr.id, true)}
                            style={{ backgroundColor: palette.ok, color: "#020617" }}
                            className="flex-1 py-1 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Aprobar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDecideApproval(apr.id, false)}
                            style={{ backgroundColor: palette.card, color: palette.err, borderColor: palette.line }}
                            className="py-1 px-2 rounded-md border text-xs font-medium flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Denegar
                          </button>
                          <button
                            type="button"
                            onClick={() => setChangeOpenId(apr.id)}
                            style={{ backgroundColor: palette.card, color: palette.text2, borderColor: palette.line }}
                            className="py-1 px-2 rounded-md border text-xs font-medium flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Cambiar
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Chat & Parallel Swarm Stream */}
          <div className="lg:col-span-8 flex flex-col">
            <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[540px]">
              {(activeChat?.messages || []).map((m: any) => {
                const isUser = m.role === "user";
                return (
                  <div key={m.id} className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
                    <div
                      style={{
                        backgroundColor: isUser ? palette.accent : palette.card,
                        color: isUser ? palette.onAccent : palette.text,
                        borderColor: isUser ? "transparent" : palette.line,
                      }}
                      className={`max-w-[90%] rounded-xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                        isUser ? "" : "border"
                      }`}
                    >
                      {m.content}
                    </div>

                    {m.swarmReport && (
                      <div
                        style={{ backgroundColor: palette.card, borderColor: palette.outline }}
                        className="mt-2 w-full max-w-[90%] rounded-xl border p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs font-mono">
                          <span style={{ color: palette.accent }} className="font-semibold">
                            Traza Paralela AxiomAI ({m.swarmReport.outcomes?.length || 0} nodos)
                          </span>
                          <span style={{ color: palette.muted }} className="tabular-nums">
                            {m.swarmReport.totalDurationMs}ms · {m.swarmReport.inferenceChannelUsed}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {(m.swarmReport.outcomes || []).map((o: any) => (
                            <div
                              key={o.agentId}
                              style={{ backgroundColor: palette.bg, borderColor: palette.line }}
                              className="p-2.5 rounded-lg border text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between font-mono text-[11px]">
                                <span className="font-semibold">{o.roleTag} · {o.name}</span>
                                <span style={{ color: o.ok ? palette.ok : palette.err }} className="tabular-nums">
                                  {o.ok ? "OK" : "ERR"} · {o.durationMs}ms
                                </span>
                              </div>
                              <div style={{ color: palette.text2 }} className="text-[11px] leading-snug">
                                {o.summary}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div style={{ color: palette.muted }} className="mt-1 text-[11px] flex items-center gap-2 tabular-nums">
                      <span>{m.modeUsed || (isUser ? "propietario" : "axioma")}</span>
                      {Array.isArray(m.toolCalls) && m.toolCalls.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{m.toolCalls.length} herramientas MCP</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleChatSubmit}
              style={{ backgroundColor: palette.card, borderColor: palette.line }}
              className="p-4 border-t space-y-2.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Nodo AxiomAI activo"
                  value={selectedAgentId}
                  onChange={(e) => setSelectedAgentId(e.target.value)}
                  style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                  className="px-2.5 py-1.5 rounded-lg border text-xs font-medium outline-none"
                >
                  {(state?.defaultAgents || []).map((ag: any) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.name} ({ag.roleTag})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Canal de inferencia elegido por el usuario"
                  value={preferChannel}
                  onChange={(e) => setPreferChannel(e.target.value as any)}
                  style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                  className="px-2.5 py-1.5 rounded-lg border text-xs outline-none"
                >
                  <option value="auto_termux_ws">Inferencia Auto: Termux WS :8080 -&gt; Zambox C++ :18080</option>
                  <option value="sandbox_only">Solo Zambox C++ (:18080/ws)</option>
                  <option value="agent_provider">Motor HTTP/LLM elegido por usuario</option>
                  <option value="autonomous">Autónomo AxiomAI Sin LLM</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "Audita Linux, sandbox interno, Zambox C++ y UI activa",
                  "Ejecuta en paralelo todos los nodos para diagnóstico completo",
                  "Inspecciona archivo server.ts",
                  "Verifica y ancla cadena SHA-256",
                  "Abre la solapa fss_matrix en el frontend",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setChatInput(preset)}
                    style={{ backgroundColor: palette.card2, color: palette.text2 }}
                    className="px-2.5 py-1 rounded-md text-xs hover:opacity-90 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={`Ordena a ${selectedAgentId} (auditoría, enjambre paralelo, sandbox o GUI)...`}
                  style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border text-sm outline-none"
                />
                <button
                  type="submit"
                  disabled={busyAction === "chat" || !chatInput.trim()}
                  style={{ backgroundColor: palette.accent, color: palette.onAccent }}
                  className="px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-1.5 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {busyAction === "chat" ? "Procesando..." : "Enviar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUBTAB 2: BACKEND LINUX SANDBOX, TERMUX WS BRIDGE & ZAMBOX C++ */}
      {subTab === "termux_sandbox" && (
        <div className="p-5 space-y-5">
          {/* Confined Backend Linux Sandbox Workspace */}
          <div
            style={{ backgroundColor: palette.card, borderColor: palette.outline }}
            className="p-4 rounded-xl border space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold flex items-center gap-2">
                  <Box style={{ color: palette.accent }} className="w-4 h-4" />
                  Sandbox Linux Interno del Backend ({state?.sandboxEnvironment?.root || "/tmp/axioma_assistant_sandbox"})
                </h3>
                <p style={{ color: palette.muted }} className="text-xs mt-0.5">
                  Espacio aislado en el backend Linux donde Axioma Asistente inspecciona telemetría real del SO y ejecuta scripts Python3 stdlib o Node.js sin agentes de terceros.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleExecSandbox("system_telemetry")}
                  style={{ backgroundColor: palette.card2, color: palette.text }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  Telemetría Linux Real
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => void handleExecSandbox("list_workspace")}
                  style={{ backgroundColor: palette.card2, color: palette.text2 }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Listar ({sandboxFiles.length})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Editor + Runner */}
              <div className="lg:col-span-8 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={sandboxFilePath}
                    onChange={(e) => setSandboxFilePath(e.target.value)}
                    placeholder="nombre_script.py o script.js"
                    style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                    className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border text-xs font-mono outline-none"
                  />
                  <select
                    value={sandboxRuntime}
                    onChange={(e) => setSandboxRuntime(e.target.value as any)}
                    style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                    className="px-2.5 py-1.5 rounded-lg border text-xs"
                  >
                    <option value="run_python">Python 3 (Stdlib Aislado)</option>
                    <option value="run_node">Node.js Sandbox</option>
                  </select>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => void handleExecSandbox("write_file")}
                    style={{ backgroundColor: palette.card2, color: palette.text }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                    Guardar
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() => void handleExecSandbox(sandboxRuntime)}
                    style={{ backgroundColor: palette.accent, color: palette.onAccent }}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Ejecutar en Sandbox
                  </button>
                </div>

                <textarea
                  rows={5}
                  value={sandboxCode}
                  onChange={(e) => setSandboxCode(e.target.value)}
                  style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                  className="w-full p-3 rounded-xl border text-xs font-mono outline-none"
                />

                {sandboxOutput && (
                  <div
                    style={{ backgroundColor: palette.bg, borderColor: palette.line }}
                    className="p-3 rounded-xl border space-y-1.5 text-xs font-mono"
                  >
                    <div className="flex items-center justify-between tabular-nums">
                      <span style={{ color: sandboxOutput.ok ? palette.ok : palette.err }} className="font-semibold">
                        Exit {sandboxOutput.exitCode} · {sandboxOutput.durationMs}ms ({sandboxOutput.action})
                      </span>
                      <span style={{ color: palette.muted }}>{sandboxOutput.sandboxRoot}</span>
                    </div>
                    {sandboxOutput.stdout && (
                      <pre style={{ color: palette.text }} className="whitespace-pre-wrap overflow-x-auto max-h-[160px]">
                        {sandboxOutput.stdout}
                      </pre>
                    )}
                    {sandboxOutput.stderr && (
                      <pre style={{ color: palette.err }} className="whitespace-pre-wrap overflow-x-auto max-h-[100px]">
                        {sandboxOutput.stderr}
                      </pre>
                    )}
                  </div>
                )}
              </div>

              {/* Confined Files List */}
              <div
                style={{ backgroundColor: palette.bg, borderColor: palette.line }}
                className="lg:col-span-4 p-3 rounded-xl border space-y-2"
              >
                <div style={{ color: palette.muted }} className="text-xs font-medium">
                  Archivos en Sandbox ({sandboxFiles.length})
                </div>
                {sandboxFiles.length === 0 ? (
                  <div style={{ color: palette.muted }} className="text-xs">
                    Workspace limpio. Guarda un archivo para persistirlo dentro del sandbox Linux.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-[210px] overflow-y-auto">
                    {sandboxFiles.map((f) => (
                      <div
                        key={f.path}
                        style={{ backgroundColor: palette.card, borderColor: palette.line }}
                        className="px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs font-mono"
                      >
                        <button
                          type="button"
                          onClick={() => void handleExecSandbox("read_file", f.path)}
                          className="truncate text-left flex-1 hover:underline cursor-pointer"
                        >
                          {f.path}
                        </button>
                        <span style={{ color: palette.muted }} className="text-[11px] tabular-nums shrink-0">
                          {f.sizeBytes}B
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleExecSandbox("delete_file", f.path)}
                          style={{ color: palette.muted }}
                          className="p-0.5 hover:opacity-80 cursor-pointer"
                          title="Eliminar del sandbox"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Termux Mobile WebSocket Auto Service */}
            <div
              style={{ backgroundColor: palette.card, borderColor: palette.line }}
              className="p-4 rounded-xl border space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wifi
                    style={{
                      color: state?.termuxBridge?.userTermuxOnline ? palette.ok : palette.muted,
                    }}
                    className="w-4 h-4"
                  />
                  <h3 className="text-sm font-semibold">
                    Servicio WebSocket Termux (ws://127.0.0.1:8080/ws)
                  </h3>
                </div>
                <span
                  style={{
                    color: state?.termuxBridge?.userTermuxOnline ? palette.ok : palette.accent,
                  }}
                  className="text-xs font-mono font-semibold"
                >
                  {state?.termuxBridge?.userTermuxOnline ? "CONECTADO" : "EN ESPERA -> ZAMBOX"}
                </span>
              </div>
              <p style={{ color: palette.muted }} className="text-xs leading-relaxed">
                Cuando tu dispositivo Android ejecuta el motor C++ en Termux (puerto 8080), Axioma Asistente consume esa inferencia local automáticamente o conmuta a Zambox C++.
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleGenerateTermuxScript()}
                  disabled={busyAction === "termux_script"}
                  style={{ backgroundColor: palette.accent, color: palette.onAccent }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Generar script puente Termux
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await ownerFetch("/api/buddy/termux-bridge/revoke", { method: "POST" });
                    setBridgeScript(null);
                    notify("Tokens puente Termux revocados.");
                  }}
                  style={{ backgroundColor: palette.card2, color: palette.text2 }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                >
                  Revocar enlaces
                </button>
              </div>

              {(state?.termuxBridge?.peers || []).length > 0 && (
                <div
                  style={{ backgroundColor: palette.bg, borderColor: palette.line }}
                  className="p-2.5 rounded-lg border space-y-1 text-xs font-mono"
                >
                  {(state?.termuxBridge?.peers || []).map((peer: any) => (
                    <div key={peer.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{peer.deviceLabel} ({peer.role})</span>
                      <span style={{ color: peer.termuxConnected ? palette.ok : palette.muted }}>
                        {peer.termuxConnected ? "ONLINE" : "esperando :8080"}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {bridgeScript && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span style={{ color: palette.text2 }} className="text-xs font-medium">
                      Pega esto en Termux Android:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(bridgeScript.script);
                        notify("Script copiado al portapapeles.");
                      }}
                      style={{ backgroundColor: palette.card2, color: palette.text }}
                      className="px-2.5 py-1 rounded text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      Copiar
                    </button>
                  </div>
                  <pre
                    style={{ backgroundColor: palette.bg, color: palette.text2, borderColor: palette.line }}
                    className="p-2.5 rounded-lg border text-[11px] font-mono overflow-x-auto max-h-[150px]"
                  >
                    {bridgeScript.script}
                  </pre>
                </div>
              )}
            </div>

            {/* Cloud Linux Zambox Exact Copy Panel */}
            <div
              style={{ backgroundColor: palette.card, borderColor: palette.line }}
              className="p-4 rounded-xl border space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cpu
                    style={{
                      color: state?.termuxBridge?.sandboxCopy?.running ? palette.ok : palette.accent,
                    }}
                    className="w-4 h-4"
                  />
                  <h3 className="text-sm font-semibold">
                    Copia Exacta C++ + Ollama en Zambox (:18080/ws)
                  </h3>
                </div>
                <span
                  style={{
                    color: state?.termuxBridge?.sandboxCopy?.running ? palette.ok : palette.muted,
                  }}
                  className="text-xs font-mono font-semibold"
                >
                  {state?.termuxBridge?.sandboxCopy?.running
                    ? `ONLINE (PID ${state?.termuxBridge?.sandboxCopy?.pid || "?"})`
                    : "DETENIDO"}
                </span>
              </div>

              <div
                style={{ backgroundColor: palette.bg, borderColor: palette.line, color: palette.text2 }}
                className="p-3 rounded-lg border text-xs font-mono grid grid-cols-2 gap-1.5 tabular-nums"
              >
                <div>Binario C++: {state?.termuxBridge?.sandboxCopy?.compiled ? "Compilado" : "Pendiente"}</div>
                <div>WS Zambox: :{state?.termuxBridge?.sandboxCopy?.cppPort || 18080}/ws</div>
                <div>Ollama Loopback: :{state?.termuxBridge?.sandboxCopy?.ollamaPort || 11434}</div>
                <div>Spikes SNN: {state?.termuxBridge?.sandboxCopy?.vitals?.spikes ?? 0}</div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleSandboxAction("start")}
                  disabled={busyAction === "sandbox_start"}
                  style={{ backgroundColor: palette.ok, color: "#020617" }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {busyAction === "sandbox_start" ? "Iniciando..." : "Iniciar Copia Zambox"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSandboxAction("restart")}
                  disabled={busyAction === "sandbox_restart"}
                  style={{ backgroundColor: palette.card2, color: palette.text }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reiniciar C++ (:18080)
                </button>
              </div>

              {Array.isArray(backendScreen?.sandboxLogs) && backendScreen.sandboxLogs.length > 0 && (
                <pre
                  style={{ backgroundColor: palette.bg, color: palette.text2, borderColor: palette.line }}
                  className="p-2.5 rounded-lg border text-[11px] font-mono overflow-x-auto max-h-[140px]"
                >
                  {backendScreen.sandboxLogs
                    .slice(-12)
                    .map((l: any) => `[${l.stream}] ${l.text}`)
                    .join("\n")}
                </pre>
              )}
            </div>
          </div>

          {/* Live WebSocket Auto Inference Tester */}
          <div
            style={{ backgroundColor: palette.card, borderColor: palette.line }}
            className="p-4 rounded-xl border space-y-3"
          >
            <h4 className="text-sm font-semibold">
              Probar Inferencia Automática por WebSocket (11 filtros C++ + SNN + AXIOMA-FSS)
            </h4>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={wsTestQuery}
                onChange={(e) => setWsTestQuery(e.target.value)}
                style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                className="flex-1 min-w-[240px] px-3 py-2 rounded-lg border text-xs outline-none"
              />
              <button
                type="button"
                disabled={busyAction === "ws_infer"}
                onClick={() => void handleTestWsInference("user_termux_first")}
                style={{ backgroundColor: palette.accent, color: palette.onAccent }}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {busyAction === "ws_infer" ? "Infiriendo..." : "Inferir Auto (Termux -> Zambox)"}
              </button>
              <button
                type="button"
                disabled={busyAction === "ws_infer"}
                onClick={() => void handleTestWsInference("sandbox_only")}
                style={{ backgroundColor: palette.card2, color: palette.text }}
                className="px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Forzar Zambox C++ (:18080)
              </button>
            </div>
            {wsTestResult && (
              <div
                style={{ backgroundColor: palette.bg, borderColor: palette.line, color: palette.text2 }}
                className="p-3 rounded-lg border text-xs space-y-1.5"
              >
                <div className="font-mono font-semibold" style={{ color: palette.ok }}>
                  Canal: {wsTestResult.source} ({wsTestResult.peerLabel}) · Modelo: {wsTestResult.ollama_model} ·{" "}
                  {wsTestResult.processing_time_ms}ms · Spikes SNN: {wsTestResult.spikes}
                </div>
                <div className="whitespace-pre-wrap">{wsTestResult.response}</div>
              </div>
            )}
          </div>

          {/* Live Backend Screen & Frontend Accessibility Tree */}
          <div
            style={{ backgroundColor: palette.card, borderColor: palette.line }}
            className="p-4 rounded-xl border space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Monitor style={{ color: palette.accent }} className="w-4 h-4" />
                <h4 className="text-sm font-semibold">
                  Visión de Pantalla Backend + Árbol GUI Encarnado
                </h4>
              </div>
              <button
                type="button"
                onClick={() => void loadBackendScreen()}
                style={{ backgroundColor: palette.card2, color: palette.text2 }}
                className="px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                Actualizar pantalla
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
              <div
                style={{ backgroundColor: palette.bg, borderColor: palette.line }}
                className="p-3 rounded-lg border space-y-1.5 font-mono"
              >
                <div className="font-semibold" style={{ color: palette.text }}>
                  Pantalla Backend Linux
                </div>
                <div style={{ color: palette.muted }}>
                  Express :3000 | Zambox C++ :{backendScreen?.backend?.sandboxCopy?.cppPort || 18080} | AXIOMA:{" "}
                  {backendScreen?.backend?.axiomaNative?.activeModelId || "n/d"}
                </div>
                <div className="space-y-0.5 max-h-[140px] overflow-y-auto">
                  {(backendScreen?.backend?.expressTraffic || []).slice(0, 6).map((req: any, idx: number) => (
                    <div key={idx} style={{ color: palette.text2 }}>
                      {req.method} {req.path} -&gt; HTTP {req.status} ({req.durationMs}ms)
                    </div>
                  ))}
                </div>
              </div>

              <div
                style={{ backgroundColor: palette.bg, borderColor: palette.line }}
                className="p-3 rounded-lg border space-y-1.5 font-mono"
              >
                <div className="font-semibold" style={{ color: palette.text }}>
                  Árbol DOM Frontend ({backendScreen?.frontend?.activeTab || activeTab})
                </div>
                <div style={{ color: palette.muted }}>
                  Controles visibles: {backendScreen?.frontend?.elements?.length || 0}
                </div>
                <div className="space-y-0.5 max-h-[140px] overflow-y-auto">
                  {(backendScreen?.frontend?.elements || []).slice(0, 8).map((el: any) => (
                    <div key={el.nodeId} style={{ color: palette.text2 }} className="truncate">
                      [{el.role}] &quot;{el.label}&quot; -&gt; {el.selector}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: HTTP / INFERENCE TERMINAL */}
      {subTab === "api_terminal" && (
        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold">Terminal HTTP & Endpoints de Inferencia</h3>
              <p style={{ color: palette.muted }} className="text-xs">
                Ejecuta peticiones directas hacia endpoints elegidos por el usuario o servidores locales de inferencia sin exponer credenciales en el navegador.
              </p>
            </div>
          </div>

          <form onSubmit={handleExecApiTerminal} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <select
                value={apiMethod}
                onChange={(e) => setApiMethod(e.target.value as any)}
                style={{ backgroundColor: palette.card, color: palette.text, borderColor: palette.outline }}
                className="md:col-span-2 px-3 py-2 rounded-xl border text-xs font-mono"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="DELETE">DELETE</option>
              </select>
              <input
                type="url"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                placeholder="https://api.ejemplo.com/v1/..."
                style={{ backgroundColor: palette.card, color: palette.text, borderColor: palette.outline }}
                className="md:col-span-6 px-3 py-2 rounded-xl border text-xs font-mono outline-none"
              />
              <select
                value={apiProviderId}
                onChange={(e) => setApiProviderId(e.target.value)}
                style={{ backgroundColor: palette.card, color: palette.text, borderColor: palette.outline }}
                className="md:col-span-2 px-3 py-2 rounded-xl border text-xs"
              >
                <option value="">Sin credencial</option>
                {(state?.config?.providers || []).map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.hasApiKey ? "(Key OK)" : ""}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={busyAction === "api_exec"}
                style={{ backgroundColor: palette.accent, color: palette.onAccent }}
                className="md:col-span-2 px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {busyAction === "api_exec" ? "Ejecutando..." : "Ejecutar"}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label style={{ color: palette.muted }} className="block text-xs mb-1">
                  Headers JSON (soporta {"{{SAVED_KEY}}"})
                </label>
                <textarea
                  rows={4}
                  value={apiHeadersText}
                  onChange={(e) => setApiHeadersText(e.target.value)}
                  style={{ backgroundColor: palette.card, color: palette.text, borderColor: palette.outline }}
                  className="w-full p-2.5 rounded-xl border text-xs font-mono outline-none"
                />
              </div>
              <div>
                <label style={{ color: palette.muted }} className="block text-xs mb-1">
                  Body JSON (para POST / PUT)
                </label>
                <textarea
                  rows={4}
                  value={apiBodyText}
                  onChange={(e) => setApiBodyText(e.target.value)}
                  disabled={apiMethod === "GET"}
                  style={{ backgroundColor: palette.card, color: palette.text, borderColor: palette.outline }}
                  className="w-full p-2.5 rounded-xl border text-xs font-mono outline-none disabled:opacity-45"
                />
              </div>
            </div>
          </form>

          {apiResult && (
            <div
              style={{ backgroundColor: palette.card, borderColor: palette.line }}
              className="rounded-xl border p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                  <span style={{ color: apiResult.ok ? palette.ok : palette.err }} className="font-semibold">
                    HTTP {apiResult.status ?? "ERR"} {apiResult.statusText || ""}
                  </span>
                  <span style={{ color: palette.muted }}>{apiResult.latencyMs ?? 0} ms</span>
                </div>
                <button
                  type="button"
                  onClick={handleAnalyzeApiWithAxioma}
                  style={{ backgroundColor: palette.accentSoft, color: palette.accent }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer"
                >
                  Analizar respuesta con Axioma Asistente
                </button>
              </div>
              <pre
                style={{ backgroundColor: palette.bg, color: palette.text2, borderColor: palette.line }}
                className="p-3 rounded-lg border text-xs font-mono overflow-x-auto max-h-[300px]"
              >
                {apiResult.parsedJson
                  ? JSON.stringify(apiResult.parsedJson, null, 2)
                  : apiResult.bodyText || JSON.stringify(apiResult, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 4: AXIOMAI NODES & USER-SELECTED INFERENCE PROVIDERS */}
      {subTab === "providers" && (
        <div className="p-5 space-y-6">
          <div
            style={{ backgroundColor: palette.card, borderColor: palette.outline }}
            className="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2">
              <Lock style={{ color: palette.ok }} className="w-4 h-4 shrink-0" />
              <span>
                <strong>Ecosistema Cerrado AxiomAI:</strong> Los entornos de agentes externos (OpenCode, Claude Code, Codex, Copilot, AutoGPT, CrewAI) están deshabilitados. Tú eliges libremente el <strong>motor de inferencia</strong>.
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                id: "termux_ws_auto",
                title: "Termux WS + Zambox Auto",
                desc: "Consume el WebSocket C++ de Termux (:8080/ws) o conmuta a la copia exacta Zambox (:18080/ws).",
              },
              {
                id: "autonomous_auditor",
                title: "Autónomo AxiomAI (Sin LLM)",
                desc: "100% independiente de LLM externos. Opera herramientas MCP, sandbox Linux y orquestador determinístico.",
              },
              {
                id: "third_party_api",
                title: "Motor HTTP Elegido por Usuario",
                desc: "Usa la API de inferencia que configures abajo mientras la lógica y los nodos siguen siendo 100% AxiomAI.",
              },
              {
                id: "axioma_native_optional",
                title: "Motor Nativo AXIOMA (:8089)",
                desc: "Usa el demonio C++ AXIOMA-QNSS compilado en la nube.",
              },
            ].map((m) => {
              const selected = state?.config?.agent?.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    void handleUpdateConfig({
                      agent: { ...state.config.agent, mode: m.id },
                    })
                  }
                  style={{
                    backgroundColor: selected ? palette.card2 : palette.card,
                    borderColor: selected ? palette.accent : palette.line,
                  }}
                  className="p-4 rounded-xl border text-left space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{m.title}</span>
                    {selected && <Check style={{ color: palette.accent }} className="w-4 h-4 shrink-0" />}
                  </div>
                  <p style={{ color: palette.muted }} className="text-xs leading-relaxed">
                    {m.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* 6 Native Closed-Ecosystem AxiomAI Nodes */}
          <div style={{ borderColor: palette.line }} className="border-t pt-5 space-y-3">
            <h4 className="text-sm font-semibold">
              Nodos Generalistas Nativos AxiomAI (Kernel Cerrado Sin Terceros)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {(state?.defaultAgents || []).map((ag: any) => {
                const isSelected = selectedAgentId === ag.id;
                return (
                  <div
                    key={ag.id}
                    style={{
                      backgroundColor: isSelected ? palette.card2 : palette.card,
                      borderColor: isSelected ? palette.accent : palette.line,
                    }}
                    className="p-3.5 rounded-xl border flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{ag.name}</span>
                        <span style={{ color: palette.ok }} className="text-[11px] font-mono">
                          {ag.roleTag}
                        </span>
                      </div>
                      <div style={{ color: palette.muted }} className="text-[11px] font-mono">
                        {ag.harness} · {ag.specialty}
                      </div>
                      <p style={{ color: palette.text2 }} className="text-xs leading-snug">
                        {ag.description}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleRunNativeNode(ag.id)}
                        disabled={Boolean(busyAction)}
                        style={{ backgroundColor: palette.accent, color: palette.onAccent }}
                        className="flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        Ejecutar nodo
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateConfig({
                            agent: { ...state.config.agent, activeDefaultAgentId: ag.id },
                          })
                        }
                        style={{ backgroundColor: palette.card2, color: palette.text2, borderColor: palette.line }}
                        className="py-1.5 px-2.5 rounded-lg border text-xs cursor-pointer"
                      >
                        Fijar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* User-Chosen Inference Providers */}
          <div style={{ borderColor: palette.line }} className="border-t pt-5 space-y-3">
            <h4 className="text-sm font-semibold">Motores y Endpoints de Inferencia (Elección del Usuario)</h4>
            <div className="space-y-2">
              {(state?.config?.providers || []).map((p: any) => {
                const isActive = state?.config?.agent?.activeProviderId === p.id;
                return (
                  <div
                    key={p.id}
                    style={{
                      backgroundColor: palette.card,
                      borderColor: isActive ? palette.accent : palette.line,
                    }}
                    className="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium flex items-center gap-2">
                        <span>{p.name}</span>
                        <span style={{ color: palette.muted }} className="text-xs font-mono">
                          {p.apiType} · {p.model}
                        </span>
                      </div>
                      <div style={{ color: palette.muted }} className="text-xs font-mono truncate mt-0.5 tabular-nums">
                        {p.baseUrl} · {p.hasApiKey ? `Key ${p.apiKeyMask}` : "Sin API key"}
                        {p.lastCheck ? ` · ${p.lastCheck.ok ? "OK" : "Error"} (${p.lastCheck.latencyMs}ms)` : ""}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCheckProvider(p.id)}
                        disabled={busyAction === `check-${p.id}`}
                        style={{ backgroundColor: palette.card2, color: palette.text2 }}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Probar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleUpdateConfig({
                            agent: { ...state.config.agent, activeProviderId: p.id, mode: "third_party_api" },
                          })
                        }
                        style={{
                          backgroundColor: isActive ? palette.accent : palette.card2,
                          color: isActive ? palette.onAccent : palette.text,
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer"
                      >
                        {isActive ? "Activo" : "Usar inferencia"}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await ownerFetch(`/api/buddy/providers/${encodeURIComponent(p.id)}`, {
                            method: "DELETE",
                          });
                          await syncAfterChange();
                        }}
                        style={{ color: palette.muted }}
                        className="p-1.5 hover:opacity-80 cursor-pointer"
                        title="Eliminar endpoint de inferencia"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Add / Update Inference Provider Form */}
          <form
            onSubmit={handleSaveProvider}
            style={{ backgroundColor: palette.card, borderColor: palette.line }}
            className="p-4 rounded-xl border space-y-3"
          >
            <h4 className="text-sm font-semibold">Añadir servidor o API de inferencia</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <input
                type="text"
                placeholder="Nombre (ej. Mi Ollama o OpenRouter)"
                value={provForm.name}
                onChange={(e) => setProvForm((p) => ({ ...p, name: e.target.value }))}
                style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                className="px-3 py-2 rounded-lg border text-xs outline-none"
              />
              <select
                value={provForm.apiType}
                onChange={(e) => setProvForm((p) => ({ ...p, apiType: e.target.value as any }))}
                style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                className="px-3 py-2 rounded-lg border text-xs"
              >
                <option value="openai_chat">OpenAI / OpenRouter / vLLM / LM Studio</option>
                <option value="anthropic_messages">Anthropic Messages API</option>
                <option value="gemini_generate">Google Gemini REST</option>
                <option value="ollama_chat">Ollama Local</option>
                <option value="custom_http">HTTP Personalizado</option>
              </select>
              <input
                type="text"
                placeholder="Modelo (ej. qwen2.5:3b)"
                value={provForm.model}
                onChange={(e) => setProvForm((p) => ({ ...p, model: e.target.value }))}
                style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                className="px-3 py-2 rounded-lg border text-xs font-mono outline-none"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <input
                type="url"
                placeholder="Base URL (ej. http://127.0.0.1:11434)"
                value={provForm.baseUrl}
                onChange={(e) => setProvForm((p) => ({ ...p, baseUrl: e.target.value }))}
                style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                className="px-3 py-2 rounded-lg border text-xs font-mono outline-none"
              />
              <input
                type="password"
                placeholder="API Key (almacenada en servidor)"
                value={provForm.apiKey}
                onChange={(e) => setProvForm((p) => ({ ...p, apiKey: e.target.value }))}
                style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                className="px-3 py-2 rounded-lg border text-xs font-mono outline-none"
              />
            </div>
            <button
              type="submit"
              style={{ backgroundColor: palette.accent, color: palette.onAccent }}
              className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Guardar motor de inferencia
            </button>
          </form>
        </div>
      )}

      {/* SUBTAB 5: MCP SERVER & TOOLS */}
      {subTab === "mcp" && (
        <div className="p-5 space-y-5">
          <div>
            <h3 className="text-base font-semibold">Servidor MCP Streamable HTTP (/api/buddy/mcp)</h3>
            <p style={{ color: palette.muted }} className="text-xs">
              Herramientas nativas AxiomAI JSON-RPC 2.0 para auditar Linux, sandbox interno, enjambre paralelo, rutas Express y pantalla UI.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(state?.mcpTools || []).map((tool: any) => (
              <div
                key={tool.name}
                style={{ backgroundColor: palette.card, borderColor: palette.line }}
                className="p-3.5 rounded-xl border flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold">{tool.name}</span>
                    <span style={{ color: tool.mutates ? palette.accent : palette.ok }} className="text-[11px] font-medium">
                      {tool.mutates ? "Requiere aprobación" : "Ejecución directa"}
                    </span>
                  </div>
                  <p style={{ color: palette.muted }} className="text-xs mt-1 leading-snug">
                    {tool.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMcpToolName(tool.name);
                    setMcpArgsText(
                      tool.name === "inspect_backend_file"
                        ? '{"path": "package.json", "maxLines": 30}'
                        : tool.name === "sandbox_linux_exec"
                          ? '{"action": "system_telemetry"}'
                          : tool.name === "run_parallel_swarm"
                            ? '{"task": "Auditar arquitectura y RAM"}'
                            : "{}"
                    );
                  }}
                  style={{ backgroundColor: palette.card2, color: palette.text2 }}
                  className="self-start px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
                >
                  Cargar en probador
                </button>
              </div>
            ))}
          </div>

          <div
            style={{ backgroundColor: palette.card, borderColor: palette.line }}
            className="p-4 rounded-xl border space-y-3"
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={mcpToolName}
                onChange={(e) => setMcpToolName(e.target.value)}
                style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                className="px-3 py-2 rounded-lg border text-xs font-mono"
              >
                {(state?.mcpTools || []).map((t: any) => (
                  <option key={t.name} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={mcpArgsText}
                onChange={(e) => setMcpArgsText(e.target.value)}
                style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                className="flex-1 px-3 py-2 rounded-lg border text-xs font-mono outline-none"
              />
              <button
                type="button"
                onClick={handleRunMcpTool}
                style={{ backgroundColor: palette.accent, color: palette.onAccent }}
                className="px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Ejecutar tools/call
              </button>
            </div>
            {mcpResult && (
              <pre
                style={{ backgroundColor: palette.bg, color: palette.text2, borderColor: palette.line }}
                className="p-3 rounded-lg border text-xs font-mono overflow-x-auto max-h-[260px]"
              >
                {mcpResult}
              </pre>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 6: SAFETY, CLOSED ECOSYSTEM INVARIANTS & AUDIT RULES */}
      {subTab === "safety" && (
        <div className="p-5 space-y-6">
          <div
            style={{ backgroundColor: palette.card, borderColor: palette.outline }}
            className="p-4 rounded-xl border space-y-2"
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Lock style={{ color: palette.ok }} className="w-4 h-4" />
              <span>Integridad de Ecosistema Cerrado AxiomAI</span>
            </div>
            <p style={{ color: palette.text2 }} className="text-xs leading-relaxed">
              Toda ejecución de agentes y orquestación paralela ocurre exclusivamente dentro de AxiomAI. Cualquier intento de instalar o invocar runtimes externos ({(state?.ecosystemPolicy?.blockedExternalHarnesses || []).join(", ")}) queda bloqueado con HTTP 403 y registrado en la cadena SHA-256.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-base font-semibold">Política de Seguridad e Intervenciones (Guardia Axioma)</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { id: "hard", title: "Estricto (Hard)", desc: "Exige aprobación en cada mutación y escritura API externa." },
                { id: "smart", title: "Inteligente (Smart)", desc: "Lecturas MCP y sandbox confinado directos; mutaciones críticas esperan aprobación." },
                { id: "read_only_auto", title: "Solo lectura + Navegación", desc: "Permite cambiar de solapa automáticamente; mutaciones siguen protegidas." },
              ].map((g) => {
                const selected = state?.config?.safety?.guardLevel === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      void handleUpdateConfig({
                        safety: { ...state.config.safety, guardLevel: g.id },
                      })
                    }
                    style={{
                      backgroundColor: selected ? palette.card2 : palette.card,
                      borderColor: selected ? palette.accent : palette.line,
                    }}
                    className="p-3.5 rounded-xl border text-left space-y-1 cursor-pointer"
                  >
                    <div className="text-sm font-semibold">{g.title}</div>
                    <div style={{ color: palette.muted }} className="text-xs">
                      {g.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rules */}
          <div style={{ borderColor: palette.line }} className="border-t pt-5 space-y-3">
            <h4 className="text-sm font-semibold">Reglas Automáticas de Auditoría</h4>
            <div className="space-y-2">
              {(state?.config?.rules || []).map((r: any) => (
                <div
                  key={r.id}
                  style={{ backgroundColor: palette.card, borderColor: palette.line }}
                  className="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{r.name}</div>
                    <div style={{ color: palette.muted }} className="text-xs mt-0.5">
                      Disparador: {r.trigger} · {r.instruction}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        setBusyAction(`rule-${r.id}`);
                        try {
                          await ownerFetch(`/api/buddy/rules/${encodeURIComponent(r.id)}/run`, { method: "POST" });
                          await syncAfterChange();
                          setSubTab("chats");
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                      style={{ backgroundColor: palette.accentSoft, color: palette.accent }}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      Ejecutar ahora
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await ownerFetch(`/api/buddy/rules/${encodeURIComponent(r.id)}`, { method: "DELETE" });
                        await syncAfterChange();
                      }}
                      style={{ color: palette.muted }}
                      className="p-1.5 cursor-pointer"
                      title="Eliminar regla"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSaveRule}
              style={{ backgroundColor: palette.card, borderColor: palette.line }}
              className="p-4 rounded-xl border grid grid-cols-1 md:grid-cols-12 gap-2.5"
            >
              <input
                type="text"
                placeholder="Nombre de la regla"
                value={ruleForm.name}
                onChange={(e) => setRuleForm((r) => ({ ...r, name: e.target.value }))}
                style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                className="md:col-span-3 px-3 py-2 rounded-lg border text-xs outline-none"
              />
              <select
                value={ruleForm.trigger}
                onChange={(e) => setRuleForm((r) => ({ ...r, trigger: e.target.value as any }))}
                style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                className="md:col-span-2 px-3 py-2 rounded-lg border text-xs"
              >
                <option value="manual">Manual</option>
                <option value="on_anomaly">Ante anomalía</option>
                <option value="on_api_error">Ante error API</option>
                <option value="on_interval">Periódica</option>
              </select>
              <input
                type="text"
                placeholder="Instrucción para Axioma Asistente..."
                value={ruleForm.instruction}
                onChange={(e) => setRuleForm((r) => ({ ...r, instruction: e.target.value }))}
                style={{ backgroundColor: palette.bg, color: palette.text, borderColor: palette.outline }}
                className="md:col-span-5 px-3 py-2 rounded-lg border text-xs outline-none"
              />
              <button
                type="submit"
                style={{ backgroundColor: palette.accent, color: palette.onAccent }}
                className="md:col-span-2 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Añadir regla
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SUBTAB 7: APPEARANCE & FLOATING ORB */}
      {subTab === "appearance" && (
        <div className="p-5 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Mode */}
            <div style={{ backgroundColor: palette.card, borderColor: palette.line }} className="p-4 rounded-xl border space-y-2.5">
              <div className="text-sm font-semibold">Modo</div>
              <div className="flex gap-2">
                {(["system", "light", "dark"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => void handleUpdateConfig({ theme: { ...themeCfg, mode } })}
                    style={{
                      backgroundColor: themeCfg.mode === mode ? palette.accent : palette.card2,
                      color: themeCfg.mode === mode ? palette.onAccent : palette.text2,
                    }}
                    className="flex-1 py-2 rounded-lg text-xs font-medium capitalize cursor-pointer"
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* Surface */}
            <div style={{ backgroundColor: palette.card, borderColor: palette.line }} className="p-4 rounded-xl border space-y-2.5">
              <div className="text-sm font-semibold">Superficie AGI v7.0</div>
              <div className="flex gap-2">
                {[
                  { id: "axioma_obsidian", label: "Obsidiana" },
                  { id: "slate_lab", label: "Pizarra" },
                  { id: "void_black", label: "Vacío" },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void handleUpdateConfig({ theme: { ...themeCfg, surface: s.id } })}
                    style={{
                      backgroundColor: themeCfg.surface === s.id ? palette.accent : palette.card2,
                      color: themeCfg.surface === s.id ? palette.onAccent : palette.text2,
                    }}
                    className="flex-1 py-2 rounded-lg text-xs font-medium cursor-pointer"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Accent */}
            <div style={{ backgroundColor: palette.card, borderColor: palette.line }} className="p-4 rounded-xl border space-y-2.5">
              <div className="text-sm font-semibold">Acento Neural</div>
              <div className="flex flex-wrap gap-2">
                {(state?.accents || []).map((a: { hex: string; label: string }) => {
                  const active = themeCfg.accent?.toLowerCase() === a.hex.toLowerCase();
                  return (
                    <button
                      key={a.hex}
                      type="button"
                      onClick={() => void handleUpdateConfig({ theme: { ...themeCfg, accent: a.hex } })}
                      style={{
                        backgroundColor: a.hex,
                        outline: active ? `2px solid ${palette.text}` : "none",
                        outlineOffset: "2px",
                      }}
                      title={a.label}
                      className="w-7 h-7 rounded-full cursor-pointer"
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Orb controls */}
          <div style={{ backgroundColor: palette.card, borderColor: palette.line }} className="p-4 rounded-xl border space-y-3">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4" />
              <span className="text-sm font-semibold">Comportamiento del Orbe Flotante Encarnado</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { key: "enabled", label: "Mostrar orbe flotante" },
                { key: "showThinkingRing", label: "Anillo al pensar/esperar" },
                { key: "autoSpeak", label: "Leer respuestas en voz" },
                { key: "allowFrontendIntervention", label: "Permitir intervención GUI" },
              ].map((opt) => {
                const val = Boolean(state?.config?.bubble?.[opt.key]);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      void handleUpdateConfig({
                        bubble: { ...state.config.bubble, [opt.key]: !val },
                      })
                    }
                    style={{
                      backgroundColor: val ? palette.accentSoft : palette.card2,
                      borderColor: val ? palette.accent : palette.line,
                      color: palette.text,
                    }}
                    className="p-3 rounded-lg border text-left text-xs font-medium flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span>{opt.label}</span>
                    <span style={{ color: val ? palette.ok : palette.muted }}>
                      {val ? "ON" : "OFF"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
