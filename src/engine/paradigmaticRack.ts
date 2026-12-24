// Paradigmatic Rack & Inference Pipeline Execution Controller
import { WorldModelData } from "./worldModel";
import { PragmaticReasoningResult } from "./pragmaticAgency";

export type ReasoningParadigm = 'semantico' | 'causal' | 'estadistico' | 'estructural' | 'temporal';

export interface InferencePipelineConfig {
  rackParadigmaticoEnabled: boolean;
  selectedParadigm: ReasoningParadigm;
  forceSelectedParadigm: boolean;
  
  worldModelEnabled: boolean;
  vectorizationEnabled: boolean;
  pragmaticAgencyEnabled: boolean;
  snnProcessingEnabled: boolean;
  rewritableGraphEnabled: boolean;
  worldModelFeedbackEnabled: boolean;
  paradigmaticValidationEnabled: boolean;
  
  enforcePragmaticRules: boolean;
  enforceCoherenceThreshold: number;
  naturalResponseMode: boolean;

  overrideLLMProvider?: "local" | "gemini" | "openai" | "auto" | string;
  temperature?: number;
  maxNewTokens?: number;
}

export const DEFAULT_PIPELINE_CONFIG: InferencePipelineConfig = {
  rackParadigmaticoEnabled: true,
  selectedParadigm: 'semantico',
  forceSelectedParadigm: false,
  
  worldModelEnabled: true,
  vectorizationEnabled: true,
  pragmaticAgencyEnabled: true,
  snnProcessingEnabled: true,
  rewritableGraphEnabled: true,
  worldModelFeedbackEnabled: true,
  paradigmaticValidationEnabled: true,
  
  enforcePragmaticRules: true,
  enforceCoherenceThreshold: 0.70,
  naturalResponseMode: false,
};

export interface PipelineStepTrace {
  stepIndex: number;
  stepName: string;
  moduleName: string;
  enabled: boolean;
  status: 'active' | 'bypassed' | 'validated' | 'warning';
  outputSummary: string;
  details: Record<string, any>;
  timestamp: number;
}

export interface PipelineExecutionReport {
  query: string;
  config: InferencePipelineConfig;
  activeParadigm: ReasoningParadigm;
  paradigmScores: Record<ReasoningParadigm, number>;
  steps: PipelineStepTrace[];
  overallCoherence: number;
  isValidated: boolean;
  executionDurationMs: number;
}

export class ParadigmaticRackEngine {
  private paradigmPatterns: Record<ReasoningParadigm, { regex: RegExp; description: string }> = {
    causal: {
      regex: /(por qué|causa|efecto|produce|genera|origina|consecuencia|debido a|por razon de)/i,
      description: "Análisis Causal: Inferencia de relaciones antecedente -> consecuente y cadenas de eventos."
    },
    estadistico: {
      regex: /(probabilidad|porcentaje|frecuencia|distribución|ratio|promedio|estadística|incidencia|mínimo|máximo)/i,
      description: "Análisis Estadístico: Estimación probabilística Bayesiana e incertidumbre cuántica."
    },
    estructural: {
      regex: /(cómo|componente|estructura|arquitectura|sistema|módulo|subsistema|capa|jerarquía|red)/i,
      description: "Análisis Estructural: Descomposición modular, jerarquías de bloques y fronteras de sistema."
    },
    temporal: {
      regex: /(cuándo|tiempo|antes|después|futuro|pasado|fase|etapa|evolución|secuencia|historia)/i,
      description: "Análisis Temporal: Proyección de líneas de tiempo, irreversibilidad y estados sucesivos."
    },
    semantico: {
      regex: /(qué es|qué son|define|significa|concepto|explicación|fundamento|categoría)/i,
      description: "Análisis Semántico: Mapeo conceptual, ontologías de dominio y redes semánticas."
    }
  };

  evaluateParadigm(query: string, config: InferencePipelineConfig): {
    selected: ReasoningParadigm;
    scores: Record<ReasoningParadigm, number>;
    reasoning: string;
  } {
    const scores: Record<ReasoningParadigm, number> = {
      semantico: 0.5,
      causal: 0.2,
      estadistico: 0.1,
      estructural: 0.3,
      temporal: 0.1
    };

    const q = query.toLowerCase();

    for (const [pKey, pDef] of Object.entries(this.paradigmPatterns)) {
      if (pDef.regex.test(q)) {
        scores[pKey as ReasoningParadigm] += 0.45;
      }
    }

    if (q.includes("sistemas") || q.includes("distribuidos")) scores.estructural += 0.3;
    if (q.includes("por qué") || q.includes("razón")) scores.causal += 0.35;
    if (q.includes("probabilidad") || q.includes("datos")) scores.estadistico += 0.35;

    let selected: ReasoningParadigm = 'semantico';
    let maxScore = -1;

    for (const [pKey, score] of Object.entries(scores)) {
      if (score > maxScore) {
        maxScore = score;
        selected = pKey as ReasoningParadigm;
      }
    }

    if (config.forceSelectedParadigm && config.selectedParadigm) {
      selected = config.selectedParadigm;
    }

    const reasoning = `Paradigma '${selected.toUpperCase()}' seleccionado con confianza ${(maxScore * 100).toFixed(0)}%. ${this.paradigmPatterns[selected].description}`;

    return { selected, scores, reasoning };
  }

  validateCoherence(
    query: string,
    paradigm: ReasoningParadigm,
    response: string,
    pragmatic?: PragmaticReasoningResult | null,
    worldModel?: WorldModelData | null
  ): {
    isCoherent: boolean;
    coherenceScore: number;
    issues: string[];
    recommendedParadigm?: ReasoningParadigm;
  } {
    const issues: string[] = [];
    let score = 0.85;

    if (!response || response.trim().length < 20) {
      issues.push("Respuesta demasiado escueta para validar densidad conceptual.");
      score -= 0.3;
    }

    if (pragmatic && pragmatic.confidence < 0.6) {
      issues.push("Incertidumbre en motor de pragmatismo por debajo del umbral.");
      score -= 0.15;
    }

    if (worldModel && worldModel.facts.length === 0) {
      issues.push("Modelo del mundo no aportó hechos explícitos de dominio.");
      score -= 0.1;
    }

    if (paradigm === 'causal' && !/(causa|efecto|debido|resultado|porque|produce)/i.test(response)) {
      issues.push("El paradigma Causal requería conectores de causalidad explícitos.");
      score -= 0.15;
    }

    if (paradigm === 'estructural' && !/(componente|módulo|capa|jerarquía|red|nodo|sistema)/i.test(response)) {
      issues.push("El paradigma Estructural requería desglose de componentes.");
      score -= 0.15;
    }

    const isCoherent = score >= 0.65;
    let recommendedParadigm: ReasoningParadigm | undefined = undefined;

    if (!isCoherent) {
      recommendedParadigm = paradigm === 'causal' ? 'estructural' : 'semantico';
    }

    return {
      isCoherent,
      coherenceScore: Math.max(0.1, Number(score.toFixed(2))),
      issues,
      recommendedParadigm
    };
  }
}

export const paradigmaticRackEngine = new ParadigmaticRackEngine();
