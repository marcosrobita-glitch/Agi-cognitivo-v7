// MPO Organism System with 7 autonomous organ control loops

export type OrganismState = 'reposo' | 'alerta' | 'emergencia' | 'reflexion' | 'adaptacion' | 'evolucion' | 'sincronizacion';

export interface OrganismMetrics {
  heart_rate: number;
  respiration_rate: number;
  temperature: number;
  oxygen_level: number;
  stress_level: number;
  energy_level: number;
  cognitive_load: number;
  network_sync: number;
  last_update: number;
}

export class OrganismNeuralSystem {
  state: OrganismState = 'reposo';
  metrics: OrganismMetrics;
  muscle_memory: Map<string, { count: number; last_accessed: number }> = new Map();
  total_reflexes: number = 0;
  is_running: boolean = true;
  private intervalTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.metrics = {
      heart_rate: 60.0,
      respiration_rate: 12.0,
      temperature: 36.5,
      oxygen_level: 98.0,
      stress_level: 10.0,
      energy_level: 85.0,
      cognitive_load: 20.0,
      network_sync: 0.5,
      last_update: Date.now()
    };

    this.startAutonomousLoop();
  }

  private startAutonomousLoop() {
    this.intervalTimer = setInterval(() => {
      this.updateVitalMetrics();
    }, 1000);
  }

  feedInput(inputData: string) {
    const text = inputData.toLowerCase();

    // Emergency trigger
    if (text.includes('emergencia') || text.includes('peligro') || text.includes('error crítico')) {
      this.triggerReflex('emergencia');
      this.metrics.stress_level = Math.min(100, this.metrics.stress_level + 25);
      this.state = 'emergencia';
    } 
    // Learning trigger
    else if (text.includes('cómo') || text.includes('por qué') || text.includes('explicar') || text.includes('analizar')) {
      this.triggerReflex('aprendizaje');
      this.state = 'reflexion';
      this.metrics.cognitive_load = Math.min(100, this.metrics.cognitive_load + 10);
    }
    // Optimization trigger
    else if (text.includes('código') || text.includes('optimizar') || text.includes('algoritmo') || text.includes('refactorizar')) {
      this.triggerReflex('optimizacion');
      this.state = 'adaptacion';
      this.metrics.energy_level = Math.max(20, this.metrics.energy_level - 5);
    }
    // World model / evolution trigger
    else if (text.includes('mundo') || text.includes('contexto') || text.includes('red') || text.includes('ipfs')) {
      this.triggerReflex('evolucion');
      this.state = 'sincronizacion';
      this.metrics.network_sync = Math.min(1.0, this.metrics.network_sync + 0.05);
    }
    else {
      this.state = 'reposo';
    }
  }

  private triggerReflex(name: string) {
    this.total_reflexes++;
    const current = this.muscle_memory.get(name) || { count: 0, last_accessed: 0 };
    this.muscle_memory.set(name, {
      count: current.count + 1,
      last_accessed: Date.now()
    });
  }

  private updateVitalMetrics() {
    // Cardiac / stress modulation
    if (this.state === 'emergencia') {
      this.metrics.heart_rate = Math.min(150, this.metrics.heart_rate + 2);
      this.metrics.stress_level = Math.min(100, this.metrics.stress_level + 1);
    } else if (this.state === 'reposo') {
      this.metrics.heart_rate = Math.max(60, this.metrics.heart_rate - 1);
      this.metrics.stress_level = Math.max(5, this.metrics.stress_level - 0.5);
    } else {
      this.metrics.heart_rate = 60 + (this.metrics.stress_level * 0.4);
    }

    this.metrics.respiration_rate = Math.round(this.metrics.heart_rate / 5);
    this.metrics.temperature = Number((36.5 + (this.metrics.stress_level / 100) * 2.1).toFixed(1));

    // Energy recovery
    if (this.metrics.energy_level < 100) {
      this.metrics.energy_level = Math.min(100, this.metrics.energy_level + 0.2);
    }

    this.metrics.last_update = Date.now();
  }

  getStatus() {
    return {
      state: this.state,
      metrics: { ...this.metrics },
      muscle_memory: {
        patterns: this.muscle_memory.size,
        total_reflexes: this.total_reflexes
      }
    };
  }

  destroy() {
    if (this.intervalTimer) clearInterval(this.intervalTimer);
  }
}
