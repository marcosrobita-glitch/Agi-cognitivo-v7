// AGICORE v7.1 - Sistema de Inferencia Probabilística Cuaterniónica
// Motor Cuaterniónico 4D + Atención Simplificada Q*K^T/sqrt(d) + Aprendizaje en Caliente / Standalone

import { QuaternionMath, Vector4D } from "./quaternions";
import { webglQuaternionAccelerator, GpuHardwareMetrics } from "./webglQuaternionAccelerator";
import { primaryQuaternionDictionary } from "./quaternionDictionary";
import { grammarRulesEngine } from "./grammarRulesEngine";

export interface ProbabilisticNode {
  token: string;
  vector: Vector4D;
  probability: number;
  weight: number;
  context_weights: Record<string, number>;
  connections: Array<[string, number]>;
  usage_count: number;
  last_used: number;
}

export interface CandidateNode {
  node_id: string;
  token: string;
  score: number;
  similarity: number;
  node: ProbabilisticNode;
}

export interface TokenPrediction {
  token: string;
  probability: number;
  candidates: CandidateNode[];
  probabilities: Record<string, number>;
  fused_vector: Vector4D;
}

export interface SequencePredictionResult {
  query: string;
  response: string;
  tokens: string[];
  tokenDetails: Array<{ token: string; probability: number }>;
  world_model_used: boolean;
  llm_enhanced: boolean;
  is_standalone: boolean;
  latency_ms: number;
  engine_state: Record<string, any>;
}

export class ProbabilisticQuaternionEngine {
  embedding_dim: number = 4;
  nodes: Record<string, ProbabilisticNode> = {};
  grades: Record<string, { nodes: Record<string, ProbabilisticNode>; created: number; updated: number }> = {};
  active_grade: string = "Base_Probabilistica";
  
  // 4x4 Weight matrix Q, K, V approximation
  weight_matrix: number[][] = [
    [0.92, 0.05, -0.02, 0.01],
    [0.03, 0.88, 0.08, -0.04],
    [-0.01, 0.04, 0.95, 0.02],
    [0.02, -0.03, 0.01, 0.91]
  ];

  temperature: number = 0.7;
  top_k: number = 8;

  constructor() {
    this.initBaseKnowledge();
  }

  private initBaseKnowledge() {
    // 1. Cargar Base Diccionario Primaria como primera base de texto
    const dictGrade = primaryQuaternionDictionary.getAsKnowledgeGrade();
    this.injectKnowledge("Base_Diccionario_Primario", dictGrade);

    // 2. Cargar nodos probabilísticos por defecto
    const defaultKnowledge: Record<string, { probability: number; weight: number; desc?: string }> = {
      "consenso": { probability: 0.92, weight: 0.88 },
      "paxos": { probability: 0.89, weight: 0.85 },
      "raft": { probability: 0.87, weight: 0.84 },
      "distribuidos": { probability: 0.95, weight: 0.90 },
      "tolerancia": { probability: 0.88, weight: 0.82 },
      "fallos": { probability: 0.86, weight: 0.80 },
      "cuaterniones": { probability: 0.98, weight: 0.95 },
      "entropia": { probability: 0.91, weight: 0.89 },
      "sinapsis": { probability: 0.94, weight: 0.92 },
      "probabilistico": { probability: 0.90, weight: 0.87 },
      "atencion": { probability: 0.93, weight: 0.91 },
      "optimo": { probability: 0.85, weight: 0.80 },
      "resiliente": { probability: 0.88, weight: 0.86 },
      "autonomo": { probability: 0.92, weight: 0.90 },
      "matriz": { probability: 0.84, weight: 0.81 }
    };

    this.injectKnowledge("Base_Probabilistica", defaultKnowledge);
    // Establecer Diccionario Primario como grado activo de búsqueda por defecto
    this.active_grade = "Base_Diccionario_Primario";
  }

