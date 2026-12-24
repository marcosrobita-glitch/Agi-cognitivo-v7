// Custom Hook: useGpuCompute
// WebGL Compute Shaders / GPGPU 4D Quaternion Tensor Accelerator Hook for PWA Browser Edge

import { useState, useEffect, useCallback, useRef } from "react";
import { Vector4D } from "../engine/quaternions";
import { webglQuaternionAccelerator, GpuHardwareMetrics } from "../engine/webglQuaternionAccelerator";
import { ProbabilisticQuaternionEngine } from "../engine/agicoreEngine";

export interface UseGpuComputeResult {
  metrics: GpuHardwareMetrics;
  isGpuActive: boolean;
  bypassMode: "PWA_WEBGL_GPGPU" | "CPU_SIMD_FALLBACK";
  lastLatencyMs: number;
  totalGpuOpsCount: number;
  estimatedGflops: number;

  // Offloaded Compute Acceleration Methods
  fuseQuaternions: (q1: Vector4D, q2: Vector4D, weight?: number) => Vector4D;
  computeAttentionScores: (
    queryVector: Vector4D,
    contextVectors: Vector4D[],
    weightMatrix?: number[][],
    temperature?: number
  ) => number[];
  batchSimilarity: (queryVector: Vector4D, candidates: Vector4D[]) => number[];
  runProbabilisticInference: (query: string, context?: Record<string, any>) => any;
  setForceGpuBypass: (enabled: boolean) => void;
  refreshMetrics: () => void;
}

export function useGpuCompute(): UseGpuComputeResult {
  const engineRef = useRef<ProbabilisticQuaternionEngine | null>(null);

  if (!engineRef.current) {
    engineRef.current = new ProbabilisticQuaternionEngine();
  }

  const [metrics, setMetrics] = useState<GpuHardwareMetrics>(() =>
    webglQuaternionAccelerator.getHardwareMetrics()
  );

  const refreshMetrics = useCallback(() => {
    setMetrics(webglQuaternionAccelerator.getHardwareMetrics());
  }, []);

  useEffect(() => {
    refreshMetrics();
  }, [refreshMetrics]);

  const fuseQuaternions = useCallback(
    (q1: Vector4D, q2: Vector4D, weight: number = 0.7): Vector4D => {
      const res = webglQuaternionAccelerator.fuseQuaternionsGpu(q1, q2, weight);
      refreshMetrics();
      return res;
    },
    [refreshMetrics]
  );

  const computeAttentionScores = useCallback(
    (
      queryVector: Vector4D,
      contextVectors: Vector4D[],
      weightMatrix?: number[][],
      temperature: number = 0.7
    ): number[] => {
      const wm =
        weightMatrix ||
        engineRef.current?.weight_matrix || [
          [0.92, 0.05, -0.02, 0.01],
          [0.03, 0.88, 0.08, -0.04],
          [-0.01, 0.04, 0.95, 0.02],
          [0.02, -0.03, 0.01, 0.91]
        ];
      const res = webglQuaternionAccelerator.computeAttentionScoresGpu(
        queryVector,
        contextVectors,
        wm,
        temperature
      );
      refreshMetrics();
      return res.scores;
    },
    [refreshMetrics]
  );

  const batchSimilarity = useCallback(
    (queryVector: Vector4D, candidates: Vector4D[]): number[] => {
      const res = webglQuaternionAccelerator.batchSimilarityGpu(queryVector, candidates);
      refreshMetrics();
      return res;
    },
    [refreshMetrics]
  );

  const runProbabilisticInference = useCallback(
    (query: string, context: Record<string, any> = {}) => {
      if (!engineRef.current) {
        engineRef.current = new ProbabilisticQuaternionEngine();
      }
      const prediction = engineRef.current.predictNextToken(query, context);
      refreshMetrics();
      return prediction;
    },
    [refreshMetrics]
  );

  const setForceGpuBypass = useCallback(
    (enabled: boolean) => {
      webglQuaternionAccelerator.setForceBypass(enabled);
      refreshMetrics();
    },
    [refreshMetrics]
  );

  return {
    metrics,
    isGpuActive: metrics.isGpuActive,
    bypassMode: metrics.bypassMode,
    lastLatencyMs: metrics.lastLatencyMs,
    totalGpuOpsCount: metrics.totalGpuOpsCount,
    estimatedGflops: metrics.estimatedGflops,
    fuseQuaternions,
    computeAttentionScores,
    batchSimilarity,
    runProbabilisticInference,
    setForceGpuBypass,
    refreshMetrics
  };
}
