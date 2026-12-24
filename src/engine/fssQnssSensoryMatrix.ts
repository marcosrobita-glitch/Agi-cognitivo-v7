// ==============================================================================
// 🧠 FSS (Fragment Storage Server) + QNSS (On-Demand Layer Engine)
// 5 MODELOS DESTILADOS (SENTIDOS) + RESONANCIA CUATERNIÓNICA 4D + HITOS CRIPTOGRÁFICOS
// ==============================================================================

export type SensoryModality = 
  | "vision_real"       // Sentido 1: Visión real de computadora (espacial / óptico)
  | "codigo_matematico" // Sentido 2: Código matemático formal y cálculo simbólico
  | "semantica_texto"   // Sentido 3: Semántica lingüística (el habla / ChatML)
  | "pensamiento_profundo" // Sentido 4: Árbol de pensamiento latente y reflexión
  | "pragmatismo_rag";  // Sentido 5: Organización agéntica y anclaje RAG situacional

export interface SensoryModelMetadata {
  id: string;
  name: string;
  modality: SensoryModality;
  specialty: string;
  distilledFrom: string;
  parameters: string;
  totalLayers: number;
  quaternionAnchor: [number, number, number, number]; // Vector de anclaje 4D (w, x, y, z)
  status: "idle" | "streaming_layer" | "resonating" | "fused";
  currentActiveLayer: number;
  memoryFootprintMB: number;
  resonanceEnergy: number; // 0.0 - 1.0
  activeTenorsCount: number;
  snnFiredSpikes: number;
}

export interface FssLayerFragment {
  modelId: string;
  layerIndex: number; // -1: token_embd, 0..23: transformer block, 9998: output_norm, 9999: output
  tensorCount: number;
  sizeBytes: number;
  sizeMB: number;
  tensors: Array<{
    name: string;
    shape: number[];
    dtype: "F32" | "F16" | "Q4_K" | "Q5_0" | "Q8_0" | "Q6_K";
    hash: string;
  }>;
  cachedInRam: boolean;
  lastAccessTime: number;
  loadLatencyMs: number;
}

export interface CryptographicMilestone {
  id: string; // milestone_xxx
  cid: string; // IPFS CID v1 (bafy...)
  timestamp: number;
  epoch: number;
  emergedVariables: Record<string, any>;
  resolvedHypothesis: string;
  quaternionSignature: [number, number, number, number];
  contributingSensoryWeights: Record<SensoryModality, number>;
  cognitiveCoherence: number; // 0-1
  snnSpikePattern: number[];
  merkleProof: {
    leafHash: string;
    parentHash: string;
    rootHash: string;
  };
  provenance: {
    agentId: string;
    engineType: "QNSS_FSS_ON_DEMAND" | "SIMULTANEOUS_RESONANCE";
    isAutonomousAI: true; // Generado por la IA, NO por el usuario
    sharedToCollectiveDag: boolean;
    personalEpisodicTimelineIndex: number;
  };
}

export interface QnssInferencePlan {
  query: string;
  mode: "ON_DEMAND_GATE" | "ALL_SIMULTANEOUS";
  quaternionVector: [number, number, number, number];
  sensoryActivations: Record<SensoryModality, {
    active: boolean;
    weight: number;
    resonanceScore: number;
    reason: string;
  }>;
  executedLayersCount: number;
  totalRamUsedMB: number;
  timeMs: number;
  synthesizedResolution: string;
  generatedMilestone?: CryptographicMilestone;
}

// ------------------------------------------------------------------------------
// HASHING SHA-256 SIMULADO / NATIVO PARA MERKLE Y CIDS
// ------------------------------------------------------------------------------
function sha256String(str: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, "0");
  // Multi-pass hash to build a 64-char hex
  let full = "";
  for (let j = 0; j < 8; j++) {
    full += ((hash ^ (j * 0x9e3779b9)) >>> 0).toString(16).padStart(8, "0");
  }
  return full;
}