  /**
   * Simple hash-based text to 4D Quaternion vector conversion
   */
  textToQuaternion(text: string): Vector4D {
    if (!text || text.trim() === "") {
      return [0.0, 0.0, 0.0, 0.0];
    }
    return QuaternionMath.textToVector(text);
  }

  /**
   * Computes transformer-like attention scores using Q * K^T / sqrt(d) (Accelerated via WebGL GPGPU)
   */
  computeAttentionScores(queryVector: Vector4D, contextVectors: Vector4D[]): number[] {
    if (!contextVectors || contextVectors.length === 0) return [];

    const gpuResult = webglQuaternionAccelerator.computeAttentionScoresGpu(
      queryVector,
      contextVectors,
      this.weight_matrix,
      this.temperature
    );

    return gpuResult.scores;
  }

  /**
   * Probabilistic fusion with attention & residual connection (Accelerated via WebGL GPGPU)
   */
  probabilisticFusion(
    queryVector: Vector4D,
    contextVectors: Vector4D[],
    contextWeights: number[]
  ): Vector4D {
    if (!contextVectors || contextVectors.length === 0) {
      return queryVector;
    }

    const attentionScores = this.computeAttentionScores(queryVector, contextVectors);
    const weightedContext: Vector4D = [0, 0, 0, 0];

    for (let i = 0; i < contextVectors.length; i++) {
      const weight = (attentionScores[i] || 0.2) * (contextWeights[i] || 0.5);
      for (let d = 0; d < 4; d++) {
        weightedContext[d] += weight * contextVectors[i][d];
      }
    }

    // Residual fusion via WebGL GPGPU shader
    const fused = webglQuaternionAccelerator.fuseQuaternionsGpu(weightedContext, queryVector, 0.7);
    return fused;
  }

  /**
   * Calculates probabilistic context weight based on source & relevance
   */
  calculateContextWeight(contextItem: any): number {
    const baseWeight = contextItem?.relevance || 0.5;
    const sourceWeights: Record<string, number> = {
      'wikipedia': 0.9,
      'arxiv': 0.85,
      'stackoverflow': 0.8,
      'news': 0.6,
      'scholar': 0.75,
      'llm_cache': 0.95
    };
    const sourceWeight = sourceWeights[contextItem?.source || ''] || 0.5;
    const combined = 0.6 * baseWeight + 0.4 * sourceWeight;
    return Math.min(1.0, Math.max(0.1, combined));
  }

  /**
   * Search knowledge grade nodes using cosine similarity & probabilities, prioritizing primary text dictionary
   */
  searchGrade(vector: Vector4D, topK: number = this.top_k): CandidateNode[] {
    const candidateMap = new Map<string, CandidateNode>();

    // Primary search grade: Base_Diccionario_Primario first
    const primaryGradeName = "Base_Diccionario_Primario";
    const gradesToSearch = [primaryGradeName, this.active_grade, "Base_Probabilistica"]
      .filter((gName, idx, arr) => gName && this.grades[gName] && arr.indexOf(gName) === idx);

    for (const gradeName of gradesToSearch) {
      const grade = this.grades[gradeName];
      for (const nodeId of Object.keys(grade.nodes)) {
        if (candidateMap.has(nodeId)) continue;
        const node = grade.nodes[nodeId];
        const similarity = QuaternionMath.similarity(vector, node.vector);
        const combinedScore = similarity * node.probability * node.weight;

        candidateMap.set(nodeId, {
          node_id: nodeId,
          token: node.token,
          score: combinedScore,
          similarity,
          node
        });
      }
    }

    const candidates = Array.from(candidateMap.values());
    candidates.sort((a, b) => b.score - a.score);
    return candidates.slice(0, topK);
  }

  /**
   * Compute token probabilities via Softmax over candidates
   */
  computeTokenProbabilities(candidates: CandidateNode[], temp: number = this.temperature): Record<string, number> {
    if (!candidates || candidates.length === 0) {
      return { "desconocido": 1.0 };
    }

    const scores = candidates.map(c => c.score / temp);
    const maxScore = Math.max(...scores);
    const expScores = scores.map(s => Math.exp(s - maxScore));
    const sumExp = expScores.reduce((a, b) => a + b, 0) + 1e-8;

    const probs: Record<string, number> = {};
    candidates.forEach((cand, idx) => {
      probs[cand.token] = Number((expScores[idx] / sumExp).toFixed(4));
    });

    return probs;
  }

