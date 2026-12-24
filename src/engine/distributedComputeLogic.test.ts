import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDefaultJobPayload,
  clampNumber,
  computeNodeMetrics,
  generateComputeServerBlueprint,
  generateComputeToken,
  hashComputeToken,
  resolveNodeLinkStatus,
  sanitizeNodeId,
  sanitizeThresholds,
  selectNodeForOnDemandDispatch,
  verifyComputeTokenHash,
  type BackendLoadSnapshot,
  type DistributedComputeNode,
} from "./distributedComputeLogic";

function makeNode(overrides: Partial<DistributedComputeNode> = {}): DistributedComputeNode {
  const now = 1_700_000_000_000;
  const { tokenHash, tokenPrefix } = generateComputeToken();
  return {
    nodeId: "node-alpha",
    name: "Nodo Alpha",
    description: "Test worker",
    role: "general",
    createdAt: now - 60_000,
    updatedAt: now - 5_000,
    pairedAt: now - 30_000,
    lastHeartbeatAt: now - 2_000,
    lastAutoWakeAt: null,
    tokenHash,
    tokenPrefix,
    directApiUrl: null,
    autoMode: true,
    desiredState: "active",
    revoked: false,
    thresholds: {
      autoWakeCpuPercent: 60,
      autoWakeRamPercent: 75,
      maxConcurrentJobs: 4,
      ramLimitMb: 1024,
      idlePauseSeconds: 180,
    },
    latestTelemetry: {
      timestamp: now - 2_000,
      cpuPercent: 20,
      cpuCores: 4,
      loadAvg1m: 0.4,
      ramTotalMb: 4096,
      ramUsedMb: 1024,
      ramFreeMb: 3072,
      ramPercent: 25,
      heapUsedMb: 64,
      rssMb: 120,
      eventLoopLagMs: 2,
      uptimeSeconds: 300,
      activeJobs: 0,
      queuedJobs: 0,
      completedJobs: 10,
      failedJobs: 1,
      opsPerSecond: 1200,
      avgLatencyMs: 45,
      workerState: "active",
      hostname: "worker-1",
      platform: "linux-x64",
      nodeVersion: "v22.0.0",
    },
    telemetryHistory: [],
    pendingJobs: [],
    jobHistory: [],
    events: [],
    ...overrides,
  };
}

function makeLoad(cpuPercent: number, ramPercent: number): BackendLoadSnapshot {
  return {
    cpuPercent,
    ramPercent,
    ramUsedMb: 2000,
    ramTotalMb: 4000,
    ramFreeMb: 2000,
    cpuCores: 4,
    loadAvg1m: 1.1,
    uptimeSeconds: 500,
    heapUsedMb: 90,
    rssMb: 180,
  };
}

test("token generation, hashing, and constant-time verification", () => {
  const { rawToken, tokenHash, tokenPrefix } = generateComputeToken();
  assert.ok(rawToken.startsWith("cgdc_"));
  assert.equal(tokenPrefix, rawToken.slice(0, 11));
  assert.equal(hashComputeToken(rawToken), tokenHash);
  assert.equal(verifyComputeTokenHash(rawToken, tokenHash), true);
  assert.equal(verifyComputeTokenHash(rawToken + "x", tokenHash), false);
  assert.equal(verifyComputeTokenHash("", tokenHash), false);
});

test("sanitizeNodeId and threshold clamping", () => {
  assert.equal(sanitizeNodeId("  Nodo Alpha #1! "), "nodo-alpha-1");
  assert.equal(clampNumber(999, 10, 98, 65), 98);
  assert.equal(clampNumber("not-a-number", 10, 98, 65), 65);
  const th = sanitizeThresholds({ autoWakeCpuPercent: 2, maxConcurrentJobs: 100 });
  assert.equal(th.autoWakeCpuPercent, 10);
  assert.equal(th.maxConcurrentJobs, 32);
  assert.equal(th.autoWakeRamPercent, 72);
});

test("resolveNodeLinkStatus handles awaiting, online, stale, offline, revoked", () => {
  const now = 1_700_000_000_000;
  assert.equal(resolveNodeLinkStatus({ revoked: true, pairedAt: now, lastHeartbeatAt: now }, now), "revoked");
  assert.equal(resolveNodeLinkStatus({ revoked: false, pairedAt: null, lastHeartbeatAt: 0 }, now), "awaiting_pair");
  assert.equal(resolveNodeLinkStatus({ revoked: false, pairedAt: now - 10_000, lastHeartbeatAt: now - 5_000 }, now), "online");
  assert.equal(resolveNodeLinkStatus({ revoked: false, pairedAt: now - 50_000, lastHeartbeatAt: now - 30_000 }, now), "stale");
  assert.equal(resolveNodeLinkStatus({ revoked: false, pairedAt: now - 120_000, lastHeartbeatAt: now - 90_000 }, now), "offline");
});

test("selectNodeForOnDemandDispatch prefers lowest-load active node and respects role", () => {
  const now = 1_700_000_000_000;
  const busy = makeNode({
    nodeId: "node-busy",
    name: "Busy",
    role: "general",
    lastHeartbeatAt: now - 1_000,
    latestTelemetry: { ...makeNode().latestTelemetry!, cpuPercent: 85 },
  });
  const idleMatrix = makeNode({
    nodeId: "node-matrix",
    name: "Matrix Worker",
    role: "matrix-tensor",
    lastHeartbeatAt: now - 1_000,
    latestTelemetry: { ...makeNode().latestTelemetry!, cpuPercent: 15 },
  });

  const decision = selectNodeForOnDemandDispatch([busy, idleMatrix], makeLoad(30, 40), "matrix-tensor", now);
  assert.equal(decision.selectedNodeId, "node-matrix");
  assert.equal(decision.shouldAutoWake, false);
});

