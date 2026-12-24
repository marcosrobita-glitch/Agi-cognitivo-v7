import fs from "fs";
import path from "path";
import os from "os";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

// Dedicated isolated sandbox directory outside project source tree so Vite & TypeScript never compile cloned code
export const BASE_REPO_WORKSPACE_DIR = path.join(os.tmpdir(), "cognitive_agi_repos");

export interface ClonedRepoMetadata {
  repoId: string;
  owner: string;
  name: string;
  url: string;
  branch: string;
  commitHash: string;
  commitMessage: string;
  fileCount: number;
  totalBytes: number;
  clonedAt: string;
  lastUpdatedAt: string;
  languages: Record<string, number>;
}

export interface RepoFileEntry {
  path: string;
  sizeBytes: number;
  ext: string;
  isBinary: boolean;
}

export interface RepoSearchMatch {
  path: string;
  line: number;
  preview: string;
}

export interface RepoContextBundle {
  repoId: string;
  repoUrl: string;
  branch: string;
  commitHash: string;
  totalFiles: number;
  includedFiles: string[];
  pinnedFilesIncluded: string[];
  autoMatchedFiles: string[];
  treeSummary: string;
  contextText: string;
  charCount: number;
}

const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  "__pycache__",
  ".venv",
  "venv",
  "target",
  "vendor",
  ".cache",
  "coverage"
]);

const BINARY_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".svgz",
  ".pdf", ".zip", ".tar", ".gz", ".bz2", ".xz", ".7z", ".rar",
  ".wasm", ".exe", ".dll", ".so", ".dylib", ".a", ".o", ".bin",
  ".mp3", ".mp4", ".wav", ".ogg", ".webm", ".avi", ".mov",
  ".ttf", ".otf", ".woff", ".woff2", ".eot",
  ".db", ".sqlite", ".sqlite3", ".lockb"
]);

const MAX_READ_FILE_BYTES = 260 * 1024; // 260 KB cap per file read
const MAX_TREE_SCAN_FILES = 2500;

function ensureWorkspaceDir(): void {
  if (!fs.existsSync(BASE_REPO_WORKSPACE_DIR)) {
    fs.mkdirSync(BASE_REPO_WORKSPACE_DIR, { recursive: true });
  }
}

export function validateGithubRepoUrl(rawUrl: string): {
  valid: boolean;
  error?: string;
  canonicalUrl?: string;
  owner?: string;
  name?: string;
  repoId?: string;
} {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { valid: false, error: "La URL del repositorio es requerida." };
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > 300) {
    return { valid: false, error: "URL demasiado larga." };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: "URL inválida. Usa formato https://github.com/usuario/repositorio.git" };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, error: "Solo se permite el protocolo HTTPS seguro." };
  }

  if (parsed.hostname.toLowerCase() !== "github.com") {
    return { valid: false, error: "Solo se permiten repositorios alojados en github.com." };
  }

  if (parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash) {
    return { valid: false, error: "La URL no debe contener credenciales, puertos personalizados ni parámetros." };
  }

  const pathMatch = parsed.pathname.match(/^\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/);
  if (!pathMatch) {
    return { valid: false, error: "Ruta de repositorio GitHub inválida. Ejemplo: https://github.com/BaaRai/ARTEX.git" };
  }

  const owner = pathMatch[1];
  const name = pathMatch[2];
  if (owner === "." || owner === ".." || name === "." || name === "..") {
    return { valid: false, error: "Nombre de propietario o repositorio inválido." };
  }

  const repoId = `${owner}__${name}`;
  const canonicalUrl = `https://github.com/${owner}/${name}.git`;

  return { valid: true, canonicalUrl, owner, name, repoId };
}

export function validateRepoId(repoId: string): string {
  if (!repoId || typeof repoId !== "string") {
    throw new Error("Identificador de repositorio requerido.");
  }
  if (!/^[A-Za-z0-9_.-]+__[A-Za-z0-9_.-]+$/.test(repoId) || repoId.includes("..")) {
    throw new Error("Identificador de repositorio inválido.");
  }
  return repoId;
}

