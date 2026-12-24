// engine/virtualHandAgent.ts
// Motor Autónomo de Mano Virtual / Cursor Cybernético AGI

export interface HandPosition {
  x: number;
  y: number;
  visible: boolean;
  targetLabel: string;
  isClicking: boolean;
  pulseRadius: number;
}

export interface HandActionLog {
  id: string;
  timestamp: string;
  type: "move" | "click" | "type" | "intervene";
  target: string;
  x: number;
  y: number;
  details: string;
  status: "pending" | "active" | "success" | "failed";
}

type HandListener = (pos: HandPosition, logs: HandActionLog[], isIntervening: boolean) => void;

class VirtualHandAgentEngine {
  private position: HandPosition = {
    x: typeof window !== "undefined" ? window.innerWidth / 2 : 400,
    y: typeof window !== "undefined" ? window.innerHeight / 2 : 300,
    visible: false,
    targetLabel: "AGI Pointer",
    isClicking: false,
    pulseRadius: 0
  };

  private isIntervening: boolean = false;
  private logs: HandActionLog[] = [];
  private listeners: Set<HandListener> = new Set();

  constructor() {
    if (typeof window !== "undefined") {
      this.position.x = Math.round(window.innerWidth * 0.5);
      this.position.y = Math.round(window.innerHeight * 0.3);
    }
  }