  /**
   * Predict next token
   */
  predictNextToken(query: string, context: Record<string, any>, temp: number = this.temperature): TokenPrediction {
    const queryVector = this.textToQuaternion(query);

    const contextVectors: Vector4D[] = [];
    const contextWeights: number[] = [];

    const scrapedData = context.scraped_data || [];
    for (const item of scrapedData) {
      const vec = this.textToQuaternion(item.text || '');
      const w = this.calculateContextWeight(item);
      contextVectors.push(vec);
      contextWeights.push(w);
    }

    const fusedVector = this.probabilisticFusion(queryVector, contextVectors, contextWeights);
    const candidates = this.searchGrade(fusedVector, this.top_k);
    const probabilities = this.computeTokenProbabilities(candidates, temp);

    let bestToken = "sistema";
    let highestProb = 0;
    for (const token of Object.keys(probabilities)) {
      if (probabilities[token] > highestProb) {
        highestProb = probabilities[token];
        bestToken = token;
      }
    }

    return {
      token: bestToken,
      probability: highestProb,
      candidates,
      probabilities,
      fused_vector: fusedVector
    };
  }

  /**
   * Predicts full token sequence autoregressively
   */
  predictSequence(
    query: string,
    context: Record<string, any>,
    maxTokens: number = 25,
    stopTokens: string[] = ['.', '!', '?']
  ): { sequence: string[]; tokenDetails: Array<{ token: string; probability: number }> } {
    const sequence: string[] = [];
    const tokenDetails: Array<{ token: string; probability: number }> = [];

    let currentQuery = query;

    for (let i = 0; i < maxTokens; i++) {
      const prediction = this.predictNextToken(currentQuery, context, this.temperature);
      let token = prediction.token;

      // Ensure variety if repeated
      if (sequence.includes(token) && Object.keys(prediction.probabilities).length > 1) {
        const altTokens = Object.keys(prediction.probabilities).filter(t => !sequence.includes(t));
        if (altTokens.length > 0) {
          token = altTokens[0];
        }
      }

      sequence.push(token);
      tokenDetails.push({ token, probability: prediction.probability });

      if (stopTokens.includes(token)) {
        break;
      }

      currentQuery = `${currentQuery} ${token}`;
      if (prediction.probability < 0.05 && sequence.length > 5) {
        break;
      }
    }

    return { sequence, tokenDetails };
  }

  /**
   * Inject knowledge grade nodes
   */
  injectKnowledge(
    gradeName: string,
    knowledge: Record<string, any>,
    llmWeights?: Record<string, number>
  ) {
    const nodes: Record<string, ProbabilisticNode> = {};

    for (const concept of Object.keys(knowledge)) {
      const data = knowledge[concept];
      const vector = this.textToQuaternion(concept);
      const weight = (llmWeights && llmWeights[concept]) !== undefined 
        ? llmWeights[concept] 
        : (data.weight || 0.5);

      const node: ProbabilisticNode = {
        token: concept,
        vector,
        probability: data.probability || 0.5,
        weight,
        context_weights: data.context_weights || {},
        connections: data.connections || [],
        usage_count: 0,
        last_used: Date.now()
      };

      nodes[concept] = node;
      this.nodes[concept] = node;
    }

    this.grades[gradeName] = {
      nodes,
      created: Date.now(),
      updated: Date.now()
    };

    this.active_grade = gradeName;
  }

