import { clientEdgeEngine } from "../engine/clientEdgeEngine";
import { ownerFetch } from "../utils/ownerSessionBridge";

export type CommandTarget = 'auto' | 'termux' | 'host';

export interface CommandExecutionResult {
  success: boolean;
  command: string;
  stdout: string;
  stderr: string;
  target: 'termux' | 'host';
  exitCode: number;
  executionTimeMs: number;
  error?: string;
}

export interface ExtractedCommand {
  id: string;
  raw: string;
  command: string;
  language: string;
  suggestedTarget: 'termux' | 'host';
}

/**
 * Determina el objetivo más adecuado para un comando ('termux' o 'host')
 */
export function detectCommandTarget(command: string): 'termux' | 'host' {
  const lower = command.toLowerCase().trim();

  // Comandos típicamente de Termux / Android / Ollama local en móvil
  if (
    lower.startsWith("pkg ") ||
    lower.includes("pkg install") ||
    lower.includes("termux-") ||
    lower.startsWith("ollama ") ||
    lower.includes("ollama run") ||
    lower.includes("ollama pull") ||
    lower.includes("ollama list") ||
    lower.includes("cognitive_engine") ||
    lower.includes("/data/data/com.termux") ||
    lower.startsWith("am ") ||
    lower.startsWith("pm ")
  ) {
    return 'termux';
  }

  // Si el motor C++ en Termux está activamente conectado por WebSocket, preferir Termux para utilidades de shell
  const wsBridge = clientEdgeEngine.getWsBridge();
  if (wsBridge && wsBridge.isConnected()) {
    // Comandos de shell estándar en dispositivo móvil
    if (
      lower.startsWith("ls") ||
      lower.startsWith("cat ") ||
      lower.startsWith("curl ") ||
      lower.startsWith("echo ") ||
      lower.startsWith("top") ||
      lower.startsWith("ps ") ||
      lower.startsWith("df ") ||
      lower.startsWith("uname") ||
      lower.startsWith("whoami")
    ) {
      return 'termux';
    }
  }

  return 'host';
}

/**
 * Extrae bloques de comandos ejecutables a partir de un texto en Markdown o respuesta de IA
 */