export function validateBranchName(branch?: string): string | undefined {
  if (!branch || typeof branch !== "string" || !branch.trim()) return undefined;
  const trimmed = branch.trim();
  if (
    trimmed.length > 120 ||
    trimmed.startsWith("-") ||
    trimmed.includes("..") ||
    !/^[A-Za-z0-9_./-]+$/.test(trimmed)
  ) {
    throw new Error("Nombre de rama inválido.");
  }
  return trimmed;
}

function resolveConfinedRepoDir(repoId: string): string {
  ensureWorkspaceDir();
  const safeId = validateRepoId(repoId);
  const baseResolved = path.resolve(BASE_REPO_WORKSPACE_DIR);
  const targetResolved = path.resolve(baseResolved, safeId);
  if (!targetResolved.startsWith(baseResolved + path.sep)) {
    throw new Error("Acceso denegado fuera del workspace de repositorios.");
  }
  return targetResolved;
}

function resolveConfinedFilePath(repoDir: string, relativePath: string): string {
  if (!relativePath || typeof relativePath !== "string" || relativePath.includes("\0")) {
    throw new Error("Ruta de archivo inválida.");
  }
  const normalizedInput = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const segments = normalizedInput.split("/").filter(Boolean);
  if (segments.length === 0 || segments.some((seg) => seg === "." || seg === ".." || seg === ".git")) {
    throw new Error("Ruta relativa prohibida o acceso a .git bloqueado.");
  }

  const repoReal = fs.realpathSync(repoDir);
  const candidate = path.resolve(repoReal, ...segments);
  if (!candidate.startsWith(repoReal + path.sep)) {
    throw new Error("Acceso denegado: path traversal detectado.");
  }
  if (!fs.existsSync(candidate)) {
    throw new Error(`El archivo no existe en el repositorio: ${normalizedInput}`);
  }
  const candidateReal = fs.realpathSync(candidate);
  if (!candidateReal.startsWith(repoReal + path.sep)) {
    throw new Error("Acceso denegado: symlink fuera del repositorio.");
  }
  return candidateReal;
}

function isLikelyBinaryFile(filePath: string, ext: string): boolean {
  if (BINARY_EXTENSIONS.has(ext.toLowerCase())) return true;
  try {
    const fd = fs.openSync(filePath, "r");
    const buffer = Buffer.alloc(1024);
    const bytesRead = fs.readSync(fd, buffer, 0, 1024, 0);
    fs.closeSync(fd);
    for (let i = 0; i < bytesRead; i++) {
      if (buffer[i] === 0) return true;
    }
    return false;
  } catch {
    return true;
  }
}