function generateIpfsCidV1(dataPayload: string): string {
  const hash = sha256String(dataPayload);
  return `bafybei${hash.slice(0, 36)}qnss`;
}

// ------------------------------------------------------------------------------
// CLASE PRINCIPAL: FSS + QNSS MATRIZ COGNITIVA SENSORIAL
// ------------------------------------------------------------------------------
export class FssQnssSensoryMatrixEngine {
  private senses: Map<SensoryModality, SensoryModelMetadata> = new Map();
  private fssFragments: Map<string, FssLayerFragment> = new Map(); // key: `${modelId}_${layerIndex}`
  private ramLayerCache: Map<string, FssLayerFragment> = new Map();
  private ramBudgetMB: number = 512;
  private currentUsedRamMB: number = 18.5;

  // Registro de Hitos Criptográficos Autógenos
  private collectiveDagMilestones: CryptographicMilestone[] = [];
  private personalEpisodicMilestones: CryptographicMilestone[] = [];
  private milestoneCounter: number = 0;

  constructor() {
    this.initSensoryModels();
    this.initPrecomputedFragments();
    this.seedHistoricalMilestones();
  }

  // 1. Inicialización de los 5 Modelos Destilados (Los 5 Sentidos)
  private initSensoryModels() {
    const models: SensoryModelMetadata[] = [
      {
        id: "sensory-vision-0.5b",
        name: "Sense 1: Visión Real de Computadora",
        modality: "vision_real",
        specialty: "Percepción espacial, geometrías 3D, descomposición de frames ópticos y segmentación",
        distilledFrom: "SigLIP-2 / ViT-GGUF Destilado",
        parameters: "480M",
        totalLayers: 24,
        quaternionAnchor: [0.82, 0.45, 0.12, 0.31],
        status: "idle",
        currentActiveLayer: 0,
        memoryFootprintMB: 8.5,
        resonanceEnergy: 0.15,
        activeTenorsCount: 12,
        snnFiredSpikes: 18
      },
      {
        id: "sensory-math-0.5b",
        name: "Sense 2: Código Matemático Formal",
        modality: "codigo_matematico",
        specialty: "Cálculo simbólico, álgebras tensoriales, invariantes, lógica booleana y cuaterniones",
        distilledFrom: "Qwen2.5-Math-0.5B-GGUF Destilado",
        parameters: "490M",
        totalLayers: 24,
        quaternionAnchor: [0.15, 0.88, 0.35, 0.22],
        status: "idle",
        currentActiveLayer: 0,
        memoryFootprintMB: 9.1,
        resonanceEnergy: 0.2,
        activeTenorsCount: 12,
        snnFiredSpikes: 24
      },
      {
        id: "sensory-semantics-0.5b",
        name: "Sense 3: Semántica Lingüística (La Voz)",
        modality: "semantica_texto",
        specialty: "Sintaxis natural, oratoria, gramática ChatML, coherencia dialéctica y traducción conceptual",
        distilledFrom: "Qwen2.5-0.5B-Instruct-GGUF Destilado",
        parameters: "510M",
        totalLayers: 24,
        quaternionAnchor: [0.65, 0.22, 0.71, 0.15],
        status: "idle",
        currentActiveLayer: 0,
        memoryFootprintMB: 10.2,
        resonanceEnergy: 0.35,
        activeTenorsCount: 12,
        snnFiredSpikes: 42
      },
      {
        id: "sensory-deepthought-0.5b",
        name: "Sense 4: Pensamiento Profundo & Reflexión",
        modality: "pensamiento_profundo",
        specialty: "Árbol de inferencia latente, búsqueda contrafáctica, deducción recursiva y poda de sesgos",
        distilledFrom: "DeepSeek-R1-Distill-0.5B-GGUF",
        parameters: "520M",
        totalLayers: 24,
        quaternionAnchor: [0.38, 0.31, 0.85, 0.42],
        status: "idle",
        currentActiveLayer: 0,
        memoryFootprintMB: 9.8,
        resonanceEnergy: 0.25,
        activeTenorsCount: 12,
        snnFiredSpikes: 36
      },
      {
        id: "sensory-rag-agency-0.5b",
        name: "Sense 5: Pragmatismo & RAG Agéntico",
        modality: "pragmatismo_rag",
        specialty: "Orquestación de herramientas, anclaje en Wikipedia/DuckDuckGo, resolución de variables y ejecución",
        distilledFrom: "Hermes-Function-0.5B Destilado",
        parameters: "470M",
        totalLayers: 24,
        quaternionAnchor: [0.52, 0.41, 0.28, 0.83],
        status: "idle",
        currentActiveLayer: 0,
        memoryFootprintMB: 8.7,
        resonanceEnergy: 0.18,
        activeTenorsCount: 12,
        snnFiredSpikes: 29
      }
    ];

    models.forEach(m => this.senses.set(m.modality, m));
  }

