import * as THREE from 'three/webgpu';

const tangent = new THREE.Vector3();
const side = new THREE.Vector3();
const up = new THREE.Vector3();

/** A bendy pipe through points that move: arms, legs, lips, a tongue. */
export class Tube extends THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  private readonly positions: THREE.BufferAttribute;

  constructor(
    private readonly steps: number,
    material: THREE.Material,
    private readonly sides = 6,
    private readonly isClosed = false,
  ) {
    super(new THREE.BufferGeometry(), material);
    this.positions = new THREE.BufferAttribute(new Float32Array(steps * sides * 3), 3);
    this.positions.setUsage(THREE.DynamicDrawUsage);
    const index: number[] = [];
    for (let i = 0; i < (isClosed ? steps : steps - 1); i++) {
      for (let j = 0; j < sides; j++) {
        const [a, b] = [i * sides + j, i * sides + ((j + 1) % sides)];
        const [c, d] = [a, b].map((at) => (at + sides) % (steps * sides));
        index.push(a, b, c, b, d, c);
      }
    }
    this.geometry.setIndex(index);
    this.geometry.setAttribute('position', this.positions);
    this.frustumCulled = false;
    this.castShadow = true;
  }

  /**
   * `reference` is roughly across the pipe, and never along it. `flat` below 1 squashes the
   * pipe the other way.
   */
  bend(points: THREE.Vector3[], radius: (t: number) => number, reference: THREE.Vector3, flat = 1) {
    const { steps, sides } = this;
    for (let i = 0; i < steps; i++) {
      const before = points[this.isClosed ? (i + steps - 1) % steps : Math.max(0, i - 1)];
      const after = points[this.isClosed ? (i + 1) % steps : Math.min(steps - 1, i + 1)];
      tangent.subVectors(after, before).normalize();
      side.copy(reference).addScaledVector(tangent, -reference.dot(tangent)).normalize();
      up.crossVectors(tangent, side);
      const r = radius(i / (steps - 1));
      for (let j = 0; j < sides; j++) {
        const angle = (j / sides) * Math.PI * 2;
        const [a, b] = [Math.cos(angle) * r, Math.sin(angle) * r * flat];
        this.positions.setXYZ(
          i * sides + j,
          points[i].x + side.x * a + up.x * b,
          points[i].y + side.y * a + up.y * b,
          points[i].z + side.z * a + up.z * b,
        );
      }
    }
    this.positions.needsUpdate = true;
  }
}
