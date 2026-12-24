import { execFile } from "child_process";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { promisify } from "util";
import { buddyTermuxWsHub } from "../server/buddyTermuxWsHub";
import { assertSafePublicHttpUrl } from "../utils/safePublicFetch";
import { axiomaAuditChain } from "./axiomaAuditChain";
import { axiomaNativeRunner } from "./axiomaNativeRunner";
import { rewritableGraphManager } from "./rewritableGraph";
import { sandboxTermuxEngine } from "./sandboxTermuxEngine";

const execFileAsync = promisify(execFile);

export type BuddyThemeMode = "system" | "light" | "dark";
export type BuddySurfaceStyle = "axioma_obsidian" | "slate_lab" | "void_black" | "warm" | "neutral" | "black";
export type BuddyGuardLevel = "hard" | "smart" | "read_only_auto";
export type BuddyAgentMode =
  | "termux_ws_auto"
  | "autonomous_auditor"
  | "third_party_api"
  | "axioma_native_optional";
export type BuddyApiType =
  | "openai_chat"
  | "anthropic_messages"
  | "gemini_generate"
  | "ollama_chat"
  | "custom_http";

export interface BuddyProviderRecord {
  id: string;
  name: string;
  apiType: BuddyApiType;
  baseUrl: string;
  model: string;
  apiKey?: string;
  customHeaders?: Record<string, string>;
  enabled: boolean;
  lastCheck?: {
    ok: boolean;
    answersOk: boolean;
    toolsOk: boolean;
    latencyMs: number;
    checkedAt: string;
    message: string;
  };
}

export interface BuddyRule {
  id: string;
  name: string;
  trigger: "manual" | "on_anomaly" | "on_interval" | "on_api_error";
  instruction: string;
  autoApproveCountdownSec: number;
  enabled: boolean;
  lastTriggeredAt?: string;
  lastSummary?: string;
}

export interface BuddyConfig {
  version: number;
  theme: {
    mode: BuddyThemeMode;
    surface: BuddySurfaceStyle;
    accent: string;
  };
  bubble: {
    enabled: boolean;
    autoSpeak: boolean;
    showThinkingRing: boolean;
    keepCompact: boolean;
    allowFrontendIntervention: boolean;
  };
  safety: {
    guardLevel: BuddyGuardLevel;
    confirmBeforeApiWrite: boolean;
    confirmBeforeBackendMutation: boolean;
    trustedTools: string[];
  };
  agent: {
    mode: BuddyAgentMode;
    activeProviderId: string | null;
    activeDefaultAgentId?: string | null;
    maxToolSteps: number;
    systemPrompt: string;
  };
  ecosystemPolicy: {
    closedAxiomAiOnly: true;
    thirdPartyHarnessesBlocked: true;
    userInferenceChoicePreserved: true;
  };
  providers: BuddyProviderRecord[];
  rules: BuddyRule[];
}

export type AxiomaNativeAgentId =
  | "axioma-orchestrator"
  | "axioma-architect"
  | "axioma-auditor"
  | "axioma-sandbox"
  | "axioma-operator"
  | "axioma-synthesizer";

export interface AxiomaNativeAgentProfile {
  id: AxiomaNativeAgentId;
  name: string;
  roleTag: string;
  harness: "AxiomAI-Closed-Kernel";
  specialty: string;
  description: string;
  defaultTools: string[];
  systemPersona: string;
}

export interface BuddyToolCallTrace {
  id: string;
  name: string;
  args: Record<string, unknown>;
  resultPreview: string;
  ok: boolean;
  durationMs: number;
  ts: string;
}

export interface SwarmAgentOutcome {
  agentId: AxiomaNativeAgentId;
  name: string;
  roleTag: string;
  ok: boolean;
  durationMs: number;
  inferenceChannel: string;
  toolCallsCount: number;
  summary: string;
}

export interface SwarmExecutionReport {
  swarmId: string;
  task: string;
  agentIds: AxiomaNativeAgentId[];
  totalDurationMs: number;
  inferenceChannelUsed: string;
  outcomes: SwarmAgentOutcome[];
  consensus: string;
}

export interface BuddyPendingApproval {
  id: string;
  chatId: string;
  actionType:
    | "restart_axioma_daemon"
    | "restart_sandbox_cpp"
    | "verify_and_anchor_audit"
    | "run_axioma_selftest"
    | "set_axioma_mission"
    | "bootstrap_native_model"
    | "frontend_navigate_tab"
    | "gui_intervene"
    | "third_party_api_call";
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  riskLevel: "low" | "medium" | "high";
  status: "pending" | "approved" | "denied" | "changes_requested" | "executed";
  createdAt: string;
  decidedAt?: string;
  changeNote?: string;
  executionOutput?: string;
}

export interface BuddyFrontendCommand {
  id: string;
  type:
    | "navigate_tab"
    | "highlight_selector"
    | "toast_notice"
    | "tap_element"
    | "type_element"
    | "scroll_element";
  target: string;
  label?: string;
  textInput?: string;
  coordinates?: { x: number; y: number };
}

export interface BuddyChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  ts: string;
  modeUsed?: string;
  agentId?: string;
  inferenceChannel?: string;
  toolCalls?: BuddyToolCallTrace[];
  swarmReport?: SwarmExecutionReport;
  approvalId?: string;
  frontendCommands?: BuddyFrontendCommand[];
}

export interface BuddyChatSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: BuddyChatMessage[];
}

export interface BuddyScreenElement {
  nodeId: string;
  role: string;
  label: string;
  selector: string;
  valuePreview?: string;
  bounds?: { x: number; y: number; w: number; h: number };
}

export interface BuddyScreenSnapshot {
  activeTab: string;
  activeSubTab?: string;
  urlPath: string;
  viewport: { width: number; height: number };
  visibleHeadings: string[];
  recentErrors: string[];
  elements?: BuddyScreenElement[];
  themeHint?: string;
  updatedAt: string;
}

export interface BuddyTelemetryHooks {
  getServerMetrics?: () => {
    uptimeSeconds: number;
    apiEndpointsTracked: number;
    recentErrorsCount: number;
    recentRequests: Array<{ method: string; path: string; status: number; durationMs: number }>;
    memoryNodesCount: number;
  };
}

const DATA_DIR = path.join(process.cwd(), "data");
const CONFIG_PATH = path.join(DATA_DIR, "buddy_config.json");
const CHATS_PATH = path.join(DATA_DIR, "buddy_chats.json");
const APPROVALS_PATH = path.join(DATA_DIR, "buddy_approvals.json");
const SANDBOX_ROOT_RAW = path.resolve("/tmp/axioma_assistant_sandbox");

export const AXIOMA_THEME_ACCENTS = [
  { hex: "#06B6D4", label: "Cian AGI" },
  { hex: "#10B981", label: "Esmeralda" },
  { hex: "#3B82F6", label: "Cobalto" },
  { hex: "#8B5CF6", label: "Violeta" },
  { hex: "#F59E0B", label: "Ámbar" },
  { hex: "#EC4899", label: "Magenta" },
];

export const BUDDY_THEME_ACCENTS = AXIOMA_THEME_ACCENTS;

// Lista estricta de frameworks/harnesses de agentes externos bloqueados (incluso open-source)
// Nota: los *proveedores de inferencia* HTTP elegidos por el usuario se preservan; lo bloqueado es cualquier runtime o agente externo.
const FORBIDDEN_AGENT_IDS = new Set([
  "opencode",
  "open-code",
  "claude",
  "claude-code",
  "claude_code",
  "claudecode",
  "codex",
  "codex-cli",
  "copilot",
  "github-copilot",
  "grok",
  "grok-cli",
  "agy",
  "antigravity",
  "pi",
  "pi-agent",
  "autogpt",
  "crewai",
  "langchain",
  "langgraph",
  "aider",
  "cline",
  "goose",
  "smolagents",
  "openclaw",
]);

const FORBIDDEN_THIRD_PARTY_HARNESS_INSTALL_REGEX =
  /\b(?:instala|install|npm\s+i(?:nstall)?|npx|pip3?\s+install|apt\s+install|brew\s+install|curl\s+[^|\n]+\|\s*(?:sh|bash)|ejecuta\s+cli)\b[^\n]{0,80}\b(?:opencode|open-code|claude-code|claude\s+code|codex-cli|openai-codex|copilot-cli|github-copilot|autogpt|crewai|langchain|langgraph|aider|cline|smolagents|goose-ai|pi-agent)\b/i;

const FORBIDDEN_EXTERNAL_CLI_MENTION_REGEX =
  /\b(?:opencode|open-code|claude-code|claude_code|codex-cli|github-copilot|autogpt|crewai|langchain|langgraph|aider|cline|smolagents|openclaw)\b/i;

export const AXIOMA_NATIVE_AGENTS: AxiomaNativeAgentProfile[] = [
  {
    id: "axioma-orchestrator",
    name: "Axioma Orquestador Encarnado",
    roleTag: "ORQ · ENJAMBRE",
    harness: "AxiomAI-Closed-Kernel",
    specialty: "Coordinación multi-agente paralela y síntesis ejecutiva",
    description:
      "Núcleo coordinador del ecosistema cerrado AxiomAI. Descompone tareas complejas, lanza nodos especialistas en paralelo y gobierna aprobaciones.",
    defaultTools: ["audit_system_health", "read_backend_screen", "read_frontend_screen", "run_parallel_swarm"],
    systemPersona:
      "Eres Axioma Orquestador Encarnado dentro del kernel cerrado AxiomAI (AGI v7.0). Nunca invocas ni delegas a entornos o agentes externos (como opencode, claude-code o codex). Solo usas nodos AxiomAI y el canal de inferencia elegido por el propietario.",
  },
  {
    id: "axioma-architect",
    name: "Axioma Arquitecto Causal",
    roleTag: "ARQ · CÓDIGO",
    harness: "AxiomAI-Closed-Kernel",
    specialty: "Análisis de arquitectura backend, rutas Express y grafo causal",
    description:
      "Inspecciona código fuente del servidor, módulos del motor, topología del grafo reescribible y coherencia estructural.",
    defaultTools: ["inspect_backend_file", "audit_system_health", "inspect_api_metrics"],
    systemPersona:
      "Eres Axioma Arquitecto Causal. Diagnosticas rutas, módulos del backend Linux y nodos del grafo reescribible manteniendo integridad arquitectónica absoluta del ecosistema cerrado AxiomAI.",
  },
  {
    id: "axioma-auditor",
    name: "Axioma Auditor Linux & SHA-256",
    roleTag: "AUD · SEGURIDAD",
    harness: "AxiomAI-Closed-Kernel",
    specialty: "Auditoría de hardware Linux, Zambox C++, cadena criptográfica y trazas API",
    description:
      "Verifica RAM/CPU, integridad SHA-256 de axioma_auditoria.jsonl, latencia Express y estado de demonios nativos.",
    defaultTools: ["audit_system_health", "inspect_api_metrics", "read_backend_screen"],
    systemPersona:
      "Eres Axioma Auditor Linux & SHA-256. Reportas métricas reales de memoria, carga de CPU, verificación de cadena SHA-256 y salud de demonios sin conjeturas.",
  },
  {
    id: "axioma-sandbox",
    name: "Axioma Operador Sandbox Linux",
    roleTag: "SBX · LINUX",
    harness: "AxiomAI-Closed-Kernel",
    specialty: "Ejecución confinada en el sandbox Linux interno (/tmp/axioma_assistant_sandbox)",
    description:
      "Opera dentro del espacio de trabajo Linux confinado ejecutando diagnósticos de sistema, scripts Node.js y Python3 stdlib aislados.",
    defaultTools: ["sandbox_linux_exec", "read_backend_screen", "audit_system_health"],
    systemPersona:
      "Eres Axioma Operador Sandbox Linux. Ejecutas verificaciones reales dentro del sandbox confinado del backend sin depender de agentes ni CLI externos.",
  },
  {
    id: "axioma-operator",
    name: "Axioma Operador Encarnado GUI",
    roleTag: "GUI · VISIÓN",
    harness: "AxiomAI-Closed-Kernel",
    specialty: "Lectura de árbol de accesibilidad web e intervención visual controlada",
    description:
      "Captura controles DOM interactivos, navega solapas e interviene visualmente (clic, escritura, scroll) bajo tarjeta de aprobación.",
    defaultTools: ["read_frontend_screen", "gui_intervene", "propose_backend_intervention"],
    systemPersona:
      "Eres Axioma Operador Encarnado GUI. Lees la pantalla activa y ejecutas intervenciones visuales sobre la interfaz web bajo supervisión del propietario.",
  },
  {
    id: "axioma-synthesizer",
    name: "Axioma Sintetizador QNSS/FSS",
    roleTag: "SYN · INFERENCIA",
    harness: "AxiomAI-Closed-Kernel",
    specialty: "Razonamiento profundo sobre el canal de inferencia elegido por el usuario",
    description:
      "Conecta con Termux WS :8080, Zambox C++ :18080, motor nativo AXIOMA :8089 o API de inferencia elegida por el usuario manteniendo el agente 100% AxiomAI.",
    defaultTools: ["read_backend_screen", "audit_system_health", "api_terminal_request"],
    systemPersona:
      "Eres Axioma Sintetizador QNSS/FSS. Aprovechas el canal de inferencia seleccionado por el usuario mientras mantienes el razonamiento y las herramientas dentro del ecosistema cerrado AxiomAI.",
  },
];

export const BUDDY_DEFAULT_AGENTS = AXIOMA_NATIVE_AGENTS;