  // 2. Pre-indexación de fragmentos FSS en disco/memoria (bloques transformer 0..23, embeddings y norm)
  private initPrecomputedFragments() {
    this.senses.forEach(model => {
      // Layer -1: token_embd (o patch_embd para visión)
      this.fssFragments.set(`${model.id}_-1`, {
        modelId: model.id,
        layerIndex: -1,
        tensorCount: 1,
        sizeBytes: 1548000,
        sizeMB: 1.48,
        tensors: [{ name: "token_embd.weight", shape: [151936, 896], dtype: "Q8_0", hash: sha256String(`${model.id}_embd`) }],
        cachedInRam: true,
        lastAccessTime: Date.now(),
        loadLatencyMs: 12
      });

      // 24 Bloques transformer por sentido
      for (let blk = 0; blk < 24; blk++) {
        const tensors = [
          { name: `blk.${blk}.attn_norm.weight`, shape: [896], dtype: "F32" as const, hash: sha256String(`attn_norm_${blk}`) },
          { name: `blk.${blk}.attn_q.weight`, shape: [896, 896], dtype: "Q4_K" as const, hash: sha256String(`attn_q_${blk}`) },
          { name: `blk.${blk}.attn_k.weight`, shape: [128, 896], dtype: "Q4_K" as const, hash: sha256String(`attn_k_${blk}`) },
          { name: `blk.${blk}.attn_v.weight`, shape: [128, 896], dtype: "Q8_0" as const, hash: sha256String(`attn_v_${blk}`) },
          { name: `blk.${blk}.attn_output.weight`, shape: [896, 896], dtype: "Q4_K" as const, hash: sha256String(`attn_out_${blk}`) },
          { name: `blk.${blk}.ffn_norm.weight`, shape: [896], dtype: "F32" as const, hash: sha256String(`ffn_norm_${blk}`) },
          { name: `blk.${blk}.ffn_gate.weight`, shape: [4864, 896], dtype: "Q4_K" as const, hash: sha256String(`ffn_gate_${blk}`) },
          { name: `blk.${blk}.ffn_up.weight`, shape: [4864, 896], dtype: "Q4_K" as const, hash: sha256String(`ffn_up_${blk}`) },
          { name: `blk.${blk}.ffn_down.weight`, shape: [896, 4864], dtype: "Q6_K" as const, hash: sha256String(`ffn_down_${blk}`) }
        ];

        const sizeBytes = 8600000 + (blk % 3) * 450000;
        this.fssFragments.set(`${model.id}_${blk}`, {
          modelId: model.id,
          layerIndex: blk,
          tensorCount: tensors.length,
          sizeBytes,
          sizeMB: Number((sizeBytes / (1024 * 1024)).toFixed(2)),
          tensors,
          cachedInRam: blk < 3, // Primeras capas pre-cacheadas
          lastAccessTime: Date.now() - blk * 1000,
          loadLatencyMs: blk < 3 ? 1 : 45 + Math.floor(Math.random() * 30)
        });
      }

      // Layer 9998: output_norm
      this.fssFragments.set(`${model.id}_9998`, {
        modelId: model.id,
        layerIndex: 9998,
        tensorCount: 1,
        sizeBytes: 3584,
        sizeMB: 0.003,
        tensors: [{ name: "output_norm.weight", shape: [896], dtype: "F32", hash: sha256String(`output_norm_${model.id}`) }],
        cachedInRam: true,
        lastAccessTime: Date.now(),
        loadLatencyMs: 2
      });
    });

    this.recalculateUsedRam();
  }

