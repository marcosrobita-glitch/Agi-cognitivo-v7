import React, { useState, useEffect } from "react";
import {
  Share2,
  Database,
  ShieldCheck,
  RefreshCw,
  Download,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  FileCode,
  Link,
  Lock,
  Layers,
  Network as NetworkIcon,
  Layout
} from "lucide-react";
import { IpfsSyncResult, ImmutabilityAuditReport } from "../engine/ipfsSyncService";
import { InteractiveDagGraphVisualizer } from "./InteractiveDagGraphVisualizer";

interface IpfsPersistenceSyncPanelProps {
  onSyncIpfs: () => Promise<IpfsSyncResult>;
  onAuditIpfs: () => Promise<ImmutabilityAuditReport>;
  onGetSnapshot: () => Promise<any>;
  isEdgeMode: boolean;
}

export const IpfsPersistenceSyncPanel: React.FC<IpfsPersistenceSyncPanelProps> = ({
  onSyncIpfs,
  onAuditIpfs,
  onGetSnapshot,
  isEdgeMode
}) => {
  const [syncData, setSyncData] = useState<IpfsSyncResult | null>(null);
  const [auditReport, setAuditReport] = useState<ImmutabilityAuditReport | null>(null);
  const [snapshotJson, setSnapshotJson] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"graph" | "dag" | "audit" | "json">("graph");

  // Initial Sync
  const handleSync = async () => {
    setLoading(true);
    try {
      const res = await onSyncIpfs();
      setSyncData(res);
    } catch (e) {
      console.error("IPFS sync error:", e);
    }
    setLoading(false);
  };

  const handleAudit = async () => {
    setLoading(true);
    try {
      const report = await onAuditIpfs();
      setAuditReport(report);
      setActiveTab("audit");
    } catch (e) {
      console.error("IPFS audit error:", e);
    }
    setLoading(false);
  };

  const handleFetchSnapshot = async () => {
    try {
      const json = await onGetSnapshot();
      setSnapshotJson(JSON.stringify(json, null, 2));
      setActiveTab("json");
    } catch (e) {
      console.error("IPFS snapshot error:", e);
    }
  };

  useEffect(() => {
    handleSync();
  }, [isEdgeMode]);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900/90 border border-emerald-500/40 rounded-2xl p-5 shadow-2xl backdrop-blur-md space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400">
              <Share2 className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold font-mono text-slate-100 uppercase tracking-wider">
                  SERVICIO DE PERSISTENCIA & SINCRONIZACIÓN IPFS
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {isEdgeMode ? "BORDE PWA INDEXEDDB" : "RED IPFS SERVIDOR"}
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono mt-0.5">
                Garantiza la inmutabilidad criptográfica y persistencia distribuida Merkle DAG de los nodos cognitivos localmente.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSync}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 font-mono text-xs font-bold flex items-center gap-2 transition-all shadow-md shadow-emerald-950/40 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              {loading ? "Sincronizando..." : "Sincronizar IPFS"}
            </button>

            <button
              onClick={handleAudit}
              disabled={loading}
              className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 font-mono text-xs font-bold flex items-center gap-2 transition-all shadow-md shadow-cyan-950/40 disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              Auditar Inmutabilidad
            </button>

            <button
              onClick={handleFetchSnapshot}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-mono text-xs flex items-center gap-1.5 transition-all"
            >
              <FileCode className="w-4 h-4 text-amber-400" />
              JSON IPLD
            </button>
          </div>
        </div>

        {/* IPFS Root & Peers Bar */}
        {syncData && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-slate-800 font-mono text-xs">
            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1">
              <div className="text-[10px] text-slate-400 font-bold uppercase flex items-center gap-1">
                <Lock className="w-3 h-3 text-emerald-400" /> CID Raíz Merkle DAG (v0):
              </div>
              <code className="text-emerald-300 font-mono text-[11px] block truncate">{syncData.root_cid}</code>
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1">
              <div className="text-[10px] text-slate-400 font-bold uppercase flex items-center gap-1">
                <Layers className="w-3 h-3 text-cyan-400" /> CID Raíz Base32 (v1):
              </div>
              <code className="text-cyan-300 font-mono text-[11px] block truncate">{syncData.root_cid_v1}</code>
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 space-y-1">
              <div className="text-[10px] text-slate-400 font-bold uppercase flex items-center gap-1">
                <NetworkIcon className="w-3 h-3 text-amber-400" /> Estado de Red & Nodos:
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-300">{syncData.total_nodes_synced} Bloques Fijados</span>
                <span className="text-emerald-400 font-bold">{syncData.ipfs_peers.length} Pares Activos</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Tabs Control */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2 font-mono text-xs overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveTab("graph")}
          className={`px-4 py-2 rounded-lg font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeTab === "graph"
              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-lg shadow-emerald-950/50"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Layout className="w-4 h-4 text-emerald-400" />
          Grafo Interactivo DAG ({syncData?.dag_blocks.length || 0})
        </button>

        <button
          onClick={() => setActiveTab("dag")}
          className={`px-4 py-2 rounded-lg font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeTab === "dag"
              ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Database className="w-4 h-4" />
          Lista de Bloques ({syncData?.dag_blocks.length || 0})
        </button>

        <button
          onClick={() => setActiveTab("audit")}
          className={`px-4 py-2 rounded-lg font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeTab === "audit"
              ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Auditoría Inmutabilidad {auditReport ? `(${auditReport.valid_nodes}/${auditReport.total_audited})` : ""}
        </button>

        <button
          onClick={() => setActiveTab("json")}
          className={`px-4 py-2 rounded-lg font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeTab === "json"
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <FileCode className="w-4 h-4" />
          IPLD Merkle DAG JSON
        </button>
      </div>

      {/* Tab 0: Interactive Visual Graph */}
      {activeTab === "graph" && (
        <InteractiveDagGraphVisualizer
          nodes={syncData?.dag_blocks.map((b) => ({ ...b.node, cid: b.cid, parent_id: b.parent_cid })) || []}
          title="Grafo Permamente de Memoria AGI IPFS"
          subtitle="Red Merkle DAG inmutable sincronizada con pares IPFS"
          height="560px"
        />
      )}

      {/* Tab 1: Merkle DAG List View */}
      {activeTab === "dag" && syncData && (
        <div className="space-y-3 font-mono">
          {syncData.dag_blocks.map((block, idx) => (
            <div
              key={block.cid}
              className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 space-y-2 hover:border-slate-700 transition-all"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-[10px]">
                    #{idx + 1}
                  </span>
                  <span className="font-bold text-slate-200 truncate max-w-md">{block.node.input_data}</span>
                </div>

                <div className="flex items-center gap-2 text-[11px] shrink-0">
                  <span className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-500/30 font-bold">
                    INMUTABLE
                  </span>
                  <span className="text-slate-400">{block.size} Bytes</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] pt-2 border-t border-slate-800/80">
                <div className="bg-slate-950 p-2 rounded border border-slate-900 space-y-0.5">
                  <div className="text-[9px] text-slate-500 uppercase font-bold">CID de Bloque IPFS:</div>
                  <code className="text-emerald-400 text-[10px]">{block.cid}</code>
                </div>

                <div className="bg-slate-950 p-2 rounded border border-slate-900 space-y-0.5">
                  <div className="text-[9px] text-slate-500 uppercase font-bold">Padre en Cadena Merkle:</div>
                  <code className="text-cyan-400 text-[10px]">{block.parent_cid || "Raíz Inicial (Genesis)"}</code>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                <span>Respuesta: {block.node.solution_path}</span>
                <a
                  href={block.gateway_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 text-[10px]"
                >
                  Gateway Público <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Immutability Audit Report */}
      {activeTab === "audit" && auditReport && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4 font-mono text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div>
              <h3 className="font-bold text-slate-100 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                REPORTE DE AUDITORÍA CRIPTOGRÁFICA DE INMUTABILIDAD
              </h3>
              <p className="text-slate-400 text-[11px]">Verificación de integridad SHA-256 contra CIDs asignados</p>
            </div>
            <div className="text-right">
              <span className="text-emerald-400 font-bold text-sm">{auditReport.valid_nodes} / {auditReport.total_audited} VÁLIDOS</span>
            </div>
          </div>

          <div className="space-y-2">
            {auditReport.details.map((item) => (
              <div key={item.id} className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-slate-200">Nodo ID: {item.id}</div>
                  <div className="text-[10px] text-slate-400">CID: {item.cid}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  {item.valid ? (
                    <span className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold flex items-center gap-1 text-[10px]">
                      <CheckCircle2 className="w-3.5 h-3.5" /> INMUTABLE VERIFICADO
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold flex items-center gap-1 text-[10px]">
                      <AlertTriangle className="w-3.5 h-3.5" /> ALTERADO
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Snapshot JSON */}
      {activeTab === "json" && snapshotJson && (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 font-mono">
          <div className="flex items-center justify-between text-xs text-slate-400 pb-2 border-b border-slate-800">
            <span>OBJETO IPLD MERKLE DAG DE LA MEMORIA</span>
            <button
              onClick={() => {
                const blob = new Blob([snapshotJson], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `ipfs_dag_snapshot_${Date.now()}.json`;
                a.click();
              }}
              className="text-amber-400 hover:text-amber-300 flex items-center gap-1 font-bold"
            >
              <Download className="w-3.5 h-3.5" /> Descargar JSON
            </button>
          </div>
          <pre className="text-slate-300 text-[11px] overflow-x-auto max-h-[500px] p-2 bg-slate-900/50 rounded-lg">
            {snapshotJson}
          </pre>
        </div>
      )}
    </div>
  );
};
