import { ThinkResponse } from "../types";
import { grammarRulesEngine } from "./grammarRulesEngine";

export interface SingleProviderResult {
  provider: string;
  label: string;
  response: string;
  processing_time_ms: number;
  confidence: number;
  solution_path?: string;
  thought_process?: string[];
  tags?: string[];
}

/**
 * Intelligent Inference Blender & Consensus Synthesizer
 * Merges multiple inference paths into a single cohesive, high-density, non-redundant master response.
 */
export function blendMultipleInferences(
  query: string,
  results: SingleProviderResult[],
  activeGradeName = "General"
): ThinkResponse {
  if (!results || results.length === 0) {
    throw new Error("No hay inferencias para sintetizar.");
  }

  // If only 1 result, return directly
  if (results.length === 1) {
    const r = results[0];
    return {
      query,
      response: r.response,
      success: true,
      processing_time_ms: r.processing_time_ms,
      thought_process: r.thought_process || [`Inferencia individual de ${r.label}`],
      confidence: r.confidence,
      solution_path: r.solution_path || r.label,
      tags: r.tags || [r.provider],
      vector: [0.707, 0.707, 0, 0],
      position: [10, 10],
      cid: `cid_single_${Date.now()}`,
      active_grade: activeGradeName,
      snn_activation: [40, 250, 0.015],
      multi_responses: [{
        provider: r.provider,
        label: r.label,
        response: r.response,
        processing_time_ms: r.processing_time_ms,
        confidence: r.confidence,
        solution_path: r.solution_path
      }],
      is_blended_response: false
    };
  }

  // Clean technical metadata from all responses
  const cleanResponses = results.map(r => ({
    ...r,
    cleanText: grammarRulesEngine.cleanTechnicalMetadata(r.response || "").trim()
  }));

  const labelsList = results.map(r => r.label).join(" + ");
  const maxLatency = Math.max(...results.map(r => r.processing_time_ms || 0));
  const avgConfidence = results.reduce((acc, r) => acc + (r.confidence || 0.8), 0) / results.length;

  // Rank by substantive content and confidence
  const sorted = [...cleanResponses].sort((a, b) => 
    (b.cleanText.length + (b.confidence * 200)) - (a.cleanText.length + (a.confidence * 200))
  );
  const primary = sorted[0];
  const secondaries = sorted.slice(1);

  // Extract complementary perspectives from other engines without verbatim repetition
  const supplementaryPoints: string[] = [];
  for (const sec of secondaries) {
    const paragraphs = sec.cleanText.split(/\n\n+/).filter(p => p.length > 30 && !p.startsWith("#"));
    for (const p of paragraphs) {
      const keySnippet = p.slice(0, 35).toLowerCase();
      if (!primary.cleanText.toLowerCase().includes(keySnippet) && supplementaryPoints.length < 3) {
        supplementaryPoints.push(p);
      }
    }
  }

  let synthesizedBody = primary.cleanText;

  if (supplementaryPoints.length > 0) {
    synthesizedBody += `\n\n---\n**💡 Perspectivas Complementarias Sintetizadas:**\n` +
      supplementaryPoints.map(pt => `- ${pt}`).join("\n");
  }

  const allTags = Array.from(new Set([
    "fused_synthesis",
    "multi_engine",
    ...results.flatMap(r => r.tags || [r.provider])
  ]));

  const combinedThought = [
    `🔀 Fusión Maestra AGI: ${results.length} motores armonizados (${labelsList})`,
    `Latencia paralela: ${maxLatency}ms | Nivel de consenso: ${(avgConfidence * 100).toFixed(0)}%`,
    `Núcleo conceptual derivado de '${primary.label}' con aportes de ${secondaries.map(s => `'${s.label}'`).join(", ")}`,
    ...results.flatMap(r => (r.thought_process || []).slice(0, 1))
  ];

  return {
    query,
    response: synthesizedBody,
    success: true,
    processing_time_ms: maxLatency,
    thought_process: combinedThought,
    confidence: Math.min(0.99, avgConfidence + 0.04),
    solution_path: `MASTER_BLENDED_SYNTHESIS (${labelsList})`,
    tags: allTags,
    vector: [0.85, 0.5, 0.3, 0.1],
    position: [12, 12],
    cid: `bafy_blend_${Date.now()}`,
    active_grade: activeGradeName,
    snn_activation: [results.length * 35, 250, 0.015],
    multi_responses: results.map(r => ({
      provider: r.provider,
      label: r.label,
      response: r.response,
      processing_time_ms: r.processing_time_ms,
      confidence: r.confidence,
      solution_path: r.solution_path
    })),
    is_blended_response: true
  };
}
