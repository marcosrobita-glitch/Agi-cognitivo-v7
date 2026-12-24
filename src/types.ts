export interface CognitiveNode {
  id: string;
  cid: string;
  user: string;
  input_data: string;
  solution_path: string;
  thought_process?: string[];
  response_text: string;
  parent_id?: string | null;
  timestamp: number;
  vector: [number, number, number, number];
  grid_position: [number, number]; // [0..19, 0..19]
  confidence: number;
  tags: string[];
  snn_activation?: number[];
  ipfs_hash?: string;
  immutable_id?: string;
  metadata?: Record<string, any>;
}

export interface AcademicGrade {
  name: string;
  domain: string;
  subdomain: string;
  description: string;
  expertise_level: number;
  inference_patterns?: Record<string, number[]>;
  system_prompt?: string;
  nodes_count?: number;
  timestamp: number;
  version: number;
}

export interface WorldModelData {
  domain: string;
  facts: string[];
  rules: string[];
  relationships: Array<{ source: string; target: string; type: string; confidence: number }>;
  confidence: number;
  sources: string[];
}

export interface PragmaticReasoningResult {
  conclusions: Array<{ agent: string; conclusion: string; confidence: number }>;
  common_sense_applied: string[];
  confidence: number;
  heuristics_applied?: string[];
}

export interface MassivePluginInfo {
  id: string;
  name: string;
  domain: string;
  specialization: string;
  confidence: number;
  blocks: number;
  active: boolean;
  usage: number;
  world_model?: boolean;
}

export interface SystemStatus {
  uptime: number;
  query_count: number;
  active_grade: string;
  grades: string[];
  total_memory_nodes: number;
  grid_occupied_cells: number;
  vocabulary_size: number;
  ipfs_connected: boolean;
  organism: {
    state: 'reposo' | 'alerta' | 'emergencia' | 'reflexion' | 'adaptacion' | 'evolucion' | 'sincronizacion';
    heart_rate: number;
    respiration_rate: number;
    temperature: number;
    oxygen_level: number;
    stress_level: number;
    energy_level: number;
    cognitive_load: number;
    network_sync: number;
    last_response_time_ms: number;
  };
  snn: {
    total_neurons: number;
    active_neurons: number;
    last_spike_count: number;
    plasticity_events: number;
  };
  graph?: {
    total_weight_nodes: number;
    total_weight_edges: number;
    total_transformers: number;
    rewrites_count: number;
    density: number;
    domains: string[];
  };
  plugins: {
    total: number;
    active: number;
  };
  world_model: {
    history: number;
    last_confidence: number;
  };
}

import { InferencePipelineConfig, PipelineExecutionReport } from "./engine/paradigmaticRack";

export interface ThinkRequest {
  query: string;
  user?: string;
  gradeName?: string;
  imageBase64?: string;
  mimeType?: string;
  pipelineConfig?: InferencePipelineConfig;
}

export interface ThinkResponse {
  success: boolean;
  query: string;
  response: string;
  thought_process: string[];
  confidence: number;
  solution_path: string;
  tags: string[];
  cid: string;
  node_immutable?: string;
  ipfs_hash?: string;
  position: [number, number];
  vector: [number, number, number, number];
  snn_activation: number[];
  active_grade: string;
  processing_time_ms: number;
  pipeline_report?: PipelineExecutionReport;
  world_model?: {
    facts: number;
    rules: number;
    relationships: number;
    confidence: number;
    sources: string[];
  };
  pragmatic?: {
    conclusions: Array<{ agent: string; conclusion: string; confidence: number }>;
    common_sense_applied: string[];
    confidence: number;
  };
  error?: string;
  sources?: {
    title: string;
    url: string;
  }[];
  multi_responses?: Array<{
    provider: string;
    label: string;
    response: string;
    processing_time_ms: number;
    confidence: number;
    solution_path?: string;
  }>;
  is_blended_response?: boolean;
}

export interface HotRewriteRequest {
  prompt: string;
  targetDomain?: string;
  knowledgeBase?: Record<string, string>;
}

export interface HotRewriteResponse {
  success: boolean;
  synthesized_code_or_knowledge: string;
  grade_updated?: string;
  applied_nodes_count: number;
  summary: string;
  error?: string;
}

export interface UserConfig {
  reasoningPrompt: string;
  temperature: number;
  topK: number;
  displayName?: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
}

export interface Conversation {
  id: string;
  title?: string;
  createdAt: string;
  updatedAt: string;
}