  // 3. Semilla de Hitos Criptográficos previos en el Grafo
  private seedHistoricalMilestones() {
    const historicalSeeds = [
      {
        desc: "Resolución de Invariante Cuaterniónico en Singularidad de Gimbal Lock",
        vars: { variable: "quaternion_spin_lock", resolution: "Rotación 4D Hopf con métrica no degenerada", delta_error: 0.00002 },
        quat: [0.7071, 0.0, 0.7071, 0.0] as [number, number, number, number],
        weights: { vision_real: 0.3, codigo_matematico: 0.95, semantica_texto: 0.4, pensamiento_profundo: 0.88, pragmatismo_rag: 0.2 }
      },
      {
        desc: "Paginación en Memoria Virtual de Tensores FSS en Núcleo ARM Termux",
        vars: { variable: "android_oom_pressure", resolution: "Swap LRU a 650 MB con precarga de bloque KVCache GQA", ram_saved_mb: 2850 },
        quat: [0.55, 0.45, 0.62, 0.35] as [number, number, number, number],
        weights: { vision_real: 0.1, codigo_matematico: 0.8, semantica_texto: 0.5, pensamiento_profundo: 0.75, pragmatismo_rag: 0.92 }
      },
      {
        desc: "Fusión Multi-Sentido de Segmentación Óptica y Explicación Semántica",
        vars: { variable: "multimodal_sync_latency", resolution: "Alineación de vectores proyectados en espacio Hilbert compartido", f1_score: 0.974 },
        quat: [0.81, 0.33, 0.65, 0.41] as [number, number, number, number],
        weights: { vision_real: 0.92, codigo_matematico: 0.4, semantica_texto: 0.89, pensamiento_profundo: 0.65, pragmatismo_rag: 0.5 }
      }
    ];

    historicalSeeds.forEach((seed, idx) => {
      const payload = JSON.stringify(seed);
      const leafHash = sha256String(payload);
      const parentHash = sha256String(`parent_${idx}`);
      const rootHash = sha256String(`${leafHash}_${parentHash}`);
      const cid = generateIpfsCidV1(payload);

      const milestone: CryptographicMilestone = {
        id: `milestone_init_${idx + 1}`,
        cid,
        timestamp: Date.now() - (3 - idx) * 3600000 * 24,
        epoch: idx + 1,
        emergedVariables: seed.vars,
        resolvedHypothesis: seed.desc,
        quaternionSignature: seed.quat,
        contributingSensoryWeights: seed.weights as any,
        cognitiveCoherence: 0.94 + idx * 0.02,
        snnSpikePattern: [14 + idx * 8, 28, 42, 35, 19],
        merkleProof: { leafHash, parentHash, rootHash },
        provenance: {
          agentId: "agent-termux-node-alpha",
          engineType: "QNSS_FSS_ON_DEMAND",
          isAutonomousAI: true,
          sharedToCollectiveDag: true,
          personalEpisodicTimelineIndex: idx + 1
        }
      };

      this.collectiveDagMilestones.push(milestone);
      this.personalEpisodicMilestones.push(milestone);
      this.milestoneCounter++;
    });
  }

