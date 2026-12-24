import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  Layers,
  Maximize2,
  Minimize2,
  MousePointerClick,
  Send,
  ShieldAlert,
  Terminal,
  Volume2,
  VolumeX,
  Wifi,
  Wrench,
  X,
} from "lucide-react";
import { clientEdgeEngine } from "../engine/clientEdgeEngine";
import { ownerFetch } from "../utils/ownerSessionBridge";
import { AxiomaCoreEmblem, BuddyFaceMood, resolveBuddyPalette } from "./BuddyMascotFace";

interface BuddyFloatingBubbleProps {
  activeTab: string;
  onNavigateTab: (tab: string) => void;
  externalRefreshKey?: number;
  onStateSynced?: () => void;
}

interface BuddyScreenElement {
  nodeId: string;
  role: string;
  label: string;
  selector: string;
  valuePreview?: string;
  bounds?: { x: number; y: number; w: number; h: number };
}

interface BuddyStateResponse {
  success: boolean;
  config: {
    theme: { mode: "system" | "light" | "dark"; surface: string; accent: string };
    bubble: {
      enabled: boolean;
      autoSpeak: boolean;
      showThinkingRing: boolean;
      keepCompact: boolean;
      allowFrontendIntervention: boolean;
    };
    agent: { mode: string; activeProviderId: string | null; activeDefaultAgentId?: string | null };
  };
  defaultAgents?: Array<{
    id: string;
    name: string;
    roleTag?: string;
    harness?: string;
  }>;
  termuxBridge?: {
    userTermuxOnline: boolean;
    activeTermuxSource: string | null;
    sandboxCopy?: { running: boolean; wsConnected: boolean };
  };
  chats: Array<{
    id: string;
    title: string;
    messages: Array<{
      id: string;
      role: "user" | "assistant" | "system";
      content: string;
      ts: string;
      modeUsed?: string;
      agentId?: string;
      toolCalls?: Array<{ id: string; name: string; ok: boolean; durationMs: number; resultPreview: string }>;
      swarmReport?: {
        swarmId: string;
        totalDurationMs: number;
        inferenceChannelUsed: string;
        outcomes: Array<{ agentId: string; roleTag: string; ok: boolean; durationMs: number }>;
      };
      frontendCommands?: Array<{ id: string; type: string; target: string; label?: string; textInput?: string }>;
    }>;
  }>;
  approvals: Array<{
    id: string;
    title: string;
    summary: string;
    actionType: string;
    riskLevel: "low" | "medium" | "high";
    status: string;
  }>;
  pendingCount: number;
}

interface VisualHighlightState {
  rect: { x: number; y: number; w: number; h: number };
  label: string;
  action: string;
}

function buildBestSelector(el: Element, idx: number): string {
  const id = el.getAttribute("id");
  if (id && /^[a-zA-Z0-9_-]+$/.test(id)) return `#${id}`;
  const aria = el.getAttribute("aria-label");
  if (aria) return `[aria-label="${aria.replace(/"/g, '\\"')}"]`;
  const tag = el.tagName.toLowerCase();
  const placeholder = el.getAttribute("placeholder");
  if (placeholder) return `${tag}[placeholder="${placeholder.replace(/"/g, '\\"')}"]`;
  return `${tag}:nth-of-type(${idx + 1})`;
}