  public subscribe(fn: HandListener) {
    this.listeners.add(fn);
    fn(this.position, this.logs, this.isIntervening);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private notify() {
    this.listeners.forEach(fn => fn(this.position, this.logs, this.isIntervening));
  }

  public getPosition(): HandPosition {
    return { ...this.position };
  }

  public getLogs(): HandActionLog[] {
    return [...this.logs];
  }

  public getIsIntervening(): boolean {
    return this.isIntervening;
  }

  private addLog(type: "move" | "click" | "type" | "intervene", target: string, x: number, y: number, details: string, status: "pending" | "active" | "success" | "failed"): HandActionLog {
    const log: HandActionLog = {
      id: "act-" + Date.now() + "-" + Math.random().toString(36).substring(2, 9),
      timestamp: new Date().toLocaleTimeString(),
      type,
      target,
      x: Math.round(x),
      y: Math.round(y),
      details,
      status
    };
    this.logs = [log, ...this.logs.slice(0, 49)];
    this.notify();
    return log;
  }

  private updateLogStatus(id: string, status: "success" | "failed", detailsOverride?: string) {
    this.logs = this.logs.map(l => {
      if (l.id === id) {
        return {
          ...l,
          status,
          details: detailsOverride || l.details
        };
      }
      return l;
    });
    this.notify();
  }

  // Find target element by selector, data attribute, or text content
  public findTargetElement(query: string): HTMLElement | null {
    if (typeof document === "undefined") return null;

    const trimmed = query.trim().toLowerCase();

    // 1. Direct CSS Selector check
    try {
      const el = document.querySelector<HTMLElement>(query);
      if (el) return el;
    } catch (_) {}

    // 2. data-hand-target matching
    const dataTarget = document.querySelector<HTMLElement>(`[data-hand-target="${trimmed}"]`);
    if (dataTarget) return dataTarget;

    // 3. Predefined mapped aliases
    const aliases: Record<string, string> = {
      "vision": '[data-hand-target="vision"], button:has(.lucide-eye)',
      "inferencia": '[data-hand-target="pipeline"], button:has(.lucide-sliders)',
      "terminal": '[data-hand-target="terminal"], button:has(.lucide-brain)',
      "razonamiento": '[data-hand-target="reasoning"]',
      "acreditar": '#btn-accredit-architect, .accreditation-btn',
      "termux": '#btn-termux-quick-toggle-header',
      "root": '[data-hand-target="admin"]',
      "grid": '[data-hand-target="grid"]',
      "reescritura": '[data-hand-target="rewrite"]',
      "presentación": '[data-hand-target="presentation"]',
      "presentacion": '[data-hand-target="presentation"]',
      "sovereign": '[data-hand-target="presentation"]'
    };

    for (const [alias, sel] of Object.entries(aliases)) {
      if (trimmed.includes(alias)) {
        try {
          const matched = document.querySelector<HTMLElement>(sel);
          if (matched) return matched;
        } catch (_) {}
      }
    }

    // 4. Text content search among buttons and clickable links
    const clickables = Array.from(document.querySelectorAll<HTMLElement>("button, a, select, input, [role='button']"));
    for (const el of clickables) {
      const text = (el.innerText || el.getAttribute("aria-label") || el.title || "").toLowerCase();
      if (text.includes(trimmed)) {
        return el;
      }
    }

    return null;
  }

  // Smoothly glide the virtual hand cursor to target coordinates
  public async moveToCoordinates(x: number, y: number, label: string = "Target", durationMs: number = 800): Promise<void> {
    this.position.visible = true;
    this.position.targetLabel = label;
    this.notify();

    const startX = this.position.x;
    const startY = this.position.y;
    const startTime = performance.now();

    return new Promise((resolve) => {
      const animate = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        // Ease-out cubic easing
        const ease = 1 - Math.pow(1 - progress, 3);

        this.position.x = startX + (x - startX) * ease;
        this.position.y = startY + (y - startY) * ease;
        this.notify();

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          this.position.x = x;
          this.position.y = y;
          this.notify();
          resolve();
        }
      };
      requestAnimationFrame(animate);
    });
  }

  // Move hand to target element
  public async moveToElement(targetQuery: string, durationMs: number = 800): Promise<HTMLElement | null> {
    const el = this.findTargetElement(targetQuery);
    if (!el) {
      console.warn(`[VirtualHandAgent] Element not found for query: ${targetQuery}`);
      return null;
    }

    const rect = el.getBoundingClientRect();
    const targetX = rect.left + rect.width / 2;
    const targetY = rect.top + rect.height / 2;

    const label = el.innerText ? el.innerText.slice(0, 20) : targetQuery;
    await this.moveToCoordinates(targetX, targetY, label, durationMs);
    return el;
  }

  // Trigger a visual click and execute DOM click on element
  public async clickCurrentPosition(): Promise<boolean> {
    this.position.isClicking = true;
    this.notify();

    const x = this.position.x;
    const y = this.position.y;

    const log = this.addLog(
      "click",
      this.position.targetLabel,
      x,
      y,
      `Ejecutando click simulado en coordenadas [X: ${Math.round(x)}, Y: ${Math.round(y)}]`,
      "active"
    );

    // Find DOM element under pointer
    let clickedEl: HTMLElement | null = null;
    if (typeof document !== "undefined") {
      const elAtPoint = document.elementFromPoint(x, y) as HTMLElement;
      if (elAtPoint) {
        clickedEl = elAtPoint.closest("button, a, input, select, [role='button']") as HTMLElement || elAtPoint;
      }
    }

    // Ripple effect timer
    setTimeout(() => {
      this.position.isClicking = false;
      this.notify();
    }, 400);

    if (clickedEl) {
      try {
        // Trigger synthetic focus & click
        clickedEl.focus();
        clickedEl.click();
        
        // Dispatch synthetic MouseEvents for strict listeners
        const clickEvent = new MouseEvent("click", {
          view: window,
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y
        });
        clickedEl.dispatchEvent(clickEvent);

        this.updateLogStatus(log.id, "success", `Click exitoso sobre <${clickedEl.tagName.toLowerCase()}> "${clickedEl.innerText?.slice(0, 25) || 'Elemento'}"`);
        return true;
      } catch (err: any) {
        this.updateLogStatus(log.id, "failed", `Error al hacer click DOM: ${err.message}`);
        return false;
      }
    } else {
      this.updateLogStatus(log.id, "success", "Click visual ejecutado (sin elemento directo en punto exacto)");
      return true;
    }
  }

  public async moveToAndClickTarget(targetQuery: string, durationMs: number = 800): Promise<boolean> {
    return this.clickElement(targetQuery, durationMs);
  }

  // Move to element and click
  public async clickElement(targetQuery: string, durationMs: number = 800): Promise<boolean> {
    this.isIntervening = true;
    this.notify();

    const log = this.addLog(
      "intervene",
      targetQuery,
      this.position.x,
      this.position.y,
      `Intervención AGI iniciada para objetivo: "${targetQuery}"`,
      "active"
    );

    try {
      const el = await this.moveToElement(targetQuery, durationMs);
      if (!el) {
        this.updateLogStatus(log.id, "failed", `No se encontró el elemento objetivo en la interfaz ("${targetQuery}")`);
        this.isIntervening = false;
        this.notify();
        return false;
      }

      await new Promise(r => setTimeout(r, 200)); // Pause briefly before click
      const success = await this.clickCurrentPosition();

      this.updateLogStatus(log.id, success ? "success" : "failed", success ? `Intervención completada en "${targetQuery}"` : `Fallo al presionar "${targetQuery}"`);

      // Auto-hide pointer after 3s of inactivity
      setTimeout(() => {
        if (!this.isIntervening) {
          this.position.visible = false;
          this.notify();
        }
      }, 3000);

      this.isIntervening = false;
      this.notify();
      return success;
    } catch (err: any) {
      this.updateLogStatus(log.id, "failed", `Error en secuencia de mano virtual: ${err.message}`);
      this.isIntervening = false;
      this.notify();
      return false;
    }
  }

  // Intervene automatically based on natural language prompt
  public async autoIntervene(prompt: string): Promise<string> {
    const trimmed = prompt.toLowerCase();
    
    let target = "vision";
    if (trimmed.includes("inferencia") || trimmed.includes("provider") || trimmed.includes("motor")) {
      target = "inferencia";
    } else if (trimmed.includes("terminal") || trimmed.includes("chat")) {
      target = "terminal";
    } else if (trimmed.includes("visión") || trimmed.includes("vision") || trimmed.includes("camara") || trimmed.includes("pantalla")) {
      target = "vision";
    } else if (trimmed.includes("acreditar") || trimmed.includes("arquitecto")) {
      target = "acreditar";
    } else if (trimmed.includes("root") || trimmed.includes("host") || trimmed.includes("admin")) {
      target = "root";
    } else if (trimmed.includes("termux") || trimmed.includes("c++")) {
      target = "termux";
    } else if (trimmed.includes("reescritura") || trimmed.includes("grafo")) {
      target = "reescritura";
    } else if (trimmed.includes("grid")) {
      target = "grid";
    }

    const success = await this.clickElement(target);
    if (success) {
      return `Mano virtual AGI intervino exitosamente sobre la interfaz. Acción: Click en '${target}'.`;
    } else {
      return `Mano virtual no pudo localizar el objetivo '${target}'. Revisa el nombre del elemento en pantalla.`;
    }
  }

  public hideHand() {
    this.position.visible = false;
    this.notify();
  }
}

export const virtualHandAgent = new VirtualHandAgentEngine();
