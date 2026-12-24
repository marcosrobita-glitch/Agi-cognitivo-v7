// 4D Quaternion Vector Math & Semantic Hyper-Spatial Decoding

export type Vector4D = [number, number, number, number];

export class QuaternionMath {
  /**
   * Generates a normalized 4D vector from string content using SHA-256 hash
   */
  static textToVector(text: string): Vector4D {
    let h1 = 0x811c9dc5;
    let h2 = 0x27d4eb2f;
    let h3 = 0x165667b1;
    let h4 = 0x47b99e7c;

    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ char, 0x01000193);
      h2 = Math.imul(h2 ^ char, 0x01000197);
      h3 = Math.imul(h3 ^ char, 0x010001a3);
      h4 = Math.imul(h4 ^ char, 0x010001b3);
    }

    const v1 = ((h1 >>> 0) / 4294967295) * 2 - 1;
    const v2 = ((h2 >>> 0) / 4294967295) * 2 - 1;
    const v3 = ((h3 >>> 0) / 4294967295) * 2 - 1;
    const v4 = ((h4 >>> 0) / 4294967295) * 2 - 1;

    return this.normalize([v1, v2, v3, v4]);
  }

  static normalize(v: Vector4D): Vector4D {
    const norm = Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2 + v[3] ** 2) || 1e-8;
    return [v[0] / norm, v[1] / norm, v[2] / norm, v[3] / norm];
  }

  /**
   * Hamilton product of two quaternions
   */
  static multiply(q1: Vector4D, q2: Vector4D): Vector4D {
    const [w1, x1, y1, z1] = q1;
    const [w2, x2, y2, z2] = q2;
    return this.normalize([
      w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2,
      w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
      w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
      w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2
    ]);
  }

  /**
   * Quaternion multiplication & fusion: Q = q1 * q2 with weight interpolation
   */
  static quaternionFusion(q1: Vector4D, q2: Vector4D, weight: number = 0.7): Vector4D {
    const [w1, x1, y1, z1] = this.normalize(q1);
    const [w2, x2, y2, z2] = this.normalize(q2);

    const fusedProduct: Vector4D = [
      w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2,
      w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
      w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
      w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2
    ];

    const blended: Vector4D = [
      weight * fusedProduct[0] + (1 - weight) * w1,
      weight * fusedProduct[1] + (1 - weight) * x1,
      weight * fusedProduct[2] + (1 - weight) * y1,
      weight * fusedProduct[3] + (1 - weight) * z1,
    ];

    return this.normalize(blended);
  }

  static dotProduct(v1: Vector4D, v2: Vector4D): number {
    return v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2] + v1[3] * v2[3];
  }

  static similarity(v1: Vector4D, v2: Vector4D): number {
    return this.cosineSimilarity(v1, v2);
  }

  static cosineSimilarity(v1: Vector4D, v2: Vector4D): number {
    const dot = v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2] + v1[3] * v2[3];
    return Math.max(-1, Math.min(1, dot));
  }

  /**
   * Maps 4D vector to 20x20 grid coordinates
   */
  static vectorToGrid(vector: Vector4D): [number, number] {
    const normVec = this.normalize(vector);
    const xNorm = (normVec[0] + 1) / 2;
    const yNorm = (normVec[1] + 1) / 2;

    const gridX = Math.min(19, Math.max(0, Math.floor(xNorm * 20)));
    const gridY = Math.min(19, Math.max(0, Math.floor(yNorm * 20)));
    return [gridX, gridY];
  }
}
