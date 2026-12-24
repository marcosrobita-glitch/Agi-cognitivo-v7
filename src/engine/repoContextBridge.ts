import { safeStorage } from "../utils/safeStorage";
import { ownerFetch } from "../utils/ownerSessionBridge";

export interface ActiveRepoMetadata {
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

export interface RepoBridgeState {
  repoUrl: string;
  activeRepoId: string | null;
  activeRepoMeta: ActiveRepoMetadata | null;
  couplingEnabled: boolean;
  pinnedFiles: string[];
  maxContextChars: number;
  lastInjectedFiles: string[];
  lastContextChars: number;
}

const STORAGE_KEY = "cognitive_agi_github_repo_bridge_v1";
const DEFAULT_REPO_URL = "https://github.com/BaaRai/ARTEX.git";

class RepoContextBridge {
  private state: RepoBridgeState;
  private listeners = new Set<(state: RepoBridgeState) => void>();

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): RepoBridgeState {
    try {
      const raw = safeStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          repoUrl: typeof parsed.repoUrl === "string" && parsed.repoUrl.trim() ? parsed.repoUrl : DEFAULT_REPO_URL,
          activeRepoId: typeof parsed.activeRepoId === "string" ? parsed.activeRepoId : null,
          activeRepoMeta: parsed.activeRepoMeta || null,
          couplingEnabled: typeof parsed.couplingEnabled === "boolean" ? parsed.couplingEnabled : true,
          pinnedFiles: Array.isArray(parsed.pinnedFiles) ? parsed.pinnedFiles.slice(0, 30) : [],
          maxContextChars: typeof parsed.maxContextChars === "number" ? parsed.maxContextChars : 14000,
          lastInjectedFiles: Array.isArray(parsed.lastInjectedFiles) ? parsed.lastInjectedFiles : [],
          lastContextChars: typeof parsed.lastContextChars === "number" ? parsed.lastContextChars : 0
        };
      }
    } catch {}
    return {
      repoUrl: DEFAULT_REPO_URL,
      activeRepoId: null,
      activeRepoMeta: null,
      couplingEnabled: true,
      pinnedFiles: [],
      maxContextChars: 14000,
      lastInjectedFiles: [],
      lastContextChars: 0
    };
  }

  private persist(): void {
    try {
      safeStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {}
  }

  private emit(): void {
    const snapshot = this.getState();
    this.listeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch {}
    });
  }

  public getState(): RepoBridgeState {
    return {
      ...this.state,
      pinnedFiles: [...this.state.pinnedFiles],
      lastInjectedFiles: [...this.state.lastInjectedFiles]
    };
  }

  public subscribe(listener: (state: RepoBridgeState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setRepoUrl(repoUrl: string): void {
    this.state.repoUrl = repoUrl;
    this.persist();
    this.emit();
  }

  public setActiveRepo(meta: ActiveRepoMetadata | null): void {
    const prevId = this.state.activeRepoId;
    this.state.activeRepoMeta = meta;
    this.state.activeRepoId = meta ? meta.repoId : null;
    if (meta && prevId !== meta.repoId) {
      this.state.pinnedFiles = [];
      this.state.lastInjectedFiles = [];
      this.state.lastContextChars = 0;
    }
    this.persist();
    this.emit();
  }

  public setCouplingEnabled(enabled: boolean): void {
    this.state.couplingEnabled = enabled;
    this.persist();
    this.emit();
  }

  public setMaxContextChars(chars: number): void {
    this.state.maxContextChars = Math.max(2000, Math.min(36000, Math.round(chars)));
    this.persist();
    this.emit();
  }

  public togglePinnedFile(filePath: string): void {
    const exists = this.state.pinnedFiles.includes(filePath);
    if (exists) {
      this.state.pinnedFiles = this.state.pinnedFiles.filter((p) => p !== filePath);
    } else {
      this.state.pinnedFiles = [...this.state.pinnedFiles.slice(-19), filePath];
    }
    this.persist();
    this.emit();
  }

  public clearPinnedFiles(): void {
    this.state.pinnedFiles = [];
    this.persist();
    this.emit();
  }

  public async syncWithServerRepos(): Promise<ActiveRepoMetadata[]> {
    try {
      const res = await ownerFetch("/api/repo/list");
      if (!res.ok) return [];
      const data = await res.json();
      const repos: ActiveRepoMetadata[] = Array.isArray(data.repos) ? data.repos : [];
      if (repos.length > 0) {
        const matched = this.state.activeRepoId
          ? repos.find((r) => r.repoId === this.state.activeRepoId)
          : repos[0];
        if (matched) {
          this.state.activeRepoId = matched.repoId;
          this.state.activeRepoMeta = matched;
          this.state.repoUrl = matched.url;
        } else if (!this.state.activeRepoId) {
          this.state.activeRepoId = repos[0].repoId;
          this.state.activeRepoMeta = repos[0];
        }
        this.persist();
        this.emit();
      } else if (this.state.activeRepoId) {
        this.state.activeRepoId = null;
        this.state.activeRepoMeta = null;
        this.persist();
        this.emit();
      }
      return repos;
    } catch {
      return [];
    }
  }

  public async fetchActiveContextForPrompt(
    userQuery: string,
    compact: boolean = false
  ): Promise<{
    contextText: string;
    includedFiles: string[];
    repoId: string;
    repoLabel: string;
  } | null> {
    if (!this.state.couplingEnabled || !this.state.activeRepoId) {
      return null;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    try {
      const maxChars = compact ? Math.min(2800, this.state.maxContextChars) : this.state.maxContextChars;
      const res = await ownerFetch("/api/repo/context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          repoId: this.state.activeRepoId,
          query: userQuery,
          pinnedPaths: this.state.pinnedFiles,
          maxChars,
          compact
        })
      });

      if (!res.ok) {
        if (res.status === 404) {
          this.state.activeRepoId = null;
          this.state.activeRepoMeta = null;
          this.persist();
          this.emit();
        }
        return null;
      }

      const data = await res.json();
      if (!data.success || !data.bundle?.contextText) return null;

      this.state.lastInjectedFiles = Array.isArray(data.bundle.includedFiles) ? data.bundle.includedFiles : [];
      this.state.lastContextChars = data.bundle.charCount || data.bundle.contextText.length;
      this.persist();
      this.emit();

      return {
        contextText: data.bundle.contextText,
        includedFiles: this.state.lastInjectedFiles,
        repoId: this.state.activeRepoId,
        repoLabel: this.state.activeRepoMeta
          ? `${this.state.activeRepoMeta.owner}/${this.state.activeRepoMeta.name}`
          : this.state.activeRepoId
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

export const repoContextBridge = new RepoContextBridge();
