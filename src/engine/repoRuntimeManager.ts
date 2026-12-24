import { ChildProcess, execFile, spawn } from "child_process";
import fs from "fs";
import http from "http";
import net from "net";
import path from "path";
import { promisify } from "util";
import {
  BASE_REPO_WORKSPACE_DIR,
  repoWorkspaceManager,
  validateBranchName,
  validateGithubRepoUrl,
  validateRepoId,
} from "./repoWorkspaceManager";
import { issueTermuxBridgeToken } from "../server/webLockdownMiddleware";

const execFileAsync = promisify(execFile);

export type DetectedStack =
  | "node"
  | "python"
  | "static"
  | "cpp"
  | "go"
  | "rust"
  | "hybrid_heavy"
  | "unknown";

export type RepoProcessState =
  | "idle"
  | "installing"
  | "running"
  | "stopped"
  | "error";

export interface LaunchRecipe {
  id: string;
  label: string;
  phase: "install" | "build" | "start";
  target: "zambox" | "termux" | "both";
  description: string;
  commandPreview: string;
}

export interface RepoLogLine {
  ts: string;
  stream: "stdout" | "stderr" | "system";
  text: string;
}

export interface RepoRuntimeInspection {
  repoId: string;
  owner: string;
  name: string;
  url: string;
  branch: string;
  stack: DetectedStack;
  stackLabel: string;
  detectedFiles: string[];
  npmScripts: string[];
  entryCandidates: string[];
  availableInZambox: boolean;
  executionRecommendation: "zambox_ready" | "hybrid_termux_recommended";
  recommendationReason: string;
  zamboxTools: Record<string, boolean>;
  recipes: LaunchRecipe[];
  suggestedStartRecipeId: string | null;
  suggestedInstallRecipeId: string | null;
  runtime: RepoRuntimeStatus;
}

export interface RepoRuntimeStatus {
  repoId: string;
  state: RepoProcessState;
  pid: number | null;
  port: number | null;
  activeRecipeId: string | null;
  activeCommand: string | null;
  startedAt: string | null;
  stoppedAt: string | null;
  exitCode: number | null;
  lastError: string | null;
  httpReachable: boolean;
  logs: RepoLogLine[];
}

interface InternalProcessRecord {
  repoId: string;
  state: RepoProcessState;
  proc: ChildProcess | null;
  pid: number | null;
  port: number | null;
  activeRecipeId: string | null;
  activeCommand: string | null;
  startedAt: string | null;
  stoppedAt: string | null;
  exitCode: number | null;
  lastError: string | null;
  logs: RepoLogLine[];
  stopRequested: boolean;
}

const SANDBOX_PORT_START = 19100;
const SANDBOX_PORT_END = 19199;
const MAX_CONCURRENT_PROCESSES = 4;
const MAX_LOG_LINES = 300;
const INSTALL_TIMEOUT_MS = 180_000;

function resolveConfinedRepoDir(repoId: string): string {
  const safeId = validateRepoId(repoId);
  const baseResolved = path.resolve(BASE_REPO_WORKSPACE_DIR);
  const targetResolved = path.resolve(baseResolved, safeId);
  if (!targetResolved.startsWith(baseResolved + path.sep)) {
    throw new Error("Acceso denegado fuera del workspace de repositorios.");
  }
  if (!fs.existsSync(path.join(targetResolved, ".git"))) {
    throw new Error(`El repositorio '${safeId}' no está clonado en Zambox.`);
  }
  return targetResolved;
}

function resolveConfinedRelativePath(repoDir: string, relPath: string): string {
  if (!relPath || typeof relPath !== "string" || relPath.includes("\0")) {
    throw new Error("Ruta de archivo inválida.");
  }
  const normalized = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const segments = normalized.split("/").filter(Boolean);
  if (
    segments.length === 0 ||
    segments.some((s) => s === "." || s === ".." || s === ".git")
  ) {
    throw new Error("Ruta relativa prohibida.");
  }
  const repoReal = fs.realpathSync(repoDir);
  const candidate = path.resolve(repoReal, ...segments);
  if (!candidate.startsWith(repoReal + path.sep)) {
    throw new Error("Acceso denegado fuera del repositorio.");
  }
  if (!fs.existsSync(candidate)) {
    throw new Error(`Archivo o directorio no encontrado: ${normalized}`);
  }
  const realCandidate = fs.realpathSync(candidate);
  if (!realCandidate.startsWith(repoReal + path.sep)) {
    throw new Error("Symlink fuera del repositorio bloqueado.");
  }
  return realCandidate;
}

