const fs = require('fs');
let code = fs.readFileSync('src/engine/snn.ts', 'utf8');

code = code.replace(
  /updateSynapse\(preSpikeTime: number, postSpikeTime: number, currentWeight: number\): number \{[\s\S]*?return Math.min\(0\.98, Math.max\(0\.02, currentWeight \+ deltaW\)\);\n  \}/,
  `updateSynapse(preSpikeTime: number, postSpikeTime: number, currentWeight: number): number {
    const dt = postSpikeTime - preSpikeTime;
    let deltaW = 0;
    if (Math.abs(dt) < 100) {
      deltaW = dynamicSTDP.computeWeightDelta(dt);
    } else {
      deltaW = (Math.random() - 0.45) * 0.005;
    }
    return Math.min(0.98, Math.max(0.02, currentWeight + deltaW));
  }`
);

fs.writeFileSync('src/engine/snn.ts', code);