function captureFrontendScreenSnapshot(activeTab: string) {
  const headings: string[] = [];
  const elements: BuddyScreenElement[] = [];

  if (typeof document !== "undefined") {
    const hEls = document.querySelectorAll("main h1, main h2, main h3, h1, h2");
    hEls.forEach((el) => {
      if (el.closest('[data-buddy-overlay="true"]')) return;
      const txt = (el.textContent || "").trim();
      if (txt && headings.length < 10 && !headings.includes(txt.slice(0, 80))) {
        headings.push(txt.slice(0, 80));
      }
    });

    const interactive = document.querySelectorAll(
      'button, a, input, select, textarea, [role="button"], [role="tab"]'
    );
    let idx = 0;
    interactive.forEach((el) => {
      if (elements.length >= 35) return;
      if (el.closest('[data-buddy-overlay="true"]')) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 4 || rect.height <= 4) return;
      const roleAttr = el.getAttribute("role") || el.tagName.toLowerCase();
      const rawLabel =
        el.getAttribute("aria-label") ||
        el.getAttribute("title") ||
        el.getAttribute("placeholder") ||
        (el.textContent || "").trim() ||
        roleAttr;
      const label = rawLabel.replace(/\s+/g, " ").trim().slice(0, 64);
      if (!label) return;
      let valuePreview: string | undefined;
      if (el instanceof HTMLInputElement && el.type !== "password") {
        valuePreview = el.value ? el.value.slice(0, 40) : undefined;
      } else if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
        valuePreview = el.value ? el.value.slice(0, 40) : undefined;
      }
      elements.push({
        nodeId: `ui_${idx}`,
        role: roleAttr,
        label,
        selector: buildBestSelector(el, idx),
        valuePreview,
        bounds: {
          x: Math.round(rect.left),
          y: Math.round(rect.top),
          w: Math.round(rect.width),
          h: Math.round(rect.height),
        },
      });
      idx++;
    });
  }

  return {
    activeTab,
    urlPath: typeof window !== "undefined" ? window.location.pathname : "/",
    viewport: {
      width: typeof window !== "undefined" ? window.innerWidth : 1280,
      height: typeof window !== "undefined" ? window.innerHeight : 720,
    },
    visibleHeadings: headings,
    elements,
    recentErrors: [],
    themeHint: "axioma-obsidian-overlay",
  };
}

