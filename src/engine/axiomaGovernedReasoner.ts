import crypto from "crypto";
import { axiomaAuditChain } from "./axiomaAuditChain";
import {
  axiomaContextSynthesizer,
  ContextBuildAudit,
  ThreadMessageInput,
} from "./axiomaContextSynthesizer";
import { axiomaNativeRunner, NativeInferenceResult } from "./axiomaNativeRunner";

export interface GovernedReasoningOptions {
  query: string;
  modelId?: string;
  threadId?: string;
  gradeName?: string;
  recentMessages?: ThreadMessageInput[];
  maxTokens?: number;
  snnSteps?: number;
  temp?: number;
  topK?: number;
  tokenBudget?: number;
  missionTask?: string;
  autoBootstrapIfEmpty?: boolean;
}

export interface GovernedReasoningResult {
  success: boolean;
  response: string;
  modelId: string;
  modelName: string;
  isRealVocabModel: boolean;
  missionTask: string;
  promptDriftPct: number;
  outputDriftPct: number;
  outputRejectedByDrift: boolean;
  contextAudit: ContextBuildAudit;
  auditChainHead: { n: number; hash: string };
  nativeInference: NativeInferenceResult;
  proposalsCreated: string[];
  pendingCount: number;
  bootstrapTriggered: boolean;
  installProgress: ReturnType<AxiomaInstallProgressSnapshot>;
}

type AxiomaInstallProgressSnapshot = () => ReturnType<typeof axiomaNativeRunner.getStatus>["installProgress"];

export class AxiomaGovernedReasoner {
  public async reason(opts: GovernedReasoningOptions): Promise<GovernedReasoningResult> {
    const cleanQuery =
      String(opts.query || "")
        .replace(/<<<SYSTEM_REASONING_CONTEXT>>>[\s\S]*?<<<END_SYSTEM_REASONING_CONTEXT>>>/, "")
        .replace("[CONSULTA_ACTUAL]:", "")
        .trim() || String(opts.query || "Hola").trim();

    let bootstrapTriggered = false;
    if (opts.autoBootstrapIfEmpty !== false && !opts.modelId) {
      const boot = axiomaNativeRunner.ensureAutoBootstrapLightweightModel();
      bootstrapTriggered = boot.started;
    }

    // 1. Opcionalmente fijar nueva misión AXIOMA si se solicita, o inicializar misión real si sigue por defecto
    if (opts.missionTask && opts.missionTask.trim()) {
      await axiomaNativeRunner.governanceSetMission(opts.missionTask.trim());
    }

    // 2. Cargar misión activa + medir deriva de la consulta de entrada
    let govBefore = await axiomaNativeRunner.governanceStatus();
    let missionTask = String(govBefore.mission?.tarea || "").trim();
    if (!missionTask || missionTask === "sin tarea asignada") {
      const defaultMission =
        "Operar inferencia y razonamiento cognitivo AXIOMA-QNSS+FSS con memoria mmap, grafos causales y respuestas técnicas precisas.";
      await axiomaNativeRunner.governanceSetMission(defaultMission);
      govBefore = await axiomaNativeRunner.governanceStatus();
      missionTask = String(govBefore.mission?.tarea || defaultMission);
    }

    const inputDrift = await axiomaNativeRunner.governanceMeasureDrift(cleanQuery);

    // 3. Registrar inicio de razonamiento en cadena SHA-256
    axiomaAuditChain.registrar("razonamiento_inicio", "usuario", {
      problema_hash: crypto.createHash("sha256").update(cleanQuery).digest("hex").slice(0, 16),
      deriva_entrada_pct: Math.round(inputDrift.driftPct),
      mision_hash: crypto.createHash("sha256").update(missionTask).digest("hex").slice(0, 12),
    });

    // 4. Context Synthesizer con presupuesto de tokens, hilo reciente, recuerdos episódicos y grafo causal
    const activeId = opts.modelId || axiomaNativeRunner.getStatus().activeModelId || "";
    const isTinyModel = activeId.includes("135m") || activeId.includes("synthetic");
    const cleanHeader = `[MISIÓN: ${missionTask}] [DERIVA=${inputDrift.driftPct.toFixed(1)}%]`;
    const ctx = axiomaContextSynthesizer.buildPrompt({
      query: cleanQuery,
      gradeName: opts.gradeName || "Base_Cognitiva",
      threadId: opts.threadId || "cloud-session",
      recentMessages: opts.recentMessages || [],
      topK: isTinyModel ? 2 : 4,
      presupuesto: Math.max(240, Math.min(1400, Number(opts.tokenBudget ?? (isTinyModel ? 360 : 680)))),
      mensajesRecientes: isTinyModel ? 2 : 4,
      recuerdos: isTinyModel ? 1 : 2,
      header: cleanHeader,
      includeInfra: !isTinyModel,
      includeReasoning: !isTinyModel,
    });

    // 5. Ejecutar inferencia en el LLM fragmentado C++ (daemon --serve o --run con mmap + MADV_DONTNEED)
    const nativeInference = await axiomaNativeRunner.infer({
      modelId: opts.modelId ? String(opts.modelId) : undefined,
      prompt: ctx.userQuery,
      systemPrompt: ctx.systemBlock,
      maxTokens: Number(opts.maxTokens) || 72,
      snnSteps: Number(opts.snnSteps) || 0,
      temp: opts.temp !== undefined ? Number(opts.temp) : 0.45,
      topK: Number(opts.topK) || 24,
    });

    // 6. Verificar deriva de la respuesta generada + detectar propuestas de acción
    const activeModels = axiomaNativeRunner.listModels();
    const modelMeta = activeModels.find((m) => m.id === nativeInference.modelId);
    const isRealVocabModel = Boolean(modelMeta?.hasVocab && nativeInference.modelId !== "qnss_synthetic");

    const outDrift = await axiomaNativeRunner.governanceMeasureDrift(
      nativeInference.text.slice(0, 400) || cleanQuery
    );

    const proposalsCreated: string[] = [];
    const propRegex = /\[ACCION_PROPUESTA:\s*([^\]]+)\]/gi;
    let m: RegExpExecArray | null;
    while ((m = propRegex.exec(nativeInference.text)) !== null) {
      const desc = m[1].trim();
      if (desc) {
        const resProp = await axiomaNativeRunner.governanceProposeAction(desc, true);
        proposalsCreated.push(resProp);
      }
    }

