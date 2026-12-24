import React from "react";

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  declare props: Readonly<{ children: React.ReactNode }>;
  declare state: AppErrorBoundaryState;

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    const message =
      error instanceof Error ? error.message : String(error || "Error inesperado de renderizado");
    return { hasError: true, errorMessage: message };
  }

  componentDidCatch(error: unknown, errorInfo: React.ErrorInfo): void {
    console.error("[AppErrorBoundary] Runtime UI error captured:", error, errorInfo);
  }

  private handleResetAndReload = async () => {
    try {
      if (typeof window !== "undefined" && "caches" in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {
      // Ignore cache cleanup failures
    }
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "100vh",
            backgroundColor: "#020617",
            color: "#e2e8f0",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
          }}
        >
          <div
            style={{
              maxWidth: "540px",
              width: "100%",
              backgroundColor: "#0f172a",
              border: "1px solid rgba(244, 63, 94, 0.45)",
              borderRadius: "16px",
              padding: "24px",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.55)",
            }}
          >
            <h1 style={{ fontSize: "16px", fontWeight: 700, color: "#fda4af", marginBottom: "10px" }}>
              Recuperación Cognitiva de Interfaz
            </h1>
            <p style={{ fontSize: "13px", color: "#cbd5e1", lineHeight: 1.5, marginBottom: "14px" }}>
              Se detectó una excepción al inicializar la interfaz web:
            </p>
            <pre
              style={{
                fontSize: "12px",
                backgroundColor: "#020617",
                color: "#fca5a5",
                padding: "12px",
                borderRadius: "10px",
                border: "1px solid #1e293b",
                overflowX: "auto",
                whiteSpace: "pre-wrap",
                marginBottom: "18px",
              }}
            >
              {this.state.errorMessage}
            </pre>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              style={{
                backgroundColor: "#10b981",
                color: "#020617",
                border: "none",
                borderRadius: "10px",
                padding: "10px 16px",
                fontWeight: 700,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              Limpiar caché y recargar aplicación
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
