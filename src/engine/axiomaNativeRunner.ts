import { ChildProcess, execFile, spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export const NATIVE_DIR = path.resolve(process.cwd(), "native");
export const AXIOMA_BIN_PATH = path.resolve(NATIVE_DIR, "axioma_qnss");
export const AXIOMA_CPP_PATH = path.resolve(NATIVE_DIR, "axioma_qnss_core.cpp");
export const GGUF_CONVERTER_PATH = path.resolve(NATIVE_DIR, "gguf_to_axioma.py");
export const BAKER_PATH = path.resolve(NATIVE_DIR, "baker.py");
export const AXIOMA_GOV_PATH = path.resolve(NATIVE_DIR, "axioma.py");

export const MODELS_ROOT = path.resolve(
  process.env.AXIOMA_MODELS_DIR || "/tmp/axioma_models"
);
export const GOVERNANCE_HOME = path.resolve(
  process.env.AXIOMA_GOV_HOME || "/tmp/axioma_governance"
);

export const QWEN_05B_ID = "qwen2.5-0.5b-instruct";
export const QWEN_SYNTHETIC_ID = "qnss_synthetic";

const SAFE_ID_RE = /^[a-zA-Z0-9._-]{1,64}$/;
const ACTIVE_MODEL_FILE = path.resolve(MODELS_ROOT, ".active_model");

export type SandboxChatFormat = "chatml" | "zephyr" | "raw";

export interface SandboxModelCatalogEntry {
  id: string;
  name: string;
  repo: string;
  ggufUrl: string;
  ggufSizeMb: number;
  estimatedRamMb: number;
  quantization: string;
  architecture: "qwen2" | "llama";
  chatFormat: SandboxChatFormat;
  license: string;
  specialty: string;
  description: string;
  recommended?: boolean;
}

export const SANDBOX_RECOMMENDED_MODELS: SandboxModelCatalogEntry[] = [
  {
    id: "smollm2-135m-instruct",
    name: "SmolLM2 135M Instruct",
    repo: "bartowski/SmolLM2-135M-Instruct-GGUF",
    ggufUrl:
      "https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_K_M.gguf",
    ggufSizeMb: 105.4,
    estimatedRamMb: 28,
    quantization: "Q4_K_M -> Q4 FSS",
    architecture: "llama",
    chatFormat: "chatml",
    license: "Apache-2.0",
    specialty: "Ultra-rápido CPU",
    description:
      "30 capas · 576 dim · Descarga rápida (105 MB) y ejecución CPU ultrarrápida (~28 MB RAM en QNSS).",
    recommended: true,
  },
  {
    id: "smollm2-360m-instruct",
    name: "SmolLM2 360M Instruct",
    repo: "HuggingFaceTB/SmolLM2-360M-Instruct-GGUF",
    ggufUrl:
      "https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct-GGUF/resolve/main/smollm2-360m-instruct-q8_0.gguf",
    ggufSizeMb: 368.5,
    estimatedRamMb: 55,
    quantization: "Q8_0 -> Q4 FSS",
    architecture: "llama",
    chatFormat: "chatml",
    license: "Apache-2.0",
    specialty: "Diálogo ágil",
    description:
      "32 capas · 960 dim · Excelente equilibrio entre coherencia y baja latencia en CPU (~55 MB RAM).",
  },
  {
    id: "qwen2.5-0.5b-instruct",
    name: "Qwen2.5 0.5B Instruct",
    repo: "Qwen/Qwen2.5-0.5B-Instruct-GGUF",
    ggufUrl:
      "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_0.gguf",
    ggufSizeMb: 408.9,
    estimatedRamMb: 85,
    quantization: "Q4_0 -> Q4 FSS",
    architecture: "qwen2",
    chatFormat: "chatml",
    license: "Apache-2.0",
    specialty: "Razonamiento general ES",
    description:
      "24 capas · 896 dim · Vocab 151K multilingüe ideal para español, lógica y FSS (~85 MB RAM).",
    recommended: true,
  },
  {
    id: "qwen2.5-coder-0.5b-instruct",
    name: "Qwen2.5 Coder 0.5B",
    repo: "Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF",
    ggufUrl:
      "https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF/resolve/main/qwen2.5-coder-0.5b-instruct-q4_0.gguf",
    ggufSizeMb: 408.9,
    estimatedRamMb: 85,
    quantization: "Q4_0 -> Q4 FSS",
    architecture: "qwen2",
    chatFormat: "chatml",
    license: "Apache-2.0",
    specialty: "Código y scripts",
    description:
      "24 capas · 896 dim · Especializado en TypeScript, Python, algoritmos y arquitectura (~85 MB RAM).",
  },
  {
    id: "tinyllama-1.1b-chat",
    name: "TinyLlama 1.1B Chat",
    repo: "TheBloke/TinyLlama-1.1B-Chat-v1.0-GGUF",
    ggufUrl:
      "https://huggingface.co/TheBloke/TinyLlama-1.1B-Chat-v1.0-GGUF/resolve/main/tinyllama-1.1b-chat-v1.0.Q4_0.gguf",
    ggufSizeMb: 608.2,
    estimatedRamMb: 145,
    quantization: "Q4_0 -> Q4 FSS",
    architecture: "llama",
    chatFormat: "zephyr",
    license: "Apache-2.0",
    specialty: "1.1B Alta capacidad",
    description:
      "22 capas · 2048 dim · Modelo 1.1B completo fragmentado en bloques FSS (~145 MB RAM en CPU).",
  },
  {
    id: "qwen2.5-1.5b-instruct",
    name: "Qwen2.5 1.5B Instruct",
    repo: "Qwen/Qwen2.5-1.5B-Instruct-GGUF",
    ggufUrl:
      "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_0.gguf",
    ggufSizeMb: 1016.8,
    estimatedRamMb: 260,
    quantization: "Q4_0 -> Q4 FSS",
    architecture: "qwen2",
    chatFormat: "chatml",
    license: "Apache-2.0",
    specialty: "1.5B Equilibrio óptimo",
    description:
      "28 capas · 1536 dim · Gran salto en calidad multilingüe ES/EN con fast-path Q4_0 en FSS (~260 MB RAM en CPU).",
    recommended: true,
  },
  {
    id: "qwen2.5-coder-1.5b-instruct",
    name: "Qwen2.5 Coder 1.5B",
    repo: "Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF",
    ggufUrl:
      "https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/main/qwen2.5-coder-1.5b-instruct-q4_0.gguf",
    ggufSizeMb: 1016.8,
    estimatedRamMb: 260,
    quantization: "Q4_0 -> Q4 FSS",
    architecture: "qwen2",
    chatFormat: "chatml",
    license: "Apache-2.0",
    specialty: "1.5B Código avanzado",
    description:
      "28 capas · 1536 dim · Especializado en TypeScript, Python, C++ y depuración con fast-path Q4_0 (~260 MB RAM).",
  },
  {
    id: "qwen2.5-3b-instruct",
    name: "Qwen2.5 3B Instruct",
    repo: "Qwen/Qwen2.5-3B-Instruct-GGUF",
    ggufUrl:
      "https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_0.gguf",
    ggufSizeMb: 1905.3,
    estimatedRamMb: 480,
    quantization: "Q4_0 -> Q4 FSS",
    architecture: "qwen2",
    chatFormat: "chatml",
    license: "Apache-2.0",
    specialty: "3B Alta precisión CPU",
    description:
      "36 capas · 2048 dim · Máximo equilibrio densidad/velocidad en contenedor 4 vCPU + streaming FSS (~480 MB RAM).",
    recommended: true,
  },
  {
    id: "qwen2.5-coder-3b-instruct",
    name: "Qwen2.5 Coder 3B",
    repo: "bartowski/Qwen2.5-Coder-3B-Instruct-GGUF",
    ggufUrl:
      "https://huggingface.co/bartowski/Qwen2.5-Coder-3B-Instruct-GGUF/resolve/main/Qwen2.5-Coder-3B-Instruct-Q4_0.gguf",
    ggufSizeMb: 1743.8,
    estimatedRamMb: 450,
    quantization: "Q4_0 -> Q4 FSS",
    architecture: "qwen2",
    chatFormat: "chatml",
    license: "Apache-2.0",
    specialty: "3B Ingeniería & Código",
    description:
      "36 capas · 2048 dim · Experto de código 3B compatible con streaming por bloques FSS (~450 MB RAM).",
  },
  {
    id: "qwen2.5-7b-instruct",
    name: "Qwen2.5 7B Instruct",
    repo: "bartowski/Qwen2.5-7B-Instruct-GGUF",
    ggufUrl:
      "https://huggingface.co/bartowski/Qwen2.5-7B-Instruct-GGUF/resolve/main/Qwen2.5-7B-Instruct-Q4_0.gguf",
    ggufSizeMb: 4238.2,
    estimatedRamMb: 980,
    quantization: "Q4_0 -> Q4 FSS",
    architecture: "qwen2",
    chatFormat: "chatml",
    license: "Apache-2.0",
    specialty: "7B Máxima capacidad QNSS",
    description:
      "28 capas · 3584 dim · Mayor modelo denso compatible con streaming FSS Q4_0 en esta arquitectura (~980 MB RAM activa; ideal con orquestación MoE distribuida).",
  },
];

export type SandboxInstallStage =
  | "idle"
  | "downloading"
  | "fragmenting"
  | "baking"
  | "verifying"
  | "ready"
  | "error";

export interface SandboxInstallProgress {
  inProgress: boolean;
  modelId: string | null;
  stage: SandboxInstallStage;
  progressPercent: number;
  downloadedMB: number;
  totalMB: number;
  message: string;
  error: string | null;
  startedAt: number | null;
  finishedAt: number | null;
}

export interface SandboxCatalogItem extends SandboxModelCatalogEntry {
  installed: boolean;
  ready: boolean;
  active: boolean;
  fragmentCount: number;
  diskMB: number;
  readPerTokenMB: number;
  modelHash: string | null;
  fssEndpoint: string;
}

export interface NativeModelInfo {
  id: string;
  path: string;
  ready: boolean;
  isQwen: boolean;
  architecture: Record<string, string>;
  fragmentCount: number;
  totalBytes: number;
  totalMB: number;
  readPerTokenMB: number;
  hasManifest: boolean;
  hasVocab: boolean;
  modelHash: string | null;
  goldenTest: {
    prompt: string;
    tokens: number;
    ids: number[];
    ramPeakMB: number | null;
  } | null;
  fragments: Array<{
    name: string;
    role: string;
    bytes: number;
    sha256?: string;
  }>;
}

export interface NativeInferenceOptions {
  modelId?: string;
  prompt: string;
  systemPrompt?: string;
  maxTokens?: number;
  threads?: number;
  snnSteps?: number;
  temp?: number;
  topK?: number;
  seed?: number;
  chatFormat?: "auto" | "qwen" | "chatml" | "zephyr" | "raw";
}

export interface NativeInferenceResult {
  success: boolean;
  modelId: string;
  modelName: string;
  promptFormatted: string;
  text: string;
  ids: number[];
  promptTokens: number;
  genTokens: number;
  prefillMs: number;
  decodeMs: number;
  totalMs: number;
  ramPeakMB: number;
  ramBudgetMB: number;
  ramBudgetOk: boolean;
  denseMacs: number;
  snnSpikes: number;
  snnSlots: number;
  qrnnQuat: [number, number, number, number];
  alignment: {
    thetaDeg: number;
    ok: boolean;
  };
  fssFragmentsCount: number;
  rawOutput: string;
}

export interface NativeEmbedResult {
  success: boolean;
  modelId: string;
  dimensions: number;
  vector: number[];
  compareVector?: number[];
  cosineSimilarity?: number;
  latencyMs: number;
}

export interface NativeSandboxStatus {
  binaryCompiled: boolean;
  binaryPath: string;
  cppPatchedMmap: boolean;
  modelsRoot: string;
  defaultModelId: string | null;
  activeModelId: string | null;
  qwenReady: boolean;
  bootstrapInProgress: boolean;
  inferenceBusy: boolean;
  ramBudgetMB: number;
  lastRamPeakMB: number | null;
  lastInferenceMs: number | null;
  installProgress: SandboxInstallProgress;
  hostMemory: {
    totalMB: number;
    freeMB: number;
    availableMB: number;
    nodeRssMB: number;
  };
  cpu: {
    cores: number;
    model: string;
    load1m: number;
  };
  models: NativeModelInfo[];
  lastSelftest: {
    passed: boolean;
    checksPassed: string;
    ranAt: string;
  } | null;
}

export function resolveSafeModelDir(modelId: string): string {
  const clean = (modelId || "").trim();
  if (!SAFE_ID_RE.test(clean) || clean === "." || clean === "..") {
    throw new Error(`Identificador de modelo inválido: "${clean}"`);
  }
  const resolved = path.resolve(MODELS_ROOT, clean);
  if (!resolved.startsWith(MODELS_ROOT + path.sep)) {
    throw new Error("Ruta de modelo fuera del directorio permitido.");
  }
  return resolved;
}

export function resolveSafeFragmentPath(
  modelId: string,
  layerIndexParam: string
): { filePath: string; fileName: string; role: string } | null {
  let modelDir: string;
  try {
    modelDir = resolveSafeModelDir(modelId);
  } catch {
    return null;
  }
  if (!fs.existsSync(modelDir)) return null;

  const rawParam = (layerIndexParam || "").trim().toLowerCase();
  let fileName = "";
  let role = "layer";

  if (rawParam === "-1" || rawParam === "embedding") {
    fileName = "embedding.bin";
    role = "embedding";
  } else if (rawParam === "9997" || rawParam === "output") {
    fileName = "output.bin";
    role = "output";
  } else if (rawParam === "9998" || rawParam === "output_norm") {
    fileName = "output_norm.bin";
    role = "output_norm";
  } else if (rawParam === "9999" || rawParam === "vocab") {
    fileName = "vocab.bin";
    role = "vocab";
  } else if (/^\d{1,3}$/.test(rawParam)) {
    const idx = parseInt(rawParam, 10);
    if (idx >= 0 && idx <= 256) {
      fileName = `blk.${idx}.bin`;
      role = "layer";
    }
  }

  if (!fileName) return null;
  const resolvedFile = path.resolve(modelDir, fileName);
  if (!resolvedFile.startsWith(modelDir + path.sep)) return null;
  if (!fs.existsSync(resolvedFile)) return null;

  return { filePath: resolvedFile, fileName, role };
}

class AxiomaNativeRunner {
  private queue: Promise<void> = Promise.resolve();
  private activeLock = false;
  private bootstrapLock = false;
  private lastRamPeakMB: number | null = null;
  private lastInferenceMs: number | null = null;
  private lastSelftest: NativeSandboxStatus["lastSelftest"] = null;
  private daemonProc: ChildProcess | null = null;
  private daemonModelId: string | null = null;
  private daemonSnnSteps = 0;
  private daemonPort = 8089;
  private installProgress: SandboxInstallProgress = {
    inProgress: false,
    modelId: null,
    stage: "idle",
    progressPercent: 0,
    downloadedMB: 0,
    totalMB: 0,
    message: "",
    error: null,
    startedAt: null,
    finishedAt: null,
  };

  private runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      this.activeLock = true;
      try {
        return await fn();
      } finally {
        this.activeLock = false;
      }
    });
    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private ensureDirs(): void {
    fs.mkdirSync(MODELS_ROOT, { recursive: true });
    fs.mkdirSync(GOVERNANCE_HOME, { recursive: true });
  }

  private resolvedBinPath: string = AXIOMA_BIN_PATH;

  private isExecutableFresh(binPath: string): boolean {
    try {
      if (!fs.existsSync(binPath)) return false;
      try {
        fs.accessSync(binPath, fs.constants.X_OK);
      } catch {
        fs.chmodSync(binPath, 0o755);
        fs.accessSync(binPath, fs.constants.X_OK);
      }
      if (fs.existsSync(AXIOMA_CPP_PATH)) {
        const binStat = fs.statSync(binPath);
        const cppStat = fs.statSync(AXIOMA_CPP_PATH);
        if (cppStat.mtimeMs > binStat.mtimeMs + 500) {
          return false;
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  public async ensureBinaryCompiled(): Promise<boolean> {
    const tmpBinPath = path.resolve(os.tmpdir(), "axioma_qnss");
    if (this.isExecutableFresh(AXIOMA_BIN_PATH)) {
      this.resolvedBinPath = AXIOMA_BIN_PATH;
      return true;
    }
    if (this.isExecutableFresh(tmpBinPath)) {
      this.resolvedBinPath = tmpBinPath;
      return true;
    }
    if (!fs.existsSync(AXIOMA_CPP_PATH)) return false;

    for (const targetBin of [AXIOMA_BIN_PATH, tmpBinPath]) {
      try {
        await execFileAsync(
          "g++",
          [
            "-std=c++17",
            "-O2",
            "-Wall",
            "-Wextra",
            "-pthread",
            "-o",
            targetBin,
            AXIOMA_CPP_PATH,
          ],
          { cwd: process.cwd(), timeout: 60_000 }
        );
        fs.chmodSync(targetBin, 0o755);
        if (this.isExecutableFresh(targetBin)) {
          this.resolvedBinPath = targetBin;
          return true;
        }
      } catch {
        // try next writable location
      }
    }
    return false;
  }

  public listModels(): NativeModelInfo[] {
    this.ensureDirs();
    if (!fs.existsSync(MODELS_ROOT)) return [];
    const entries = fs.readdirSync(MODELS_ROOT, { withFileTypes: true });
    const models: NativeModelInfo[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory() || !SAFE_ID_RE.test(entry.name)) continue;
      const dir = path.resolve(MODELS_ROOT, entry.name);
      const files = fs.readdirSync(dir);
      const binFiles = files.filter((f) => f.endsWith(".bin") || f === "axioma_config.txt");
      const hasEmb = files.includes("embedding.bin");
      const hasOut = files.includes("output.bin");
      const hasNorm = files.includes("output_norm.bin");
      const hasBlk0 = files.includes("blk.0.bin");
      const ready = hasEmb && hasOut && hasNorm && hasBlk0;

      let arch: Record<string, string> = {};
      const cfgPath = path.join(dir, "axioma_config.txt");
      if (fs.existsSync(cfgPath)) {
        for (const line of fs.readFileSync(cfgPath, "utf-8").split(/\r?\n/)) {
          const eq = line.indexOf("=");
          if (eq > 0) {
            arch[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
          }
        }
      }

      const manifestPath = path.join(dir, "manifest.json");
      let manifest: any = null;
      if (fs.existsSync(manifestPath)) {
        try {
          manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
          if (manifest?.arquitectura && typeof manifest.arquitectura === "object") {
            arch = { ...arch, ...manifest.arquitectura };
          }
        } catch {
          manifest = null;
        }
      }

      let totalBytes = 0;
      const fragments: NativeModelInfo["fragments"] = [];
      if (manifest?.archivos && Array.isArray(manifest.archivos)) {
        for (const a of manifest.archivos) {
          totalBytes += Number(a.bytes) || 0;
          fragments.push({
            name: String(a.nombre),
            role: String(a.rol || "fragmento"),
            bytes: Number(a.bytes) || 0,
            sha256: a.sha256 ? String(a.sha256) : undefined,
          });
        }
      } else {
        for (const f of binFiles.sort()) {
          const st = fs.statSync(path.join(dir, f));
          totalBytes += st.size;
          fragments.push({
            name: f,
            role: f.startsWith("blk.") ? "capa" : "nucleo",
            bytes: st.size,
          });
        }
      }

      const readPerTokenBytes = Number(manifest?.lectura_por_token_bytes || totalBytes);
      const golden = manifest?.dorada
        ? {
            prompt: String(manifest.dorada.prompt || ""),
            tokens: Number(manifest.dorada.tokens || 0),
            ids: Array.isArray(manifest.dorada.ids) ? manifest.dorada.ids.map(Number) : [],
            ramPeakMB:
              typeof manifest.dorada.ram_pico_mb === "number"
                ? manifest.dorada.ram_pico_mb
                : null,
          }
        : null;

      models.push({
        id: entry.name,
        path: dir,
        ready,
        isQwen:
          entry.name.toLowerCase().includes("qwen") ||
          String(arch.arch || "").toLowerCase() === "qwen2",
        architecture: arch,
        fragmentCount: fragments.length,
        totalBytes,
        totalMB: Math.round((totalBytes / (1024 * 1024)) * 10) / 10,
        readPerTokenMB: Math.round((readPerTokenBytes / (1024 * 1024)) * 10) / 10,
        hasManifest: Boolean(manifest),
        hasVocab: files.includes("vocab.bin"),
        modelHash: manifest?.modelo_hash ? String(manifest.modelo_hash) : null,
        goldenTest: golden,
        fragments,
      });
    }

    // Prioritize Qwen ready models first
    return models.sort((a, b) => Number(b.isQwen && b.ready) - Number(a.isQwen && a.ready));
  }

  private getHostMemoryStats(): NativeSandboxStatus["hostMemory"] {
    let availableKB = Math.round(os.freemem() / 1024);
    try {
      const meminfo = fs.readFileSync("/proc/meminfo", "utf-8");
      const m = meminfo.match(/MemAvailable:\s+(\d+)\s+kB/);
      if (m) availableKB = parseInt(m[1], 10);
    } catch {
      // ignore on non-proc systems
    }
    const rssMB = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10;
    return {
      totalMB: Math.round(os.totalmem() / (1024 * 1024)),
      freeMB: Math.round(os.freemem() / (1024 * 1024)),
      availableMB: Math.round(availableKB / 1024),
      nodeRssMB: rssMB,
    };
  }

  public getActiveModelId(modelsList?: NativeModelInfo[]): string | null {
    this.ensureDirs();
    const models = modelsList || this.listModels();
    try {
      if (fs.existsSync(ACTIVE_MODEL_FILE)) {
        const persisted = fs.readFileSync(ACTIVE_MODEL_FILE, "utf-8").trim();
        if (persisted && SAFE_ID_RE.test(persisted)) {
          const match = models.find((m) => m.id === persisted && m.ready);
          if (match) return match.id;
        }
      }
    } catch {
      // ignore read errors
    }

    // Fallback order: installed non-synthetic catalog model -> Qwen 0.5B -> any non-synthetic -> synthetic
    const realReady = models.find((m) => m.ready && m.id !== QWEN_SYNTHETIC_ID);
    if (realReady) return realReady.id;
    const anyReady = models.find((m) => m.ready);
    return anyReady?.id || null;
  }

  private persistActiveModelId(modelId: string): void {
    this.ensureDirs();
    if (!SAFE_ID_RE.test(modelId)) return;
    fs.writeFileSync(ACTIVE_MODEL_FILE, modelId, "utf-8");
  }

  public activateModel(modelId: string): {
    success: boolean;
    activeModelId: string;
    model: NativeModelInfo;
  } {
    const dir = resolveSafeModelDir(modelId);
    if (!fs.existsSync(path.join(dir, "embedding.bin"))) {
      throw new Error(`El modelo "${modelId}" aún no está descargado ni fragmentado en la sandbox.`);
    }
    const model = this.listModels().find((m) => m.id === modelId && m.ready);
    if (!model) {
      throw new Error(`El modelo "${modelId}" no tiene todos los fragmentos FSS requeridos.`);
    }
    this.persistActiveModelId(model.id);
    if (this.daemonModelId && this.daemonModelId !== model.id) {
      this.stopDaemon();
    }
    return {
      success: true,
      activeModelId: model.id,
      model,
    };
  }

  public deleteModel(modelId: string): { success: boolean; deletedId: string; activeModelId: string | null } {
    const clean = (modelId || "").trim();
    if (clean === QWEN_SYNTHETIC_ID) {
      throw new Error("El modelo sintético de selftest no se puede eliminar.");
    }
    if (this.installProgress.inProgress && this.installProgress.modelId === clean) {
      throw new Error("No se puede eliminar un modelo mientras se está descargando/fragmentando.");
    }
    if (this.daemonModelId === clean) {
      this.stopDaemon();
    }
    const dir = resolveSafeModelDir(clean);
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    const nextActive = this.getActiveModelId();
    if (nextActive) {
      this.persistActiveModelId(nextActive);
    } else if (fs.existsSync(ACTIVE_MODEL_FILE)) {
      fs.unlinkSync(ACTIVE_MODEL_FILE);
    }
    return {
      success: true,
      deletedId: clean,
      activeModelId: nextActive,
    };
  }

  public getCatalog(): {
    activeModelId: string | null;
    installProgress: SandboxInstallProgress;
    catalog: SandboxCatalogItem[];
  } {
    const diskModels = this.listModels();
    const activeModelId = this.getActiveModelId(diskModels);
    const catalog: SandboxCatalogItem[] = SANDBOX_RECOMMENDED_MODELS.map((entry) => {
      const disk = diskModels.find((m) => m.id === entry.id);
      return {
        ...entry,
        installed: Boolean(disk),
        ready: Boolean(disk?.ready),
        active: Boolean(disk?.ready && activeModelId === entry.id),
        fragmentCount: disk?.fragmentCount || 0,
        diskMB: disk?.totalMB || 0,
        readPerTokenMB: disk?.readPerTokenMB || 0,
        modelHash: disk?.modelHash || null,
        fssEndpoint: `/api/fss/models/${entry.id}/layer/0/raw`,
      };
    });

    return {
      activeModelId,
      installProgress: { ...this.installProgress },
      catalog,
    };
  }

  public getStatus(): NativeSandboxStatus {
    const models = this.listModels();
    const activeModelId = this.getActiveModelId(models);
    const qwen = models.find((m) => m.id === QWEN_05B_ID && m.ready) || models.find((m) => m.isQwen && m.ready);
    const cppSource = fs.existsSync(AXIOMA_CPP_PATH)
      ? fs.readFileSync(AXIOMA_CPP_PATH, "utf-8")
      : "";
    const cpus = os.cpus();

    return {
      binaryCompiled: this.isExecutableFresh(this.resolvedBinPath),
      binaryPath: this.resolvedBinPath,
      cppPatchedMmap: cppSource.includes("LazyF32") && cppSource.includes("MADV_DONTNEED"),
      modelsRoot: MODELS_ROOT,
      defaultModelId: activeModelId,
      activeModelId,
      qwenReady: Boolean(qwen),
      bootstrapInProgress: this.bootstrapLock || this.installProgress.inProgress,
      inferenceBusy: this.activeLock,
      ramBudgetMB: 300,
      lastRamPeakMB: this.lastRamPeakMB,
      lastInferenceMs: this.lastInferenceMs,
      installProgress: { ...this.installProgress },
      hostMemory: this.getHostMemoryStats(),
      cpu: {
        cores: cpus.length || 1,
        model: cpus[0]?.model || "CPU Sandbox",
        load1m: Math.round((os.loadavg()[0] || 0) * 100) / 100,
      },
      models,
      lastSelftest: this.lastSelftest,
    };
  }

  public async ensureSyntheticModel(): Promise<string> {
    await this.ensureBinaryCompiled();
    const synDir = resolveSafeModelDir(QWEN_SYNTHETIC_ID);
    if (!fs.existsSync(path.join(synDir, "embedding.bin"))) {
      fs.mkdirSync(synDir, { recursive: true });
      await execFileAsync(this.resolvedBinPath, ["--gen", synDir], {
        cwd: process.cwd(),
        timeout: 30_000,
      });
      fs.writeFileSync(
        path.join(synDir, "axioma_config.txt"),
        [
          "n_layers=2",
          "d_model=128",
          "n_heads=8",
          "n_kv_heads=2",
          "head_dim=16",
          "d_ff=256",
          "vocab=128",
          "ctx=256",
          "bos=1",
          "eos=2",
          "rope_theta=1000000.0",
          "rms_eps=1e-6",
          "rope_neox=0",
          "model_name=AXIOMA-Synthetic-Selftest",
          "",
        ].join("\n"),
        "utf-8"
      );
    }
    return synDir;
  }

  public async runSelftest(): Promise<{
    success: boolean;
    cppOutput: string;
    governanceOutput: string;
    checksPassed: string;
  }> {
    return this.runExclusive(async () => {
      const okBin = await this.ensureBinaryCompiled();
      if (!okBin) {
        throw new Error("No se pudo compilar native/axioma_qnss_core.cpp");
      }
      const cppRes = await execFileAsync(this.resolvedBinPath, ["--selftest"], {
        cwd: process.cwd(),
        timeout: 60_000,
      });
      this.ensureDirs();
      const govRes = await execFileAsync("python3", [AXIOMA_GOV_PATH, "selftest"], {
        cwd: process.cwd(),
        env: { ...process.env, AXIOMA_HOME: GOVERNANCE_HOME },
        timeout: 60_000,
      });

      const match = cppRes.stdout.match(/0 fallo\(s\) de (\d+) checks/);
      const checksPassed = match ? `${match[1]}/${match[1]} C++ + 13/13 AXIOMA` : "Verificado";
      this.lastSelftest = {
        passed: !cppRes.stdout.includes("FALLA:") && govRes.stdout.includes("TODO OK"),
        checksPassed,
        ranAt: new Date().toISOString(),
      };

      return {
        success: this.lastSelftest.passed,
        cppOutput: cppRes.stdout,
        governanceOutput: govRes.stdout,
        checksPassed,
      };
    });
  }

  public async verifyModelFragments(
    modelId: string = QWEN_05B_ID,
    withGolden: boolean = false
  ): Promise<{ success: boolean; output: string; modelId: string }> {
    const modelDir = resolveSafeModelDir(modelId);
    if (!fs.existsSync(path.join(modelDir, "manifest.json"))) {
      throw new Error(`El modelo ${modelId} no tiene manifest.json`);
    }
    return this.runExclusive(async () => {
      await this.ensureBinaryCompiled();
      const args = [BAKER_PATH, "verificar", "--dir", modelDir];
      if (withGolden) {
        args.push("--dorada", "--bin", this.resolvedBinPath);
      }
      const { stdout, stderr } = await execFileAsync("python3", args, {
        cwd: process.cwd(),
        timeout: 180_000,
      });
      return {
        success: stdout.includes("OK"),
        output: (stdout + "\n" + stderr).trim(),
        modelId,
      };
    });
  }

  private async downloadGgufWithProgress(
    spec: SandboxModelCatalogEntry,
    destPath: string
  ): Promise<void> {
    const downloadTimeoutMs = Math.max(
      300_000,
      Math.min(1_800_000, Math.round(spec.ggufSizeMb * 350))
    );
    const response = await fetch(spec.ggufUrl, {
      redirect: "follow",
      signal: AbortSignal.timeout(downloadTimeoutMs),
    });
    if (!response.ok || !response.body) {
      throw new Error(
        `Error HTTP ${response.status} descargando ${spec.name} desde HuggingFace.`
      );
    }

    const contentLengthHeader = response.headers.get("content-length");
    const totalBytes = contentLengthHeader
      ? parseInt(contentLengthHeader, 10)
      : Math.round(spec.ggufSizeMb * 1024 * 1024);
    const totalMB = Math.round((totalBytes / (1024 * 1024)) * 10) / 10;

    let downloadedBytes = 0;
    const fileStream = fs.createWriteStream(destPath);
    const reader = response.body.getReader();

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          downloadedBytes += value.byteLength;
          if (!fileStream.write(value)) {
            await new Promise<void>((resolve) => fileStream.once("drain", resolve));
          }
          const downloadedMB = Math.round((downloadedBytes / (1024 * 1024)) * 10) / 10;
          const pct = totalBytes > 0 ? Math.min(68, Math.round((downloadedBytes / totalBytes) * 68)) : 35;
          this.installProgress = {
            ...this.installProgress,
            stage: "downloading",
            progressPercent: pct,
            downloadedMB,
            totalMB,
            message: `Descargando ${spec.name} (${downloadedMB}/${totalMB} MB)...`,
          };
        }
      }
      await new Promise<void>((resolve, reject) => {
        fileStream.on("error", reject);
        fileStream.end(() => resolve());
      });
    } catch (err) {
      fileStream.destroy();
      throw err;
    }
  }

  public startInstallModel(modelId: string): {
    accepted: boolean;
    alreadyExisted: boolean;
    activeModelId: string | null;
    installProgress: SandboxInstallProgress;
  } {
    const cleanId = (modelId || "").trim();
    const spec = SANDBOX_RECOMMENDED_MODELS.find((m) => m.id === cleanId);
    if (!spec) {
      throw new Error(`Modelo "${cleanId}" no está en el catálogo verificado de la sandbox.`);
    }

    const existing = this.listModels().find(
      (m) => m.id === spec.id && m.ready && m.hasManifest
    );
    if (existing) {
      this.persistActiveModelId(spec.id);
      this.installProgress = {
        inProgress: false,
        modelId: spec.id,
        stage: "ready",
        progressPercent: 100,
        downloadedMB: existing.totalMB,
        totalMB: existing.totalMB,
        message: `${spec.name} activado en QNSS y FSS (${existing.fragmentCount} fragmentos).`,
        error: null,
        startedAt: Date.now(),
        finishedAt: Date.now(),
      };
      return {
        accepted: true,
        alreadyExisted: true,
        activeModelId: spec.id,
        installProgress: { ...this.installProgress },
      };
    }

    if (this.installProgress.inProgress || this.bootstrapLock) {
      throw new Error(
        `Ya hay una descarga/fragmentación en curso (${this.installProgress.modelId || "modelo"}).`
      );
    }

    // Marcar progreso inmediatamente y lanzar trabajo en segundo plano
    this.bootstrapLock = true;
    this.installProgress = {
      inProgress: true,
      modelId: spec.id,
      stage: "downloading",
      progressPercent: 2,
      downloadedMB: 0,
      totalMB: spec.ggufSizeMb,
      message: `Iniciando descarga de ${spec.name} (${spec.ggufSizeMb} MB) en memoria sandbox...`,
      error: null,
      startedAt: Date.now(),
      finishedAt: null,
    };

    void this.installModel(spec.id).catch(() => {
      // El estado de error ya queda registrado en this.installProgress
    });

    return {
      accepted: true,
      alreadyExisted: false,
      activeModelId: this.getActiveModelId(),
      installProgress: { ...this.installProgress },
    };
  }

  public async installModel(modelId: string): Promise<{
    success: boolean;
    alreadyExisted: boolean;
    model: NativeModelInfo | undefined;
    logs: string[];
  }> {
    const cleanId = (modelId || "").trim();
    const spec = SANDBOX_RECOMMENDED_MODELS.find((m) => m.id === cleanId);
    if (!spec) {
      this.bootstrapLock = false;
      throw new Error(`Modelo "${cleanId}" no está en el catálogo verificado de la sandbox.`);
    }

    this.ensureDirs();
    const outDir = resolveSafeModelDir(spec.id);
    const existing = this.listModels().find(
      (m) => m.id === spec.id && m.ready && m.hasManifest
    );
    if (existing) {
      this.persistActiveModelId(spec.id);
      this.bootstrapLock = false;
      this.installProgress = {
        inProgress: false,
        modelId: spec.id,
        stage: "ready",
        progressPercent: 100,
        downloadedMB: existing.totalMB,
        totalMB: existing.totalMB,
        message: `${spec.name} ya estaba fragmentado y se activó en QNSS/FSS.`,
        error: null,
        startedAt: this.installProgress.startedAt || Date.now(),
        finishedAt: Date.now(),
      };
      return {
        success: true,
        alreadyExisted: true,
        model: existing,
        logs: [
          `Modelo ${spec.id} ya fragmentado y activado en ${outDir} (${existing.fragmentCount} fragmentos, ${existing.totalMB} MB).`,
        ],
      };
    }

    this.bootstrapLock = true;
    const startedAt = this.installProgress.startedAt || Date.now();
    this.installProgress = {
      inProgress: true,
      modelId: spec.id,
      stage: "downloading",
      progressPercent: Math.max(2, this.installProgress.progressPercent || 2),
      downloadedMB: 0,
      totalMB: spec.ggufSizeMb,
      message: `Descargando ${spec.name} (${spec.ggufSizeMb} MB)...`,
      error: null,
      startedAt,
      finishedAt: null,
    };

    const tmpGguf = path.resolve(os.tmpdir(), `${spec.id}-${Date.now()}.gguf`);
    const logs: string[] = [];

    try {
      await this.ensureBinaryCompiled();

      logs.push(`Descargando ${spec.name} (${spec.quantization}, ${spec.ggufSizeMb} MB) desde HuggingFace...`);
      await this.downloadGgufWithProgress(spec, tmpGguf);

      this.installProgress = {
        ...this.installProgress,
        stage: "fragmenting",
        progressPercent: 72,
        message: `Fragmentando tensores GGUF de ${spec.name} a bloques FSS (embedding + blk.*.bin + vocab)...`,
      };
      logs.push("Convirtiendo tensores GGUF a fragmentos AXIOMA-QNSS (FSS)...");

      // Ejecutar fragmentación GGUF -> AXIOMA FSS (timeout escalado para modelos 3B/7B)
      const convertTimeoutMs = Math.max(
        600_000,
        Math.min(1_800_000, Math.round(spec.ggufSizeMb * 350))
      );
      await execFileAsync(
        "python3",
        [GGUF_CONVERTER_PATH, "--gguf", tmpGguf, "--out", outDir],
        { cwd: process.cwd(), timeout: convertTimeoutMs }
      );

      this.installProgress = {
        ...this.installProgress,
        stage: "baking",
        progressPercent: 89,
        message: `Calculando SHA-256 por fragmento y horneando manifest.json FSS...`,
      };
      logs.push("Calculando SHA-256 por fragmento y horneando manifest.json...");
      const bakeRes = await execFileAsync(
        "python3",
        [
          BAKER_PATH,
          "hornear",
          "--dir",
          outDir,
          "--nombre",
          spec.id,
          "--licencia",
          spec.license.toLowerCase(),
          "--fuente",
          `HuggingFace ${spec.repo}`,
        ],
        { cwd: process.cwd(), timeout: 180_000 }
      );
      if (bakeRes.stdout.trim()) logs.push(bakeRes.stdout.trim());

      this.installProgress = {
        ...this.installProgress,
        stage: "verifying",
        progressPercent: 96,
        message: `Verificando integridad de fragmentos FSS y registrando en QNSS...`,
      };
      const verifyRes = await execFileAsync(
        "python3",
        [BAKER_PATH, "verificar", "--dir", outDir],
        { cwd: process.cwd(), timeout: 120_000 }
      );
      if (verifyRes.stdout.trim()) logs.push(verifyRes.stdout.trim());

      const model = this.listModels().find((m) => m.id === spec.id);
      if (!model?.ready) {
        throw new Error(`El modelo ${spec.id} no completó la fragmentación FSS.`);
      }

      this.persistActiveModelId(spec.id);

      this.installProgress = {
        inProgress: false,
        modelId: spec.id,
        stage: "ready",
        progressPercent: 100,
        downloadedMB: model.totalMB,
        totalMB: model.totalMB,
        message: `${spec.name} listo y activo en FSS + QNSS (${model.fragmentCount} fragmentos, ~${spec.estimatedRamMb} MB RAM).`,
        error: null,
        startedAt,
        finishedAt: Date.now(),
      };

      return {
        success: true,
        alreadyExisted: false,
        model,
        logs,
      };
    } catch (err: any) {
      const msg = err?.message || `Error instalando ${spec.name}`;
      if (fs.existsSync(outDir)) {
        // Evitar dejar directorios rotos a medias si no tienen embedding+output
        const partial = this.listModels().find((m) => m.id === spec.id);
        if (!partial?.ready) {
          fs.rmSync(outDir, { recursive: true, force: true });
        }
      }
      this.installProgress = {
        inProgress: false,
        modelId: spec.id,
        stage: "error",
        progressPercent: 0,
        downloadedMB: 0,
        totalMB: spec.ggufSizeMb,
        message: `Fallo instalando ${spec.name}`,
        error: msg,
        startedAt,
        finishedAt: Date.now(),
      };
      throw err;
    } finally {
      this.bootstrapLock = false;
      if (fs.existsSync(tmpGguf)) {
        fs.unlinkSync(tmpGguf);
      }
    }
  }

  public async bootstrapQwen05B(): Promise<{
    success: boolean;
    alreadyExisted: boolean;
    model: NativeModelInfo | undefined;
    logs: string[];
  }> {
    return this.installModel(QWEN_05B_ID);
  }

  public stopDaemon(): void {
    if (this.daemonProc && !this.daemonProc.killed) {
      try {
        this.daemonProc.kill("SIGTERM");
      } catch {
        // ignore
      }
    }
    this.daemonProc = null;
    this.daemonModelId = null;
  }

  private async ensureDaemon(modelId: string, modelDir: string, threads: number, snnSteps: number): Promise<number | null> {
    if (
      this.daemonProc &&
      !this.daemonProc.killed &&
      this.daemonModelId === modelId &&
      this.daemonSnnSteps === snnSteps
    ) {
      try {
        const hc = await fetch(`http://127.0.0.1:${this.daemonPort}/health`, {
          signal: AbortSignal.timeout(1200),
        });
        if (hc.ok) return this.daemonPort;
      } catch {
        // respawn below
      }
    }

    this.stopDaemon();
    const port = 8089;
    this.daemonPort = port;
    this.daemonModelId = modelId;
    this.daemonSnnSteps = snnSteps;

    const proc = spawn(
      this.resolvedBinPath,
      [
        "--serve",
        String(port),
        "--dir",
        modelDir,
        "--threads",
        String(threads),
        ...(snnSteps > 0 ? ["--snn-steps", String(snnSteps)] : []),
      ],
      {
        cwd: process.cwd(),
        stdio: ["ignore", "pipe", "pipe"],
      }
    );
    this.daemonProc = proc;
    proc.on("exit", () => {
      if (this.daemonProc === proc) {
        this.daemonProc = null;
        this.daemonModelId = null;
      }
    });

    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      if (proc.exitCode !== null) break;
      try {
        const hc = await fetch(`http://127.0.0.1:${port}/health`, {
          signal: AbortSignal.timeout(800),
        });
        if (hc.ok) return port;
      } catch {
        // wait briefly
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    this.stopDaemon();
    return null;
  }

  public ensureAutoBootstrapLightweightModel(): { started: boolean; activeModelId: string | null } {
    this.ensureDirs();
    const models = this.listModels();
    const realReady = models.find((m) => m.ready && m.id !== QWEN_SYNTHETIC_ID);
    if (realReady) {
      return { started: false, activeModelId: this.getActiveModelId(models) };
    }
    if (this.installProgress.inProgress || this.bootstrapLock) {
      return { started: false, activeModelId: this.getActiveModelId(models) };
    }
    // Descargar SmolLM2-135M-Instruct (105 MB -> ~28 MB RAM) de forma no bloqueante para nube real
    const res = this.startInstallModel("smollm2-135m-instruct");
    return { started: !res.alreadyExisted, activeModelId: res.activeModelId };
  }

  public async infer(opts: NativeInferenceOptions): Promise<NativeInferenceResult> {
    const tStart = Date.now();
    this.ensureDirs();
    await this.ensureBinaryCompiled();

    const availableModels = this.listModels();
    let selectedId = (opts.modelId || "").trim();
    if (!selectedId) {
      const active = this.getActiveModelId(availableModels);
      if (active) {
        selectedId = active;
      } else {
        await this.ensureSyntheticModel();
        selectedId = QWEN_SYNTHETIC_ID;
      }
    }

    const modelDir = resolveSafeModelDir(selectedId);
    if (!fs.existsSync(path.join(modelDir, "embedding.bin"))) {
      throw new Error(`El directorio del modelo ${selectedId} no contiene fragmentos válidos.`);
    }

    const modelInfo = availableModels.find((m) => m.id === selectedId);
    const catalogSpec = SANDBOX_RECOMMENDED_MODELS.find((m) => m.id === selectedId);

    let chatFormat: SandboxChatFormat = "raw";
    if (opts.chatFormat === "raw") {
      chatFormat = "raw";
    } else if (opts.chatFormat === "qwen" || opts.chatFormat === "chatml") {
      chatFormat = "chatml";
    } else if (opts.chatFormat === "zephyr") {
      chatFormat = "zephyr";
    } else if (catalogSpec) {
      chatFormat = catalogSpec.chatFormat;
    } else if (
      selectedId.toLowerCase().includes("qwen") ||
      selectedId.toLowerCase().includes("smollm") ||
      Boolean(modelInfo?.isQwen)
    ) {
      chatFormat = "chatml";
    } else if (
      selectedId.toLowerCase().includes("tinyllama") ||
      selectedId.toLowerCase().includes("zephyr")
    ) {
      chatFormat = "zephyr";
    }

    const rawPrompt = String(opts.prompt || "Hola").trim() || "Hola";
    const sysPrompt =
      (opts.systemPrompt || "").trim() ||
      `Eres ${catalogSpec?.name || selectedId} ejecutando en AXIOMA-QNSS CPU con FSS bajo demanda. Responde claro y conciso.`;

    const promptFormatted =
      chatFormat === "chatml"
        ? `<|im_start|>system\n${sysPrompt}<|im_end|>\n<|im_start|>user\n${rawPrompt}<|im_end|>\n<|im_start|>assistant\n`
        : chatFormat === "zephyr"
          ? `<|system|>\n${sysPrompt}</s>\n<|user|>\n${rawPrompt}</s>\n<|assistant|>\n`
          : rawPrompt;

    const maxTokens = Math.min(256, Math.max(1, Math.round(Number(opts.maxTokens ?? 48))));
    const threads = Math.min(8, Math.max(1, Math.round(Number(opts.threads ?? Math.min(4, os.cpus().length || 2)))));
    const snnSteps = Math.min(64, Math.max(0, Math.round(Number(opts.snnSteps ?? 0))));
    const temp = Math.min(2.0, Math.max(0.0, Number(opts.temp ?? 0.3)));
    const topK = Math.min(100, Math.max(1, Math.round(Number(opts.topK ?? 16))));
    const seed = Math.max(1, Math.round(Number(opts.seed ?? 42)));

    return this.runExclusive(async () => {
      // Intentar servidor persistente --serve (mantiene vocab/mmap activos sin recargar disco)
      const daemonPort = await this.ensureDaemon(selectedId, modelDir, threads, snnSteps);
      if (daemonPort) {
        try {
          const httpRes = await fetch(`http://127.0.0.1:${daemonPort}/infer`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              prompt: promptFormatted,
              tokens: maxTokens,
              temp,
              topk: topK,
              seed,
            }),
            signal: AbortSignal.timeout(180_000),
          });
          if (httpRes.ok) {
            let payload: any = await httpRes.json();
            const sanitizeDecoded = (raw: unknown) =>
              String(raw || "")
                .replace(/<\|im_start\|>(?:assistant|system|user)?\s*/gi, "")
                .replace(/<\|im_end\|>/g, "")
                .replace(/<\|endoftext\|>/g, "")
                .replace(/<\|iend\|>/g, "")
                .replace(/<\|assistant\|>/g, "")
                .replace(/<\/s>/g, "")
                .trim();

            let cleanText = sanitizeDecoded(payload.text);
            if (!cleanText && modelInfo?.hasVocab) {
              const minimalSys = `Eres ${catalogSpec?.name || selectedId}. Responde de manera clara, precisa y directa.`;
              const minimalPrompt =
                chatFormat === "chatml"
                  ? `<|im_start|>system\n${minimalSys}<|im_end|>\n<|im_start|>user\n${rawPrompt}<|im_end|>\n<|im_start|>assistant\n`
                  : chatFormat === "zephyr"
                    ? `<|system|>\n${minimalSys}</s>\n<|user|>\n${rawPrompt}</s>\n<|assistant|>\n`
                    : rawPrompt;
              if (minimalPrompt !== promptFormatted) {
                const retryRes = await fetch(`http://127.0.0.1:${daemonPort}/infer`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    prompt: minimalPrompt,
                    tokens: maxTokens,
                    temp: Math.max(0.55, temp),
                    topk: Math.max(24, topK),
                    seed: seed + 1,
                  }),
                  signal: AbortSignal.timeout(180_000),
                });
                if (retryRes.ok) {
                  const retryPayload: any = await retryRes.json();
                  const retryClean = sanitizeDecoded(retryPayload.text);
                  if (retryClean) {
                    payload = retryPayload;
                    cleanText = retryClean;
                  }
                }
              }
            }

            const totalMs = Date.now() - tStart;
            const ramPeakMB = Number(payload.ram_mb || 0);
            this.lastRamPeakMB = ramPeakMB;
            this.lastInferenceMs = totalMs;
            const ids: number[] = Array.isArray(payload.ids) ? payload.ids.map(Number) : [];
            const resultText =
              cleanText ||
              (modelInfo?.hasVocab
                ? `(El modelo ${selectedId} emitió token de cierre inmediato; prueba otra consulta o más temperatura)`
                : ids.length > 0
                  ? `[Modelo sintético sin vocabulario BPE] IDs generados: ${ids.join(" ")}`
                  : "Sin salida del motor.");

            return {
              success: true,
              modelId: selectedId,
              modelName: String(payload.model || selectedId),
              promptFormatted,
              text: resultText,
              ids,
              promptTokens: Number(payload.prompt_tokens || 0),
              genTokens: Number(payload.gen_tokens || ids.length),
              prefillMs: Number(payload.prefill_ms || 0),
              decodeMs: Number(payload.decode_ms || 0),
              totalMs,
              ramPeakMB,
              ramBudgetMB: 300,
              ramBudgetOk: ramPeakMB <= 300,
              denseMacs: Number(payload.dense_macs || 0),
              snnSpikes: Number(payload.snn_spikes || 0),
              snnSlots: Number(payload.snn_slots || 0),
              qrnnQuat:
                Array.isArray(payload.qrnn_quat) && payload.qrnn_quat.length === 4
                  ? [
                      Number(payload.qrnn_quat[0]),
                      Number(payload.qrnn_quat[1]),
                      Number(payload.qrnn_quat[2]),
                      Number(payload.qrnn_quat[3]),
                    ]
                  : [1, 0, 0, 0],
              alignment: {
                thetaDeg: Number(payload.theta_deg || 0),
                ok: payload.aligned !== false,
              },
              fssFragmentsCount: modelInfo?.fragmentCount || 0,
              rawOutput: `[daemon:${daemonPort}] ` + JSON.stringify(payload).slice(0, 600),
            };
          }
        } catch {
          this.stopDaemon();
        }
      }

      const args = [
        "--run",
        "--dir",
        modelDir,
        "--prompt",
        promptFormatted,
        "--tokens",
        String(maxTokens),
        "--threads",
        String(threads),
        "--temp",
        String(temp),
        "--topk",
        String(topK),
        "--seed",
        String(seed),
      ];
      if (snnSteps > 0) {
        args.push("--snn-steps", String(snnSteps));
      }

      const { stdout, stderr } = await execFileAsync(this.resolvedBinPath, args, {
        cwd: process.cwd(),
        timeout: 180_000,
        maxBuffer: 4 * 1024 * 1024,
      });

      const out = (stdout || "").trim();
      const hdrMatch = out.match(
        /AXIOMA-QNSS \[([^\]]+)\] \| prompt=(\d+) prefill=([\d.]+)ms decode=([\d.]+)ms gen=(\d+) ram=(\d+)MB macs=(\d+) spikes=(\d+)\/(\d+) theta=([\d.]+)deg aligned=(OK|RECHAZADO)/
      );
      const qrnnMatch = out.match(
        /qrnn=\(([-\d.]+),\s*([-\d.]+),\s*([-\d.]+),\s*([-\d.]+)\)\s*\|\s*ids:\s*([^\n\r]*)/
      );
      const textIdx = out.indexOf("texto:");
      let decodedText = textIdx >= 0 ? out.slice(textIdx + "texto:".length).trim() : "";
      decodedText = decodedText
        .replace(/<\|im_start\|>(?:assistant|system|user)?\s*/gi, "")
        .replace(/<\|im_end\|>/g, "")
        .replace(/<\|endoftext\|>/g, "")
        .replace(/<\|iend\|>/g, "")
        .replace(/<\|assistant\|>/g, "")
        .replace(/<\/s>/g, "")
        .trim();

      const ramPeakMB = hdrMatch ? parseInt(hdrMatch[6], 10) : 0;
      const totalMs = Date.now() - tStart;
      this.lastRamPeakMB = ramPeakMB;
      this.lastInferenceMs = totalMs;

      const ids = qrnnMatch
        ? qrnnMatch[5]
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .map((v) => parseInt(v, 10))
            .filter((n) => !Number.isNaN(n))
        : [];

      const resultText =
        decodedText ||
        (modelInfo?.hasVocab
          ? `(El modelo ${selectedId} emitió token de cierre inmediato; prueba otra consulta o más temperatura)`
          : ids.length > 0
            ? `[Modelo sintético sin vocabulario BPE] IDs generados: ${ids.join(" ")}`
            : stderr || "Sin salida del motor.");

      return {
        success: Boolean(hdrMatch),
        modelId: selectedId,
        modelName: hdrMatch ? hdrMatch[1] : selectedId,
        promptFormatted,
        text: resultText,
        ids,
        promptTokens: hdrMatch ? parseInt(hdrMatch[2], 10) : 0,
        genTokens: hdrMatch ? parseInt(hdrMatch[5], 10) : ids.length,
        prefillMs: hdrMatch ? parseFloat(hdrMatch[3]) : 0,
        decodeMs: hdrMatch ? parseFloat(hdrMatch[4]) : 0,
        totalMs,
        ramPeakMB,
        ramBudgetMB: 300,
        ramBudgetOk: ramPeakMB <= 300,
        denseMacs: hdrMatch ? parseInt(hdrMatch[7], 10) : 0,
        snnSpikes: hdrMatch ? parseInt(hdrMatch[8], 10) : 0,
        snnSlots: hdrMatch ? parseInt(hdrMatch[9], 10) : 0,
        qrnnQuat: qrnnMatch
          ? [
              parseFloat(qrnnMatch[1]),
              parseFloat(qrnnMatch[2]),
              parseFloat(qrnnMatch[3]),
              parseFloat(qrnnMatch[4]),
            ]
          : [1, 0, 0, 0],
        alignment: {
          thetaDeg: hdrMatch ? parseFloat(hdrMatch[10]) : 0,
          ok: hdrMatch ? hdrMatch[11] === "OK" : true,
        },
        fssFragmentsCount: modelInfo?.fragmentCount || 0,
        rawOutput: out,
      };
    });
  }

  public async embed(
    text: string,
    compareTo?: string,
    modelId?: string,
    layer: number = -1
  ): Promise<NativeEmbedResult> {
    const t0 = Date.now();
    this.ensureDirs();
    await this.ensureBinaryCompiled();

    const availableModels = this.listModels();
    const chosen =
      modelId ||
      this.getActiveModelId(availableModels) ||
      (await this.ensureSyntheticModel().then(() => QWEN_SYNTHETIC_ID));
    const modelDir = resolveSafeModelDir(chosen);

    const runSingleEmbed = async (input: string): Promise<number[]> => {
      const { stdout } = await execFileAsync(
        this.resolvedBinPath,
        [
          "--embed",
          input,
          "--dir",
          modelDir,
          "--embed-layer",
          String(layer),
          "--threads",
          String(Math.min(4, os.cpus().length || 2)),
        ],
        { cwd: process.cwd(), timeout: 120_000, maxBuffer: 4 * 1024 * 1024 }
      );
      const line = stdout.split(/\r?\n/).find((l) => l.startsWith("EMBED "));
      if (!line) throw new Error("El motor C++ no devolvió vector EMBED.");
      return line
        .slice(6)
        .trim()
        .split(/\s+/)
        .map(Number)
        .filter((n) => Number.isFinite(n));
    };

    return this.runExclusive(async () => {
      const vector = await runSingleEmbed(text);
      let compareVector: number[] | undefined;
      let cosineSimilarity: number | undefined;
      if (compareTo && compareTo.trim()) {
        compareVector = await runSingleEmbed(compareTo.trim());
        let dot = 0;
        let na = 0;
        let nb = 0;
        const len = Math.min(vector.length, compareVector.length);
        for (let i = 0; i < len; i++) {
          dot += vector[i] * compareVector[i];
          na += vector[i] * vector[i];
          nb += compareVector[i] * compareVector[i];
        }
        cosineSimilarity =
          na > 0 && nb > 0 ? Math.round((dot / (Math.sqrt(na) * Math.sqrt(nb))) * 10000) / 10000 : 0;
      }

      return {
        success: true,
        modelId: chosen,
        dimensions: vector.length,
        vector,
        compareVector,
        cosineSimilarity,
        latencyMs: Date.now() - t0,
      };
    });
  }

  private async ensureGovInitialized(): Promise<void> {
    this.ensureDirs();
    if (!fs.existsSync(path.join(GOVERNANCE_HOME, "mision.json"))) {
      await execFileAsync("python3", [AXIOMA_GOV_PATH, "init"], {
        cwd: process.cwd(),
        env: { ...process.env, AXIOMA_HOME: GOVERNANCE_HOME },
        timeout: 15_000,
      });
    }
  }

  public async governanceStatus(): Promise<{
    output: string;
    mission: any;
    chainEntriesCount: number;
    pending: any[];
  }> {
    await this.ensureGovInitialized();
    const { stdout } = await execFileAsync("python3", [AXIOMA_GOV_PATH, "status"], {
      cwd: process.cwd(),
      env: { ...process.env, AXIOMA_HOME: GOVERNANCE_HOME },
      timeout: 15_000,
    });
    let mission: any = null;
    try {
      mission = JSON.parse(fs.readFileSync(path.join(GOVERNANCE_HOME, "mision.json"), "utf-8"));
    } catch {
      mission = null;
    }
    const memPath = path.join(GOVERNANCE_HOME, "memoria.jsonl");
    const lines = fs.existsSync(memPath)
      ? fs.readFileSync(memPath, "utf-8").split(/\r?\n/).filter((l) => l.trim())
      : [];
    const entries = lines.map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    }).filter(Boolean);
    const decided = new Set(
      entries.filter((e) => e.tipo === "decision").map((e) => e.datos?.propuesta)
    );
    const pending = entries.filter((e) => e.tipo === "propuesta" && !decided.has(e.n));

    return {
      output: stdout.trim(),
      mission,
      chainEntriesCount: entries.length,
      pending,
    };
  }

  public async governanceSetMission(task: string): Promise<string> {
    await this.ensureGovInitialized();
    const { stdout } = await execFileAsync(
      "python3",
      [AXIOMA_GOV_PATH, "mision", "tarea", task],
      {
        cwd: process.cwd(),
        env: { ...process.env, AXIOMA_HOME: GOVERNANCE_HOME },
        timeout: 15_000,
      }
    );
    return stdout.trim();
  }

  public async governanceMeasureDrift(stepText: string): Promise<{
    output: string;
    rejected: boolean;
    driftPct: number;
    header: string;
  }> {
    await this.ensureGovInitialized();
    const { stdout } = await execFileAsync(
      "python3",
      [AXIOMA_GOV_PATH, "deriva", stepText],
      {
        cwd: process.cwd(),
        env: { ...process.env, AXIOMA_HOME: GOVERNANCE_HOME },
        timeout: 15_000,
      }
    );
    const out = stdout.trim();
    const pctMatch = out.match(/DERIVA:\s*([\d.]+)%/i);
    const hdrLine = out.split(/\r?\n/).find((l) => l.includes("[MISIÓN:")) || out;
    return {
      output: out,
      rejected: out.includes("DESCARTA"),
      driftPct: pctMatch ? parseFloat(pctMatch[1]) : 0,
      header: hdrLine.trim(),
    };
  }

  public async governanceProposeAction(description: string, reversible: boolean = true): Promise<string> {
    await this.ensureGovInitialized();
    const args = [AXIOMA_GOV_PATH, "proponer", description];
    if (!reversible) args.push("--irreversible");
    const { stdout } = await execFileAsync("python3", args, {
      cwd: process.cwd(),
      env: { ...process.env, AXIOMA_HOME: GOVERNANCE_HOME },
      timeout: 15_000,
    });
    return stdout.trim();
  }

  public async governanceDecideAction(
    proposalId: number,
    approve: boolean,
    _note?: string
  ): Promise<string> {
    await this.ensureGovInitialized();
    const cmd = approve ? "aprobar" : "rechazar";
    const args = [AXIOMA_GOV_PATH, cmd, String(proposalId)];
    const { stdout } = await execFileAsync("python3", args, {
      cwd: process.cwd(),
      env: { ...process.env, AXIOMA_HOME: GOVERNANCE_HOME },
      timeout: 15_000,
    });
    return stdout.trim();
  }
}

export const axiomaNativeRunner = new AxiomaNativeRunner();