function isTcpPortOpen(port: number, host = "127.0.0.1", timeoutMs = 350): Promise<boolean> {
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

function buildSanitizedChildEnv(repoDir: string, assignedPort: number | null): NodeJS.ProcessEnv {
  const safeEnv: NodeJS.ProcessEnv = {
    PATH: process.env.PATH || "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    HOME: repoDir,
    TMPDIR: path.join(repoDir, ".tmp"),
    LANG: process.env.LANG || "C.UTF-8",
    TERM: "xterm-256color",
    HOST: "127.0.0.1",
    BIND: "127.0.0.1",
    HOSTNAME: "127.0.0.1",
    PYTHONUNBUFFERED: "1",
    PIP_DISABLE_PIP_VERSION_CHECK: "1",
    npm_config_update_notifier: "false",
    npm_config_fund: "false",
    npm_config_audit: "false",
    CI: "true",
  };
  if (assignedPort) {
    safeEnv.PORT = String(assignedPort);
    safeEnv.APP_PORT = String(assignedPort);
  }
  const venvBin = path.join(repoDir, ".venv", "bin");
  if (fs.existsSync(venvBin)) {
    safeEnv.VIRTUAL_ENV = path.join(repoDir, ".venv");
    safeEnv.PATH = `${venvBin}:${safeEnv.PATH}`;
  }
  return safeEnv;
}

async function checkCommandExists(bin: string): Promise<boolean> {
  try {
    await execFileAsync("which", [bin], { timeout: 2500 });
    return true;
  } catch {
    return false;
  }
}

class RepoRuntimeManager {
  private processes = new Map<string, InternalProcessRecord>();
  private cachedTools: { ts: number; map: Record<string, boolean> } | null = null;

  private getOrCreateRecord(repoId: string): InternalProcessRecord {
    let rec = this.processes.get(repoId);
    if (!rec) {
      rec = {
        repoId,
        state: "idle",
        proc: null,
        pid: null,
        port: null,
        activeRecipeId: null,
        activeCommand: null,
        startedAt: null,
        stoppedAt: null,
        exitCode: null,
        lastError: null,
        logs: [],
        stopRequested: false,
      };
      this.processes.set(repoId, rec);
    }
    return rec;
  }

  private pushLog(rec: InternalProcessRecord, stream: RepoLogLine["stream"], raw: string): void {
    const lines = raw.split(/\r?\n/).filter((l) => l.length > 0);
    for (const line of lines) {
      rec.logs.push({
        ts: new Date().toISOString(),
        stream,
        text: line.slice(0, 420),
      });
      if (rec.logs.length > MAX_LOG_LINES) {
        rec.logs.shift();
      }
    }
  }

  public async getZamboxTools(): Promise<Record<string, boolean>> {
    if (this.cachedTools && Date.now() - this.cachedTools.ts < 60_000) {
      return this.cachedTools.map;
    }
    const bins = ["git", "node", "npm", "npx", "python3", "pip3", "g++", "gcc", "make", "cmake", "go", "cargo", "docker"];
    const entries = await Promise.all(
      bins.map(async (b) => [b, await checkCommandExists(b)] as const)
    );
    const map: Record<string, boolean> = Object.fromEntries(entries);
    if (map.python3 && !map.pip3) {
      try {
        await execFileAsync("python3", ["-c", "import ensurepip, pip"], { timeout: 2500 });
        map.pip3 = true;
      } catch {
        map.pip3 = false;
      }
    }
    this.cachedTools = { ts: Date.now(), map };
    return map;
  }

  private async allocatePort(preferred?: number): Promise<number> {
    const usedByManager = new Set<number>();
    for (const rec of this.processes.values()) {
      if (rec.port && (rec.state === "running" || rec.state === "installing")) {
        usedByManager.add(rec.port);
      }
    }

    if (
      typeof preferred === "number" &&
      preferred >= SANDBOX_PORT_START &&
      preferred <= SANDBOX_PORT_END &&
      !usedByManager.has(preferred)
    ) {
      if (!(await isTcpPortOpen(preferred))) {
        return preferred;
      }
    }

    for (let port = SANDBOX_PORT_START; port <= SANDBOX_PORT_END; port++) {
      if (usedByManager.has(port)) continue;
      if (!(await isTcpPortOpen(port))) {
        return port;
      }
    }
    throw new Error("No hay puertos disponibles en el rango Zambox (19100-19199). Detén otro servicio primero.");
  }

  public async getStatus(repoId: string): Promise<RepoRuntimeStatus> {
    const safeId = validateRepoId(repoId);
    const rec = this.getOrCreateRecord(safeId);
    let httpReachable = false;
    if (rec.state === "running" && rec.port) {
      httpReachable = await isTcpPortOpen(rec.port, "127.0.0.1", 250);
    }
    return {
      repoId: rec.repoId,
      state: rec.state,
      pid: rec.pid,
      port: rec.port,
      activeRecipeId: rec.activeRecipeId,
      activeCommand: rec.activeCommand,
      startedAt: rec.startedAt,
      stoppedAt: rec.stoppedAt,
      exitCode: rec.exitCode,
      lastError: rec.lastError,
      httpReachable,
      logs: rec.logs.slice(-140),
    };
  }

  public async listAllStatuses(): Promise<RepoRuntimeStatus[]> {
    const results: RepoRuntimeStatus[] = [];
    for (const repoId of this.processes.keys()) {
      results.push(await this.getStatus(repoId));
    }
    return results;
  }

  public async inspectRepo(repoId: string): Promise<RepoRuntimeInspection> {
    const repoDir = resolveConfinedRepoDir(repoId);
    const meta = await repoWorkspaceManager.getRepoStatus(repoId);
    const zamboxTools = await this.getZamboxTools();
    const rootFiles = fs.readdirSync(repoDir);
    const rootLowerMap = new Map<string, string>();
    for (const f of rootFiles) {
      rootLowerMap.set(f.toLowerCase(), f);
    }

    const detectedFiles: string[] = [];
    const checkRoot = (name: string): string | null => {
      const hit = rootLowerMap.get(name.toLowerCase());
      if (hit) detectedFiles.push(hit);
      return hit || null;
    };

    const pkgFile = checkRoot("package.json");
    const reqFile = checkRoot("requirements.txt");
    const pyprojFile = checkRoot("pyproject.toml");
    const setupPyFile = checkRoot("setup.py");
    const goModFile = checkRoot("go.mod");
    const cargoFile = checkRoot("Cargo.toml");
    const makefile = checkRoot("Makefile");
    const cmakeFile = checkRoot("CMakeLists.txt");
    const dockerFile = checkRoot("Dockerfile");
    const composeFile = checkRoot("docker-compose.yml") || checkRoot("compose.yml");
    const gradleFile = checkRoot("build.gradle") || checkRoot("build.gradle.kts");
    const indexHtml = checkRoot("index.html");

    const recipes: LaunchRecipe[] = [];
    const npmScripts: string[] = [];
    const entryCandidates: string[] = [];

    let stack: DetectedStack = "unknown";
    let stackLabel = "Desconocido / Multi-archivo";
    let availableInZambox = true;
    let executionRecommendation: "zambox_ready" | "hybrid_termux_recommended" = "zambox_ready";
    let recommendationReason = "Compatible para ejecutarse directamente en la sandbox Zambox Linux.";
    let suggestedInstallRecipeId: string | null = null;
    let suggestedStartRecipeId: string | null = null;

    // 1. Detect Node.js project
    if (pkgFile) {
      stack = "node";
      stackLabel = "Node.js / JavaScript / TypeScript";
      try {
        const pkg = JSON.parse(fs.readFileSync(path.join(repoDir, pkgFile), "utf-8"));
        const scriptsObj = pkg?.scripts && typeof pkg.scripts === "object" ? pkg.scripts : {};
        for (const key of Object.keys(scriptsObj)) {
          if (/^[A-Za-z0-9_.:-]+$/.test(key)) {
            npmScripts.push(key);
          }
        }

        recipes.push({
          id: "npm_install",
          label: "Instalar dependencias (npm install)",
          phase: "install",
          target: "both",
          description: "Instala las dependencias declaradas en package.json dentro del entorno aislado.",
          commandPreview: "npm install --no-audit --no-fund",
        });
        suggestedInstallRecipeId = "npm_install";

        if (scriptsObj.build) {
          recipes.push({
            id: "npm_script:build",
            label: "Compilar (npm run build)",
            phase: "build",
            target: "both",
            description: String(scriptsObj.build).slice(0, 120),
            commandPreview: "npm run build",
          });
        }

        const preferredStartKeys = ["start", "dev", "serve", "preview", "bot"];
        for (const k of npmScripts) {
          if (k === "build" || k === "lint" || k === "test" || k === "format") continue;
          const recipeId = `npm_script:${k}`;
          recipes.push({
            id: recipeId,
            label: `Iniciar script '${k}'`,
            phase: "start",
            target: "both",
            description: String(scriptsObj[k] || "").slice(0, 140),
            commandPreview: `npm run ${k}`,
          });
          if (!suggestedStartRecipeId && preferredStartKeys.includes(k)) {
            suggestedStartRecipeId = recipeId;
          }
        }

        if (typeof pkg.main === "string" && pkg.main.trim()) {
          const cleanMain = pkg.main.trim().replace(/^\.\//, "");
          if (fs.existsSync(path.join(repoDir, cleanMain))) {
            entryCandidates.push(cleanMain);
            const rId = `node_entry:${cleanMain}`;
            recipes.push({
              id: rId,
              label: `Ejecutar entrypoint (${cleanMain})`,
              phase: "start",
              target: "both",
              description: `Ejecuta directamente ${cleanMain} con Node.js.`,
              commandPreview: `node ${cleanMain}`,
            });
            if (!suggestedStartRecipeId) suggestedStartRecipeId = rId;
          }
        }

        if (!suggestedStartRecipeId && npmScripts.length > 0) {
          const firstRunnable = npmScripts.find((s) => s !== "build" && s !== "test" && s !== "lint");
          if (firstRunnable) suggestedStartRecipeId = `npm_script:${firstRunnable}`;
        }

        const depsText = JSON.stringify({
          dependencies: pkg.dependencies || {},
          devDependencies: pkg.devDependencies || {},
        }).toLowerCase();
        if (depsText.includes("electron") || depsText.includes("react-native") || depsText.includes("expo")) {
          executionRecommendation = "hybrid_termux_recommended";
          recommendationReason =
            "El proyecto usa Electron o React Native/Expo; en Zambox backend no hay servidor gráfico X11/Android nativo, por lo que se recomienda modo híbrido o Termux.";
        }
      } catch {
        // invalid package.json
      }
    }

    // 2. Detect Python project
    const pyEntryNames = ["app.py", "main.py", "server.py", "run.py", "bot.py", "manage.py", "api.py", "cli.py"];
    const foundPyEntries: string[] = [];
    for (const candidate of pyEntryNames) {
      if (rootLowerMap.has(candidate)) {
        const realName = rootLowerMap.get(candidate)!;
        foundPyEntries.push(realName);
        entryCandidates.push(realName);
      }
    }

    if (reqFile || pyprojFile || setupPyFile || foundPyEntries.length > 0) {
      if (stack === "unknown") {
        stack = "python";
        stackLabel = "Python 3 / Backend / IA / CLI";
      }
      const hasExternalPyDeps = Boolean(reqFile || pyprojFile || setupPyFile);
      if (hasExternalPyDeps) {
        recipes.push({
          id: "py_install",
          label: zamboxTools.pip3
            ? "Crear venv e instalar Python deps"
            : "Instalar Python deps (Requiere pip en Termux)",
          phase: "install",
          target: zamboxTools.pip3 ? "both" : "termux",
          description: reqFile
            ? `Crea entorno .venv aislado e instala ${reqFile}.`
            : "Crea entorno .venv aislado e instala paquete local.",
          commandPreview: reqFile
            ? `python3 -m venv .venv && .venv/bin/pip install -r ${reqFile}`
            : `python3 -m venv .venv && .venv/bin/pip install -e .`,
        });
        if (!suggestedInstallRecipeId && zamboxTools.pip3) {
          suggestedInstallRecipeId = "py_install";
        }
        if (!zamboxTools.pip3 && !pkgFile) {
          executionRecommendation = "hybrid_termux_recommended";
          recommendationReason =
            "El proyecto requiere dependencias Python externas (requirements.txt/pyproject.toml) y pip/ensurepip no está instalado en Python de Zambox. Usa el script Termux Híbrido (donde pkg install python incluye pip completo) o ejecuta archivos sin deps externas en Zambox.";
        }
      }

      let reqText = "";
      try {
        if (reqFile) reqText += fs.readFileSync(path.join(repoDir, reqFile), "utf-8").toLowerCase();
        if (pyprojFile) reqText += fs.readFileSync(path.join(repoDir, pyprojFile), "utf-8").toLowerCase();
      } catch {}

      if (
        reqText.includes("torch") ||
        reqText.includes("tensorflow") ||
        reqText.includes("cuda") ||
        reqText.includes("bitsandbytes") ||
        reqText.includes("vllm") ||
        reqText.includes("llama-cpp")
      ) {
        executionRecommendation = "hybrid_termux_recommended";
        recommendationReason =
          "Detectadas librerías pesadas de ML/GPU (PyTorch/CUDA/llama-cpp). Usa Termux/rig local o script híbrido si excede la RAM de la sandbox cloud.";
      }

      if ((reqText.includes("fastapi") || reqText.includes("uvicorn")) && foundPyEntries.length > 0) {
        const mainMod = foundPyEntries[0].replace(/\.py$/i, "");
        const uviId = `py_uvicorn:${mainMod}:app`;
        recipes.push({
          id: uviId,
          label: `Iniciar API FastAPI/Uvicorn (${mainMod}:app)`,
          phase: "start",
          target: zamboxTools.pip3 ? "both" : "termux",
          description: "Levanta servidor ASGI Uvicorn ligado al puerto de la sandbox.",
          commandPreview: `uvicorn ${mainMod}:app --host 127.0.0.1 --port $PORT`,
        });
        if (!suggestedStartRecipeId && zamboxTools.pip3) suggestedStartRecipeId = uviId;
      }

      for (const pyFile of foundPyEntries) {
        const pyId = `py_entry:${pyFile}`;
        recipes.push({
          id: pyId,
          label: pyFile === "manage.py" ? "Iniciar Django (manage.py runserver)" : `Ejecutar Python (${pyFile})`,
          phase: "start",
          target: "both",
          description: `Lanza ${pyFile} usando Python 3 en el entorno aislado.`,
          commandPreview: pyFile === "manage.py" ? "python3 manage.py runserver 127.0.0.1:$PORT" : `python3 ${pyFile}`,
        });
        if (!suggestedStartRecipeId) suggestedStartRecipeId = pyId;
      }
    }

    // 3. Detect C / C++ / Makefile
    const cppFiles = rootFiles.filter((f) => /\.(cpp|cc|cxx|c)$/i.test(f));
    if (makefile || cmakeFile || cppFiles.length > 0) {
      if (stack === "unknown") {
        stack = "cpp";
        stackLabel = "C / C++ Nativo";
      }
      if (makefile) {
        recipes.push({
          id: "make_build",
          label: "Compilar con Make",
          phase: "build",
          target: "both",
          description: "Ejecuta make dentro del repositorio.",
          commandPreview: "make",
        });
        if (!suggestedInstallRecipeId) suggestedInstallRecipeId = "make_build";
      } else if (cppFiles.length > 0) {
        const firstCpp = cppFiles[0];
        entryCandidates.push(firstCpp);
        recipes.push({
          id: `cpp_compile:${firstCpp}`,
          label: `Compilar ${firstCpp} (g++)`,
          phase: "build",
          target: "both",
          description: `Compila ${firstCpp} en binario ./repo_bin con g++ -O2.`,
          commandPreview: `g++ -O2 -pthread ${firstCpp} -o repo_bin`,
        });
        recipes.push({
          id: "cpp_run_bin",
          label: "Ejecutar binario compilado (./repo_bin)",
          phase: "start",
          target: "both",
          description: "Ejecuta el binario compilado dentro del directorio del repositorio.",
          commandPreview: "./repo_bin",
        });
        if (!suggestedInstallRecipeId) suggestedInstallRecipeId = `cpp_compile:${firstCpp}`;
        if (!suggestedStartRecipeId) suggestedStartRecipeId = "cpp_run_bin";
      }
      if (cmakeFile && !zamboxTools.cmake) {
        availableInZambox = false;
        executionRecommendation = "hybrid_termux_recommended";
        recommendationReason =
          "El repositorio requiere CMake, que no está preinstalado en Zambox Linux. Genera el script Termux híbrido para compilarlo e iniciarlo en tu dispositivo.";
      }
    }

    // 4. Detect Go / Rust / Android / Docker
    if (goModFile) {
      if (stack === "unknown") {
        stack = "go";
        stackLabel = "Go (Golang)";
      }
      if (!zamboxTools.go) {
        availableInZambox = false;
        executionRecommendation = "hybrid_termux_recommended";
        recommendationReason =
          "Toolchain 'go' no está disponible en Zambox. Usa el modo Termux Híbrido para instalar golang, compilar y enlazarlo por WebSocket.";
      }
      recipes.push({
        id: "termux_go_run",
        label: "Compilar y ejecutar módulo Go (Termux)",
        phase: "start",
        target: zamboxTools.go ? "both" : "termux",
        description: "Descarga dependencias Go y ejecuta el binario.",
        commandPreview: "go run .",
      });
      if (!suggestedStartRecipeId && zamboxTools.go) suggestedStartRecipeId = "termux_go_run";
    }

    if (cargoFile) {
      if (stack === "unknown") {
        stack = "rust";
        stackLabel = "Rust (Cargo)";
      }
      if (!zamboxTools.cargo) {
        availableInZambox = false;
        executionRecommendation = "hybrid_termux_recommended";
        recommendationReason =
          "Compilador Rust/Cargo no disponible en Zambox. Genera el script Termux para compilar con cargo en tu dispositivo.";
      }
      recipes.push({
        id: "termux_cargo_run",
        label: "Compilar y ejecutar proyecto Rust (Termux)",
        phase: "start",
        target: zamboxTools.cargo ? "both" : "termux",
        description: "Compila y ejecuta mediante cargo run --release.",
        commandPreview: "cargo run --release",
      });
      if (!suggestedStartRecipeId && zamboxTools.cargo) suggestedStartRecipeId = "termux_cargo_run";
    }

    if (gradleFile || dockerFile || composeFile) {
      if (stack === "unknown") {
        stack = "hybrid_heavy";
        stackLabel = gradleFile ? "Android / Gradle" : "Docker / Contenedor";
      }
      if (!pkgFile && foundPyEntries.length === 0) {
        availableInZambox = false;
        executionRecommendation = "hybrid_termux_recommended";
        recommendationReason = gradleFile
          ? "Proyecto Android/Gradle: requiere Android SDK/Termux nativo para compilación o ejecución."
          : "Proyecto orientado a Docker/Compose: el daemon Docker no corre dentro de la sandbox; ejecútalo vía Termux/host híbrido o usa las recetas manuales si incluye scripts Node/Python.";
      }
    }

    // 5. Static Web fallback (always supported natively inside Zambox!)
    if (indexHtml || fs.existsSync(path.join(repoDir, "public", "index.html")) || fs.existsSync(path.join(repoDir, "dist", "index.html"))) {
      const staticSubdir = indexHtml
        ? "."
        : fs.existsSync(path.join(repoDir, "dist", "index.html"))
        ? "dist"
        : "public";
      if (stack === "unknown") {
        stack = "static";
        stackLabel = "Web Estática (HTML / JS / CSS)";
        availableInZambox = true;
      }
      const staticId = `static_serve:${staticSubdir}`;
      recipes.push({
        id: staticId,
        label: `Servir Web Estática (${staticSubdir === "." ? "raíz" : staticSubdir})`,
        phase: "start",
        target: "both",
        description: "Sirve los archivos HTML/JS/CSS en el servidor HTTP loopback de Zambox para vista previa inmediata.",
        commandPreview: `python3 -m http.server $PORT --bind 127.0.0.1 --directory ${staticSubdir}`,
      });
      if (!suggestedStartRecipeId) suggestedStartRecipeId = staticId;
    }

    const runtime = await this.getStatus(repoId);

    return {
      repoId: meta.repoId,
      owner: meta.owner,
      name: meta.name,
      url: meta.url,
      branch: meta.branch,
      stack,
      stackLabel,
      detectedFiles,
      npmScripts,
      entryCandidates,
      availableInZambox,
      executionRecommendation,
      recommendationReason,
      zamboxTools,
      recipes,
      suggestedStartRecipeId,
      suggestedInstallRecipeId,
      runtime,
    };
  }

  private resolveExecSpec(
    repoDir: string,
    recipeId: string,
    port: number
  ): { bin: string; args: string[]; label: string; isLongRunning: boolean } {
    if (recipeId === "npm_install") {
      return {
        bin: "npm",
        args: ["install", "--no-audit", "--no-fund"],
        label: "npm install --no-audit --no-fund",
        isLongRunning: false,
      };
    }

    if (recipeId.startsWith("npm_script:")) {
      const scriptName = recipeId.slice("npm_script:".length);
      if (!/^[A-Za-z0-9_.:-]+$/.test(scriptName)) {
        throw new Error("Nombre de script npm inválido.");
      }
      const pkgPath = path.join(repoDir, "package.json");
      if (!fs.existsSync(pkgPath)) {
        throw new Error("package.json no encontrado.");
      }
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
      if (!pkg?.scripts || typeof pkg.scripts[scriptName] !== "string") {
        throw new Error(`El script '${scriptName}' no existe en package.json.`);
      }
      const isBuild = scriptName === "build" || scriptName === "test" || scriptName === "lint";
      const extraArgs: string[] = [];
      const scriptBody = String(pkg.scripts[scriptName]).toLowerCase();
      if (!isBuild && (scriptBody.includes("vite") || scriptBody.includes("next"))) {
        extraArgs.push("--", "--host", "127.0.0.1", "--port", String(port));
      }
      return {
        bin: "npm",
        args: ["run", scriptName, ...extraArgs],
        label: `npm run ${scriptName}`,
        isLongRunning: !isBuild,
      };
    }

    if (recipeId.startsWith("node_entry:")) {
      const rel = recipeId.slice("node_entry:".length);
      const safeFile = resolveConfinedRelativePath(repoDir, rel);
      return {
        bin: "node",
        args: [safeFile],
        label: `node ${rel}`,
        isLongRunning: true,
      };
    }

    if (recipeId === "py_install") {
      const hasReq = fs.existsSync(path.join(repoDir, "requirements.txt"));
      return {
        bin: "python3",
        args: hasReq
          ? ["-c", "import venv,subprocess,sys,os; venv.create('.venv', with_pip=True); subprocess.check_call(['.venv/bin/pip','install','--no-input','-r','requirements.txt'])"]
          : ["-c", "import venv,subprocess; venv.create('.venv', with_pip=True); subprocess.check_call(['.venv/bin/pip','install','--no-input','-e','.'])"],
        label: hasReq ? "python3 venv + pip install -r requirements.txt" : "python3 venv + pip install -e .",
        isLongRunning: false,
      };
    }

    if (recipeId.startsWith("py_uvicorn:")) {
      const target = recipeId.slice("py_uvicorn:".length);
      if (!/^[A-Za-z0-9_.:-]+$/.test(target)) {
        throw new Error("Módulo Uvicorn inválido.");
      }
      const venvPy = path.join(repoDir, ".venv", "bin", "python");
      const pyBin = fs.existsSync(venvPy) ? venvPy : "python3";
      return {
        bin: pyBin,
        args: ["-m", "uvicorn", target, "--host", "127.0.0.1", "--port", String(port)],
        label: `${path.basename(pyBin)} -m uvicorn ${target} --port ${port}`,
        isLongRunning: true,
      };
    }

    if (recipeId.startsWith("py_entry:")) {
      const rel = recipeId.slice("py_entry:".length);
      const safeFile = resolveConfinedRelativePath(repoDir, rel);
      const venvPy = path.join(repoDir, ".venv", "bin", "python");
      const pyBin = fs.existsSync(venvPy) ? venvPy : "python3";
      const isDjango = path.basename(safeFile) === "manage.py";
      return {
        bin: pyBin,
        args: isDjango ? [safeFile, "runserver", `127.0.0.1:${port}`] : [safeFile],
        label: isDjango ? `python3 ${rel} runserver 127.0.0.1:${port}` : `python3 ${rel}`,
        isLongRunning: true,
      };
    }

    if (recipeId === "make_build") {
      return {
        bin: "make",
        args: [],
        label: "make",
        isLongRunning: false,
      };
    }

    if (recipeId.startsWith("cpp_compile:")) {
      const rel = recipeId.slice("cpp_compile:".length);
      const safeFile = resolveConfinedRelativePath(repoDir, rel);
      return {
        bin: "g++",
        args: ["-O2", "-pthread", safeFile, "-o", path.join(repoDir, "repo_bin")],
        label: `g++ -O2 -pthread ${rel} -o repo_bin`,
        isLongRunning: false,
      };
    }

    if (recipeId === "cpp_run_bin") {
      const binPath = resolveConfinedRelativePath(repoDir, "repo_bin");
      return {
        bin: binPath,
        args: [],
        label: "./repo_bin",
        isLongRunning: true,
      };
    }

    if (recipeId === "termux_go_run") {
      return {
        bin: "go",
        args: ["run", "."],
        label: "go run .",
        isLongRunning: true,
      };
    }

    if (recipeId === "termux_cargo_run") {
      return {
        bin: "cargo",
        args: ["run", "--release"],
        label: "cargo run --release",
        isLongRunning: true,
      };
    }

    if (recipeId.startsWith("static_serve:")) {
      const sub = recipeId.slice("static_serve:".length) || ".";
      const dirToServe = sub === "." ? repoDir : resolveConfinedRelativePath(repoDir, sub);
      return {
        bin: "python3",
        args: ["-m", "http.server", String(port), "--bind", "127.0.0.1", "--directory", dirToServe],
        label: `python3 -m http.server ${port} --directory ${sub}`,
        isLongRunning: true,
      };
    }

    throw new Error(`Receta de ejecución desconocida o no permitida: ${recipeId}`);
  }

  public async installOrBuildInZambox(
    repoId: string,
    recipeId?: string
  ): Promise<RepoRuntimeStatus> {
    const repoDir = resolveConfinedRepoDir(repoId);
    const inspection = await this.inspectRepo(repoId);
    const chosenRecipe = recipeId || inspection.suggestedInstallRecipeId;
    if (!chosenRecipe) {
      throw new Error("Este repositorio no requiere paso de instalación automática o no se detectó gestor de paquetes.");
    }
    if (chosenRecipe === "py_install" && !inspection.zamboxTools.pip3) {
      throw new Error(
        "La sandbox Zambox tiene Python 3 pero no incluye pip/ensurepip. Usa 'Generar Script Termux Híbrido' para instalar requirements.txt y ejecutarlo en tu dispositivo."
      );
    }

    await this.stopInZambox(repoId);
    const rec = this.getOrCreateRecord(inspection.repoId);
    const spec = this.resolveExecSpec(repoDir, chosenRecipe, 0);
    if (spec.isLongRunning) {
      throw new Error("Usa el botón 'Poner en Marcha' para recetas de servidor de larga duración.");
    }

    fs.mkdirSync(path.join(repoDir, ".tmp"), { recursive: true });
    rec.state = "installing";
    rec.activeRecipeId = chosenRecipe;
    rec.activeCommand = spec.label;
    rec.startedAt = new Date().toISOString();
    rec.stoppedAt = null;
    rec.exitCode = null;
    rec.lastError = null;
    rec.stopRequested = false;
    this.pushLog(rec, "system", `[ZAMBOX] Iniciando preparación: ${spec.label}`);

    await new Promise<void>((resolve, reject) => {
      const child = spawn(spec.bin, spec.args, {
        cwd: repoDir,
        shell: false,
        env: buildSanitizedChildEnv(repoDir, null),
        stdio: ["ignore", "pipe", "pipe"],
      });

      rec.proc = child;
      rec.pid = child.pid || null;

      const timer = setTimeout(() => {
        this.pushLog(rec, "stderr", "[ZAMBOX] Timeout de instalación alcanzado (180s).");
        try {
          child.kill("SIGTERM");
        } catch {}
      }, INSTALL_TIMEOUT_MS);

      child.stdout?.on("data", (buf) => this.pushLog(rec, "stdout", buf.toString("utf8")));
      child.stderr?.on("data", (buf) => this.pushLog(rec, "stderr", buf.toString("utf8")));

      child.on("error", (err) => {
        clearTimeout(timer);
        rec.proc = null;
        rec.pid = null;
        rec.state = "error";
        rec.lastError = err.message;
        rec.stoppedAt = new Date().toISOString();
        this.pushLog(rec, "stderr", `[ZAMBOX ERROR] ${err.message}`);
        reject(err);
      });

      child.on("close", (code) => {
        clearTimeout(timer);
        rec.proc = null;
        rec.pid = null;
        rec.exitCode = code ?? 0;
        rec.stoppedAt = new Date().toISOString();
        if (code === 0) {
          rec.state = "idle";
          this.pushLog(rec, "system", `[ZAMBOX] Preparación completada con código 0.`);
          resolve();
        } else {
          rec.state = "error";
          rec.lastError = `Proceso finalizó con código ${code}`;
          this.pushLog(rec, "stderr", `[ZAMBOX] Instalación falló con código ${code}.`);
          reject(new Error(`La instalación finalizó con código ${code}. Revisa la consola Zambox.`));
        }
      });
    });

    return await this.getStatus(repoId);
  }

  public async startInZambox(
    repoId: string,
    opts?: { recipeId?: string; preferredPort?: number }
  ): Promise<RepoRuntimeStatus> {
    const repoDir = resolveConfinedRepoDir(repoId);
    const inspection = await this.inspectRepo(repoId);
    if (!inspection.availableInZambox) {
      throw new Error(
        `No ejecutable nativamente en Zambox: ${inspection.recommendationReason} Genera el script Termux Híbrido.`
      );
    }

    const activeCount = Array.from(this.processes.values()).filter(
      (p) => p.repoId !== inspection.repoId && (p.state === "running" || p.state === "installing")
    ).length;
    if (activeCount >= MAX_CONCURRENT_PROCESSES) {
      throw new Error(
        `Límite de ${MAX_CONCURRENT_PROCESSES} repositorios corriendo simultáneamente en Zambox. Detén uno antes de iniciar otro.`
      );
    }

    const chosenRecipe = opts?.recipeId || inspection.suggestedStartRecipeId;
    if (!chosenRecipe) {
      throw new Error(
        "No se detectó un entrypoint o script de inicio automático. Puedes generar el script Termux o ejecutarlo manualmente."
      );
    }

    await this.stopInZambox(inspection.repoId);
    const rec = this.getOrCreateRecord(inspection.repoId);
    const port = await this.allocatePort(opts?.preferredPort);
    const spec = this.resolveExecSpec(repoDir, chosenRecipe, port);

    fs.mkdirSync(path.join(repoDir, ".tmp"), { recursive: true });
    rec.state = "running";
    rec.port = port;
    rec.activeRecipeId = chosenRecipe;
    rec.activeCommand = spec.label;
    rec.startedAt = new Date().toISOString();
    rec.stoppedAt = null;
    rec.exitCode = null;
    rec.lastError = null;
    rec.stopRequested = false;
    this.pushLog(rec, "system", `[ZAMBOX] Arrancando '${spec.label}' en 127.0.0.1:${port}...`);

    const child = spawn(spec.bin, spec.args, {
      cwd: repoDir,
      shell: false,
      env: buildSanitizedChildEnv(repoDir, port),
      stdio: ["ignore", "pipe", "pipe"],
    });

    rec.proc = child;
    rec.pid = child.pid || null;

    child.stdout?.on("data", (buf) => this.pushLog(rec, "stdout", buf.toString("utf8")));
    child.stderr?.on("data", (buf) => this.pushLog(rec, "stderr", buf.toString("utf8")));

    child.on("error", (err) => {
      rec.proc = null;
      rec.pid = null;
      rec.state = "error";
      rec.lastError = err.message;
      rec.stoppedAt = new Date().toISOString();
      this.pushLog(rec, "stderr", `[ZAMBOX ERROR] ${err.message}`);
    });

    child.on("close", (code) => {
      rec.proc = null;
      rec.pid = null;
      rec.exitCode = code ?? 0;
      rec.stoppedAt = new Date().toISOString();
      if (rec.stopRequested) {
        rec.state = "stopped";
        this.pushLog(rec, "system", `[ZAMBOX] Proceso detenido por el usuario.`);
      } else if (code === 0) {
        rec.state = "stopped";
        this.pushLog(rec, "system", `[ZAMBOX] Proceso finalizó limpiamente (exit 0).`);
      } else {
        rec.state = "error";
        rec.lastError = `Proceso cerró con código ${code}`;
        this.pushLog(rec, "stderr", `[ZAMBOX] Proceso cerró inesperadamente con código ${code}.`);
      }
    });

    // Brief wait to let server bind port or surface immediate crash
    await new Promise((r) => setTimeout(r, 950));
    return await this.getStatus(inspection.repoId);
  }

  public async stopInZambox(repoId: string): Promise<RepoRuntimeStatus> {
    const safeId = validateRepoId(repoId);
    const rec = this.getOrCreateRecord(safeId);
    if (rec.proc && rec.pid) {
      rec.stopRequested = true;
      this.pushLog(rec, "system", `[ZAMBOX] Deteniendo proceso PID ${rec.pid}...`);
      try {
        rec.proc.kill("SIGTERM");
      } catch {}
      await new Promise((r) => setTimeout(r, 400));
      if (rec.proc && rec.pid) {
        try {
          rec.proc.kill("SIGKILL");
        } catch {}
      }
      rec.proc = null;
      rec.pid = null;
      rec.state = "stopped";
      rec.stoppedAt = new Date().toISOString();
    }
    return await this.getStatus(safeId);
  }

  public async probeZamboxHttp(
    repoId: string,
    rawSubpath = "/",
    method: "GET" | "POST" = "GET",
    body?: string
  ): Promise<{
    status: number;
    contentType: string;
    isHtml: boolean;
    bodyText: string;
    latencyMs: number;
    url: string;
  }> {
    const safeId = validateRepoId(repoId);
    const rec = this.getOrCreateRecord(safeId);
    if (rec.state !== "running" || !rec.port) {
      throw new Error("El repositorio no está corriendo en Zambox en este momento.");
    }
    const cleanPath = "/" + String(rawSubpath || "/").replace(/^\/+/, "").replace(/[\r\n]/g, "");
    const started = Date.now();
    const port = rec.port;

    return await new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port,
          path: cleanPath,
          method,
          timeout: 8000,
          headers:
            method === "POST"
              ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body || "") }
              : undefined,
        },
        (resp) => {
          const chunks: Buffer[] = [];
          let totalBytes = 0;
          resp.on("data", (chunk: Buffer) => {
            totalBytes += chunk.length;
            if (totalBytes <= 250 * 1024) {
              chunks.push(chunk);
            }
          });
          resp.on("end", () => {
            const contentType = String(resp.headers["content-type"] || "text/plain");
            const bodyText = Buffer.concat(chunks).toString("utf8");
            resolve({
              status: resp.statusCode || 200,
              contentType,
              isHtml: contentType.toLowerCase().includes("text/html"),
              bodyText,
              latencyMs: Date.now() - started,
              url: `http://127.0.0.1:${port}${cleanPath}`,
            });
          });
        }
      );
      req.on("timeout", () => {
        req.destroy(new Error("Timeout esperando respuesta HTTP del repositorio en Zambox."));
      });
      req.on("error", (err) => reject(err));
      if (method === "POST" && body) {
        req.write(body);
      }
      req.end();
    });
  }

  public async generateTermuxRepoScript(opts: {
    serverOrigin: string;
    url?: string;
    repoId?: string;
    branch?: string;
    deviceId?: string;
    port?: number;
    enableWsBridge?: boolean;
    stackHint?: DetectedStack;
  }): Promise<{
    repoId: string;
    url: string;
    branch: string;
    deviceId: string;
    port: number;
    wsBridgeUrl: string | null;
    detectedStack: DetectedStack;
    script: string;
  }> {
    let targetUrl = opts.url ? opts.url.trim() : "";
    let repoId = opts.repoId ? validateRepoId(opts.repoId) : "";
    let branch = opts.branch ? validateBranchName(opts.branch) || "" : "";
    let detectedStack: DetectedStack = opts.stackHint || "unknown";

    if (repoId && !targetUrl) {
      const meta = await repoWorkspaceManager.getRepoStatus(repoId);
      targetUrl = meta.url;
      if (!branch) branch = meta.branch;
    }

    const valid = validateGithubRepoUrl(targetUrl);
    if (!valid.valid || !valid.canonicalUrl || !valid.repoId) {
      throw new Error(valid.error || "URL de GitHub inválida.");
    }
    repoId = valid.repoId;
    targetUrl = valid.canonicalUrl;

    // Inspect cloned repo in Zambox if it happens to exist to sharpen package hints
    try {
      const repoDir = path.join(BASE_REPO_WORKSPACE_DIR, repoId);
      if (fs.existsSync(path.join(repoDir, ".git"))) {
        const info = await this.inspectRepo(repoId);
        detectedStack = info.stack;
        if (!branch) branch = info.branch;
      }
    } catch {}

    const safeBranch = branch ? validateBranchName(branch) || "" : "";
    const cleanDeviceId =
      String(opts.deviceId || "termux-repo-1")
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 40) || "termux-repo-1";
    const targetPort = Math.min(65535, Math.max(1024, Math.round(Number(opts.port) || 8787)));
    const enableWs = opts.enableWsBridge !== false;

    let wsBridgeUrl: string | null = null;
    if (enableWs) {
      const token = issueTermuxBridgeToken(cleanDeviceId);
      const wsOrigin = opts.serverOrigin
        .replace(/^http:/i, "ws:")
        .replace(/^https:/i, "wss:")
        .replace(/\/+$/, "");
      wsBridgeUrl = `${wsOrigin}/ws/buddy-termux?bridgeToken=${encodeURIComponent(token)}`;
    }

    const extraPkgs =
      detectedStack === "node"
        ? "nodejs-lts"
        : detectedStack === "python"
        ? "python"
        : detectedStack === "go"
        ? "golang"
        : detectedStack === "rust"
        ? "rust"
        : detectedStack === "cpp"
        ? "clang make cmake"
        : "nodejs-lts python clang make";

    const branchFlag = safeBranch ? `--branch "${safeBranch}"` : "";

    const script = `#!/data/data/com.termux/files/usr/bin/bash
# ==============================================================================
# COGNITIVE AGI - TERMUX HYBRID REPO RUNNER & WEBSOCKET UPLINK
# Repositorio : ${targetUrl}
# Repo ID     : ${repoId}
# Stack       : ${detectedStack}
# Puerto Local: 127.0.0.1:${targetPort}
# ==============================================================================
set -e

REPO_URL="${targetUrl}"
REPO_ID="${repoId}"
REPO_DIR="$HOME/cognitive_repos/$REPO_ID"
REPO_PORT="${targetPort}"
DEVICE_ID="${cleanDeviceId}"
CLOUD_WS_URL="${wsBridgeUrl || ""}"

echo "[1/5] Verificando herramientas base en Termux (${extraPkgs})..."
pkg update -y >/dev/null 2>&1 || true
pkg install -y git curl ${extraPkgs} >/dev/null 2>&1 || pkg install -y git curl python nodejs-lts

if command -v termux-wake-lock >/dev/null 2>&1; then
  termux-wake-lock || true
fi

mkdir -p "$HOME/cognitive_repos"
if [ -d "$REPO_DIR/.git" ]; then
  echo "[2/5] Repositorio ya clonado, actualizando desde GitHub..."
  git -C "$REPO_DIR" pull --ff-only || true
else
  echo "[2/5] Clonando $REPO_URL..."
  git clone --depth 1 ${branchFlag} -- "$REPO_URL" "$REPO_DIR"
fi

cd "$REPO_DIR"
export PORT="$REPO_PORT"
export HOST="127.0.0.1"
export PYTHONUNBUFFERED="1"

echo "[3/5] Detectando stack e instalando dependencias..."
START_CMD=""
if [ -f "package.json" ]; then
  if ! command -v npm >/dev/null 2>&1; then pkg install -y nodejs-lts; fi
  npm install --no-audit --no-fund
  if node -e "const s=require('./package.json').scripts||{}; process.exit(s.start?0:1)" 2>/dev/null; then
    START_CMD="npm run start"
  elif node -e "const s=require('./package.json').scripts||{}; process.exit(s.dev?0:1)" 2>/dev/null; then
    START_CMD="npm run dev -- --host 127.0.0.1 --port $REPO_PORT"
  else
    MAIN_JS=$(node -e "console.log(require('./package.json').main||'index.js')" 2>/dev/null || echo "index.js")
    START_CMD="node $MAIN_JS"
  fi
elif [ -f "requirements.txt" ] || [ -f "pyproject.toml" ] || [ -f "app.py" ] || [ -f "main.py" ]; then
  if ! command -v python3 >/dev/null 2>&1; then pkg install -y python; fi
  python3 -m venv .venv || true
  if [ -f ".venv/bin/pip" ]; then PIP_BIN=".venv/bin/pip"; PY_BIN=".venv/bin/python"; else PIP_BIN="pip3"; PY_BIN="python3"; fi
  if [ -f "requirements.txt" ]; then "$PIP_BIN" install -r requirements.txt; fi
  if grep -qiE "fastapi|uvicorn" requirements.txt pyproject.toml 2>/dev/null && [ -f "main.py" ]; then
    START_CMD="$PY_BIN -m uvicorn main:app --host 127.0.0.1 --port $REPO_PORT"
  elif [ -f "app.py" ]; then
    START_CMD="$PY_BIN app.py"
  elif [ -f "main.py" ]; then
    START_CMD="$PY_BIN main.py"
  elif [ -f "server.py" ]; then
    START_CMD="$PY_BIN server.py"
  elif [ -f "manage.py" ]; then
    START_CMD="$PY_BIN manage.py runserver 127.0.0.1:$REPO_PORT"
  fi
elif [ -f "go.mod" ]; then
  if ! command -v go >/dev/null 2>&1; then pkg install -y golang; fi
  go mod download || true
  START_CMD="go run ."
elif [ -f "Cargo.toml" ]; then
  if ! command -v cargo >/dev/null 2>&1; then pkg install -y rust; fi
  cargo build --release
  START_CMD="cargo run --release"
elif [ -f "Makefile" ]; then
  if ! command -v make >/dev/null 2>&1; then pkg install -y clang make; fi
  make
elif [ -f "index.html" ]; then
  START_CMD="python3 -m http.server $REPO_PORT --bind 127.0.0.1"
fi

echo "[4/5] Comando detectado: \${START_CMD:-'(solo clonado / sin entrypoint automático)'}"
if [ -n "$START_CMD" ]; then
  nohup bash -c "$START_CMD" > "$REPO_DIR/.termux_runner.log" 2>&1 &
  REPO_PID=$!
  echo "$REPO_PID" > "$REPO_DIR/.termux_runner.pid"
  echo "[OK] Repositorio iniciado en Termux (PID: $REPO_PID | http://127.0.0.1:$REPO_PORT | Log: $REPO_DIR/.termux_runner.log)"
fi

if [ -n "$CLOUD_WS_URL" ]; then
  echo "[5/5] Conectando enlace híbrido WebSocket con el backend en la nube..."
  cat <<'PY_HYBRID' > "$HOME/.cognitive_termux_repo_agent.py"
import asyncio, base64, hashlib, json, os, signal, ssl, struct, subprocess, urllib.request
from urllib.parse import urlparse

CLOUD_WS = os.environ["CLOUD_WS_URL"]
BASE_REPOS_DIR = os.path.join(os.path.expanduser("~"), "cognitive_repos")
ACTIVE_REPO_ID = os.environ["REPO_ID"]
ACTIVE_REPO_URL = os.environ["REPO_URL"]
ACTIVE_PORT = int(os.environ.get("REPO_PORT", "8787"))
DEVICE_ID = os.environ.get("DEVICE_ID", "termux-repo-1")
LOCAL_CPP_WS = os.environ.get("LOCAL_CPP_WS", "ws://127.0.0.1:8080/ws")

def read_log_tail(repo_id: str, lines: int = 80) -> str:
    log_path = os.path.join(BASE_REPOS_DIR, repo_id, ".termux_runner.log")
    if not os.path.exists(log_path):
        return ""
    with open(log_path, "r", encoding="utf-8", errors="replace") as f:
        return "\\n".join(f.read().splitlines()[-lines:])

def read_pid(repo_id: str):
    pid_path = os.path.join(BASE_REPOS_DIR, repo_id, ".termux_runner.pid")
    if not os.path.exists(pid_path):
        return None
    try:
        pid = int(open(pid_path).read().strip())
        os.kill(pid, 0)
        return pid
    except Exception:
        return None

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
        raise ConnectionError("Upgrade rechazado")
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
    writer.write(bytes(header) + bytes(b ^ mask[i % 4] for i, b in enumerate(payload)))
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

def handle_repo_task(msg: dict) -> dict:
    action = msg.get("action", "logs")
    repo_url = str(msg.get("repoUrl") or ACTIVE_REPO_URL)
    parts = [p for p in urlparse(repo_url).path.split("/") if p]
    repo_id = ACTIVE_REPO_ID
    if len(parts) >= 2:
        owner = parts[0]
        name = parts[1][:-4] if parts[1].endswith(".git") else parts[1]
        repo_id = f"{owner}__{name}"
    rdir = os.path.join(BASE_REPOS_DIR, repo_id)
    port = int(msg.get("port") or ACTIVE_PORT)

    if action == "logs":
        return {"repoId": repo_id, "pid": read_pid(repo_id), "port": port, "logs": read_log_tail(repo_id)}

    if action == "stop":
        pid = read_pid(repo_id)
        if pid:
            try:
                os.kill(pid, signal.SIGTERM)
            except Exception:
                pass
        return {"repoId": repo_id, "stopped": True, "pid": None, "logs": read_log_tail(repo_id)}

    if action == "probe_http":
        sub = "/" + str(msg.get("probePath") or "/").lstrip("/")
        req = urllib.request.Request(f"http://127.0.0.1:{port}{sub}", method="GET")
        with urllib.request.urlopen(req, timeout=8) as resp:
            raw = resp.read(120000).decode("utf-8", errors="replace")
            return {"status": resp.status, "contentType": resp.headers.get("Content-Type", "text/plain"), "bodyText": raw}

    if action == "clone_and_start":
        if not repo_url.startswith("https://github.com/"):
            raise ValueError("Solo URLs HTTPS de github.com permitidas")
        os.makedirs(BASE_REPOS_DIR, exist_ok=True)
        if not os.path.exists(os.path.join(rdir, ".git")):
            subprocess.check_call(["git", "clone", "--depth", "1", "--", repo_url, rdir])
        else:
            subprocess.call(["git", "-C", rdir, "pull", "--ff-only"])
        env = os.environ.copy()
        env["PORT"] = str(port)
        env["HOST"] = "127.0.0.1"
        log_f = open(os.path.join(rdir, ".termux_runner.log"), "w")
        if os.path.exists(os.path.join(rdir, "package.json")):
            subprocess.check_call(["npm", "install", "--no-audit", "--no-fund"], cwd=rdir, env=env)
            proc = subprocess.Popen(["npm", "run", "start"], cwd=rdir, env=env, stdout=log_f, stderr=log_f)
        elif os.path.exists(os.path.join(rdir, "app.py")):
            proc = subprocess.Popen(["python3", "app.py"], cwd=rdir, env=env, stdout=log_f, stderr=log_f)
        elif os.path.exists(os.path.join(rdir, "main.py")):
            proc = subprocess.Popen(["python3", "main.py"], cwd=rdir, env=env, stdout=log_f, stderr=log_f)
        elif os.path.exists(os.path.join(rdir, "index.html")):
            proc = subprocess.Popen(["python3", "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=rdir, env=env, stdout=log_f, stderr=log_f)
        else:
            raise RuntimeError("No se detectó entrypoint automático tras clonar en Termux")
        with open(os.path.join(rdir, ".termux_runner.pid"), "w") as pf:
            pf.write(str(proc.pid))
        return {"repoId": repo_id, "pid": proc.pid, "port": port, "running": True, "logs": read_log_tail(repo_id)}

    return {"error": f"Acción desconocida: {action}"}

async def main_loop():
    while True:
        try:
            r, w = await ws_connect(CLOUD_WS)
            await ws_send(w, json.dumps({
                "type": "worker_hello",
                "connected": True,
                "wsUrl": LOCAL_CPP_WS,
                "deviceLabel": DEVICE_ID,
                "capabilities": ["termux_repo_runner", "termux_cpp_ws"],
                "repoRuntime": {
                    "repoId": ACTIVE_REPO_ID,
                    "repoUrl": ACTIVE_REPO_URL,
                    "port": ACTIVE_PORT,
                    "pid": read_pid(ACTIVE_REPO_ID),
                    "running": read_pid(ACTIVE_REPO_ID) is not None,
                    "logTail": read_log_tail(ACTIVE_REPO_ID, 40)
                }
            }))
            print("[HYBRID-TERMUX] Enlace WebSocket activo con backend cloud. Esperando comandos...")
            while True:
                raw = await ws_recv(r)
                msg = json.loads(raw)
                if msg.get("type") == "repo_task_request":
                    req_id = msg.get("requestId")
                    try:
                        res = handle_repo_task(msg)
                        await ws_send(w, json.dumps({"type": "repo_task_result", "requestId": req_id, "ok": True, "payload": res}))
                    except Exception as ex:
                        await ws_send(w, json.dumps({"type": "repo_task_result", "requestId": req_id, "ok": False, "error": str(ex)}))
        except Exception as e:
            print("[HYBRID-TERMUX] Reintentando conexión en 4s:", e)
            await asyncio.sleep(4)

asyncio.run(main_loop())
PY_HYBRID
  export CLOUD_WS_URL REPO_ID REPO_URL REPO_PORT DEVICE_ID
  python3 "$HOME/.cognitive_termux_repo_agent.py"
fi
`;

    return {
      repoId,
      url: targetUrl,
      branch: safeBranch || "auto",
      deviceId: cleanDeviceId,
      port: targetPort,
      wsBridgeUrl,
      detectedStack,
      script,
    };
  }
}

export const repoRuntimeManager = new RepoRuntimeManager();