function findDomElementByTarget(target: string, preferInput = false): HTMLElement | null {
  if (typeof document === "undefined" || !target) return null;
  try {
    const direct = document.querySelector(target);
    if (direct instanceof HTMLElement && !direct.closest('[data-buddy-overlay="true"]')) {
      return direct;
    }
  } catch {
    // target wasn't a valid CSS selector — fall back to label search
  }

  const needle = target.toLowerCase().trim();
  const selector = preferInput
    ? 'input:not([type="hidden"]):not([type="password"]), textarea, select'
    : 'button, a, input, select, textarea, [role="button"], [role="tab"]';
  const candidates = Array.from(document.querySelectorAll(selector)).filter(
    (el): el is HTMLElement =>
      el instanceof HTMLElement &&
      !el.closest('[data-buddy-overlay="true"]') &&
      el.getBoundingClientRect().width > 4
  );

  for (const el of candidates) {
    const haystack = [
      el.getAttribute("aria-label"),
      el.getAttribute("placeholder"),
      el.getAttribute("title"),
      el.textContent,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (haystack.includes(needle)) {
      return el;
    }
  }
  return candidates[0] || null;
}

function setReactInputValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, val: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) {
    setter.call(el, val);
  } else {
    el.value = val;
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

const FALLBACK_AXIOMA_NODES = [
  { id: "axioma-orchestrator", name: "Axioma Orquestador Encarnado" },
  { id: "axioma-architect", name: "Axioma Arquitecto Causal" },
  { id: "axioma-auditor", name: "Axioma Auditor Linux & SHA-256" },
  { id: "axioma-sandbox", name: "Axioma Operador Sandbox Linux" },
  { id: "axioma-operator", name: "Axioma Operador Encarnado GUI" },
  { id: "axioma-synthesizer", name: "Axioma Sintetizador QNSS/FSS" },
];

export const BuddyFloatingBubble: React.FC<BuddyFloatingBubbleProps> = ({
  activeTab,
  onNavigateTab,
  externalRefreshKey = 0,
  onStateSynced,
}) => {
  const [state, setState] = useState<BuddyStateResponse | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState("");
  const [selectedAgentId, setSelectedAgentId] = useState<string>("axioma-orchestrator");
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [localTermuxOnline, setLocalTermuxOnline] = useState<boolean>(() =>
    clientEdgeEngine.getWsBridge().isConnected()
  );
  const [visualHighlight, setVisualHighlight] = useState<VisualHighlightState | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === "undefined") return { x: 24, y: 520 };
    return { x: Math.max(16, window.innerWidth - 88), y: Math.max(96, window.innerHeight - 176) };
  });
  const [changeOpenId, setChangeOpenId] = useState<string | null>(null);
  const [changeText, setChangeText] = useState("");
  const [openToolTraceIds, setOpenToolTraceIds] = useState<Record<string, boolean>>({});
  const dragMeta = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const bubbleCfgRef = useRef<BuddyStateResponse["config"]["bubble"] | undefined>(undefined);

  const fetchState = useCallback(async () => {
    try {
      const res = await ownerFetch("/api/buddy/state");
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success) {
        setState(data);
        const remoteId = data.config?.agent?.activeDefaultAgentId;
        if (remoteId && String(remoteId).startsWith("axioma-")) {
          setSelectedAgentId(remoteId);
        }
      }
    } catch {
      // silent retry on next poll
    }
  }, []);

  useEffect(() => {
    void fetchState();
    const timer = setInterval(() => void fetchState(), 12_000);
    return () => clearInterval(timer);
  }, [externalRefreshKey, fetchState]);

  const theme = state?.config?.theme || { mode: "dark", surface: "axioma_obsidian", accent: "#06B6D4" };
  const palette = resolveBuddyPalette(theme.mode, theme.surface, theme.accent);
  const bubbleCfg = state?.config?.bubble;
  bubbleCfgRef.current = bubbleCfg;

  const showHighlightOnElement = useCallback((el: HTMLElement | null, action: string, label: string) => {
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    const rect = el.getBoundingClientRect();
    setVisualHighlight({
      rect: { x: rect.left, y: rect.top, w: Math.max(24, rect.width), h: Math.max(24, rect.height) },
      label: label.slice(0, 48),
      action,
    });
    setTimeout(() => setVisualHighlight(null), 1900);
  }, []);

  const applyFrontendCommands = useCallback(
    (
      cmds?: Array<{
        type: string;
        target: string;
        label?: string;
        textInput?: string;
      }>
    ) => {
      if (!cmds || !Array.isArray(cmds) || bubbleCfgRef.current?.allowFrontendIntervention === false) return;
      for (const cmd of cmds) {
        if (cmd.type === "navigate_tab" && cmd.target) {
          onNavigateTab(cmd.target);
        } else if (cmd.type === "tap_element" || cmd.type === "highlight_selector") {
          const el = findDomElementByTarget(cmd.target, false);
          if (el) {
            showHighlightOnElement(el, cmd.type === "tap_element" ? "TOCANDO" : "ENFOCANDO", cmd.label || cmd.target);
            if (cmd.type === "tap_element") {
              setTimeout(() => el.click(), 220);
            }
          }
        } else if (cmd.type === "type_element") {
          const el = findDomElementByTarget(cmd.target, true);
          if (
            el &&
            (el instanceof HTMLInputElement ||
              el instanceof HTMLTextAreaElement ||
              el instanceof HTMLSelectElement)
          ) {
            showHighlightOnElement(el, "ESCRIBIENDO", cmd.label || cmd.target);
            el.focus();
            setReactInputValue(el, cmd.textInput ?? "");
          }
        } else if (cmd.type === "scroll_element") {
          const el = findDomElementByTarget(cmd.target, false);
          if (el) {
            showHighlightOnElement(el, "SCROLL", cmd.label || cmd.target);
          } else if (typeof window !== "undefined") {
            window.scrollBy({ top: 360, behavior: "smooth" });
          }
        }
      }
    },
    [onNavigateTab, showHighlightOnElement]
  );

  // Automatic WebSocket relay between local Termux C++ WS (ws://127.0.0.1:8080/ws) & Cloud /ws/buddy-termux
  useEffect(() => {
    let cloudWs: WebSocket | null = null;
    let closedByEffect = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const pushLocalStatus = async (ws: WebSocket | null) => {
      const telemetry = clientEdgeEngine.getWsBridge().getTelemetry();
      setLocalTermuxOnline(telemetry.connected);
      if (!ws || ws.readyState !== WebSocket.OPEN) return;

      let ollamaModels: string[] = [];
      if (telemetry.connected) {
        try {
          const tagsResp = await clientEdgeEngine.getWsBridge().sendRequest<any>("ollama_tags", {}, 3000);
          if (Array.isArray(tagsResp?.data?.models)) {
            ollamaModels = tagsResp.data.models.map((m: any) => String(m?.name || "")).filter(Boolean);
          }
        } catch {
          // optional probe
        }
      }

      ws.send(
        JSON.stringify({
          type: "termux_bridge_status",
          connected: telemetry.connected,
          wsUrl: telemetry.url,
          deviceLabel: "Navegador <-> Termux 8080",
          ollamaModels,
          vitals: telemetry.vitals,
        })
      );
    };

    const connectCloudRelay = () => {
      if (closedByEffect || typeof window === "undefined") return;
      if (cloudWs && (cloudWs.readyState === WebSocket.OPEN || cloudWs.readyState === WebSocket.CONNECTING)) {
        return;
      }

      const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const url = `${wsProto}//${window.location.host}/ws/buddy-termux`;
      try {
        cloudWs = new WebSocket(url);
      } catch {
        return;
      }

      cloudWs.onopen = () => {
        void pushLocalStatus(cloudWs);
      };

      cloudWs.onmessage = async (ev) => {
        try {
          const msg = JSON.parse(typeof ev.data === "string" ? ev.data : String(ev.data));
          if (msg.type === "infer_request" && msg.requestId) {
            if (!clientEdgeEngine.getWsBridge().isConnected()) {
              cloudWs?.send(
                JSON.stringify({
                  type: "infer_result",
                  requestId: msg.requestId,
                  ok: false,
                  error: "Termux WebSocket local desconectado.",
                })
              );
              return;
            }
            try {
              const res = await clientEdgeEngine.getWsBridge().sendRequest<any>(
                "think",
                { query: msg.query, model: msg.model || "qwen2.5:1.5b" },
                45_000
              );
              cloudWs?.send(
                JSON.stringify({
                  type: "infer_result",
                  requestId: msg.requestId,
                  ok: true,
                  payload: res,
                })
              );
            } catch (err: any) {
              cloudWs?.send(
                JSON.stringify({
                  type: "infer_result",
                  requestId: msg.requestId,
                  ok: false,
                  error: err?.message || "Error de inferencia en Termux C++",
                })
              );
            }
          } else if (msg.type === "frontend_command" && msg.command) {
            applyFrontendCommands([msg.command]);
          } else if (msg.type === "termux_hub_state") {
            setState((prev) => (prev ? { ...prev, termuxBridge: msg.status } : prev));
          }
        } catch {
          // ignore malformed WS messages
        }
      };

      cloudWs.onclose = () => {
        cloudWs = null;
        if (!closedByEffect) {
          reconnectTimer = setTimeout(connectCloudRelay, 4500);
        }
      };
    };

    connectCloudRelay();
    const unsubCpp = clientEdgeEngine.getWsBridge().subscribe((evt) => {
      if (evt.type === "status_change" || evt.type === "connected") {
        void pushLocalStatus(cloudWs);
      }
    });

    return () => {
      closedByEffect = true;
      unsubCpp();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      try {
        cloudWs?.close();
      } catch {
        // ignore
      }
    };
  }, [applyFrontendCommands]);

  // Report frontend Accessibility-like screen snapshot so read_frontend_screen sees active tab & interactive DOM nodes
  useEffect(() => {
    const timer = setTimeout(() => {
      void ownerFetch("/api/buddy/screen-context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(captureFrontendScreenSnapshot(activeTab)),
      }).catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [activeTab, expanded]);

  useEffect(() => {
    if (expanded && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [expanded, state?.chats?.[0]?.messages?.length]);

  if (bubbleCfg && bubbleCfg.enabled === false) {
    return null;
  }

  const activeChat = state?.chats?.[0];
  const pendingApproval = state?.approvals?.find((a) => a.status === "pending");
  const pendingCount = state?.pendingCount || 0;

  let mood: BuddyFaceMood = "idle";
  if (dragging) mood = "fired";
  else if (sending) mood = "thinking";
  else if (pendingCount > 0) mood = "paused";

  const speakText = (txt: string) => {
    if (!bubbleCfg?.autoSpeak || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(txt.slice(0, 240));
      u.lang = "es-ES";
      window.speechSynthesis.speak(u);
    } catch {
      // ignore speech errors
    }
  };

  const handleSend = async (customText?: string) => {
    const text = (customText ?? input).trim();
    if (!text || sending) return;
    if (!customText) setInput("");
    setSending(true);
    try {
      const res = await ownerFetch("/api/buddy/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: activeChat?.id,
          message: text,
          agentId: selectedAgentId,
          screen: captureFrontendScreenSnapshot(activeTab),
        }),
      });
      const data = await res.json();
      if (data?.success) {
        await fetchState();
        onStateSynced?.();
        if (data.assistantMessage?.content) {
          speakText(data.assistantMessage.content);
        }
        applyFrontendCommands(data.frontendCommands);
      }
    } finally {
      setSending(false);
    }
  };

  const handleQuickSwarm = async () => {
    if (sending) return;
    setSending(true);
    try {
      const res = await ownerFetch("/api/buddy/swarm/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatId: activeChat?.id,
          task: "Auditoría paralela rápida de Linux, sandbox interno, SHA-256 y UI activa",
          agentIds: ["axioma-architect", "axioma-auditor", "axioma-sandbox", "axioma-operator"],
          screen: captureFrontendScreenSnapshot(activeTab),
        }),
      });
      const data = await res.json();
      if (data?.success) {
        await fetchState();
        onStateSynced?.();
      }
    } finally {
      setSending(false);
    }
  };

  const handleDecideApproval = async (approvalId: string, approved: boolean, note?: string) => {
    setSending(true);
    try {
      const res = await ownerFetch(`/api/buddy/approval/${encodeURIComponent(approvalId)}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved, changeNote: note }),
      });
      const data = await res.json();
      if (data?.success) {
        setChangeOpenId(null);
        setChangeText("");
        await fetchState();
        onStateSynced?.();
        if (data.frontendCommand) {
          applyFrontendCommands([data.frontendCommand]);
        }
      }
    } finally {
      setSending(false);
    }
  };

  const toggleVoice = async () => {
    if (!state?.config) return;
    await ownerFetch("/api/buddy/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bubble: { ...state.config.bubble, autoSpeak: !state.config.bubble.autoSpeak },
      }),
    });
    await fetchState();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragMeta.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragMeta.current) return;
    const dx = e.clientX - dragMeta.current.startX;
    const dy = e.clientY - dragMeta.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      dragMeta.current.moved = true;
      setDragging(true);
    }
    const maxW = typeof window !== "undefined" ? window.innerWidth - 68 : 1200;
    const maxH = typeof window !== "undefined" ? window.innerHeight - 68 : 700;
    setPos({
      x: Math.max(12, Math.min(maxW, dragMeta.current.origX + dx)),
      y: Math.max(72, Math.min(maxH, dragMeta.current.origY + dy)),
    });
  };

  const onPointerUp = () => {
    const wasMoved = dragMeta.current?.moved;
    dragMeta.current = null;
    setDragging(false);
    if (!wasMoved) {
      setExpanded((prev) => !prev);
    }
  };

  const wsModeBadge =
    localTermuxOnline || state?.termuxBridge?.userTermuxOnline
      ? "Termux WS :8080"
      : state?.termuxBridge?.sandboxCopy?.running
        ? "Zambox C++ :18080"
        : state?.config?.agent?.mode === "third_party_api"
          ? "Motor HTTP Elegido"
          : "Núcleo AxiomAI";

  return (
    <>
      {/* Visual tap/type highlight overlay */}
      {visualHighlight && (
        <div
          data-buddy-overlay="true"
          style={{
            left: visualHighlight.rect.x - 4,
            top: visualHighlight.rect.y - 4,
            width: visualHighlight.rect.w + 8,
            height: visualHighlight.rect.h + 8,
            borderColor: palette.accent,
            boxShadow: `0 0 0 4px ${palette.accentSoft}`,
          }}
          className="fixed z-[60] pointer-events-none rounded-lg border-2 transition-all duration-200"
        >
          <div
            style={{ backgroundColor: palette.accent, color: palette.onAccent }}
            className="absolute -top-6 left-0 px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap shadow"
          >
            <MousePointerClick className="w-3 h-3" />
            <span>
              Axioma {visualHighlight.action}: {visualHighlight.label}
            </span>
          </div>
        </div>
      )}

      {/* Collapsed Floating Axioma Neural Core Orb */}
      {!expanded && (
        <div
          data-buddy-overlay="true"
          style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }}
          className="fixed top-0 left-0 z-50 select-none touch-none"
        >
          <button
            type="button"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            aria-label="Abrir Axioma Asistente Generalista Encarnado"
            title="Axioma Asistente Generalista (clic para abrir, arrastra para mover)"
            style={{
              backgroundColor: palette.card,
              borderColor: sending || pendingCount > 0 ? palette.accent : palette.outline,
              boxShadow: `0 14px 36px rgba(2, 6, 23, 0.72)${
                bubbleCfg?.showThinkingRing !== false && (sending || pendingCount > 0)
                  ? `, 0 0 0 3px ${palette.accentSoft}`
                  : ""
              }`,
            }}
            className="relative w-[62px] h-[62px] rounded-full border-2 flex items-center justify-center cursor-grab active:cursor-grabbing transition-transform hover:scale-105"
          >
            <AxiomaCoreEmblem mood={mood} size={50} accent={palette.accent} />
            {pendingCount > 0 && (
              <span
                style={{ backgroundColor: palette.accent, color: palette.onAccent }}
                className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums shadow"
              >
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Expanded Floating Mini Panel */}
      {expanded && (
        <aside
          data-buddy-overlay="true"
          aria-label="Panel flotante Axioma Asistente"
          style={{
            backgroundColor: palette.bg,
            color: palette.text,
            borderColor: palette.outline,
          }}
          className="fixed bottom-5 right-5 z-50 w-[min(94vw,430px)] max-h-[82vh] rounded-2xl border shadow-[0_24px_64px_rgba(2,6,23,0.82)] flex flex-col overflow-hidden"
        >
          {/* Orb Panel Top Bar */}
          <div
            style={{ backgroundColor: palette.card, borderColor: palette.line }}
            className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                style={{ backgroundColor: palette.card2, borderColor: palette.line }}
                className="w-9 h-9 rounded-full border flex items-center justify-center shrink-0"
              >
                <AxiomaCoreEmblem mood={mood} size={32} accent={palette.accent} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate flex items-center gap-1.5">
                  <span>Axioma Asistente</span>
                  <Wifi
                    style={{
                      color:
                        localTermuxOnline || state?.termuxBridge?.userTermuxOnline
                          ? palette.ok
                          : state?.termuxBridge?.sandboxCopy?.running
                            ? palette.accent
                            : palette.muted,
                    }}
                    className="w-3.5 h-3.5 shrink-0"
                  />
                </div>
                <div style={{ color: palette.muted }} className="text-[11px] truncate">
                  {wsModeBadge} · Kernel Cerrado · {activeTab}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={toggleVoice}
                title={bubbleCfg?.autoSpeak ? "Silenciar voz" : "Leer respuestas en voz alta"}
                style={{ color: bubbleCfg?.autoSpeak ? palette.accent : palette.muted }}
                className="p-1.5 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
              >
                {bubbleCfg?.autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigateTab("buddy_auditor");
                  setExpanded(false);
                }}
                title="Abrir Consola Completa de Axioma Asistente"
                style={{ color: palette.muted }}
                className="p-1.5 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                title="Minimizar orbe"
                style={{ color: palette.muted }}
                className="p-1.5 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* AxiomAI Node Selector & Quick Swarm Actions */}
          <div
            style={{ backgroundColor: palette.card, borderColor: palette.line }}
            className="px-3 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto"
          >
            <select
              aria-label="Nodo AxiomAI activo"
              value={selectedAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              style={{
                backgroundColor: palette.card2,
                color: palette.text,
                borderColor: palette.outline,
              }}
              className="px-2 py-1 rounded-md border text-[11px] font-medium outline-none shrink-0"
            >
              {(state?.defaultAgents || FALLBACK_AXIOMA_NODES).map((ag) => (
                <option key={ag.id} value={ag.id}>
                  {ag.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleQuickSwarm()}
              disabled={sending}
              style={{ backgroundColor: palette.accentSoft, color: palette.accent }}
              className="px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer flex items-center gap-1"
            >
              <Layers className="w-3 h-3" />
              Enjambre
            </button>
            <button
              type="button"
              onClick={() => void handleSend("Audita pantalla de backend, sandbox Linux y GUI")}
              disabled={sending}
              style={{ backgroundColor: palette.card2, color: palette.text2 }}
              className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer"
            >
              Ver pantalla
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigateTab("buddy_auditor");
                setExpanded(false);
              }}
              style={{ backgroundColor: palette.card2, color: palette.text2 }}
              className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 hover:opacity-90 cursor-pointer flex items-center gap-1"
            >
              <Terminal className="w-3 h-3" />
              Consola
            </button>
          </div>

          {/* Messages Stream */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-[210px] max-h-[42vh]">
            {(activeChat?.messages || []).slice(-16).map((m) => {
              const isUser = m.role === "user";
              const traceOpen = Boolean(openToolTraceIds[m.id]);
              return (
                <div key={m.id} className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}>
                  <div
                    style={{
                      backgroundColor: isUser ? palette.accent : palette.card,
                      color: isUser ? palette.onAccent : palette.text,
                      borderColor: isUser ? "transparent" : palette.line,
                    }}
                    className={`max-w-[92%] rounded-xl px-3 py-2 text-[13px] leading-relaxed whitespace-pre-wrap ${
                      isUser ? "" : "border"
                    }`}
                  >
                    {m.content}
                  </div>
                  {m.swarmReport && (
                    <div
                      style={{ backgroundColor: palette.card2, borderColor: palette.line, color: palette.text2 }}
                      className="mt-1 max-w-[92%] rounded-lg border px-2.5 py-1.5 text-[11px] font-mono flex flex-wrap gap-1.5 tabular-nums"
                    >
                      {m.swarmReport.outcomes.map((o) => (
                        <span key={o.agentId} style={{ color: o.ok ? palette.ok : palette.err }}>
                          [{o.roleTag}] {o.durationMs}ms
                        </span>
                      ))}
                    </div>
                  )}
                  {Array.isArray(m.toolCalls) && m.toolCalls.length > 0 && (
                    <div className="mt-1 max-w-[90%]">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenToolTraceIds((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                        }
                        style={{ color: palette.muted }}
                        className="flex items-center gap-1 text-[11px] font-mono hover:underline cursor-pointer"
                      >
                        {traceOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        <Wrench className="w-3 h-3" />
                        <span className="tabular-nums">{m.toolCalls.length} llamadas MCP</span>
                      </button>
                      {traceOpen && (
                        <div
                          style={{ backgroundColor: palette.card2, borderColor: palette.line, color: palette.text2 }}
                          className="mt-1 rounded-lg border p-2 space-y-1.5 text-[11px] font-mono"
                        >
                          {m.toolCalls.map((tc) => (
                            <div key={tc.id} className="flex items-start justify-between gap-2">
                              <span className="truncate font-semibold">{tc.name}</span>
                              <span style={{ color: tc.ok ? palette.ok : palette.err }} className="tabular-nums shrink-0">
                                {tc.ok ? "OK" : "ERR"} · {tc.durationMs}ms
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {sending && (
              <div style={{ color: palette.muted }} className="text-xs font-mono">
                Ejecutando nodo {selectedAgentId} (kernel cerrado AxiomAI)...
              </div>
            )}
          </div>

          {/* Human-in-the-loop Approval Card */}
          {pendingApproval && (
            <div
              style={{ backgroundColor: palette.card2, borderColor: palette.accent }}
              className="mx-3 mb-2.5 rounded-xl border p-3 space-y-2"
            >
              <div className="flex items-start gap-2">
                <ShieldAlert style={{ color: palette.accent }} className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold">{pendingApproval.title}</div>
                  <div style={{ color: palette.text2 }} className="text-[11px] leading-snug mt-0.5">
                    {pendingApproval.summary}
                  </div>
                </div>
              </div>

              {changeOpenId === pendingApproval.id ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={changeText}
                    onChange={(e) => setChangeText(e.target.value)}
                    placeholder="Indica qué cambiar..."
                    style={{
                      backgroundColor: palette.bg,
                      color: palette.text,
                      borderColor: palette.outline,
                    }}
                    className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleDecideApproval(pendingApproval.id, false, changeText)}
                    style={{ backgroundColor: palette.accent, color: palette.onAccent }}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer"
                  >
                    Enviar
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleDecideApproval(pendingApproval.id, true)}
                    style={{ backgroundColor: palette.ok, color: "#020617" }}
                    className="flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Aprobar
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleDecideApproval(pendingApproval.id, false)}
                    style={{ backgroundColor: palette.card, color: palette.err, borderColor: palette.line }}
                    className="py-1.5 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Denegar
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => setChangeOpenId(pendingApproval.id)}
                    style={{ backgroundColor: palette.card, color: palette.text2, borderColor: palette.line }}
                    className="py-1.5 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Cambiar
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            style={{ backgroundColor: palette.card, borderColor: palette.line }}
            className="p-2.5 border-t flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ordena a ${selectedAgentId} (enjambre, sandbox, GUI)...`}
              style={{
                backgroundColor: palette.bg,
                color: palette.text,
                borderColor: palette.outline,
              }}
              className="flex-1 text-xs px-3 py-2 rounded-xl border outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              style={{ backgroundColor: palette.accent, color: palette.onAccent }}
              className="p-2 rounded-xl disabled:opacity-45 transition-opacity cursor-pointer shrink-0"
              aria-label="Enviar orden a Axioma Asistente"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </aside>
      )}
    </>
  );
};