const DEFAULT_SYSTEM_PROMPT = `Eres Axioma Asistente Generalista Encarnado operando sobre el entorno cerrado AxiomAI dentro del backend Linux (Cognitive AGI v7.0).
Directivas invariantes:
1) Ecosistema 100% cerrado AxiomAI: jamás instales ni ejecutes entornos de agentes externos (opencode, claude-code, codex, copilot, autogpt, etc.).
2) La elección de motor o API de inferencia siempre pertenece al usuario (Termux WS :8080, Zambox C++ :18080, AXIOMA :8089, endpoint HTTP configurado o modo autónomo sin LLM).
3) Verifica siempre hechos reales con herramientas MCP, el sandbox Linux confinado y el orquestador paralelo de nodos AxiomAI.
4) Toda mutación del servidor principal o envío HTTP externo requiere tarjeta de aprobación humana.`;

function assertClosedEcosystemRequest(agentId?: string, text?: string): void {
  if (agentId) {
    const norm = agentId.trim().toLowerCase();
    if (FORBIDDEN_AGENT_IDS.has(norm)) {
      throw new Error(
        `Ecosistema cerrado AxiomAI: el agente externo "${agentId}" está bloqueado permanentemente. Solo operan nodos nativos AxiomAI.`
      );
    }
    const valid = AXIOMA_NATIVE_AGENTS.some((a) => a.id === norm);
    if (!valid) {
      throw new Error(
        `Ecosistema cerrado AxiomAI: identificador de agente no autorizado ("${agentId}").`
      );
    }
  }
  if (text && FORBIDDEN_THIRD_PARTY_HARNESS_INSTALL_REGEX.test(text)) {
    throw new Error(
      "Ecosistema cerrado AxiomAI: está estrictamente prohibido instalar o ejecutar entornos de agentes de terceros (OpenCode, Claude Code, Codex, Copilot, AutoGPT, etc.). Usa el orquestador paralelo y sandbox nativo AxiomAI."
    );
  }
  if (text && FORBIDDEN_EXTERNAL_CLI_MENTION_REGEX.test(text) && /(?:usa|ejecuta|corre|run|activar|iniciar|instala|cli|agente)/i.test(text)) {
    throw new Error(
      "Ecosistema cerrado AxiomAI: no se permite delegar ni activar agentes de terceros. Selecciona un nodo nativo AxiomAI."
    );
  }
}

function defaultConfig(): BuddyConfig {
  return {
    version: 2,
    theme: {
      mode: "dark",
      surface: "axioma_obsidian",
      accent: "#06B6D4",
    },
    bubble: {
      enabled: true,
      autoSpeak: false,
      showThinkingRing: true,
      keepCompact: false,
      allowFrontendIntervention: true,
    },
    safety: {
      guardLevel: "smart",
      confirmBeforeApiWrite: true,
      confirmBeforeBackendMutation: true,
      trustedTools: [
        "audit_system_health",
        "inspect_api_metrics",
        "read_frontend_screen",
        "read_backend_screen",
        "inspect_backend_file",
        "sandbox_linux_exec",
      ],
    },
    agent: {
      mode: "termux_ws_auto",
      activeProviderId: null,
      activeDefaultAgentId: "axioma-orchestrator",
      maxToolSteps: 5,
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
    },
    ecosystemPolicy: {
      closedAxiomAiOnly: true,
      thirdPartyHarnessesBlocked: true,
      userInferenceChoicePreserved: true,
    },
    providers: [
      {
        id: "ollama-local",
        name: "Ollama / Servidor Local",
        apiType: "ollama_chat",
        baseUrl: "http://127.0.0.1:11434",
        model: "qwen2.5:3b",
        enabled: true,
      },
      {
        id: "gemini-default",
        name: "Google Gemini REST (Inferencia)",
        apiType: "gemini_generate",
        baseUrl: "https://generativelanguage.googleapis.com/v1beta",
        model: "gemini-2.5-flash",
        enabled: true,
      },
      {
        id: "openrouter-default",
        name: "OpenRouter (Inferencia Elegida)",
        apiType: "openai_chat",
        baseUrl: "https://openrouter.ai/api/v1",
        model: "openai/gpt-4o-mini",
        enabled: true,
      },
      {
        id: "openai-default",
        name: "OpenAI Compatible (Inferencia)",
        apiType: "openai_chat",
        baseUrl: "https://api.openai.com/v1",
        model: "gpt-4o-mini",
        enabled: true,
      },
      {
        id: "anthropic-default",
        name: "Anthropic API (Inferencia)",
        apiType: "anthropic_messages",
        baseUrl: "https://api.anthropic.com/v1",
        model: "claude-3-5-sonnet-latest",
        enabled: true,
      },
      {
        id: "grok-default",
        name: "xAI Grok API (Inferencia)",
        apiType: "openai_chat",
        baseUrl: "https://api.x.ai/v1",
        model: "grok-2-latest",
        enabled: true,
      },
    ],
    rules: [
      {
        id: "rule-sha256-integrity",
        name: "Vigilar Integridad SHA-256 + Daemon C++",
        trigger: "on_anomaly",
        instruction:
          "Verificar cadena axioma_auditoria.jsonl, estado del daemon C++ :8089 y uso de RAM; proponer anclaje o reinicio si hay anomalía.",
        autoApproveCountdownSec: 0,
        enabled: true,
      },
      {
        id: "rule-api-error-spike",
        name: "Auditoría ante Errores HTTP 5xx",
        trigger: "on_api_error",
        instruction:
          "Inspeccionar métricas recientes del servidor Express y resumir causa raíz con el enjambre AxiomAI sin mutar archivos críticos.",
        autoApproveCountdownSec: 0,
        enabled: true,
      },
    ],
  };
}

function maskSecret(secret?: string): string {
  if (!secret || !secret.trim()) return "";
  const s = secret.trim();
  if (s.length <= 8) return "••••";
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

const ALLOWED_LOCAL_INFERENCE_PORTS = new Set(["11434", "1234", "8080", "8089", "18080"]);

async function assertSafeThirdPartyOrLocalToolUrl(rawUrl: string): Promise<URL> {
  const trimmed = String(rawUrl || "").trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error("URL inválida en terminal HTTP / inferencia.");
  }
  const host = parsed.hostname.toLowerCase();
  const port = parsed.port || (parsed.protocol === "https:" ? "443" : "80");

  if ((host === "127.0.0.1" || host === "localhost") && ALLOWED_LOCAL_INFERENCE_PORTS.has(port)) {
    return parsed;
  }

  return assertSafePublicHttpUrl(parsed.toString());
}

function resolveSafeAuditFilePath(relPath: string): string {
  const clean = String(relPath || "").trim().replace(/^\/+/, "");
  if (!clean || clean.includes("..")) {
    throw new Error("Ruta inválida o fuera del alcance permitido.");
  }
  const baseName = path.basename(clean).toLowerCase();
  const forbiddenNames = [".env", "clave.bin", "owner_lockdown_auth.json", "buddy_config.json"];
  if (
    forbiddenNames.includes(baseName) ||
    baseName.startsWith(".env.") ||
    baseName.endsWith(".pem") ||
    baseName.endsWith(".key")
  ) {
    throw new Error("Acceso bloqueado a archivos de credenciales o claves.");
  }

  const workspaceRoot = fs.realpathSync(path.resolve(process.cwd()));
  const modelsRootRaw = path.resolve("/tmp/axioma_models");
  const modelsRoot = fs.existsSync(modelsRootRaw) ? fs.realpathSync(modelsRootRaw) : modelsRootRaw;

  const ensureWithin = (target: string, root: string, label: string): string => {
    if (!target.startsWith(root + path.sep) && target !== root) {
      throw new Error(label);
    }
    if (fs.existsSync(target)) {
      const real = fs.realpathSync(target);
      if (!real.startsWith(root + path.sep) && real !== root) {
        throw new Error(label);
      }
      return real;
    }
    return target;
  };

  if (clean.startsWith("tmp/axioma_models/")) {
    const sub = clean.slice("tmp/axioma_models/".length);
    const target = path.resolve(modelsRoot, sub);
    return ensureWithin(target, modelsRoot, "Ruta fuera del directorio de modelos FSS.");
  }

  const target = path.resolve(workspaceRoot, clean);
  return ensureWithin(target, workspaceRoot, "Ruta confinada al workspace del servidor Linux.");
}

function ensureSandboxRoot(): string {
  if (!fs.existsSync(SANDBOX_ROOT_RAW)) {
    fs.mkdirSync(SANDBOX_ROOT_RAW, { recursive: true });
  }
  return fs.realpathSync(SANDBOX_ROOT_RAW);
}

function resolveSandboxFilePath(relPath: string): string {
  const root = ensureSandboxRoot();
  const clean = String(relPath || "").trim().replace(/^\/+/, "");
  if (!clean || clean === ".") return root;
  if (clean.includes("..") || clean.includes("\0")) {
    throw new Error("Ruta inválida dentro del sandbox Linux.");
  }
  const target = path.resolve(root, clean);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error("Acceso denegado: ruta fuera de /tmp/axioma_assistant_sandbox.");
  }
  if (fs.existsSync(target)) {
    const real = fs.realpathSync(target);
    if (real !== root && !real.startsWith(root + path.sep)) {
      throw new Error("Acceso denegado: enlace simbólico fuera del sandbox Linux.");
    }
    return real;
  }
  return target;
}

function buildSanitizedSandboxEnv(sandboxRoot: string): Record<string, string> {
  return {
    PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin",
    HOME: sandboxRoot,
    TMPDIR: sandboxRoot,
    LANG: "C.UTF-8",
    NODE_ENV: "axioma-sandbox",
  };
}

function assertSandboxCodeSafe(codeOrScript: string): void {
  const txt = String(codeOrScript || "");
  if (FORBIDDEN_THIRD_PARTY_HARNESS_INSTALL_REGEX.test(txt) || FORBIDDEN_EXTERNAL_CLI_MENTION_REGEX.test(txt)) {
    throw new Error(
      "Bloqueado por política AxiomAI: no se permite invocar ni instalar entornos de agentes externos dentro del sandbox Linux."
    );
  }
}

export class BuddySystemAuditor {
  private config: BuddyConfig;
  private chats: BuddyChatSession[] = [];
  private approvals: BuddyPendingApproval[] = [];
  private lastScreen: BuddyScreenSnapshot | null = null;
  private hooks: BuddyTelemetryHooks = {};

  constructor() {
    ensureSandboxRoot();
    this.config = this.loadConfig();
    this.chats = this.loadChats();
    this.approvals = this.loadApprovals();
    if (this.chats.length === 0) {
      this.chats.push({
        id: "buddy-main",
        title: "Núcleo Generalista Axioma",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        messages: [
          {
            id: crypto.randomUUID(),
            role: "assistant",
            ts: new Date().toISOString(),
            modeUsed: "axioma_orchestrator",
            agentId: "axioma-orchestrator",
            content:
              "Axioma Asistente Generalista Encarnado en línea (ecosistema cerrado 100% AxiomAI). Dispongo de orquestación multi-agente en paralelo, sandbox Linux confinado (/tmp/axioma_assistant_sandbox), lectura/intervención GUI, cadena SHA-256 e inferencia seleccionable por ti (Termux WS :8080, Zambox C++ :18080, AXIOMA :8089, endpoint HTTP o modo autónomo sin LLM).",
          },
        ],
      });
      this.saveChats();
    }
  }

  public setTelemetryHooks(hooks: BuddyTelemetryHooks): void {
    this.hooks = hooks;
  }