  /**
   * Hot-learning update from LLM Response
   */
  updateFromLlmResponse(llmResponse: string, query: string, context: Record<string, any>) {
    const tokens = this.extractTokens(llmResponse);
    const contextWeight = this.calculateContextWeight(context);

    tokens.forEach((token) => {
      if (!this.nodes[token]) {
        const vector = this.textToQuaternion(token);
        this.nodes[token] = {
          token,
          vector,
          probability: 0.5,
          weight: 0.4,
          context_weights: {},
          connections: [],
          usage_count: 0,
          last_used: Date.now()
        };
      }

      const node = this.nodes[token];
      node.usage_count += 1;
      node.last_used = Date.now();
      node.probability = Number((0.7 * node.probability + 0.3 * contextWeight).toFixed(4));
      node.weight = Number(Math.min(1.0, node.weight + 0.05).toFixed(4));
    });

    this.updateWeightMatrix(tokens, query);
    this.updateGradesFromNodes();
  }

  private extractTokens(text: string): string[] {
    const clean = text.toLowerCase().replace(/[^a-záéíóúñ0-9\s]/gi, '');
    const rawTokens = clean.split(/\s+/).filter(t => t.length > 3);
    const unique = Array.from(new Set(rawTokens));
    return unique.slice(0, 50);
  }

  private updateWeightMatrix(tokens: string[], query: string) {
    const queryVec = this.textToQuaternion(query);

    for (const token of tokens.slice(0, 10)) {
      const tokenVec = this.textToQuaternion(token);
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          this.weight_matrix[i][j] += queryVec[i] * tokenVec[j] * 0.005;
          // Clamp matrix bounds
          this.weight_matrix[i][j] = Math.max(-1.5, Math.min(1.5, this.weight_matrix[i][j]));
        }
      }
    }
  }

  private updateGradesFromNodes() {
    if (!this.active_grade || !this.grades[this.active_grade]) return;
    const grade = this.grades[this.active_grade];
    for (const nodeId of Object.keys(this.nodes)) {
      grade.nodes[nodeId] = this.nodes[nodeId];
    }
    grade.updated = Date.now();
  }

  setParameters(temperature?: number, topK?: number) {
    if (temperature !== undefined && !isNaN(temperature)) {
      this.temperature = Math.max(0.01, Math.min(2.0, temperature));
    }
    if (topK !== undefined && !isNaN(topK)) {
      this.top_k = Math.max(1, Math.min(50, Math.round(topK)));
    }
  }

  getQuaternion4dSpace() {
    const nodesList = Object.values(this.nodes);
    const vectorPairs: Array<{
      sourceToken: string;
      sourceVector: Vector4D;
      targetToken: string;
      targetVector: Vector4D;
      weight: number;
      dotProduct: number;
      angularDistanceRad: number;
      quaternionProduct: Vector4D;
    }> = [];

    for (let i = 0; i < nodesList.length; i++) {
      for (let j = i + 1; j < nodesList.length; j++) {
        const src = nodesList[i];
        const dst = nodesList[j];
        const dot = QuaternionMath.dotProduct(src.vector, dst.vector);
        const ang = Math.acos(Math.min(1.0, Math.max(-1.0, Math.abs(dot))));
        const qProd = QuaternionMath.multiply(src.vector, dst.vector);
        const w = (src.weight + dst.weight) / 2;

        vectorPairs.push({
          sourceToken: src.token,
          sourceVector: src.vector,
          targetToken: dst.token,
          targetVector: dst.vector,
          weight: w,
          dotProduct: Number(dot.toFixed(4)),
          angularDistanceRad: Number(ang.toFixed(4)),
          quaternionProduct: qProd
        });
      }
    }

    // Sort by weight/similarity
    vectorPairs.sort((a, b) => b.dotProduct - a.dotProduct);

    return {
      nodesCount: nodesList.length,
      weightMatrix: this.weight_matrix,
      temperature: this.temperature,
      topK: this.top_k,
      nodes: nodesList,
      vectorPairs: vectorPairs.slice(0, 30) // Top 30 hyper-space source/destination vector edges
    };
  }

  getState() {
    const gpuMetrics = webglQuaternionAccelerator.getHardwareMetrics();
    return {
      nodes_count: Object.keys(this.nodes).length,
      grades: Object.keys(this.grades),
      active_grade: this.active_grade,
      weight_matrix_shape: "4x4",
      temperature: this.temperature,
      top_k: this.top_k,
      gpu_accelerated: gpuMetrics.isGpuActive,
      gpu_renderer: gpuMetrics.glRenderer,
      webgl_version: gpuMetrics.webglVersion,
      gpu_ops_count: gpuMetrics.totalGpuOpsCount,
      gpu_gflops: gpuMetrics.estimatedGflops,
      bypass_mode: gpuMetrics.bypassMode
    };
  }
}

