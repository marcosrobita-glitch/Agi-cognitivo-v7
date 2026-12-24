// Motor de Inferencia Cuaterniónico 4D - Diccionario y Base de Texto Primaria
import { Vector4D, QuaternionMath } from "./quaternions";

export type WordGrammarCategory = 'sustantivo' | 'verbo' | 'adjetivo' | 'conector' | 'preposicion' | 'articulo' | 'adverbio' | 'tecnico';
export type GrammaticalGender = 'masculino' | 'femenino' | 'neutro';
export type GrammaticalNumber = 'singular' | 'plural';

export interface DictionaryEntry {
  token: string;
  definition: string;
  category: WordGrammarCategory;
  gender?: GrammaticalGender;
  number?: GrammaticalNumber;
  vector: Vector4D;
  probability: number;
  weight: number;
  synonyms: string[];
  related_tokens: string[];
}

export class QuaternionDictionary {
  private dictionary: Record<string, DictionaryEntry> = {};

  constructor() {
    this.buildPrimaryDictionary();
  }

  private buildPrimaryDictionary() {
    const rawEntries: Array<{
      token: string;
      definition: string;
      category: WordGrammarCategory;
      gender?: GrammaticalGender;
      number?: GrammaticalNumber;
      probability: number;
      weight: number;
      synonyms: string[];
      related: string[];
    }> = [
      // Conceptos Técnicos y Sistemas
      {
        token: "sistema",
        definition: "Conjunto organizado de componentes interrelacionados que operan como una unidad.",
        category: "sustantivo",
        gender: "masculino",
        number: "singular",
        probability: 0.96,
        weight: 0.92,
        synonyms: ["módulo", "estructura", "red", "organismo"],
        related: ["distribuidos", "arquitectura", "tolerancia", "componente"]
      },
      {
        token: "sistemas",
        definition: "Plural de sistema; estructuras distribuidas en red.",
        category: "sustantivo",
        gender: "masculino",
        number: "plural",
        probability: 0.95,
        weight: 0.90,
        synonyms: ["estructuras", "módulos", "redes"],
        related: ["distribuidos", "fallos", "nodos"]
      },
      {
        token: "distribuido",
        definition: "Que se encuentra repartido entre múltiples nodos o procesadores independientes.",
        category: "adjetivo",
        gender: "masculino",
        number: "singular",
        probability: 0.94,
        weight: 0.89,
        synonyms: ["descentralizado", "repartido", "concurrente"],
        related: ["sistema", "paxos", "raft", "consenso"]
      },
      {
        token: "distribuidos",
        definition: "Plural de distribuido; arquitectura en clústeres independientes.",
        category: "adjetivo",
        gender: "masculino",
        number: "plural",
        probability: 0.94,
        weight: 0.89,
        synonyms: ["descentralizados", "repartidos"],
        related: ["sistemas", "fallos", "nodos"]
      },
      {
        token: "consenso",
        definition: "Acuerdo alcanzado por los nodos de una red distribuida sobre el estado global.",
        category: "sustantivo",
        gender: "masculino",
        number: "singular",
        probability: 0.93,
        weight: 0.88,
        synonyms: ["acuerdo", "sincronización", "armonía"],
        related: ["paxos", "raft", "distribuidos", "algoritmo"]
      },
      {
        token: "paxos",
        definition: "Algoritmo de consenso distribuido diseñado para mantener coherencia en presencia de fallos.",
        category: "tecnico",
        gender: "masculino",
        number: "singular",
        probability: 0.91,
        weight: 0.86,
        synonyms: ["algoritmo-paxos", "consenso-paxos"],
        related: ["consenso", "raft", "tolerancia", "distribuidos"]
      },
      {
        token: "raft",
        definition: "Protocolo de consenso distribuido hiper-comprensible enfocado en la elección de líder.",
        category: "tecnico",
        gender: "masculino",
        number: "singular",
        probability: 0.90,
        weight: 0.85,
        synonyms: ["protocolo-raft", "consenso-raft"],
        related: ["paxos", "consenso", "líder", "replicación"]
      },
      {
        token: "tolerancia",
        definition: "Capacidad de un sistema para continuar operando correctamente ante fallos.",
        category: "sustantivo",
        gender: "femenino",
        number: "singular",
        probability: 0.92,
        weight: 0.87,
        synonyms: ["resiliencia", "robustez", "inmunidad"],
        related: ["fallos", "resiliente", "sistemas"]
      },
      {
        token: "fallo",
        definition: "Desviación o interrupción anómala del comportamiento esperado en un componente.",
        category: "sustantivo",
        gender: "masculino",
        number: "singular",
        probability: 0.88,
        weight: 0.84,
        synonyms: ["error", "avería", "anomalía", "disrupción"],
        related: ["tolerancia", "fallos", "partición"]
      },
      {
        token: "fallos",
        definition: "Ocurrencia de múltiples errores o averías en un entorno distribuido.",
        category: "sustantivo",
        gender: "masculino",
        number: "plural",
        probability: 0.89,
        weight: 0.85,
        synonyms: ["errores", "anomalías", "averías"],
        related: ["tolerancia", "sistemas", "resiliencia"]
      },

      // Matemáticas 4D & Cuaterniones
      {
        token: "cuaternión",
        definition: "Número hipercomplejo de cuatro dimensiones (1 real, 3 imaginarias i,j,k).",
        category: "sustantivo",
        gender: "masculino",
        number: "singular",
        probability: 0.98,
        weight: 0.95,
        synonyms: ["hipercomplejo", "vector-4d", "spinor"],
        related: ["cuaterniones", "hamilton", "norma", "rotación"]
      },
      {
        token: "cuaterniones",
        definition: "Álgebra no conmutativa de 4D desarrollada por William Rowan Hamilton.",
        category: "sustantivo",
        gender: "masculino",
        number: "plural",
        probability: 0.98,
        weight: 0.95,
        synonyms: ["hipercomplejos", "vectores-4d"],
        related: ["cuaternión", "atención", "hamilton", "snn"]
      },
      {
        token: "hamilton",
        definition: "Producto de Hamilton entre cuaterniones q1 * q2 no conmutativo en R4.",
        category: "tecnico",
        gender: "masculino",
        number: "singular",
        probability: 0.95,
        weight: 0.93,
        synonyms: ["producto-hamilton", "multiplicación-cuaterniónica"],
        related: ["cuaterniones", "álgebra", "vector"]
      },
      {
        token: "atención",
        definition: "Mecanismo que pondera dinámicamente la relevancia relativa de los contextos (Q*K^T/sqrt(d)).",
        category: "sustantivo",
        gender: "femenino",
        number: "singular",
        probability: 0.96,
        weight: 0.92,
        synonyms: ["atención-softmax", "ponderación", "enfoque"],
        related: ["matriz", "pesos", "transformador", "cuaterniones"]
      },
      {
        token: "entropía",
        definition: "Medida del desorden, incertidumbre o aleatoriedad en la distribución de probabilidad.",
        category: "sustantivo",
        gender: "femenino",
        number: "singular",
        probability: 0.91,
        weight: 0.89,
        synonyms: ["incertidumbre", "desorden", "caos"],
        related: ["probabilistico", "temperatura", "caos"]
      },
      {
        token: "matriz",
        definition: "Arreglo bidimensional de números que transforma vectores mediante operaciones lineales.",
        category: "sustantivo",
        gender: "femenino",
        number: "singular",
        probability: 0.90,
        weight: 0.87,
        synonyms: ["tensor", "transformación", "operador"],
        related: ["pesos", "cuaterniones", "atención"]
      },

      // Inteligencia Artificial & Neurociencia
      {
        token: "sinapsis",
        definition: "Unión neuromuscular o neuronal que transmite impulsos impulsados por picos (spikes).",
        category: "sustantivo",
        gender: "femenino",
        number: "singular",
        probability: 0.94,
        weight: 0.91,
        synonyms: ["conexión-neuronal", "enlace-sináptico"],
        related: ["snn", "neuronas", "picos", "bio-inspirado"]
      },
      {
        token: "neurona",
        definition: "Unidad biológica o artificial de procesamiento que acumula potencial de membrana.",
        category: "sustantivo",
        gender: "femenino",
        number: "singular",
        probability: 0.93,
        weight: 0.90,
        synonyms: ["unidad-de-cómputo", "nodo-neuromórfico"],
        related: ["neuronas", "spikes", "snn"]
      },
      {
        token: "neuronas",
        definition: "Red de nodos bio-inspirados que emiten impulsos eléctricos ante un umbral.",
        category: "sustantivo",
        gender: "femenino",
        number: "plural",
        probability: 0.93,
        weight: 0.90,
        synonyms: ["nodos-neuromórficos", "red-sináptica"],
        related: ["neurona", "spikes", "sinapsis"]
      },
      {
        token: "probabilístico",
        definition: "Basado en teorías de probabilidad, incertidumbre y distribuciones de densidad.",
        category: "adjetivo",
        gender: "masculino",
        number: "singular",
        probability: 0.92,
        weight: 0.88,
        synonyms: ["estocástico", "bayesiano", "inferencial"],
        related: ["motor", "entropía", " softmax"]
      },

      // Verbos de Acción Cognitiva
      {
        token: "opera",
        definition: "Ejecuta funciones o procesos definidos en la tubería.",
        category: "verbo",
        probability: 0.88,
        weight: 0.82,
        synonyms: ["funciona", "ejecuta", "trabaja"],
        related: ["sistema", "motor", "proceso"]
      },
      {
        token: "fallan",
        definition: "Presentan interrupciones o perturbaciones en su ejecución nominal.",
        category: "verbo",
        probability: 0.89,
        weight: 0.83,
        synonyms: ["colapsan", "interrumpen", "erran"],
        related: ["sistemas", "fallos", "tolerancia"]
      },
      {
        token: "garantiza",
        definition: "Asegura el cumplimiento de una propiedad o invariente en el sistema.",
        category: "verbo",
        probability: 0.91,
        weight: 0.86,
        synonyms: ["asegura", "preserva", "mantiene"],
        related: ["consenso", "tolerancia", "resiliencia"]
      },
      {
        token: "sintetiza",
        definition: "Combina múltiples fuentes de conocimiento en una representación unificada.",
        category: "verbo",
        probability: 0.93,
        weight: 0.88,
        synonyms: ["fusiona", "integra", "consolida"],
        related: ["atención", "cuaterniones", "respuesta"]
      },
      {
        token: "procesa",
        definition: "Transforma entradas de datos mediante tensores cuaterniónicos.",
        category: "verbo",
        probability: 0.92,
        weight: 0.87,
        synonyms: ["computa", "calcula", "analiza"],
        related: ["motor", "datos", "inferencia"]
      },

      // Conectores & Preposiciones (Gramaticales)
      {
        token: "debido a",
        definition: "Conector causal que introduce la causa determinante.",
        category: "conector",
        probability: 0.95,
        weight: 0.92,
        synonyms: ["porque", "a causa de", "por motivo de"],
        related: ["causalidad", "fallos", "consecuencia"]
      },
      {
        token: "principalmente por",
        definition: "Locución adjetiva causal que enfatiza la razón predominante.",
        category: "conector",
        probability: 0.94,
        weight: 0.90,
        synonyms: ["especialmente por", "fundamentalmente por"],
        related: ["causa", "razón", "efecto"]
      },
      {
        token: "mediante",
        definition: "Preposición instrumental que indica el recurso utilizado.",
        category: "preposicion",
        probability: 0.92,
        weight: 0.88,
        synonyms: ["a través de", "con", "empleando"],
        related: ["algoritmo", "cuaterniones", "atención"]
      },
      {
        token: "para",
        definition: "Preposición final que indica el objetivo o propósito.",
        category: "preposicion",
        probability: 0.95,
        weight: 0.93,
        synonyms: ["a fin de", "con el objeto de"],
        related: ["garantizar", "lograr", "optimizar"]
      },
      {
        token: "en",
        definition: "Preposición locativa o contextual.",
        category: "preposicion",
        probability: 0.96,
        weight: 0.94,
        synonyms: ["dentro de", "sobre"],
        related: ["sistemas", "redes", "entornos"]
      },
      {
        token: "y",
        definition: "Conjunción copulativa de enlace continuo.",
        category: "conector",
        probability: 0.99,
        weight: 0.95,
        synonyms: ["además de", "así como"],
        related: ["unión", "adición"]
      }
    ];

    for (const raw of rawEntries) {
      const vector = QuaternionMath.textToVector(raw.token);
      this.dictionary[raw.token] = {
        token: raw.token,
        definition: raw.definition,
        category: raw.category,
        gender: raw.gender,
        number: raw.number,
        vector,
        probability: raw.probability,
        weight: raw.weight,
        synonyms: raw.synonyms,
        related_tokens: raw.related
      };
    }
  }

  public getEntry(token: string): DictionaryEntry | null {
    const key = token.toLowerCase().trim();
    return this.dictionary[key] || null;
  }

  public searchByVector(vector: Vector4D, topK: number = 8): DictionaryEntry[] {
    const results: Array<{ entry: DictionaryEntry; sim: number }> = [];

    for (const key of Object.keys(this.dictionary)) {
      const entry = this.dictionary[key];
      const sim = QuaternionMath.similarity(vector, entry.vector);
      results.push({ entry, sim: sim * entry.probability });
    }

    results.sort((a, b) => b.sim - a.sim);
    return results.slice(0, topK).map(r => r.entry);
  }

  public getAllEntries(): Record<string, DictionaryEntry> {
    return this.dictionary;
  }

  public getAsKnowledgeGrade(): Record<string, { probability: number; weight: number; desc: string }> {
    const grade: Record<string, { probability: number; weight: number; desc: string }> = {};
    for (const key of Object.keys(this.dictionary)) {
      const entry = this.dictionary[key];
      grade[key] = {
        probability: entry.probability,
        weight: entry.weight,
        desc: entry.definition
      };
    }
    return grade;
  }
}

export const primaryQuaternionDictionary = new QuaternionDictionary();