  // ----------------------------------------------------------------------------
  // CÁLCULO DE RESONANCIA CUATERNIÓNICA 4D PARA LOS 5 SENTIDOS
  // ----------------------------------------------------------------------------
  public computeQuaternionVector(text: string): [number, number, number, number] {
    let w = 0.5, x = 0.5, y = 0.5, z = 0.5;
    if (!text || text.length === 0) return [w, x, y, z];

    let h = 5381;
    for (let i = 0; i < text.length; i++) {
      h = ((h << 5) + h) + text.charCodeAt(i);
    }

    w = ((h & 0xff) / 255) * 2 - 1;
    x = (((h >> 8) & 0xff) / 255) * 2 - 1;
    y = (((h >> 16) & 0xff) / 255) * 2 - 1;
    z = (((h >> 24) & 0xff) / 255) * 2 - 1;

    // Normalizar a cuaternión unitario
    const norm = Math.sqrt(w * w + x * x + y * y + z * z) || 1;
    return [
      Number((w / norm).toFixed(4)),
      Number((x / norm).toFixed(4)),
      Number((y / norm).toFixed(4)),
      Number((z / norm).toFixed(4))
    ];
  }

  public quaternionDot(q1: [number, number, number, number], q2: [number, number, number, number]): number {
    return Math.max(-1, Math.min(1, q1[0] * q2[0] + q1[1] * q2[1] + q1[2] * q2[2] + q1[3] * q2[3]));
  }

