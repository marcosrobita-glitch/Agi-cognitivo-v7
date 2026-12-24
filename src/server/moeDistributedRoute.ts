import type { Express, Request, Response } from "express";
import crypto from "crypto";
import { axiomaNativeRunner, SANDBOX_RECOMMENDED_MODELS } from "../engine/axiomaNativeRunner";
import {
  clampNumber,
  resolveNodeLinkStatus,
  type ComputeJobRecord,
  type ComputeJobType,
  type DistributedComputeNode,
} from "../engine/distributedComputeLogic";
import {
  buildExpertShardMap,
  executeLocalExpertComputation,
  MOE_EXPERT_BANK,
  routePromptToMoEExperts,
  synthesizeMoEOutputs,
  VALID_EXPERT_IDS,
  type MoEExpertExecutionResult,
  type MoEExpertId,
  type MoERoutingPlan,
} from "../engine/moeDistributedRouter";

interface MoERunTrace {
  id: string;
  timestamp: number;
  promptPreview: string;
  topK: number;
  sparsityPercent: number;
  auxiliaryBalanceLoss: number;
  activeParamsB: number;
  effectiveParamsB: number;
  totalLatencyMs: number;
  remoteRuns: number;
  localRuns: number;
  experts: Array<{
    expertId: MoEExpertId;
    label: string;
    weight: number;
    mode: "remote" | "local_qnss" | "local_compute";
    nodeName: string;
    latencyMs: number;
    status: string;
  }>;
}

const MAX_MOE_TRACES = 30;
const moeTraces: MoERunTrace[] = [];
const expertActivationCounts = new Map<MoEExpertId, number>();
for (const exp of MOE_EXPERT_BANK) {
  expertActivationCounts.set(exp.id, 0);
}

function estimateParamsBFromModelId(modelId: string | null): number {
  if (!modelId) return 0.5;
  const id = modelId.toLowerCase();
  if (id.includes("7b")) return 7.0;
  if (id.includes("3b")) return 3.0;
  if (id.includes("1.5b")) return 1.5;
  if (id.includes("1.1b")) return 1.1;
  if (id.includes("0.5b")) return 0.5;
  if (id.includes("360m")) return 0.36;
  if (id.includes("135m")) return 0.135;
  return 0.5;
}

function getActiveQnssSummary(): {
  id: string | null;
  name: string;
  ready: boolean;
  estimatedParamsB: number;
} {
  try {
    const models = axiomaNativeRunner.listModels();
    const activeId = axiomaNativeRunner.getActiveModelId(models);
    const activeModel = activeId ? models.find((m) => m.id === activeId && m.ready) : null;
    const spec = activeId ? SANDBOX_RECOMMENDED_MODELS.find((s) => s.id === activeId) : null;
    return {
      id: activeModel?.id || activeId || null,
      name: spec?.name || activeModel?.id || "Sin modelo QNSS activo",
      ready: Boolean(activeModel?.ready),
      estimatedParamsB: estimateParamsBFromModelId(activeModel?.id || activeId || null),
    };
  } catch {
    return {
      id: null,
      name: "Sin modelo QNSS activo",
      ready: false,
      estimatedParamsB: 0.5,
    };
  }
}

export interface MoEDependencies {
  listRawNodes: () => DistributedComputeNode[];
  getNodeById: (nodeId: string) => DistributedComputeNode | undefined;
  enqueueJob: (
    node: DistributedComputeNode,
    opts: {
      type: ComputeJobType;
      label?: string;
      payloadData?: Record<string, unknown>;
      triggerSource: "manual" | "auto_load" | "benchmark";
    }
  ) => ComputeJobRecord;
  wakeNodeIfAuto: (node: DistributedComputeNode, reason: string) => boolean;
}

async function awaitRemoteJobCompletion(
  getNodeById: (id: string) => DistributedComputeNode | undefined,
  nodeId: string,
  jobId: string,
  timeoutMs: number
): Promise<ComputeJobRecord | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const node = getNodeById(nodeId);
    const hist = node?.jobHistory.find((j) => j.id === jobId);
    if (hist && (hist.status === "completed" || hist.status === "failed" || hist.status === "cancelled")) {
      return hist;
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  return null;
}

