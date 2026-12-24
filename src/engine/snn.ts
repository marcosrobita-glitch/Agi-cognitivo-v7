import { DynamicSTDP } from "../core/stpd_engine";
const dynamicSTDP = new DynamicSTDP();
import { webglQuaternionAccelerator } from './webglQuaternionAccelerator';

// SNN (Spiking Neural Network) with 250 LIF Neurons, STDP and RL Q-Learning

export class LIFNeuron {
  id: number;
  tau_m: number;
  V_th: number;
  V_reset: number;
  V: number;
  spike: number;
  refractory: number;
  adaptation: number;
  tau_plus: number = 20.0;
  tau_minus: number = 20.0;
  A_plus: number = 0.025;
  A_minus: number = 0.020;
  last_spike: number = -1;
  connections: Array<{ targetId: number; weight: number }>;

  constructor(neuron_id: number, tau_m: number = 15.0, V_th: number = -50.0) {
    this.id = neuron_id;
    this.tau_m = tau_m;
    this.V_th = V_th;
    this.V_reset = -65.0;
    this.V = this.V_reset;
    this.spike = 0.0;
    this.refractory = 0.0;
    this.adaptation = 0.0;
    this.connections = [];
  }

  forward(input_current: number, dt: number = 0.1): number {
    if (this.refractory > 0) {
      this.refractory -= dt;
      this.spike = 0.0;
      return 0.0;
    }

    this.adaptation = Math.max(0, this.adaptation - 0.05 * dt);
    // dV equation with effective input scaling
    const dV = (-(this.V - this.V_reset) + input_current - this.adaptation) / (this.tau_m * 0.1);
    this.V += dV * dt;

    if (this.V >= this.V_th) {
      this.spike = 1.0;
      this.V = this.V_reset;
      this.refractory = 1.5;
      this.adaptation += 1.5;
      this.last_spike = Date.now();
      return 1.0;
    }

    this.spike = 0.0;
    return 0.0;
  }

  updateSynapse(preSpikeTime: number, postSpikeTime: number, currentWeight: number): number {
    const dt = postSpikeTime - preSpikeTime;
    let deltaW = 0;
    if (Math.abs(dt) < 100) {
      deltaW = dynamicSTDP.computeWeightDelta(dt);
    } else {
      deltaW = (Math.random() - 0.45) * 0.005;
    }
    return Math.min(0.98, Math.max(0.02, currentWeight + deltaW));
  }
}

export class EnhancedSNN {
  num_neurons: number;
  neurons: LIFNeuron[];
  synaptic_weights: Map<string, number>; // "pre_post" -> weight
  total_spikes: number = 0;
  plasticity_events: number = 0;
  step_count: number = 0;

  constructor(num_neurons: number = 250) {
    this.num_neurons = num_neurons;
    this.neurons = [];
    this.synaptic_weights = new Map();
    this.initializeNeurons();
  }

  private initializeNeurons() {
    for (let i = 0; i < this.num_neurons; i++) {
      this.neurons.push(new LIFNeuron(i, 12.0 + Math.random() * 8.0));
    }

    // Sparse connection graph (~20% connectivity)
    for (let i = 0; i < this.num_neurons; i++) {
      for (let j = 0; j < this.num_neurons; j++) {
        if (i !== j && Math.random() < 0.22) {
          const weight = 0.2 + Math.random() * 0.65;
          this.neurons[i].connections.push({ targetId: j, weight });
          this.synaptic_weights.set(`${i}_${j}`, weight);
        }
      }
    }
  }

  process(input_vector: number[], steps: number = 15): number[] {
    const output = new Array(this.num_neurons).fill(0);
    const dt = 0.1;

    for (let step = 0; step < steps; step++) {
      this.step_count++;
      // Inject current to input neurons properly scaled
      for (let i = 0; i < Math.min(input_vector.length, this.num_neurons); i++) {
        const current = (input_vector[i] || 0.5) * 35.0;
        const spike = this.neurons[i].forward(current, dt);
        if (spike > 0) {
          this.total_spikes++;
          output[i] += 1;
        }
      }

      // Propagate spikes
      for (let preIdx = 0; preIdx < this.num_neurons; preIdx++) {
        if (this.neurons[preIdx].spike > 0) {
          const preSpikeTime = this.neurons[preIdx].last_spike;

          for (const conn of this.neurons[preIdx].connections) {
            const postIdx = conn.targetId;
            const spike = this.neurons[postIdx].forward(conn.weight * 28.0, dt);
            if (spike > 0) {
              this.total_spikes++;
              output[postIdx] += 1;
              const postSpikeTime = this.neurons[postIdx].last_spike;
              if (preSpikeTime > 0 && postSpikeTime > 0) {
                const newW = this.neurons[preIdx].updateSynapse(preSpikeTime, postSpikeTime, conn.weight);
                conn.weight = newW;
                this.synaptic_weights.set(`${preIdx}_${postIdx}`, newW);
                this.plasticity_events++;
              }
            }
          }
        }
      }
    }

    return output;
  }

