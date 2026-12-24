// Transparent fetch wrapper (web lockdown removed per owner request)
type Listener = (token: string | null) => void;

class OwnerSessionBridge {
  private listeners = new Set<Listener>();

  public getToken(): string | null {
    return null;
  }

  public getExpiresAt(): number | null {
    return null;
  }

  public setSession(_token: string | null, _expiresAt: number | null = null): void {
    this.notify();
  }

  public clear(): void {
    this.notify();
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const fn of this.listeners) {
      try {
        fn(null);
      } catch {
        // Ignore subscriber error
      }
    }
  }

  public fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    return window.fetch(input, init);
  };

  public installFetchInterceptor(): void {
    // No-op: global lockdown removed
  }
}

export const ownerSessionBridge = new OwnerSessionBridge();
export const ownerFetch: typeof window.fetch = (input, init) => window.fetch(input, init);
