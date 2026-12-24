import * as THREE from 'three/webgpu';
import { createCans } from './cans';
import { seededRandom } from './random';

const MAX_CANS = 160;
const SECONDS = 2.4;
const GRAVITY = 9.8;

interface Flight {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  turn: THREE.Euler;
  spin: THREE.Vector3;
}

/** A fountain of empty tallboys, for celebrating. They pass through everything. */
export class CanBurst extends THREE.Group {
  private readonly random = seededRandom(5);
  private readonly cans: THREE.InstancedMesh[];
  private readonly flights: Flight[] = [];
  private readonly pose = new THREE.Object3D();
  private age = SECONDS;

  constructor() {
    super();
    const nowhere = Array.from({ length: MAX_CANS }, () => new THREE.Matrix4());
    this.cans = createCans(nowhere, this.random, { isEmpty: true, shine: 0.4 });
    for (const part of this.cans) {
      part.count = 0;
      part.frustumCulled = false;
      this.add(part);
    }
  }

  burst(from: THREE.Vector3, count: number) {
    const { random } = this;
    this.age = 0;
    this.flights.length = 0;
    for (let i = 0; i < Math.min(count, MAX_CANS); i++) {
      const angle = random(0, Math.PI * 2);
      const outwards = random(0.3, 2.2);
      this.flights.push({
        position: from.clone(),
        velocity: new THREE.Vector3(Math.cos(angle) * outwards, random(2.5, 6), Math.sin(angle) * outwards),
        turn: new THREE.Euler(random(0, 6), random(0, 6), random(0, 6)),
        spin: new THREE.Vector3(random(-12, 12), random(-12, 12), random(-12, 12)),
      });
    }
  }

  update(delta: number) {
    if (this.age >= SECONDS) return;
    this.age += delta;
    const { pose } = this;
    // They shrink away at the end rather than blink out.
    pose.scale.setScalar(THREE.MathUtils.clamp((SECONDS - this.age) / 0.4, 0, 1));
    this.flights.forEach(({ position, velocity, turn, spin }, i) => {
      velocity.y -= GRAVITY * delta;
      position.addScaledVector(velocity, delta);
      if (position.y < 0.035 && velocity.y < 0) {
        position.y = 0.035;
        velocity.set(velocity.x * 0.6, -velocity.y * 0.4, velocity.z * 0.6);
        spin.multiplyScalar(0.5);
      }
      turn.set(turn.x + spin.x * delta, turn.y + spin.y * delta, turn.z + spin.z * delta);
      pose.position.copy(position);
      pose.rotation.copy(turn);
      pose.updateMatrix();
      for (const part of this.cans) part.setMatrixAt(i, pose.matrix);
    });
    for (const part of this.cans) {
      part.count = this.age < SECONDS ? this.flights.length : 0;
      part.instanceMatrix.needsUpdate = true;
    }
  }
}