    const govAfter = await axiomaNativeRunner.governanceStatus();
    const evEnd = axiomaAuditChain.registrar("razonamiento_fin", "modelo", {
      modelo: nativeInference.modelId,
      ram_mb: Math.round(nativeInference.ramPeakMB),
      tokens_gen: Math.round(nativeInference.genTokens),
      deriva_salida_pct: Math.round(outDrift.driftPct),
      alineado: nativeInference.alignment.ok ? 1 : 0,
      propuestas: proposalsCreated.length,
    });

    const installProgress = axiomaNativeRunner.getStatus().installProgress;

    let finalResponse = nativeInference.text;
    if (!isRealVocabModel && installProgress.inProgress) {
      finalResponse =
        `[Auto-bootstrap FSS en progreso: ${installProgress.modelId} (${installProgress.progressPercent}% — ${installProgress.message})]\n\n` +
        `Mientras termina la fragmentación GGUF->FSS del modelo real en disco, el núcleo sintético QNSS ejecutó la tubería C++ completa:\n` +
        `${nativeInference.text}`;
    }

    return {
      success: nativeInference.success,
      response: finalResponse,
      modelId: nativeInference.modelId,
      modelName: nativeInference.modelName,
      isRealVocabModel,
      missionTask,
      promptDriftPct: inputDrift.driftPct,
      outputDriftPct: outDrift.driftPct,
      outputRejectedByDrift: outDrift.rejected,
      contextAudit: ctx.audit,
      auditChainHead: { n: evEnd.n, hash: evEnd.hash },
      nativeInference,
      proposalsCreated,
      pendingCount: govAfter.pending.length,
      bootstrapTriggered,
      installProgress,
    };
  }
}

export const axiomaGovernedReasoner = new AxiomaGovernedReasoner();