test("selectNodeForOnDemandDispatch auto-wakes paused AUTO node under load and never wakes MANUAL node", () => {
  const now = 1_700_000_000_000;
  const autoStandby = makeNode({
    nodeId: "node-auto",
    name: "Auto Standby",
    autoMode: true,
    desiredState: "paused",
    lastHeartbeatAt: now - 2_000,
  });
  const manualOff = makeNode({
    nodeId: "node-manual",
    name: "Manual Off",
    autoMode: false,
    desiredState: "stopped",
    lastHeartbeatAt: now - 2_000,
  });

  // Below threshold: do not auto-wake
  const lowLoadDecision = selectNodeForOnDemandDispatch([autoStandby, manualOff], makeLoad(25, 30), undefined, now);
  assert.equal(lowLoadDecision.selectedNodeId, null);
  assert.equal(lowLoadDecision.shouldAutoWake, false);

  // Above CPU threshold: auto-wake auto node
  const highLoadDecision = selectNodeForOnDemandDispatch([autoStandby, manualOff], makeLoad(82, 30), undefined, now);
  assert.equal(highLoadDecision.selectedNodeId, "node-auto");
  assert.equal(highLoadDecision.shouldAutoWake, true);

  // Only manual node exists: never auto-wake even under extreme load
  const manualOnlyDecision = selectNodeForOnDemandDispatch([manualOff], makeLoad(95, 95), undefined, now);
  assert.equal(manualOnlyDecision.selectedNodeId, null);
  assert.equal(manualOnlyDecision.shouldAutoWake, false);
  assert.match(manualOnlyDecision.reason, /MANUAL/);
});

test("computeNodeMetrics aggregates completed, failed, queued, latency, and payload accurately", () => {
  const metrics = computeNodeMetrics({
    pendingJobs: [
      {
        id: "j3",
        nodeId: "node-alpha",
        type: "matrix_multiply",
        label: "Pending",
        status: "queued",
        triggerSource: "manual",
        payloadBytes: 1024,
        payloadSummary: "s",
        payloadData: {},
        createdAt: 10,
      },
    ],
    jobHistory: [
      {
        id: "j1",
        nodeId: "node-alpha",
        type: "matrix_multiply",
        label: "Job 1",
        status: "completed",
        triggerSource: "manual",
        payloadBytes: 1024,
        payloadSummary: "s",
        payloadData: {},
        createdAt: 1,
        durationMs: 100,
      },
      {
        id: "j2",
        nodeId: "node-alpha",
        type: "quaternion_batch",
        label: "Job 2",
        status: "completed",
        triggerSource: "auto_load",
        payloadBytes: 2048,
        payloadSummary: "s",
        payloadData: {},
        createdAt: 2,
        durationMs: 200,
      },
      {
        id: "j4",
        nodeId: "node-alpha",
        type: "graph_pagerank",
        label: "Job 4",
        status: "failed",
        triggerSource: "manual",
        payloadBytes: 1024,
        payloadSummary: "s",
        payloadData: {},
        createdAt: 3,
      },
    ],
  });

  assert.equal(metrics.totalJobsSent, 3);
  assert.equal(metrics.completedJobs, 2);
  assert.equal(metrics.failedJobs, 1);
  assert.equal(metrics.queuedJobs, 1);
  assert.equal(metrics.avgLatencyMs, 150);
  assert.equal(metrics.successRatePercent, 67);
  assert.equal(metrics.totalPayloadKb, 4);
});

test("blueprint generator includes autonomous zero-token handshake, MoE shards, and all worker endpoints", () => {
  const { rawToken } = generateComputeToken();
  const blueprint = generateComputeServerBlueprint({
    nodeId: "nodo-tensor-1",
    name: "Nodo Tensor 1",
    description: "Procesamiento matricial bajo demanda",
    role: "matrix-tensor",
    rawToken,
    masterOrigin: "https://example.run.app/",
    autoMode: true,
    expertShards: ["matematicas", "codigo"],
    thresholds: {
      autoWakeCpuPercent: 65,
      autoWakeRamPercent: 72,
      maxConcurrentJobs: 4,
      ramLimitMb: 1024,
      idlePauseSeconds: 180,
    },
  });

  assert.ok(blueprint.includes("nodo-tensor-1"));
  assert.ok(blueprint.includes("https://example.run.app/api/distributed/worker/auto-handshake"));
  assert.ok(blueprint.includes("/api/distributed/worker/heartbeat"));
  assert.ok(blueprint.includes("/api/distributed/worker/poll"));
  assert.ok(blueprint.includes("/api/distributed/worker/result"));
  assert.ok(blueprint.includes("/api/worker/moe-expert"));
  assert.ok(blueprint.includes("moe_expert"));
  assert.ok(blueprint.includes("matematicas"));
  assert.ok(blueprint.includes("Enlazar con Backend Principal"));
  assert.ok(blueprint.includes("matrix_multiply"));
  assert.ok(blueprint.includes("quaternion_batch"));
  assert.ok(blueprint.includes("graph_pagerank"));
  assert.ok(blueprint.includes("TelemetrySnapshot"));
});

test("buildDefaultJobPayload returns valid structured payload for every job type", () => {
  const types = [
    "matrix_multiply",
    "quaternion_batch",
    "vector_similarity",
    "graph_pagerank",
    "text_batch_stats",
    "moe_expert",
  ] as const;
  for (const t of types) {
    const p = buildDefaultJobPayload(t);
    assert.ok(p.label.length > 5);
    assert.ok(p.payloadSummary.length > 10);
    assert.equal(typeof p.payloadData, "object");
  }
});
