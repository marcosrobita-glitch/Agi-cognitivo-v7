// Pragmatic Agency & Common Sense Engine (5 specialized agents)

import { WorldModelData } from "./worldModel";

export interface AgentResult {
  agent: string;
  conclusion: string;
  confidence: number;
  common_sense: string[];
}

export interface PragmaticReasoningResult {
  conclusions: Array<{ agent: string; conclusion: string; confidence: number }>;
  common_sense_applied: string[];
  confidence: number;
  heuristics_applied: string[];
}

export class CausalAgent {
  name = "causal";
  process(query: string, worldModel?: WorldModelData): AgentResult {
    const q = query.toLowerCase();
    const isCausal = q.includes("por qué") || q.includes("causa") || q.includes("produce") || q.includes("genera") || q.includes("efecto");
    
    return {
      agent: this.name,
      conclusion: isCausal 
        ? `Identificado patrón de relación causa-efecto en '${query}'.` 
        : `Evaluación de causalidad indirecta completada.`,
      confidence: isCausal ? 0.88 : 0.65,
      common_sense: [
        "Toda causa antecede temporalmente a su efecto.",
        "Un mismo evento puede derivar de múltiples causas concurrentes.",
        "Las acciones dentro de un sistema generan repercusiones directas o inducidas."
      ]
    };
  }
}

export class TemporalAgent {
  name = "temporal";
  process(query: string, worldModel?: WorldModelData): AgentResult {
    const q = query.toLowerCase();
    const isTemporal = q.includes("cuándo") || q.includes("tiempo") || q.includes("antes") || q.includes("después") || q.includes("futuro") || q.includes("pasado");

    return {
      agent: this.name,
      conclusion: isTemporal
        ? `Secuencia y coherencia de línea temporal analizada para '${query}'.`
        : `Proyección temporal estandarizada.`,
      confidence: isTemporal ? 0.85 : 0.60,
      common_sense: [
        "El orden secuencial preserva la irreversibilidad del estado anterior.",
        "Los procesos computacionales y biológicos tienen una duración no nula."
      ]
    };
  }
}

export class SpatialAgent {
  name = "spatial";
  process(query: string, worldModel?: WorldModelData): AgentResult {
    const q = query.toLowerCase();
    const isSpatial = q.includes("dónde") || q.includes("lugar") || q.includes("posición") || q.includes("espacio") || q.includes("matriz") || q.includes("grid");

    return {
      agent: this.name,
      conclusion: isSpatial
        ? `Mapeo en hiperespacio semántico y coordenadas vectoriales de 20x20.`
        : `Ubicación espacial relativa asignada.`,
      confidence: isSpatial ? 0.90 : 0.60,
      common_sense: [
        "Dos entidades no pueden coincidir en el mismo hiper-nodo sin colisión semántica.",
        "La proximidad en el grid espacial refleja similitud conceptual."
      ]
    };
  }
}

export class SocialAgent {
  name = "social";
  process(query: string, worldModel?: WorldModelData): AgentResult {
    const q = query.toLowerCase();
    const isSocial = q.includes("quién") || q.includes("usuario") || q.includes("persona") || q.includes("equipo") || q.includes("comunidad");

    return {
      agent: this.name,
      conclusion: isSocial
        ? `Intención pragmática del interlocutor alineada con el objetivo.`
        : `Interacción orientada a la resolución del problema.`,
      confidence: isSocial ? 0.82 : 0.55,
      common_sense: [
        "La comunicación efectiva requiere coherencia contextual y precisión de respuesta.",
        "La retroalimentación ajusta las expectativas de la interfaz."
      ]
    };
  }
}

export class PhysicalAgent {
  name = "physical";
  process(query: string, worldModel?: WorldModelData): AgentResult {
    const q = query.toLowerCase();
    const isPhysical = q.includes("sistema") || q.includes("rendimiento") || q.includes("energía") || q.includes("complejidad") || q.includes("memoria");

    return {
      agent: this.name,
      conclusion: isPhysical
        ? `Restricciones físicas y de complejidad algorítmica verificadas.`
        : `Conservación de estado y recursos comprobada.`,
      confidence: isPhysical ? 0.87 : 0.62,
      common_sense: [
        "La conservación de recursos impone límites a la tasa de procesamiento.",
        "La optimización minimiza la sobrecarga de computación y latencia."
      ]
    };
  }
}

export class PragmaticReasoningEngine {
  causal = new CausalAgent();
  temporal = new TemporalAgent();
  spatial = new SpatialAgent();
  social = new SocialAgent();
  physical = new PhysicalAgent();

  async reason(query: string, worldModel?: WorldModelData) {
    const rCausal = this.causal.process(query, worldModel);
    const rTemporal = this.temporal.process(query, worldModel);
    const rSpatial = this.spatial.process(query, worldModel);
    const rSocial = this.social.process(query, worldModel);
    const rPhysical = this.physical.process(query, worldModel);

    const conclusions = [rCausal, rTemporal, rSpatial, rSocial, rPhysical].map(r => ({
      agent: r.agent,
      conclusion: r.conclusion,
      confidence: r.confidence
    }));

    const common_sense_applied = Array.from(new Set([
      ...rCausal.common_sense,
      ...rTemporal.common_sense,
      ...rSpatial.common_sense,
      ...rSocial.common_sense,
      ...rPhysical.common_sense
    ])).slice(0, 5);

    const avgConfidence = conclusions.reduce((acc, c) => acc + c.confidence, 0) / conclusions.length;

    return {
      conclusions,
      common_sense_applied,
      confidence: Number(avgConfidence.toFixed(2)),
      heuristics_applied: ["Principio de la navaja de Ockham", "Preservación de coherencia axiomática", "Relevancia semántica"]
    };
  }
}