// Master AGICore v7.1 Wrapper
export class AGICore {
  engine: ProbabilisticQuaternionEngine;
  llmWeightsCache: Record<string, number> = {};
  isStandaloneMode: boolean = false; // Disconnects LLM & runs 100% on 4D Quaternion Engine

  constructor() {
    this.engine = new ProbabilisticQuaternionEngine();
  }

  initialize(initialKnowledge?: Record<string, any>) {
    if (initialKnowledge) {
      this.engine.injectKnowledge("Base_Inicial", initialKnowledge);
    }
    return this.engine.getState();
  }

  setEngineParams(temperature?: number, topK?: number) {
    this.engine.setParameters(temperature, topK);
  }

  toggleStandaloneMode(enabled?: boolean): boolean {
    this.isStandaloneMode = enabled !== undefined ? enabled : !this.isStandaloneMode;
    return this.isStandaloneMode;
  }

  processQuery(query: string, useLlm: boolean = true, temperature?: number): SequencePredictionResult {
    const startTime = performance.now();
    const effectiveTemp = temperature !== undefined ? temperature : this.engine.temperature;
    this.engine.temperature = effectiveTemp;

    // 1. World model context
    const worldModelData = [
      { text: query, relevance: 0.9, source: 'wikipedia' },
      { text: "sistemas distribuidos tolerancia a fallos consenso cuaterniones", relevance: 0.85, source: 'arxiv' }
    ];

    const actualUseLlm = useLlm && !this.isStandaloneMode;

    // 2. Hot-learning simulated or cache integration
    if (actualUseLlm) {
      const simulatedLlmResponse = `Respuesta enriquecida LLM: ${query} evaluado con matrices de pesos cuaterniónicos y tolerancia a fallos.`;
      this.engine.updateFromLlmResponse(simulatedLlmResponse, query, { scraped_data: worldModelData });
    }

    // 3. Autoregressive prediction via 4D Quaternion Engine
    const { sequence, tokenDetails } = this.engine.predictSequence(
      query,
      { scraped_data: worldModelData, llm_weights: this.llmWeightsCache },
      18
    );

    const endTime = performance.now();
    const latency_ms = Number((endTime - startTime).toFixed(2));

    // Construct raw response string
    const rawResponseText = this.isStandaloneMode
      ? `[AGICORE v7.1 Standalone Quaternion 4D] Inferencia probabilística pura (${latency_ms} ms):\n${sequence.join(' ')}.`
      : `[AGICORE v7.1 Hybrid Mode] Inferencia cuaterniónica (${latency_ms} ms):\n${sequence.join(' ')}.`;

    const responseText = grammarRulesEngine.assembleInferenceResponse(rawResponseText, sequence, {
      naturalResponseMode: false,
      query
    });

    return {
      query,
      response: responseText,
      tokens: sequence,
      tokenDetails,
      world_model_used: true,
      llm_enhanced: actualUseLlm,
      is_standalone: this.isStandaloneMode,
      latency_ms,
      engine_state: this.engine.getState()
    };
  }

  injectLlmWeights(weights: Record<string, number>) {
    this.llmWeightsCache = { ...this.llmWeightsCache, ...weights };
    for (const token of Object.keys(weights)) {
      if (this.engine.nodes[token]) {
        this.engine.nodes[token].weight = weights[token];
        this.engine.nodes[token].probability = Math.min(1.0, weights[token]);
      }
    }
  }
}

export const agicoreEngine = new AGICore();
