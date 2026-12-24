import test from "node:test";
import assert from "node:assert/strict";
import {
  computeSoftmaxProbabilities,
  executeLocalExpertComputation,
  MOE_EXPERT_BANK,
  routePromptToMoEExperts,
  sanitizeExpertShards,
  synthesizeMoEOutputs,
} from "./moeDistributedRouter";
import {
  generateComputeToken,
  type DistributedComputeNode,
} from "./distributedComputeLogic";

function makeOnlineNode(
  nodeId: string,
  role: DistributedComputeNode["role"],
  expertShards: string[],
  now: number
): DistributedComputeNode {
  const { tokenHash, tokenPrefix } = generateComputeToken();
  return {
    nodeId,
    name: `Nodo ${nodeId}`,
    description: "Remote MoE shard worker",
    role,
    createdAt: now - 30_000,
    updatedAt: now - 1_000,
    pairedAt: now - 20_000,
    lastHeartbeatAt: now - 2_000,
    lastAutoWakeAt: null,
    tokenHash,
    tokenPrefix,
    directApiUrl: null,
    autoMode: true,
    desiredState: "active",
    revoked: false,
    authMode: "auto_handshake",
    expertShards,
    thresholds: {
      autoWakeCpuPercent: 60,
      autoWakeRamPercent: 75,
      maxConcurrentJobs: 4,
      ramLimitMb: 1024,
      idlePauseSeconds: 180,
    },
    latestTelemetry: {
      timestamp: now - 2_000,
      cpuPercent: 18,
      cpuCores: 4,
      loadAvg1m: 0.35,
      ramTotalMb: 4096,
      ramUsedMb: 1024,
      ramFreeMb: 3072,
      ramPercent: 25,
      heapUsedMb: 60,
      rssMb: 120,
      eventLoopLagMs: 1.5,
      uptimeSeconds: 120,
      activeJobs: 0,
      queuedJobs: 0,
      completedJobs: 4,
      failedJobs: 0,
      opsPerSecond: 1400,
      avgLatencyMs: 25,
      workerState: "active",
      hostname: nodeId,
      platform: "linux-x64",
      nodeVersion: "v22.0.0",
    },
    telemetryHistory: [],
    pendingJobs: [],
    jobHistory: [],
    events: [],
  };
}

test("computeSoftmaxProbabilities sums to 1 and preserves ordering", () => {
  const probs = computeSoftmaxProbabilities([3, 1, 0, -1], 0.85);
  const sum = probs.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-6);
  assert.ok(probs[0] > probs[1] && probs[1] > probs[2] && probs[2] > probs[3]);
});

test("routePromptToMoEExperts activates domain experts and normalizes Top-K weights", () => {
  const now = 1_700_000_000_000;
  const plan = routePromptToMoEExperts(
    "Escribe una funcion TypeScript para multiplicar una matriz densa y calcular norma Frobenius",
    [],
    { topK: 2, localQnssReady: true, localBaseParamsB: 1.5, now }
  );

  assert.equal(plan.totalExperts, MOE_EXPERT_BANK.length);
  assert.equal(plan.selected.length, 2);
  assert.equal(plan.sparsityPercent, 75);
  const selectedIds = plan.selected.map((s) => s.expertId);
  assert.ok(selectedIds.includes("codigo"), `Expected codigo in ${selectedIds.join(",")}`);
  assert.ok(selectedIds.includes("matematicas"), `Expected matematicas in ${selectedIds.join(",")}`);
  const weightSum = plan.selected.reduce((acc, s) => acc + s.normalizedWeight, 0);
  assert.ok(Math.abs(weightSum - 1) < 0.002);
  assert.equal(plan.selected[0].targetMode, "local_qnss");
  assert.ok(plan.auxiliaryBalanceLoss > 0);
});

test("routePromptToMoEExperts assigns matching online remote shard over local fallback", () => {
  const now = 1_700_000_000_000;
  const matrixNode = makeOnlineNode("tensor-1", "matrix-tensor", ["matematicas", "codigo"], now);
  const graphNode = makeOnlineNode("graph-1", "graph-traversal", ["grafos"], now);

  const plan = routePromptToMoEExperts(
    "Calcula PageRank en el grafo distribuido y optimiza la matriz de transicion",
    [matrixNode, graphNode],
    { topK: 2, localQnssReady: false, now }
  );

  const mathExp = plan.selected.find((s) => s.expertId === "matematicas");
  const graphExp = plan.selected.find((s) => s.expertId === "grafos");
  assert.ok(mathExp && mathExp.targetMode === "remote" && mathExp.targetNodeId === "tensor-1");
  assert.ok(graphExp && graphExp.targetMode === "remote" && graphExp.targetNodeId === "graph-1");
  assert.equal(plan.remoteExpertCount, 2);
  assert.ok(plan.effectiveParamsB > 15);
});

test("sanitizeExpertShards falls back to role defaults when empty or invalid", () => {
  assert.deepEqual(sanitizeExpertShards(["invalid", ""], "quaternion-batch"), [
    "cuaterniones",
    "matematicas",
  ]);
  assert.deepEqual(sanitizeExpertShards(["codigo", "grafos", "codigo"]), ["codigo", "grafos"]);
});

test("executeLocalExpertComputation and synthesizeMoEOutputs produce grounded metrics", () => {
  const plan = routePromptToMoEExperts(
    "Analiza la arquitectura MoE con cuaterniones y memoria vectorial",
    [],
    { topK: 3, localBaseParamsB: 3.0 }
  );
  const runs = plan.selected.map((exp) =>
    executeLocalExpertComputation(exp, "Analiza la arquitectura MoE con cuaterniones y memoria vectorial")
  );
  assert.equal(runs.length, 3);
  for (const run of runs) {
    assert.ok(run.latencyMs >= 1);
    assert.ok(run.opsPerSecond > 0);
    assert.ok(run.summary.length > 20);
  }
  const synthesis = synthesizeMoEOutputs(
    "Analiza la arquitectura MoE con cuaterniones y memoria vectorial",
    plan,
    runs
  );
  assert.ok(synthesis.includes("Síntesis MoE Top-3"));
  assert.ok(synthesis.includes("dispersión"));
});