function walkRepoFiles(repoDir: string, maxFiles: number = MAX_TREE_SCAN_FILES): {
  entries: RepoFileEntry[];
  totalBytes: number;
  languages: Record<string, number>;
} {
  const entries: RepoFileEntry[] = [];
  let totalBytes = 0;
  const languages: Record<string, number> = {};
  const repoReal = fs.realpathSync(repoDir);

  function recurse(currentDir: string) {
    if (entries.length >= maxFiles) return;
    let items: fs.Dirent[];
    try {
      items = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    items.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    for (const item of items) {
      if (entries.length >= maxFiles) break;
      if (item.isSymbolicLink()) continue;
      if (IGNORED_DIRS.has(item.name)) continue;

      const absPath = path.join(currentDir, item.name);
      if (item.isDirectory()) {
        recurse(absPath);
      } else if (item.isFile()) {
        try {
          const stat = fs.statSync(absPath);
          const relPath = path.relative(repoReal, absPath).replace(/\\/g, "/");
          const ext = path.extname(item.name).toLowerCase() || "(sin_ext)";
          const isBin = stat.size > MAX_READ_FILE_BYTES * 2 ? BINARY_EXTENSIONS.has(ext) : isLikelyBinaryFile(absPath, ext);
          entries.push({
            path: relPath,
            sizeBytes: stat.size,
            ext,
            isBinary: isBin
          });
          totalBytes += stat.size;
          if (!isBin) {
            languages[ext] = (languages[ext] || 0) + 1;
          }
        } catch {
          // Ignore unreadable entries
        }
      }
    }
  }

  recurse(repoReal);
  return { entries, totalBytes, languages };
}

async function readGitMeta(repoDir: string, fallbackUrl?: string): Promise<ClonedRepoMetadata> {
  const folderName = path.basename(repoDir);
  const [owner = "unknown", ...rest] = folderName.split("__");
  const name = rest.join("__") || folderName;

  let remoteUrl = fallbackUrl || `https://github.com/${owner}/${name}.git`;
  let branch = "main";
  let commitHash = "unknown";
  let commitMessage = "";

  try {
    const { stdout: urlOut } = await execFileAsync("git", ["-C", repoDir, "config", "--get", "remote.origin.url"], { timeout: 5000 });
    if (urlOut.trim()) remoteUrl = urlOut.trim();
  } catch {}

  try {
    const { stdout: branchOut } = await execFileAsync("git", ["-C", repoDir, "rev-parse", "--abbrev-ref", "HEAD"], { timeout: 5000 });
    if (branchOut.trim()) branch = branchOut.trim();
  } catch {}

  try {
    const { stdout: logOut } = await execFileAsync("git", ["-C", repoDir, "log", "-1", "--format=%H|%s"], { timeout: 5000 });
    const [hash, ...msgParts] = logOut.trim().split("|");
    if (hash) commitHash = hash.slice(0, 12);
    if (msgParts.length > 0) commitMessage = msgParts.join("|").trim();
  } catch {}

  const dirStat = fs.statSync(repoDir);
  const { entries, totalBytes, languages } = walkRepoFiles(repoDir);

  return {
    repoId: folderName,
    owner,
    name,
    url: remoteUrl,
    branch,
    commitHash,
    commitMessage,
    fileCount: entries.length,
    totalBytes,
    clonedAt: dirStat.birthtime.toISOString(),
    lastUpdatedAt: dirStat.mtime.toISOString(),
    languages
  };
}

class RepoWorkspaceManager {
  public async listRepos(): Promise<ClonedRepoMetadata[]> {
    ensureWorkspaceDir();
    const entries = fs.readdirSync(BASE_REPO_WORKSPACE_DIR, { withFileTypes: true });
    const results: ClonedRepoMetadata[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const repoDir = path.join(BASE_REPO_WORKSPACE_DIR, entry.name);
      if (!fs.existsSync(path.join(repoDir, ".git"))) continue;
      try {
        results.push(await readGitMeta(repoDir));
      } catch {
        // Ignore broken folders
      }
    }
    return results.sort((a, b) => b.lastUpdatedAt.localeCompare(a.lastUpdatedAt));
  }

  public async getRepoStatus(repoId: string): Promise<ClonedRepoMetadata> {
    const repoDir = resolveConfinedRepoDir(repoId);
    if (!fs.existsSync(path.join(repoDir, ".git"))) {
      throw new Error(`El repositorio '${repoId}' no está clonado en el workspace.`);
    }
    return await readGitMeta(repoDir);
  }

  public async cloneOrSyncRepo(rawUrl: string, rawBranch?: string): Promise<{
    action: "cloned" | "pulled";
    metadata: ClonedRepoMetadata;
  }> {
    const validation = validateGithubRepoUrl(rawUrl);
    if (!validation.valid || !validation.canonicalUrl || !validation.repoId) {
      throw new Error(validation.error || "URL de GitHub inválida.");
    }

    const safeBranch = validateBranchName(rawBranch);
    const targetDir = resolveConfinedRepoDir(validation.repoId);

    if (fs.existsSync(path.join(targetDir, ".git"))) {
      // Already cloned: run safe pull (or switch branch if requested)
      if (safeBranch) {
        try {
          await execFileAsync("git", ["-C", targetDir, "fetch", "--depth", "1", "origin", safeBranch], { timeout: 60000 });
          await execFileAsync("git", ["-C", targetDir, "checkout", safeBranch], { timeout: 15000 });
          await execFileAsync("git", ["-C", targetDir, "pull", "--ff-only", "origin", safeBranch], { timeout: 60000 });
        } catch (err: any) {
          throw new Error(`No se pudo sincronizar la rama '${safeBranch}': ${err?.stderr || err?.message || err}`);
        }
      } else {
        await execFileAsync("git", ["-C", targetDir, "pull", "--ff-only"], { timeout: 60000 }).catch(() => {});
      }
      const metadata = await readGitMeta(targetDir, validation.canonicalUrl);
      return { action: "pulled", metadata };
    }

    // Clean leftover partial folder if .git missing
    if (fs.existsSync(targetDir)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
    }

    const cloneArgs = ["clone", "--depth", "1"];
    if (safeBranch) {
      cloneArgs.push("--branch", safeBranch);
    }
    cloneArgs.push("--", validation.canonicalUrl, targetDir);

    try {
      await execFileAsync("git", cloneArgs, {
        timeout: 90000,
        env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }
      });
    } catch (err: any) {
      if (fs.existsSync(targetDir)) {
        fs.rmSync(targetDir, { recursive: true, force: true });
      }
      const stderr = err?.stderr ? String(err.stderr).trim() : "";
      throw new Error(`Error al clonar repositorio: ${stderr || err?.message || "Fallo de red o repositorio privado"}`);
    }

    const metadata = await readGitMeta(targetDir, validation.canonicalUrl);
    return { action: "cloned", metadata };
  }

  public async pullRepo(repoId: string): Promise<ClonedRepoMetadata> {
    const repoDir = resolveConfinedRepoDir(repoId);
    if (!fs.existsSync(path.join(repoDir, ".git"))) {
      throw new Error(`El repositorio '${repoId}' no está clonado.`);
    }
    try {
      await execFileAsync("git", ["-C", repoDir, "pull", "--ff-only"], {
        timeout: 60000,
        env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }
      });
    } catch (err: any) {
      throw new Error(`Error en git pull: ${err?.stderr || err?.message || err}`);
    }
    return await readGitMeta(repoDir);
  }

  public deleteRepo(repoId: string): void {
    const repoDir = resolveConfinedRepoDir(repoId);
    if (!fs.existsSync(repoDir)) {
      throw new Error(`El repositorio '${repoId}' no existe.`);
    }
    fs.rmSync(repoDir, { recursive: true, force: true });
  }

  public getRepoTree(repoId: string, searchFilter?: string): {
    metadata: Promise<ClonedRepoMetadata>;
    entries: RepoFileEntry[];
    totalBytes: number;
    languages: Record<string, number>;
  } {
    const repoDir = resolveConfinedRepoDir(repoId);
    if (!fs.existsSync(path.join(repoDir, ".git"))) {
      throw new Error(`Repositorio '${repoId}' no encontrado.`);
    }
    const walked = walkRepoFiles(repoDir);
    let entries = walked.entries;
    if (searchFilter && searchFilter.trim()) {
      const q = searchFilter.trim().toLowerCase();
      entries = entries.filter((e) => e.path.toLowerCase().includes(q));
    }
    return {
      metadata: readGitMeta(repoDir),
      entries,
      totalBytes: walked.totalBytes,
      languages: walked.languages
    };
  }

  public readRepoFile(repoId: string, relativePath: string, maxChars: number = 120000): {
    path: string;
    content: string;
    sizeBytes: number;
    truncated: boolean;
    lineCount: number;
  } {
    const repoDir = resolveConfinedRepoDir(repoId);
    const absFile = resolveConfinedFilePath(repoDir, relativePath);
    const stat = fs.statSync(absFile);
    if (!stat.isFile()) {
      throw new Error("La ruta seleccionada no es un archivo regular.");
    }
    if (stat.size > MAX_READ_FILE_BYTES * 2) {
      throw new Error(`Archivo demasiado grande para vista directa (${Math.round(stat.size / 1024)} KB).`);
    }
    const ext = path.extname(absFile).toLowerCase();
    if (isLikelyBinaryFile(absFile, ext)) {
      throw new Error("Archivo binario: no se puede previsualizar como texto.");
    }

    const raw = fs.readFileSync(absFile, "utf-8");
    const truncated = raw.length > maxChars;
    const content = truncated ? `${raw.slice(0, maxChars)}\n\n... [Truncado a ${maxChars} caracteres] ...` : raw;
    const lineCount = content.split("\n").length;

    return {
      path: relativePath.replace(/\\/g, "/").replace(/^\/+/, ""),
      content,
      sizeBytes: stat.size,
      truncated,
      lineCount
    };
  }

  public async searchRepo(repoId: string, query: string, maxMatches: number = 40): Promise<RepoSearchMatch[]> {
    const repoDir = resolveConfinedRepoDir(repoId);
    if (!query || !query.trim()) return [];
    const cleanQuery = query.trim().slice(0, 120);
    const matches: RepoSearchMatch[] = [];

    try {
      const { stdout } = await execFileAsync(
        "git",
        ["-C", repoDir, "grep", "-n", "-I", "-i", "-F", "--", cleanQuery],
        { timeout: 10000, maxBuffer: 2 * 1024 * 1024 }
      );
      const lines = stdout.split("\n").filter(Boolean);
      for (const line of lines) {
        if (matches.length >= maxMatches) break;
        const firstColon = line.indexOf(":");
        const secondColon = firstColon >= 0 ? line.indexOf(":", firstColon + 1) : -1;
        if (firstColon > 0 && secondColon > firstColon) {
          const filePath = line.slice(0, firstColon);
          const lineNum = parseInt(line.slice(firstColon + 1, secondColon), 10) || 1;
          const preview = line.slice(secondColon + 1).trim().slice(0, 220);
          matches.push({ path: filePath, line: lineNum, preview });
        }
      }
      return matches;
    } catch (err: any) {
      // git grep exits with code 1 when no matches are found
      if (err?.code === 1) return [];
      // Pure JS fallback scan
      const { entries } = walkRepoFiles(repoDir, 600);
      const qLower = cleanQuery.toLowerCase();
      for (const entry of entries) {
        if (entry.isBinary || entry.sizeBytes > MAX_READ_FILE_BYTES) continue;
        try {
          const abs = resolveConfinedFilePath(repoDir, entry.path);
          const contentLines = fs.readFileSync(abs, "utf-8").split("\n");
          for (let idx = 0; idx < contentLines.length; idx++) {
            if (contentLines[idx].toLowerCase().includes(qLower)) {
              matches.push({
                path: entry.path,
                line: idx + 1,
                preview: contentLines[idx].trim().slice(0, 220)
              });
              if (matches.length >= maxMatches) return matches;
            }
          }
        } catch {}
      }
      return matches;
    }
  }

  public async buildContextBundle(
    repoId: string,
    userQuery: string = "",
    pinnedPaths: string[] = [],
    maxChars: number = 14000,
    compact: boolean = false
  ): Promise<RepoContextBundle> {
    const repoDir = resolveConfinedRepoDir(repoId);
    const meta = await this.getRepoStatus(repoId);
    const { entries } = walkRepoFiles(repoDir, MAX_TREE_SCAN_FILES);
    const textEntries = entries.filter((e) => !e.isBinary);

    // 1. Score files for relevance to query + structural importance
    const queryTokens = userQuery
      .toLowerCase()
      .split(/[^a-z0-9_.-]+/)
      .filter((t) => t.length >= 3);

    const priorityFileNames = [
      "readme.md", "readme.txt", "package.json", "go.mod", "cargo.toml",
      "pyproject.toml", "requirements.txt", "makefile", "dockerfile",
      "main.go", "main.py", "main.ts", "index.ts", "index.js", "app.tsx", "server.ts", "lib.rs"
    ];

    const scored = textEntries.map((entry) => {
      const lowerPath = entry.path.toLowerCase();
      const baseName = path.basename(lowerPath);
      let score = 0;

      if (pinnedPaths.includes(entry.path)) score += 1000;
      if (priorityFileNames.includes(baseName)) score += 50;
      if (lowerPath.startsWith("cmd/") || lowerPath.startsWith("src/") || lowerPath.startsWith("internal/") || lowerPath.startsWith("pkg/")) {
        score += 12;
      }
      for (const tok of queryTokens) {
        if (lowerPath.includes(tok)) score += 35;
      }
      // Prefer moderate-size source files
      if (entry.sizeBytes > 120 && entry.sizeBytes < 35000) score += 5;
      return { entry, score };
    });

    // Optional grep boost for specific query tokens
    const grepBoostCounts = new Map<string, number>();
    if (queryTokens.length > 0 && !compact) {
      const topTokens = queryTokens
        .filter((t) => !["como", "para", "sobre", "este", "esta", "repo", "repositorio", "codigo", "archivos", "explica", "que", "cual"].includes(t))
        .slice(0, 3);
      for (const tok of topTokens) {
        const hits = await this.searchRepo(repoId, tok, 12);
        for (const h of hits) {
          grepBoostCounts.set(h.path, (grepBoostCounts.get(h.path) || 0) + 1);
        }
      }
    }

    for (const item of scored) {
      const hits = grepBoostCounts.get(item.entry.path) || 0;
      if (hits > 0) item.score += Math.min(hits * 20, 80);
    }

    scored.sort((a, b) => b.score - a.score || a.entry.path.localeCompare(b.entry.path));

    // 2. Tree overview (show high-signal tree list)
    const treeLimit = compact ? 25 : 70;
    const treePaths = textEntries.slice(0, treeLimit).map((e) => e.path);
    const treeSummary =
      treePaths.join("\n") +
      (textEntries.length > treeLimit ? `\n... (+${textEntries.length - treeLimit} archivos más)` : "");

    // 3. Assemble context within maxChars budget
    const header = [
      `[REPOSITORIO_GITHUB_CLONADO_ACTIVO]`,
      `Repositorio: ${meta.owner}/${meta.name} (${meta.url})`,
      `Rama: ${meta.branch} | Commit HEAD: ${meta.commitHash} | Total archivos: ${meta.fileCount}`,
      `Lenguajes detectados: ${Object.entries(meta.languages).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([ext, cnt]) => `${ext}(${cnt})`).join(", ")}`,
      ``,
      `[ESTRUCTURA_DE_ARCHIVOS]:`,
      treeSummary
    ].join("\n");

    let remaining = Math.max(600, maxChars - header.length);
    const pinnedFilesIncluded: string[] = [];
    const autoMatchedFiles: string[] = [];
    const snippetBlocks: string[] = [];

    const maxFileSlice = compact ? 900 : 3800;

    // Pinned files first, then highest-scoring matched files
    const orderedCandidates = scored.slice(0, compact ? 4 : 10);
    for (const { entry } of orderedCandidates) {
      if (remaining < 350) break;
      try {
        const readRes = this.readRepoFile(repoId, entry.path, Math.min(maxFileSlice, remaining - 140));
        const block = `\n--- ARCHIVO: ${entry.path} (${readRes.lineCount} líneas) ---\n\`\`\`\n${readRes.content}\n\`\`\``;
        if (block.length <= remaining) {
          snippetBlocks.push(block);
          remaining -= block.length;
          if (pinnedPaths.includes(entry.path)) {
            pinnedFilesIncluded.push(entry.path);
          } else {
            autoMatchedFiles.push(entry.path);
          }
        }
      } catch {
        // Skip unreadable or binary
      }
    }

    const contextText = `${header}\n\n[ARCHIVOS_FUENTE_INDEXADOS]:${snippetBlocks.join("\n")}\n[FIN_CONTEXTO_REPOSITORIO]`;

    return {
      repoId,
      repoUrl: meta.url,
      branch: meta.branch,
      commitHash: meta.commitHash,
      totalFiles: meta.fileCount,
      includedFiles: [...pinnedFilesIncluded, ...autoMatchedFiles],
      pinnedFilesIncluded,
      autoMatchedFiles,
      treeSummary,
      contextText,
      charCount: contextText.length
    };
  }

  public async extractKnowledgeForIngestion(repoId: string, maxFiles: number = 20): Promise<{
    metadata: ClonedRepoMetadata;
    nodes: Array<{ id: string; value: number; domain: string; importance: number; confidence: number; context: string }>;
    edges: Array<{ source_id: string; target_id: string; weight: number; relationship_type: string; strength: number }>;
    trainingCorpus: string;
  }> {
    const repoDir = resolveConfinedRepoDir(repoId);
    const metadata = await this.getRepoStatus(repoId);
    const { entries } = walkRepoFiles(repoDir, MAX_TREE_SCAN_FILES);
    const textFiles = entries
      .filter((e) => !e.isBinary && e.sizeBytes < 80000)
      .slice(0, maxFiles);

    const rootNodeId = `repo_${metadata.owner}_${metadata.name}`.replace(/[^a-zA-Z0-9_]/g, "_");
    const nodes: Array<{ id: string; value: number; domain: string; importance: number; confidence: number; context: string }> = [
      {
        id: rootNodeId,
        value: 0.95,
        domain: `github:${metadata.name}`,
        importance: 0.98,
        confidence: 0.99,
        context: `Repositorio GitHub ${metadata.owner}/${metadata.name} (${metadata.branch}@${metadata.commitHash}) con ${metadata.fileCount} archivos.`
      }
    ];
    const edges: Array<{ source_id: string; target_id: string; weight: number; relationship_type: string; strength: number }> = [];
    const corpusParts: string[] = [
      `REPOSITORIO ${metadata.owner}/${metadata.name} RAMA ${metadata.branch} COMMIT ${metadata.commitHash}`
    ];

    for (const fileEntry of textFiles) {
      try {
        const readRes = this.readRepoFile(repoId, fileEntry.path, 2200);
        const fileNodeId = `file_${metadata.name}_${fileEntry.path}`.replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 72);
        const firstLines = readRes.content
          .split("\n")
          .filter((l) => l.trim().length > 0)
          .slice(0, 6)
          .join(" ")
          .slice(0, 260);

        nodes.push({
          id: fileNodeId,
          value: 0.85,
          domain: `github:${metadata.name}`,
          importance: 0.85,
          confidence: 0.95,
          context: `Archivo ${fileEntry.path} (${readRes.lineCount} líneas): ${firstLines}`
        });

        edges.push({
          source_id: rootNodeId,
          target_id: fileNodeId,
          weight: 0.88,
          relationship_type: "contains_module",
          strength: 0.9
        });

        corpusParts.push(`ARCHIVO ${fileEntry.path}: ${readRes.content.slice(0, 900)}`);
      } catch {}
    }

    return {
      metadata,
      nodes,
      edges,
      trainingCorpus: corpusParts.join("\n\n").slice(0, 18000)
    };
  }
}

export const repoWorkspaceManager = new RepoWorkspaceManager();
