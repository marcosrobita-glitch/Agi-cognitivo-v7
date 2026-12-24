import React, { useEffect, useMemo, useState } from "react";
import {
  GitBranch,
  GitCommit,
  FolderGit2,
  RefreshCw,
  Download,
  Trash2,
  Pin,
  Search,
  FileCode2,
  Sparkles,
  Send,
  Link2,
  Link2Off,
  CheckCircle2,
  AlertTriangle,
  Database,
  Cpu,
  Code2,
  ChevronRight
} from "lucide-react";
import {
  repoContextBridge,
  ActiveRepoMetadata,
  RepoBridgeState
} from "../engine/repoContextBridge";
import { clientEdgeEngine } from "../engine/clientEdgeEngine";
import { ThinkResponse } from "../types";
import { ownerFetch } from "../utils/ownerSessionBridge";
import { HybridRepoRunnerSection } from "./HybridRepoRunnerSection";

interface RepoFileEntry {
  path: string;
  sizeBytes: number;
  ext: string;
  isBinary: boolean;
}

interface RepoSearchMatch {
  path: string;
  line: number;
  preview: string;
}

interface RepoIntegrationPanelProps {
  onExecuteWithRepo: (query: string) => Promise<ThinkResponse | null>;
  latestResponse: ThinkResponse | null;
  thinkLoading: boolean;
  inferenceProvider: string;
  onRefreshGraph?: () => void;
}