  stimulateNeuron(neuronId: number, current: number = 35.0) {
    if (neuronId >= 0 && neuronId < this.num_neurons) {
      const spike = this.neurons[neuronId].forward(current, 0.1);
      if (spike > 0) {
        this.total_spikes++;
        const preTime = this.neurons[neuronId].last_spike;
        for (const conn of this.neurons[neuronId].connections) {
          const postSpike = this.neurons[conn.targetId].forward(conn.weight * 25.0, 0.1);
          if (postSpike > 0) {
            this.total_spikes++;
            const postTime = this.neurons[conn.targetId].last_spike;
            const newW = this.neurons[neuronId].updateSynapse(preTime, postTime, conn.weight);
            conn.weight = newW;
            this.synaptic_weights.set(`${neuronId}_${conn.targetId}`, newW);
            this.plasticity_events++;
          }
        }
      }
    }
  }

  stimulateRandomCluster(clusterSize: number = 15, current: number = 32.0) {
    for (let k = 0; k < clusterSize; k++) {
      const idx = Math.floor(Math.random() * this.num_neurons);
      this.stimulateNeuron(idx, current);
    }
  }

  stepSimulation(dt: number = 0.1): { spikedNeuronIds: number[]; totalActive: number } {
    this.step_count++;
    
    // Generar corrientes de ruido de Poisson
    const inputCurrents = Array(this.num_neurons).fill(0).map(() => {
        if (Math.random() < 0.08) return 22.0 + Math.random() * 20.0;
        return (Math.random() - 0.45) * 4.0;
    });

    // Delegar cálculo principal al Shader GPGPU Simulado
    const gpuResult = webglQuaternionAccelerator.processSNNBatchGpu(this.neurons, inputCurrents, dt);
    
    // Propagar spikes resultantes y plasticidad STDP
    for (const preIdx of gpuResult.spikedNeuronIds) {
        this.total_spikes++;
        const preSpikeTime = this.neurons[preIdx].last_spike;
        
        for (const conn of this.neurons[preIdx].connections) {
            const postIdx = conn.targetId;
            const postSpike = this.neurons[postIdx].forward(conn.weight * 26.0, dt);
            
            if (postSpike > 0) {
                if (!gpuResult.spikedNeuronIds.includes(postIdx)) {
                    gpuResult.spikedNeuronIds.push(postIdx);
                }
                this.total_spikes++;
                const postSpikeTime = this.neurons[postIdx].last_spike;
                if (preSpikeTime > 0 && postSpikeTime > 0) {
                    const newW = this.neurons[preIdx].updateSynapse(preSpikeTime, postSpikeTime, conn.weight);
                    conn.weight = newW;
                    this.synaptic_weights.set(`${preIdx}_${postIdx}`, newW);
                    this.plasticity_events++;
                }
            }
        }
    }

    return gpuResult;
  }

  getState() {
    const activeNeurons = this.neurons.filter(n => n.V > -62.0 || n.spike > 0).length;
    let totalWeight = 0;
    let connCount = 0;
    this.synaptic_weights.forEach(w => {
      totalWeight += w;
      connCount++;
    });
    const avgWeight = connCount > 0 ? totalWeight / connCount : 0.42;
    const firingRate = Math.min(120, Math.max(2.5, (spikesCountToRate(this.total_spikes, this.step_count))));

    return {
      total_neurons: this.num_neurons,
      active_neurons: activeNeurons,
      last_spike_count: this.total_spikes,
      plasticity_events: this.plasticity_events,
      firing_rate_hz: Number(firingRate.toFixed(1)),
      average_weight: Number(avgWeight.toFixed(3))
    };
  }

  getNeuronsState() {
    return this.neurons.map(n => ({
      id: n.id,
      V: n.V,
      V_th: n.V_th,
      V_reset: n.V_reset,
      spike: n.spike,
      refractory: n.refractory,
      adaptation: n.adaptation,
      last_spike: n.last_spike,
      connections: n.connections.map(c => ({
        targetId: c.targetId,
        weight: c.weight
      }))
    }));
  }
}

function spikesCountToRate(totalSpikes: number, stepCount: number): number {
  if (stepCount === 0) return 5.0;
  const rate = (totalSpikes / (stepCount * 0.1)) * 0.4;
  return Math.min(150, Math.max(1.2, rate));
}

export const snnEngine = new EnhancedSNN(250);