export function extractCommandBlocks(text: string): ExtractedCommand[] {
  if (!text) return [];

  const results: ExtractedCommand[] = [];
  let counter = 0;

  // 1. Bloques de código con delimitadores ```bash, ```sh, ```shell, ```termux, ```zsh
  const codeBlockRegex = /```(?:bash|sh|shell|termux|zsh|console|terminal)?\n([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;

  while ((match = codeBlockRegex.exec(text)) !== null) {
    const rawContent = match[1].trim();
    if (!rawContent) continue;

    // Limpiar líneas con '$ ' o prefijos de prompt
    const cleanedLines = rawContent
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0 && !line.startsWith("#"))
      .map(line => line.startsWith("$ ") ? line.slice(2) : line)
      .join('\n');

    if (cleanedLines) {
      results.push({
        id: `cmd-${Date.now()}-${counter++}`,
        raw: rawContent,
        command: cleanedLines,
        language: "bash",
        suggestedTarget: detectCommandTarget(cleanedLines)
      });
    }
  }

  // 2. Si no hubo bloques de código completos, buscar líneas individuales que comiencen con "$ "
  if (results.length === 0) {
    const lines = text.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith("$ ") && trimmed.length > 2) {
        const cmd = trimmed.slice(2).trim();
        results.push({
          id: `cmd-${Date.now()}-${counter++}`,
          raw: trimmed,
          command: cmd,
          language: "bash",
          suggestedTarget: detectCommandTarget(cmd)
        });
      }
    }
  }

  return results;
}

/**
 * Ejecuta un comando en Termux o en el Host de forma segura con human-in-the-loop
 */
export async function executeTerminalCommand(
  command: string,
  target: CommandTarget = 'auto',
  isAdmin: boolean = true
): Promise<CommandExecutionResult> {
  const cleanCmd = command.trim();
  if (!cleanCmd) {
    return {
      success: false,
      command: cleanCmd,
      stdout: "",
      stderr: "Comando vacío.",
      target: 'host',
      exitCode: -1,
      executionTimeMs: 0,
      error: "Comando vacío."
    };
  }

  const resolvedTarget: 'termux' | 'host' = target === 'auto' ? detectCommandTarget(cleanCmd) : target;
  const startTime = performance.now();

  // Guardar en historial local para reusar
  try {
    const history = JSON.parse(localStorage.getItem("terminal_command_history") || "[]");
    if (!history.includes(cleanCmd)) {
      history.unshift(cleanCmd);
      localStorage.setItem("terminal_command_history", JSON.stringify(history.slice(0, 50)));
    }
  } catch (e) {
    // Ignore localStorage failures
  }

  // =========================================================================
  // EJECUCIÓN EN TERMUX (MÓVIL LOCAL) VÍA WEBSOCKET C++ O HTTP LOOPBACK
  // =========================================================================
  if (resolvedTarget === 'termux') {
    const wsBridge = clientEdgeEngine.getWsBridge();

    if (wsBridge && wsBridge.isConnected()) {
      try {
        const res = await wsBridge.sendRequest<any>("execute_command", { command: cleanCmd }, 60000);
        const elapsed = Math.round(performance.now() - startTime);

        return {
          success: res.success !== false && (res.exit_code === 0 || res.exit_code === undefined),
          command: cleanCmd,
          stdout: res.stdout || "",
          stderr: res.stderr || "",
          target: 'termux',
          exitCode: res.exit_code !== undefined ? res.exit_code : 0,
          executionTimeMs: elapsed
        };
      } catch (wsErr: any) {
        console.warn("[CommandService] Falló ejecución en WebSocket Termux:", wsErr);
        // Si falló y era 'auto', intentar fallback a Host
        if (target === 'auto') {
          return executeOnHost(cleanCmd, isAdmin, startTime);
        }
        return {
          success: false,
          command: cleanCmd,
          stdout: "",
          stderr: `Error en WebSocket Termux: ${wsErr?.message || wsErr}`,
          target: 'termux',
          exitCode: -1,
          executionTimeMs: Math.round(performance.now() - startTime),
          error: wsErr?.message || String(wsErr)
        };
      }
    }

    // Fallback HTTP a motor C++ local en Termux (127.0.0.1:8080)
    try {
      const resp = await fetch("http://127.0.0.1:8080/api/terminal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: cleanCmd })
      });
      if (resp.ok) {
        const data = await resp.json();
        const elapsed = Math.round(performance.now() - startTime);
        return {
          success: data.success !== false && (data.exit_code === 0 || data.exit_code === undefined),
          command: cleanCmd,
          stdout: data.stdout || "",
          stderr: data.stderr || "",
          target: 'termux',
          exitCode: data.exit_code !== undefined ? data.exit_code : 0,
          executionTimeMs: elapsed
        };
      }
    } catch (httpTermuxErr) {
      console.warn("[CommandService] HTTP Termux 8080 no alcanzable, evaluando fallback...");
    }

    // Si el usuario especificó Termux pero no está conectado
    if (target === 'termux') {
      return {
        success: false,
        command: cleanCmd,
        stdout: "",
        stderr: "El motor C++ en Termux no está conectado en ws://127.0.0.1:8080/ws ni en HTTP. Asegúrate de ejecutar `./cognitive_engine` en Termux.",
        target: 'termux',
        exitCode: -1,
        executionTimeMs: Math.round(performance.now() - startTime),
        error: "Motor Termux desconectado"
      };
    }
  }

  // =========================================================================
  // EJECUCIÓN EN SERVIDOR HOST (LINUX / INFRAESTRUCTURA NUBE)
  // =========================================================================
  return executeOnHost(cleanCmd, isAdmin, startTime);
}

/**
 * Ejecuta en el Host Linux mediante /api/system/terminal
 */
async function executeOnHost(command: string, isAdmin: boolean, startTime: number): Promise<CommandExecutionResult> {
  try {
    const response = await ownerFetch("/api/system/terminal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command, isAdmin })
    });

    const data = await response.json();
    const elapsed = Math.round(performance.now() - startTime);

    if (!response.ok || data.error) {
      return {
        success: false,
        command,
        stdout: data.stdout || "",
        stderr: data.stderr || data.error || `HTTP ${response.status}: Error de ejecución en Host`,
        target: 'host',
        exitCode: -1,
        executionTimeMs: elapsed,
        error: data.error
      };
    }

    return {
      success: data.success !== false,
      command,
      stdout: data.stdout || "",
      stderr: data.stderr || "",
      target: 'host',
      exitCode: data.success ? 0 : 1,
      executionTimeMs: elapsed
    };
  } catch (err: any) {
    const elapsed = Math.round(performance.now() - startTime);
    return {
      success: false,
      command,
      stdout: "",
      stderr: `Fallo de red al contactar terminal Host: ${err?.message || err}`,
      target: 'host',
      exitCode: -1,
      executionTimeMs: elapsed,
      error: err?.message || String(err)
    };
  }
}