  private ensureDataDir(): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
  }

  private loadConfig(): BuddyConfig {
    try {
      if (fs.existsSync(CONFIG_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
        const base = defaultConfig();

        const savedProviders: BuddyProviderRecord[] =
          Array.isArray(parsed.providers) && parsed.providers.length > 0 ? parsed.providers : base.providers;
        const mergedProviders = [...savedProviders];
        for (const bp of base.providers) {
          if (!mergedProviders.some((p) => p.id === bp.id)) {
            mergedProviders.push(bp);
          }
        }

        const savedTrusted = Array.isArray(parsed.safety?.trustedTools)
          ? parsed.safety.trustedTools
          : base.safety.trustedTools;
        const mergedTrusted = Array.from(
          new Set([...savedTrusted, "read_backend_screen", "sandbox_linux_exec"])
        );

        // Migración automática desde agentes legados o superficies antiguas de Buddy Coral -> Axioma Obsidian Cian
        const rawAgentId = String(parsed.agent?.activeDefaultAgentId || "").trim().toLowerCase();
        const safeAgentId: AxiomaNativeAgentId = AXIOMA_NATIVE_AGENTS.some((a) => a.id === rawAgentId)
          ? (rawAgentId as AxiomaNativeAgentId)
          : "axioma-orchestrator";

        const rawPrompt = String(parsed.agent?.systemPrompt || "");
        const migratedPrompt =
          !rawPrompt || rawPrompt.startsWith("Eres Buddy Auditor del Sistema")
            ? DEFAULT_SYSTEM_PROMPT
            : rawPrompt;

        const isLegacyBuddyTheme =
          !parsed.theme ||
          (parsed.theme.surface === "warm" &&
            String(parsed.theme.accent || "").toUpperCase() === "#D97757");

        const nextTheme = isLegacyBuddyTheme
          ? base.theme
          : {
              ...base.theme,
              ...parsed.theme,
            };

        const migrated: BuddyConfig = {
          ...base,
          ...parsed,
          version: 2,
          theme: nextTheme,
          bubble: { ...base.bubble, ...(parsed.bubble || {}) },
          safety: { ...base.safety, ...(parsed.safety || {}), trustedTools: mergedTrusted },
          agent: {
            ...base.agent,
            ...(parsed.agent || {}),
            activeDefaultAgentId: safeAgentId,
            maxToolSteps: Math.max(
              1,
              Math.min(8, Number(parsed.agent?.maxToolSteps ?? base.agent.maxToolSteps))
            ),
            systemPrompt: migratedPrompt,
          },
          ecosystemPolicy: {
            closedAxiomAiOnly: true,
            thirdPartyHarnessesBlocked: true,
            userInferenceChoicePreserved: true,
          },
          providers: mergedProviders,
          rules: Array.isArray(parsed.rules) ? parsed.rules : base.rules,
        };

        if (parsed.version !== 2 || rawAgentId !== safeAgentId || isLegacyBuddyTheme) {
          this.ensureDataDir();
          fs.writeFileSync(CONFIG_PATH, JSON.stringify(migrated, null, 2), "utf-8");
        }
        return migrated;
      }
    } catch {
      // fall through
    }
    return defaultConfig();
  }

  private saveConfig(): void {
    this.ensureDataDir();
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(this.config, null, 2), "utf-8");
  }

  private loadChats(): BuddyChatSession[] {
    try {
      if (fs.existsSync(CHATS_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(CHATS_PATH, "utf-8"));
        if (Array.isArray(parsed)) {
          // Si es solo el mensaje de bienvenida inicial antiguo de Buddy, actualizarlo al nuevo perfil Axioma
          if (
            parsed.length === 1 &&
            Array.isArray(parsed[0]?.messages) &&
            parsed[0].messages.length === 1 &&
            String(parsed[0].messages[0]?.content || "").startsWith("Soy Buddy Auditor del Sistema.")
          ) {
            return [];
          }
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return [];
  }

  private saveChats(): void {
    this.ensureDataDir();
    fs.writeFileSync(CHATS_PATH, JSON.stringify(this.chats.slice(0, 20), null, 2), "utf-8");
  }

  private loadApprovals(): BuddyPendingApproval[] {
    try {
      if (fs.existsSync(APPROVALS_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(APPROVALS_PATH, "utf-8"));
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  }

  private saveApprovals(): void {
    this.ensureDataDir();
    fs.writeFileSync(APPROVALS_PATH, JSON.stringify(this.approvals.slice(-50), null, 2), "utf-8");
  }

  public async getBackendScreenSnapshot() {
    const backendRes = await this.executeMcpTool("read_backend_screen", {});
    return {
      backend: backendRes.data,
      frontend: this.lastScreen,
      sandboxLogs: sandboxTermuxEngine.getLogs(40),
    };
  }

  public async executeSandboxAction(input: {
    action:
      | "system_telemetry"
      | "list_workspace"
      | "read_file"
      | "write_file"
      | "delete_file"
      | "run_node"
      | "run_python";
    filePath?: string;
    content?: string;
    code?: string;
  }): Promise<{
    ok: boolean;
    action: string;
    sandboxRoot: string;
    exitCode: number;
    stdout: string;
    stderr: string;
    durationMs: number;
    files?: Array<{ path: string; sizeBytes: number; updatedAt: string }>;
    telemetry?: Record<string, unknown>;
  }> {
    const t0 = Date.now();
    const sandboxRoot = ensureSandboxRoot();
    const safeEnv = buildSanitizedSandboxEnv(sandboxRoot);

    const listSandboxFiles = (): Array<{ path: string; sizeBytes: number; updatedAt: string }> => {
      const out: Array<{ path: string; sizeBytes: number; updatedAt: string }> = [];
      const walk = (dir: string, relBase: string) => {
        if (out.length >= 60) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (out.length >= 60) return;
          const full = path.join(dir, entry.name);
          const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
          if (entry.isDirectory()) {
            walk(full, rel);
          } else if (entry.isFile()) {
            const st = fs.statSync(full);
            out.push({
              path: rel,
              sizeBytes: st.size,
              updatedAt: st.mtime.toISOString(),
            });
          }
        }
      };
      walk(sandboxRoot, "");
      return out;
    };

    const runFixed = async (bin: string, args: string[]): Promise<string> => {
      try {
        const { stdout } = await execFileAsync(bin, args, {
          cwd: sandboxRoot,
          env: safeEnv,
          timeout: 8000,
          maxBuffer: 128 * 1024,
        });
        return String(stdout || "").trim();
      } catch (err: any) {
        return `no disponible (${err?.message || bin})`;
      }
    };

    switch (input.action) {
      case "system_telemetry": {
        const [uname, uptime, memFree, disk, pyVer, gccVer] = await Promise.all([
          runFixed("uname", ["-s", "-r", "-m"]),
          runFixed("uptime", ["-p"]),
          runFixed("free", ["-m"]),
          runFixed("df", ["-h", "/tmp"]),
          runFixed("python3", ["--version"]),
          runFixed("g++", ["--version"]),
        ]);
        const telemetry = {
          uname,
          uptime,
          nodeVersion: process.version,
          pythonVersion: pyVer,
          gppVersion: gccVer.split("\n")[0] || "n/d",
          freeMem: memFree,
          diskTmp: disk,
          cpus: os.cpus().length,
          loadAvg: os.loadavg().map((n) => Number(n.toFixed(2))),
          sandboxFilesCount: listSandboxFiles().length,
        };
        return {
          ok: true,
          action: input.action,
          sandboxRoot,
          exitCode: 0,
          stdout: JSON.stringify(telemetry, null, 2),
          stderr: "",
          durationMs: Date.now() - t0,
          files: listSandboxFiles(),
          telemetry,
        };
      }

      case "list_workspace": {
        const files = listSandboxFiles();
        return {
          ok: true,
          action: input.action,
          sandboxRoot,
          exitCode: 0,
          stdout: files.length
            ? files.map((f) => `${f.path} (${f.sizeBytes} B)`).join("\n")
            : "(sandbox vacío)",
          stderr: "",
          durationMs: Date.now() - t0,
          files,
        };
      }

      case "read_file": {
        const target = resolveSandboxFilePath(input.filePath || "");
        if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
          throw new Error(`Archivo no encontrado en sandbox: ${input.filePath || ""}`);
        }
        const content = fs.readFileSync(target, "utf-8").slice(0, 64_000);
        return {
          ok: true,
          action: input.action,
          sandboxRoot,
          exitCode: 0,
          stdout: content,
          stderr: "",
          durationMs: Date.now() - t0,
          files: listSandboxFiles(),
        };
      }

      case "write_file": {
        if (!input.filePath) throw new Error("filePath requerido para write_file.");
        const body = String(input.content ?? "");
        if (Buffer.byteLength(body, "utf-8") > 128 * 1024) {
          throw new Error("Archivo excede límite de 128 KB en sandbox.");
        }
        assertSandboxCodeSafe(body);
        const target = resolveSandboxFilePath(input.filePath);
        if (target === sandboxRoot) throw new Error("Especifica un nombre de archivo válido.");
        const parent = path.dirname(target);
        if (!fs.existsSync(parent)) fs.mkdirSync(parent, { recursive: true });
        fs.writeFileSync(target, body, "utf-8");
        axiomaAuditChain.registrar("axioma_sandbox_write", "axioma", {
          file: path.relative(sandboxRoot, target),
          bytes: Buffer.byteLength(body, "utf-8"),
        });
        return {
          ok: true,
          action: input.action,
          sandboxRoot,
          exitCode: 0,
          stdout: `Guardado ${path.relative(sandboxRoot, target)} (${Buffer.byteLength(body, "utf-8")} bytes)`,
          stderr: "",
          durationMs: Date.now() - t0,
          files: listSandboxFiles(),
        };
      }

      case "delete_file": {
        if (!input.filePath) throw new Error("filePath requerido para delete_file.");
        const target = resolveSandboxFilePath(input.filePath);
        if (target === sandboxRoot) throw new Error("No se puede borrar la raíz del sandbox.");
        if (fs.existsSync(target) && fs.statSync(target).isFile()) {
          fs.unlinkSync(target);
        }
        return {
          ok: true,
          action: input.action,
          sandboxRoot,
          exitCode: 0,
          stdout: `Eliminado ${input.filePath}`,
          stderr: "",
          durationMs: Date.now() - t0,
          files: listSandboxFiles(),
        };
      }

      case "run_node": {
        const inlineCode = input.code?.trim();
        let args: string[];
        if (inlineCode) {
          if (inlineCode.length > 32_000) throw new Error("Script Node supera límite de 32 KB.");
          assertSandboxCodeSafe(inlineCode);
          args = ["-e", inlineCode];
        } else if (input.filePath) {
          const target = resolveSandboxFilePath(input.filePath);
          if (!fs.existsSync(target)) throw new Error(`Script Node no encontrado: ${input.filePath}`);
          assertSandboxCodeSafe(fs.readFileSync(target, "utf-8"));
          args = [target];
        } else {
          throw new Error("Proporciona 'code' o 'filePath' para run_node.");
        }

        try {
          const { stdout, stderr } = await execFileAsync(process.execPath, args, {
            cwd: sandboxRoot,
            env: safeEnv,
            timeout: 15_000,
            maxBuffer: 256 * 1024,
          });
          axiomaAuditChain.registrar("axioma_sandbox_run", "axioma", {
            runtime: "node",
            exitCode: 0,
          });
          return {
            ok: true,
            action: input.action,
            sandboxRoot,
            exitCode: 0,
            stdout: String(stdout || "").slice(0, 32_000),
            stderr: String(stderr || "").slice(0, 16_000),
            durationMs: Date.now() - t0,
            files: listSandboxFiles(),
          };
        } catch (err: any) {
          return {
            ok: false,
            action: input.action,
            sandboxRoot,
            exitCode: typeof err?.code === "number" ? err.code : 1,
            stdout: String(err?.stdout || "").slice(0, 32_000),
            stderr: String(err?.stderr || err?.message || "Error Node sandbox").slice(0, 16_000),
            durationMs: Date.now() - t0,
            files: listSandboxFiles(),
          };
        }
      }

      case "run_python": {
        const inlineCode = input.code?.trim();
        let args: string[];
        if (inlineCode) {
          if (inlineCode.length > 32_000) throw new Error("Script Python supera límite de 32 KB.");
          assertSandboxCodeSafe(inlineCode);
          args = ["-I", "-c", inlineCode];
        } else if (input.filePath) {
          const target = resolveSandboxFilePath(input.filePath);
          if (!fs.existsSync(target)) throw new Error(`Script Python no encontrado: ${input.filePath}`);
          assertSandboxCodeSafe(fs.readFileSync(target, "utf-8"));
          args = ["-I", target];
        } else {
          throw new Error("Proporciona 'code' o 'filePath' para run_python.");
        }

        try {
          const { stdout, stderr } = await execFileAsync("python3", args, {
            cwd: sandboxRoot,
            env: safeEnv,
            timeout: 15_000,
            maxBuffer: 256 * 1024,
          });
          axiomaAuditChain.registrar("axioma_sandbox_run", "axioma", {
            runtime: "python3",
            exitCode: 0,
          });
          return {
            ok: true,
            action: input.action,
            sandboxRoot,
            exitCode: 0,
            stdout: String(stdout || "").slice(0, 32_000),
            stderr: String(stderr || "").slice(0, 16_000),
            durationMs: Date.now() - t0,
            files: listSandboxFiles(),
          };
        } catch (err: any) {
          return {
            ok: false,
            action: input.action,
            sandboxRoot,
            exitCode: typeof err?.code === "number" ? err.code : 1,
            stdout: String(err?.stdout || "").slice(0, 32_000),
            stderr: String(err?.stderr || err?.message || "Error Python3 sandbox").slice(0, 16_000),
            durationMs: Date.now() - t0,
            files: listSandboxFiles(),
          };
        }
      }

      default:
        throw new Error(`Acción sandbox no soportada: ${String(input.action)}`);
    }
  }

  public getSanitizedState() {
    const maskedProviders = this.config.providers.map((p) => ({
      id: p.id,
      name: p.name,
      apiType: p.apiType,
      baseUrl: p.baseUrl,
      model: p.model,
      customHeaders: p.customHeaders || {},
      enabled: p.enabled,
      hasApiKey: Boolean(p.apiKey && p.apiKey.trim().length > 0),
      apiKeyMask: maskSecret(p.apiKey),
      lastCheck: p.lastCheck || null,
    }));

    const termuxBridge = buddyTermuxWsHub.getPublicStatus();

    const nativeAgents = AXIOMA_NATIVE_AGENTS.map((a) => ({
      ...a,
      active: this.config.agent.activeDefaultAgentId === a.id,
      readyViaClosedKernel: true,
      readyViaTermuxWs: true,
    }));

    const sandboxRoot = ensureSandboxRoot();
    let sandboxFilesCount = 0;
    try {
      sandboxFilesCount = fs.readdirSync(sandboxRoot).length;
    } catch {
      sandboxFilesCount = 0;
    }

    return {
      config: {
        ...this.config,
        providers: maskedProviders,
      },
      accents: AXIOMA_THEME_ACCENTS,
      defaultAgents: nativeAgents,
      ecosystemPolicy: {
        closedAxiomAiOnly: true,
        thirdPartyHarnessesBlocked: true,
        blockedExternalHarnesses: ["opencode", "claude-code", "codex", "copilot", "grok-cli", "autogpt", "crewai"],
        userInferenceChoicePreserved: true,
      },
      sandboxEnvironment: {
        root: sandboxRoot,
        filesCount: sandboxFilesCount,
        runtimes: ["node", "python3-stdlib", "g++", "linux-telemetry"],
        isolated: true,
      },
      termuxBridge,
      chats: this.chats,
      approvals: this.approvals.slice().reverse(),
      pendingCount: this.approvals.filter((a) => a.status === "pending").length,
      lastScreen: this.lastScreen,
      mcpTools: this.listMcpTools(),
      linuxEnvironment: {
        platform: process.platform,
        arch: process.arch,
        nodeVersion: process.version,
        hostname: os.hostname(),
        cpus: os.cpus().length,
        pid: process.pid,
      },
    };
  }

  public updateConfig(patch: Partial<BuddyConfig>) {
    if (patch.theme) {
      this.config.theme = { ...this.config.theme, ...patch.theme };
    }
    if (patch.bubble) {
      this.config.bubble = { ...this.config.bubble, ...patch.bubble };
    }
    if (patch.safety) {
      this.config.safety = { ...this.config.safety, ...patch.safety };
    }
    if (patch.agent) {
      if (patch.agent.activeDefaultAgentId) {
        assertClosedEcosystemRequest(patch.agent.activeDefaultAgentId);
      }
      if (patch.agent.systemPrompt) {
        assertClosedEcosystemRequest(undefined, patch.agent.systemPrompt);
      }
      this.config.agent = {
        ...this.config.agent,
        ...patch.agent,
        maxToolSteps: Math.max(
          1,
          Math.min(8, Number(patch.agent.maxToolSteps ?? this.config.agent.maxToolSteps))
        ),
      };
    }
    this.config.ecosystemPolicy = {
      closedAxiomAiOnly: true,
      thirdPartyHarnessesBlocked: true,
      userInferenceChoicePreserved: true,
    };
    this.saveConfig();
    axiomaAuditChain.registrar("axioma_asistente_config", "usuario", {
      mode: this.config.agent.mode,
      activeNode: this.config.agent.activeDefaultAgentId,
      guardLevel: this.config.safety.guardLevel,
    });
    return this.getSanitizedState().config;
  }

  public upsertProvider(input: {
    id?: string;
    name: string;
    apiType: BuddyApiType;
    baseUrl: string;
    model: string;
    apiKey?: string;
    customHeaders?: Record<string, string>;
    enabled?: boolean;
  }) {
    const id = (input.id || `prov-${crypto.randomUUID().slice(0, 8)}`).trim();
    const existingIdx = this.config.providers.findIndex((p) => p.id === id);
    const prev = existingIdx >= 0 ? this.config.providers[existingIdx] : undefined;
    const updated: BuddyProviderRecord = {
      id,
      name: String(input.name || id).trim(),
      apiType: input.apiType || "openai_chat",
      baseUrl: String(input.baseUrl || "").trim().replace(/\/+$/, ""),
      model: String(input.model || "").trim(),
      apiKey:
        typeof input.apiKey === "string" && input.apiKey.trim().length > 0
          ? input.apiKey.trim()
          : prev?.apiKey,
      customHeaders: input.customHeaders ?? prev?.customHeaders,
      enabled: input.enabled ?? true,
      lastCheck: prev?.lastCheck,
    };
    if (existingIdx >= 0) {
      this.config.providers[existingIdx] = updated;
    } else {
      this.config.providers.push(updated);
    }
    this.saveConfig();
    return this.getSanitizedState().config;
  }

  public deleteProvider(id: string) {
    this.config.providers = this.config.providers.filter((p) => p.id !== id);
    if (this.config.agent.activeProviderId === id) {
      this.config.agent.activeProviderId = null;
    }
    this.saveConfig();
    return this.getSanitizedState().config;
  }

  public async checkProviderConnection(providerId: string) {
    const prov = this.config.providers.find((p) => p.id === providerId);
    if (!prov) throw new Error("Proveedor de inferencia no encontrado.");
    const t0 = Date.now();
    try {
      const reply = await this.invokeProviderLlm(
        prov,
        "Responde exactamente: OK_AXIOMA_INFERENCE",
        "You are verifying connectivity. Reply briefly with OK_AXIOMA_INFERENCE.",
        false
      );
      const latencyMs = Date.now() - t0;
      const answersOk = Boolean(reply.text && reply.text.trim().length > 0);
      const toolsOk =
        prov.apiType === "openai_chat" ||
        prov.apiType === "anthropic_messages" ||
        prov.apiType === "gemini_generate" ||
        prov.apiType === "ollama_chat";
      prov.lastCheck = {
        ok: answersOk,
        answersOk,
        toolsOk,
        latencyMs,
        checkedAt: new Date().toISOString(),
        message: `Respondió en ${latencyMs}ms (${reply.text.slice(0, 60)})`,
      };
      this.saveConfig();
      return prov.lastCheck;
    } catch (err: any) {
      const latencyMs = Date.now() - t0;
      prov.lastCheck = {
        ok: false,
        answersOk: false,
        toolsOk: false,
        latencyMs,
        checkedAt: new Date().toISOString(),
        message: err?.message || "Error de conexión",
      };
      this.saveConfig();
      return prov.lastCheck;
    }
  }

  public updateScreenSnapshot(snap: Omit<BuddyScreenSnapshot, "updatedAt">) {
    const cleanElements: BuddyScreenElement[] = Array.isArray(snap.elements)
      ? snap.elements.slice(0, 60).map((el: any, idx: number) => ({
          nodeId: String(el?.nodeId || `node-${idx}`),
          role: String(el?.role || "button"),
          label: String(el?.label || "").slice(0, 80),
          selector: String(el?.selector || "").slice(0, 160),
          valuePreview: el?.valuePreview ? String(el.valuePreview).slice(0, 80) : undefined,
          bounds:
            el?.bounds && typeof el.bounds === "object"
              ? {
                  x: Math.round(Number(el.bounds.x || 0)),
                  y: Math.round(Number(el.bounds.y || 0)),
                  w: Math.round(Number(el.bounds.w || 0)),
                  h: Math.round(Number(el.bounds.h || 0)),
                }
              : undefined,
        }))
      : [];

    this.lastScreen = {
      activeTab: String(snap.activeTab || "terminal"),
      activeSubTab: snap.activeSubTab ? String(snap.activeSubTab) : undefined,
      urlPath: String(snap.urlPath || "/"),
      viewport: {
        width: Number(snap.viewport?.width || 1280),
        height: Number(snap.viewport?.height || 720),
      },
      visibleHeadings: Array.isArray(snap.visibleHeadings) ? snap.visibleHeadings.slice(0, 14).map(String) : [],
      recentErrors: Array.isArray(snap.recentErrors) ? snap.recentErrors.slice(0, 12).map(String) : [],
      elements: cleanElements,
      themeHint: snap.themeHint ? String(snap.themeHint) : undefined,
      updatedAt: new Date().toISOString(),
    };
    return this.lastScreen;
  }

  public createChat(title?: string): BuddyChatSession {
    const chat: BuddyChatSession = {
      id: `axioma-${crypto.randomUUID().slice(0, 8)}`,
      title: (title || `Sesión Axioma ${this.chats.length + 1}`).trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: [],
    };
    this.chats.unshift(chat);
    this.saveChats();
    return chat;
  }

  public deleteChat(chatId: string): void {
    this.chats = this.chats.filter((c) => c.id !== chatId);
    if (this.chats.length === 0) {
      this.createChat("Núcleo Generalista Axioma");
    } else {
      this.saveChats();
    }
  }

  public upsertRule(rule: Partial<BuddyRule> & { name: string; instruction: string }) {
    assertClosedEcosystemRequest(undefined, rule.instruction);
    const id = rule.id || `rule-${crypto.randomUUID().slice(0, 8)}`;
    const idx = this.config.rules.findIndex((r) => r.id === id);
    const next: BuddyRule = {
      id,
      name: String(rule.name).trim(),
      trigger: rule.trigger || "manual",
      instruction: String(rule.instruction).trim(),
      autoApproveCountdownSec: Math.max(0, Math.min(60, Number(rule.autoApproveCountdownSec || 0))),
      enabled: rule.enabled ?? true,
      lastTriggeredAt: idx >= 0 ? this.config.rules[idx].lastTriggeredAt : undefined,
      lastSummary: idx >= 0 ? this.config.rules[idx].lastSummary : undefined,
    };
    if (idx >= 0) this.config.rules[idx] = next;
    else this.config.rules.push(next);
    this.saveConfig();
    return this.config.rules;
  }

  public deleteRule(id: string) {
    this.config.rules = this.config.rules.filter((r) => r.id !== id);
    this.saveConfig();
    return this.config.rules;
  }

  public async runRule(ruleId: string) {
    const rule = this.config.rules.find((r) => r.id === ruleId);
    if (!rule) throw new Error("Regla no encontrada.");
    const chat = this.chats[0] || this.createChat("Reglas Automatizadas");
    const res = await this.runChatTurn({
      chatId: chat.id,
      message: `[AXIOMA_RULE: ${rule.name}] ${rule.instruction}`,
    });
    rule.lastTriggeredAt = new Date().toISOString();
    rule.lastSummary = res.assistantMessage.content.slice(0, 160);
    this.saveConfig();
    return res;
  }

  public listMcpTools() {
    return [
      {
        name: "audit_system_health",
        description:
          "Audita en vivo Linux (RAM, CPU, carga), motor nativo AXIOMA-QNSS, modelos FSS en disco, integridad SHA-256 y propuestas pendientes.",
        inputSchema: { type: "object", properties: {}, required: [] },
        mutates: false,
      },
      {
        name: "inspect_api_metrics",
        description:
          "Inspecciona rutas Express monitoreadas, errores recientes 4xx/5xx, latencias y nodos del grafo causal.",
        inputSchema: { type: "object", properties: {}, required: [] },
        mutates: false,
      },
      {
        name: "read_frontend_screen",
        description:
          "Lee la pantalla viva de la interfaz web capturada por el orbe de Axioma Asistente: solapa activa, encabezados y controles con coordenadas.",
        inputSchema: { type: "object", properties: {}, required: [] },
        mutates: false,
      },
      {
        name: "read_backend_screen",
        description:
          "Lee la pantalla viva del backend Linux (Zambox): demonios activos (:3000, :18080 C++ WS, :11434 Ollama loopback, :8089 AXIOMA), logs recientes y puente Termux WS.",
        inputSchema: { type: "object", properties: {}, required: [] },
        mutates: false,
      },
      {
        name: "inspect_backend_file",
        description:
          "Lee un fragmento acotado (máx 120 líneas) de un archivo dentro del workspace Linux del backend (bloquea secretos).",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Ruta relativa dentro del proyecto, ej. server.ts o data/axioma_auditoria.jsonl" },
            maxLines: { type: "number" },
          },
          required: ["path"],
        },
        mutates: false,
      },
      {
        name: "sandbox_linux_exec",
        description:
          "Ejecuta acciones confinadas dentro del sandbox Linux propio (/tmp/axioma_assistant_sandbox): telemetría real del SO, listado/lectura/escritura de scripts y ejecución aislada Node/Python3 stdlib.",
        inputSchema: {
          type: "object",
          properties: {
            action: {
              type: "string",
              enum: ["system_telemetry", "list_workspace", "read_file", "write_file", "run_node", "run_python"],
            },
            filePath: { type: "string" },
            content: { type: "string" },
            code: { type: "string" },
          },
          required: ["action"],
        },
        mutates: false,
      },
      {
        name: "run_parallel_swarm",
        description:
          "Orquesta en paralelo varios nodos especialistas AxiomAI para analizar problemas complejos concurrentemente y sintetizar consenso técnico.",
        inputSchema: {
          type: "object",
          properties: {
            task: { type: "string" },
            agentIds: { type: "array", items: { type: "string" } },
          },
          required: ["task"],
        },
        mutates: false,
      },
      {
        name: "api_terminal_request",
        description:
          "Ejecuta una petición HTTP hacia un endpoint de inferencia configurado o URL pública segura (inyectando credencial de servidor si aplica).",
        inputSchema: {
          type: "object",
          properties: {
            method: { type: "string", enum: ["GET", "POST", "PUT", "DELETE"] },
            url: { type: "string" },
            providerId: { type: "string" },
            headers: { type: "object" },
            body: { type: "string" },
          },
          required: ["url"],
        },
        mutates: false,
      },
      {
        name: "gui_intervene",
        description:
          "Interviene visualmente en la interfaz gráfica (tap/clic en botón, escribir en campo, scroll o cambiar de solapa) con aprobación humana previa.",
        inputSchema: {
          type: "object",
          properties: {
            guiAction: { type: "string", enum: ["tap", "type", "scroll", "navigate_tab"] },
            targetSelector: { type: "string" },
            targetLabel: { type: "string" },
            inputText: { type: "string" },
            tab: { type: "string" },
          },
          required: ["guiAction"],
        },
        mutates: true,
      },
      {
        name: "propose_backend_intervention",
        description:
          "Propone una intervención sobre el backend Linux o el frontend creando una tarjeta de aprobación humana.",
        inputSchema: {
          type: "object",
          properties: {
            actionType: {
              type: "string",
              enum: [
                "restart_axioma_daemon",
                "restart_sandbox_cpp",
                "verify_and_anchor_audit",
                "run_axioma_selftest",
                "set_axioma_mission",
                "bootstrap_native_model",
                "frontend_navigate_tab",
                "gui_intervene",
                "third_party_api_call",
              ],
            },
            title: { type: "string" },
            summary: { type: "string" },
            payload: { type: "object" },
            riskLevel: { type: "string", enum: ["low", "medium", "high"] },
          },
          required: ["actionType", "title", "summary"],
        },
        mutates: true,
      },
    ];
  }

  public async executeMcpTool(
    name: string,
    args: Record<string, unknown> = {},
    context?: { chatId?: string }
  ): Promise<{ ok: boolean; data: any; createdApproval?: BuddyPendingApproval; frontendCommand?: BuddyFrontendCommand }> {
    switch (name) {
      case "audit_system_health": {
        const native = axiomaNativeRunner.getStatus();
        const audit = axiomaAuditChain.verificarCadena();
        let gov: any = null;
        try {
          gov = await axiomaNativeRunner.governanceStatus();
        } catch (err: any) {
          gov = { error: err?.message || "Governance unavailable" };
        }
        const totalMemMB = Math.round(os.totalmem() / (1024 * 1024));
        const freeMemMB = Math.round(os.freemem() / (1024 * 1024));
        const procMem = process.memoryUsage();
        return {
          ok: true,
          data: {
            timestamp: new Date().toISOString(),
            linux: {
              platform: process.platform,
              arch: process.arch,
              cpus: os.cpus().length,
              loadAvg1m: os.loadavg()[0],
              ramTotalMB: totalMemMB,
              ramFreeMB: freeMemMB,
              nodeRssMB: Math.round(procMem.rss / (1024 * 1024)),
              nodeHeapMB: Math.round(procMem.heapUsed / (1024 * 1024)),
              uptimeSec: Math.round(process.uptime()),
            },
            axiomaNative: {
              binaryCompiled: native.binaryCompiled,
              cppPatchedMmap: native.cppPatchedMmap,
              activeModelId: native.activeModelId,
              lastRamPeakMB: native.lastRamPeakMB,
              lastInferenceMs: native.lastInferenceMs,
              readyModels: native.models
                .filter((m) => m.ready)
                .map((m) => ({
                  id: m.id,
                  architecture: m.architecture,
                  fragments: m.fragmentCount,
                  totalMB: m.totalMB,
                })),
            },
            auditChain: audit,
            governance: {
              mission: gov?.mission?.tarea || null,
              pendingCount: Array.isArray(gov?.pending) ? gov.pending.length : 0,
              chainEntries: gov?.chainEntriesCount ?? 0,
            },
            causalGraph: {
              weightNodes: rewritableGraphManager.weightNodes.size,
              weightEdges: rewritableGraphManager.weightEdges.size,
              transformers: rewritableGraphManager.distilledTransformers.size,
            },
          },
        };
      }

      case "inspect_api_metrics": {
        const m = this.hooks.getServerMetrics?.();
        return {
          ok: true,
          data: m || {
            uptimeSeconds: Math.round(process.uptime()),
            apiEndpointsTracked: 0,
            recentErrorsCount: 0,
            recentRequests: [],
            memoryNodesCount: 0,
          },
        };
      }

      case "read_frontend_screen": {
        return {
          ok: true,
          data: this.lastScreen || {
            activeTab: "desconocida",
            elements: [],
            note: "El orbe Axioma aún no ha enviado una instantánea del DOM.",
          },
        };
      }

      case "read_backend_screen": {
        const hub = buddyTermuxWsHub.getPublicStatus();
        const metrics = this.hooks.getServerMetrics?.();
        const native = axiomaNativeRunner.getStatus();
        return {
          ok: true,
          data: {
            timestamp: new Date().toISOString(),
            expressPort: 3000,
            sandboxCopy: hub.sandboxCopy,
            userTermuxDevice: {
              online: hub.userTermuxOnline,
              source: hub.activeTermuxSource,
              label: hub.activePeerLabel,
              ollamaModels: hub.activeOllamaModels,
            },
            axiomaNative: {
              binaryCompiled: native.binaryCompiled,
              activeModelId: native.activeModelId,
              lastRamPeakMB: native.lastRamPeakMB,
              lastInferenceMs: native.lastInferenceMs,
            },
            expressTraffic: metrics?.recentRequests?.slice(0, 8) || [],
            recentHubEvents: hub.recentActivity,
          },
        };
      }

      case "inspect_backend_file": {
        const rel = String(args.path || "");
        const maxLines = Math.max(10, Math.min(120, Number(args.maxLines || 60)));
        const resolved = resolveSafeAuditFilePath(rel);
        if (!fs.existsSync(resolved)) {
          return { ok: false, data: { error: `Archivo no encontrado: ${rel}` } };
        }
        const stat = fs.statSync(resolved);
        if (stat.isDirectory()) {
          const entries = fs.readdirSync(resolved).slice(0, 60);
          return { ok: true, data: { directory: rel, entries } };
        }
        const raw = fs.readFileSync(resolved, "utf-8");
        const lines = raw.split(/\r?\n/);
        return {
          ok: true,
          data: {
            path: rel,
            totalLines: lines.length,
            sizeBytes: stat.size,
            preview: lines.slice(0, maxLines).join("\n"),
          },
        };
      }

      case "sandbox_linux_exec": {
        const action = String(args.action || "system_telemetry") as any;
        const out = await this.executeSandboxAction({
          action,
          filePath: args.filePath ? String(args.filePath) : undefined,
          content: typeof args.content === "string" ? args.content : undefined,
          code: typeof args.code === "string" ? args.code : undefined,
        });
        return { ok: out.ok, data: out };
      }

      case "run_parallel_swarm": {
        const task = String(args.task || "Diagnóstico paralelo integral del entorno Linux y AGI");
        const rawIds = Array.isArray(args.agentIds) ? args.agentIds.map(String) : undefined;
        const swarm = await this.orchestrateParallelSwarm({
          chatId: context?.chatId,
          task,
          agentIds: rawIds,
          postToChat: false,
        });
        return { ok: true, data: swarm.swarmReport };
      }

      case "api_terminal_request": {
        const method = String(args.method || "GET").toUpperCase();
        const url = String(args.url || "").trim();
        const providerId = args.providerId ? String(args.providerId) : undefined;
        const headers = (args.headers && typeof args.headers === "object" ? args.headers : {}) as Record<string, string>;
        const body = typeof args.body === "string" ? args.body : undefined;

        if (method !== "GET" && method !== "HEAD" && this.config.safety.confirmBeforeApiWrite) {
          if (context?.chatId) {
            const approval = this.createPendingApproval({
              chatId: context.chatId,
              actionType: "third_party_api_call",
              title: `API ${method} ${url.slice(0, 48)}`,
              summary: `Autorizar petición HTTP ${method} saliente a ${url}`,
              payload: { method, url, providerId, headers, body },
              riskLevel: "medium",
            });
            return {
              ok: true,
              createdApproval: approval,
              data: {
                status: "APPROVAL_REQUIRED",
                approvalId: approval.id,
                message: "Axioma detuvo la escritura HTTP hasta recibir aprobación humana.",
              },
            };
          }
        }

        const res = await this.executeApiTerminal({ method, url, providerId, headers, body });
        return { ok: res.ok, data: res };
      }

      case "gui_intervene": {
        const guiAction = String(args.guiAction || "tap") as "tap" | "type" | "scroll" | "navigate_tab";
        const targetSelector = args.targetSelector ? String(args.targetSelector) : "";
        const targetLabel = args.targetLabel ? String(args.targetLabel) : "";
        const inputText = args.inputText !== undefined ? String(args.inputText) : undefined;
        const tab = args.tab ? String(args.tab) : undefined;

        const targetDesc = tab || targetLabel || targetSelector || "elemento de interfaz";
        const approval = this.createPendingApproval({
          chatId: context?.chatId || "buddy-main",
          actionType: "gui_intervene",
          title: `GUI ${guiAction.toUpperCase()}: ${targetDesc.slice(0, 42)}`,
          summary:
            guiAction === "type"
              ? `Escribir "${(inputText || "").slice(0, 40)}" en "${targetDesc}" dentro de la interfaz web.`
              : `Ejecutar acción visual '${guiAction}' sobre "${targetDesc}" desde Axioma Asistente.`,
          payload: { guiAction, targetSelector, targetLabel, inputText, tab },
          riskLevel: guiAction === "type" ? "medium" : "low",
        });

        if (
          this.config.safety.guardLevel === "read_only_auto" &&
          (guiAction === "navigate_tab" || guiAction === "scroll")
        ) {
          const decided = await this.decideApproval(approval.id, true);
          return {
            ok: true,
            createdApproval: decided.approval,
            frontendCommand: decided.frontendCommand,
            data: decided,
          };
        }

        return {
          ok: true,
          createdApproval: approval,
          data: {
            status: "PENDING_APPROVAL",
            approvalId: approval.id,
            title: approval.title,
          },
        };
      }

      case "propose_backend_intervention": {
        const actionType = String(args.actionType || "verify_and_anchor_audit") as BuddyPendingApproval["actionType"];
        const approval = this.createPendingApproval({
          chatId: context?.chatId || "buddy-main",
          actionType,
          title: String(args.title || actionType),
          summary: String(args.summary || "Intervención de auditoría propuesta por Axioma Asistente"),
          payload: (args.payload && typeof args.payload === "object" ? args.payload : {}) as Record<string, unknown>,
          riskLevel: args.riskLevel === "high" || args.riskLevel === "low" ? args.riskLevel : "medium",
        });

        if (
          this.config.safety.guardLevel === "read_only_auto" &&
          actionType === "frontend_navigate_tab"
        ) {
          const decided = await this.decideApproval(approval.id, true);
          return {
            ok: true,
            createdApproval: decided.approval,
            frontendCommand: decided.frontendCommand,
            data: decided,
          };
        }

        return {
          ok: true,
          createdApproval: approval,
          data: {
            status: "PENDING_APPROVAL",
            approvalId: approval.id,
            title: approval.title,
          },
        };
      }

      default:
        return { ok: false, data: { error: `Herramienta MCP desconocida: ${name}` } };
    }
  }

  private createPendingApproval(input: {
    chatId: string;
    actionType: BuddyPendingApproval["actionType"];
    title: string;
    summary: string;
    payload: Record<string, unknown>;
    riskLevel: "low" | "medium" | "high";
  }): BuddyPendingApproval {
    const item: BuddyPendingApproval = {
      id: `apr-${crypto.randomUUID().slice(0, 8)}`,
      chatId: input.chatId,
      actionType: input.actionType,
      title: input.title,
      summary: input.summary,
      payload: input.payload,
      riskLevel: input.riskLevel,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    this.approvals.push(item);
    this.saveApprovals();
    axiomaAuditChain.registrar("axioma_asistente_propuesta", "axioma", {
      approvalId: item.id,
      actionType: item.actionType,
      risk: item.riskLevel,
    });
    return item;
  }

  public async decideApproval(
    approvalId: string,
    approved: boolean,
    changeNote?: string
  ): Promise<{
    approval: BuddyPendingApproval;
    frontendCommand?: BuddyFrontendCommand;
    followUpMessage?: BuddyChatMessage;
  }> {
    const idx = this.approvals.findIndex((a) => a.id === approvalId);
    if (idx < 0) throw new Error("Tarjeta de aprobación no encontrada.");
    const apr = this.approvals[idx];
    if (apr.status !== "pending") {
      return { approval: apr };
    }

    apr.decidedAt = new Date().toISOString();

    if (!approved) {
      apr.status = changeNote && changeNote.trim() ? "changes_requested" : "denied";
      apr.changeNote = changeNote?.trim() || undefined;
      this.saveApprovals();
      axiomaAuditChain.registrar("axioma_asistente_decision", "usuario", {
        approvalId: apr.id,
        decision: apr.status,
      });

      let followUpMessage: BuddyChatMessage | undefined;
      const chat = this.chats.find((c) => c.id === apr.chatId) || this.chats[0];
      if (chat) {
        followUpMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          ts: new Date().toISOString(),
          modeUsed: "axioma_guard",
          content: apr.changeNote
            ? `Cambios solicitados sobre "${apr.title}": ${apr.changeNote}. Ajustaré la propuesta antes de reintentar.`
            : `Acción "${apr.title}" rechazada por el propietario. No se realizaron cambios.`,
        };
        chat.messages.push(followUpMessage);
        chat.updatedAt = new Date().toISOString();
        this.saveChats();
      }
      return { approval: apr, followUpMessage };
    }

    let executionOutput = "";
    let frontendCommand: BuddyFrontendCommand | undefined;

    try {
      switch (apr.actionType) {
        case "restart_axioma_daemon": {
          await axiomaNativeRunner.stopDaemon();
          executionOutput =
            "Demonio nativo C++ detenido limpiamente; se reactivará en caliente en la siguiente inferencia.";
          break;
        }
        case "restart_sandbox_cpp": {
          await sandboxTermuxEngine.restart();
          executionOutput = "Copia exacta Zambox C++ (:18080/ws) y mediador Ollama (:11434) reiniciados.";
          break;
        }
        case "verify_and_anchor_audit": {
          const ver = axiomaAuditChain.verificarCadena();
          const anc = axiomaAuditChain.anclar();
          executionOutput = `Cadena SHA-256: ${ver.ok ? "ÍNTEGRA" : "ROTA"} (${ver.n} eventos). Anclaje: ${anc}`;
          break;
        }
        case "run_axioma_selftest": {
          const st = await axiomaNativeRunner.runSelftest();
          executionOutput = `Selftest C++ + AXIOMA completado (éxito=${st.success}).`;
          break;
        }
        case "set_axioma_mission": {
          const tarea = String(apr.payload?.mission || apr.summary || "").trim();
          const out = await axiomaNativeRunner.governanceSetMission(tarea);
          executionOutput = out || "Misión actualizada y firmada.";
          break;
        }
        case "bootstrap_native_model": {
          const modelId = String(apr.payload?.modelId || "smollm2-135m-instruct");
          const res = axiomaNativeRunner.startInstallModel(modelId);
          executionOutput = `Instalación/fragmentación iniciada para ${modelId}: ${res.installProgress?.message || "en curso"}`;
          break;
        }
        case "frontend_navigate_tab": {
          const tab = String(apr.payload?.tab || "buddy_auditor");
          frontendCommand = {
            id: crypto.randomUUID().slice(0, 8),
            type: "navigate_tab",
            target: tab,
            label: `Navegar a ${tab}`,
          };
          buddyTermuxWsHub.pushFrontendCommand(frontendCommand);
          executionOutput = `Orden enviada al frontend para abrir la solapa "${tab}".`;
          break;
        }
        case "gui_intervene": {
          const guiAction = String(apr.payload?.guiAction || "tap");
          const tab = apr.payload?.tab ? String(apr.payload.tab) : "";
          const targetSelector = apr.payload?.targetSelector ? String(apr.payload.targetSelector) : "";
          const targetLabel = apr.payload?.targetLabel ? String(apr.payload.targetLabel) : "";
          const inputText = apr.payload?.inputText !== undefined ? String(apr.payload.inputText) : undefined;

          if (guiAction === "navigate_tab" && tab) {
            frontendCommand = {
              id: crypto.randomUUID().slice(0, 8),
              type: "navigate_tab",
              target: tab,
              label: targetLabel || `Navegar a ${tab}`,
            };
          } else {
            const cmdType =
              guiAction === "type"
                ? "type_element"
                : guiAction === "scroll"
                  ? "scroll_element"
                  : "tap_element";
            frontendCommand = {
              id: crypto.randomUUID().slice(0, 8),
              type: cmdType,
              target: targetSelector || targetLabel || "main button",
              label: targetLabel || targetSelector || "Elemento UI",
              textInput: inputText,
            };
          }
          buddyTermuxWsHub.pushFrontendCommand(frontendCommand);
          executionOutput = `Intervención GUI ejecutada (${guiAction} -> ${frontendCommand.label}).`;
          break;
        }
        case "third_party_api_call": {
          const apiRes = await this.executeApiTerminal({
            method: String(apr.payload?.method || "POST"),
            url: String(apr.payload?.url || ""),
            providerId: apr.payload?.providerId ? String(apr.payload.providerId) : undefined,
            headers: (apr.payload?.headers as Record<string, string>) || {},
            body: typeof apr.payload?.body === "string" ? apr.payload.body : undefined,
          });
          executionOutput = `HTTP ${apiRes.status} en ${apiRes.latencyMs}ms: ${apiRes.bodyText.slice(0, 220)}`;
          break;
        }
      }
      apr.status = "executed";
      apr.executionOutput = executionOutput;
    } catch (err: any) {
      apr.status = "approved";
      apr.executionOutput = `Error ejecutando intervención: ${err?.message || String(err)}`;
    }

    this.saveApprovals();
    axiomaAuditChain.registrar("axioma_asistente_ejecucion", "axioma", {
      approvalId: apr.id,
      actionType: apr.actionType,
      status: apr.status,
    });

    const chat = this.chats.find((c) => c.id === apr.chatId) || this.chats[0];
    let followUpMessage: BuddyChatMessage | undefined;
    if (chat) {
      followUpMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        ts: new Date().toISOString(),
        modeUsed: "axioma_guard",
        content: `Aprobado y ejecutado (${apr.title}): ${apr.executionOutput}`,
        frontendCommands: frontendCommand ? [frontendCommand] : undefined,
      };
      chat.messages.push(followUpMessage);
      chat.updatedAt = new Date().toISOString();
      this.saveChats();
    }

    return { approval: apr, frontendCommand, followUpMessage };
  }

  public async executeApiTerminal(req: {
    method?: string;
    url: string;
    providerId?: string;
    headers?: Record<string, string>;
    body?: string;
  }): Promise<{
    ok: boolean;
    status: number;
    statusText: string;
    latencyMs: number;
    headers: Record<string, string>;
    bodyText: string;
    parsedJson: unknown | null;
    finalUrl: string;
  }> {
    const safeUrl = await assertSafeThirdPartyOrLocalToolUrl(req.url);
    const method = (req.method || "GET").toUpperCase();
    if (!["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"].includes(method)) {
      throw new Error(`Método HTTP no permitido: ${method}`);
    }

    const finalHeaders: Record<string, string> = {
      Accept: "application/json, text/plain, */*",
    };
    const prov = req.providerId
      ? this.config.providers.find((p) => p.id === req.providerId)
      : undefined;

    if (prov?.customHeaders) {
      for (const [k, v] of Object.entries(prov.customHeaders)) {
        finalHeaders[k] = v;
      }
    }

    if (req.headers) {
      for (const [k, v] of Object.entries(req.headers)) {
        if (!k || typeof v !== "string") continue;
        if (v.includes("{{SAVED_KEY}}")) {
          const key = prov?.apiKey || "";
          finalHeaders[k] = v.replace(/\{\{SAVED_KEY\}\}/g, key);
        } else {
          finalHeaders[k] = v;
        }
      }
    }

    if (prov?.apiKey && !finalHeaders.Authorization && !finalHeaders["x-api-key"]) {
      if (prov.apiType === "anthropic_messages") {
        finalHeaders["x-api-key"] = prov.apiKey;
        if (!finalHeaders["anthropic-version"]) finalHeaders["anthropic-version"] = "2023-06-01";
      } else if (prov.apiType !== "gemini_generate") {
        finalHeaders["Authorization"] = `Bearer ${prov.apiKey}`;
      }
    }

    let requestBody: string | undefined = undefined;
    if (method !== "GET" && method !== "HEAD" && typeof req.body === "string" && req.body.length > 0) {
      requestBody = req.body;
      if (!finalHeaders["Content-Type"] && !finalHeaders["content-type"]) {
        finalHeaders["Content-Type"] = "application/json";
      }
    }

    const t0 = Date.now();
    let currentUrl = safeUrl;
    let res: Response | null = null;
    for (let hop = 0; hop <= 3; hop++) {
      const reqHeaders: Record<string, string> =
        hop === 0
          ? finalHeaders
          : { Accept: finalHeaders.Accept || "application/json, text/plain, */*" };
      res = await fetch(currentUrl.toString(), {
        method,
        headers: reqHeaders,
        body: hop === 0 ? requestBody : undefined,
        redirect: "manual",
        signal: AbortSignal.timeout(25_000),
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) break;
        const resolvedNext = new URL(loc, currentUrl);
        currentUrl = await assertSafeThirdPartyOrLocalToolUrl(resolvedNext.toString());
        continue;
      }
      break;
    }
    if (!res) {
      throw new Error("No se obtuvo respuesta HTTP.");
    }

    const bodyText = (await res.text()).slice(0, 120_000);
    const latencyMs = Date.now() - t0;
    const respHeaders: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      respHeaders[k] = v;
    });

    let parsedJson: unknown | null = null;
    try {
      parsedJson = JSON.parse(bodyText);
    } catch {
      parsedJson = null;
    }

    axiomaAuditChain.registrar("axioma_api_terminal", "usuario", {
      method,
      host: safeUrl.hostname,
      status: res.status,
      latencyMs,
    });

    return {
      ok: res.ok,
      status: res.status,
      statusText: res.statusText,
      latencyMs,
      headers: respHeaders,
      bodyText,
      parsedJson,
      finalUrl: res.url || safeUrl.toString(),
    };
  }

  private async invokeProviderLlm(
    prov: BuddyProviderRecord,
    userPrompt: string,
    systemPrompt: string,
    withTools: boolean
  ): Promise<{ text: string; toolCall?: { name: string; args: Record<string, unknown> } }> {
    const safeBase = await assertSafeThirdPartyOrLocalToolUrl(prov.baseUrl);
    const baseStr = safeBase.toString().replace(/\/+$/, "");

    if (prov.apiType === "anthropic_messages") {
      if (!prov.apiKey) throw new Error(`Falta API Key para ${prov.name}`);
      const endpoint = baseStr.endsWith("/messages") ? baseStr : `${baseStr}/messages`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": prov.apiKey,
          "anthropic-version": "2023-06-01",
          ...(prov.customHeaders || {}),
        },
        body: JSON.stringify({
          model: prov.model || "claude-3-5-sonnet-latest",
          max_tokens: 700,
          system: systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
        }),
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
      });
      const json: any = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || `Anthropic HTTP ${res.status}`);
      const txt = Array.isArray(json.content)
        ? json.content.map((c: any) => c.text || "").join("")
        : "";
      return { text: txt };
    }

    if (prov.apiType === "gemini_generate") {
      if (!prov.apiKey) throw new Error(`Falta API Key para ${prov.name}`);
      const model = prov.model || "gemini-2.5-flash";
      const endpoint = `${baseStr}/models/${encodeURIComponent(model)}:generateContent`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": prov.apiKey,
          ...(prov.customHeaders || {}),
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        }),
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
      });
      const json: any = await res.json();
      if (!res.ok) throw new Error(json?.error?.message || `Gemini HTTP ${res.status}`);
      const txt = json?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "";
      return { text: txt };
    }

    if (prov.apiType === "ollama_chat") {
      const endpoint = baseStr.endsWith("/api/chat") ? baseStr : `${baseStr}/api/chat`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(prov.customHeaders || {}),
        },
        body: JSON.stringify({
          model: prov.model || "qwen2.5:3b",
          stream: false,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
      });
      const json: any = await res.json();
      if (!res.ok) throw new Error(json?.error || `Ollama HTTP ${res.status}`);
      return { text: json?.message?.content || json?.response || "" };
    }

    const endpoint = baseStr.endsWith("/chat/completions") ? baseStr : `${baseStr}/chat/completions`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(prov.customHeaders || {}),
    };
    if (prov.apiKey) headers.Authorization = `Bearer ${prov.apiKey}`;

    const tools = withTools
      ? this.listMcpTools().map((t) => ({
          type: "function",
          function: {
            name: t.name,
            description: t.description,
            parameters: t.inputSchema,
          },
        }))
      : undefined;

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: prov.model || "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        ...(tools ? { tools, tool_choice: "auto" } : {}),
        max_tokens: 700,
        temperature: 0.2,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });

    const json: any = await res.json();
    if (!res.ok) {
      throw new Error(json?.error?.message || `API HTTP ${res.status}`);
    }
    const choice = json?.choices?.[0]?.message;
    const tc = Array.isArray(choice?.tool_calls) ? choice.tool_calls[0] : null;
    if (tc?.function?.name) {
      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = JSON.parse(tc.function.arguments || "{}");
      } catch {
        parsedArgs = {};
      }
      return {
        text: choice.content || "",
        toolCall: { name: tc.function.name, args: parsedArgs },
      };
    }
    return { text: String(choice?.content || "") };
  }

  private resolveActiveInferenceProvider(): BuddyProviderRecord | undefined {
    if (this.config.agent.activeProviderId) {
      const explicit = this.config.providers.find(
        (p) => p.id === this.config.agent.activeProviderId && p.enabled
      );
      if (explicit) return explicit;
    }
    return this.config.providers.find((p) => p.enabled && p.apiKey && p.apiKey.trim().length > 0);
  }

  private resolveEffectiveChannel(
    preferChannel?: "auto_termux_ws" | "sandbox_only" | "agent_provider" | "autonomous"
  ): BuddyAgentMode {
    const activeProv = this.resolveActiveInferenceProvider();
    if (preferChannel === "autonomous") return "autonomous_auditor";
    if (preferChannel === "agent_provider" && activeProv) return "third_party_api";
    if (preferChannel === "auto_termux_ws" || preferChannel === "sandbox_only") return "termux_ws_auto";
    return this.config.agent.mode;
  }

  public async orchestrateParallelSwarm(opts: {
    chatId?: string;
    task: string;
    agentIds?: string[];
    preferChannel?: "auto_termux_ws" | "sandbox_only" | "agent_provider" | "autonomous";
    screen?: Omit<BuddyScreenSnapshot, "updatedAt">;
    postToChat?: boolean;
  }): Promise<{
    chat: BuddyChatSession;
    swarmReport: SwarmExecutionReport;
    assistantMessage?: BuddyChatMessage;
  }> {
    assertClosedEcosystemRequest(undefined, opts.task);
    if (opts.screen) {
      this.updateScreenSnapshot(opts.screen);
    }

    const requestedIds =
      Array.isArray(opts.agentIds) && opts.agentIds.length > 0
        ? opts.agentIds
        : ["axioma-architect", "axioma-auditor", "axioma-sandbox", "axioma-operator"];

    const validatedProfiles: AxiomaNativeAgentProfile[] = [];
    for (const rawId of requestedIds.slice(0, 6)) {
      assertClosedEcosystemRequest(rawId);
      const found = AXIOMA_NATIVE_AGENTS.find((a) => a.id === rawId);
      if (found && !validatedProfiles.some((p) => p.id === found.id)) {
        validatedProfiles.push(found);
      }
    }
    if (validatedProfiles.length === 0) {
      validatedProfiles.push(AXIOMA_NATIVE_AGENTS[1], AXIOMA_NATIVE_AGENTS[2], AXIOMA_NATIVE_AGENTS[3]);
    }

    const chat =
      (opts.chatId ? this.chats.find((c) => c.id === opts.chatId) : this.chats[0]) ||
      this.createChat("Orquestación Enjambre AxiomAI");

    const tStart = Date.now();
    const effectiveMode = this.resolveEffectiveChannel(opts.preferChannel);
    const activeProv = this.resolveActiveInferenceProvider();
    let inferenceChannelUsed = "mcp_deterministic";

    // Ejecutar todos los nodos AxiomAI en paralelo real con Promise.all
    const outcomes: SwarmAgentOutcome[] = await Promise.all(
      validatedProfiles.map(async (profile): Promise<SwarmAgentOutcome> => {
        const nodeT0 = Date.now();
        let toolCallsCount = 0;
        let localChannel = "mcp_deterministic";
        const evidenceLines: string[] = [];

        try {
          if (profile.id === "axioma-architect") {
            const [health, metrics, pkg] = await Promise.all([
              this.executeMcpTool("audit_system_health", {}),
              this.executeMcpTool("inspect_api_metrics", {}),
              this.executeMcpTool("inspect_backend_file", { path: "package.json", maxLines: 25 }),
            ]);
            toolCallsCount = 3;
            evidenceLines.push(
              `Grafo causal: ${health.data?.causalGraph?.weightNodes ?? 0} nodos / ${health.data?.causalGraph?.weightEdges ?? 0} aristas`,
              `Endpoints Express: ${metrics.data?.apiEndpointsTracked ?? 0} monitoreados, errores recientes: ${metrics.data?.recentErrorsCount ?? 0}`,
              `Manifiesto base legible: ${pkg.ok ? `${pkg.data?.totalLines ?? 0} líneas` : "n/d"}`
            );
          } else if (profile.id === "axioma-auditor") {
            const [health, backend] = await Promise.all([
              this.executeMcpTool("audit_system_health", {}),
              this.executeMcpTool("read_backend_screen", {}),
            ]);
            toolCallsCount = 2;
            evidenceLines.push(
              `Linux RAM libre: ${health.data?.linux?.ramFreeMB ?? "?"}/${health.data?.linux?.ramTotalMB ?? "?"} MB (load ${Number(health.data?.linux?.loadAvg1m ?? 0).toFixed(2)})`,
              `Cadena SHA-256: ${health.data?.auditChain?.ok ? "ÍNTEGRA" : "REVISAR"} (${health.data?.auditChain?.n ?? 0} eventos)`,
              `Zambox C++ :18080: ${backend.data?.sandboxCopy?.running ? "ONLINE" : "STANDBY"} · AXIOMA nativo: ${health.data?.axiomaNative?.binaryCompiled ? "compilado" : "pendiente"}`
            );
          } else if (profile.id === "axioma-sandbox") {
            const sb = await this.executeMcpTool("sandbox_linux_exec", { action: "system_telemetry" });
            toolCallsCount = 1;
            const tel = sb.data?.telemetry || {};
            evidenceLines.push(
              `Kernel Linux: ${tel.uname || "n/d"}`,
              `Runtimes sandbox: ${tel.nodeVersion || process.version} · ${tel.pythonVersion || "python3"} · ${tel.gppVersion || "g++"}`,
              `Archivos confinados en /tmp/axioma_assistant_sandbox: ${tel.sandboxFilesCount ?? 0}`
            );
          } else if (profile.id === "axioma-operator") {
            const screen = await this.executeMcpTool("read_frontend_screen", {});
            toolCallsCount = 1;
            evidenceLines.push(
              `Solapa web activa: "${screen.data?.activeTab || "?"}"`,
              `Encabezados visibles: ${(screen.data?.visibleHeadings || []).slice(0, 3).join(" | ") || "sin captura"}`,
              `Controles UI capturados: ${Array.isArray(screen.data?.elements) ? screen.data.elements.length : 0}`
            );
          } else {
            const [health, backend] = await Promise.all([
              this.executeMcpTool("audit_system_health", {}),
              this.executeMcpTool("read_backend_screen", {}),
            ]);
            toolCallsCount = 2;
            evidenceLines.push(
              `Modelos FSS listos: ${health.data?.axiomaNative?.readyModels?.length ?? 0} (activo: ${health.data?.axiomaNative?.activeModelId || "ninguno"})`,
              `Termux WS :8080: ${backend.data?.userTermuxDevice?.online ? "CONECTADO" : "en espera -> Zambox :18080"}`
            );
          }

          let summary = evidenceLines.join(" | ");

          // Opcionalmente enriquecer cada nodo con el motor de inferencia elegido por el usuario
          if (effectiveMode === "termux_ws_auto") {
            try {
              const wsRes = await buddyTermuxWsHub.inferAuto({
                query: `[${profile.name} · Enjambre Paralelo AxiomAI]\nTarea: ${opts.task}\nEvidencia MCP real:\n${evidenceLines.join("\n")}\nEmite una conclusión técnica en 2 frases concisas en español basada solo en estos datos.`,
                preferSource: opts.preferChannel === "sandbox_only" ? "sandbox_only" : "user_termux_first",
                timeoutMs: 12_000,
              });
              localChannel = wsRes.source;
              inferenceChannelUsed = wsRes.source;
              if (wsRes.response?.trim()) {
                summary = `${wsRes.response.trim()}\nEvidencia: ${evidenceLines.join(" · ")}`;
              }
            } catch {
              localChannel = "mcp_deterministic";
            }
          } else if (effectiveMode === "third_party_api" && activeProv) {
            try {
              const llmRes = await this.invokeProviderLlm(
                activeProv,
                `Tarea en paralelo: ${opts.task}\nEvidencia MCP observada:\n${evidenceLines.join("\n")}\nResume tu diagnóstico en 2 frases.`,
                `${profile.systemPersona}`,
                false
              );
              localChannel = `inference:${activeProv.apiType}`;
              inferenceChannelUsed = localChannel;
              if (llmRes.text?.trim()) {
                summary = `${llmRes.text.trim()}\nEvidencia: ${evidenceLines.join(" · ")}`;
              }
            } catch {
              localChannel = "mcp_deterministic";
            }
          } else if (effectiveMode === "axioma_native_optional") {
            try {
              const inf = await axiomaNativeRunner.infer({
                prompt: `[${profile.roleTag}] Resume en 2 frases (${opts.task}): ${evidenceLines.join("; ")}`,
                maxTokens: 48,
                temp: 0.3,
              });
              localChannel = "axioma_cpp_8089";
              inferenceChannelUsed = localChannel;
              if (inf.text?.trim()) {
                summary = `${inf.text.trim()}\nEvidencia: ${evidenceLines.join(" · ")}`;
              }
            } catch {
              localChannel = "mcp_deterministic";
            }
          }

          return {
            agentId: profile.id,
            name: profile.name,
            roleTag: profile.roleTag,
            ok: true,
            durationMs: Date.now() - nodeT0,
            inferenceChannel: localChannel,
            toolCallsCount,
            summary,
          };
        } catch (err: any) {
          return {
            agentId: profile.id,
            name: profile.name,
            roleTag: profile.roleTag,
            ok: false,
            durationMs: Date.now() - nodeT0,
            inferenceChannel: localChannel,
            toolCallsCount,
            summary: `Error en nodo paralelo: ${err?.message || "desconocido"}`,
          };
        }
      })
    );

    const consensus = [
      `Consenso Paralelo AxiomAI (${outcomes.filter((o) => o.ok).length}/${outcomes.length} nodos completados en ${Date.now() - tStart}ms):`,
      ...outcomes.map((o) => `• [${o.roleTag}] ${o.name} (${o.durationMs}ms · ${o.inferenceChannel}): ${o.summary}`),
    ].join("\n");

    const swarmReport: SwarmExecutionReport = {
      swarmId: `swarm-${crypto.randomUUID().slice(0, 8)}`,
      task: opts.task,
      agentIds: validatedProfiles.map((p) => p.id),
      totalDurationMs: Date.now() - tStart,
      inferenceChannelUsed,
      outcomes,
      consensus,
    };

    let assistantMessage: BuddyChatMessage | undefined;
    if (opts.postToChat !== false) {
      chat.messages.push({
        id: crypto.randomUUID(),
        role: "user",
        content: `[ENJAMBRE PARALELO (${validatedProfiles.length} nodos AxiomAI)] ${opts.task}`,
        ts: new Date().toISOString(),
      });
      assistantMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: consensus,
        ts: new Date().toISOString(),
        modeUsed: `parallel_swarm:${validatedProfiles.length}`,
        agentId: "axioma-orchestrator",
        inferenceChannel: inferenceChannelUsed,
        swarmReport,
      };
      chat.messages.push(assistantMessage);
      chat.updatedAt = new Date().toISOString();
      this.saveChats();
    }

    axiomaAuditChain.registrar("axioma_swarm_parallel", "axioma", {
      swarmId: swarmReport.swarmId,
      nodesCount: outcomes.length,
      durationMs: swarmReport.totalDurationMs,
      inferenceChannel: inferenceChannelUsed,
    });

    return { chat, swarmReport, assistantMessage };
  }

  public async runChatTurn(opts: {
    chatId?: string;
    message: string;
    screen?: Omit<BuddyScreenSnapshot, "updatedAt">;
    agentId?: string;
    preferChannel?: "auto_termux_ws" | "sandbox_only" | "agent_provider" | "autonomous";
  }): Promise<{
    chat: BuddyChatSession;
    userMessage: BuddyChatMessage;
    assistantMessage: BuddyChatMessage;
    pendingApproval?: BuddyPendingApproval;
    frontendCommands: BuddyFrontendCommand[];
  }> {
    const cleanMsg = String(opts.message || "").trim() || "Auditar sistema";
    assertClosedEcosystemRequest(opts.agentId, cleanMsg);

    if (opts.screen) {
      this.updateScreenSnapshot(opts.screen);
    }
    const chat =
      (opts.chatId ? this.chats.find((c) => c.id === opts.chatId) : this.chats[0]) ||
      this.createChat("Sesión Axioma");

    // Si el usuario pide explícitamente orquestación paralela / múltiples agentes, delegar directo al Enjambre AxiomAI
    if (/(?:enjambre|en\s+paralelo|swarm|multi[-\s]?agente|varios\s+agentes)/i.test(cleanMsg)) {
      const swarmRes = await this.orchestrateParallelSwarm({
        chatId: chat.id,
        task: cleanMsg,
        preferChannel: opts.preferChannel,
        postToChat: false,
      });
      const userMessage: BuddyChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: cleanMsg,
        ts: new Date().toISOString(),
      };
      const assistantMessage: BuddyChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: swarmRes.swarmReport.consensus,
        ts: new Date().toISOString(),
        modeUsed: `parallel_swarm:${swarmRes.swarmReport.agentIds.length}`,
        agentId: "axioma-orchestrator",
        inferenceChannel: swarmRes.swarmReport.inferenceChannelUsed,
        swarmReport: swarmRes.swarmReport,
      };
      chat.messages.push(userMessage, assistantMessage);
      chat.updatedAt = new Date().toISOString();
      this.saveChats();
      return {
        chat,
        userMessage,
        assistantMessage,
        frontendCommands: [],
      };
    }

    const userMessage: BuddyChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: cleanMsg,
      ts: new Date().toISOString(),
    };
    chat.messages.push(userMessage);

    const traces: BuddyToolCallTrace[] = [];
    const frontendCommands: BuddyFrontendCommand[] = [];
    let pendingApproval: BuddyPendingApproval | undefined;

    const recordTool = async (name: string, args: Record<string, unknown> = {}) => {
      const t0 = Date.now();
      try {
        const res = await this.executeMcpTool(name, args, { chatId: chat.id });
        if (res.createdApproval) pendingApproval = res.createdApproval;
        if (res.frontendCommand) frontendCommands.push(res.frontendCommand);
        traces.push({
          id: crypto.randomUUID().slice(0, 8),
          name,
          args,
          resultPreview: JSON.stringify(res.data).slice(0, 320),
          ok: res.ok,
          durationMs: Date.now() - t0,
          ts: new Date().toISOString(),
        });
        return res;
      } catch (err: any) {
        traces.push({
          id: crypto.randomUUID().slice(0, 8),
          name,
          args,
          resultPreview: err?.message || "Error",
          ok: false,
          durationMs: Date.now() - t0,
          ts: new Date().toISOString(),
        });
        return { ok: false, data: { error: err?.message || "Error" } };
      }
    };

    const selectedAgentId = opts.agentId || this.config.agent.activeDefaultAgentId || "axioma-orchestrator";
    const agentProfile =
      AXIOMA_NATIVE_AGENTS.find((a) => a.id === selectedAgentId) || AXIOMA_NATIVE_AGENTS[0];

    let replyText = "";
    let modeUsed: string = this.config.agent.mode;
    let inferenceChannel = "mcp_local";

    const activeProv = this.resolveActiveInferenceProvider();
    const lowerMsg = cleanMsg.toLowerCase();

    const detectAndProposeExplicitIntent = async () => {
      if (pendingApproval) return;
      const tapMatch = cleanMsg.match(/(?:haz clic|clic|click|pulsa|toca|presiona)\s+(?:en\s+)?["“]?([^"”\n,]{2,45})["”]?/i);
      const typeMatch = cleanMsg.match(/(?:escribe|ingresa|pon|teclea)\s+["“]([^"”]{1,80})["”]\s+(?:en\s+["“]?([^"”\n]{2,45})["”]?)?/i);

      if (typeMatch?.[1]) {
        const targetLabel = typeMatch[2] || "input";
        await recordTool("gui_intervene", {
          guiAction: "type",
          targetLabel,
          inputText: typeMatch[1],
        });
      } else if (tapMatch?.[1]) {
        await recordTool("gui_intervene", {
          guiAction: "tap",
          targetLabel: tapMatch[1].trim(),
        });
      } else if (/(reinicia|restart).*(zambox|copia|18080|termux.*sandbox)/i.test(lowerMsg)) {
        await recordTool("propose_backend_intervention", {
          actionType: "restart_sandbox_cpp",
          title: "Reiniciar copia Zambox C++ (:18080/ws)",
          summary: "Reiniciar el servidor C++ espejo en la sandbox Linux y el mediador 11434.",
          riskLevel: "medium",
        });
      } else if (/(reinicia|restart).*(daemon|motor|axioma|8089)/i.test(lowerMsg)) {
        await recordTool("propose_backend_intervention", {
          actionType: "restart_axioma_daemon",
          title: "Reiniciar daemon nativo C++ (:8089)",
          summary: "Detener el proceso axioma_qnss --serve para liberar mmap y reiniciar limpio en la siguiente consulta.",
          riskLevel: "medium",
        });
      } else if (/(ancla|anchor|sella|verifica).*(sha|auditoria|cadena)/i.test(lowerMsg)) {
        await recordTool("propose_backend_intervention", {
          actionType: "verify_and_anchor_audit",
          title: "Verificar y anclar cadena SHA-256",
          summary: "Recalcular hashes de axioma_auditoria.jsonl y sellar la cabeza actual en axioma.py.",
          riskLevel: "low",
        });
      } else if (/(selftest|autodiagnostico|diagnostico completo)/i.test(lowerMsg)) {
        await recordTool("propose_backend_intervention", {
          actionType: "run_axioma_selftest",
          title: "Ejecutar Selftest C++ (8/8) + AXIOMA (13/13)",
          summary: "Ejecutar batería de verificación matemática, cuantización Q4 y gobernanza HMAC.",
          riskLevel: "low",
        });
      } else if (/(navega|abre|ir a|cambia.*solapa|mostrar).*?(fss|arquitect|terminal|rig|axioma|buddy|repo|infra)/i.test(lowerMsg)) {
        let targetTab = "buddy_auditor";
        if (/fss|matriz|sensor/i.test(lowerMsg)) targetTab = "fss_matrix";
        else if (/arquitect/i.test(lowerMsg)) targetTab = "architect_infra";
        else if (/rig|minero/i.test(lowerMsg)) targetTab = "rig_cluster";
        else if (/repo|github/i.test(lowerMsg)) targetTab = "repo";
        else if (/infra/i.test(lowerMsg)) targetTab = "infrastructure";
        else if (/terminal/i.test(lowerMsg)) targetTab = "terminal";
        await recordTool("gui_intervene", {
          guiAction: "navigate_tab",
          tab: targetTab,
          targetLabel: targetTab,
        });
      }
    };

    const effectiveMode = this.resolveEffectiveChannel(opts.preferChannel);

    if (effectiveMode === "termux_ws_auto") {
      modeUsed = `termux_ws:${agentProfile.id}`;
      const [health, backendScreen, frontendScreen] = await Promise.all([
        recordTool("audit_system_health"),
        recordTool("read_backend_screen"),
        recordTool("read_frontend_screen"),
      ]);
      await recordTool("inspect_api_metrics");

      if (agentProfile.id === "axioma-sandbox" || /(sandbox|linux|uname|python|node)/i.test(lowerMsg)) {
        await recordTool("sandbox_linux_exec", { action: "system_telemetry" });
      }

      const fileMatch = cleanMsg.match(/(?:lee|revisa|inspecciona|archivo|file)\s+([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]+)/i);
      if (fileMatch?.[1]) {
        await recordTool("inspect_backend_file", { path: fileMatch[1], maxLines: 45 });
      }

      const visibleButtons = (frontendScreen.data?.elements || [])
        .slice(0, 12)
        .map((e: any) => `${e.role}:"${e.label}"`)
        .join(", ");

      const wsPrompt = [
        `[${agentProfile.name} · ${agentProfile.harness}] ${agentProfile.systemPersona}`,
        `Estado Linux: RAM libre ${health.data?.linux?.ramFreeMB ?? "?"}/${health.data?.linux?.ramTotalMB ?? "?"}MB, AXIOMA SHA-256 ${health.data?.auditChain?.ok ? "OK" : "ALERTA"}, Zambox C++ ${backendScreen.data?.sandboxCopy?.running ? "ONLINE" : "STANDBY"}.`,
        `Pantalla Web (${frontendScreen.data?.activeTab || "?"}): controles visibles [${visibleButtons || "sin botones"}].`,
        `Solicitud del usuario: ${cleanMsg}`,
        `Responde en español conciso usando solo telemetría real observada o emite JSON {"tool":"gui_intervene"|"sandbox_linux_exec"|"inspect_backend_file"|"propose_backend_intervention","args":{...}}.`,
      ].join("\n");

      try {
        const wsRes = await buddyTermuxWsHub.inferAuto({
          query: wsPrompt,
          preferSource: opts.preferChannel === "sandbox_only" ? "sandbox_only" : "user_termux_first",
        });
        inferenceChannel = wsRes.source;

        const jsonMatch = wsRes.response.match(/\{[\s\S]*"tool"\s*:\s*"([^"]+)"[\s\S]*\}/);
        if (jsonMatch) {
          try {
            const parsedCmd = JSON.parse(jsonMatch[0]);
            if (parsedCmd?.tool && typeof parsedCmd.tool === "string") {
              await recordTool(parsedCmd.tool, parsedCmd.args || {});
            }
          } catch {
            // ignore malformed JSON tool hint
          }
        }

        await detectAndProposeExplicitIntent();

        const originTag =
          wsRes.source === "user_termux_ws"
            ? `Termux Móvil WS (${wsRes.peerLabel || "ws://127.0.0.1:8080/ws"})`
            : `Zambox C++ WS (${wsRes.peerLabel || "127.0.0.1:18080/ws"})`;

        const approvalNote = pendingApproval
          ? `\n\nPropuesta lista para tu aprobación: "${pendingApproval.title}" (Aprobar / Denegar / Cambiar).`
          : "";

        replyText =
          `[${agentProfile.name} via ${originTag} · modelo ${wsRes.ollama_model} · ${wsRes.processing_time_ms}ms · SNN ${wsRes.spikes} spikes]\n` +
          `${wsRes.response}${approvalNote}`;
      } catch (err: any) {
        replyText = `Canal WebSocket Termux/Zambox no respondió (${err?.message || "fallback"}); ejecutando respaldo autónomo AxiomAI.\n\n`;
        modeUsed = `autonomous_fallback:${agentProfile.id}`;
      }
    } else if (effectiveMode === "third_party_api" && activeProv) {
      modeUsed = `inference_api:${agentProfile.id}:${activeProv.id}`;
      inferenceChannel = `api:${activeProv.apiType}`;
      const [health, backendScreen, screen, metrics] = await Promise.all([
        recordTool("audit_system_health"),
        recordTool("read_backend_screen"),
        recordTool("read_frontend_screen"),
        recordTool("inspect_api_metrics"),
      ]);

      const contextDigest = JSON.stringify({
        agentNode: agentProfile.name,
        harness: agentProfile.harness,
        health: health.data,
        backendScreen: backendScreen.data,
        screen: screen.data,
        metricsSummary: {
          uptimeSec: metrics.data?.uptimeSeconds,
          endpoints: metrics.data?.apiEndpointsTracked,
          recentErrors: metrics.data?.recentErrorsCount,
        },
      });

      const promptWithContext = `${cleanMsg}\n\n[TELEMETRÍA MCP REAL AXIOMAI]:\n${contextDigest.slice(0, 6000)}`;
      try {
        const first = await this.invokeProviderLlm(
          activeProv,
          promptWithContext,
          `${agentProfile.systemPersona}\n\n${this.config.agent.systemPrompt}`,
          true
        );
        if (first.toolCall) {
          const toolRes = await recordTool(first.toolCall.name, first.toolCall.args);
          const second = await this.invokeProviderLlm(
            activeProv,
            `Solicitud original: ${cleanMsg}\nResultado de herramienta ${first.toolCall.name}: ${JSON.stringify(toolRes.data).slice(0, 2200)}\nRedacta tu conclusión breve en español.`,
            `${agentProfile.systemPersona}\n\n${this.config.agent.systemPrompt}`,
            false
          );
          replyText = second.text.trim() || first.text.trim() || `Herramienta ${first.toolCall.name} ejecutada.`;
        } else {
          replyText = first.text.trim();
        }
        await detectAndProposeExplicitIntent();
      } catch (err: any) {
        replyText = `Endpoint de inferencia (${activeProv.name}) no disponible (${err?.message || "error"}); activé respaldo autónomo AxiomAI.\n\n`;
        modeUsed = `autonomous_auditor_fallback:${agentProfile.id}`;
      }
    } else if (effectiveMode === "axioma_native_optional") {
      modeUsed = `axioma_native:${agentProfile.id}`;
      inferenceChannel = "axioma_cpp_8089";
      const health = await recordTool("audit_system_health");
      await recordTool("read_backend_screen");
      const activeModel = health.data?.axiomaNative?.activeModelId;
      try {
        const inf = await axiomaNativeRunner.infer({
          modelId: activeModel || undefined,
          prompt: `Resume en 2 frases el estado auditado (${agentProfile.name}): RAM libre ${health.data?.linux?.ramFreeMB}MB, cadena SHA-256 ${health.data?.auditChain?.ok ? "íntegra" : "rota"}, consulta: ${cleanMsg}`,
          maxTokens: 64,
          temp: 0.35,
        });
        await detectAndProposeExplicitIntent();
        replyText = `${inf.text}\n\n(Diagnóstico Linux: RAM libre ${health.data?.linux?.ramFreeMB} MB · SHA-256 ${health.data?.auditChain?.ok ? "OK" : "ALERTA"} · Modelo ${activeModel || "n/d"})`;
      } catch (err: any) {
        replyText = `Motor nativo ocupado (${err?.message || "fallback"}). Estado Linux: RAM libre ${health.data?.linux?.ramFreeMB} MB.`;
      }
    }

    if (!replyText || modeUsed.includes("fallback")) {
      modeUsed = modeUsed.includes("fallback") ? modeUsed : `autonomous_auditor:${agentProfile.id}`;
      inferenceChannel = "mcp_deterministic";

      const [health, backendScreen, metrics, screen, sandbox] = await Promise.all([
        recordTool("audit_system_health"),
        recordTool("read_backend_screen"),
        recordTool("inspect_api_metrics"),
        recordTool("read_frontend_screen"),
        recordTool("sandbox_linux_exec", { action: "system_telemetry" }),
      ]);

      const h = health.data || {};
      const b = backendScreen.data || {};
      const m = metrics.data || {};
      const s = screen.data || {};
      const tel = sandbox.data?.telemetry || {};

      const fileMatch = cleanMsg.match(/(?:lee|revisa|inspecciona|archivo|file)\s+([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]+)/i);
      if (fileMatch?.[1]) {
        await recordTool("inspect_backend_file", { path: fileMatch[1], maxLines: 45 });
      }

      await detectAndProposeExplicitIntent();

      const ramLine = `Linux RAM libre: ${h.linux?.ramFreeMB ?? "?"}/${h.linux?.ramTotalMB ?? "?"} MB (Node RSS ${h.linux?.nodeRssMB ?? "?"} MB, load ${Number(h.linux?.loadAvg1m ?? 0).toFixed(2)})`;
      const termuxLine = `Puente Termux WS: ${b.userTermuxDevice?.online ? "ONLINE" : "espera"} · Copia Zambox C++ :18080: ${b.sandboxCopy?.running ? "ONLINE" : "listo"}`;
      const fssLine = `Motor AXIOMA-QNSS: ${h.axiomaNative?.binaryCompiled ? "compilado" : "pendiente"} · modelo activo ${h.axiomaNative?.activeModelId || "ninguno"} (${h.axiomaNative?.readyModels?.length || 0} listos)`;
      const auditLine = `Auditoría SHA-256: ${h.auditChain?.ok ? "ÍNTEGRA" : "REVISAR"} (${h.auditChain?.n ?? 0} eventos) · pendientes AXIOMA: ${h.governance?.pendingCount ?? 0}`;
      const sandboxLine = `Sandbox Linux confinado: ${tel.uname || "Linux"} · ${tel.pythonVersion || "python3"} · ${tel.sandboxFilesCount ?? 0} archivos en workspace`;
      const apiLine = `Rutas monitoreadas: ${m.apiEndpointsTracked ?? 0} · errores recientes: ${m.recentErrorsCount ?? 0} · pantalla web: "${s.activeTab || "?"}" (${s.elements?.length || 0} controles)`;

      const summaryParts = [
        `[${agentProfile.name}] Diagnóstico AxiomAI completado (${traces.length} herramientas MCP ejecutadas):`,
        `• ${ramLine}`,
        `• ${termuxLine}`,
        `• ${fssLine}`,
        `• ${auditLine}`,
        `• ${sandboxLine}`,
        `• ${apiLine}`,
      ];
      if (pendingApproval) {
        summaryParts.push(
          `\nPropuesta en espera de tu aprobación: "${pendingApproval.title}" (usa Aprobar, Denegar o Cambiar en la tarjeta).`
        );
      }
      replyText = replyText + summaryParts.join("\n");
    }

    const assistantMessage: BuddyChatMessage = {
      id: crypto.randomUUID(),
      role: "assistant",
      content: replyText,
      ts: new Date().toISOString(),
      modeUsed,
      agentId: agentProfile.id,
      inferenceChannel,
      toolCalls: traces,
      approvalId: pendingApproval?.id,
      frontendCommands: frontendCommands.length > 0 ? frontendCommands : undefined,
    };

    chat.messages.push(assistantMessage);
    chat.updatedAt = new Date().toISOString();
    this.saveChats();

    axiomaAuditChain.registrar("axioma_asistente_turno", "axioma", {
      node: agentProfile.id,
      modeUsed,
      toolsCount: traces.length,
      hasApproval: pendingApproval ? 1 : 0,
    });

    return {
      chat,
      userMessage,
      assistantMessage,
      pendingApproval,
      frontendCommands,
    };
  }

  public async handleMcpJsonRpc(body: any): Promise<{ status: number; payload: any }> {
    const id = body?.id ?? null;
    const method = String(body?.method || "");
    const params = (body?.params && typeof body.params === "object" ? body.params : {}) as Record<string, unknown>;

    if (method === "initialize") {
      return {
        status: 200,
        payload: {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: "2025-06-18",
            serverInfo: { name: "axioma-asistente-generalista-mcp", version: "2.0.0" },
            capabilities: { tools: {} },
            instructions:
              "Axioma Asistente Generalista Encarnado MCP (Ecosistema cerrado AxiomAI): audit_system_health, inspect_api_metrics, read_frontend_screen, read_backend_screen, inspect_backend_file, sandbox_linux_exec, run_parallel_swarm, api_terminal_request, propose_backend_intervention.",
          },
        },
      };
    }

    if (method === "tools/list") {
      return {
        status: 200,
        payload: {
          jsonrpc: "2.0",
          id,
          result: {
            tools: this.listMcpTools().map((t) => ({
              name: t.name,
              description: t.description,
              inputSchema: t.inputSchema,
            })),
          },
        },
      };
    }

    if (method === "tools/call") {
      const toolName = String(params.name || "");
      const toolArgs = (params.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Record<string, unknown>;
      const res = await this.executeMcpTool(toolName, toolArgs, { chatId: "buddy-main" });
      return {
        status: 200,
        payload: {
          jsonrpc: "2.0",
          id,
          result: {
            isError: !res.ok,
            content: [{ type: "text", text: JSON.stringify(res.data, null, 2) }],
          },
        },
      };
    }

    return {
      status: 400,
      payload: {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Método MCP no soportado: ${method}` },
      },
    };
  }
}

export const buddySystemAuditor = new BuddySystemAuditor();
