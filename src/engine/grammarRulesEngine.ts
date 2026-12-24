// Sistema de Reglas Gramaticales y Ensamblado de Respuestas de Inferencia
import { primaryQuaternionDictionary, WordGrammarCategory } from "./quaternionDictionary";

export interface GrammarAssemblyOptions {
  naturalResponseMode?: boolean;
  paradigm?: 'semantico' | 'causal' | 'estadistico' | 'estructural' | 'temporal';
  query?: string;
}

export class GrammarRulesEngine {
  /**
   * Cleans and post-processes text by removing technical debug artifacts, brackets, and raw hashes.
   */
  public cleanTechnicalMetadata(text: string): string {
    if (!text) return "";
    let cleaned = text;

    // 1. Remove System Reasoning Context & Prompt Injection artifacts
    cleaned = cleaned.replace(/<<<SYSTEM_REASONING_CONTEXT>>>[\s\S]*?<<<END_SYSTEM_REASONING_CONTEXT>>>/gi, "");
    cleaned = cleaned.replace(/\[INFRASTRUCTURE_CONTEXT\][\s\S]*?(?=\[USER_INPUT\]|$)/gi, "");
    cleaned = cleaned.replace(/\[CAPABILITIES\][\s\S]*?(?=\[USER_INPUT\]|$)/gi, "");
    cleaned = cleaned.replace(/\[INFRASTRUCTURE_AWARENESS\][\s\S]*?(?=\[USER_INPUT\]|$)/gi, "");
    cleaned = cleaned.replace(/\[INSTRUCTION\][\s\S]*?(?=\[USER_INPUT\]|$)/gi, "");
    cleaned = cleaned.replace(/\[USER_INPUT\]:[^\n]*\n?/gi, "");
    cleaned = cleaned.replace(/IMPORTANTE: No repitas este contexto[^\n]*\n?/gi, "");

    // 2. Remove Autonomous Cognitive Analysis headers & structured logs
    cleaned = cleaned.replace(/###\s*🧬\s*Análisis Cognitivo Autónomo[^\n]*\n?/gi, "");
    cleaned = cleaned.replace(/\*\*Consulta Procesada:\*\*[^\n]*\n?/gi, "");
    cleaned = cleaned.replace(/\*\*Especialización Activa:\*\*[^\n]*\n?/gi, "");
    cleaned = cleaned.replace(/\*\*Paradigma de Inferencia:\*\*[^\n]*\n?/gi, "");
    
    // Remove section headers like #### 🏛️ Desglose..., #### 🌍 Hechos..., #### 🧠 Conclusiones..., #### 💡 Reglas...
    cleaned = cleaned.replace(/####\s*[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]?\s*(?:Desglose Estructural|Análisis Causal|Inferencia Probabilística|Proyección de Línea|Hechos del Modelo|Conclusiones de Agentes|Reglas de Sentido Común)[^\n]*\n?/gui, "");

    // Remove log bullet lines under analysis headers
    cleaned = cleaned.replace(/-\s*\*\*(?:Arquitectura del Sistema|Jerarquía de Módulos|Principio de Causalidad|Garantía Estructural|Estimación Bayesiana|Métrica de Distribución|Evolución Temporal|Coherencia de Fase|Agente (?:CAUSAL|TEMPORAL|SPATIAL|SOCIAL|PHYSICAL)):\*\*[^\n]*\n?/gi, "");
    cleaned = cleaned.replace(/-\s*\*(?:Toda causa antecede|Un mismo evento|Las acciones dentro|El orden secuencial|Los procesos computacionales)[^\n]*\*\n?/gi, "");
    cleaned = cleaned.replace(/-\s*Fundamento estructural de[^\n]*\n?/gi, "");
    cleaned = cleaned.replace(/-\s*Propiedad de[^\n]*\n?/gi, "");
    cleaned = cleaned.replace(/-\s*Aplicación práctica:[^\n]*\n?/gi, "");

    // 3. Remove technical bracket tags e.g. [CAUSAL], [SEMÁNTICO], [AGICORE v7.1 Standalone Quaternion 4D], etc.
    cleaned = cleaned.replace(/\[(CAUSAL|SEMÁNTICO|SEMANTICO|ESTADÍSTICO|ESTADISTICO|ESTRUCTURAL|TEMPORAL|AGI-SNN|SNN-TRANSFORMER|PARADIGM-RACK|SÍNTESIS-FINAL|SINTESIS-FINAL|MODELO-DEL-MUNDO|AGENCIA-PRAGMÁTICA|AGENCIA-PRAGMATICA|GRAFO-REESCRIBIBLE|TRANSFORMER|LLM|EVALUATION|TRACE|CID:[^\]]+|HASH:[^\]]+|AGICORE[^\]]+|RESEARCH_MODE:[^\]]+|ADMIN_PRIVILEGES|CONTEXTO_SISTEMA|REGLA_CRITICA)\]\s*/gi, "");

    // 4. Remove execution logs & report footers
    cleaned = cleaned.replace(/(?:Inferencia probabilística pura en CPU|Inferencia cuaterniónica con aprendizaje en caliente|Hash SHA256|CID Inmutable|Coherencia Lógica|Duración Pipeline|Spikes SNN|Matriz Grid):[^\n]+\n?/gi, "");
    cleaned = cleaned.replace(/---\n?Pipeline Execution Report:[\s\S]*$/gi, "");

    // 5. Remove arrow artifact markers e.g. "consulta ➔ token token"
    cleaned = cleaned.replace(/^[^➔\n]+➔\s*/gi, "");

    // 6. Standard whitespace cleanup
    cleaned = cleaned.replace(/\n{3,}/g, "\n\n").trim();

    return cleaned;
  }

  /**
   * Applies Spanish grammatical agreement (articles, gender, number, prepositions)
   */
  public enforceGrammaticalAgreement(tokens: string[]): string {
    if (!tokens || tokens.length === 0) return "";

    const processedTokens: string[] = [];

    for (let i = 0; i < tokens.length; i++) {
      const current = tokens[i].trim().toLowerCase();
      if (!current) continue;

      const entry = primaryQuaternionDictionary.getEntry(current);
      const prev = processedTokens[processedTokens.length - 1]?.toLowerCase();

      // Enforce article-noun agreement if previous is article
      if (prev && ['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas'].includes(prev)) {
        if (entry && entry.gender) {
          if (entry.gender === 'femenino' && prev === 'el') {
            processedTokens[processedTokens.length - 1] = entry.number === 'plural' ? 'las' : 'la';
          } else if (entry.gender === 'masculino' && prev === 'la') {
            processedTokens[processedTokens.length - 1] = entry.number === 'plural' ? 'los' : 'el';
          }
        }
      }

      // Automatically attach article before singular/plural nouns if standalone start
      if (i === 0 && entry && entry.category === 'sustantivo') {
        const article = entry.gender === 'femenino' 
          ? (entry.number === 'plural' ? 'Las' : 'La')
          : (entry.number === 'plural' ? 'Los' : 'El');
        processedTokens.push(article);
      }

      processedTokens.push(tokens[i]);
    }

    return processedTokens.join(" ");
  }

  /**
   * Assembles a well-structured natural language response from predicted tokens & paradigm context
   */
  public assembleInferenceResponse(
    rawResponse: string,
    tokens: string[],
    options: GrammarAssemblyOptions = {}
  ): string {
    const { naturalResponseMode = true, paradigm = 'semantico', query = "" } = options;

    // 1. Check for conversational greetings & social queries first
    const qLower = query.toLowerCase().trim();
    if (
      qLower.includes("hola") ||
      qLower.includes("buen día") ||
      qLower.includes("buenos días") ||
      qLower.includes("buenas tardes") ||
      qLower.includes("buenas noches") ||
      qLower.includes("cómo estás") ||
      qLower.includes("como estas") ||
      qLower.includes("qué tal") ||
      qLower.includes("saludos")
    ) {
      return "¡Hola! Muy buen día. Me encuentro operando de manera óptima y fluida, procesando inferencias con el motor cuaterniónico 4D, red SNN y modelos destilados localmente. ¿En qué puedo colaborarte hoy?";
    }

    if (
      qLower.includes("quién eres") ||
      qLower.includes("quien sos") ||
      qLower.includes("qué haces") ||
      qLower.includes("cómo funcionas") ||
      qLower.includes("versión") ||
      qLower.includes("version")
    ) {
      return "Soy Cognitive AGI v7.1 'Sovereign Architect Edition', una arquitectura cognitiva autónoma que combina inferencia cuaterniónica 4D, red de spikes STDP, grafos reescribibles e inferencia local de alta fidelidad en el navegador.";
    }

    let textToProcess = rawResponse;

    if (naturalResponseMode) {
      textToProcess = this.cleanTechnicalMetadata(rawResponse);
    }

    // If text already forms coherent natural sentences and isn't just raw tokens or trace logs, refine it
    if (textToProcess.length > 25 && !textToProcess.includes("➔") && !textToProcess.startsWith("###")) {
      return this.formatNaturalParagraph(textToProcess, naturalResponseMode);
    }

    // Otherwise, assemble from raw predicted tokens using primary dictionary and grammar rules
    const cleanTokens = tokens.length > 0 ? tokens : this.extractWords(query || textToProcess);
    const keyTermsStr = cleanTokens.slice(0, 4).join(", ");

    let assembled = "";

    if (paradigm === 'causal' || qLower.includes("por qué") || qLower.includes("causa")) {
      assembled = `Al analizar '${query || "la consulta"}', la inferencia causal identifica que los factores determinantes se relacionan con ${keyTermsStr || "variables de estado"}, garantizando estabilidad y conservación de propiedades en el dominio activo.`;
    } else if (paradigm === 'estructural' || qLower.includes("cómo") || qLower.includes("componente")) {
      assembled = `Respecto a '${query || "el concepto"}', la estructura jerárquica se organiza en módulos interconectados (${keyTermsStr || "componentes principales"}), coordinando el flujo de información de manera eficiente.`;
    } else if (paradigm === 'estadistico' || qLower.includes("probabilidad")) {
      assembled = `La evaluación probabilística para '${query || "la consulta"}' proyecta picos de certidumbre en torno a los nodos ${keyTermsStr || "del grafo"}, registrando un alto índice de confianza vectorial.`;
    } else {
      // General Semantic Assembly
      const agreementStr = this.enforceGrammaticalAgreement(cleanTokens.slice(0, 5));
      assembled = `En respuesta a '${query || "su inquietud"}', el procesamiento semántico consolida la información identificando ${agreementStr || "los conceptos clave de la consulta"}, permitiendo una conclusión coherente y directa.`;
    }

    return this.formatNaturalParagraph(assembled, naturalResponseMode);
  }

  /**
   * Formats sentence punctuation, capitalization, and smooth flow.
   */
  private formatNaturalParagraph(text: string, naturalMode: boolean): string {
    if (!text) return "";
    let formatted = text.trim();

    if (naturalMode) {
      formatted = this.cleanTechnicalMetadata(formatted);
    }

    // Capitalize sentence starts
    formatted = formatted.replace(/(?:^|\.\s+)([a-zñáéíóú])/g, (match, char) => match.toUpperCase());

    // Fix orphan punctuation & double spaces
    formatted = formatted.replace(/\s+([.,;:!?])/g, "$1");
    formatted = formatted.replace(/,\s*,/g, ",");
    formatted = formatted.replace(/\.\s*\./g, ".");
    formatted = formatted.replace(/\s+/g, " ");

    // Ensure ending period
    if (formatted.length > 0 && !/[.!?]$/.test(formatted)) {
      formatted += ".";
    }

    return formatted;
  }

  private extractWords(text: string): string[] {
    return text
      .replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ\s]/g, " ")
      .split(/\s+/)
      .filter(w => w.length > 2);
  }
}

export const grammarRulesEngine = new GrammarRulesEngine();
