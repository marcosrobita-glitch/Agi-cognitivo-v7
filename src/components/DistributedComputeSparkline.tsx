import React from "react";

interface TelemetryPoint {
  timestamp: number;
  cpuPercent: number;
  ramPercent: number;
  activeJobs: number;
  avgLatencyMs: number;
}

interface DistributedComputeSparklineProps {
  history: TelemetryPoint[];
  height?: number;
}

export const DistributedComputeSparkline: React.FC<DistributedComputeSparklineProps> = ({
  history,
  height = 128,
}) => {
  const width = 640;
  const padX = 28;
  const padY = 14;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  if (!history || history.length === 0) {
    return (
      <div
        className="w-full rounded-xl border border-dashed border-slate-800 bg-slate-950/60 flex items-center justify-center text-xs font-mono text-slate-500"
        style={{ height }}
      >
        Sin muestras de telemetría aún — enlaza el servidor remoto para graficar CPU y RAM en vivo.
      </div>
    );
  }

  const points = history.length === 1 ? [history[0], history[0]] : history;
  const buildPath = (key: "cpuPercent" | "ramPercent") =>
    points
      .map((pt, idx) => {
        const x = padX + (idx / Math.max(1, points.length - 1)) * chartW;
        const clamped = Math.min(100, Math.max(0, pt[key]));
        const y = padY + chartH - (clamped / 100) * chartH;
        return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  const buildArea = (key: "cpuPercent" | "ramPercent") => {
    const line = buildPath(key);
    const endX = (padX + chartW).toFixed(1);
    const startX = padX.toFixed(1);
    const baseY = (padY + chartH).toFixed(1);
    return `${line} L${endX},${baseY} L${startX},${baseY} Z`;
  };

  return (
    <div className="w-full rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
      <div className="flex items-center justify-between mb-2 text-[11px] font-mono">
        <span className="text-slate-400">Histórico remoto ({history.length} muestras)</span>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5 text-cyan-300">
            <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" />
            CPU %
          </span>
          <span className="flex items-center gap-1.5 text-emerald-300">
            <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" />
            RAM %
          </span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="Gráfico de uso de CPU y RAM del servidor remoto"
      >
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = padY + chartH - (tick / 100) * chartH;
          return (
            <g key={tick}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#1e293b"
                strokeWidth="1"
                strokeDasharray={tick === 0 || tick === 100 ? undefined : "3 3"}
              />
              <text
                x={padX - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-500 text-[9px] font-mono"
              >
                {tick}
              </text>
            </g>
          );
        })}
        <path d={buildArea("ramPercent")} fill="rgba(16, 185, 129, 0.10)" />
        <path d={buildArea("cpuPercent")} fill="rgba(34, 211, 238, 0.12)" />
        <path d={buildPath("ramPercent")} fill="none" stroke="#10b981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d={buildPath("cpuPercent")} fill="none" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
};