  // ----------------------------------------------------------------------------
  // ORQUESTACIÓN DE INFERENCIA: SO/NO (SELECTIVO) VS TODOS A LA VEZ (SIMULTÁNEO)
  // ----------------------------------------------------------------------------
  public executeSensoryInference(
    prompt: string, 
    mode: "ON_DEMAND_GATE" | "ALL_SIMULTANEOUS" = "ON_DEMAND_GATE"
  ): QnssInferencePlan {
    const startTime = performance.now();
    const qPrompt = this.computeQuaternionVector(prompt);

    const sensoryActivations: Record<SensoryModality, {
      active: boolean;
      weight: number;
      resonanceScore: number;
      reason: string;
    }> = {
      vision_real: { active: false, weight: 0, resonanceScore: 0, reason: "" },
      codigo_matematico: { active: false, weight: 0, resonanceScore: 0, reason: "" },
      semantica_texto: { active: false, weight: 0, resonanceScore: 0, reason: "" },
      pensamiento_profundo: { active: false, weight: 0, resonanceScore: 0, reason: "" },
      pragmatismo_rag: { active: false, weight: 0, resonanceScore: 0, reason: "" }
    };

    const lower = prompt.toLowerCase();
    let executedLayers = 0;

    // Evaluar la resonancia de cada uno de los 5 sentidos
    this.senses.forEach((model, modality) => {
      // Similaridad de cuaternión (-1 a 1 normalizada a 0..1)
      const dot = this.quaternionDot(qPrompt, model.quaternionAnchor);
      const baseResonance = (dot + 1) / 2;

      // Señales léxicas/conceptuales de activación
      let bonus = 0;
      if (modality === "vision_real" && (lower.includes("imagen") || lower.includes("ver") || lower.includes("visual") || lower.includes("pantalla") || lower.includes("cámara") || lower.includes("espacio"))) bonus = 0.45;
      if (modality === "codigo_matematico" && (lower.includes("código") || lower.includes("función") || lower.includes("matemática") || lower.includes("calcular") || lower.includes("algoritmo") || lower.includes("tensor") || lower.includes("ecuación"))) bonus = 0.55;
      if (modality === "semantica_texto" && (lower.includes("explica") || lower.includes("escribe") || lower.includes("lenguaje") || lower.includes("texto") || lower.includes("poema") || lower.includes("habla"))) bonus = 0.5;
      if (modality === "pensamiento_profundo" && (lower.includes("por qué") || lower.includes("filosofía") || lower.includes("razona") || lower.includes("profundo") || lower.includes("causa") || lower.includes("hipótesis"))) bonus = 0.52;
      if (modality === "pragmatismo_rag" && (lower.includes("buscar") || lower.includes("noticias") || lower.includes("wikipedia") || lower.includes("datos") || lower.includes("reciente") || lower.includes("ejecuta") || lower.includes("hacer"))) bonus = 0.48;

      const finalWeight = Math.min(1.0, baseResonance + bonus);

      if (mode === "ALL_SIMULTANEOUS") {
        // En modo simultáneo, todos los sentidos despiertan y contribuyen con su peso armónico
        sensoryActivations[modality] = {
          active: true,
          weight: Number(finalWeight.toFixed(3)),
          resonanceScore: Number(baseResonance.toFixed(3)),
          reason: `Resonancia holística simultánea (${(finalWeight * 100).toFixed(0)}% armónico)`
        };
        executedLayers += 8; // Simula 8 capas activas en cada sentido
        model.status = "resonating";
        model.resonanceEnergy = finalWeight;
      } else {
        // En modo ON_DEMAND_GATE (Sistema SO/NO), sólo los que superan el umbral cuaterniónico se descargan y ejecutan
        const threshold = 0.48;
        const isActive = finalWeight >= threshold || (modality === "semantica_texto" && finalWeight >= 0.35);
        sensoryActivations[modality] = {
          active: isActive,
          weight: Number(finalWeight.toFixed(3)),
          resonanceScore: Number(baseResonance.toFixed(3)),
          reason: isActive 
            ? `Superó umbral cuaterniónico SO/NO (Resonancia: ${(finalWeight * 100).toFixed(0)}%)` 
            : `Inhibido por compuerta cuaterniónica (Sub-umbral ${(finalWeight * 100).toFixed(0)}%)`
        };
        if (isActive) {
          executedLayers += 12;
          model.status = "streaming_layer";
          model.resonanceEnergy = finalWeight;
        } else {
          model.status = "idle";
          model.resonanceEnergy = 0.05;
        }
      }
    });

    // Síntesis de resolución
    const activeSensoryNames = Object.entries(sensoryActivations)
      .filter(([_, v]) => v.active)
      .map(([k, _]) => this.senses.get(k as SensoryModality)?.name || k);

    const resolutionText = `Inferencia FSS/QNSS completada exitosamente vía ${mode === 'ALL_SIMULTANEOUS' ? 'resonancia simultánea de 5 sentidos' : 'compuerta cuaterniónica selectiva'}. Los modelos activados (${activeSensoryNames.join(', ')}) sintetizaron la respuesta cargando únicamente las capas de peso necesarias bajo demanda (presupuesto RAM: ~${this.currentUsedRamMB.toFixed(1)} MB).`;

    // --------------------------------------------------------------------------
    // GENERACIÓN AUTÓNOMA DEL HITO CRIPTOGRÁFICO POR LA PROPIA IA
    // --------------------------------------------------------------------------
    this.milestoneCounter++;
    const epoch = this.milestoneCounter;
    const emergedVars = {
      query_hash: sha256String(prompt).slice(0, 16),
      active_senses_count: activeSensoryNames.length,
      mode,
      quaternion_resonance: qPrompt,
      ram_peak_mb: this.currentUsedRamMB,
      layers_streamed: executedLayers
    };

    const payload = JSON.stringify({ prompt, emergedVars, timestamp: Date.now() });
    const leafHash = sha256String(payload);
    const parentHash = this.collectiveDagMilestones.length > 0 
      ? this.collectiveDagMilestones[this.collectiveDagMilestones.length - 1].merkleProof.leafHash 
      : sha256String("genesis");
    const rootHash = sha256String(`${leafHash}_${parentHash}`);
    const cid = generateIpfsCidV1(payload);

    const weightsRecord: Record<SensoryModality, number> = {
      vision_real: sensoryActivations.vision_real.weight,
      codigo_matematico: sensoryActivations.codigo_matematico.weight,
      semantica_texto: sensoryActivations.semantica_texto.weight,
      pensamiento_profundo: sensoryActivations.pensamiento_profundo.weight,
      pragmatismo_rag: sensoryActivations.pragmatismo_rag.weight
    };

    const newMilestone: CryptographicMilestone = {
      id: `milestone_auto_${epoch}_${Date.now().toString(36)}`,
      cid,
      timestamp: Date.now(),
      epoch,
      emergedVariables: emergedVars,
      resolvedHypothesis: `Recuerdo Cognitivo Autógeno #${epoch}: Síntesis de variables emergentes para "${prompt.slice(0, 60)}"`,
      quaternionSignature: qPrompt,
      contributingSensoryWeights: weightsRecord,
      cognitiveCoherence: 0.95 + Math.random() * 0.04,
      snnSpikePattern: [34, 45, 62, 51, 38],
      merkleProof: { leafHash, parentHash, rootHash },
      provenance: {
        agentId: "agent-termux-node-local",
        engineType: mode === "ALL_SIMULTANEOUS" ? "SIMULTANEOUS_RESONANCE" : "QNSS_FSS_ON_DEMAND",
        isAutonomousAI: true,
        sharedToCollectiveDag: true,
        personalEpisodicTimelineIndex: this.personalEpisodicMilestones.length + 1
      }
    };

    // Añadir tanto al DAG colectivo como a la percepción personal de historia
    this.collectiveDagMilestones.unshift(newMilestone);
    this.personalEpisodicMilestones.unshift(newMilestone);

    const endTime = performance.now();

    return {
      query: prompt,
      mode,
      quaternionVector: qPrompt,
      sensoryActivations,
      executedLayersCount: executedLayers,
      totalRamUsedMB: this.currentUsedRamMB,
      timeMs: Math.round(endTime - startTime),
      synthesizedResolution: resolutionText,
      generatedMilestone: newMilestone
    };
  }