export function registerMoERoutes(app: Express, deps: MoEDependencies): void {
  app.get("/api/distributed/moe/topology", (_req: Request, res: Response) => {
    const now = Date.now();
    const nodes = deps.listRawNodes();
    const qnss = getActiveQnssSummary();
    const onlineRemoteNodes = nodes.filter(
      (n) => !n.revoked && resolveNodeLinkStatus(n, now) === "online"
    ).length;
    const activeRemoteNodes = nodes.filter(
      (n) => !n.revoked && resolveNodeLinkStatus(n, now) === "online" && n.desiredState === "active"
    ).length;
    const shardMap = buildExpertShardMap(nodes, now, qnss.ready);
    const totalBankParamsB = MOE_EXPERT_BANK.reduce((acc, e) => acc + e.nominalParamsB, 0);
    const effectiveParamsB = Number((qnss.estimatedParamsB + totalBankParamsB + onlineRemoteNodes * 1.5).toFixed(2));

    const utilization = MOE_EXPERT_BANK.map((exp) => ({
      expertId: exp.id,
      label: exp.label,
      specialty: exp.specialty,
      nominalParamsB: exp.nominalParamsB,
      activations: expertActivationCounts.get(exp.id) || 0,
      accent: exp.accent,
    }));

    const largestCatalogModel = SANDBOX_RECOMMENDED_MODELS[SANDBOX_RECOMMENDED_MODELS.length - 1];

    res.json({
      success: true,
      activeQnssModel: qnss,
      largestSupportedModel: largestCatalogModel
        ? {
            id: largestCatalogModel.id,
            name: largestCatalogModel.name,
            ggufSizeMb: largestCatalogModel.ggufSizeMb,
            estimatedRamMb: largestCatalogModel.estimatedRamMb,
            quantization: largestCatalogModel.quantization,
          }
        : null,
      summary: {
        totalExperts: MOE_EXPERT_BANK.length,
        defaultTopK: 2,
        onlineRemoteNodes,
        activeRemoteNodes,
        totalNodes: nodes.length,
        totalRuns: moeTraces.length,
        effectiveParamsB,
        maxSparsityPercent: Math.round(((MOE_EXPERT_BANK.length - 2) / MOE_EXPERT_BANK.length) * 100),
      },
      experts: MOE_EXPERT_BANK,
      shardMap,
      utilization,
      recentRuns: moeTraces.slice(0, 12),
    });
  });

  app.post("/api/distributed/moe/infer", async (req: Request, res: Response) => {
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim().slice(0, 2000) : "";
    if (!prompt) {
      return res.status(400).json({
        success: false,
        error: "Debes ingresar un prompt para ejecutar el enrutamiento MoE.",
      });
    }

    const topK = clampNumber(req.body?.topK, 1, 4, 2);
    const temperatureRaw = Number(req.body?.temperature);
    const temperature = Number.isFinite(temperatureRaw)
      ? Math.min(2.5, Math.max(0.2, temperatureRaw))
      : 0.85;
    const useLocalQnss = req.body?.useLocalQnss !== false;
    const remoteTimeoutMs = clampNumber(req.body?.remoteTimeoutMs, 600, 6000, 2600);
    const preferredExperts: MoEExpertId[] = Array.isArray(req.body?.preferredExperts)
      ? req.body.preferredExperts
          .map((e: unknown) => String(e || "").trim().toLowerCase())
          .filter((e: string): e is MoEExpertId => (VALID_EXPERT_IDS as string[]).includes(e))
      : [];

    const nodes = deps.listRawNodes();
    const qnss = getActiveQnssSummary();
    const plan: MoERoutingPlan = routePromptToMoEExperts(prompt, nodes, {
      topK,
      temperature,
      localQnssReady: qnss.ready,
      localBaseParamsB: qnss.estimatedParamsB,
      preferredExperts,
    });

    const overallStart = Date.now();

    const executions: MoEExpertExecutionResult[] = await Promise.all(
      plan.selected.map(async (expert, idx) => {
        if (expert.targetMode === "remote" && expert.targetNodeId) {
          const targetNode = deps.getNodeById(expert.targetNodeId);
          if (targetNode && !targetNode.revoked) {
            deps.wakeNodeIfAuto(
              targetNode,
              `Auto-activación MoE para experto ${expert.label} (peso ${(expert.normalizedWeight * 100).toFixed(1)}%).`
            );
            const job = deps.enqueueJob(targetNode, {
              type: "moe_expert",
              label: `MoE ${expert.label} (${(expert.normalizedWeight * 100).toFixed(0)}%)`,
              payloadData: {
                expertId: expert.expertId,
                expertLabel: expert.label,
                prompt: prompt.slice(0, 600),
                weight: expert.normalizedWeight,
                projectionDim: 48,
                promptHash: plan.promptHash,
              },
              triggerSource: "auto_load",
            });

            const finished = await awaitRemoteJobCompletion(
              deps.getNodeById,
              targetNode.nodeId,
              job.id,
              remoteTimeoutMs
            );

            if (finished && finished.status === "completed") {
              const preview = (finished.resultPreview || {}) as Record<string, any>;
              return {
                expertId: expert.expertId,
                label: expert.label,
                weight: expert.normalizedWeight,
                mode: "remote" as const,
                nodeId: targetNode.nodeId,
                nodeName: targetNode.name,
                status: "completed" as const,
                latencyMs: finished.durationMs ?? Math.max(1, Date.now() - overallStart),
                opsPerSecond: Number(preview.opsPerSecond || 0),
                jobId: job.id,
                summary:
                  finished.resultSummary ||
                  `Experto ${expert.label} ejecutado remotamente en '${targetNode.name}'.`,
                metrics: {
                  weightPercent: Number((expert.normalizedWeight * 100).toFixed(1)),
                  remoteCpuPercent: finished.remoteCpuAtRun ?? targetNode.latestTelemetry?.cpuPercent ?? 0,
                  remoteRamMb: finished.remoteRamMbAtRun ?? targetNode.latestTelemetry?.ramUsedMb ?? 0,
                  jobId: job.id,
                },
              };
            }
          }
        }

        // Real QNSS C++ local execution for top-1 expert when explicitly enabled and model ready
        if (useLocalQnss && qnss.ready && qnss.id && idx === 0) {
          const localStart = Date.now();
          try {
            const qnssResult = await Promise.race([
              axiomaNativeRunner.infer({
                modelId: qnss.id,
                prompt: `[Experto ${expert.label}] ${prompt.slice(0, 320)}`,
                maxTokens: 48,
              }),
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
            ]);
            if (qnssResult?.text) {
              const baseRun = executeLocalExpertComputation(expert, prompt, {
                qnssModelName: qnss.name,
                qnssText: qnssResult.text,
              });
              return {
                ...baseRun,
                latencyMs: Math.max(baseRun.latencyMs, Date.now() - localStart),
                metrics: {
                  ...baseRun.metrics,
                  genTokens: qnssResult.genTokens,
                  ramPeakMB: qnssResult.ramPeakMB,
                  snnSpikes: qnssResult.snnSpikes,
                },
              };
            }
          } catch {
            // Fall through cleanly to deterministic local expert computation
          }
        }

        return executeLocalExpertComputation(expert, prompt);
      })
    );

    const totalLatencyMs = Math.max(1, Date.now() - overallStart);
    const synthesis = synthesizeMoEOutputs(prompt, plan, executions);

    for (const run of executions) {
      expertActivationCounts.set(
        run.expertId,
        (expertActivationCounts.get(run.expertId) || 0) + 1
      );
    }

    const trace: MoERunTrace = {
      id: `moe-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      timestamp: Date.now(),
      promptPreview: prompt.slice(0, 120),
      topK: plan.topK,
      sparsityPercent: plan.sparsityPercent,
      auxiliaryBalanceLoss: plan.auxiliaryBalanceLoss,
      activeParamsB: plan.activeParamsB,
      effectiveParamsB: plan.effectiveParamsB,
      totalLatencyMs,
      remoteRuns: executions.filter((e) => e.mode === "remote").length,
      localRuns: executions.filter((e) => e.mode !== "remote").length,
      experts: executions.map((e) => ({
        expertId: e.expertId,
        label: e.label,
        weight: e.weight,
        mode: e.mode,
        nodeName: e.nodeName,
        latencyMs: e.latencyMs,
        status: e.status,
      })),
    };
    moeTraces.unshift(trace);
    if (moeTraces.length > MAX_MOE_TRACES) {
      moeTraces.length = MAX_MOE_TRACES;
    }

    res.json({
      success: true,
      traceId: trace.id,
      activeQnssModel: qnss,
      totalLatencyMs,
      plan,
      executions,
      synthesis,
      utilization: MOE_EXPERT_BANK.map((exp) => ({
        expertId: exp.id,
        label: exp.label,
        specialty: exp.specialty,
        nominalParamsB: exp.nominalParamsB,
        activations: expertActivationCounts.get(exp.id) || 0,
        accent: exp.accent,
      })),
      recentRuns: moeTraces.slice(0, 12),
    });
  });
}