export const RepoIntegrationPanel: React.FC<RepoIntegrationPanelProps> = ({
  onExecuteWithRepo,
  latestResponse,
  thinkLoading,
  inferenceProvider,
  onRefreshGraph
}) => {
  const [bridgeState, setBridgeState] = useState<RepoBridgeState>(() =>
    repoContextBridge.getState()
  );
  const [repoUrlInput, setRepoUrlInput] = useState<string>(
    () => repoContextBridge.getState().repoUrl || "https://github.com/BaaRai/ARTEX.git"
  );
  const [branchInput, setBranchInput] = useState<string>("");

  const [clonedRepos, setClonedRepos] = useState<ActiveRepoMetadata[]>([]);
  const [treeEntries, setTreeEntries] = useState<RepoFileEntry[]>([]);
  const [treeFilter, setTreeFilter] = useState<string>("");

  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string>("");
  const [fileLineCount, setFileLineCount] = useState<number>(0);
  const [fileSizeBytes, setFileSizeBytes] = useState<number>(0);
  const [fileTruncated, setFileTruncated] = useState<boolean>(false);
  const [fileLoading, setFileLoading] = useState<boolean>(false);

  const [centerMode, setCenterMode] = useState<"viewer" | "search">("viewer");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchMatches, setSearchMatches] = useState<RepoSearchMatch[]>([]);
  const [searchLoading, setSearchLoading] = useState<boolean>(false);

  const [llmQuery, setLlmQuery] = useState<string>("");
  const [cloning, setCloning] = useState<boolean>(false);
  const [pulling, setPulling] = useState<boolean>(false);
  const [ingesting, setIngesting] = useState<boolean>(false);
  const [trainingQrnn, setTrainingQrnn] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  useEffect(() => {
    const unsub = repoContextBridge.subscribe((next) => {
      setBridgeState(next);
    });
    void refreshRepoList();
    return unsub;
  }, []);

  const refreshRepoList = async () => {
    const repos = await repoContextBridge.syncWithServerRepos();
    setClonedRepos(repos);
    const currentId = repoContextBridge.getState().activeRepoId;
    if (currentId) {
      await loadRepoTree(currentId);
    } else if (repos.length > 0) {
      repoContextBridge.setActiveRepo(repos[0]);
      await loadRepoTree(repos[0].repoId);
    }
  };

  const loadRepoTree = async (repoId: string) => {
    try {
      const res = await ownerFetch(`/api/repo/tree?repoId=${encodeURIComponent(repoId)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.success && Array.isArray(data.entries)) {
        setTreeEntries(data.entries);
        if (data.metadata) {
          repoContextBridge.setActiveRepo(data.metadata);
        }
        // Automatically select README or first readable file if none selected
        if (!selectedFilePath || !data.entries.some((e: RepoFileEntry) => e.path === selectedFilePath)) {
          const preferred =
            data.entries.find((e: RepoFileEntry) => e.path.toLowerCase() === "readme.md") ||
            data.entries.find((e: RepoFileEntry) => !e.isBinary);
          if (preferred) {
            void openRepoFile(repoId, preferred.path);
          }
        }
      }
    } catch (err) {
      console.warn("Error cargando árbol del repositorio:", err);
    }
  };

  const openRepoFile = async (repoId: string, filePath: string) => {
    setSelectedFilePath(filePath);
    setCenterMode("viewer");
    setFileLoading(true);
    try {
      const res = await ownerFetch(
        `/api/repo/file?repoId=${encodeURIComponent(repoId)}&path=${encodeURIComponent(filePath)}`
      );
      const data = await res.json();
      if (res.ok && data.success && data.file) {
        setFileContent(data.file.content);
        setFileLineCount(data.file.lineCount);
        setFileSizeBytes(data.file.sizeBytes);
        setFileTruncated(Boolean(data.file.truncated));
      } else {
        setFileContent(`// ${data.error || "No se pudo previsualizar este archivo."}`);
        setFileLineCount(1);
        setFileSizeBytes(0);
        setFileTruncated(false);
      }
    } catch (err: any) {
      setFileContent(`// Error cargando archivo: ${err?.message || err}`);
      setFileLineCount(1);
    } finally {
      setFileLoading(false);
    }
  };

  const handleCloneOrSync = async () => {
    const url = repoUrlInput.trim();
    if (!url) return;
    setCloning(true);
    setStatusNotice({ type: "info", text: `Clonando repositorio ${url}...` });
    repoContextBridge.setRepoUrl(url);
    try {
      const res = await ownerFetch("/api/repo/clone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          branch: branchInput.trim() || undefined
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Fallo al clonar el repositorio.");
      }
      const meta: ActiveRepoMetadata = data.metadata;
      repoContextBridge.setActiveRepo(meta);
      repoContextBridge.setCouplingEnabled(true);
      await refreshRepoList();
      await loadRepoTree(meta.repoId);
      setStatusNotice({
        type: "success",
        text: `Repositorio ${meta.owner}/${meta.name} ${
          data.action === "cloned" ? "clonado" : "sincronizado"
        } (${meta.fileCount} archivos, rama ${meta.branch}). Acoplamiento LLM activo.`
      });
    } catch (err: any) {
      setStatusNotice({
        type: "error",
        text: err?.message || "No se pudo clonar el repositorio."
      });
    } finally {
      setCloning(false);
    }
  };

  const handlePull = async () => {
    if (!bridgeState.activeRepoId) return;
    setPulling(true);
    setStatusNotice({ type: "info", text: "Actualizando cambios (git pull)..." });
    try {
      const res = await ownerFetch("/api/repo/pull", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoId: bridgeState.activeRepoId })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Error al ejecutar git pull.");
      }
      repoContextBridge.setActiveRepo(data.metadata);
      await loadRepoTree(data.metadata.repoId);
      setStatusNotice({
        type: "success",
        text: `Actualizado al commit ${data.metadata.commitHash} (${data.metadata.fileCount} archivos).`
      });
    } catch (err: any) {
      setStatusNotice({ type: "error", text: err?.message || "Error al actualizar." });
    } finally {
      setPulling(false);
    }
  };

  const handleDeleteRepo = async () => {
    if (!bridgeState.activeRepoId) return;
    const targetId = bridgeState.activeRepoId;
    try {
      const res = await ownerFetch(`/api/repo/${encodeURIComponent(targetId)}`, {
        method: "DELETE"
      });
      if (res.ok) {
        repoContextBridge.setActiveRepo(null);
        setTreeEntries([]);
        setSelectedFilePath(null);
        setFileContent("");
        setStatusNotice({ type: "info", text: `Clon '${targetId}' eliminado del sandbox.` });
        await refreshRepoList();
      }
    } catch (err: any) {
      setStatusNotice({ type: "error", text: err?.message || "Error eliminando clon." });
    }
  };

  const handleSearchRepo = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!bridgeState.activeRepoId || !searchQuery.trim()) return;
    setSearchLoading(true);
    setCenterMode("search");
    try {
      const res = await ownerFetch("/api/repo/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoId: bridgeState.activeRepoId,
          query: searchQuery.trim(),
          maxMatches: 50
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSearchMatches(data.matches || []);
      }
    } catch (err) {
      console.warn("Repo search error:", err);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleIngestIntoGraph = async () => {
    if (!bridgeState.activeRepoId) return;
    setIngesting(true);
    setStatusNotice({ type: "info", text: "Inyectando arquitectura del repositorio al Grafo Cognitivo..." });
    try {
      const res = await ownerFetch("/api/repo/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoId: bridgeState.activeRepoId, maxFiles: 25 })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "No se pudo inyectar al grafo.");
      }
      if (onRefreshGraph) onRefreshGraph();
      setStatusNotice({
        type: "success",
        text: `Inyectados ${data.added_nodes} nodos y ${data.added_edges} aristas de ${data.metadata.name} en el Grafo Reescribible.`
      });
    } catch (err: any) {
      setStatusNotice({ type: "error", text: err?.message || "Error en inyección al grafo." });
    } finally {
      setIngesting(false);
    }
  };

  const handleTrainQuaternionOnRepo = async () => {
    if (!bridgeState.activeRepoId) return;
    setTrainingQrnn(true);
    setStatusNotice({
      type: "info",
      text: "Extrayendo corpus fuente para entrenar Motor Cuaterniones V2 (QRNN WebWorker)..."
    });
    try {
      const res = await ownerFetch("/api/repo/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repoId: bridgeState.activeRepoId, maxFiles: 18 })
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.trainingCorpus) {
        throw new Error(data.error || "No se pudo extraer corpus del repositorio.");
      }
      const corpusSegments = String(data.trainingCorpus)
        .split(/\n{2,}/)
        .map((s: string) => s.trim())
        .filter((s: string) => s.length >= 20)
        .slice(0, 24);
      const trainResult = await clientEdgeEngine.trainQuaternionEngine(
        corpusSegments.length > 0 ? corpusSegments : [String(data.trainingCorpus).slice(0, 1200)],
        { epochs: 16, lr: 0.004 }
      );
      setStatusNotice({
        type: "success",
        text: `QRNN Cuaterniones V2 entrenado sobre ${bridgeState.activeRepoMeta?.name || "repo"} (Loss final: ${trainResult.finalLoss.toFixed(4)}, Epoch ${trainResult.epochsTrained}).`
      });
    } catch (err: any) {
      setStatusNotice({
        type: "error",
        text: err?.message || "Error entrenando QRNN sobre el repositorio."
      });
    } finally {
      setTrainingQrnn(false);
    }
  };

  const handleAskLlm = async (customPrompt?: string) => {
    const promptToRun = (customPrompt ?? llmQuery).trim();
    if (!promptToRun || !bridgeState.activeRepoId) return;
    if (!bridgeState.couplingEnabled) {
      repoContextBridge.setCouplingEnabled(true);
    }
    if (!customPrompt) setLlmQuery("");
    await onExecuteWithRepo(promptToRun);
  };

  const filteredEntries = useMemo(() => {
    const q = treeFilter.trim().toLowerCase();
    const list = q
      ? treeEntries.filter((e) => e.path.toLowerCase().includes(q))
      : treeEntries;
    return list.slice(0, 350);
  }, [treeEntries, treeFilter]);

  const activeMeta = bridgeState.activeRepoMeta;
  const topLanguages = useMemo(() => {
    if (!activeMeta?.languages) return [];
    return Object.entries(activeMeta.languages)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 5);
  }, [activeMeta]);

  return (
    <div className="space-y-4 font-mono">
      {/* Header Control Bar */}
      <div className="bg-slate-900/90 border border-cyan-500/30 rounded-2xl p-4 shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center">
              <FolderGit2 className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-cyan-300 tracking-wide uppercase">
                Acoplamiento GitHub & Workspace Cognitivo
              </h2>
              <p className="text-[11px] text-slate-400">
                Clona repositorios en sandbox aislado y acopla su árbol y código fuente directamente al sistema de inferencia LLM ({inferenceProvider}).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => repoContextBridge.setCouplingEnabled(!bridgeState.couplingEnabled)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                bridgeState.couplingEnabled && activeMeta
                  ? "bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.25)]"
                  : "bg-slate-800/80 border-slate-700 text-slate-400 hover:text-slate-200"
              }`}
            >
              {bridgeState.couplingEnabled ? (
                <Link2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Link2Off className="w-3.5 h-3.5 text-slate-500" />
              )}
              <span>
                {bridgeState.couplingEnabled
                  ? "Acoplado a Inferencia LLM: ON"
                  : "Acoplamiento LLM: OFF"}
              </span>
            </button>

            <select
              value={bridgeState.maxContextChars}
              onChange={(e) => repoContextBridge.setMaxContextChars(Number(e.target.value))}
              className="bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-[11px] text-cyan-300 focus:outline-none focus:border-cyan-400"
              title="Presupuesto máximo de caracteres del repositorio inyectados al LLM"
            >
              <option value={6000}>Contexto Ligero (6k chars)</option>
              <option value={14000}>Contexto Balanceado (14k chars)</option>
              <option value={24000}>Contexto Profundo (24k chars)</option>
            </select>
          </div>
        </div>

        {/* Clone URL & Branch Input */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-7">
            <input
              type="url"
              value={repoUrlInput}
              onChange={(e) => setRepoUrlInput(e.target.value)}
              placeholder="https://github.com/BaaRai/ARTEX.git"
              className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <input
              type="text"
              value={branchInput}
              onChange={(e) => setBranchInput(e.target.value)}
              placeholder="Rama (auto)"
              className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
            />
          </div>
          <div className="md:col-span-3 flex gap-2">
            <button
              onClick={handleCloneOrSync}
              disabled={cloning}
              className="flex-1 px-3 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
            >
              {cloning ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{cloning ? "Clonando..." : "Clonar / Sync"}</span>
            </button>

            {activeMeta && (
              <>
                <button
                  onClick={handlePull}
                  disabled={pulling}
                  title="Actualizar desde GitHub (git pull --ff-only)"
                  className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs flex items-center justify-center disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${pulling ? "animate-spin" : ""}`} />
                </button>
                <button
                  onClick={handleDeleteRepo}
                  title="Eliminar clon local"
                  className="px-2.5 py-2 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Status Notification */}
        {statusNotice && (
          <div
            className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-2 ${
              statusNotice.type === "success"
                ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-300"
                : statusNotice.type === "error"
                ? "bg-rose-950/40 border-rose-500/40 text-rose-300"
                : "bg-cyan-950/40 border-cyan-500/40 text-cyan-300"
            }`}
          >
            {statusNotice.type === "error" ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span className="break-words">{statusNotice.text}</span>
          </div>
        )}

        {/* Active Repo Metadata Strip + Cloned Repos Selector */}
        {clonedRepos.length > 0 && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-500 uppercase font-bold">Clonados:</span>
              {clonedRepos.map((repo) => (
                <button
                  key={repo.repoId}
                  onClick={() => {
                    repoContextBridge.setActiveRepo(repo);
                    setRepoUrlInput(repo.url);
                    void loadRepoTree(repo.repoId);
                  }}
                  className={`px-2.5 py-1 rounded-lg border transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeMeta?.repoId === repo.repoId
                      ? "bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <FolderGit2 className="w-3 h-3" />
                  <span>{repo.owner}/{repo.name}</span>
                </button>
              ))}
            </div>

            {activeMeta && (
              <div className="flex flex-wrap items-center gap-3 text-slate-400">
                <span className="flex items-center gap-1 text-emerald-300">
                  <GitBranch className="w-3 h-3" />
                  {activeMeta.branch}
                </span>
                <span className="flex items-center gap-1 text-amber-300">
                  <GitCommit className="w-3 h-3" />
                  {activeMeta.commitHash}
                </span>
                <span>{activeMeta.fileCount} archivos</span>
                <span>{(activeMeta.totalBytes / 1024).toFixed(1)} KB</span>
                <div className="hidden xl:flex items-center gap-1">
                  {topLanguages.map(([ext, cnt]) => (
                    <span
                      key={ext}
                      className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 text-[10px]"
                    >
                      {ext}:{cnt}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Puesta en Marcha Híbrida (Zambox Linux ↔ Termux WS) */}
      <HybridRepoRunnerSection
        activeMeta={activeMeta}
        repoUrlInput={repoUrlInput}
        branchInput={branchInput}
        onNotify={setStatusNotice}
      />

      {/* Main Workspace: File Explorer + Code Viewer / Search + LLM Coupling Console */}
      {!activeMeta ? (
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <FolderGit2 className="w-10 h-10 text-cyan-400/70 mx-auto" />
          <h3 className="text-sm font-bold text-slate-200">
            Ningún repositorio clonado todavía
          </h3>
          <p className="text-xs text-slate-400 max-w-xl mx-auto">
            Presiona <span className="text-cyan-300 font-bold">Clonar / Sync</span> arriba para clonar{" "}
            <code className="text-emerald-300">https://github.com/BaaRai/ARTEX.git</code> y habilitar la inspección de archivos, búsqueda y acoplamiento automático con el LLM.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: File Explorer & Pinned Context */}
          <div className="lg:col-span-4 bg-slate-900/80 border border-slate-800 rounded-2xl p-3 flex flex-col gap-3 max-h-[620px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-cyan-300 uppercase flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5" />
                Archivos ({filteredEntries.length}/{treeEntries.length})
              </span>
              {bridgeState.pinnedFiles.length > 0 && (
                <button
                  onClick={() => repoContextBridge.clearPinnedFiles()}
                  className="text-[10px] text-amber-300 hover:underline cursor-pointer"
                >
                  Limpiar fijados ({bridgeState.pinnedFiles.length})
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={treeFilter}
                onChange={(e) => setTreeFilter(e.target.value)}
                placeholder="Filtrar ruta o extensión..."
                className="w-full bg-slate-950 border border-slate-800 focus:border-cyan-500/60 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none"
              />
            </div>

            {/* Pinned Files Strip */}
            {bridgeState.pinnedFiles.length > 0 && (
              <div className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-2 space-y-1">
                <div className="text-[10px] font-bold text-amber-300 uppercase flex items-center gap-1">
                  <Pin className="w-3 h-3" />
                  Fijados en Contexto LLM:
                </div>
                <div className="flex flex-wrap gap-1">
                  {bridgeState.pinnedFiles.map((fp) => (
                    <button
                      key={fp}
                      onClick={() => void openRepoFile(activeMeta.repoId, fp)}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40 hover:bg-amber-500/30 truncate max-w-[180px] cursor-pointer"
                      title={fp}
                    >
                      {fp.split("/").pop()}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* File Tree List */}
            <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
              {filteredEntries.map((entry) => {
                const isSelected = selectedFilePath === entry.path;
                const isPinned = bridgeState.pinnedFiles.includes(entry.path);
                return (
                  <div
                    key={entry.path}
                    className={`group flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg text-[11px] transition-colors ${
                      isSelected
                        ? "bg-cyan-500/20 border border-cyan-500/40 text-cyan-200"
                        : "hover:bg-slate-800/70 text-slate-300 border border-transparent"
                    }`}
                  >
                    <button
                      onClick={() => void openRepoFile(activeMeta.repoId, entry.path)}
                      className="flex-1 text-left flex items-center gap-1.5 truncate cursor-pointer"
                      title={entry.path}
                    >
                      <FileCode2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          entry.isBinary ? "text-slate-600" : "text-emerald-400/80"
                        }`}
                      />
                      <span className="truncate">{entry.path}</span>
                    </button>
                    {!entry.isBinary && (
                      <button
                        onClick={() => repoContextBridge.togglePinnedFile(entry.path)}
                        title={
                          isPinned
                            ? "Quitar del contexto fijado del LLM"
                            : "Fijar archivo para que el LLM siempre lo lea"
                        }
                        className={`p-1 rounded transition-colors cursor-pointer ${
                          isPinned
                            ? "text-amber-300 bg-amber-500/20"
                            : "text-slate-600 hover:text-amber-300 opacity-70 group-hover:opacity-100"
                        }`}
                      >
                        <Pin className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Cognitive Integration Actions */}
            <div className="pt-2 border-t border-slate-800 grid grid-cols-2 gap-2">
              <button
                onClick={handleIngestIntoGraph}
                disabled={ingesting}
                className="px-2.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                title="Convierte archivos clave en nodos y aristas dentro del Grafo Cognitivo Reescribible"
              >
                <Database className="w-3.5 h-3.5" />
                <span>{ingesting ? "Inyectando..." : "Inyectar Grafo"}</span>
              </button>
              <button
                onClick={handleTrainQuaternionOnRepo}
                disabled={trainingQrnn}
                className="px-2.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[10px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                title="Entrena el Motor de Cuaterniones V2 (WebWorker) con el corpus de código del repositorio"
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>{trainingQrnn ? "Entrenando..." : "Entrenar QRNN V2"}</span>
              </button>
            </div>
          </div>

          {/* Right Column: Code Viewer / Grep Search + Direct LLM Workspace */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            {/* Viewer & Search Card */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCenterMode("viewer")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      centerMode === "viewer"
                        ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Visor de Archivo
                  </button>
                  <button
                    onClick={() => setCenterMode("search")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      centerMode === "search"
                        ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Buscar en Código ({searchMatches.length})
                  </button>
                </div>

                <form onSubmit={handleSearchRepo} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar símbolo o texto (grep)..."
                    className="bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-lg px-2.5 py-1 text-xs text-slate-200 placeholder-slate-500 focus:outline-none w-52"
                  />
                  <button
                    type="submit"
                    disabled={searchLoading}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-bold cursor-pointer"
                  >
                    {searchLoading ? "..." : "Buscar"}
                  </button>
                </form>
              </div>

              {centerMode === "viewer" ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <div className="flex items-center gap-2 truncate">
                      <span className="text-emerald-300 font-bold truncate">
                        {selectedFilePath || "Ningún archivo seleccionado"}
                      </span>
                      {selectedFilePath && (
                        <span>
                          ({fileLineCount} líneas • {(fileSizeBytes / 1024).toFixed(1)} KB
                          {fileTruncated ? " • truncado" : ""})
                        </span>
                      )}
                    </div>
                    {selectedFilePath && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => repoContextBridge.togglePinnedFile(selectedFilePath)}
                          className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                            bridgeState.pinnedFiles.includes(selectedFilePath)
                              ? "bg-amber-500/20 border-amber-400 text-amber-300"
                              : "bg-slate-950 border-slate-700 text-slate-300 hover:border-amber-400"
                          }`}
                        >
                          <Pin className="w-3 h-3" />
                          {bridgeState.pinnedFiles.includes(selectedFilePath)
                            ? "Fijado en LLM"
                            : "Fijar para LLM"}
                        </button>
                        <button
                          onClick={() =>
                            handleAskLlm(
                              `Analiza en detalle el archivo '${selectedFilePath}' del repositorio ${activeMeta.name}: explica su responsabilidad, funciones principales y posibles mejoras.`
                            )
                          }
                          disabled={thinkLoading}
                          className="px-2 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          Analizar con LLM
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 max-h-[300px] overflow-auto text-[11px] leading-relaxed">
                    {fileLoading ? (
                      <div className="text-cyan-400 animate-pulse">Cargando archivo...</div>
                    ) : (
                      <pre className="text-slate-200 whitespace-pre-wrap break-words font-mono">
                        <code>{fileContent}</code>
                      </pre>
                    )}
                  </div>
                </>
              ) : (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-2 max-h-[330px] overflow-y-auto space-y-1">
                  {searchLoading ? (
                    <div className="text-xs text-cyan-400 p-3 animate-pulse">
                      Ejecutando grep en {activeMeta.name}...
                    </div>
                  ) : searchMatches.length === 0 ? (
                    <div className="text-xs text-slate-500 p-3">
                      Sin coincidencias. Ingresa una palabra clave, función o tipo arriba y presiona Buscar.
                    </div>
                  ) : (
                    searchMatches.map((m, i) => (
                      <button
                        key={`${m.path}-${m.line}-${i}`}
                        onClick={() => void openRepoFile(activeMeta.repoId, m.path)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-900 border border-transparent hover:border-cyan-500/30 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-cyan-300 font-bold flex items-center gap-1">
                            <ChevronRight className="w-3 h-3" />
                            {m.path}
                          </span>
                          <span className="text-amber-300">Línea {m.line}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate pl-4">
                          {m.preview}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Direct LLM Interaction Panel Coupled to Repo */}
            <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-extrabold text-emerald-300 uppercase flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-400" />
                    Trabajar con el LLM sobre {activeMeta.owner}/{activeMeta.name}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Cada consulta aquí (y en Terminal/Chat) inyecta automáticamente la estructura y los archivos más relevantes del clon.
                  </p>
                </div>
                {bridgeState.lastInjectedFiles.length > 0 && (
                  <span className="text-[10px] px-2 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/30 text-emerald-300">
                    Último contexto: {bridgeState.lastInjectedFiles.length} archivos ({bridgeState.lastContextChars} chars)
                  </span>
                )}
              </div>

              {/* Quick Prompts */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  {
                    label: "Arquitectura completa",
                    prompt: `Analiza la arquitectura completa del repositorio ${activeMeta.name}: propósito, stack, módulos clave y flujo principal.`
                  },
                  {
                    label: "Puntos de entrada",
                    prompt: `Identifica y explica los puntos de entrada, configuración y comandos principales de ${activeMeta.name}.`
                  },
                  {
                    label: "Auditoría técnica",
                    prompt: `Realiza una auditoría técnica del código indexado de ${activeMeta.name}: manejo de errores, seguridad, concurrencia y oportunidades de mejora.`
                  },
                  {
                    label: "Plan de nueva feature",
                    prompt: `Basándote en la estructura real de ${activeMeta.name}, propón cómo implementar una extensión limpia respetando sus convenciones y módulos.`
                  }
                ].map((preset) => (
                  <button
                    key={preset.label}
                    onClick={() => void handleAskLlm(preset.prompt)}
                    disabled={thinkLoading}
                    className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-emerald-950/40 border border-slate-700 hover:border-emerald-500/40 text-[11px] text-slate-300 hover:text-emerald-200 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Prompt Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={llmQuery}
                  onChange={(e) => setLlmQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleAskLlm();
                    }
                  }}
                  placeholder={`Pregunta o pide cambios/análisis sobre ${activeMeta.name} usando ${inferenceProvider}...`}
                  className="flex-1 bg-slate-950 border border-slate-700 focus:border-emerald-400 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
                />
                <button
                  onClick={() => void handleAskLlm()}
                  disabled={thinkLoading || !llmQuery.trim()}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {thinkLoading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{thinkLoading ? "Pensando..." : "Ejecutar"}</span>
                </button>
              </div>

              {/* Injected files trace */}
              {bridgeState.lastInjectedFiles.length > 0 && (
                <div className="text-[10px] text-slate-400 flex flex-wrap items-center gap-1">
                  <span className="text-slate-500">Archivos leídos por el LLM:</span>
                  {bridgeState.lastInjectedFiles.map((f) => (
                    <span
                      key={f}
                      className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-cyan-300"
                    >
                      {f}
                    </span>
                  ))}
                </div>
              )}

              {/* Latest Response Box */}
              {latestResponse && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-1.5 max-h-[320px] overflow-y-auto">
                  <div className="flex items-center justify-between text-[10px] text-slate-400 border-b border-slate-800 pb-1">
                    <span className="text-emerald-400 font-bold">
                      Última Inferencia ({latestResponse.solution_path || inferenceProvider})
                    </span>
                    <span>{latestResponse.processing_time_ms} ms</span>
                  </div>
                  <div className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {latestResponse.response}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