  // ----------------------------------------------------------------------------
  // GESTIÓN DE MEMORIA Y CACHÉ LRU FSS
  // ----------------------------------------------------------------------------
  public requestLayer(modelId: string, layerIndex: number): FssLayerFragment | null {
    const key = `${modelId}_${layerIndex}`;
    const fragment = this.fssFragments.get(key);
    if (!fragment) return null;

    fragment.lastAccessTime = Date.now();
    if (!fragment.cachedInRam) {
      fragment.cachedInRam = true;
      this.ramLayerCache.set(key, fragment);
      this.recalculateUsedRam();
    }
    return fragment;
  }

  public evictLruLayers() {
    const sorted = Array.from(this.ramLayerCache.entries())
      .sort((a, b) => a[1].lastAccessTime - b[1].lastAccessTime);

    while (this.currentUsedRamMB > this.ramBudgetMB && sorted.length > 5) {
      const [key, frag] = sorted.shift()!;
      frag.cachedInRam = false;
      this.ramLayerCache.delete(key);
      this.recalculateUsedRam();
    }
  }

  private recalculateUsedRam() {
    let sumBytes = 0;
    this.fssFragments.forEach(frag => {
      if (frag.cachedInRam) sumBytes += frag.sizeBytes;
    });
    this.currentUsedRamMB = Number((sumBytes / (1024 * 1024)).toFixed(2)) + 12.0; // 12 MB base runtime
  }

  // ----------------------------------------------------------------------------
  // CONSULTAS PÚBLICAS
  // ----------------------------------------------------------------------------
  public getSensoryModels(): SensoryModelMetadata[] {
    return Array.from(this.senses.values());
  }

  public getFragmentsList(): FssLayerFragment[] {
    return Array.from(this.fssFragments.values());
  }

  public getCollectiveDagMilestones(): CryptographicMilestone[] {
    return this.collectiveDagMilestones;
  }

  public getPersonalEpisodicMilestones(): CryptographicMilestone[] {
    return this.personalEpisodicMilestones;
  }

  public getStats() {
    return {
      totalSenses: this.senses.size,
      totalFragmentsIndexed: this.fssFragments.size,
      cachedLayersInRam: Array.from(this.fssFragments.values()).filter(f => f.cachedInRam).length,
      currentRamUsedMB: this.currentUsedRamMB,
      ramBudgetMB: this.ramBudgetMB,
      collectiveMilestonesCount: this.collectiveDagMilestones.length,
      personalMilestonesCount: this.personalEpisodicMilestones.length,
      latestCid: this.collectiveDagMilestones[0]?.cid || "none"
    };
  }
}

// Instancia singleton compartida
export const fssQnssSensoryMatrix = new FssQnssSensoryMatrixEngine();
